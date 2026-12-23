import * as THREE from "three/webgpu";
import { uniform } from "three/tsl";
import type { StageEffectKind } from "@/lib/campaign/types";
import type { MusicPulse } from "@/lib/client/musicPulse";
import type { ThemeKey } from "../themeVisuals";
import { createActs, type Act } from "./acts";
import { createClimate, type Wish } from "./climate";
import { dress, settle, surround } from "./country";
import { airOf } from "./genres";
import { createPainting, openDepth, openPicture } from "./painting";
import { cloudBanks, openStudio, openView } from "./studio";
import { survey } from "./terrain";
import { approach, clamp01, hashString, mix, seeded, smooth, TAU } from "./util";
import { createBolt, createShafts, createStorm, createVeil, createWeather, GLASS_FOV } from "./weather";

/** The scenery behind a game in progress. */
export type Scenery = {
  /** The mood and weather the storyteller wants. It gets there by itself. */
  ask(wish: Wish): void;
  /** One effect the storyteller calls for, now. False when it cannot be shown here, so the page may do it more simply. */
  burst(kind: StageEffectKind, act: Act): boolean;
  /** Fewer and fainter flashes, for people they hurt. */
  soften(on: boolean): void;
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
 * The campaign's own country, for as long as there is no picture of the scene.
 * It is the land the die built, seen from where the building ended; the story
 * changes its light, its weather and where the camera stands, never the place.
 */
export const createWorld: Open = async (mount, theme, reduced, signal) => {
  const seed = hashString(theme + (mount.dataset.seed ?? "")), chance = seeded(seed + 5), rand = seeded(seed + 17);
  const air = airOf(theme), country = survey(theme, seed);
  const ratio = uniform(mount.clientWidth / Math.max(1, mount.clientHeight)), acts = createActs({ reduced, aspect: ratio });
  const studio = await openStudio(mount, air, { fov: 34, reach: 4.5, flat: country.flat ? 99 : 4.2, reduced, living: true, audible: () => false, acts }, signal);
  if (!studio) return;
  const { scene, camera, d, key, rim, fill, keep, view, small } = studio;
  dress(studio, country);
  d.life.value = 22.4;
  const land = await settle(studio, country, signal);
  if (!land) return void studio.dispose();
  const { summit } = land;
  surround(studio, theme, seed);
  const clouds = studio.makeClouds(cloudBanks(11, chance, (i) => 2.6 + (i % 3) * 0.8, (i) => 1.35 + (i % 4) * 0.2 + chance() * 0.2, 2));
  const cloudColor = new THREE.Color(air.cloud);

  const climate = createClimate(air), weather = keep(createWeather(d, theme, { small })), storm = createStorm(rand);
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

  let clock = 0, count = 0, painted = -9, gutter = 0;
  const seen = { sky: new THREE.Color(), horizon: new THREE.Color(), sun: new THREE.Color(), power: -1 };
  const v = new THREE.Vector3();
  let last: MusicPulse | undefined;

  const draw: Scenery["draw"] = (dt, music, show = true) => {
    last = music;
    acts.step(dt);
    ratio.value = view.wide / view.tall;
    if (acts.now.frozen) dt = 0;
    clock += dt;
    const { look, weather: w, wet, settled, soot } = climate.step(dt, reduced), night = 1 - acts.u.dim.value;
    if (acts.now.struck) { storm.call(acts.now.struck.strength); acts.now.struck = undefined; }
    look.power *= 0.04 + 0.96 * night;
    look.fill *= 0.1 + 0.9 * night;
    look.sky.multiplyScalar(0.08 + 0.92 * night);
    look.horizon.multiplyScalar(0.08 + 0.92 * night);
    const strike = storm.step(dt, look.storm, music.playing && music.snareHit && music.snare > 0.7);
    if (strike.struck) {
      const x = mix(-6.5, 6.5, rand()), near = w.lightning > 0.45;
      d.flashAt.value.set(x, near ? 2.4 : 1.2, -10).normalize();
      bolt.object.visible = near;
      if (near) bolt.strike(x, 6.4 + rand() * 1.4, -8.5 - rand() * 2.5, rand);
    }
    const { flash } = strike;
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
    d.disc.value /= Math.sqrt(halo);
    d.haze.value = air.haze * 0.55 * look.haze;
    d.wet.value = wet;
    d.settled.value = settled;
    d.settledColor.value.copy(SNOW).lerp(ASH, soot);
    d.flash.value = flash;

    /* Light */
    const bloom = 1 + music.swell * 0.12;
    key.color.copy(look.sun).lerp(LIGHTNING, Math.min(1, flash * 1.4));
    key.intensity = look.power * bloom + flash * 7;
    // For an instant the whole country is lit, and throws its shadows, from where the lightning struck.
    key.position.copy(look.from).lerp(v.copy(d.flashAt.value).setY(0.55), smooth(0.15, 0.4, flash)).normalize().multiplyScalar(10);
    if (count++ % 3 === 0 || flash > 0.02 || reduced) key.shadow.needsUpdate = true;
    rim.color.set(air.accent).lerp(look.sun, 0.4);
    rim.intensity = look.rim;
    fill.color.copy(look.horizon).lerp(look.sky, 0.4).lerp(LIGHTNING, Math.min(0.8, flash));
    fill.groundColor.copy(d.stone.value).lerp(look.horizon, 0.35);
    fill.intensity = look.fill + flash * 0.9;
    scene.environmentIntensity = 0.62 * look.fill;
    const cough = Math.max(0, Math.sin(clock * 1.7) * Math.sin(clock * 5.3) * Math.sin(clock * 0.31)) * 2.2;
    gutter += (Math.min(1, cough) - gutter) * approach(dt, 14);
    d.lamps.value = (look.lamps + acts.u.flare.value) * (1 - smooth(0.6, 1, acts.u.dim.value)) * (1 - look.gutter * gutter * 0.75) * (1 + music.kick * look.throb * 0.9);
    rays.value = look.rays * bloom;
    beam.value.copy(look.from);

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
    camera.position.copy(eye);
    camera.lookAt(aim);
    camera.rotateY(acts.now.x * 0.6);
    camera.rotateX(acts.now.y * 0.6);
    studio.slide(0, portrait ? 0 : -0.1);
    d.setback.value = 2 + dist * (1 - 1 / tight) * 0.6;

    /* What moves in it */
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
    ask: climate.ask, burst: (kind, act) => acts.play(kind, act) || (!reduced && climate.burst(kind, act.strength)), draw,
    clear() { climate.clear(); acts.clear(); },
    soften(on) { acts.soft = on; },
    picture: () => capture(studio.renderer.domElement, () => studio.render(0, true)),
    dispose() {
      removeEventListener("pointermove", onMove);
      studio.dispose();
    },
  };
};

/** The same hue at another brightness. */
const lit = (color: THREE.Color, level: number) => {
  const l = color.r * 0.21 + color.g * 0.72 + color.b * 0.07;
  return color.multiplyScalar(level / Math.max(l, 0.002));
};

/**
 * The scene picture, with its own lights burning and weather in front of it.
 * There is no land behind it, no sky and no effects pass. Until the picture is
 * read, and where it cannot be, the canvas stays clear glass over the page's
 * own copy. The picture was made for the scene, so its colours light the
 * weather rather than the genre's.
 */
export const createGlass: Open = async (mount, theme, reduced, signal) => {
  const opened = await openView(mount, { fov: GLASS_FOV, reduced, glass: true, living: true }, signal);
  if (!opened) return;
  const { renderer, scene, camera, d, keep, view, small, paint } = opened, rand = seeded(theme + "glass");
  // Straight to the page: colours are already the ones it should show.
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const rays = uniform(0), aspect = uniform(view.wide / view.tall);
  const climate = createClimate(airOf(theme)), weather = keep(createWeather(d, theme, { small, aspect })), storm = createStorm(rand), veil = createVeil(d, rays, aspect);
  keep(veil.mist);
  keep(veil.light);
  veil.light.object.renderOrder = 6;
  const acts = createActs({ reduced, aspect }), painting = keep(createPainting(d, acts, aspect));
  scene.add(painting.object, veil.mist.object, veil.light.object, ...weather.objects);
  const middle = new THREE.Vector3(), goal = { air: new THREE.Color(), glow: new THREE.Color(), known: 0 }, now = { air: new THREE.Color(), glow: new THREE.Color(), known: 0 };
  let last: MusicPulse | undefined, clock = 0, shown: string | undefined, setting: Wish["setting"], deep = 0;

  const draw: Scenery["draw"] = (dt, music, show = true) => {
    last = music;
    acts.step(dt);
    if (acts.now.struck) { storm.call(acts.now.struck.strength); acts.now.struck = undefined; }
    // While time stands still even the rain hangs in the air.
    const real = dt;
    if (acts.now.frozen) dt = 0;
    clock += dt;
    const { look, weather: w } = climate.step(dt, reduced), night = 1 - acts.u.dim.value * 0.85;
    const k = reduced || !now.known ? 1 : approach(dt, 0.8);
    now.air.lerp(goal.air, k);
    now.glow.lerp(goal.glow, k);
    now.known += (goal.known - now.known) * k;
    look.horizon.lerp(now.air, now.known * 0.8);
    look.sun.lerp(now.glow, now.known * 0.65);
    // Weather has to be seen against dark art as well as bright, so its light keeps to a middle range.
    const level = look.horizon.r * 0.21 + look.horizon.g * 0.72 + look.horizon.b * 0.07;
    lit(look.horizon, Math.min(0.5, 0.13 + level * 0.9) * night);
    lit(look.sun, 0.72 * night);
    look.power = 4;
    look.fill = 1;
    const strike = storm.step(dt, w.lightning, music.playing && music.snareHit && music.snare > 0.7);
    if (strike.struck) d.flashAt.value.set(mix(-0.8, 0.8, rand()), 0, 0);
    d.time.value = clock;
    d.blown.value += dt * look.wind;
    d.flash.value = strike.flash;
    const sunk = setting === "underwater" ? 1 : 0;
    d.mist.value = Math.max(w.fog, look.mist * 0.32, w.rain * 0.24, w.snow * 0.16, sunk * 0.4);
    rays.value = Math.max(w.lightrays, look.rays * 0.34) * (1 + music.swell * 0.25);
    veil.gloom.value = Math.max(w.rain * 0.24, w.lightning * 0.3, w.ash * 0.18, w.snow * 0.08) * (1 - strike.flash * 0.6);
    veil.heat.value = w.embers * 0.5 * (1 + music.kick * look.throb);
    aspect.value = view.wide / view.tall;
    const shut = Math.max(w.rain, w.snow * 0.6);
    weather.step(dt, look, {
      motes: Math.max(look.specks * 0.55 * (1 - shut * 0.85), w.motes), embers: w.embers, ash: w.ash, rain: w.rain, snow: w.snow, drift: w.world,
    }, middle, Math.min(1, music.hat * (0.3 + look.throb * 2) + music.swell * 0.3));
    painting.step(real, { look, kick: music.kick, water: sunk, jolt: acts.now });
    // Where the depth is known fog lies in the picture itself, and only wisps pass in front.
    veil.front.value = mix(1, 0.3, deep += ((painting.object.visible && shown ? painting.depth() : 0) - deep) * (dt ? approach(dt, 1) : 1));
    d.horizon.value.copy(look.horizon).convertLinearToSRGB();
    d.sunColor.value.copy(look.sun).convertLinearToSRGB();
    veil.mist.object.visible = d.mist.value > 0.02 || veil.gloom.value > 0.01;
    veil.light.object.visible = rays.value > 0.01 || strike.flash > 0.01 || veil.heat.value > 0.01;
    if (show) paint(dt, () => renderer.render(scene, camera));
  };
  opened.onResize(() => { if (reduced && last) draw(0, last); });
  await renderer.compileAsync(scene, camera).catch(() => undefined);
  if (signal.aborted) return void opened.dispose();
  return {
    ask(wish) {
      climate.ask(wish);
      setting = wish.setting;
      if (wish.painting === shown) return;
      const address = shown = wish.painting;
      const again = () => { if (reduced && last) draw(0, last); };
      if (!address) return void (goal.known = 0);
      // A picture from another site may be shown but not read. Then the page's copy stays, lit by the genre's own light.
      void openPicture(address, signal).catch(() => undefined).then(async (picture) => {
        if (signal.aborted || address !== shown) return;
        goal.known = picture ? 1 : 0;
        if (picture) {
          goal.air.copy(picture.study.air);
          goal.glow.copy(picture.study.glow);
          painting.show(picture);
          mount.dataset.painted = "true";
        } else {
          painting.object.visible = false;
          delete mount.dataset.painted;
        }
        again();
        const depth = picture && await openDepth(address, signal);
        if (!picture || !depth) return;
        if (signal.aborted) return depth.dispose();
        painting.deepen(picture, depth);
        again();
      });
    },
    burst: (kind, act) => acts.play(kind, act) || (!reduced && climate.burst(kind, act.strength)),
    clear() { climate.clear(); acts.clear(); },
    soften(on) { acts.soft = on; },
    draw, dispose: opened.dispose,
    picture: () => capture(renderer.domElement, () => renderer.render(scene, camera)),
  };
};
