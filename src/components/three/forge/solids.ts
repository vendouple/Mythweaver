import { Matrix4, Quaternion, Vector3 } from "three";

/**
 * The true shapes of the table's dice, all with a circumradius of 1.
 *
 * Every die here looks the same from each of its faces, so a rotation exists
 * that carries any number onto any other while leaving the outline untouched.
 * `carry` finds it. That is how a throw can be simulated first and still show
 * the number the server rolled, without nudging the die at any point.
 */
export type Face = { ring: number[]; normal: Vector3; centre: Vector3 };
/** Where a value is read from: a face for most dice, the top corner for a d4. */
export type Slot = { value: number; dir: Vector3; frame: Quaternion; face: number };
export type Solid = {
  sides: number;
  points: Vector3[];
  faces: Face[];
  slots: Slot[];
  inradius: number;
  /** How many ways a resting face can be turned and still match itself. */
  turns: number;
};

/** The numbering used on real d20s, as each number's three neighbours. */
export const D20_NEIGHBOURS: Record<number, number[]> = {
  1: [7, 13, 19], 2: [12, 18, 20], 3: [16, 17, 19], 4: [11, 14, 18], 5: [13, 15, 18],
  6: [9, 14, 16], 7: [1, 15, 17], 8: [10, 16, 20], 9: [6, 11, 19], 10: [8, 12, 17],
  11: [4, 9, 13], 12: [2, 10, 15], 13: [1, 5, 11], 14: [4, 6, 20], 15: [5, 7, 12],
  16: [3, 6, 8], 17: [3, 7, 10], 18: [2, 4, 5], 19: [1, 3, 9], 20: [2, 8, 14],
};

const PHI = (1 + Math.sqrt(5)) / 2;

function corners(sides: number): Vector3[] {
  const list: number[][] = [];
  if (sides === 4) list.push([1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1]);
  else if (sides === 6) for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) list.push([x, y, z]);
  else if (sides === 8) for (const s of [-1, 1]) list.push([s, 0, 0], [0, s, 0], [0, 0, s]);
  else if (sides === 10) {
    // The kites stay flat only at this height for the zigzag belt.
    const belt = Math.tan(Math.PI / 10) ** 2;
    list.push([0, 1, 0], [0, -1, 0]);
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5;
      list.push([Math.cos(a) * 0.95, i % 2 ? -belt : belt, Math.sin(a) * 0.95]);
    }
    return list.map((p) => new Vector3(...(p as [number, number, number])));
  } else if (sides === 12) {
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) list.push([x, y, z]);
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      list.push([0, a / PHI, b * PHI], [a / PHI, b * PHI, 0], [a * PHI, 0, b / PHI]);
    }
  } else {
    for (const a of [-1, 1]) for (const b of [-1, 1]) list.push([0, a, b * PHI], [a, b * PHI, 0], [a * PHI, 0, b]);
  }
  return list.map((p) => new Vector3(...(p as [number, number, number])).normalize());
}

/** Faces of a convex body, found from its corners. Rings run anticlockwise seen from outside. */
function hull(points: Vector3[]): Face[] {
  const found = new Map<string, Face>();
  const n = new Vector3(), e = new Vector3();
  for (let i = 0; i < points.length; i++)
    for (let j = i + 1; j < points.length; j++)
      for (let k = j + 1; k < points.length; k++) {
        n.subVectors(points[j], points[i]).cross(e.subVectors(points[k], points[i]));
        if (n.length() < 1e-6) continue;
        n.normalize();
        if (n.dot(points[i]) < 0) n.negate();
        const d = n.dot(points[i]);
        if (points.some((p) => n.dot(p) > d + 1e-5)) continue;
        const ring = points.flatMap((p, q) => (Math.abs(n.dot(p) - d) < 1e-5 ? [q] : []));
        const key = ring.join();
        if (found.has(key)) continue;
        const centre = ring.reduce((sum, q) => sum.add(points[q]), new Vector3()).divideScalar(ring.length);
        const u = points[ring[0]].clone().sub(centre).normalize(), v = n.clone().cross(u);
        const angle = (q: number) => {
          const p = points[q].clone().sub(centre);
          return (Math.atan2(p.dot(v), p.dot(u)) + 7) % (2 * Math.PI);
        };
        found.set(key, { ring: [...ring].sort((a, b) => angle(a) - angle(b)), normal: n.clone(), centre });
      }
  return [...found.values()];
}

function frame(dir: Vector3, towards: Vector3) {
  const y = towards.clone().addScaledVector(dir, -towards.dot(dir)).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(y.clone().cross(dir), y, dir));
}

function numberD20(faces: Face[]) {
  const near = faces.map((f) => faces.flatMap((g, i) => (f !== g && f.ring.filter((p) => g.ring.includes(p)).length === 2 ? [i] : [])));
  const order = [0];
  for (const i of order) for (const j of near[i]) if (!order.includes(j)) order.push(j);
  const value = Array<number>(20).fill(0);
  const place = (step: number): boolean => {
    if (step === 20) return true;
    const i = order[step];
    const known = near[i].filter((j) => value[j]);
    const options = known.length ? D20_NEIGHBOURS[value[known[0]]] : [1];
    for (const n of options) {
      if (value.includes(n) || known.some((j) => !D20_NEIGHBOURS[value[j]].includes(n))) continue;
      value[i] = n;
      if (place(step + 1)) return true;
      value[i] = 0;
    }
    return false;
  };
  place(0);
  return value;
}

/** Spread low and high numbers around, with opposite faces adding up to sides + 1. */
function numberPairs(dirs: Vector3[]) {
  const value = Array<number>(dirs.length).fill(0);
  let next = 0;
  dirs.forEach((d, i) => {
    if (value[i]) return;
    const n = next % 2 ? dirs.length - next : next + 1;
    next++;
    value[i] = n;
    const other = dirs.findIndex((e) => e.dot(d) < -0.999);
    if (other >= 0) value[other] = dirs.length + 1 - n;
  });
  return value;
}

function build(sides: number): Solid {
  const points = corners(sides);
  const faces = hull(points);
  let slots: Slot[];
  if (sides === 4) {
    slots = points.map((p, i) => ({ value: i + 1, dir: p.clone(), frame: frame(p, points[(i + 1) % 4]), face: faces.findIndex((f) => !f.ring.includes(i)) }));
  } else {
    const value = sides === 20 ? numberD20(faces) : numberPairs(faces.map((f) => f.normal));
    slots = faces.map((f, i) => {
      // A kite has one odd corner: the pole. Every other face can start anywhere.
      const start = sides === 10 ? f.ring.find((q) => q < 2)! : f.ring[0];
      return { value: value[i], dir: f.normal, frame: frame(f.normal, points[start].clone().sub(f.centre)), face: i };
    });
  }
  return {
    sides, points, faces, slots,
    inradius: faces[0].normal.dot(faces[0].centre),
    turns: sides === 10 ? 1 : sides === 4 ? 3 : faces[0].ring.length,
  };
}

const cache = new Map<number, Solid>();
/** Unusual dice (d3, d100…) borrow the nearest real body. */
const bodyFor = (sides: number) =>
  [4, 6, 8, 10, 12, 20].includes(sides) ? sides : sides < 6 ? 6 : sides % 10 === 0 ? 10 : 20;
export function solid(sides: number): Solid {
  const key = bodyFor(sides);
  let body = cache.get(key);
  if (!body) cache.set(key, (body = build(key)));
  return body;
}

/** The slot pointing most nearly along a direction in the die's own space. */
export function slotAlong(body: Solid, dir: Vector3) {
  return body.slots.reduce((a, b) => (b.dir.dot(dir) > a.dir.dot(dir) ? b : a));
}

export const slotFor = (body: Solid, value: number) =>
  body.slots.find((s) => s.value === value) ?? body.slots[(((value - 1) % body.slots.length) + body.slots.length) % body.slots.length];

/** Rotation in the die's own space that puts `to` exactly where `from` is now. */
export const carry = (from: Slot, to: Slot) => from.frame.clone().multiply(to.frame.clone().invert());

/** Orientation that shows a value to a camera looking down -Z, upright. */
export const facing = (body: Solid, value: number) => slotFor(body, value).frame.clone().invert();
