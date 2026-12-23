import * as THREE from "three/webgpu";
import {
  Fn, abs, atan, attribute, cameraPosition, cameraViewMatrix, cos, cross, float, fract, instancedBufferAttribute, max, min, mix, normalize,
  positionGeometry, screenUV, sin, smoothstep, texture, uniform, uv, varying, vec2, vec3, vec4,
} from "three/tsl";
import type { ThemeKey } from "../themeVisuals";
import type { Look } from "./climate";
import { detailTexture, type Dials } from "./surfaces";
import { mix as blend, seeded, TAU } from "./util";

/* TSL's generated types reject many valid mixed float/vector expressions, so nodes are left untyped. */
type N = any;

/** Everything a cloud of falling, rising or drifting specks can be. */
type Specks = {
  count: number;
  size: number;
  /** Length of a streak drawn along its own path, as a multiple of its width. */
  long?: number;
  /** How far and how quickly specks stray from a straight line. */
  sway?: number; beat?: number;
  /** Turns per second of something flat, such as a leaf. */
  tumble?: number;
  flicker?: number;
  /** 0 is a soft glow, 1 a hard dot. */
  hard?: number;
  /** Adds light instead of covering what is behind. */
  glows?: boolean;
};

/** The view over a painting, and how much of the air a unit away from it is filled: the picture and a little around it. */
export const GLASS_FOV = 40;
const FILLED = 2 * Math.tan((GLASS_FOV * Math.PI) / 360) * 1.2;

/**
 * Specks by the hundred in a box of air around the camera. Where each one is
 * follows from the wind so far, so the page only moves two numbers. The box
 * goes with the camera, but what is in it stays where it is in the world.
 *
 * Over a painting, where `aspect` is given, the camera never moves. There each
 * speck keeps its distance and crosses the picture, so none are out of sight.
 */
function createSpecks(d: Dials, look: Specks, box: THREE.Vector3, aspect: { value: number } | undefined, rand: () => number) {
  const { count, glows = false } = look;
  const seeds = new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, rand), 4);
  // In order of chance, so fewer of them can be drawn when few are wanted.
  for (let i = 0; i < count; i++) seeds.setW(i, (i + 0.5) / count);
  const s: N = instancedBufferAttribute(seeds as N, "vec4"), luck: N = fract(s.w.mul(97.13));
  const middle = uniform(new THREE.Vector3()), gone = uniform(new THREE.Vector3()), path = uniform(new THREE.Vector3(0, -1, 0)), size = uniform(look.size);
  const first = uniform(new THREE.Color()), second = uniform(new THREE.Color()), strength = uniform(1);
  const sway = uniform(look.sway ?? 0), beat = uniform(look.beat ?? 1), long = uniform(look.long ?? 0), tumble = uniform((look.tumble ?? 0) * TAU), flicker = uniform(look.flicker ?? 0), hard = uniform(look.hard ?? 0);

  // Speeds come in eighths, so the distance gone can start over without anything jumping.
  const pace: N = luck.mul(4).floor().add(6).div(8);
  const wander: N = vec3(sin(d.time.mul(beat).add(s.x.mul(40))), sin(d.time.mul(beat).mul(0.7).add(s.y.mul(40))).mul(0.5), sin(d.time.mul(beat).mul(0.83).add(s.z.mul(40))));
  let at: N, seen: N, least: N = float(0);
  if (aspect) {
    // Nearness comes in steps too. The nearest are out of focus, large and faint; the furthest never thinner than a pixel.
    const near: N = s.z.mul(80).add(1.2).sqrt().reciprocal().mul(64).round().div(64), off: N = near.reciprocal();
    at = (vec3 as N)(fract(s.xy.add((gone as N).xy.mul(near).mul(pace))).sub(0.5).mul(vec2(aspect as N, 1)).mul(off).mul(FILLED), off.negate()).add(wander.mul(sway));
    seen = smoothstep(1, 3.6, off).mul(0.62).add(0.38);
    least = off.mul(0.0011);
  } else {
    const room = vec3(box.x, box.y, box.z), cell: N = fract(s.xyz.add((gone as N).mul(pace).sub(middle).div(room)));
    at = cell.sub(0.5).mul(room).add(middle).add(wander.mul(sway));
    const rim: N = abs(cell.sub(0.5)).oneMinus().sub(0.5), away: N = at.sub(cameraPosition).length();
    seen = smoothstep(0, 0.07, min(rim.x, min(rim.y, rim.z))).mul(smoothstep(0.35, 1.3, away)).mul(smoothstep(15, 9, away));
  }

  const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  if (glows) {
    m.blending = THREE.CustomBlending;
    m.blendSrc = THREE.SrcAlphaFactor;
    m.blendDst = THREE.OneFactor;
    // Light must not hide the page behind a clear canvas.
    m.blendSrcAlpha = THREE.ZeroFactor;
    m.blendDstAlpha = THREE.OneFactor;
  }
  m.positionNode = at;
  const width: N = max(size.mul(luck.mul(0.95).add(0.55)), least), turned: N = cos(d.time.mul(tumble).mul(luck.add(0.6)).add(s.x.mul(TAU)));
  m.scaleNode = vec2(width.mul(mix(1, abs(turned).mul(0.85).add(0.15), tumble.min(1))), width.mul(max(1, long)));
  // A streak points the way it moves across the picture.
  const p: N = cameraViewMatrix.mul(vec4(at, 1)).xyz, v: N = cameraViewMatrix.mul(vec4(path, 0)).xyz;
  const along: N = atan(v.x.mul(p.z).sub(p.x.mul(v.z)), p.y.mul(v.z).sub(v.y.mul(p.z)));
  m.rotationNode = mix(s.y.mul(TAU).add(d.time.mul(tumble).mul(luck.sub(0.5))), along, long.min(1));
  const shade: N = varying(seen.mul(sin(d.time.mul(luck.mul(5).add(3)).add(s.z.mul(TAU))).mul(flicker).add(1).sub(flicker)));
  const r: N = uv().sub(0.5).length().mul(2), round: N = smoothstep(1, mix(float(0), float(0.72), hard), r);
  let body: N = mix(round.mul(round), round, hard), colour: N = mix(first, second, varying(fract(luck.mul(7.7)).greaterThan(0.5).select(float(1), float(0))));
  if (aspect && glows) {
    // Nothing makes light bloom over a painting, so each brings its own: a hot point in a wide, faint halo.
    const core: N = smoothstep(0.34, 0.08, r);
    body = core.add(r.oneMinus().max(0).pow(2.4).mul(0.4)).min(1);
    colour = mix(colour, vec3(1, 1, 1), core.mul(0.5));
  }
  m.colorNode = vec4(colour, body.mul(shade).mul(strength).min(1));
  const sprite = new THREE.Sprite(m as N);
  sprite.frustumCulled = false;
  sprite.renderOrder = 5;
  sprite.count = count;
  const span = box.clone().multiplyScalar(8);
  return {
    object: sprite,
    size,
    sway,
    /** Shows a share of them, in these colours. Under one, `opacity` thins each of them out as well. */
    show(share: number, a: THREE.Color, b: THREE.Color, light: number, opacity = 1) {
      sprite.count = Math.round(count * Math.min(1, share));
      sprite.visible = sprite.count > 0;
      first.value.copy(a).multiplyScalar(light);
      second.value.copy(b).multiplyScalar(light);
      strength.value = opacity;
    },
    /** Everything moves on by `dt` at this velocity, seen from `centre`. */
    move(dt: number, x: number, y: number, z: number, centre: THREE.Vector3) {
      middle.value.copy(centre);
      path.value.set(x, y, z);
      if (aspect) gone.value.set((gone.value.x + (x * dt) / (FILLED * aspect.value)) % 512, (gone.value.y + (y * dt) / FILLED) % 512, 0);
      else gone.value.set((gone.value.x + x * dt) % span.x, (gone.value.y + y * dt) % span.y, (gone.value.z + z * dt) % span.z);
    },
    dispose: () => m.dispose(),
  };
}

/** What drifts through the air of each genre when the storyteller calls for its own signature. */
type Drift = { colors: [string, string]; size: number; fall: number; blow: number; sway: number; tumble?: number; glows?: boolean; share?: number };
const PETALS = { size: 0.042, fall: -0.34, blow: 0.55, sway: 0.24, tumble: 0.42 }, LIGHTS = { size: 0.036, fall: 0.1, blow: 0.16, sway: 0.34, glows: true };
const DRIFTS: Record<ThemeKey, Drift> = {
  none: { ...LIGHTS, colors: ["#ffd68a", "#a9c8ff"] },
  fantasy: { ...PETALS, colors: ["#ffd9e6", "#ffe9a8"] },
  scifi: { ...LIGHTS, colors: ["#6ff0ff", "#d8f6ff"], fall: 0.3 },
  horror: { ...LIGHTS, colors: ["#b8d08a", "#7d9a6a"], fall: -0.05, blow: 0.08 },
  noir: { ...PETALS, colors: ["#cfd6e2", "#8f98a8"], size: 0.05, blow: 0.9, share: 0.4 },
  modern: { ...PETALS, colors: ["#e2a13c", "#9dbb4a"], size: 0.046, share: 0.6 },
  western: { ...PETALS, colors: ["#e8c48a", "#c79557"], size: 0.03, fall: -0.06, blow: 1.7, sway: 0.4 },
  postapoc: { ...LIGHTS, colors: ["#c6ff6a", "#ffb765"], fall: -0.05, blow: 0.7 },
  cyberpunk: { ...LIGHTS, colors: ["#ff4fa8", "#4fe6ff"], fall: 0.22 },
  spaceopera: { ...LIGHTS, colors: ["#ffd27a", "#e6a8ff"], fall: 0.04 },
  gothic: { ...PETALS, colors: ["#b3202e", "#6d0f1c"] },
  urbanfantasy: { ...LIGHTS, colors: ["#6affd0", "#8fa8ff"], fall: 0.2 },
  steampunk: { ...LIGHTS, colors: ["#ffb14a", "#ff7a2c"], size: 0.024, fall: 0.5, blow: 0.4 },
  pirate: { ...PETALS, colors: ["#f4fbff", "#cfeef4"], size: 0.022, fall: -0.2, blow: 1.3, tumble: 0 },
  eastasian: { ...PETALS, colors: ["#ffc2d2", "#ff9fba"] },
  superhero: { ...PETALS, colors: ["#ffd23c", "#ff5a6a"], size: 0.036, fall: -0.45 },
  pulp: { ...LIGHTS, colors: ["#ffe08a", "#c8f08a"], size: 0.026, fall: 0.05 },
  cozy: { ...PETALS, colors: ["#fffdf4", "#ffe3ec"], size: 0.034, fall: -0.12, blow: 0.4, sway: 0.34 },
};

const WHITE = new THREE.Color("#fff"), COAL = [new THREE.Color("#ffa040"), new THREE.Color("#ff5a1c")], CINDER = [new THREE.Color("#a7a19c"), new THREE.Color("#4d4744")];

/** The light everything in the air is seen by, so snow is not white at midnight. */
export function daylight(look: Look, out: THREE.Color) {
  const lift = Math.min(1.1, 0.24 + look.fill * 0.42 + look.power * 0.07);
  return out.copy(look.horizon).lerp(look.sun, 0.35).lerp(WHITE, 0.3).multiplyScalar(lift);
}

/**
 * All weather that hangs in the air. It is the same over the living country
 * and over a painting, which has an `aspect`. There the colours are for the
 * page's own colour space, and nothing shines brighter than white.
 */
export function createWeather(d: Dials, theme: ThemeKey, o: { small: boolean; aspect?: { value: number } }) {
  const rand = seeded(theme + "air"), glass = !!o.aspect, many = o.small ? 0.4 : 1, box = new THREE.Vector3(10.5, 5.6, 11);
  // A light over a painting is drawn with its halo, so it needs the room.
  const make = (look: Specks) => createSpecks(d, { ...look, size: look.size * (glass && look.glows ? 3 : 1), count: Math.round(look.count * many) }, box, o.aspect, rand);
  const drift = DRIFTS[theme];
  const fields = {
    motes: make({ count: 260, size: 0.03, beat: 0.5, sway: 0.25, flicker: 0.35, glows: true }),
    embers: make({ count: 340, size: 0.026, beat: 1.4, sway: 0.22, flicker: 0.4, hard: 0.25, glows: true }),
    ash: make({ count: 520, size: 0.032, beat: 0.8, sway: 0.24, tumble: 0.5, hard: 0.6 }),
    rain: make({ count: 1500, size: 0.0085, long: 34 }),
    snow: make({ count: 1300, size: 0.03, beat: 0.9, sway: 0.16, hard: 0.35 }),
    drift: make({ count: 240, size: drift.size, beat: 0.7, sway: drift.sway, tumble: drift.tumble, hard: drift.glows ? 0 : 0.8, flicker: drift.glows ? 0.35 : 0, glows: drift.glows }),
  };
  const day = new THREE.Color(), a = new THREE.Color(), b = new THREE.Color();
  const own = drift.colors.map((c) => new THREE.Color(c));
  /** Over a painting the numbers go to the page as they are, so they have to be the page's own. */
  const ink = (color: THREE.Color) => (glass ? color.convertLinearToSRGB() : color);
  const shine = glass ? 1 : 2.4, grain = glass ? 3.4 : 1;
  return {
    objects: Object.values(fields).map((f) => f.object),
    /** `levels` says how much of each kind there is. Loud music makes the lights in the air dance. */
    step(dt: number, look: Look, levels: Record<keyof typeof fields, number>, centre: THREE.Vector3, sparkle = 0) {
      daylight(look, day);
      const w = look.wind, lively = 1 + sparkle;
      fields.motes.size.value = look.grain * grain * (1 + sparkle * 0.35);
      fields.motes.sway.value = look.stray;
      fields.motes.show(levels.motes, ink(a.copy(look.mote)), ink(b.copy(look.spark)), shine * (glass ? 0.8 : 0.62) * lively, 0.85);
      fields.motes.move(dt, 0.12 * w, look.rise, 0.05, centre);
      fields.embers.show(levels.embers, ink(a.copy(COAL[0])), ink(b.copy(COAL[1])), shine * lively);
      fields.embers.move(dt, 0.34 * w, 0.62 + levels.embers * 0.3, 0.1, centre);
      fields.ash.show(levels.ash, ink(a.copy(CINDER[0]).multiply(day)), ink(b.copy(CINDER[1]).multiply(day)), 1, 0.85);
      fields.ash.move(dt, 0.22 * w, -0.3, 0.08, centre);
      fields.rain.show(levels.rain, ink(a.copy(day).lerp(WHITE, 0.12)), ink(b.copy(day)), 1, 0.4);
      fields.rain.move(dt, 0.9 * w, -7.6, 0.5, centre);
      fields.snow.show(levels.snow, ink(a.copy(day).lerp(WHITE, 0.25)), ink(b.copy(day)), 1, 0.92);
      fields.snow.move(dt, 0.3 * w, -0.66, 0.12, centre);
      a.copy(own[0]);
      b.copy(own[1]);
      if (!drift.glows) { a.multiply(day); b.multiply(day); }
      fields.drift.show(levels.drift * (drift.share ?? 1), ink(a), ink(b), drift.glows ? shine * (glass ? 0.9 : 0.7) * lively : 1, 0.95);
      fields.drift.move(dt, drift.blow * w, drift.fall, 0.1, centre);
    },
    dispose() { for (const f of Object.values(fields)) f.dispose(); },
  };
}

/** Decides when lightning strikes and how its light flutters. Never more than two flashes in a strike, and seconds between strikes. */
export function createStorm(rand: () => number) {
  let wait = 1.6, age = 99, force = 0, called = 0;
  return {
    /** One strike on the next step, as hard as `level`. */
    call(level: number) { called = level; },
    step(dt: number, level: number, beat: boolean) {
      if (called && dt > 0) { level = Math.max(level, called, 0.31); wait = -1; called = 0; }
      age += dt;
      wait -= dt;
      const struck = level > 0.3 && dt > 0 && (wait < 0 || (beat && age > 4));
      if (struck) {
        age = 0;
        force = level * blend(0.75, 1, rand());
        wait = 4 + rand() * 7;
      }
      const flash = age > 1.5 ? 0 : force * (Math.exp(-age * 12) * 0.75 + (age > 0.17 ? Math.exp(-(age - 0.17) * 5.5) : 0));
      return { struck, flash };
    },
  };
}

/** One jagged path of light from the clouds to the ground, with a few that lose their way. */
export function createBolt(d: Dials) {
  const most = 72, geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(most * 12), 3), side = new THREE.BufferAttribute(new Float32Array(most * 4), 1);
  geometry.setAttribute("position", position);
  geometry.setAttribute("side", side);
  geometry.setIndex(Array.from({ length: most }, (_, i) => [0, 1, 2, 2, 1, 3].map((k) => k + i * 4)).flat());
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  const core: N = abs(attribute("side", "float")).oneMinus();
  m.colorNode = vec4(mix(vec3(0.35, 0.5, 1), vec3(1, 1, 1), smoothstep(0.35, 0.8, core)).mul(7), smoothstep(0, 0.7, core).mul(d.flash.mul(1.6).min(1)));
  const mesh = new THREE.Mesh(geometry, m);
  mesh.frustumCulled = false;
  mesh.visible = false;
  return {
    object: mesh,
    strike(x: number, y: number, z: number, rand: () => number) {
      let n = 0;
      const run = (from: number[], to: number[], steps: number, wide: number) => {
        const points = [from];
        for (let i = 1; i <= steps; i++) {
          const t = i / steps, loose = Math.sin(t * Math.PI) * 0.5 + 0.2;
          points.push([blend(from[0], to[0], t) + (rand() - 0.5) * loose * (y / 5), blend(from[1], to[1], t) + (rand() - 0.5) * 0.12]);
        }
        for (let i = 0; i < steps && n < most; i++, n++) {
          const [ax, ay] = points[i], [bx, by] = points[i + 1], w = wide * (1 - (i / steps) * 0.55), len = Math.hypot(bx - ax, by - ay) || 1, nx = ((ay - by) / len) * w, ny = ((bx - ax) / len) * w;
          [[ax - nx, ay - ny, -1], [ax + nx, ay + ny, 1], [bx - nx, by - ny, -1], [bx + nx, by + ny, 1]].forEach(([px, py, s], k) => {
            position.setXYZ(n * 4 + k, px, py, z);
            side.setX(n * 4 + k, s);
          });
        }
        return points;
      };
      const trunk = run([x, y], [x + (rand() - 0.5) * 2.4, 0], 26, 0.075);
      for (let i = 0; i < 3; i++) {
        const from = trunk[4 + Math.floor(rand() * 14)], turn = rand() < 0.5 ? -1 : 1;
        run(from, [from[0] + turn * (0.9 + rand() * 1.4), from[1] - 0.8 - rand() * 1.6], 9, 0.032);
      }
      geometry.setDrawRange(0, n * 6);
      position.needsUpdate = side.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      m.dispose();
    },
  };
}

/** Beams of sunlight standing in the air over the country, where it falls between the clouds. */
export function createShafts(d: Dials, rays: N, from: N, rand: () => number) {
  const count = 8, spots = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  for (let i = 0; i < count; i++) spots.setXYZW(i, blend(-3.8, 3.4, (i + rand() * 0.8) / count), blend(-2.6, 0.9, ((i * 0.618) % 1)), 0.5 + rand() * 0.75, rand());
  const s: N = instancedBufferAttribute(spots as N, "vec4");
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  m.positionNode = Fn(() => {
    const foot: N = vec3(s.x, 0, s.y), lean: N = normalize(vec3(from.x, max(from.y, 0.8), from.z.mul(0.35)));
    const across: N = normalize(cross(lean, cameraPosition.sub(foot)));
    return foot.add(lean.mul(positionGeometry.y.add(0.5).mul(6.5))).add(across.mul(positionGeometry.x).mul(s.z).mul(positionGeometry.y.mul(0.35).add(1)));
  })();
  const u: N = uv(), salt: N = varying(s.w);
  const strands: N = texture(detailTexture(), vec2(u.x.mul(0.16).add(salt.mul(5)), d.time.mul(0.006).add(salt))).r;
  const glow: N = texture(detailTexture(), vec2(salt.mul(3), d.time.mul(0.012).add(salt.mul(7)))).r;
  const soft: N = smoothstep(0, 0.42, u.x).mul(smoothstep(1, 0.58, u.x)).mul(smoothstep(0, 0.3, u.y)).mul(smoothstep(1, 0.5, u.y));
  m.colorNode = vec4((d.sunColor as N).mul(1.3), soft.mul(smoothstep(0.25, 0.75, strands)).mul(smoothstep(0.3, 0.6, glow)).mul(rays).mul(0.34));
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), m, count), identity = new THREE.Matrix4();
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, identity);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return {
    object: mesh,
    dispose() {
      mesh.geometry.dispose();
      mesh.dispose();
      m.dispose();
    },
  };
}

/** A sheet across the whole picture, for light and mist over a painting. */
function sheet(colour: N, lights: boolean) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, fog: false });
  if (lights) Object.assign(m, { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  m.vertexNode = vec4(positionGeometry.xy, 0, 1);
  m.colorNode = colour;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
  mesh.frustumCulled = false;
  return {
    object: mesh,
    dispose() {
      mesh.geometry.dispose();
      m.dispose();
    },
  };
}

/**
 * What lies over a whole painting: the gloom of bad weather, mist creeping in
 * from below, beams falling from above, lightning, and the glow of a fire
 * just out of the picture. The middle stays clear for the art and the words.
 */
export function createVeil(d: Dials, rays: N, aspect: N) {
  const gloom = uniform(0), heat = uniform(0), front = uniform(1);
  const at: N = vec2((screenUV as N).x.sub(0.5).mul(aspect), (screenUV as N).y.oneMinus()), map = detailTexture();
  const billow: N = texture(map, vec2(at.x.mul(0.21).sub(d.blown.mul(0.007)), at.y.mul(0.5).add(d.blown.mul(0.002)))).r.mul(0.6)
    .add(texture(map, vec2(at.x.mul(0.5).sub(d.blown.mul(0.013)), at.y.mul(1.1).sub(d.blown.mul(0.003)))).r.mul(0.4));
  const low: N = smoothstep(0.95, 0, at.y), sides: N = smoothstep(0.35, 1.05, abs(at.x));
  const thick: N = smoothstep(0.32, 0.86, billow.add(low.mul(0.34)).add(sides.mul(0.12))).mul(low.mul(0.62).add(0.2)).mul(d.mist).mul(front).clamp(0, 0.72);
  // Mist lies over the gloom. Both are one sheet, so what is left of the painting is worked out once.
  const dark: N = (gloom as N).mul(at.y.mul(0.35).add(0.75)), cover: N = thick.oneMinus().mul(dark.oneMinus()).oneMinus();
  const mist = sheet(vec4((d.horizon as N).mul(thick).div(cover.max(0.001)), cover), false);

  // The beams fan out from a point above the frame on the left.
  const ray: N = at.sub(vec2(-0.72, 1.32)), angle: N = atan(ray.x, ray.y.negate());
  const beams: N = texture(map, vec2(angle.mul(0.55).add(d.time.mul(0.0022)), 0.31)).r.mul(texture(map, vec2(angle.mul(1.45).sub(d.time.mul(0.0031)), 0.67)).r);
  const shaft: N = smoothstep(0.17, 0.42, beams).mul(smoothstep(1.75, 0.35, ray.length())).mul(rays).mul(0.5);
  const near: N = at.sub(vec2((d.flashAt as N).x, 1.05)).length();
  const blink: N = d.flash.mul(near.mul(near).mul(-1.6).exp().mul(0.6).add(0.16));
  // Firelight leaps in tongues, each at a pace of its own.
  const leap: N = texture(map, vec2(at.x.mul(0.35), d.time.mul(0.11))).r.mul(0.7).add(texture(map, vec2(at.x.mul(0.9).add(0.4), d.time.mul(0.23))).r.mul(0.3));
  const fire: N = at.y.div(leap.mul(0.42).add(0.1)).negate().exp().mul(leap.add(0.35)).mul(heat);
  const light = sheet(vec4((d.sunColor as N).mul(shaft).add(vec3(0.72, 0.82, 1).mul(blink)).add(vec3(1, 0.42, 0.13).mul(fire)), 1), true);
  return { mist, light, gloom, heat, front };
}
