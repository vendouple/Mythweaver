const assert = require("node:assert/strict");
const { test } = require("node:test");
const { Object3D, Vector3 } = require("three");
const { D20_NEIGHBOURS, solid, slotAlong, carry, slotFor } = require("../src/components/three/forge/solids.ts");
const { toss, reach, TABLE } = require("../src/components/three/forge/throw.ts");

const { handOf, lettering } = require("../src/components/three/forge/hand.ts");

const DICE = [4, 6, 8, 10, 12, 20];
const topValue = (body, pose) => slotAlong(body, new Vector3(0, 1, 0).applyQuaternion(pose.q.clone().invert())).value;

test("every die has its real shape, one slot per number and matching opposites", () => {
  const rings = { 4: 3, 6: 4, 8: 3, 10: 4, 12: 5, 20: 3 };
  for (const sides of DICE) {
    const body = solid(sides);
    assert.equal(body.faces.length, sides);
    assert.ok(body.faces.every((f) => f.ring.length === rings[sides]), "d" + sides);
    assert.deepEqual(body.slots.map((s) => s.value).sort((a, b) => a - b), Array.from({ length: sides }, (_, i) => i + 1));
    if (sides === 4) continue;
    for (const slot of body.slots) {
      const other = body.slots.find((s) => s.dir.dot(slot.dir) < -0.999);
      assert.equal(slot.value + other.value, sides + 1, "d" + sides);
    }
  }
});

test("the d20 is numbered like a real one", () => {
  const { faces, slots } = solid(20);
  for (const slot of slots) {
    const ring = faces[slot.face].ring;
    const near = slots.filter((s) => s !== slot && faces[s.face].ring.filter((p) => ring.includes(p)).length === 2);
    assert.deepEqual(near.map((s) => s.value).sort((a, b) => a - b), D20_NEIGHBOURS[slot.value]);
  }
});

test("moving one number onto another never changes the die's outline", () => {
  for (const sides of DICE) {
    const body = solid(sides);
    for (const a of [1, sides]) for (let b = 1; b <= sides; b++) {
      const turn = carry(slotFor(body, a), slotFor(body, b));
      for (const p of body.points) {
        const q = p.clone().applyQuaternion(turn);
        assert.ok(body.points.some((r) => r.distanceTo(q) < 1e-5), `d${sides} ${b}->${a}`);
      }
    }
  }
});

test("a server roll always lands on the number the server rolled", async () => {
  for (const sides of DICE) {
    for (const value of [1, Math.ceil(sides / 2), sides]) {
      const roll = await toss({ sides, values: [value], seed: `${sides}-${value}`, tries: 2 });
      const track = roll.tracks[0];
      assert.equal(topValue(roll.body, track[track.length - 1]), value, "d" + sides);
    }
  }
  const pair = await toss({ values: [4, 17], seed: "advantage", tries: 3 });
  assert.deepEqual(pair.tracks.map((t) => topValue(pair.body, t[t.length - 1])), [4, 17]);
  const [a, b] = pair.tracks.map((t) => t[t.length - 1].p);
  assert.ok(a.distanceTo(b) > 1.5, "dice must not overlap");
});

test("the same seed gives the same throw and playback stays inside the arena", async () => {
  const [a, b] = await Promise.all([1, 2].map(() => toss({ values: [12], seed: "table-7" })));
  assert.equal(a.seconds, b.seconds);
  assert.deepEqual(a.hits.map((h) => h.power), b.hits.map((h) => h.power));
  assert.ok(a.hits.length > 2);
  const probe = new Object3D();
  a.sample(0, a.seconds + 5, probe);
  assert.ok(probe.position.distanceTo(a.tracks[0][a.tracks[0].length - 1].p) < 1e-9);
  assert.ok(a.tracks[0].every(({ p }) => Math.hypot(p.x, p.z) < TABLE.arena * 1.2 && p.y > 0.7));
});

test("a handful stays on its tray, and no two dice end inside each other", async () => {
  const arenas = { 3: 2.6, 4: 2.9, 5: 3.3 };
  await Promise.all([3, 4, 5].flatMap((count) => Array.from({ length: 6 }, async (_, n) => {
    const roll = await toss({ values: Array(count).fill(7), arena: arenas[count], seed: `hand-${count}-${n}` });
    const ends = roll.tracks.map((t) => t[t.length - 1].p);
    assert.ok(roll.tracks.every((t) => t.every(({ p }) => reach(p) <= arenas[count])), `${count} dice, throw ${n} left the tray`);
    for (let i = 0; i < count; i++) for (let j = 0; j < i; j++) assert.ok(ends[i].distanceTo(ends[j]) > 1.4, `${count} dice, throw ${n} overlap`);
  })));
});

test("choosing a good-looking throw does not favour any number", async () => {
  const seen = Array(21).fill(0);
  const n = 400;
  for (let i = 0; i < n; i++) seen[(await toss({ values: [null], seed: "fair" + i, tries: 3 })).results[0]]++;
  const chi = seen.slice(1).reduce((sum, count) => sum + (count - n / 20) ** 2 / (n / 20), 0);
  // 19 degrees of freedom. A fair die passes this 99.9% of the time and the seeds are fixed.
  assert.ok(chi < 43.8, "chi-squared " + chi);
});

test("big dice are thrown as one ten-sided die per digit", () => {
  const read = (sides, value) => handOf(sides, [value]).dice.map((die) => lettering(die.value, die.style, 10)).join(" ");
  assert.equal(read(100, 73), "70 3");
  assert.equal(read(100, 100), "00 0");
  assert.equal(read(100, 5), "00 5");
  assert.equal(read(30, 30), "30 0");
  assert.equal(read(1000, 1000), "000 00 0");
  assert.equal(read(1000, 407), "400 00 7");
  assert.equal(handOf(100, [1, 2, 3]).dice.length, 4);
  assert.equal(handOf(6, Array(9).fill(6)).dice.length, 5);
});

test("odd dice only ever show numbers they can roll", () => {
  for (const sides of [2, 3, 5, 7, 14, 16]) {
    const body = solid(sides);
    const shown = body.slots.map((slot) => Number(lettering(slot.value, "plain", sides)));
    assert.ok(shown.every((n) => n >= 1 && n <= sides), "d" + sides);
    for (let value = 1; value <= sides; value++) assert.equal(Number(lettering(slotFor(body, value).value, "plain", sides)), value);
  }
});
