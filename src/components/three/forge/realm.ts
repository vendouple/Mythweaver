import * as THREE from "three/webgpu";
import type { ThemeKey } from "../themeVisuals";
import { dieGeometry, faceOfValue, gridFor, numeralTexture } from "./dieBody";
import { airOf } from "./genres";
import { solid } from "./solids";
import { cloudBanks, openStudio, setAir, X, Y, yieldFrame, Z, type FateFrame, type Mode, type Stage } from "./studio";
import { dieMaterial, landMaterial, openSea, standOn } from "./surfaces";
import { outskirts, survey, type Plot } from "./terrain";
import { toss, type Pose } from "./throw";
import { approach, clamp01, hashString, mix, ROW, seeded, smooth, TAU, TILE } from "./util";

/** Radius of the die that does the building: a giant beside the houses it makes. */
const DIE = 0.46;
/** Height at which it hangs over fresh land while pieces pour out of it. */
const HOVER = 1.42;
/** Seconds a plot takes from the blow to the last cooled roof, and the least time the die spends over it. */
const RAISE = 2.9, POUR = 1.4, LEAP = 1.0;
/** Share of the progress spent on the country; the landmark follows and takes this many seconds. */
const COUNTRY = 0.9, CROWN = 0.92, CROWNING = 4.4;
/** Seats in the lobby, nearest the viewer first, as rows and steps on the table. */
const SEATS = [[-0.5, 1], [0.5, 1], [-1, 0], [1, 0], [-1.5, 1], [1.5, 1], [0, 2], [-1, 2]];

type Tile = { plot: Plot; mesh: THREE.Mesh; born: number; from: THREE.Vector3 };
type Visit = { x: number; z: number; tiles: number[]; crown?: boolean };
/** One jump of the die. Without `visit` it glides and lands on nothing. */
type Leap = { visit?: Visit; at: number; seconds: number; from: THREE.Vector3; to: THREE.Vector3; q: THREE.Quaternion; axis: THREE.Vector3; turns: number; fix: THREE.Quaternion };

/**
 * The world being built, and what becomes of it.
 *
 * While a story is being made the die leaps from tile to tile. Each blow makes
 * the bare stone well up into land, and the die throws that land's houses,
 * trees and towers out of itself. Endings happen to the same country.
 */
export async function createRealm(mount: HTMLElement, theme: ThemeKey, mode: Exclude<Mode, "menu">, reduced: boolean, signal: AbortSignal, verdict: number | null = null): Promise<Stage | undefined> {
  const seed = hashString(theme + (mount.dataset.seed ?? "")), chance = seeded(seed + 5);
  const lobby = mode === "lobby", ending = mode === "ending";
  // The throw is worked out while the graphics start.
  const throwing = ending ? toss({ values: [verdict], arena: 3.3 / DIE * 0.5 }) : undefined;
  throwing?.catch(() => undefined);
  const air = airOf(theme), country = survey(theme, seed, lobby);
  let audible = false;
  const opened = await openStudio(mount, air, { fov: 34, reach: 4.5, flat: country.flat ? 99 : 4.2, reduced, audible: () => audible }, signal);
  if (!opened) return;
  const studio = opened;
  const { scene, camera, d, key, rim, fill, heart, sparks, keep, view, small } = studio;
  d.landLow.value.set(country.low);
  d.landHigh.value.set(country.high);
  d.landRough.value = country.rough;
  d.loft.value = 2.4;

  /* The die ------------------------------------------------------------------------------------ */
  const body = solid(20), family = getComputedStyle(document.documentElement).getPropertyValue("--font-display").trim() || "Georgia, serif";
  const die = new THREE.Mesh(keep(dieGeometry(20)), keep(dieMaterial(d, keep(numeralTexture(20, "plain", family)), { cols: gridFor(body) })));
  die.castShadow = die.receiveShadow = true;
  die.scale.setScalar(DIE);
  die.userData = { glow: 0, dim: 0, face: -1 };
  scene.add(die);
  const rest = body.inradius * DIE;

  /* The country ------------------------------------------------------------------------------- */
  const ground = keep(landMaterial(d, "thrown"));
  const tiles: Tile[] = [];
  const plots = lobby
    ? SEATS.map(([side, row]) => country.plots.reduce((a, b) => {
      const off = (p: Plot) => Math.hypot(p.x - side * TILE, p.z - row * TILE * ROW);
      return off(b) < off(a) ? b : a;
    }))
    : country.plots;
  const blank = keep(new THREE.BufferGeometry());
  blank.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0], 3));
  for (const plot of plots) {
    const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(blank, ground), from = new THREE.Vector3(0, HOVER, 0);
    mesh.position.set(plot.x, 0, plot.z);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.visible = false;
    mesh.userData = { grow: 0, wither: 0, from, spot: new THREE.Vector3(plot.x, 0, plot.z) };
    scene.add(mesh);
    tiles.push({ plot, mesh, born: Infinity, from });
  }
  const crown = lobby ? undefined : new THREE.Mesh(keep(country.landmark()), ground);
  const crownFrom = new THREE.Vector3(0, HOVER, 0);
  let summit = 0.4;
  if (crown) {
    crown.castShadow = crown.receiveShadow = true;
    crown.visible = false;
    crown.userData = { grow: 0, wither: 0, from: crownFrom, spot: new THREE.Vector3() };
    summit = crown.geometry.boundingBox?.max.y ?? (crown.geometry.computeBoundingBox(), crown.geometry.boundingBox!.max.y);
    scene.add(crown);
  }
  // Beyond the country, the same trees or streets run on to the horizon.
  const beyond: THREE.Mesh[] = lobby || theme === "pirate" ? [] : outskirts(theme, seed).map((geometry, n) => {
    const mesh = standOn(d, studio.table, keep(geometry), (x, z, _, c) => {
      const far = Math.hypot(x, z);
      return far > 3.75 && far < (small ? 8 : 12) && z < 6 && Math.floor(c * 997) % 4 === n;
    });
    keep(mesh.material as THREE.Material);
    studio.trash.push(mesh);
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  });
  if (theme === "pirate" && !lobby) {
    const water = openSea(d, 0.2);
    water.position.y = 0.046;
    keep(water.geometry);
    keep(water.material as THREE.Material);
    scene.add(water);
    beyond.push(water);
  }
  /** Land is made just ahead of the die, so the first blow does not wait for the last village. */
  let made = 0;
  const make = async (until: number) => {
    while (made < Math.min(until, tiles.length)) {
      const { mesh, plot } = tiles[made++];
      mesh.geometry = keep(country.land(plot, lobby ? 1.5 : 0));
      await yieldFrame();
      if (signal.aborted) return;
    }
  };
  await make(mode === "weave" && !reduced ? 5 : tiles.length);
  if (signal.aborted) return void studio.dispose();

  /* Pawns: one per hero in the lobby ------------------------------------------------------------- */
  const pawns: THREE.Mesh[] = [];
  if (lobby) {
    const material = keep(new THREE.MeshStandardNodeMaterial({ color: "#e6b45c", metalness: 1, roughness: 0.3 }));
    const shape = keep(new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.21, 0.05], [0.15, 0.1], [0.1, 0.16], [0.075, 0.33], [0.11, 0.37], [0.06, 0.41], [0.115, 0.5], [0.12, 0.56], [0.09, 0.64], [0, 0.68]].map(([x, y]) => new THREE.Vector2(x, y)), 28));
    for (const { plot } of tiles) {
      const pawn = new THREE.Mesh(shape, material);
      pawn.scale.setScalar(0.62);
      pawn.position.set(plot.x, 0, plot.z);
      pawn.castShadow = pawn.receiveShadow = true;
      pawn.visible = false;
      scene.add(pawn);
      pawns.push(pawn);
    }
  }
  const { drift: clouds } = studio.makeClouds(cloudBanks(lobby ? 0 : 11, chance, (i) => 2.6 + (i % 3) * 0.8, (i) => 1.35 + (i % 4) * 0.2 + chance() * 0.2, 2));

  /* The die's work -------------------------------------------------------------------------------- */
  const visits: Visit[] = [];
  if (lobby) tiles.forEach(({ plot }, i) => visits.push({ x: plot.x, z: plot.z, tiles: [i] }));
  else {
    const rows: number[][] = [];
    tiles.forEach(({ plot }, i) => (rows.length && Math.abs(tiles[rows[rows.length - 1][0]].plot.z - plot.z) < 0.01 ? rows[rows.length - 1] : rows[rows.push([]) - 1]).push(i));
    for (const row of rows) {
      // Mostly pairs, with a single tile now and then to break the rhythm.
      const cut = { 4: [2, 2], 5: [2, 1, 2], 6: [2, 2, 2], 7: [2, 2, 1, 2] }[row.length]!;
      let i = 0;
      for (const n of cut) {
        const part = row.slice(i, (i += n));
        visits.push({ x: part.reduce((s, k) => s + tiles[k].plot.x, 0) / n, z: tiles[part[0]].plot.z, tiles: part });
      }
    }
    visits.push({ x: 0, z: 0, tiles: [], crown: true });
  }
  const last = visits.length - 1;
  /** How many blows the current progress calls for. */
  const dueAt = (f: FateFrame) => (lobby ? Math.min(f.seated ?? 0, visits.length) : f.forge >= CROWN ? visits.length : Math.min(last, 1 + Math.floor((f.forge / COUNTRY) * last)));

  let clock = 0, done = 0, landed = -9, leap: Leap | undefined, crownBorn = Infinity, flourish = 0, strikes = 0;
  const here = new THREE.Vector3(), hang = new THREE.Vector3(), resting = new THREE.Quaternion();
  const q = new THREE.Quaternion(), turn = new THREE.Quaternion(), v = new THREE.Vector3(), w = new THREE.Vector3();
  const glint = new THREE.Color(air.accent).lerp(new THREE.Color("#fff"), 0.25), earth = new THREE.Color(air.stone).multiplyScalar(0.4);
  const home = new THREE.Vector3(0, 1.36, 0);

  /** The turn that lays the face nearest the ground flat on it. */
  const flatten = (from: THREE.Quaternion) => {
    let best = body.faces[0].normal, low = 9;
    for (const face of body.faces) {
      const y = v.copy(face.normal).applyQuaternion(from).y;
      if (y < low) { low = y; best = face.normal; }
    }
    return new THREE.Quaternion().setFromUnitVectors(v.copy(best).applyQuaternion(from).normalize(), w.set(0, -1, 0));
  };
  const send = (to: THREE.Vector3, visit: Visit | undefined, hurry: number) => {
    const far = Math.hypot(to.x - die.position.x, to.z - die.position.z);
    const axis = new THREE.Vector3(to.z - die.position.z, 0, die.position.x - to.x);
    if (far < 0.05) axis.set(1, 0, 0.3);
    axis.normalize();
    const turns = visit ? (visit.crown ? 2.2 : 1.1) + far * 0.12 : 0;
    const seconds = visit ? (LEAP * (visit.crown ? 1.7 : 1) + far * 0.06) / hurry : 1.4;
    q.setFromAxisAngle(axis, turns * TAU).multiply(die.quaternion);
    leap = { visit, at: clock, seconds, from: die.position.clone(), to, q: die.quaternion.clone(), axis, turns, fix: visit ? flatten(q) : new THREE.Quaternion() };
  };

  const blow = (visit: Visit) => {
    v.set(visit.x, 0.02, visit.z);
    const great = visit.crown ? 1 : 0;
    studio.strike({ kind: "table", power: 34 + great * 20, p: v }, strikes++);
    studio.ripple(visit.x, visit.z, 1.5 + great * 1.6);
    studio.shake.now = 0.05 + great * 0.06;
    if (great) studio.say("d20-seat", 0.8);
    v.y = 0.08;
    sparks.emit(v, small ? 30 : 70 + great * 90, { color: glint, speed: 3.2 + great * 1.6, up: 1.5, life: 1, sink: 1.5, spread: 0.3 }, d.time.value);
    sparks.emit(v, small ? 10 : 34, { color: earth, speed: 2.6, up: 0.35, life: 1.5, sink: 0.08, spread: 0.5 }, d.time.value);
    for (const i of visit.tiles) {
      tiles[i].born = clock;
      tiles[i].from.set(visit.x - tiles[i].plot.x, rest, visit.z - tiles[i].plot.z);
    }
    if (!visit.crown) return;
    crownBorn = clock;
    // Whatever land is still missing breaks out from under the last blow, nearest first.
    for (const tile of tiles) {
      if (tile.born < Infinity) continue;
      tile.born = clock + 0.12 + tile.plot.far * 0.3;
      tile.from.set(-tile.plot.x, rest, -tile.plot.z);
    }
  };
  /** Puts everything the progress calls for in place at once. */
  const settle = (f: FateFrame) => {
    done = dueAt(f);
    visits.forEach((visit, n) => {
      for (const i of visit.tiles) tiles[i].born = n < done ? -99 : Infinity;
      if (visit.crown) crownBorn = n < done ? -99 : Infinity;
    });
    leap = undefined;
    landed = clock - 9;
    const at = visits[Math.max(0, done - 1)];
    if (lobby) here.set(0, 0, 0);
    else here.set(at.x, 0, at.z);
    hang.copy(lobby ? home : v.set(at.x, at.crown ? summit + 0.7 : HOVER, at.z));
    resting.setFromAxisAngle(X, 0.5);
    die.position.copy(hang);
    die.quaternion.copy(resting);
  };

  function work(dt: number, f: FateFrame) {
    const due = dueAt(f), since = clock - landed, behind = due - done;
    const hurry = Math.min(3, 1 + Math.max(0, behind - 1) * 0.3);
    // When the story is ready early, one great blow makes all that is left.
    const rush = !lobby && f.forge >= CROWN && last - done > 2, next = rush ? last : done;
    if (!leap && behind > 0 && since > POUR / hurry && made >= (rush ? tiles.length : Math.max(0, ...visits[next].tiles) + 1)) {
      const visit = visits[next];
      send(new THREE.Vector3(visit.x, rest, visit.z), visit, visit.crown ? 1.2 : hurry);
    } else if (!leap && lobby && behind <= 0 && since > POUR + 0.5 && here.lengthSq() > 0.01) send(home.clone(), undefined, 1);

    if (leap) {
      const { visit, from, to } = leap, s = clamp01((clock - leap.at) / leap.seconds);
      if (visit) {
        // Gather, soar, hang for a moment, then come down hard.
        const top = Math.max(from.y, rest) + (visit.crown ? 1.1 : 0.34), crest = 0.5;
        const dip = Math.sin(clamp01(s / 0.16) * Math.PI) * 0.09;
        const y = s < crest ? mix(from.y, top, smooth(0.06, crest, s)) - dip : top - (top - rest) * Math.pow((s - crest) / (1 - crest), 2.5);
        const go = smooth(0.08, 0.86, s);
        die.position.set(mix(from.x, to.x, go), y, mix(from.z, to.z, go));
        const spun = smooth(0, 0.25, s) * 0.2 * s + s * (1 - smooth(0, 0.25, s) * 0.2);
        die.quaternion.setFromAxisAngle(leap.axis, leap.turns * TAU * spun).multiply(leap.q).premultiply(turn.identity().slerp(leap.fix, smooth(0.35, 1, s)));
        if (dt > 0 && !small) sparks.emit(die.position, 2, { color: glint, speed: 0.35, up: 0.4, life: 0.7, sink: 0.25, spread: 0.18 }, d.time.value);
        if (s >= 1) {
          blow(visit);
          landed = clock;
          done = visit.crown ? visits.length : done + 1;
          here.set(visit.x, 0, visit.z);
          hang.set(visit.x, visit.crown ? summit + 0.7 : HOVER, visit.z);
          resting.copy(die.quaternion);
          leap = undefined;
        }
      } else {
        const go = smooth(0, 1, s);
        die.position.lerpVectors(from, to, go).y += Math.sin(go * Math.PI) * 0.25;
        die.quaternion.setFromAxisAngle(Y, (clock - leap.at) * 0.9).multiply(leap.q);
        if (s >= 1) {
          here.set(0, 0, 0);
          hang.copy(to);
          resting.copy(die.quaternion);
          landed = clock - 9;
          leap = undefined;
        }
      }
    }
    if (!leap) {
      // Thrown back up by what it made, the die hangs there spinning while the pieces fly.
      const u = clock - landed, up = clamp01(u / 0.62), kick = 1 + Math.pow(up - 1, 3) * 2.4 + Math.pow(up - 1, 2) * 1.4;
      die.position.copy(hang);
      if (done > 0 || lobby) die.position.y = mix(rest, hang.y, kick);
      die.position.y += Math.sin(clock * 1.3) * 0.035 * up;
      const spin = 2.6 * (1 - Math.exp(-u * 1.4)) + u * (lobby ? 0.16 : 0.5);
      die.quaternion.setFromAxisAngle(Y, spin).multiply(q.setFromAxisAngle(X, 0.32 * smooth(0, 1, u))).multiply(resting);
      // Waiting for the story, it keeps the world warm with a pulse of light.
      flourish = !lobby && u > 3.4 ? (u - 3.4) % 2.8 : 9;
      if (flourish < dt && dt > 0) {
        studio.ripple(here.x, here.z, 0.55);
        sparks.emit(die.position, 26, { color: glint, speed: 1.5, up: 0.5, life: 1.8, sink: 0.5, spread: 0.3 }, d.time.value);
      }
      if (dt > 0 && u < POUR) sparks.emit(die.position, small ? 1 : 3, { color: glint, speed: 1.6, up: -0.3, life: 0.9, sink: 0.8, spread: 0.25 }, d.time.value);
    }

    const since2 = clock - landed;
    for (const tile of tiles) {
      const { mesh, from, plot, born } = tile;
      const g = clamp01((clock - born) / RAISE);
      mesh.userData.grow = g;
      mesh.visible = g > 0;
      // Land that breaks out after the blow throws up its own earth.
      if (dt > 0 && born > landed + 0.1 && born <= clock && born > clock - dt) sparks.emit(v.set(plot.x, 0.08, plot.z), small ? 8 : 24, { color: glint, speed: 2.2, up: 1.2, life: 0.8, sink: 1.4, spread: 0.3 }, d.time.value);
      if (g > 0 && g < 0.5 && !leap) from.set(here.x - plot.x, die.position.y, here.z - plot.z);
      mesh.frustumCulled = g >= 1;
    }
    if (crown) {
      const g = clamp01((clock - crownBorn) / CROWNING);
      crown.userData.grow = g;
      crown.visible = g > 0;
      crown.frustumCulled = g >= 1;
      crownFrom.set(0, die.position.y, 0);
    }
    die.userData.glow = leap ? 0.35 : Math.max(0.3, 1.9 * smooth(POUR + 0.4, 0, since2), flourish < 1.2 ? Math.sin((flourish / 1.2) * Math.PI) * 1.3 : 0, lobby ? 0.75 + 0.3 * Math.sin(clock * 1.4) : 0);
    pawns.forEach((pawn, i) => {
      const age = clock - tiles[i].born - 1.5, floor = country.floor(tiles[i].plot);
      pawn.visible = age > 0;
      const drop = clamp01(age / 0.45);
      pawn.position.y = floor + (drop < 1 ? (1 - drop * drop) * 2.4 : Math.abs(Math.sin((age - 0.45) * 11)) * 0.12 * Math.exp(-(age - 0.45) * 6));
    });
  }

  /* Endings: everything here follows from the frame alone, so any moment can be sought --------------- */
  const thrown = await throwing;
  if (signal.aborted) return void studio.dispose();
  const pose = new THREE.Object3D();
  const fallen: Pose | undefined = thrown?.tracks[0][thrown.tracks[0].length - 1];
  const settled = fallen ? { p: fallen.p.clone().multiplyScalar(DIE), q: fallen.q.clone() } : { p: new THREE.Vector3(0, rest, 0), q: new THREE.Quaternion() };
  const face = thrown ? faceOfValue(body, thrown.results[0]) : -1;
  let hits = 0;
  const lofty = summit + 0.72;
  const tumble = tiles.map(() => new THREE.Vector3(chance() - 0.5, (chance() - 0.5) * 0.4, chance() - 0.5).normalize());

  function doom(t: number, f: FateFrame, snap: boolean) {
    const { fall = 0, rift = 0, escape = 0, frost = 0, dawn = 0, divided = false } = f;
    const rolling = thrown && t < thrown.seconds && !reduced;
    if (thrown && rolling) {
      thrown.sample(0, t, pose);
      die.position.copy(pose.position).multiplyScalar(DIE);
      die.quaternion.copy(pose.quaternion);
      if (snap) hits = thrown.hits.filter((h) => h.at <= t).length;
      while (hits < thrown.hits.length && thrown.hits[hits].at <= t) {
        const hit = thrown.hits[hits];
        studio.strike({ ...hit, p: v.copy(hit.p).multiplyScalar(DIE) }, hits++);
      }
    } else {
      // Up from where it fell to its place over the middle, showing what was rolled.
      const lift = smooth(0, 0.26, f.forge), sway = Math.sin(clock * 0.23) * 0.3 * lift;
      die.position.lerpVectors(settled.p, w.set(0, lofty + Math.sin(clock * 0.8) * 0.03, 0), lift);
      die.position.y += Math.sin(lift * Math.PI) * 0.5;
      die.quaternion.setFromAxisAngle(Y, sway).multiply(turn.setFromAxisAngle(X, 0.86 * lift)).multiply(settled.q);
      if (rift) die.quaternion.premultiply(turn.setFromAxisAngle(w.set(0.4, 1, 0.2).normalize(), clock * 0.5 * smooth(0, 1, rift)));
    }
    die.visible = true;
    die.userData.face = face;
    die.userData.dim = 0;
    const after = thrown ? smooth(thrown.seconds, thrown.seconds + 0.5, reduced ? 99 : t) : 1;
    die.userData.glow = after * (1.1 + (f.pulse ?? 0) * 1.2 + dawn * 0.9 + rift * 1.2);

    // A plot's turn comes from its place: the edge of the world goes first.
    const reach = 2.76;
    tiles.forEach((tile, i) => {
      const { mesh, plot } = tile, c = plot.chance, rim = clamp01(plot.far / reach);
      mesh.userData.grow = clamp01((f.forge - 0.07 - rim * 0.36) / 0.5);
      mesh.visible = mesh.userData.grow > 0;
      mesh.position.set(plot.x, 0, plot.z);
      mesh.quaternion.identity();
      tile.from.set(-plot.x, die.position.y, -plot.z);
      let withered = 0;
      const lost = divided ? plot.x < -0.1 || (Math.abs(plot.x) <= 0.1 && plot.z < 0) : true;
      if (fall && lost) {
        withered = smooth(0.04 + (1 - rim) * 0.22 + c * 0.08, 0.3 + (1 - rim) * 0.26 + c * 0.08, fall);
        const go = 0.24 + (1 - rim) * 0.42 + c * 0.1, time = Math.max(0, fall - go) * 5.4;
        mesh.position.y -= 0.05 * smooth(go - 0.12, go, fall) + 1.9 * time * time;
        mesh.quaternion.setFromAxisAngle(tumble[i], time * (0.3 + c * 0.5));
        if (time > 2) mesh.visible = false;
      }
      if (escape) {
        withered = smooth(0.08 + (1 - rim) * 0.3 + c * 0.1, 0.42 + (1 - rim) * 0.36 + c * 0.1, escape);
        const go = 0.38 + (1 - rim) * 0.45 + c * 0.12, time = Math.max(0, escape - go) * 3.6;
        mesh.position.y -= 1.7 * time * time;
        mesh.quaternion.setFromAxisAngle(tumble[i], time * 0.5);
      }
      if (rift) {
        // Torn loose and left hanging, higher the nearer to the die.
        const out = smooth(rim * 0.25, 0.75 + rim * 0.25, rift);
        mesh.position.y += out * (0.12 + c * 0.75 + (1 - rim) * 0.25) + Math.sin(clock * 0.7 + c * 9) * 0.02 * out;
        mesh.position.x += plot.x * 0.2 * out;
        mesh.position.z += plot.z * 0.2 * out;
        mesh.quaternion.setFromAxisAngle(tumble[i], out * (0.08 + c * 0.24));
      }
      if (frost) mesh.position.x += Math.sign(plot.x || (plot.z > 0 ? 1 : -1)) * 0.09 * smooth(0.25, 1, frost);
      mesh.userData.wither = withered;
      mesh.frustumCulled = f.forge >= 1 && !fall && !escape && !rift;
    });
    if (crown) {
      crown.userData.grow = clamp01((f.forge - 0.3) / 0.68);
      crown.visible = crown.userData.grow > 0;
      crownFrom.set(0, die.position.y, 0);
      crown.frustumCulled = false;
      crown.position.set(0, 0, 0);
      crown.quaternion.identity();
      let withered = 0;
      if (fall && !divided) {
        withered = smooth(0.42, 0.68, fall);
        const time = Math.max(0, fall - 0.74) * 5.4;
        crown.position.y -= 1.9 * time * time;
        crown.quaternion.setFromAxisAngle(Z, time * 0.22);
      }
      if (escape) withered = smooth(0.5, 0.9, escape);
      if (rift) {
        const out = smooth(0, 0.8, rift);
        crown.position.y += out * 0.62;
        crown.quaternion.setFromAxisAngle(X, out * 0.05);
      }
      crown.userData.wither = withered;
    }
    // The die shares the fate of what it made.
    if (fall && !divided) {
      die.userData.dim = smooth(0.45, 0.85, fall);
      die.userData.glow *= 1 - smooth(0.4, 0.8, fall);
      const time = Math.max(0, fall - 0.8) * 7;
      die.position.y -= 0.35 * smooth(0.4, 0.8, fall) + 2.4 * time * time;
      die.quaternion.premultiply(turn.setFromAxisAngle(X, time * 1.4));
    }
    if (escape) {
      const go = smooth(0.1, 1, escape);
      die.position.add(v.set(1.15 * go, 0.55 * go + Math.sin(go * Math.PI) * 0.35, 3.1 * go));
      die.quaternion.premultiply(turn.setFromAxisAngle(Z, -go * 0.5));
    }
    if (rift) die.position.y += smooth(0, 1, rift) * 0.55;
  }

  /* Light and air ----------------------------------------------------------------------------------------- */
  const night = { sky: "#050914", horizon: "#1a2338", sun: "#a9bfe8" };
  const gilded = { sky: "#2c56a6", horizon: "#ff9d50", sun: "#ffbe68" }, ruined = { sky: "#120609", horizon: "#5a1d14", sun: "#ff6a3a" };
  const frozen = { sky: "#081430", horizon: "#3a5886", sun: "#9dbdff" }, torn = { sky: "#070511", horizon: "#3a2a5c", sun: "#c9b0ff" }, leaving = { sky: "#0b0d18", horizon: "#6b4636", sun: "#ffc08a" };
  const amber = new THREE.Color(), sunNow = new THREE.Vector3();
  let day = 0, unveiled = 0, emberAt = 0;
  function light(dt: number, f: FateFrame, snap: boolean) {
    const { fall = 0, dawn = 0, frost = 0, rift = 0, escape = 0, divided = false } = f;
    const built = ending ? f.forge : lobby ? 0.55 : (done / visits.length) * 0.72;
    // The first full daylight arrives with the landmark.
    const goal = Math.max(built, !ending && !lobby && crownBorn < clock ? smooth(0.4, 4, clock - crownBorn) : 0);
    day = snap || ending || reduced ? goal : day + (goal - day) * approach(dt, 0.9);
    const show = ending ? smooth(0.55, 1, f.forge) : smooth(0.6, 4.8, clock - crownBorn);
    unveiled = lobby ? 0 : show;
    const dark = Math.max(fall * (divided ? 0.35 : 1), rift * 0.8, escape * 0.7);
    if (rift) setAir(d, air, torn, smooth(0, 0.8, rift));
    else if (frost) {
      setAir(d, air, frozen, smooth(0, 0.9, frost) * 0.95);
      d.stars.value = Math.max(d.stars.value, frost);
    }
    else if (escape) setAir(d, air, leaving, smooth(0, 0.8, escape));
    else if (dawn && dawn >= fall * 0.8) setAir(d, air, gilded, smooth(0, 1, dawn) * 0.85);
    else if (fall) setAir(d, air, ruined, smooth(0, 0.75, fall));
    else {
      setAir(d, air, night, (1 - day) * 0.88);
      d.stars.value = Math.max(air.stars, 1 - day);
    }
    const lit = mix(0.3, 1, day);
    key.intensity = air.sunPower * lit * (1 - dark * 0.72) * (1 - dawn * 0.12) * (1 - frost * 0.76);
    key.color.copy(d.sunColor.value);
    d.sunColor.value.multiplyScalar(1 + dawn * 2.4);
    sunNow.set(-0.62, 0.7, 0.42).lerp(v.set(-0.86, 0.36, 0.2), dawn).normalize();
    d.sunDir.value.set(-0.45, mix(0.3, 0.12, dawn), -0.85).normalize();
    key.position.copy(sunNow).multiplyScalar(10);
    rim.color.set(air.accent);
    rim.intensity = 1.5 * (1 - dark * 0.6) + rift * 1.5;
    fill.color.copy(d.horizon.value).lerp(d.sky.value, 0.4);
    fill.groundColor.copy(d.stone.value).lerp(d.horizon.value, 0.35);
    fill.intensity = air.fill * mix(0.55, 1, day) * (1 - dark * 0.55) * (1 - frost * 0.68) * (1 - dawn * 0.3);
    scene.environmentIntensity = 0.62 * mix(0.35, 1, day) * (1 - dark * 0.7) * (1 - frost * 0.8) * (1 - dawn * 0.35) * air.fill;
    studio.renderer.toneMappingExposure = 1.05;

    d.heat.value = Math.max(smooth(0, 0.3, fall) * (divided ? 0.6 : 1 - smooth(0.93, 1, fall) * 0.6), rift * 1.25, smooth(0, 0.5, escape) * 0.85, frost * 0.4);
    d.heatColor.value.set(rift ? "#b79bff" : frost ? "#a8dcff" : "#ff6a2a");
    // Under the land the table gives way first, so plots stand over the fire before they fall.
    if (divided) d.pitAt.value.set(-2.2, 0);
    d.pit.value = divided ? 2.3 * smooth(0.1, 0.42, fall) : Math.max(4.4 * smooth(0.06, 0.4, fall), 4.2 * smooth(0.02, 0.6, rift), 3.9 * smooth(0.2, 0.7, escape));
    d.gilt.value = dawn;
    // The whole country should stay clear; only its surroundings fade.
    d.haze.value = air.haze * 0.55;
    d.frost.value = frost;
    d.lamps.value = mix(1.25, 1, day) + 0.9 * frost + dawn * 0.35;
    // A finished tale's country still has bare stone around it. Only a victory carries life on to the horizon.
    const spread = ending ? 3.4 + unveiled * 1.7 + smooth(0, 1, dawn) * (divided ? 3 : 17.5) : 3.4 + unveiled * 19;
    const passing = (x: number) => 4 * x * (1 - x);
    d.front.value = ending ? Math.max(passing(unveiled), passing(dawn)) : 1;
    d.life.value = unveiled > 0 ? spread * (1 - smooth(0.02, 0.5, Math.max(divided ? 0 : fall, rift, escape))) : 0;

    for (const mesh of beyond) mesh.visible = d.life.value > 0;

    // The die lights whatever it hangs over.
    const working = leap ? 0.5 : smooth(POUR + 1.2, 0, clock - landed);
    heart.position.copy(die.position);
    heart.position.y -= 0.1;
    heart.color.copy(f.seat ? amber.set(f.seat) : fall || rift || frost ? d.heatColor.value : amber.set(air.accent));
    heart.intensity = (ending ? 3 + (f.pulse ?? 0) * 9 : 3.5 + working * 13) * (1 - smooth(0.4, 0.8, divided ? 0 : fall)) + dawn * 8 + rift * 12;

    if (snap || reduced || !dt) return;
    // A saved world keeps a heartbeat: waves of light run out from under the die.
    if (dawn > 0.5 && !divided && Math.floor(clock / 2.4) !== Math.floor((clock - dt) / 2.4)) {
      studio.ripple(0, 0, 0.8);
      sparks.emit(die.position, small ? 24 : 60, { color: amber.set("#ffe2a0"), speed: 1.9, up: 0.6, life: 2.4, sink: 0.35, spread: 0.3 }, d.time.value);
    }
    emberAt += dt * (fall * 34 + dawn * 26 + rift * 30 + escape * 26);
    while (emberAt > 1) {
      emberAt -= 1;
      const angle = Math.random() * TAU, r = 0.4 + Math.random() * 2.9;
      v.set(Math.cos(angle) * r, dawn ? 0.15 : -0.6, Math.sin(angle) * r);
      sparks.emit(v, 1, { color: dawn && !fall ? amber.set("#ffdf9a") : d.heatColor.value, speed: 0.5, up: 2.2, life: 2.8, sink: -0.17 }, d.time.value);
    }
  }

  /* Camera --------------------------------------------------------------------------------------------------- */
  const eye = new THREE.Vector3(), look = new THREE.Vector3(), track = new THREE.Vector3(), lean = { x: 0, y: 0, tx: 0, ty: 0 };
  let reveal = 0, back = 0;
  /** A tall landmark holds the die higher, so the view has to make room for it. */
  const spare = Math.max(0, summit - 0.9);
  const onMove = (event: PointerEvent) => { lean.tx = event.clientX / innerWidth - 0.5; lean.ty = event.clientY / innerHeight - 0.5; };
  if (!reduced) addEventListener("pointermove", onMove, { passive: true });
  const frameShot = (dt: number, f: FateFrame, snap: boolean) => {
    const aspect = view.wide / view.tall, portrait = aspect < 0.95, tight = Math.max(1, 1.25 / aspect);
    let dist: number, high: number, around = 0, sx = 0, sy = 0;
    if (ending) {
      const lost = f.divided ? 0 : f.fall ?? 0;
      const near = smooth(0, 0.6, f.forge);
      // The last words sit low, so the world steps back and lifts to clear them.
      const words = smooth(0.2, 0.9, Math.max(f.dawn ?? 0, f.divided ? f.fall ?? 0 : 0, f.escape ?? 0, f.frost ?? 0, f.rift ?? 0));
      dist = mix(4.6, 6.9 + Math.max((f.rift ?? 0) * 1.1, (f.escape ?? 0) * 1.4, words * 0.8) + lost * 0.3 + spare * 1.4, near) * tight;
      high = mix(0.92, 0.2 + lost * 0.12 - (f.dawn ?? 0) * 0.05 + (f.escape ?? 0) * 0.12 + (f.divided ? f.fall ?? 0 : 0) * 0.1, near);
      around = Math.sin(clock * 0.05) * 0.16 * near;
      look.set(0, mix(0.2, 0.86 + spare * 0.45, near), 0).addScaledVector(settled.p, (1 - near) * 0.7);
      look.y += (f.rift ?? 0) * 0.25;
      sx = portrait ? 0 : 0.225 * (f.aside ?? 0);
      sy = portrait ? -0.2 * (f.aside ?? 0) - 0.1 * words : -0.12 * words;
      d.setback.value = 2 + dist * (1 - 1 / tight);
    } else if (lobby) {
      dist = 6.7 * tight;
      high = 0.36;
      around = Math.sin(clock * 0.06) * 0.08;
      look.set(0, 0.62, 0.35);
      d.setback.value = 2 + dist * (1 - 1 / tight);
    } else {
      // Stays ahead of the die on bare stone, so the land always rises in front of the viewer.
      const goal = smooth(0, 1, (done - 0.5) / last), show = crownBorn < clock ? 1 : 0;
      v.copy(leap?.visit ? leap.to : here).setY(0);
      if (leap?.visit) v.lerp(leap.from, 1 - smooth(0, 0.7, (clock - leap.at) / leap.seconds)).setY(0);
      const ease = snap || reduced ? 1 : approach(dt, 1.5);
      track.lerp(v, ease);
      back += (goal - back) * (snap || reduced ? 1 : approach(dt, 0.7));
      reveal += (show - reveal) * (snap || reduced ? 1 : approach(dt, 0.55));
      dist = mix(mix(4.9, 5.9, back), 6.5 + spare * 1.8, reveal) * mix(1, tight, 0.55 + reveal * 0.3);
      high = mix(mix(0.22, 0.27, back), 0.165, reveal);
      around = (Math.sin(clock * 0.08) * 0.2 + track.x * 0.09) * (1 - reveal) + Math.sin(clock * 0.045) * 0.3 * reveal;
      look.copy(track).multiplyScalar(1 - reveal * 0.95).setY(0.9 + spare * 0.6 * reveal);
      sy = portrait ? 0 : mix(-0.13, -0.12, reveal);
      look.z += 0.4 * (1 - reveal);
      d.setback.value = 2 + dist * (1 - 1 / tight) * 0.6;
    }
    lean.x += (lean.tx - lean.x) * approach(dt, 3);
    lean.y += (lean.ty - lean.y) * approach(dt, 3);
    around += lean.x * 0.14;
    high += lean.y * 0.06;
    eye.set(Math.sin(around) * Math.cos(high), Math.sin(high), Math.cos(around) * Math.cos(high)).multiplyScalar(dist).add(look);
    const { shake } = studio;
    shake.now *= Math.exp(-dt * 6);
    eye.x += Math.sin(clock * 71) * shake.now;
    eye.y += Math.sin(clock * 83 + 1) * shake.now;
    camera.position.copy(eye);
    camera.lookAt(look);
    camera.rotateZ(Math.sin(clock * 57) * shake.now * 0.12);
    studio.slide(sx, sy);
  };

  /* Frame ------------------------------------------------------------------------------------------------------ */
  let first = true, shown: [number, FateFrame] | undefined;
  const draw: Stage["draw"] = (t, dt, f, show = true) => {
    shown = [t, f];
    const snap = !!f.snap || first;
    clock = t;
    d.time.value = t;
    audible = show && dt > 0;
    if (ending) doom(t, f, snap);
    else {
      if (first && !lobby && !reduced && f.forge < 0.04) {
        // The story opens on bare stone, with the die falling out of the dark.
        const to = visits[0];
        die.position.set(to.x + 1.4, 4.2, to.z + 1.6);
        here.set(to.x, 0, to.z);
        landed = -9;
      } else if (snap || reduced) settle(f);
      work(dt, f);
    }
    light(dt, f, snap);
    const parted = Math.max(f.divided ? 0 : f.fall ?? 0, f.rift ?? 0, (f.escape ?? 0) * 0.8);
    clouds(clock, unveiled * (1 - smooth(0.05, 0.3, parted)), 0, (x, z) => 1 - 0.9 * smooth(0.6, 2.4, z) * smooth(3.2, 1.6, Math.abs(x)));
    frameShot(dt, f, snap);
    first = false;
    if (show) studio.render(dt);
  };
  // Resizing clears the canvas, and without motion no next frame would fill it.
  studio.onResize(() => { if (reduced && shown) draw(shown[0], 0, shown[1]); });
  draw(0, 0, { forge: 0, snap: true });
  first = true;
  if (mode === "weave") void make(tiles.length);
  return {
    draw,
    get finished() { return clock - crownBorn > CROWNING + 0.4; },
    dispose() {
      removeEventListener("pointermove", onMove);
      studio.dispose();
    },
  };
}
