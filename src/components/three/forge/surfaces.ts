import * as THREE from "three/webgpu";
import {
  Fn, attribute, bumpMap, cameraPosition, cos, cross, dot, float, fract, instancedBufferAttribute, max, mix, normalGeometry, normalLocal, normalWorld,
  positionGeometry, positionWorld, sin, smoothstep, texture, triplanarTexture, uniform, uniformArray, uv, varying, vec2, vec3, vec4,
} from "three/tsl";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { GROUND } from "./kit";
import { ROW, seeded, TAU, TILE } from "./util";

/* TSL's generated types reject many valid mixed float/vector expressions, so nodes are left untyped. */
type N = any;

/** Tileable detail: r broad mottling, g fine grain, b cracks. Generated once, used by everything. */
let detail: THREE.DataTexture | undefined;
export function detailTexture() {
  if (detail) return detail;
  const size = 256, rand = seeded(77), data = new Uint8Array(size * size * 4);
  const lattice = (n: number) => {
    const g = Float32Array.from({ length: n * n }, rand);
    return (u: number, v: number) => {
      const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y);
      const f = (t: number) => t * t * (3 - 2 * t), a = f(x - i), b = f(y - j);
      const at = (p: number, q: number) => g[((q % n) + n) % n * n + ((p % n) + n) % n];
      return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
    };
  };
  const broad = [4, 8, 16, 32].map(lattice), fine = [48, 96].map(lattice);
  const cells = Array.from({ length: 49 }, (_, i) => [(i % 7 + rand()) / 7, (Math.floor(i / 7) + rand()) / 7]);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, k = (y * size + x) * 4;
    let near = 9, next = 9;
    for (const [cx, cy] of cells) {
      const dx = Math.abs(u - cx), dy = Math.abs(v - cy);
      const d = Math.hypot(Math.min(dx, 1 - dx), Math.min(dy, 1 - dy));
      if (d < near) { next = near; near = d; } else if (d < next) next = d;
    }
    data[k] = 255 * broad.reduce((s, f, i) => s + f(u, v) * [0.5, 0.27, 0.15, 0.08][i], 0);
    data[k + 1] = 255 * (fine[0](u, v) * 0.55 + fine[1](u, v) * 0.45);
    data[k + 2] = 255 * Math.min(1, (next - near) * 22);
    data[k + 3] = 255;
  }
  detail = new THREE.DataTexture(data, size, size);
  detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
  detail.magFilter = THREE.LinearFilter;
  detail.minFilter = THREE.LinearMipmapLinearFilter;
  detail.generateMipmaps = true;
  detail.anisotropy = 4;
  detail.needsUpdate = true;
  return detail;
}

/**
 * Everything the choreography can change, shared by every material. A
 * `living` world also has weather; the others are built without it, so they
 * do not pay for it.
 */
export function createDials(living = false) {
  return {
    living,
    time: uniform(0),
    sky: uniform(new THREE.Color("#0b1734")),
    horizon: uniform(new THREE.Color("#51607f")),
    accent: uniform(new THREE.Color("#ffc46b")),
    stone: uniform(new THREE.Color("#3b4356")),
    sunDir: uniform(new THREE.Vector3(-0.5, 0.6, 0.5)),
    sunColor: uniform(new THREE.Color("#ffe2b8")),
    haze: uniform(0.045),
    /** Extra distance the camera keeps on narrow screens; the haze starts that much later. */
    setback: uniform(0),
    stars: uniform(1),
    /** How quickly the sky's own colour takes over above the horizon. */
    loft: uniform(1),
    /** Heat under the table and in dying land. */
    heat: uniform(0),
    heatColor: uniform(new THREE.Color("#ffb45a")),
    frost: uniform(0),
    lamps: uniform(1),
    /** Radius of the pit that opens in the table, and its middle. */
    pit: uniform(0),
    pitAt: uniform(new THREE.Vector2()),
    /** How far from the middle the bare table has turned into living land, and that land's colours. */
    life: uniform(0),
    /** How brightly the edge of that land burns while it spreads. */
    front: uniform(1),
    landLow: uniform(new THREE.Color("#4e8a3c")),
    landHigh: uniform(new THREE.Color("#8dbb55")),
    landRough: uniform(0.95),
    /** Gold worn into the edges of the tiles. */
    gilt: uniform(0),
    ripples: uniformArray(Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -99, 0))),

    /* Weather, in a living world. */
    /** How far things bend in the wind, and how much wind has gone by. */
    wind: uniform(1),
    blown: uniform(0),
    /** Cloud across the sky, how dark it is, and how much sun it keeps off the land. */
    cover: uniform(0),
    murk: uniform(0),
    shade: uniform(0),
    /** Mist lying in the low ground. */
    mist: uniform(0),
    wet: uniform(0),
    /** Snow or ash on everything that faces the sky. */
    settled: uniform(0),
    settledColor: uniform(new THREE.Color("#dbe6f5")),
    aurora: uniform(0),
    /** Brightness of a sun or moon with an edge to it. */
    disc: uniform(0),
    /** Lightning: how bright it is now, and where in the sky it struck. */
    flash: uniform(0),
    flashAt: uniform(new THREE.Vector3(0, 0.3, -1)),
    /** Strength of all colour in the finished picture. */
    vivid: uniform(1),
  };
}
export type Dials = ReturnType<typeof createDials>;

const perObject = (key: string) => (uniform(0) as N).onObjectUpdate(({ object }: { object: THREE.Object3D }) => object.userData[key] ?? 0);
const NOWHERE = new THREE.Vector3();
const perObjectPoint = (key: string) => (uniform(new THREE.Vector3()) as N).onObjectUpdate(({ object }: { object: THREE.Object3D }) => object.userData[key] ?? NOWHERE);

/** Waves running through the table from recent blows: how far a tile lifts, and how brightly its edges light. */
const waveAt = (d: Dials, at: N): N => Fn(() => {
  let sum: N = vec2(0, 0);
  for (let i = 0; i < 6; i++) {
    const hit: N = d.ripples.element(i);
    const age: N = d.time.sub(hit.z).max(0);
    const away: N = at.sub(hit.xy).length().sub(age.mul(8.5));
    const band: N = away.mul(away).mul(-1.1).exp().mul(age.mul(-1.7).exp()).mul(hit.w).mul(smoothstep(0, 0.05, age));
    sum = sum.add(vec2(band.mul(0.11), band));
  }
  return sum;
})();

/** Broad, fine and cracked detail wrapped around any shape. */
const wrap = (scale: number, where: N = positionGeometry): N => (triplanarTexture as N)(texture(detailTexture()), null, null, float(scale), where, normalLocal);

const GOLD = vec3(1.0, 0.66, 0.27);
export const LIGHTNING = vec3(0.62, 0.74, 1);

/** Seconds of wind so far. Without weather it always blows the same. */
const windOf = (d: Dials): N => (d.living ? d.blown : d.time);

/** Shadows of clouds crossing the land. They keep off the sun and nothing else. */
const underClouds = (d: Dials) => (shadow: N) => {
  const at: N = positionWorld.xz.mul(0.052).add(vec2(d.blown.mul(-0.006), d.blown.mul(-0.0035)));
  return shadow.mul(smoothstep(0.44, 0.6, texture(detailTexture(), at).r).mul(d.shade).oneMinus());
};

/** What rain, snow and ash make of a surface. `n` is its detail and `up` how far it faces the sky. */
function weathered(d: Dials, m: THREE.MeshStandardNodeMaterial, n: N, up: N, water: N = float(0)) {
  const dry: N = water.oneMinus(), soaked: N = d.wet.mul(dry);
  const puddle: N = smoothstep(0.47, 0.36, n.r).mul(smoothstep(0.93, 0.99, up));
  const lies: N = d.settled.mul(dry).mul(smoothstep(0.1, 0.55, up.mul(0.5).add(n.r).add(d.settled.mul(0.5)).sub(0.62)));
  m.colorNode = mix((m.colorNode as N).mul(soaked.mul(puddle.mul(0.25).add(0.36)).oneMinus()), (d.settledColor as N).mul(n.g.mul(0.24).add(0.8)), lies);
  m.roughnessNode = mix(mix(m.roughnessNode as N, mix(float(0.46), float(0.05), puddle), soaked.mul(0.9)), 0.92, lies);
  (m as N).receivedShadowNode = underClouds(d);
}

/**
 * Dark polished stone with metal numerals and worn metal edges.
 * With `cols`, `userData.face` picks the one face whose numeral lights up, and
 * `userData.dim` puts a die that does not count into shadow.
 */
export function dieMaterial(d: Dials, map: THREE.Texture, look: { stone?: string; metal?: string; cols?: number } = {}) {
  const m = new THREE.MeshPhysicalNodeMaterial();
  const edge: N = attribute("edge", "float");
  const rim: N = smoothstep(0.1, 0.75, edge);
  const mark: N = texture(map, uv()).r;
  const n: N = wrap(1.1);
  const vein: N = smoothstep(0.1, 0.0, n.r.sub(0.52).abs()).mul(n.g);
  const stone = uniform(new THREE.Color(look.stone ?? "#141b30"));
  const metal: N = look.metal ? uniform(new THREE.Color(look.metal)) : GOLD;
  const inlay: N = max(mark, rim);
  const body: N = mix(stone, stone.mul(2.6).add(vec3(0.01, 0.014, 0.03)), n.r.mul(0.55).add(vein.mul(0.6)));
  const cold: N = d.frost.mul(smoothstep(0.35, 0.65, n.r.add(normalWorld.y.mul(0.2)))).mul(0.8);
  const dim: N = look.cols ? varying(perObject("dim")) : float(0);
  m.colorNode = mix(mix(body, metal, inlay), vec3(0.45, 0.58, 0.78), cold).mul(dim.mul(0.82).oneMinus());
  m.roughnessNode = mix(mix(float(0.2), n.g.mul(0.25).add(0.2), inlay), 0.92, max(cold, dim));
  m.metalnessNode = inlay.mul(cold.oneMinus());
  m.clearcoatNode = inlay.oneMinus().mul(dim.oneMinus()).mul(0.6);
  m.clearcoatRoughnessNode = float(0.12);
  let chosen: N = float(1);
  if (look.cols) {
    const cell: N = uv().x.mul(look.cols).floor().add(uv().y.oneMinus().mul(look.cols).floor().mul(look.cols));
    const face: N = varying(perObject("face"));
    chosen = max(smoothstep(0.5, 0.4, cell.sub(face).abs()), smoothstep(-0.4, -0.6, face));
  }
  m.emissiveNode = metal.mul(mark).mul(varying(perObject("glow")) as N).mul(chosen).mul(2.2);
  m.normalNode = (bumpMap as N)(mark.oneMinus().mul(0.02).add(n.g.mul(0.0018)));
  return m;
}

/** What a surface does beyond colour. Stored per vertex so all of a face's land is one draw. */
export const KIND = { plain: 0, water: 1, leaf: 2, lamp: 3, cloth: 4, float: 5 } as const;

/** Which plot a point of standing land belongs to, written into the last number of its `root`. */
export const plotCode = (x: number, z: number) => Math.round((x / TILE) * 2) + 6 + (Math.round(z / (TILE * ROW)) + 3) * 16;

/**
 * All land and buildings. `root` is the point a piece grows from, with the
 * moment it appears in w, and `motion` spins a piece around its root.
 *
 * On the menu's die the pieces spring up where they stand. When `thrown`, the
 * ground wells up from the blow at `userData.from` and every other piece flies
 * out of the die there, white-hot, tumbles into place and cools. Land that
 * `stands` was finished long ago and only the wind moves it. With `cell`,
 * instances stand on the far tiles and spring up as life reaches them. Land
 * that is `fixed` has no wheels or sails to turn, and no `motion`.
 */
export function landMaterial(d: Dials, how: "springs" | "thrown" | "stands" = "springs", cell?: N, fixed = false) {
  const thrown = how === "thrown", stands = how === "stands";
  const m = new THREE.MeshStandardNodeMaterial();
  const tint: N = attribute("tint", "vec3");
  const surf: N = attribute("surf", "vec4");
  const root: N = attribute("root", "vec4");
  const move: N = fixed ? vec4(0) : attribute("motion", "vec4");
  const grow: N = cell ? smoothstep(0, 1.6, d.life.sub(cell.xy.length()).sub(cell.w)) : stands ? float(1) : perObject("grow");
  const wither: N = stands ? float(0) : varying(perObject("wither"));
  /** Leaves and cloth shiver, and bend further as a gust runs through them. */
  const breeze = (height: N): N => {
    const blown = windOf(d), shiver: N = sin(blown.mul(1.3).add(root.x.mul(19)).add(root.z.mul(27)).add(height.mul(9)));
    const loose: N = is(KIND.leaf).mul(0.05).add(is(KIND.cloth).mul(0.09));
    if (!d.living) return shiver.mul(loose);
    const place: N = cell ? cell.xy : root.xz, gust: N = sin(place.x.mul(1.7).add(place.y.mul(0.9)).sub(blown.mul(1.1))).mul(0.5).add(0.5);
    return shiver.mul(0.7).add(gust.mul(1.5)).mul(loose).mul(d.wind);
  };
  const is = (kind: number): N => smoothstep(0.5, 0.4, surf.w.sub(kind).abs());

  /** How hot a piece still is from being made. */
  let hot: N = float(0);
  if (thrown) {
    const from: N = perObjectPoint("from"), spot: N = perObjectPoint("spot");
    const ground: N = is(GROUND), sheet: N = is(KIND.water).mul(root.y.lessThan(-0.005).select(float(1), float(0)));
    const still: N = max(ground, sheet);
    const reached: N = grow.mul(3.2).sub(root.xz.sub(from.xz).length().mul(1.15)).sub(sheet.mul(0.5));
    const well: N = reached.div(0.6).clamp(0, 1);
    const start: N = root.w.mul(0.42).add(0.05);
    const fly: N = grow.sub(start).div(0.36).clamp(0, 1);
    const settle: N = grow.sub(start).sub(0.36).div(0.16).clamp(0, 1);
    hot = varying(mix(
      smoothstep(1.5, 0.75, fly.add(settle)),
      reached.sub(0.35).div(1.25).clamp(0, 1).oneMinus().pow(2).mul(sheet.oneMinus()),
      still,
    ).mul(grow.lessThan(0.999).select(float(1), float(0))));
    m.positionNode = Fn(() => {
      const p: N = positionGeometry.sub(root.xyz).toVar();
      const facing: N = vec3(normalLocal).toVar();
      const spinning: N = move.w.abs().greaterThan(0.0001).select(float(1), float(0));
      const about = (axis: N, angle: N) => {
        const c: N = cos(angle), s: N = sin(angle);
        return (v: N) => v.mul(c).add(cross(axis, v).mul(s)).add(axis.mul(dot(axis, v)).mul(c.oneMinus()));
      };
      const wheel = about(move.xyz, d.time.mul(move.w));
      p.assign(mix(p, wheel(p), spinning));
      facing.assign(mix(facing, wheel(facing), spinning));
      p.x.addAssign(breeze(p.y).mul(p.y.add(0.02).max(0)));
      // Thrown pieces turn over in the air, grow as they come and squash a little as they land.
      const salt: N = fract(sin(root.x.mul(127.1).add(root.z.mul(311.7)).add(root.y.mul(74.7))).mul(43758.5));
      const left: N = fly.oneMinus();
      const roll = about(vec3(cos(salt.mul(TAU)), 0.35, sin(salt.mul(TAU))).normalize(), left.pow(1.3).mul(salt.mul(5).add(2.5)).mul(still.oneMinus()));
      p.assign(roll(p));
      facing.assign(roll(facing));
      (normalLocal as N).assign(facing);
      const press: N = sin(settle.mul(Math.PI)).mul(settle.oneMinus()).mul(0.3);
      const size: N = smoothstep(0, 0.42, fly).mul(sin(fly.mul(Math.PI)).mul(0.35).add(1));
      const piece: N = root.xyz.add(p.mul(size).mul(vec3(press.mul(0.5).add(1), press.oneMinus(), press.mul(0.5).add(1))));
      const back: N = fly.oneMinus().pow(1.7);
      const path: N = vec3(
        from.x.sub(root.x).mul(back).add(sin(fly.mul(Math.PI)).mul(cos(salt.mul(TAU))).mul(0.22)),
        from.y.sub(root.y).mul(fly.pow(1.8).oneMinus()).add(fly.mul(left).mul(salt.mul(0.9).add(0.5))),
        from.z.sub(root.z).mul(back).add(sin(fly.mul(Math.PI)).mul(sin(salt.mul(TAU))).mul(0.22)),
      );
      // The ground overshoots like a wave, then settles.
      const over: N = well.sub(1).toVar();
      const heave: N = float(1).add(over.mul(over).mul(over).mul(3.6)).add(over.mul(over).mul(2.6)).max(0);
      const soil: N = root.xyz.add(vec3(p.x, p.y.mul(heave), p.z));
      const out: N = mix(piece.add(path), soil, still).toVar();
      out.y.addAssign(waveAt(d, spot.xz).x);
      return out;
    })();
  } else m.positionNode = Fn(() => {
    const g: N = stands ? float(1) : grow.mul(1.02).sub(root.w.mul(0.62)).div(0.38).clamp(0, 1).toVar();
    // Springs up slightly past full size, then settles.
    const back: N = g.sub(1).toVar();
    const size: N = float(1).add(back.mul(back).mul(back).mul(2.3)).add(back.mul(back).mul(1.3));
    const p: N = positionGeometry.sub(root.xyz).toVar();
    if (!fixed) {
      const angle: N = d.time.mul(move.w);
      const c: N = cos(angle), s: N = sin(angle);
      const axis: N = move.xyz;
      const turn = (v: N) => v.mul(c).add(cross(axis, v).mul(s)).add(axis.mul(dot(axis, v)).mul(c.oneMinus()));
      const turning: N = move.w.abs().greaterThan(0.0001).select(float(1), float(0));
      p.assign(mix(p, turn(p), turning));
      (normalLocal as N).assign(mix(normalLocal, turn(normalLocal), turning));
    }
    p.x.addAssign(breeze(p.y).mul(p.y.max(0)));
    if (!stands) p.mulAssign(size.max(0));
    p.y.addAssign(is(KIND.float).mul(sin(d.time.mul(0.8).add(root.x.mul(8)))).mul(0.012).mul(g));
    if (cell) {
      // Every stand is turned and sized differently.
      const spin: N = cell.w.mul(TAU), sc: N = cell.w.mul(0.5).add(0.8), a: N = (p as N).add(root.xyz).mul(sc);
      const yaw = (v: N) => vec3(v.x.mul(cos(spin)).add(v.z.mul(sin(spin))), v.y, v.z.mul(cos(spin)).sub(v.x.mul(sin(spin))));
      (normalLocal as N).assign(yaw(normalLocal as N));
      return yaw(a).add(vec3(cell.x, cell.z, cell.y));
    }
    if (!stands) return p.add(root.xyz);
    // A wave through the table lifts each plot as one piece.
    const row: N = root.w.div(16).floor(), spot: N = vec2(root.w.sub(row.mul(16)).sub(6).mul(TILE / 2), row.sub(3).mul(TILE * ROW));
    return p.add(root.xyz).add(vec3(0, waveAt(d, spot).x, 0));
  })();

  const n: N = wrap(2.6);
  const water: N = is(KIND.water);
  const swell: N = texture(detailTexture(), positionGeometry.xz.mul(2.2).add(vec2(d.time.mul(0.021), d.time.mul(0.013)))).r
    .add(texture(detailTexture(), positionGeometry.zx.mul(3.4).sub(vec2(d.time.mul(0.017), d.time.mul(0.026)))).r);
  const painted: N = tint.mul(n.r.mul(0.62).add(0.66)).mul(n.g.mul(0.3).add(0.86));
  const sea: N = mix(tint.mul(0.55), tint.mul(1.25), smoothstep(0.7, 1.35, swell)).add(smoothstep(1.24, 1.42, swell).mul(0.28));
  const live: N = mix(mix(painted, tint, surf.y.mul(0.7)), sea, water);
  const grey: N = dot(live, vec3(0.3, 0.55, 0.15));
  const dead: N = mix(vec3(0.05, 0.043, 0.045), vec3(0.17, 0.14, 0.13), grey.add(n.b.mul(0.3)));
  const snow: N = d.frost.mul(smoothstep(0.15, 0.75, normalWorld.y.mul(0.5).add(n.r).add(d.frost.mul(0.35)).sub(0.25)));
  const glaze: N = mix(vec3(0.07, 0.17, 0.32), vec3(0.42, 0.6, 0.82), smoothstep(0.05, 0.0, n.r.sub(0.5).abs()).mul(0.7).add(n.b.mul(0.25)));
  m.colorNode = mix(mix(live, dead, wither), mix(vec3(0.46, 0.6, 0.8), glaze, water), snow);
  m.roughnessNode = mix(surf.x.add(n.g.sub(0.5).mul(0.3)), 0.95, max(wither, snow.mul(water.mul(0.45).oneMinus()).mul(0.6))).clamp(0.05, 1);
  m.metalnessNode = surf.y.mul(wither.mul(0.7).oneMinus());
  const flicker: N = is(KIND.lamp).mul(sin(d.time.mul(7).add(root.x.mul(91)).add(root.z.mul(57))).mul(sin(d.time.mul(3.1).add(root.z.mul(33)))).mul(0.22));
  const embers: N = smoothstep(0.24, 0.02, n.b).mul(wither).mul(wither.oneMinus().mul(3).add(0.35)).mul(d.heat);
  // Fresh pieces glow in the world's own light, tinged with the colour they will have.
  const fresh: N = (d.accent as N).mul(mix(vec3(1, 1, 1), live.mul(2.2), 0.5)).mul(hot.mul(0.5).add(0.45));
  m.emissiveNode = tint.mul(surf.z).mul(flicker.add(1)).mul(d.lamps).mul(wither.oneMinus())
    .add(d.heatColor.mul(embers).mul(1.5))
    .add(fresh.mul(hot.pow(1.6)));
  m.normalNode = (bumpMap as N)(mix(n.r.mul(0.010).add(n.g.mul(0.005)), swell.mul(0.012), water).mul(surf.y.mul(0.8).oneMinus()));
  if (d.living) weathered(d, m, n, normalWorld.y, water);
  return m;
}

/** Hexagonal basalt columns. The table is flat; the land around it climbs in terraces. */
export function hexField(d: Dials, size: number, rings: number, flat: number) {
  const top = size * 0.5 / Math.cos(Math.PI / 6);
  const facets = new THREE.LatheGeometry([
    new THREE.Vector2(top * 0.965, -7), new THREE.Vector2(top * 0.965, -0.045),
    new THREE.Vector2(top * 0.945, -0.012), new THREE.Vector2(top * 0.91, 0), new THREE.Vector2(0, 0),
  ], 6).toNonIndexed();
  facets.computeVertexNormals();
  facets.deleteAttribute("uv");
  const geometry = mergeVertices(facets);
  const rand = seeded(4021), noise = detailTexture().image.data as Uint8Array;
  const cells: number[] = [];
  for (let q = -rings; q <= rings; q++) for (let r = Math.max(-rings, -q - rings); r <= Math.min(rings, -q + rings); r++) {
    const x = size * (q + r / 2), z = size * r * Math.sin(Math.PI / 3), far = Math.hypot(x, z);
    const pick = (((Math.round(z * 5.3) % 256) + 256) % 256 * 256 + ((Math.round(x * 5.3) % 256) + 256) % 256) * 4;
    const swell = Math.max(0, noise[pick] / 255 - 0.3) * 2.2;
    // Whole steps read as terraces rather than as noise.
    const climb = THREE.MathUtils.smoothstep(far, flat + 0.6, flat + 11);
    const height = far < flat + 0.4 ? -rand() * 0.012 : Math.round(climb * swell * 6.5 + rand() * 0.8) * 0.34 - 0.1 * rand();
    cells.push(x, z, height, rand());
  }
  const count = cells.length / 4;
  // Nearest the viewer first.
  const order = Array.from({ length: count }, (_, i) => i * 4).sort((a, b) =>
    Math.hypot(cells[a], cells[a + 1] - 8) - Math.hypot(cells[b], cells[b + 1] - 8));
  const sorted = new Float32Array(order.flatMap((i) => cells.slice(i, i + 4)));
  const mesh = new THREE.InstancedMesh(geometry, undefined, count);
  /** Four numbers per tile: x, z, height and chance. */
  mesh.userData.cells = sorted;
  const identity = new THREE.Matrix4();
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, identity);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.castShadow = false;

  const cell: N = instancedBufferAttribute(new THREE.InstancedBufferAttribute(sorted, 4) as N, "vec4");
  const wave: N = waveAt(d, cell.xy);
  const far: N = cell.xy.length();
  const sunk: N = smoothstep(d.pit.add(1.2), d.pit.sub(0.6), cell.xy.sub(d.pitAt).length().add(cell.w.mul(0.9))).mul(d.pit.min(1));
  const lit: N = varying(wave.y);
  const drop: N = varying(sunk);
  const seed: N = varying(cell.w);
  const ring: N = varying(far);

  const m = new THREE.MeshStandardNodeMaterial();
  m.positionNode = positionGeometry.add(vec3(
    cell.x,
    cell.z.add(wave.x).sub(sunk.mul(sunk).mul(7.5)),
    cell.y,
  ));
  // Every facet is flat, so one reading along it does the work of three.
  const flank: N = vec2(positionWorld.x.mul(normalGeometry.z).sub(positionWorld.z.mul(normalGeometry.x)), positionWorld.y);
  const n: N = texture(detailTexture(), normalGeometry.y.greaterThan(0.5).select(positionWorld.xz, flank).mul(0.42).add(seed.mul(7)));
  const radial: N = varying(positionGeometry.xz.length().div(top));
  const face: N = smoothstep(0.7, 0.95, normalWorld.y);
  // Some tiles near the middle carry a thin metal ring, worn away in places.
  const inlay: N = smoothstep(0.62, 0.635, radial).mul(smoothstep(0.685, 0.67, radial)).mul(face)
    .mul(smoothstep(0.55, 0.56, seed)).mul(smoothstep(8, 4, ring)).mul(smoothstep(0.3, 0.45, n.r));
  const stone: N = d.stone.mul(seed.mul(0.5).add(0.62)).mul(n.r.mul(0.8).add(0.52)).mul(n.g.mul(0.3).add(0.85));
  const worn: N = smoothstep(0.88, 0.97, radial).mul(smoothstep(-0.05, 0.0, positionGeometry.y)).mul(0.5);
  const ice: N = d.frost.mul(smoothstep(0.24, 0.5, n.r.add(face.mul(0.15)))).mul(0.92);
  // Life spreads outwards over the tops of the tiles, ragged at its edge.
  const alive: N = smoothstep(d.life, d.life.sub(1.4), ring.add(n.r.sub(0.5).mul(2.4)).add(seed.mul(0.8))).mul(smoothstep(0.3, 0.8, normalWorld.y)).mul(drop.oneMinus()).mul(smoothstep(0, 1, d.life));
  const meadow: N = mix(d.landLow, d.landHigh, smoothstep(0.3, 0.72, n.r.add(seed.sub(0.5).mul(0.3)))).mul(n.g.mul(0.45).add(0.72));
  const front: N = ring.sub(d.life).mul(1.1);
  const sweep: N = front.mul(front).negate().exp().mul(smoothstep(0.2, 2, d.life)).mul(smoothstep(20, 12, d.life)).mul(d.front);
  const gold: N = max(inlay.mul(alive.oneMinus()), worn.mul(d.gilt));
  m.colorNode = mix(mix(mix(stone.mul(worn.add(1)), meadow, alive), GOLD.mul(0.9), gold), vec3(0.4, 0.55, 0.76), ice).mul(drop.mul(0.8).oneMinus());
  m.roughnessNode = mix(mix(mix(n.g.mul(0.35).add(0.42), d.landRough, alive), 0.32, gold), 0.62, ice);
  m.metalnessNode = gold;
  // Light runs along the gaps between tiles as a wave passes.
  const gap: N = smoothstep(0.05, -0.5, positionGeometry.y).mul(face.oneMinus());
  const seam: N = max(gap, smoothstep(0.9, 1, radial).mul(0.7));
  const deep: N = smoothstep(-0.2, -3.2, positionWorld.y).mul(drop);
  m.emissiveNode = d.accent.mul(lit.mul(seam).mul(1.5).add(sweep.mul(seam.mul(1.6).add(0.12))).add(inlay.mul(lit.mul(1.6).add(d.gilt.mul(0.25)))))
    .add(d.heatColor.mul(deep.mul(1.7).add(gap.mul(drop).mul(0.8)).mul(d.heat)));
  m.normalNode = (bumpMap as N)(n.r.mul(0.02).add(n.g.mul(0.012)));
  if (d.living) weathered(d, m, n, normalWorld.y);
  mesh.material = m;
  return mesh;
}

/** Open sea out to the horizon, uncovered as life spreads. */
export function openSea(d: Dials, inner: number) {
  const m = new THREE.MeshStandardNodeMaterial({ transparent: true });
  const at: N = positionWorld.xz, far: N = at.length();
  const swell: N = texture(detailTexture(), at.mul(0.55).add(vec2(d.time.mul(0.009), d.time.mul(0.006)))).r
    .add(texture(detailTexture(), at.yx.mul(0.9).sub(vec2(d.time.mul(0.008), d.time.mul(0.012)))).r);
  m.colorNode = mix(d.landLow, d.landHigh, smoothstep(0.7, 1.35, swell)).add(smoothstep(1.24, 1.42, swell).mul(0.22)).mul(0.85);
  m.opacityNode = smoothstep(d.life, d.life.sub(1.6), far.add(swell));
  m.roughnessNode = float(0.12);
  m.normalNode = (bumpMap as N)(swell.mul(0.03));
  if (d.living) (m as N).receivedShadowNode = underClouds(d);
  const mesh = new THREE.Mesh(new THREE.RingGeometry(inner, 24, 6, 1, Math.PI / 6).rotateX(-Math.PI / 2), m);
  mesh.receiveShadow = true;
  mesh.renderOrder = 2;
  return mesh;
}

/** Trees or towers on the far tiles, standing wherever `pick` says yes. */
export function standOn(d: Dials, table: THREE.Object3D, geometry: THREE.BufferGeometry, pick: (x: number, z: number, height: number, chance: number) => boolean) {
  const cells = table.userData.cells as Float32Array, kept: number[] = [];
  for (let i = 0; i < cells.length; i += 4) if (pick(cells[i], cells[i + 1], cells[i + 2], cells[i + 3])) kept.push(...cells.subarray(i, i + 4));
  const count = kept.length / 4, cell: N = instancedBufferAttribute(new THREE.InstancedBufferAttribute(new Float32Array(kept), 4) as N, "vec4");
  const mesh = new THREE.InstancedMesh(geometry, landMaterial(d, "springs", cell), count), identity = new THREE.Matrix4();
  for (let i = 0; i < count; i++) mesh.setMatrixAt(i, identity);
  mesh.frustumCulled = false;
  mesh.castShadow = mesh.receiveShadow = false;
  return mesh;
}

/** Sky with real depth: haze at the horizon, drifting cloud, stars and the sun's glow. */
export function skyNode(d: Dials, direction: N) {
  const up: N = direction.y, { living } = d, drift: N = living ? d.blown.mul(5) : d.time;
  const flat: N = direction.xz.div(up.abs().add(0.22));
  const cloud: N = texture(detailTexture(), flat.mul(0.09).add(vec2(drift.mul(0.0009), 0))).r.mul(0.65)
    .add(texture(detailTexture(), flat.mul(0.26).sub(vec2(0, drift.mul(0.0016)))).r.mul(0.35));
  // Weather closes the gaps between clouds and brings them down to the horizon.
  const thin: N = living ? mix(float(0.42), float(0.16), d.cover) : 0.42, thick: N = living ? mix(float(0.68), float(0.5), d.cover) : 0.68;
  const bank: N = smoothstep(thin, thick, cloud).mul(smoothstep(0.0, living ? 0.09 : 0.22, up)).mul(smoothstep(1.05, 0.35, up));
  const base: N = mix(d.horizon, d.sky, smoothstep(-0.01, 0.34, up.mul(d.loft)).pow(0.7));
  const sun: N = dot(direction, d.sunDir.normalize()).max(0);
  const speck: N = texture(detailTexture(), flat.mul(1.7)).g.mul(texture(detailTexture(), flat.mul(2.9).add(0.37)).g);
  const star: N = smoothstep(0.52, 0.62, speck).mul(smoothstep(living ? 0.02 : 0.1, living ? 0.2 : 0.5, up)).mul(bank.oneMinus()).mul(d.stars);
  const glow: N = d.sunColor.mul(sun.pow(5).mul(0.16).add(sun.pow(60).mul(0.5))).mul(bank.mul(0.5).oneMinus());
  const heavens: N = star.mul(vec3(0.85, 0.92, 1));
  const lit: N = mix(d.sky, d.horizon, 0.6).mul(bank).mul(0.5);
  if (!living) return base.add(lit).add(glow).add(heavens);
  const disc: N = smoothstep(0.99895, 0.99925, sun).mul(d.disc).mul(bank.mul(0.85).oneMinus());
  // Lightning lights the clouds from inside, most of all where it struck.
  const struck: N = LIGHTNING.mul(d.flash).mul(dot(direction, d.flashAt).max(0).pow(7).mul(cloud.mul(2.6)).add(0.12));
  return base.mul(bank.mul(d.murk).mul(0.78).oneMinus()).add(lit.mul(d.murk.mul(0.9).oneMinus()))
    .add(glow).add(d.sunColor.mul(disc.mul(2.6))).add(heavens).add(auroraNode(d, direction)).add(struck);
}

/** Two curtains of light hanging over the horizon, their hems folding slowly. */
function auroraNode(d: Dials, direction: N): N {
  const up: N = direction.y, side: N = direction.x.div(direction.z.abs().add(0.3)), read = (x: N, y: number): N => texture(detailTexture(), vec2(x, y)).r;
  const curtain = (n: number, hem: number, speed: number): N => {
    const fold: N = read(side.mul(0.3).add(d.time.mul(speed)), n), low: N = fold.mul(0.3).add(hem), above: N = up.sub(low);
    const streaks: N = read(side.mul(2.6).add(fold.mul(0.6)).add(d.time.mul(speed * 3)), n + 0.4).mul(0.9).add(0.25);
    const colour: N = mix(vec3(0.12, 0.95, 0.62), vec3(0.42, 0.24, 0.95), smoothstep(0.02, 0.24, above));
    return colour.mul(smoothstep(-0.012, 0.02, above)).mul(above.max(0).mul(-7.5).exp()).mul(streaks).mul(smoothstep(0.3, 0.55, fold.add(streaks.mul(0.2))));
  };
  return curtain(0.13, -0.06, 0.0011).add(curtain(0.57, 0.03, -0.0008).mul(0.75)).mul(d.aurora);
}

/** Distance haze with extra mist lying on the ground. */
export function hazeFactor(d: Dials) {
  const away: N = positionWorld.sub(cameraPosition).length().sub(d.setback);
  const low: N = smoothstep(1.6, -1.2, positionWorld.y).mul(0.55).add(1);
  const k: N = away.sub(6).max(0).mul(d.haze).mul(low);
  // The table has an edge; the haze closes over it before it can be seen.
  const edge: N = smoothstep(11, 21, positionWorld.xz.length());
  const haze: N = max(k.mul(k).negate().exp().oneMinus(), edge);
  if (!d.living) return haze;
  // Mist creeps through the low ground in drifts and leaves hilltops and towers standing clear.
  const at: N = positionWorld.xz, billow: N = texture(detailTexture(), at.mul(0.1).add(vec2(d.blown.mul(-0.007), d.blown.mul(0.002)))).r.mul(0.6)
    .add(texture(detailTexture(), at.mul(0.31).add(vec2(d.blown.mul(-0.013), d.blown.mul(-0.004)))).r.mul(0.4));
  const bank: N = smoothstep(0.36, 0.68, billow), height: N = positionWorld.y.max(0).div(bank.mul(0.3).add(0.06).mul(d.mist.add(0.35)));
  const lies: N = height.negate().exp().mul(bank.mul(0.78).add(0.2)).mul(smoothstep(1, 7.5, away).mul(0.55).add(0.4)).mul(d.mist.min(1));
  return haze.oneMinus().mul(lies.oneMinus()).oneMinus();
}

/** Sparks, embers and dust. Each particle is written once and flies on the GPU. */
export function createSparks(d: Dials, count = 420) {
  const birth = new THREE.InstancedBufferAttribute(new Float32Array(count * 4).fill(-99), 4);
  const speed = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  const color = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  const b: N = instancedBufferAttribute(birth as N, "vec4"), v: N = instancedBufferAttribute(speed as N, "vec4"), c: N = instancedBufferAttribute(color as N, "vec4");
  const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const life: N = v.w.max(0.01);
  const age: N = d.time.sub(b.w).div(life);
  const alive: N = age.greaterThan(0).and(age.lessThan(1)).select(float(1), float(0));
  const sec: N = d.time.sub(b.w).max(0);
  const drag: N = sec.mul(-1.6).exp().oneMinus().div(1.6);
  m.positionNode = b.xyz.add(v.xyz.mul(drag)).add(vec3(0, c.w.negate().mul(sec).mul(sec), 0));
  m.scaleNode = alive.mul(age.oneMinus().max(0).pow(0.6)).mul(float(0.02).add(c.w.min(0).negate().mul(0.03)));
  const disc: N = smoothstep(0.5, 0.05, uv().sub(0.5).length());
  m.colorNode = vec4((varying(c.xyz) as N).mul(disc).mul(3), disc);
  const sprite = new THREE.Sprite(m as N);
  sprite.count = count;
  sprite.frustumCulled = false;
  let next = 0;
  return {
    object: sprite,
    /** `sink` is downward pull; negative values make embers rise. */
    emit(at: THREE.Vector3, n: number, look: { color: THREE.Color; speed: number; up?: number; life?: number; sink?: number; spread?: number }, now: number) {
      for (let i = 0; i < n; i++) {
        const k = next++ % count;
        const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * (look.spread ?? 0.05);
        const s = look.speed * (0.35 + Math.random() * 0.9), h = Math.random() * TAU;
        birth.setXYZW(k, at.x + Math.cos(a) * r, at.y, at.z + Math.sin(a) * r, now + (look.spread ? Math.random() * 0.15 : 0));
        speed.setXYZW(k, Math.cos(h) * s, (look.up ?? 1) * s * Math.random(), Math.sin(h) * s, (look.life ?? 0.7) * (0.5 + Math.random() * 0.7));
        color.setXYZW(k, look.color.r, look.color.g, look.color.b, look.sink ?? 2.4);
      }
      birth.needsUpdate = speed.needsUpdate = color.needsUpdate = true;
    },
    dispose: () => m.dispose(),
  };
}

/** Lets the sides of a free-standing table dissolve before their ends show. */
export function fadeBelow(m: THREE.MeshStandardNodeMaterial) {
  m.transparent = true;
  m.opacityNode = smoothstep(-2.3, -0.25, positionWorld.y);
}
