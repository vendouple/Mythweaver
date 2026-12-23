import * as THREE from "three/webgpu";
import { uniform } from "three/tsl";
import type { StageEffectKind } from "@/lib/campaign/types";
import type { MusicPulse } from "@/lib/client/musicPulse";
import type { ThemeKey } from "../themeVisuals";
import { createClimate, type Wish } from "./climate";
import { dress, settle, surround } from "./country";
import { airOf } from "./genres";
import { populate } from "./life";
import { cloudBanks, openStudio, openView } from "./studio";
import { survey } from "./terrain";
import { approach, clamp01, hashString, mix, seeded, smooth, TAU } from "./util";
import { createBolt, createShafts, createStorm, createVeil, createWeather } from "./weather";

/** The scenery behind a game in progress. */
export type Scenery = {
  /** The mood and weather the storyteller wants. It gets there by itself. */
  ask(wish: Wish): void;
  /** One effect, now. Weather swells and passes; blows go through the land. */
  burst(kind: StageEffectKind, strength: number): void;
  clear(): void;
  /** `show` false advances everything without drawing it. Without motion `dt` is always 0. */
  draw(dt: number, music: MusicPulse, show?: boolean): void;
  /** The scene as it stands, as an image file. */
  picture(): Promise<Blob | null>;
  dispose(): void;
};
type Open = (mount: HTMLElement, theme: ThemeKey, reduced: boolean, signal: AbortSignal) => Promise<Scenery | undefined>;

/** The passes run once per browser frame, so a picture waits for a frame of its own. */
const capture = (canvas: HTMLCanvasElement, render: () => void) => new Promise<Blob | null>((done) => requestAnimationFrame(() => {
  render();
  canvas.toBlob(done, "image/webp", 0.9);
}));

const LIGHTNING = new THREE.Color("#c4d6ff"), SNOW = new THREE.Color("#dde8f6"), ASH = new THREE.Color("#6d6862");

/**
 * The campaign's own country, finished and lived in. It is the land the die
 * built, seen from where the building ended; the story changes its light, its
 * weather and where the camera stands, never the place itself.
 */
export const createWorld: Open = async (mount, theme, reduced, signal) => {
  const seed = hashString(theme + (mount.dataset.seed ?? "")), chance = seeded(seed + 5), rand = seeded(seed + 17);
  const air = airOf(theme), country = survey(theme, seed);
  const studio = await openStudio(mount, air, { fov: 34, reach: 4.5, flat: country.flat ? 99 : 4.2, reduced, living: true, audible: () => false }, signal);
  if (!studio) return;
  const { scene, camera, d, key, rim, fill, heart, sparks, keep, view, small } = studio;
  dress(studio, country);
  d.life.value = 22.4;
  const land = await settle(studio, country, signal);
  if (!land) return void studio.dispose();
  const { whole, summit } = land;
  surround(studio, theme, seed);
  const clouds = studio.makeClouds(cloudBanks(11, chance, (i) => 2.6 + (i % 3) * 0.8, (i) => 1.35 + (i % 4) * 0.2 + chance() * 0.2, 2));
  const cloudColor = new THREE.Color(air.cloud);
  const life = populate(studio, theme, seed, whole, summit);

  const climate = createClimate(air), weather = keep(createWeather(d, theme, { small, glass: false })), storm = createStorm(rand);
  const rays = uniform(0), beam = uniform(new THREE.Vector3()), shafts = keep(createShafts(d, rays, beam, rand)), bolt = keep(createBolt(d));
  scene.add(...weather.objects, shafts.object, bolt.object);

  // Only the wind and the clouds move here, so shadows need not be drawn anew every frame.
  key.shadow.autoUpdate = false;
  d.stone.value.set(air.stone);
  d.accent.value.set(air.accent);
  studio.renderer.toneMappingExposure = 1.05;

  /* Camera ------------------------------------------------------------------------------------- */
  const eye = new THREE.Vector3(), aim = new THREE.Vector3(), middle = new THREE.Vector3(), lean = { x: 0, y: 0, tx: 0, ty: 0 };
  /** A tall landmark needs more room above it. */
  const spare = Math.max(0, summit - 0.9);
  let stroll = 0;
  const onMove = (event: PointerEvent) => { lean.tx = event.clientX / innerWidth - 0.5; lean.ty = event.clientY / innerHeight - 0.5; };
  if (!reduced) addEventListener("pointermove", onMove, { passive: true });

  let clock = 0, count = 0, busy = 0, painted = -9, gutter = 0;
  const seen = { sky: new THREE.Color(), horizon: new THREE.Color(), sun: new THREE.Color(), power: -1 };
  const amber = new THREE.Color(), v = new THREE.Vector3();
  let last: MusicPulse | undefined;

  const draw: Scenery["draw"] = (dt, music, show = true) => {
    last = music;
    clock += dt;
    const { look, weather: w, wet, settled, soot } = climate.step(dt, reduced);
    const strike = storm.step(dt, look.storm, music.playing && music.snareHit && music.snare > 0.7);
    if (strike.struck) {
      const x = mix(-6.5, 6.5, rand()), near = w.lightning > 0.45;
      d.flashAt.value.set(x, near ? 2.4 : 1.2, -10).normalize();
      bolt.object.visible = near;
      if (near) bolt.strike(x, 6.4 + rand() * 1.4, -8.5 - rand() * 2.5, rand);
    }
    const flash = strike.flash, dark = climate.felt("darkness"), spot = climate.felt("spotlight"), pulse = climate.felt("heartbeat"), healing = climate.felt("heal");
    if (flash < 0.01) bolt.object.visible = false;

    /* Sky and air */
    d.time.value = clock;
    d.blown.value += dt * look.wind;
    d.sky.value.copy(look.sky);
    d.horizon.value.copy(look.horizon);
    // A moon lights the sky around it far less than the sun does.
    const halo = mix(0.22, 1, clamp01((look.power - 0.6) / 3));
    d.sunColor.value.copy(look.sun).multiplyScalar(halo);
    d.sunDir.value.copy(look.glow);
    for (const name of ["stars", "wind", "cover", "murk", "shade", "mist", "aurora", "disc", "vivid"] as const) d[name].value = look[name];
    d.vivid.value *= 1 - pulse * 0.35;
    d.disc.value /= Math.sqrt(halo);
    d.haze.value = air.haze * 0.55 * look.haze;
    d.wet.value = wet;
    d.settled.value = settled;
    d.settledColor.value.copy(SNOW).lerp(ASH, soot);
    d.flash.value = flash;

    /* Light */
    const dim = (1 - dark * 0.8) * (1 - spot * 0.6), bloom = 1 + music.swell * 0.12;
    key.color.copy(look.sun).lerp(LIGHTNING, Math.min(1, flash * 1.4));
    key.intensity = look.power * dim * bloom + flash * 7;
    // For an instant the whole country is lit, and throws its shadows, from where the lightning struck.
    key.position.copy(look.from).lerp(v.copy(d.flashAt.value).setY(0.55), smooth(0.15, 0.4, flash)).normalize().multiplyScalar(10);
    if (count++ % 3 === 0 || flash > 0.02 || reduced) key.shadow.needsUpdate = true;
    rim.color.set(air.accent).lerp(look.sun, 0.4);
    rim.intensity = look.rim * dim;
    fill.color.copy(look.horizon).lerp(look.sky, 0.4).lerp(LIGHTNING, Math.min(0.8, flash));
    fill.groundColor.copy(d.stone.value).lerp(look.horizon, 0.35);
    fill.intensity = look.fill * (1 - dark * 0.55) * (1 - spot * 0.4) + flash * 0.9;
    scene.environmentIntensity = 0.62 * look.fill * dim;
    const cough = Math.max(0, Math.sin(clock * 1.7) * Math.sin(clock * 5.3) * Math.sin(clock * 0.31)) * 2.2;
    gutter += (Math.min(1, cough) - gutter) * approach(dt, 14);
    d.lamps.value = look.lamps * (1 - look.gutter * gutter * 0.75) * (1 + music.kick * look.throb * 0.9) + dark * 0.6;
    rays.value = look.rays * bloom * dim;
    beam.value.copy(look.from);

    // The light in the middle of the land belongs to whatever is being told there.
    const beat = pulse * Math.max(0, Math.sin(clock * 7.2)) ** 6;
    heart.color.set(healing > 0.02 ? "#9dffb8" : beat > 0.01 ? "#ff3a3a" : air.accent);
    heart.position.set(0, summit * (spot > 0.02 ? 1.7 : 0.7) + 0.35, spot > 0.02 ? 0.5 : 0.9);
    heart.intensity = Math.max(healing * 14, beat * 16, spot * 20, music.kick * look.throb * 3);

    // Reflections follow the sky, a little behind it.
    const moved = Math.abs(seen.power - look.power) * 0.1 + [["sky", look.sky], ["horizon", look.horizon], ["sun", look.sun]].reduce((sum, [name, c]) => {
      const was = seen[name as "sky"], now = c as THREE.Color;
      return sum + Math.abs(was.r - now.r) + Math.abs(was.g - now.g) + Math.abs(was.b - now.b);
    }, 0);
    if (show && moved > 0.02 && (clock - painted > 0.7 || reduced)) {
      studio.reflections.refresh(look.sun, 2.2 * look.power);
      painted = clock;
      seen.sky.copy(look.sky);
      seen.horizon.copy(look.horizon);
      seen.sun.copy(look.sun);
      seen.power = look.power;
    }

    /* What the camera sees */
    const aspect = view.wide / view.tall, portrait = aspect < 0.95, tight = Math.max(1, 1.25 / aspect);
    const dist = (look.near + spare * 1.8) * mix(1, tight, 0.85);
    stroll += dt * look.pace;
    lean.x += (lean.tx - lean.x) * approach(dt, 3);
    lean.y += (lean.ty - lean.y) * approach(dt, 3);
    const around = Math.sin(stroll) * look.swing + lean.x * 0.14, high = look.high + Math.sin(stroll * 0.73) * 0.014 + lean.y * 0.05;
    aim.set(0, look.up + spare * 0.6, 0);
    eye.set(Math.sin(around) * Math.cos(high), Math.sin(high), Math.cos(around) * Math.cos(high)).multiplyScalar(dist).add(aim);
    const { shake } = studio;
    shake.now *= Math.exp(-dt * 6);
    eye.x += Math.sin(clock * 71) * shake.now;
    eye.y += Math.sin(clock * 83 + 1) * shake.now;
    camera.position.copy(eye);
    camera.lookAt(aim);
    camera.rotateZ(Math.sin(clock * 57) * shake.now * 0.12);
    studio.slide(0, portrait ? 0 : -0.1);
    d.setback.value = 2 + dist * (1 - 1 / tight) * 0.6;

    /* What moves in it */
    busy += (w.world - busy) * approach(dt, 0.4);
    life(clock, reduced ? w.world : busy);
    clouds.tint.copy(cloudColor).lerp(look.horizon, 0.25).multiplyScalar(1 - look.murk * 0.55);
    clouds.drift(clock * 0.6 + d.blown.value * 0.5, 0.94 + look.cover * 0.3, 0, (x, z) => 1 - 0.9 * smooth(0.6, 2.4, z) * smooth(3.2, 1.6, Math.abs(x)));
    if (music.playing && music.kickHit && dt > 0) studio.ripple(0, 0, look.throb * (0.5 + music.kick * 0.5));
    middle.copy(aim).lerp(eye, 0.36);
    middle.y = Math.max(1.5, middle.y);
    const shut = Math.max(w.rain, w.snow * 0.6);
    weather.step(dt, look, {
      motes: Math.max(look.specks * (1 - shut * 0.85), w.motes), embers: w.embers, ash: w.ash, rain: w.rain, snow: w.snow, drift: Math.max(0.12 * (1 - shut), w.world),
    }, middle, Math.min(1, music.hat * (0.3 + look.throb * 2) + music.swell * 0.3));
    if (show) studio.render(dt);
  };
  // Resizing clears the canvas, and without motion no next frame would fill it.
  studio.onResize(() => { if (reduced && last) draw(0, last); });
  await studio.ready();
  if (signal.aborted) {
    removeEventListener("pointermove", onMove);
    return void studio.dispose();
  }
  return {
    ask: climate.ask,
    burst(kind, strength) {
      climate.burst(kind, strength);
      const s = clamp01(strength), now = d.time.value;
      if (reduced) return;
      if (kind === "shake") {
        studio.shake.now = Math.max(studio.shake.now, 0.05 * s);
        studio.ripple(mix(-1.5, 1.5, rand()), 1, 0.9 * s);
      } else if (kind === "shockwave") {
        studio.ripple(0, 0, 2.4 * s);
        studio.shake.now = Math.max(studio.shake.now, 0.04 * s);
        sparks.emit(v.set(0, 0.35, 0), small ? 40 : 130, { color: amber.set(air.accent), speed: 4.2 * (0.5 + s * 0.5), up: 0.5, life: 1.1, sink: 0.9, spread: 0.5 }, now);
      } else if (kind === "heal") {
        studio.ripple(0, 0, 0.8 * s);
        for (let i = small ? 14 : 44; i > 0; i--) {
          const a = rand() * TAU, r = 0.4 + rand() * 2.6;
          sparks.emit(v.set(Math.cos(a) * r, 0.15, Math.sin(a) * r), 2, { color: amber.set(i % 3 ? "#8dffb0" : "#ffe9a0"), speed: 0.35, up: 2.4, life: 2.8, sink: -0.16, spread: 0.12 }, now);
        }
      }
    },
    clear: climate.clear,
    draw,
    picture: () => capture(studio.renderer.domElement, () => studio.render(0, true)),
    dispose() {
      removeEventListener("pointermove", onMove);
      studio.dispose();
    },
  };
};

/**
 * Weather and light over a painted backdrop. The canvas is clear glass: there
 * is no land behind it, no sky and no effects pass, so the art shows through
 * untouched wherever nothing falls or shines.
 */
export const createGlass: Open = async (mount, theme, reduced, signal) => {
  const opened = await openView(mount, { fov: 40, reduced, glass: true, living: true }, signal);
  if (!opened) return;
  const { renderer, scene, camera, d, keep, view, small, paint } = opened, rand = seeded(theme + "glass");
  // Straight to the page: colours are already the ones it should show.
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const climate = createClimate(airOf(theme)), weather = keep(createWeather(d, theme, { small, glass: true })), storm = createStorm(rand);
  const rays = uniform(0), aspect = uniform(1), veil = createVeil(d, rays, aspect);
  keep(veil.mist);
  keep(veil.light);
  veil.light.object.renderOrder = 6;
  scene.add(veil.mist.object, veil.light.object, ...weather.objects);
  const middle = new THREE.Vector3(0, 0, -4.7);
  let last: MusicPulse | undefined, clock = 0;

  const draw: Scenery["draw"] = (dt, music, show = true) => {
    last = music;
    clock += dt;
    const { look, weather: w } = climate.step(dt, reduced);
    const strike = storm.step(dt, w.lightning, music.playing && music.snareHit && music.snare > 0.7);
    if (strike.struck) d.flashAt.value.set(mix(-0.8, 0.8, rand()), 0, 0);
    d.time.value = clock;
    d.blown.value += dt * look.wind;
    d.flash.value = strike.flash;
    d.mist.value = Math.max(w.fog, look.mist * 0.32, w.rain * 0.16, w.snow * 0.14);
    rays.value = Math.max(w.lightrays, look.rays * 0.34) * (1 + music.swell * 0.25);
    aspect.value = view.wide / view.tall;
    const shut = Math.max(w.rain, w.snow * 0.6);
    weather.step(dt, look, {
      motes: Math.max(look.specks * 0.55 * (1 - shut * 0.85), w.motes), embers: w.embers, ash: w.ash, rain: w.rain, snow: w.snow, drift: w.world,
    }, middle, Math.min(1, music.hat * (0.3 + look.throb * 2) + music.swell * 0.3));
    d.horizon.value.copy(look.horizon).convertLinearToSRGB();
    d.sunColor.value.copy(look.sun).convertLinearToSRGB();
    veil.mist.object.visible = d.mist.value > 0.02;
    veil.light.object.visible = rays.value > 0.01 || strike.flash > 0.01;
    if (show) paint(dt, () => renderer.render(scene, camera));
  };
  opened.onResize(() => { if (reduced && last) draw(0, last); });
  await renderer.compileAsync(scene, camera).catch(() => undefined);
  if (signal.aborted) return void opened.dispose();
  return {
    ask: climate.ask, burst: climate.burst, clear: climate.clear, draw, dispose: opened.dispose,
    picture: () => capture(renderer.domElement, () => renderer.render(scene, camera)),
  };
};
