import * as THREE from "three/webgpu";
import { dieGeometry, faceFrame, gridFor, numeralTexture } from "./dieBody";
import { airOf, genreOfFace, landscape } from "./genres";
import { slotFor, solid } from "./solids";
import { cloudBanks, openStudio, X, Y, yieldFrame, Z, type FateFrame, type Landing, type Stage } from "./studio";
import { dieMaterial, landMaterial } from "./surfaces";
import { toss, warmPhysics, type Pose, type Throw } from "./throw";
import { approach, clamp01, hashString, mix, seeded, smooth } from "./util";

/** Height at which the die floats, and how long it rests on the table before it rises. */
const HOVER = 1.95, HOLD = 0.6;
const ARENA = 3.3;

type Land = { mesh: THREE.Mesh; dir: THREE.Vector3; /** Place in the growing order, 0 at the landed face and 1 opposite it. */ order: number };

/**
 * The main menu: one die carrying a different world on each face. It is thrown,
 * comes to rest, rises, and every land on it grows at once. Throwing it again
 * folds them away.
 */
export async function createMenu(mount: HTMLElement, reduced: boolean, signal: AbortSignal): Promise<Stage | undefined> {
  const air = airOf("none"), seed = hashString("none"), chance = seeded(seed + 5);
  const opened = await openStudio(mount, air, {
    fov: 30, reach: 3.5, flat: 5, reduced, audible: () => localStorage.getItem("mythweaver.portalSound") === "1",
  }, signal);
  if (!opened) return;
  const studio = opened;
  const { scene, camera, d, key, rim, fill, heart, keep, view } = studio;

  /* The die and its twenty lands ---------------------------------------------------- */
  const body = solid(20), family = getComputedStyle(document.documentElement).getPropertyValue("--font-display").trim() || "Georgia, serif";
  const world = new THREE.Group();
  scene.add(world);
  const die = new THREE.Mesh(keep(dieGeometry(20)), keep(dieMaterial(d, keep(numeralTexture(20, "plain", family)), { cols: gridFor(body) })));
  die.castShadow = die.receiveShadow = true;
  die.frustumCulled = false;
  die.userData = { glow: 0, dim: 0, face: -1 };
  world.add(die);
  const ground = keep(landMaterial(d)), lands: Land[] = [];
  for (const slot of body.slots) {
    const face = body.faces[slot.face];
    const mesh = new THREE.Mesh(keep(landscape(slot.value, seed)), ground);
    const y = Y.clone().applyQuaternion(faceFrame(body, slot.face));
    mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(face.normal.clone().cross(y), face.normal, y));
    mesh.position.copy(face.centre).multiplyScalar(0.999);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.userData = { grow: 0, wither: 0 };
    world.add(mesh);
    lands.push({ mesh, dir: face.normal.clone(), order: 0 });
    if (lands.length % 3 === 0) await yieldFrame();
    if (signal.aborted) return void studio.dispose();
  }
  const { drift: clouds } = studio.makeClouds(cloudBanks(8, chance, () => 1.5 + chance() * 0.22, (i) => (i % 3 === 2 ? -0.95 - chance() * 0.2 : 0.72 + chance() * 0.42)));

  /* Light: one clear night, always the same ------------------------------------------- */
  key.position.set(-0.62, 0.78, 0.5).normalize().multiplyScalar(9).add(Y);
  key.target.position.copy(Y);
  key.intensity = air.sunPower;
  key.color.copy(d.sunColor.value);
  d.sunDir.value.set(-0.45, 0.3, -0.85).normalize();
  rim.intensity = 1.5;
  fill.color.copy(d.horizon.value).lerp(d.sky.value, 0.4);
  fill.groundColor.copy(d.stone.value).lerp(d.horizon.value, 0.35);
  fill.intensity = air.fill;
  heart.color.set(air.accent);
  scene.environmentIntensity = 0.62 * air.fill;
  studio.renderer.toneMappingExposure = 1.05;

  /* Throwing ----------------------------------------------------------------------------- */
  let roll: { roll: Throw; start: number; next: number } | undefined, wanted: { push: { x: number; z: number }; since: number } | undefined;
  let job = 0;
  const rest = { p: new THREE.Vector3(0, HOVER, 0), q: new THREE.Quaternion() };
  const from = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  const pose = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() };
  /** Seconds since the die came to rest, driving lift and turning. */
  let calm = 99, bloomed = 0, clock = 0, before = 0;
  const settle = (r: Throw) => {
    const end: Pose = r.tracks[0][r.tracks[0].length - 1];
    rest.p.copy(end.p);
    rest.q.copy(end.q);
    rank();
  };
  const rank = () => {
    const up = Y.clone().applyQuaternion(rest.q.clone().invert());
    [...lands].sort((a, b) => b.dir.dot(up) - a.dir.dot(up)).forEach((land, i) => (land.order = i / 19));
    die.userData.face = body.slots.reduce((a, b) => (b.dir.dot(up) > a.dir.dot(up) ? b : a)).face;
  };
  if (reduced) {
    rest.q.copy(slotFor(body, 20).frame).invert().premultiply(new THREE.Quaternion().setFromAxisAngle(X, -Math.PI / 2));
    rank();
    await warmPhysics().catch(() => undefined);
  } else {
    const opening = await toss({ values: [null], arena: ARENA, tries: 12 });
    settle(opening);
    roll = { roll: opening, start: 0.25, next: 0 };
    calm = -1;
  }
  if (signal.aborted) return void studio.dispose();

  const tell = (value: number) => dispatchEvent(new CustomEvent<Landing>("myth:land", { detail: { value, theme: genreOfFace(value) } }));
  const onRoll = (e: Event) => {
    if (roll || wanted) return;
    if (reduced) {
      // Without motion the new face is simply there.
      const mine = ++job;
      void toss({ values: [null], arena: ARENA }).then((next) => {
        if (signal.aborted || mine !== job) return;
        settle(next);
        if (last) draw(last[0], 0, last[1]);
        tell(next.results[0]);
      }).catch(() => undefined);
      return;
    }
    const flick = Number((e as CustomEvent).detail) || 0;
    wanted = { since: 0, push: flick ? { x: flick * 5, z: -3 } : { x: (Math.random() - 0.5) * 14, z: -5 - Math.random() * 5 } };
    from.p.copy(world.position);
    from.q.copy(world.quaternion);
    const mine = ++job;
    void toss({ values: [null], from: { p: from.p.clone(), q: from.q.clone() }, push: wanted.push, arena: ARENA }).then((next) => {
      const launch = () => {
        if (signal.aborted || mine !== job) return;
        // The lands fold away before the die leaves the air.
        if (bloomed > 0.02) return void setTimeout(launch, 16);
        settle(next);
        wanted = undefined;
        roll = { roll: next, start: before, next: 0 };
        calm = -1;
      };
      launch();
    }).catch(() => { wanted = undefined; });
  };
  addEventListener("myth:roll", onRoll);

  /* Camera ----------------------------------------------------------------------------------- */
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), above = new THREE.Vector3(), front = new THREE.Vector3();
  const lean = { x: 0, y: 0, tx: 0, ty: 0 };
  const onMove = (e: PointerEvent) => { lean.tx = e.clientX / innerWidth - 0.5; lean.ty = e.clientY / innerHeight - 0.5; };
  if (!reduced) addEventListener("pointermove", onMove, { passive: true });
  let near = roll ? 0 : 1;
  const frameShot = (dt: number) => {
    const aspect = view.wide / view.tall, tight = Math.max(1, 1.12 / aspect), far = 6.5 * tight;
    // The throw is watched from over the table, the world from beside it.
    near += ((roll || calm < HOLD * 0.7 ? 0 : 1) - near) * (reduced ? 1 : approach(dt, 1.7));
    const s = near * near * (3 - 2 * near);
    d.setback.value = far * (1 - 1 / tight);
    above.set(0, Math.sin(1.0) * 7.6 * tight, Math.cos(1.0) * 7.6 * tight);
    front.set(Math.sin(clock * 0.05) * 0.5, HOVER + Math.sin(0.13) * far, Math.cos(0.13) * far);
    eye.lerpVectors(above, front, s);
    look.set(0, mix(0.35, HOVER - 0.14, s), 0).lerp(rest.p, (1 - s) * 0.45);
    lean.x += (lean.tx - lean.x) * approach(dt, 3);
    lean.y += (lean.ty - lean.y) * approach(dt, 3);
    eye.x += lean.x * 1.3;
    eye.y -= lean.y * 0.8;
    studio.shake.now *= Math.exp(-dt * 7);
    eye.x += Math.sin(clock * 71) * studio.shake.now;
    eye.y += Math.sin(clock * 83 + 1) * studio.shake.now;
    camera.position.copy(eye);
    camera.lookAt(look);
    studio.slide(aspect < 0.95 ? 0 : 0.2, 0);
  };

  /* Frame ------------------------------------------------------------------------------------- */
  const turn = new THREE.Quaternion(), hang = new THREE.Vector3();
  let turned = 0, last: [number, FateFrame] | undefined;
  const place = (t: number, dt: number) => {
    if (roll) {
      const at = t - roll.start, { roll: r } = roll;
      r.sample(0, at, pose);
      world.position.copy(pose.position);
      world.quaternion.copy(pose.quaternion);
      while (roll.next < r.hits.length && r.hits[roll.next].at <= at) studio.strike(r.hits[roll.next], roll.next++);
      if (at >= r.seconds) {
        calm = at - r.seconds;
        tell(r.results[0]);
        roll = undefined;
        studio.ripple(rest.p.x, rest.p.z, 0.5);
        studio.say("d20-seat", 0.7);
      } else calm = -1;
    } else calm += dt;
    if (calm < 0) { turned = 0; return; }
    if (wanted) {
      // A breath in before the throw.
      wanted.since += dt;
      world.quaternion.copy(from.q);
      world.position.copy(from.p);
      world.position.y += Math.sin(clamp01(wanted.since / 0.45) * Math.PI) * 0.22;
      return;
    }
    // Rise from the table and turn slowly, tipping the landed face towards the viewer.
    const lifted = reduced ? 1 : smooth(HOLD, HOLD + 1.5, calm);
    turned = reduced ? 0.35 : Math.max(0, calm - HOLD - 0.6);
    world.quaternion.copy(rest.q).premultiply(turn.setFromAxisAngle(X, 0.78 * lifted))
      .premultiply(turn.setFromAxisAngle(Z, turned * 0.035))
      .premultiply(turn.setFromAxisAngle(Y, turned * 0.105));
    world.position.lerpVectors(rest.p, hang.set(0, HOVER + Math.sin(clock * 0.7) * 0.035 * lifted, 0), lifted);
  };
  const grow = (dt: number) => {
    const goal = calm > HOLD && !wanted ? 1 : 0;
    if (reduced) bloomed = goal;
    else bloomed += Math.sign(goal - bloomed) * Math.min(Math.abs(goal - bloomed), dt * (goal ? 0.34 : 3.4));
    for (const { mesh, order } of lands) {
      const g = clamp01((bloomed - order * 0.66) / 0.34);
      if (g > 0 && goal && !mesh.userData.grow && !reduced) {
        studio.ripple(0, 0, 0.22);
        if (Math.round(order * 19) % 5 === 0) studio.say("d20-edge-02", 0.18);
      }
      mesh.userData.grow = g;
      mesh.visible = g > 0.001;
    }
    // The number that came up burns while the die rests, then the land covers it.
    die.userData.glow = smooth(-0.01, 0.25, calm) * (1 - smooth(0.05, 0.2, bloomed)) * 1.5;
  };
  const draw = (t: number, dt: number, f: FateFrame, show = true) => {
    last = [t, f];
    clock += dt;
    before = t;
    d.time.value = clock;
    place(t, dt);
    grow(dt);
    heart.position.copy(world.position);
    heart.intensity = bloomed * 2.2;
    // Clouds part in front of the world so none hides a landmark.
    clouds(clock, smooth(0.25, 0.95, bloomed) * smooth(-0.2, 1, calm), HOVER, (x, z) => 1 - smooth(0.35, 0.95, z) * smooth(1.5, 1.1, Math.abs(x)));
    frameShot(dt);
    if (show) studio.render(dt);
  };
  studio.onResize(() => { if (reduced && last) draw(last[0], 0, last[1]); });
  return {
    draw,
    dispose() {
      removeEventListener("pointermove", onMove);
      removeEventListener("myth:roll", onRoll);
      studio.dispose();
    },
  };
}
