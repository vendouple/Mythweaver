import * as T from "three";
import { canvasTexture, mulberry32 } from "./sceneKit";

const hull = new T.IcosahedronGeometry(1, 0);
const positions = hull.getAttribute("position");
const V = T.Vector3,
  Q = T.Quaternion;
const faces = Array.from({ length: 20 }, (_, i) => {
  const tri = [0, 1, 2].map((k) => new V().fromBufferAttribute(positions, i * 3 + k));
  const mid = tri.reduce((p, q) => p.add(q), new V()).divideScalar(3);
  const z = mid.clone().normalize(),
    y = tri[0].clone().sub(mid).normalize();
  const basis = new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(y.clone().cross(z), y, z));
  return { tri, mid, z, basis, value: 0 };
});
let rank = 0;
for (const f of faces)
  if (!f.value) {
    f.value = [20, 7, 13, 5, 18, 2, 11, 17, 12, 6][rank++];
    faces.find((g) => g.z.dot(f.z) < -0.999)!.value = 21 - f.value;
  }
export const facing = (n: number) =>
  faces
    .find((f) => f.value === n)!
    .basis.clone()
    .invert();

export function cutStone() {
  const xyz: number[] = [],
    uv: number[] = [];
  const along = new Map<string, T.Vector3[]>(),
    ends = new Map<string, T.Vector3[]>();
  const key = (p: T.Vector3) => p.toArray().join(",");
  function facet(a: T.Vector3, b: T.Vector3, c: T.Vector3) {
    if (b.clone().sub(a).cross(c.clone().sub(a)).dot(a) < 0) [b, c] = [c, b];
    xyz.push(...a.toArray(), ...b.toArray(), ...c.toArray());
    uv.push(0.002, 0.998, 0.002, 0.998, 0.002, 0.998);
  }
  for (const { tri, mid, value } of faces) {
    const inner = tri.map((p) => p.clone().lerp(mid, 0.046));
    inner.forEach((p, i) => {
      xyz.push(...p.toArray());
      uv.push(
        (((value - 1) % 5) + [0.5, 0.035, 0.965][i]) / 5,
        1 - (Math.floor((value - 1) / 5) + [0.05, 0.856, 0.856][i]) / 4,
      );
    });
    inner.forEach((p, i) => {
      const a = key(tri[i]),
        b = key(tri[(i + 1) % 3]),
        edge = [a, b].sort().join("/");
      const corners = ends.get(a) ?? [];
      corners.push(p);
      ends.set(a, corners);
      const pair = along.get(edge),
        q = inner[(i + 1) % 3];
      if (pair) {
        facet(p, q, pair[0]);
        facet(p, pair[0], pair[1]);
      } else along.set(edge, [p, q]);
    });
  }
  for (const points of ends.values()) {
    const c = points.reduce((p, q) => p.add(q), new V()).divideScalar(5);
    const u = points[0].clone().sub(c),
      v = c.clone().cross(u);
    const angle = (p: T.Vector3) => Math.atan2(p.dot(v), p.dot(u));
    points.sort((a, b) => angle(a) - angle(b));
    points.forEach((p, i) => facet(c, p, points[(i + 1) % 5]));
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  const map = canvasTexture(
    2000,
    1600,
    (c) => {
      const rand = mulberry32(793);
      for (let n = 1; n <= 20; n++) {
        c.save();
        c.translate(((n - 1) % 5) * 400, Math.floor((n - 1) / 5) * 400);
        const g = c.createLinearGradient(60, 80, 245, 352);
        g.addColorStop(0, "#597188");
        g.addColorStop(0.43, "#17273c");
        g.addColorStop(1, "#090b19");
        c.fillStyle = g;
        c.fillRect(0, 0, 400, 400);
        for (let i = 0; i < 190; i++) {
          const y = i * 2;
          c.strokeStyle = i % 21 ? "#afdbff17" : "#edbb7670";
          c.lineWidth = rand() * 1.7;
          c.beginPath();
          c.moveTo(0, y);
          c.bezierCurveTo(140, y + Math.sin(y * 0.021) * 90, 240, y - 130, 400, y);
          c.stroke();
        }
        for (let i = 0; i < 2400; i++) {
          c.fillStyle = rand() < 0.5 ? "#ffffff21" : "#00000044";
          c.fillRect(rand() * 400, rand() * 400, 1 + rand() * 2, 1);
        }
        for (const s of [1, 0.94, 0.81]) {
          c.save();
          c.translate(200, 235);
          c.scale(s, s);
          c.strokeStyle = "#eec178";
          c.lineWidth = s === 1 ? 9 : 2;
          c.beginPath();
          c.moveTo(0, -215);
          c.lineTo(-186, 107);
          c.lineTo(186, 107);
          c.closePath();
          c.stroke();
          for (let k = 0; k < 3; k++) {
            c.rotate((Math.PI * 2) / 3);
            c.fillStyle = "#ffd896";
            c.beginPath();
            c.moveTo(0, -199);
            c.lineTo(7, -173);
            c.lineTo(0, -153);
            c.lineTo(-7, -173);
            c.fill();
            if (s === 0.94) for (let j = -11; j <= 11; j++) c.fillRect(j * 10, 95, 1, j % 5 ? 5 : 9);
          }
          c.restore();
        }
        c.textAlign = "center";
        c.font = "bold " + (n < 10 ? 139 : 111) + "px Georgia,serif";
        c.shadowBlur = 9;
        c.shadowColor = "#02020b";
        c.lineWidth = 9;
        c.strokeStyle = "#160d12";
        c.strokeText(String(n), 200, 277);
        c.fillStyle = "#ffe2a2";
        c.fillText(String(n), 200, 277);
        if (n === 6 || n === 9) c.fillRect(180, 286, 40, 5);
        c.restore();
      }
      c.fillStyle = "#d79d50";
      c.fillRect(0, 0, 18, 18);
    },
    true,
  );
  map.anisotropy = 4;
  return { geometry, map };
}

let ready: Promise<typeof import("@dimforge/rapier3d-compat")> | undefined;
export function warmPhysics() {
  return (ready ??= import("@dimforge/rapier3d-compat").then(async (R) => {
    await R.init();
    return R;
  }));
}
type Pose = { p: T.Vector3; q: T.Quaternion };
export type Throw = Awaited<ReturnType<typeof cast>>;
export async function cast(values: (number | null)[], flick = 0) {
  for (let i = 0; i < 5; i++) {
    const result = await simulate(values, flick);
    if (result.flat) return result;
  }
  throw Error("No flat landing");
}
async function simulate(values: (number | null)[], flick: number) {
  const R = await warmPhysics();
  const world = new R.World({ x: 0, y: -34, z: 0 });
  world.timestep = 1 / 120;
  try {
    world.createCollider(
      R.ColliderDesc.cuboid(25, 0.1, 25).setTranslation(0, -0.1, 0).setFriction(0.75).setRestitution(0.28),
    );
    const bodies = values.map((_, i) => {
      const offset = i - (values.length - 1) / 2;
      const body = world.createRigidBody(
        R.RigidBodyDesc.dynamic()
          .setTranslation(offset * 2.55, 3.1 + Math.random(), -0.8)
          .setRotation(new Q().random())
          .setLinvel(-offset * 1.8 + flick, -1, 1.7)
          .setAngvel({ x: 7 + Math.random() * 5, y: 3, z: -4 + Math.random() * 8 - flick * 2 })
          .setAngularDamping(1.65)
          .setLinearDamping(0.72)
          .setCcdEnabled(true),
      );
      world.createCollider(
        R.ColliderDesc.convexHull(new Float32Array(positions.array))!.setFriction(0.72).setRestitution(0.35),
        body,
      );
      return body;
    });
    const tracks: Pose[][] = values.map(() => []),
      hits: { step: number; power: number; pair: boolean }[] = [];
    let last = -10;
    for (let step = 0; step < 480; step++) {
      const speed = bodies.map((b) => b.linvel().y);
      world.step();
      bodies.forEach((b, i) => {
        const p = b.translation(),
          q = b.rotation();
        tracks[i].push({ p: new V(p.x, p.y, p.z), q: new Q(q.x, q.y, q.z, q.w) });
        const power = b.linvel().y - speed[i];
        const pair =
          i > 0 &&
          tracks[i - 1][step].p.distanceTo(tracks[i][step].p) < 1.93 &&
          step > 0 &&
          tracks[i - 1][step - 1].p.distanceTo(tracks[i][step - 1].p) >= 1.93;
        if ((power > 0.48 || pair) && step - last > 6) {
          hits.push({ step, power, pair });
          last = step;
        }
      });
      if (
        step > 105 &&
        bodies.every(
          (b) =>
            b.linvel().x ** 2 + b.linvel().y ** 2 + b.linvel().z ** 2 < 0.001 &&
            new V().copy(b.angvel()).length() < 0.05,
        )
      )
        break;
    }
    let flat = true;
    const result = tracks.map((track, i) => {
      const end = track[track.length - 1],
        up = new V(0, 1, 0).applyQuaternion(end.q.clone().invert());
      const top = faces.reduce((a, b) => (a.z.dot(up) > b.z.dot(up) ? a : b));
      if (top.z.dot(up) < 0.997) flat = false;
      const n = values[i] ?? top.value;
      // This one symmetry applies to every sample, including the launch.
      const rotation = top.basis.clone().multiply(facing(n));
      if (values[i] != null) {
        // A triangle has three equivalent orientations. Pick the most legible.
        const north = new V(0, 1, 0).applyQuaternion(top.basis).applyQuaternion(end.q);
        const yaw = Math.atan2(north.x, -north.z);
        const turn = (Math.round(yaw / ((Math.PI * 2) / 3)) * Math.PI * 2) / 3;
        rotation.premultiply(new Q().setFromAxisAngle(top.z, turn));
      }
      for (const pose of track) pose.q.multiply(rotation);
      return n;
    });
    const length = tracks[0].length - 1;
    return {
      flat,
      result,
      hits,
      length,
      tracks,
      sample(i: number, t: number, obj: T.Object3D) {
        const at = T.MathUtils.clamp(t, 0, 1) * length,
          k = Math.floor(at),
          a = tracks[i][k],
          b = tracks[i][Math.min(length, k + 1)];
        obj.position.lerpVectors(a.p, b.p, at - k);
        obj.quaternion.slerpQuaternions(a.q, b.q, at - k);
      },
    };
  } finally {
    world.free();
  }
}
