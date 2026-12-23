import * as THREE from "three/webgpu";
import { float, luminance, min, mix, positionGeometry, screenUV, sin, smoothstep, texture, uniform, vec2, vec3, vec4 } from "three/tsl";
import type { Acts } from "./acts";
import type { Look } from "./climate";
import { detailTexture, type Dials } from "./surfaces";
import { approach, hashString, smooth } from "./util";

/* TSL's generated types reject many valid mixed float/vector expressions, so nodes are left untyped. */
type N = any;

/**
 * The scene picture, drawn from the inside. Lamps, windows and fires are found
 * in it and burn; a map of how far away things are lets the camera look into
 * it and lets fog lie behind what is near. All numbers are the picture's own,
 * as the page would show them, so where nothing happens it looks untouched.
 */

/** Size the picture is studied at. */
const WIDE = 256, TALL = 144;

export type Study = {
  /** The colour of its air and of its brightest parts, for the weather to be lit by. */
  air: THREE.Color; glow: THREE.Color;
  /** Red: how much this is a lamp. Green: which lamp. Blue: how much lamplight falls here. */
  lamps: Uint8Array;
  /** Where its light comes from, across and down. */
  spot: [number, number];
};

/** Blurs a field by averaging boxes, three times over, which is as good as a true blur. */
function blurred(field: Float32Array, wide: number, tall: number, by: number) {
  let a = field.slice(), b = new Float32Array(field.length);
  const run = (count: number, length: number, first: number, step: number) => {
    for (let line = 0; line < count; line++) {
      const start = line * first, at = (i: number) => a[start + Math.max(0, Math.min(length - 1, i)) * step];
      let sum = 0;
      for (let i = -by; i <= by; i++) sum += at(i);
      for (let i = 0; i < length; i++) {
        b[start + i * step] = sum / (by * 2 + 1);
        sum += at(i + by + 1) - at(i - by);
      }
    }
    [a, b] = [b, a];
  };
  for (let n = 0; n < 3; n++) { run(tall, wide, wide, 1); run(wide, tall, 1, wide); }
  return a;
}

/** Looks a picture over: what light it is in, and which bright spots are lamps. `rgba` is what a canvas gives. */
export function study(rgba: Uint8ClampedArray, wide = WIDE, tall = TALL): Study {
  const size = wide * tall, light = new Float32Array(size);
  for (let i = 0; i < size; i++) light[i] = (Math.max(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]) * 0.6 + (rgba[i * 4] * 0.21 + rgba[i * 4 + 1] * 0.72 + rgba[i * 4 + 2] * 0.07) * 0.4) / 255;
  const around = blurred(light, wide, tall, Math.round(wide / 18)), lamp = new Float32Array(size);
  for (let i = 0; i < size; i++) lamp[i] = smooth(0.13, 0.36, light[i] - around[i]) * smooth(0.42, 0.72, light[i])
    // A lamp is many times brighter than what surrounds it. A gap in the clouds is not.
    * smooth(1.7, 2.6, light[i] / Math.max(0.02, around[i]));

  // Each patch of light is one lamp, with a number of its own. A bright sky or wall is no lamp.
  const which = new Float32Array(size), seen = new Uint8Array(size);
  for (let start = 0; start < size; start++) {
    if (seen[start] || lamp[start] < 0.3) continue;
    const patch = [start];
    seen[start] = 1;
    for (let n = 0; n < patch.length; n++) {
      const i = patch[n], x = i % wide;
      for (const [to, ok] of [[i - 1, x > 0], [i + 1, x < wide - 1], [i - wide, i >= wide], [i + wide, i < size - wide]] as const) {
        if (ok && !seen[to] && lamp[to] >= 0.3) { seen[to] = 1; patch.push(to); }
      }
    }
    const share = patch.length / size, keep = smooth(0.035, 0.012, share), id = (hashString(`${start}`) % 251) / 250;
    for (const i of patch) { lamp[i] *= keep; which[i] = id; }
  }
  // Its number spreads around a lamp, so the soft edge goes with it.
  for (let round = 0; round < 6; round++) {
    const was = which.slice();
    for (let i = wide + 1; i < size - wide - 1; i++) if (!was[i]) which[i] = was[i - 1] || was[i + 1] || was[i - wide] || was[i + wide];
  }
  const halo = blurred(lamp, wide, tall, Math.round(wide / 32)), most = Math.max(0.08, halo.reduce((a, b) => Math.max(a, b), 0));
  const lamps = new Uint8Array(size * 4);
  let sum = 0, sx = 0, sy = 0;
  for (let i = 0; i < size; i++) {
    lamps[i * 4] = lamp[i] * 255;
    lamps[i * 4 + 1] = which[i] * 255;
    lamps[i * 4 + 2] = (halo[i] / most) * 255;
    lamps[i * 4 + 3] = 255;
    const w = light[i] ** 6;
    sum += w; sx += w * (i % wide); sy += w * Math.floor(i / wide);
  }

  const order = Array.from({ length: size / 4 | 0 }, (_, i) => i * 4).sort((a, b) => light[a] - light[b]);
  const mean = (from: number, to: number) => {
    const out = new THREE.Color(0, 0, 0), one = new THREE.Color(), part = order.slice(Math.floor(order.length * from), Math.ceil(order.length * to));
    for (const i of part) out.add(one.setRGB(rgba[i * 4] / 255, rgba[i * 4 + 1] / 255, rgba[i * 4 + 2] / 255, THREE.SRGBColorSpace));
    return out.multiplyScalar(1 / part.length);
  };
  return { air: mean(0.45, 0.9), glow: mean(0.94, 1), lamps, spot: sum > 0 ? [sx / sum / wide, sy / sum / tall] : [0.5, 0.4] };
}

export type Picture = { image: THREE.Texture; lamps: THREE.Texture; depth?: THREE.Texture; study: Study; aspect: number };
const plain = (image: TexImageSource | THREE.DataTexture["image"], mips = false) => {
  const map = new THREE.Texture(image as HTMLImageElement);
  map.flipY = false;
  map.generateMipmaps = mips;
  map.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
};
const bitmap = async (address: string, signal: AbortSignal) => {
  const response = await fetch(address, { signal });
  if (response.status !== 200) return undefined;
  return createImageBitmap(await response.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
};

/** Loads and studies a picture. One from another site may be shown by the page but not read; then there is nothing to draw. */
export async function openPicture(address: string, signal: AbortSignal): Promise<Picture | undefined> {
  const image = await bitmap(address, signal);
  if (!image) return undefined;
  const canvas = document.createElement("canvas"), page = Object.assign(canvas, { width: WIDE, height: TALL }).getContext("2d", { willReadFrequently: true });
  if (!page) return undefined;
  page.imageSmoothingQuality = "high";
  page.drawImage(image, 0, 0, WIDE, TALL);
  const found = study(page.getImageData(0, 0, WIDE, TALL).data), lamps = new THREE.DataTexture(found.lamps, WIDE, TALL);
  lamps.magFilter = lamps.minFilter = THREE.LinearFilter;
  lamps.needsUpdate = true;
  return { image: plain(image, true), lamps, study: found, aspect: image.width / image.height };
}
/** Asks this computer how far away things in the picture are. It may not know. */
export async function openDepth(address: string, signal: AbortSignal) {
  if (!/^\/api\/campaigns\/[^/]+\/assets\?/.test(address)) return undefined;
  const image = await bitmap(`${address}&depth=1`, signal).catch(() => undefined);
  return image && plain(image);
}

const blank = (level: number) => {
  const map = new THREE.DataTexture(new Uint8Array([level, level, level, 255]), 1, 1);
  map.needsUpdate = true;
  return map;
};

/** How long it takes to travel from one picture to the next, in seconds. */
const TRAVEL = 2.8;

export function createPainting(d: Dials, acts: Acts, aspect: { value: number }) {
  const black = blank(0), middle = blank(110);
  const makeSlot = () => ({
    image: texture(black) as N, lamps: texture(black) as N, depth: texture(middle) as N,
    shape: uniform(16 / 9), deep: uniform(0), spot: uniform(new THREE.Vector2(0.5, 0.4)), zoom: uniform(1), want: 0,
    picture: undefined as Picture | undefined,
  });
  type Slot = ReturnType<typeof makeSlot>;
  let front = makeSlot(), back = makeSlot();
  const slots = [front, back] as const;
  /** Which of the two slots holds the newer picture, and how far along the journey to it is. */
  const newer = uniform(0), journey = uniform(1);
  const look = uniform(new THREE.Vector2()), push = uniform(0), lampLevel = uniform(1), gutter = uniform(0), vivid = uniform(1), water = uniform(0);
  const map = detailTexture(), read = (x: N, y: N): N => texture(map, vec2(x, y));

  const at: N = vec2((screenUV as N).x, (screenUV as N).y), wide = aspect as N;
  /** One picture as it is seen now: its colour, and how far away things are. */
  const seen = (s: Slot): { colour: N; far: N } => {
    // Fill the screen without stretching, and keep a margin for the camera to move in.
    const cover: N = vec2(min(wide.div(s.shape), 1), min((s.shape as N).div(wide), 1)).mul(0.945);
    // Travelling closes in on where the picture's light is.
    const onto = (p: N): N => p.sub(0.5).mul(cover).add(0.5).sub(s.spot).div(s.zoom).add(s.spot);
    const near = (q: N): N => s.depth.sample(q).r;
    const start: N = onto(at), bent: N = onto(acts.bend(at, near(start).oneMinus().mul(s.deep)));
    const wave: N = vec2(sin(bent.y.mul(11).add(d.time.mul(0.9))), sin(bent.x.mul(9).add(d.time.mul(0.7)))).mul(water).mul(0.0035);
    // What is near moves more than what is far. Looking three times is enough to find what ends up here.
    const base: N = bent.add(wave).add((look as N).mul(0.35));
    let q: N = base;
    for (let i = 0; i < 3; i++) {
      const depth: N = near(q).sub(0.36).mul(s.deep);
      q = base.add((look as N).mul(depth)).sub(q.sub(0.5).mul(push).mul(depth));
    }
    const slip: N = vec2(acts.slip, 0), raw: N = s.image.sample(q).rgb;
    let c: N = vec3(s.image.sample(q.add(slip)).r, raw.g, s.image.sample(q.sub(slip)).b);
    const far: N = mix(float(0.5), near(q).oneMinus(), s.deep);

    /* Lamps */
    const lamp: N = s.lamps.sample(q), id: N = lamp.g;
    const wobble: N = read(d.time.mul(0.21).add(id.mul(7)), id.mul(3)).r.sub(0.5), cough: N = smoothstep(0.52, 0.7, read(d.time.mul(0.33).add(id.mul(11)), id.mul(5).add(0.3)).r);
    // In the dark they go out one after another, the last just before the end.
    const alive: N = smoothstep(0.02, 0.1, id.mul(0.72).add(0.24).sub(acts.u.dim)).add((acts.u.dim as N).lessThan(0.02).select(float(1), float(0))).min(1);
    const level: N = lampLevel.mul(wobble.mul(0.5).add(1)).mul(cough.mul(gutter).mul(0.85).oneMinus()).add(acts.u.flare).mul(alive);
    c = c.mul(mix(float(1), level, lamp.r.mul(0.9))).mul(level.sub(1).mul(lamp.b).mul(0.5).add(1)).add(raw.mul(lamp.r).mul(level.sub(1).max(0)).mul(0.6));
    // Without lamps there is very little left to see by.
    c = c.mul(mix(float(1), lamp.b.mul(alive).mul(0.5).add(0.07), acts.u.dim));

    /* Air */
    c = mix(vec3(luminance(c)), c, vivid);
    const drift: N = read(q.x.mul(0.55).sub(d.blown.mul(0.006)).add(far.mul(0.21)), q.y.mul(0.9).add(far.mul(0.4))).r.mul(0.62).add(read(q.x.mul(1.4).sub(d.blown.mul(0.013)), q.y.mul(2.1).sub(far)).r.mul(0.38));
    const fog: N = smoothstep(0.3, 0.8, drift.add(q.y.mul(0.18))).mul(0.6).add(0.4).mul(smoothstep(0.12, 0.95, far.add(q.y.mul(0.1)))).mul(d.mist).mul(s.deep).mul(0.85);
    c = mix(c, (d.horizon as N).add(lamp.b.mul(0.14)).mul(acts.u.dim.mul(0.9).oneMinus()), fog.clamp(0, 0.88));
    // Lightning shows the distance first; what is near stands dark against it.
    const sky: N = smoothstep(0.35, 1, far).mul(at.y.mul(-0.75).add(1.05)).max(0);
    // A sky that is bright already has little room left to brighten in.
    const room: N = luminance(c).mul(0.95).oneMinus().max(0.12), bolt: N = (d.flash as N).mul(room);
    c = c.mul(bolt.mul(sky.mul(2.1).add(0.35)).add(1)).add(vec3(0.5, 0.62, 0.9).mul(bolt).mul(sky.mul(0.42).add(0.03)));
    // Light through moving water.
    const net: N = read(q.x.mul(1.6).add(d.time.mul(0.012)), q.y.mul(1.6).add(d.time.mul(0.009))).r.sub(read(q.x.mul(1.9).sub(d.time.mul(0.011)), q.y.mul(1.7).add(0.4)).r).abs();
    c = c.mul(mix(float(1), smoothstep(0.1, 0, net).mul(0.55).add(0.82), water)).mul(mix(vec3(1, 1, 1), vec3(0.72, 0.98, 1.08), water));
    return { colour: c, far };
  };

  const a = seen(slots[0]), b = seen(slots[1]);
  const fresh: N = mix(a.colour, b.colour, newer), stale: N = mix(b.colour, a.colour, newer), far: N = mix(a.far, b.far, newer);
  const source: N = mix(slots[0].spot, slots[1].spot, newer) as N;
  // The next picture opens from its own light.
  const spread: N = at.sub(source).mul(vec2(wide, 1)).length().mul(0.62).add(read(at.x.mul(1.3), at.y.mul(0.9)).r.sub(0.5).mul(0.34)).sub(luminance(fresh).mul(0.16));
  const open: N = smoothstep(0, 0.2, (journey as N).mul(1.75).sub(0.25).sub(spread)), rim: N = open.mul(open.oneMinus()).mul(4).mul(smoothstep(1, 0.7, journey));
  const both: N = mix(stale, fresh, open).add(vec3(1, 0.86, 0.62).mul(rim).mul(0.22));
  const m = new THREE.MeshBasicNodeMaterial({ depthWrite: false, depthTest: false, fog: false });
  m.vertexNode = vec4(positionGeometry.xy, 0, 1) as N;
  m.colorNode = vec4(acts.grade(both, at, far).clamp(0, 1), 1) as N;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  mesh.visible = false;

  const free = (picture?: Picture) => {
    if (!picture) return;
    for (const one of [picture.image, picture.lamps, picture.depth]) one?.dispose();
    (picture.image.image as ImageBitmap).close?.();
    (picture.depth?.image as ImageBitmap | undefined)?.close?.();
  };
  let age = 99, clock = 0;
  return {
    object: mesh,
    /** Travels to another picture. The first one is simply there. */
    show(next: Picture) {
      const first = !mesh.visible;
      [front, back] = [back, front];
      free(front.picture);
      front.picture = next;
      front.image.value = next.image;
      front.lamps.value = next.lamps;
      front.depth.value = middle;
      front.shape.value = next.aspect;
      front.deep.value = front.want = 0;
      front.spot.value.set(...next.study.spot);
      front.zoom.value = 1;
      newer.value = front === slots[1] ? 1 : 0;
      age = first ? 99 : 0;
      journey.value = first ? 1 : 0;
      mesh.visible = true;
    },
    /** 1 once the camera can look into the picture. */
    depth: () => front.deep.value as number,
    deepen(picture: Picture, depth: THREE.Texture) {
      if (front.picture !== picture) return void depth.dispose();
      picture.depth = depth;
      front.depth.value = depth;
      front.want = 1;
    },
    step(dt: number, o: { look: Look; kick: number; water: number; jolt: { x: number; y: number } }) {
      clock += dt;
      age += dt;
      const t = Math.min(1, age / TRAVEL);
      journey.value = t;
      back.zoom.value = 1 + smooth(0, 1, t) * 0.4;
      front.zoom.value = 1 + (1 - smooth(0, 1, t)) * 0.1;
      front.deep.value += (front.want - front.deep.value) * (dt ? approach(dt, 0.9) : 1);
      const { look: l } = o, pace = clock * (0.6 + l.pace * 6);
      look.value.set(Math.sin(pace * 0.13) * 0.021 + o.jolt.x, Math.sin(pace * 0.091 + 1.3) * 0.009 + o.jolt.y);
      push.value = 0.022 + Math.sin(pace * 0.071) * 0.02;
      // Every mood keeps the picture recognisable, so it only goes part of the way.
      lampLevel.value = (1 + (l.lamps - 1) * 0.3) * (1 + o.kick * l.throb * 0.7);
      gutter.value = l.gutter;
      vivid.value = 1 + (l.vivid - 1) * 0.65;
      water.value += (o.water - water.value) * (dt ? approach(dt, 0.8) : 1);
    },
    dispose() {
      for (const s of slots) free(s.picture);
      for (const thing of [black, middle, m, mesh.geometry]) thing.dispose();
    },
  };
}
export type Painting = ReturnType<typeof createPainting>;
