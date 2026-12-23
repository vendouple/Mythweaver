import { Object3D, Quaternion, Vector3 } from "three";
import { carry, slotAlong, slotFor, solid, type Solid } from "./solids";
import { mix, seeded, TAU } from "./util";

/**
 * Throws are simulated ahead of time and played back in real time.
 *
 * Nothing is damped, stretched or steered. A few launches are simulated and the
 * most satisfying tumble wins. That choice only looks at the motion, never at
 * which number came up, so it cannot favour a result.
 */
export const TABLE = {
  gravity: 120,
  bounce: 0.5,
  friction: 0.38,
  /** Distance from the centre to each of the six walls. */
  arena: 5.4,
};
/** Edge rounding shared by the collider and the visible die. Slim dice are cut sharper. */
export const roundOf = (body: Solid) => Math.min(0.07, body.inradius * 0.09);
const HZ = 240;
const EVERY = 2;
/** Recorded poses per second. */
export const RATE = HZ / EVERY;

export type Pose = { p: Vector3; q: Quaternion };
export type Hit = { at: number; power: number; die: number; kind: "table" | "wall" | "die"; p: Vector3 };
export type Launch = {
  sides?: number;
  /** One entry per die. `null` reads whatever lands on top. */
  values: (number | null)[];
  seed?: string | number;
  /** Continue from a pose already on screen instead of entering from the side. */
  from?: Pose;
  /** Release velocity across the table, from a drag. */
  push?: { x: number; z: number };
  arena?: number;
  tries?: number;
};
export type Throw = {
  body: Solid;
  results: number[];
  tracks: Pose[][];
  hits: Hit[];
  seconds: number;
  sample(die: number, seconds: number, out: Pick<Object3D, "position" | "quaternion">): void;
};

type Rapier = typeof import("@dimforge/rapier3d-compat");
let ready: Promise<Rapier> | undefined;
export function warmPhysics() {
  return (ready ??= import("@dimforge/rapier3d-compat").then(async (R) => {
    await R.init();
    return R;
  }));
}

const UP = new Vector3(0, 1, 0);
/** Speed gravity takes away in one step. */
const FALL = new Vector3(0, TABLE.gravity / HZ, 0);

/** How far out a point is, measured towards the nearest of the six walls. */
export const reach = (p: { x: number; z: number }) =>
  Math.max(...[0, 1, 2, 3, 4, 5].map((i) => p.x * Math.cos((i * TAU) / 6) + p.z * Math.sin((i * TAU) / 6)));

/** A handful is released in two layers, so no die starts inside a wall or another die. */
function crowded(i: number, count: number, arena: number, rand: () => number) {
  const layer = i % 2, inLayer = Math.ceil((count - layer) / 2), row = (i - layer) / 2 - (inLayer - 1) / 2;
  const p = new Vector3(-arena, 2.6 + layer * 2.3 + rand() * 0.2, row * 2.15);
  while (reach(p) > arena - 1.08 && p.x < arena) p.x += 0.05;
  return p;
}

type Take = { tracks: Pose[][]; hits: Hit[]; flat: boolean; score: number };

function simulate(R: Rapier, body: Solid, launch: Launch, rand: () => number): Take {
  const count = launch.values.length;
  const arena = launch.arena ?? TABLE.arena;
  const world = new R.World({ x: 0, y: -TABLE.gravity, z: 0 });
  world.timestep = 1 / HZ;
  try {
    world.createCollider(
      R.ColliderDesc.cuboid(40, 1, 40).setTranslation(0, -1, 0).setFriction(TABLE.friction).setRestitution(TABLE.bounce),
    );
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6;
      const q = new Quaternion().setFromAxisAngle(UP, -a);
      world.createCollider(
        R.ColliderDesc.cuboid(0.5, 8, arena)
          .setTranslation(Math.cos(a) * (arena + 0.5), 8, Math.sin(a) * (arena + 0.5))
          .setRotation(q).setFriction(0.25).setRestitution(0.45),
      );
    }
    const round = roundOf(body), shrink = 1 - round / body.inradius;
    const cloud = new Float32Array(body.points.flatMap((p) => p.clone().multiplyScalar(shrink).toArray()));
    const push = launch.push;
    const heading = push ? Math.atan2(push.z, push.x) : (rand() - 0.5) * 0.5;
    const speed = push ? Math.min(20, Math.max(7, Math.hypot(push.x, push.z))) : 12 + rand() * 5;
    const bodies = launch.values.map((_, i) => {
      const lane = i - (count - 1) / 2;
      const start = launch.from
        ? launch.from.p
        : count > 2 ? crowded(i, count, arena, rand)
        : new Vector3(-arena * 0.72 - (i % 2) * 0.6, 2.7 + rand() * 0.7 + (i % 2) * 0.9, lane * Math.min(2.25, (arena * 1.5) / count) + 0.2);
      const turn = launch.from ? launch.from.q : new Quaternion(rand() - 0.5, rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
      const v = speed * mix(0.88, 1.12, rand());
      const dir = heading + (rand() - 0.5) * 0.25 - lane * 0.06;
      // Spin mostly forward along the direction of travel, like a die leaving a hand.
      const spin = v * mix(1.35, 2.1, rand());
      const rb = world.createRigidBody(
        R.RigidBodyDesc.dynamic()
          .setTranslation(start.x, start.y, start.z)
          .setRotation(turn)
          .setLinvel(Math.cos(dir) * v, launch.from ? 9 + rand() * 4 : -2 - rand() * 3, Math.sin(dir) * v)
          .setAngvel({ x: Math.sin(dir) * spin + (rand() - 0.5) * 9, y: (rand() - 0.5) * 12, z: -Math.cos(dir) * spin + (rand() - 0.5) * 9 })
          .setLinearDamping(0)
          .setAngularDamping(0.15)
          .setCcdEnabled(true),
      );
      const shape = R.ColliderDesc.roundConvexHull(cloud, round) ?? R.ColliderDesc.ball(body.inradius);
      world.createCollider(shape.setFriction(TABLE.friction).setRestitution(TABLE.bounce).setDensity(1), rb);
      return { rb };
    });
    const tracks: Pose[][] = bodies.map(() => []);
    const hits: Hit[] = [];
    const last = bodies.map(() => -1);
    const spun = bodies.map(() => 0);
    let quiet = 0;
    const record = () => bodies.forEach(({ rb }, i) => {
      const p = rb.translation(), q = rb.rotation();
      const pose = { p: new Vector3(p.x, p.y, p.z), q: new Quaternion(q.x, q.y, q.z, q.w) };
      const before = tracks[i][tracks[i].length - 1];
      if (before && last[i] >= 0) spun[i] += before.q.angleTo(pose.q);
      tracks[i].push(pose);
    });
    record();
    const speedOf = (i: number) => { const v = bodies[i].rb.linvel(); return new Vector3(v.x, v.y, v.z); };
    for (let step = 1; step <= HZ * 5; step++) {
      const before = bodies.map((_, i) => speedOf(i));
      world.step();
      // The engine reports no event for the first, hardest landing, so impacts are read
      // from the motion itself: any speed change gravity cannot explain.
      const jolts = bodies.map((_, i) => speedOf(i).sub(before[i]).add(FALL));
      jolts.forEach((jolt, die) => {
        const power = jolt.length();
        if (power < 0.9) return;
        const { x, y, z } = bodies[die].rb.translation();
        const p = new Vector3(x, y, z);
        const touching = jolts.some((other, i) => i !== die && other.length() > 0.9 && p.distanceTo(bodies[i].rb.translation() as Vector3) < 2.1);
        const kind = jolt.y > power * 0.55 ? "table" : touching ? "die" : "wall";
        const at = step / HZ;
        const recent = at - last[die] < 0.028 ? hits.filter((h) => h.die === die).pop() : undefined;
        if (recent) {
          if (power > recent.power) { recent.power = power; recent.kind = kind; }
          return;
        }
        last[die] = at;
        if (kind === "table") {
          const q = bodies[die].rb.rotation();
          const turn = new Quaternion(q.x, q.y, q.z, q.w);
          p.add(body.points.map((c) => c.clone().applyQuaternion(turn)).reduce((m, c) => (c.y < m.y ? c : m))).setY(0);
        }
        hits.push({ at, power, die, kind, p });
      });
      if (step % EVERY === 0) record();
      const still = bodies.every(({ rb }) => {
        const v = rb.linvel(), w = rb.angvel();
        return Math.hypot(v.x, v.y, v.z) < 0.09 && Math.hypot(w.x, w.y, w.z) < 0.14;
      });
      quiet = still ? quiet + 1 : 0;
      if (quiet > HZ * 0.06) break;
    }
    const seconds = (tracks[0].length - 1) / RATE;
    let flat = true, score = 0;
    tracks.forEach((track, i) => {
      const end = track[track.length - 1];
      const up = UP.clone().applyQuaternion(end.q.clone().invert());
      if (slotAlong(body, up).dir.dot(up) < 0.997 || track.some(({ p }) => reach(p) > arena)) flat = false;
      // A long tumble, a late rock onto the final face, and a finish near the middle.
      const late = track[Math.max(0, track.length - 1 - Math.round(RATE * 0.32))].q.angleTo(end.q);
      score += Math.min(2.6, spun[i] / TAU) + Math.min(0.9, late) * 0.9 - Math.max(0, Math.hypot(end.p.x, end.p.z) - 1.2) * (launch.arena ? 0.2 : 0.35);
    });
    score = score / count - Math.max(0, seconds - 2.2) * 1.5 - Math.max(0, 1.1 - seconds) * 1.5;
    return { tracks, hits, flat, score: flat && quiet ? score : -100 };
  } finally {
    world.free();
  }
}

export async function toss(launch: Launch): Promise<Throw> {
  const R = await warmPhysics();
  const body = solid(launch.sides ?? 20);
  const rand = seeded(launch.seed ?? Math.floor(Math.random() * 2 ** 31));
  const tries = launch.tries ?? (launch.values.length > 2 ? 6 : 10);
  let best: Take | undefined;
  let slice = performance.now();
  for (let i = 0; i < tries * 3 && (i < tries || !best || best.score < -50); i++) {
    const take = simulate(R, body, launch, rand);
    if (!best || take.score > best.score) best = take;
    if (performance.now() - slice > 9) {
      await new Promise((r) => setTimeout(r));
      slice = performance.now();
    }
  }
  const { tracks, hits } = best!;
  const results = tracks.map((track, i) => {
    const end = track[track.length - 1];
    const up = UP.clone().applyQuaternion(end.q.clone().invert());
    const top = slotAlong(body, up);
    const wanted = launch.values[i];
    // A die already on screen must keep the pose it is thrown from.
    if (wanted == null && launch.from) return top.value;
    const remap = wanted == null ? new Quaternion() : carry(top, slotFor(body, wanted));
    // Of the equal ways to seat this number, take the one that reads upright from the front.
    const reading = new Vector3(0, 1, 0).applyQuaternion(top.frame).applyQuaternion(end.q);
    const step = TAU / body.turns;
    const yaw = Math.round(Math.atan2(reading.x, -reading.z) / step) * step;
    remap.premultiply(new Quaternion().setFromAxisAngle(top.dir, yaw));
    for (const pose of track) pose.q.multiply(remap);
    return wanted ?? top.value;
  });
  const seconds = (tracks[0].length - 1) / RATE;
  return {
    body, results, tracks, hits, seconds,
    sample(die, time, out) {
      const track = tracks[die];
      const at = Math.min(track.length - 1, Math.max(0, time * RATE));
      const k = Math.floor(at);
      const a = track[k], b = track[Math.min(track.length - 1, k + 1)];
      out.position.lerpVectors(a.p, b.p, at - k);
      out.quaternion.slerpQuaternions(a.q, b.q, at - k);
    },
  };
}
