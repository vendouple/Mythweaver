import * as THREE from "three/webgpu";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { clamp01, mix, smooth, TAU } from "./util";

/**
 * Builds everything standing on one piece of land into a single mesh.
 *
 * On a face of the menu's die there are ten units per die radius, and the land
 * is a triangle with one corner towards +z, about 2.7 from its centre to each
 * side and 5.4 to each corner. A `Site` puts the same shapes anywhere else.
 * y is up.
 */
export type Paint = { color: THREE.Color; rough: number; metal: number; glow: number; kind: number };
export function paint(color: string, rough = 0.85, metal = 0, glow = 0, kind = 0): Paint {
  return { color: new THREE.Color(color), rough, metal, glow, kind };
}
export const leaf = (color: string) => paint(color, 0.9, 0, 0, 2);
export const lamp = (color: string, glow = 2.6) => paint(color, 0.5, 0, glow, 3);
export const cloth = (color: string) => paint(color, 0.85, 0, 0, 4);
export const metal = (color: string, rough = 0.35) => paint(color, rough, 1);
export const water = (color: string) => paint(color, 0.08, 0, 0, 1);

export type V3 = [number, number, number];
type Turn = { rx?: number; ry?: number; rz?: number };

const SCALE = 0.1;
const Y = new THREE.Vector3(0, 1, 0);
/** Marks the ground itself, which wells up where the rest is thrown into place. */
export const GROUND = 6;
/** Land stops short of the die's metal edge. */
const INSET = 0.905;
const EDGE = 3.035 * INSET;
/** Land is a slab resting on the face, thick enough to hold water. */
const LIFT = 0.44;

/** Where a kit builds, when that is not a face of the die. */
export type Site = {
  /** Size of one unit in the scene. */
  scale: number;
  /** Height of flat land. */
  lift: number;
  /** Shared ground, so neighbouring land meets. */
  height: (x: number, z: number) => number;
  /** Distance inside the land; negative outside. */
  edge: (x: number, z: number) => number;
  /** Half width and depth searched for places to build. */
  reach: number;
  /** Height at which the last parts of a building arrive. */
  tall: number;
};

const shapes = new Map<string, THREE.BufferGeometry>();
function shape(key: string, make: () => THREE.BufferGeometry) {
  let g = shapes.get(key);
  if (!g) shapes.set(key, (g = make()));
  return g;
}
const box = () => shape("box", () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0));
const drum = (seg: number, top: number, flat: boolean) => shape(`drum${seg}/${top.toFixed(2)}/${flat}`, () => {
  const g = new THREE.CylinderGeometry(top, 1, 1, seg, 1).translate(0, 0.5, 0);
  if (!flat) return g;
  const f = g.toNonIndexed();
  f.computeVertexNormals();
  return f;
});
const orb = (detail: number) => shape("orb" + detail, () => mergeVertices(new THREE.IcosahedronGeometry(1, detail).deleteAttribute("uv")));
const boulders = (i: number) => shape("rock" + i, () => {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position;
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k), y = p.getY(k), z = p.getZ(k);
    const s = 0.82 + 0.2 * Math.sin(x * 5.1 + i * 7) * Math.sin(y * 4.3 + i * 3) + 0.16 * Math.sin(z * 6.7 + i);
    p.setXYZ(k, x * s, y * s, z * s);
  }
  g.computeVertexNormals();
  return g;
});
const wedge = () => shape("gable", () => {
  const s = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]);
  return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
});
const ringShape = (tube: number, arc: number) => shape(`ring${tube.toFixed(3)}/${arc.toFixed(2)}`, () => new THREE.TorusGeometry(1, tube, 8, Math.max(8, Math.round(arc * 6.5)), arc));

/** Smooth value noise for terrain. */
function noise(x: number, z: number, seed: number) {
  const i = Math.floor(x), j = Math.floor(z);
  const h = (a: number, b: number) => {
    let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(seed, 144269);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const f = (t: number) => t * t * (3 - 2 * t), u = f(x - i), v = f(z - j);
  return mix(mix(h(i, j), h(i + 1, j), u), mix(h(i, j + 1), h(i + 1, j + 1), u), v);
}
export const fbm = (x: number, z: number, seed: number) =>
  noise(x, z, seed) * 0.55 + noise(x * 2.1, z * 2.1, seed + 1) * 0.29 + noise(x * 4.3, z * 4.3, seed + 2) * 0.16;

/** Distance inside the triangle; negative outside. */
export function inset(x: number, z: number) {
  return Math.min(z + EDGE, EDGE - (z * 0.5 + x * 0.8660254), EDGE - (z * 0.5 - x * 0.8660254));
}

export type Ground = {
  low: string; high: string; rock: string;
  /** Height and frequency of the hills. */
  hill?: number; freq?: number;
  /** Extra shaping, in the same units. */
  form?: (x: number, z: number) => number;
  /** Colour by hand; return undefined to use the blend. */
  tone?: (x: number, z: number, h: number, edge: number) => string | undefined;
  water?: { color: string; level: number; rough?: number; glow?: number };
  rough?: number;
};

export class Kit {
  private position: number[] = [];
  private normal: number[] = [];
  private tint: number[] = [];
  private surf: number[] = [];
  private root: number[] = [];
  private move: number[] = [];
  private index: number[] = [];
  private matrix = new THREE.Matrix4();
  private origin = new THREE.Vector3();
  private when = 0.4;
  private motion: [number, number, number, number] = [0, 0, 0, 0];
  private depth = 0;
  private height: (x: number, z: number) => number = () => LIFT;

  constructor(readonly rand: () => number, readonly seed: number, private site?: Site) {
    if (site) this.height = site.height;
  }

  pick<T>(list: readonly T[]) { return list[Math.floor(this.rand() * list.length)]; }
  range(a: number, b: number) { return mix(a, b, this.rand()); }
  h(x: number, z: number) { return this.height(x, z); }

  private add(g: THREE.BufferGeometry, local: THREE.Matrix4, look: Paint, shade = true) {
    const m = new THREE.Matrix4().multiplyMatrices(this.matrix, local);
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const p = g.attributes.position, n = g.attributes.normal, base = this.position.length / 3;
    const v = new THREE.Vector3(), scale = this.site?.scale ?? SCALE;
    const { color, rough, metal: shine, glow, kind } = look;
    let root = this.origin, when = this.when;
    if (this.site && !this.motion[3]) {
      // Each part arrives by itself, the low ones first, so buildings are put together in front of the viewer.
      root = new THREE.Vector3().setFromMatrixPosition(m);
      when = when * 0.42 + clamp01((root.y - this.origin.y) / this.site.tall) * 0.5 + ((base * 0.618034) % 1) * 0.08;
    }
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      // Darken where things meet the ground, as grime and contact shadow would.
      const ao = shade && !glow ? 0.5 + 0.5 * smooth(-0.05, 0.55, v.y - this.origin.y) : 1;
      this.position.push(v.x * scale, v.y * scale, v.z * scale);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize();
      this.normal.push(v.x, v.y, v.z);
      this.tint.push(color.r * ao, color.g * ao, color.b * ao);
      this.surf.push(rough, shine, glow, kind);
      this.root.push(root.x * scale, root.y * scale, root.z * scale, when);
      this.move.push(...this.motion);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.index.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) this.index.push(base + i);
  }

  private local(x: number, y: number, z: number, sx: number, sy: number, sz: number, t: Turn = {}) {
    return new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(t.rx ?? 0, t.ry ?? 0, t.rz ?? 0, "YXZ")),
      new THREE.Vector3(sx, sy, sz),
    );
  }

  /* Shapes. All stand on y; sizes are full width, height, depth or radius. ---------- */
  box(w: number, h: number, d: number, x: number, y: number, z: number, look: Paint, t?: Turn) {
    this.add(box(), this.local(x, y, z, w, h, d, t), look);
    return this;
  }
  /** Tapered drum. `top` is a share of the radius, so 0 is a cone. */
  drum(r: number, h: number, x: number, y: number, z: number, look: Paint, top = 1, seg = 12, t?: Turn) {
    this.add(drum(seg, top, seg <= 6), this.local(x, y, z, r, h, r, t), look);
    return this;
  }
  cone(r: number, h: number, x: number, y: number, z: number, look: Paint, seg = 12, t?: Turn) {
    return this.drum(r, h, x, y, z, look, 0.001, seg, t);
  }
  ball(r: number, x: number, y: number, z: number, look: Paint, squash = 1, detail = 2) {
    this.add(orb(detail), this.local(x, y, z, r, r * squash, r, { ry: x * 7 + z * 3 }), look);
    return this;
  }
  rock(r: number, x: number, y: number, z: number, look: Paint, squash = 0.8) {
    this.add(boulders(Math.floor(this.rand() * 5)), this.local(x, y, z, r, r * squash, r * this.range(0.75, 1.15), { ry: this.rand() * TAU, rz: this.range(-0.3, 0.3) }), look);
    return this;
  }
  /** Pitched roof running along z. */
  gable(w: number, h: number, d: number, x: number, y: number, z: number, look: Paint, t?: Turn) {
    this.add(wedge(), this.local(x, y, z, w, h, d, t), look);
    return this;
  }
  /** Four-sided roof. */
  hip(w: number, h: number, d: number, x: number, y: number, z: number, look: Paint, top = 0.001, ry = 0) {
    const m = this.local(x, y, z, w, h, d, { ry }).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 4).scale(new THREE.Vector3(0.7071, 1, 0.7071)));
    this.add(drum(4, top, true), m, look);
    return this;
  }
  ring(r: number, tube: number, x: number, y: number, z: number, look: Paint, t?: Turn, arc = TAU) {
    this.add(ringShape(tube / r, arc), this.local(x, y, z, r, r, r, t), look);
    return this;
  }
  /** Tapered pole between two points. */
  beam(a: V3, b: V3, r0: number, r1: number, look: Paint, seg = 6) {
    const from = new THREE.Vector3(...a), way = new THREE.Vector3(...b).sub(from), len = way.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.divideScalar(len || 1));
    this.add(drum(Math.max(seg, 7), Math.round((r1 / r0) * 20) / 20, false), new THREE.Matrix4().compose(from, q, new THREE.Vector3(r0, len, r0)), look);
    return this;
  }
  path(points: V3[], r: number, look: Paint) {
    for (let i = 1; i < points.length; i++) this.beam(points[i - 1], points[i], r, r, look);
    return this;
  }
  /** Turned profile, as [radius, height] pairs from the bottom up. */
  lathe(profile: [number, number][], x: number, y: number, z: number, look: Paint, seg = 16) {
    const g = new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), seg);
    this.add(g, this.local(x, y, z, 1, 1, 1), look);
    return this;
  }
  /** Curved sheet such as a sail or banner, bulging along +z. */
  sheet(w: number, h: number, x: number, y: number, z: number, look: Paint, bulge = 0.2, t?: Turn, taper = 1) {
    const g = new THREE.PlaneGeometry(1, 1, 6, 6), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), v = p.getY(i) + 0.5;
      p.setXYZ(i, u * mix(1, taper, v), v, (Math.cos(u * Math.PI) * Math.sin(v * Math.PI) * bulge) / Math.max(w, h));
    }
    g.computeVertexNormals();
    const m = this.local(x, y, z, w, h, Math.max(w, h), t);
    this.add(g, m, look, false);
    this.add(g, m.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI)).multiply(new THREE.Matrix4().makeScale(1, 1, -1)), look, false);
    return this;
  }
  /** Lit windows on the four sides of a box standing at (x, z). */
  windows(w: number, h: number, d: number, x: number, y: number, z: number, cols: number, rows: number, looks: Paint[], lit = 0.6, ry = 0, size = 0.55) {
    const c = Math.cos(ry), s = Math.sin(ry);
    for (let side = 0; side < 4; side++) {
      const across = side % 2 ? d : w, out = (side % 2 ? w : d) / 2 + 0.008, a = (side * Math.PI) / 2;
      const n = Math.max(1, Math.round((cols * across) / Math.max(w, d)));
      for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
        if (this.rand() > lit) continue;
        const u = ((i + 0.5) / n - 0.5) * across, px = Math.cos(a) * u + Math.sin(a) * out, pz = -Math.sin(a) * u + Math.cos(a) * out;
        this.box((across / n) * size, (h / rows) * size, 0.012, x + px * c + pz * s, y + ((j + 0.5 - size / 2) / rows) * h, z - px * s + pz * c, this.pick(looks), { ry: a + ry });
      }
    }
    return this;
  }

  /* Placement ----------------------------------------------------------------------- */
  /** Work in a turned, scaled spot on the ground. The piece grows out of that point. */
  at(x: number, z: number, build: (k: this) => void, o: { turn?: number; scale?: number; y?: number; when?: number; up?: number } = {}) {
    const keep = this.matrix, from = this.origin, when = this.when;
    // Given heights count from the level of the land, or from the parent when nested.
    const y = o.y == null ? (this.depth ? 0 : this.height(x, z)) : o.y + (this.depth ? 0 : this.site?.lift ?? LIFT);
    this.origin = new THREE.Vector3(x, y, z).applyMatrix4(keep);
    this.when = o.when ?? clamp01(0.3 + Math.hypot(x, z) * 0.06 + this.rand() * 0.25);
    const s = o.scale ?? 1;
    this.matrix = keep.clone().multiply(this.local(x, y, z, s, s * (o.up ?? 1), s, { ry: o.turn ?? 0 }));
    this.depth++;
    build(this);
    this.depth--;
    this.matrix = keep;
    this.origin = from;
    this.when = when;
    return this;
  }
  /** Everything built inside turns about an axis through the given point. */
  spin(pivot: V3, axis: V3, speed: number, build: (k: this) => void) {
    const from = this.origin, motion = this.motion;
    this.origin = new THREE.Vector3(...pivot).applyMatrix4(this.matrix);
    const a = new THREE.Vector3(...axis).transformDirection(this.matrix);
    this.motion = [a.x, a.y, a.z, speed];
    build(this);
    this.origin = from;
    this.motion = motion;
    return this;
  }
  /** Spots inside the land, kept apart from each other and from the middle. */
  scatter(n: number, gap: number, clear: number, place: (x: number, z: number, i: number) => void, margin = 0.4, dry = -9) {
    const spots: [number, number][] = [], { site } = this, lift = site?.lift ?? LIFT, edge = site?.edge ?? inset;
    for (let i = 0; i < n * 14 && spots.length < n; i++) {
      const x = site ? this.range(-site.reach, site.reach) : this.range(-4.8, 4.8), z = site ? this.range(-site.reach, site.reach) : this.range(-2.7, 5.4);
      if (edge(x, z) < margin || Math.hypot(x, z) < clear || this.height(x, z) - lift < dry) continue;
      if (spots.some(([a, b]) => Math.hypot(a - x, b - z) < gap)) continue;
      spots.push([x, z]);
      place(x, z, spots.length - 1);
    }
    return this;
  }

  /** The land itself. Call this first; everything after stands on it. */
  ground(g: Ground) {
    // A shared landscape brings its own ground.
    if (this.site) return this;
    const hill = g.hill ?? 0.5, freq = g.freq ?? 0.45, seed = this.seed;
    this.height = (x, z) => {
      const rim = smooth(0, 0.7, inset(x, z));
      return LIFT + Math.max(-LIFT * 0.85, ((fbm(x * freq + 40, z * freq + 40, seed) - 0.4) * hill * 2 + (g.form?.(x, z) ?? 0)) * rim);
    };
    const n = 44, R = 6.07 * INSET, row: number[][] = [];
    const low = new THREE.Color(g.low), high = new THREE.Color(g.high), rock = new THREE.Color(g.rock), c = new THREE.Color();
    const corner = (i: number): [number, number] => [Math.sin((i * TAU) / 3) * R, Math.cos((i * TAU) / 3) * R];
    const [a, b, d] = [corner(0), corner(1), corner(2)];
    const base = this.position.length / 3;
    const eps = 0.06;
    let id = base;
    for (let i = 0; i <= n; i++) {
      row.push([]);
      for (let j = 0; j <= i; j++) {
        const u = i / n, v = i ? j / i : 0;
        const x = a[0] + (mix(b[0], d[0], v) - a[0]) * u, z = a[1] + (mix(b[1], d[1], v) - a[1]) * u;
        const y = this.height(x, z);
        const nx = this.height(x - eps, z) - this.height(x + eps, z), nz = this.height(x, z - eps) - this.height(x, z + eps);
        const normal = new THREE.Vector3(nx, 2 * eps, nz).normalize();
        this.position.push(x * SCALE, y * SCALE, z * SCALE);
        this.normal.push(normal.x, normal.y, normal.z);
        const patch = fbm(x * 1.3 + 9, z * 1.3, seed + 8);
        c.lerpColors(low, high, clamp01(patch * 1.5 - 0.3 + (y - LIFT) * 0.18)).lerp(rock, smooth(0.86, 0.66, normal.y + (patch - 0.5) * 0.1));
        const tone = g.tone?.(x, z, y - LIFT, inset(x, z));
        if (tone) c.set(tone);
        const wet = g.water ? smooth(0.12, -0.05, y - LIFT - g.water.level) * 0.45 : 0;
        this.tint.push(c.r * (1 - wet), c.g * (1 - wet), c.b * (1 - wet));
        this.surf.push(g.rough ?? 0.93, 0, 0, 0);
        // Terrain starts hidden just under the polished face and rises through it.
        this.root.push(x * SCALE, -0.012, z * SCALE, clamp01(0.04 + Math.hypot(x, z) * 0.035));
        this.move.push(0, 0, 0, 0);
        row[i].push(id++);
      }
    }
    for (let i = 1; i <= n; i++) for (let j = 0; j < i; j++) {
      this.index.push(row[i][j], row[i][j + 1], row[i - 1][j]);
      if (j < i - 1) this.index.push(row[i - 1][j], row[i][j + 1], row[i - 1][j + 1]);
    }
    const loop = [...row.map((r) => r[0]), ...row[n].slice(1), ...row.slice(0, n).reverse().map((r) => r[r.length - 1])].slice(0, -1);
    this.skirt(loop, rock, 0);
    if (g.water) {
      const { color, level, rough = 0.08, glow = 0 } = g.water, w = new THREE.Color(color), start = this.position.length / 3, r = R * 0.985;
      const steps = 12, rows: number[][] = [];
      let k = start;
      for (let i = 0; i <= steps; i++) {
        rows.push([]);
        for (let j = 0; j <= i; j++) {
          const u = i / steps, v = i ? j / i : 0, s = r / R;
          const x = (a[0] + (mix(b[0], d[0], v) - a[0]) * u) * s, z = (a[1] + (mix(b[1], d[1], v) - a[1]) * u) * s;
          this.position.push(x * SCALE, (level + LIFT) * SCALE, z * SCALE);
          this.normal.push(0, 1, 0);
          this.tint.push(w.r, w.g, w.b);
          this.surf.push(rough, 0, glow, glow ? 0 : 1);
          this.root.push(x * SCALE, -0.012, z * SCALE, 0.12);
          this.move.push(0, 0, 0, 0);
          rows[i].push(k++);
        }
      }
      for (let i = 1; i <= steps; i++) for (let j = 0; j < i; j++) {
        this.index.push(rows[i][j], rows[i][j + 1], rows[i - 1][j]);
        if (j < i - 1) this.index.push(rows[i - 1][j], rows[i][j + 1], rows[i - 1][j + 1]);
      }
    }
    return this;
  }

  private skirt(loop: number[], rock: THREE.Color, kind: number) {
    // Cut sides: a lip of topsoil over layered earth.
    const c = new THREE.Color(), soil = rock.clone().multiplyScalar(0.8), deep = rock.clone().multiplyScalar(0.42);
    loop.forEach((top, i) => {
      const next = loop[(i + 1) % loop.length], start = this.position.length / 3;
      const p = [top, next].map((k) => new THREE.Vector3(this.position[k * 3], this.position[k * 3 + 1], this.position[k * 3 + 2]));
      const out = p[1].clone().sub(p[0]).cross(Y).normalize();
      if (out.dot(p[0]) < 0) out.negate();
      [1, 0.72, 0.4, -0.15].forEach((t, j) => p.forEach((q, e) => {
        this.position.push(q.x + out.x * 0.004 * j, q.y * t, q.z + out.z * 0.004 * j);
        this.normal.push(out.x, out.y + (j ? 0 : 0.4), out.z);
        if (j === 0) this.tint.push(...this.tint.slice((e ? next : top) * 3, (e ? next : top) * 3 + 3));
        else { c.lerpColors(soil, deep, j / 3); this.tint.push(c.r, c.g, c.b); }
        this.surf.push(0.95, 0, 0, kind);
        this.root.push(q.x, -0.012, q.z, 0.04);
        this.move.push(0, 0, 0, 0);
      }));
      for (let j = 0; j < 3; j++) {
        const k = start + j * 2, order = p[1].clone().sub(p[0]).cross(new THREE.Vector3(0, -1, 0)).dot(out) > 0;
        this.index.push(...(order ? [k, k + 1, k + 2, k + 1, k + 3, k + 2] : [k, k + 2, k + 1, k + 1, k + 2, k + 3]));
      }
    });
  }

  /**
   * One hexagonal plot, `size` across, cut from a landscape that is described
   * as a whole. `colour` paints one point of it, given its height and how level it is.
   */
  plot(size: number, colour: (x: number, z: number, y: number, level: number, out: THREE.Color) => void, rock: string, sea?: { color: string; level: number; rough: number }) {
    const { scale, lift } = this.site!, n = 20, step = size / Math.sqrt(3) / n, eps = 0.08;
    const c = new THREE.Color(), up = new THREE.Vector3();
    let lowest = 9;
    const sheet = (rings: number, wide: number, put: (x: number, z: number) => void) => {
      const id = new Map<number, number>(), key = (q: number, r: number) => (q + 99) * 200 + r + 99;
      let next = this.position.length / 3;
      for (let q = -rings; q <= rings; q++) for (let r = Math.max(-rings, -q - rings); r <= Math.min(rings, -q + rings); r++) {
        // Rows run along z here, which turns the corners of the hexagon towards it.
        put(r * Math.sin(Math.PI / 3) * wide, (q + r / 2) * wide);
        id.set(key(q, r), next++);
      }
      for (const k of id.keys()) {
        const q = Math.floor(k / 200) - 99, r = (k % 200) - 99, a = id.get(k)!, b = id.get(key(q + 1, r)), d = id.get(key(q, r + 1)), e = id.get(key(q + 1, r - 1));
        if (b != null && d != null) this.index.push(a, b, d);
        if (b != null && e != null) this.index.push(a, e, b);
      }
      return (q: number, r: number) => id.get(key(q, r))!;
    };
    const at = sheet(n, step, (x, z) => {
      const y = this.height(x, z);
      up.set(y - this.height(x + eps, z), eps, y - this.height(x, z + eps)).normalize();
      lowest = Math.min(lowest, y - lift);
      this.position.push(x * scale, y * scale, z * scale);
      this.normal.push(up.x, up.y, up.z);
      colour(x, z, y - lift, up.y, c);
      this.tint.push(c.r, c.g, c.b);
      this.surf.push(0.94, 0, 0, GROUND);
      this.root.push(x * scale, -0.02, z * scale, 0);
      this.move.push(0, 0, 0, 0);
    });
    const loop: number[] = [];
    [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]].forEach(([q, r], i, all) => {
      const [q2, r2] = all[(i + 1) % 6];
      for (let k = 0; k < n; k++) loop.push(at(q * (n - k) + q2 * k, r * (n - k) + r2 * k));
    });
    this.skirt(loop, new THREE.Color(rock), GROUND);
    if (sea && lowest < sea.level + 0.04) {
      const w = new THREE.Color(sea.color);
      sheet(8, size / Math.sqrt(3) / 8, (x, z) => {
        this.position.push(x * scale, (sea.level + lift) * scale, z * scale);
        this.normal.push(0, 1, 0);
        this.tint.push(w.r, w.g, w.b);
        this.surf.push(sea.rough, 0, 0, 1);
        this.root.push(x * scale, -0.02, z * scale, 0.1);
        this.move.push(0, 0, 0, 0);
      });
    }
    return this;
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute("tint", new THREE.Float32BufferAttribute(this.tint, 3));
    g.setAttribute("surf", new THREE.Float32BufferAttribute(this.surf, 4));
    g.setAttribute("root", new THREE.Float32BufferAttribute(this.root, 4));
    g.setAttribute("motion", new THREE.Float32BufferAttribute(this.move, 4));
    g.setIndex(this.index);
    if (this.site) g.computeBoundingSphere();
    else g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.15, 0), 0.85);
    return g;
  }
}
