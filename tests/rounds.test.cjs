const assert = require("node:assert/strict");
const { test } = require("node:test");
const store = require("../src/lib/campaign/store.ts");
const chat = require("../src/lib/aqua/chat.ts");
const live = require("../src/lib/campaign/live.ts");
const { runRounds } = require("../src/lib/aqua/rounds.ts");
const { MAX_HEROES, playingAt, readyLocations, startCombat } = require("../src/lib/campaign/turns.ts");
const { sceneAt } = require("../src/lib/campaign/scene.ts");

const until = async (check) => {
  for (let i = 0; i < 200; i++) { if (await check()) return; await new Promise((r) => setTimeout(r, 15)); }
  assert.fail("timed out");
};
const place = (id, extra = {}) => ({ id, name: `The ${id}`, objects: [], cover: [], exits: [], createdAt: "2026-01-01T00:00:00.000Z", ...extra });
const hero = (id, locationId) => ({ id, name: id, characterName: id.toUpperCase(), inventory: [], abilities: [], stats: [{ name: "HP", value: 20, maxValue: 20 }], locationId });

/** A saved two-group table, with the storyteller replaced by a stand-in that writes down what it was asked. */
async function table(t, { heroes = { a: "mill", b: "mill", c: "cave" }, answer } = {}) {
  const c = await store.createCampaign("Rounds test", "Two paths.");
  t.after(async () => {
    // Let the round worker put the campaign down before it is deleted.
    for (let i = 0; i < 2; i++) { await new Promise((r) => setTimeout(r, 80)); (await store.getCampaignLock(c.id).acquire())(); }
    live.forgetTable(c.id); await store.deleteCampaign(c.id);
  });
  c.status = "active";
  c.locations = [place("mill"), place("cave")];
  c.focusedLocationId = "mill";
  c.players = Object.entries(heroes).map(([id, at]) => hero(id, at));
  await store.saveCampaign(c);
  const asked = [];
  const told = async (id, name, action, options = {}) => {
    const now = await store.getCampaign(id);
    asked.push({ name, action, at: now.focusedLocationId, playerIds: options.playerIds, telling: live.tellingAt(id) });
    await answer?.({ id, name, asked });
    return now;
  };
  t.mock.method(chat, "runDungeonMaster", told);
  t.mock.method(chat, "resolveExplorationRound", async (id, locId) => {
    const now = await store.getCampaign(id), loc = now.locations.find((l) => l.id === locId);
    const players = Object.keys(loc.pendingActions);
    loc.pendingActions = {}; loc.turnState = { mode: "exploration" };
    await store.saveCampaign(now);
    await told(id, "The Party", players.join(), { playerIds: players });
    return chat.closeBeat(id, locId);
  });
  const send = (playerId, locationId, extra = {}) => {
    live.postMove(c.id, playerId, { action: `${playerId} acts`, locationId, lockedAt: new Date().toISOString(), ...extra });
    runRounds(c.id);
  };
  const seen = () => live.readLive(c.id, store.getCampaign);
  return { id: c.id, asked, send, seen };
}

test("a round waits for everyone in the same place, and nobody anywhere else", async (t) => {
  const { asked, send, seen } = await table(t);
  send("a", "mill");
  assert.equal((await seen()).locations[0].pendingActions.a.action, "a acts", "shown at once, before the round is resolved");
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(asked.length, 0);
  send("c", "cave");
  await until(() => asked.length === 1);
  assert.deepEqual([asked[0].at, asked[0].action, asked[0].telling], ["cave", "c", "cave"]);
  send("b", "mill");
  await until(() => asked.length === 2);
  assert.deepEqual([asked[1].at, asked[1].action], ["mill", "a,b"]);
});

test("moves sent while another scene is being written are taken at once and written next", async (t) => {
  let finish;
  const held = new Promise((r) => { finish = r; });
  const { id, asked, send, seen } = await table(t, { answer: async ({ asked }) => { if (asked.length === 1) await held; } });
  send("c", "cave");
  await until(() => asked.length === 1);
  send("a", "mill"); send("b", "mill");
  const during = await seen();
  assert.deepEqual(Object.keys(during.locations[0].pendingActions), ["a", "b"]);
  assert.equal(during.telling, "cave");
  assert.equal(asked.length, 1, "never two scenes at once");
  finish();
  await until(() => asked.length === 2);
  assert.equal(asked[1].at, "mill");
  await until(async () => !live.tellingAt(id));
});

test("the group that has waited longest goes next, and an undecided group is passed over", () => {
  const c = { players: [hero("a", "x"), hero("b", "y"), hero("d", "z")], locations: [
    place("x", { lastBeatAt: "2026-01-01T00:03:00Z", pendingActions: { a: {} } }),
    place("y", { lastBeatAt: "2026-01-01T00:01:00Z", pendingActions: { b: {} } }),
    place("z", { lastBeatAt: "2026-01-01T00:00:00Z", pendingActions: {} }),
  ] };
  assert.deepEqual(readyLocations(c).map((l) => l.id), ["y", "x"]);
});

test("a round can be told to go with whoever has decided, but never with nobody", async (t) => {
  const { id, asked, send } = await table(t);
  runRounds(id, "mill");
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(asked.length, 0);
  send("a", "mill");
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(asked.length, 0, "an earlier go-now does not rush a later round");
  runRounds(id, "mill");
  await until(() => asked.length === 1);
  assert.equal(asked[0].action, "a");
});

test("in a fight only the hero whose turn it is can move", async (t) => {
  const { id, asked, send } = await table(t);
  const c = await store.getCampaign(id);
  startCombat(c, c.locations[0]);
  await store.saveCampaign(c);
  t.mock.method(chat, "advanceCombatAndRunEnemies", async () => store.getCampaign(id));
  send("b", "mill");
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(asked.length, 0);
  send("a", "mill");
  await until(() => asked.length === 1);
  assert.equal(asked[0].name, "A");
});

test("when the storyteller fails the table hears about it and can go on", async (t) => {
  t.mock.method(console, "error", () => {});
  const { id, asked, send } = await table(t, { answer: async ({ asked }) => { if (asked.length === 1) throw Object.assign(new Error("secret provider reply"), { status: 503 }); } });
  send("c", "cave");
  await until(async () => (await store.getCampaign(id)).displayEvents.some((e) => e.speaker === "DM Error"));
  const said = (await store.getCampaign(id)).displayEvents.find((e) => e.speaker === "DM Error").content;
  assert.match(said, /HTTP 503/);
  assert.doesNotMatch(said, /secret/);
  send("c", "cave");
  await until(() => asked.length === 2);
});

test("a place's timer starts only once the TV has told its story", () => {
  const now = Date.now(), at = new Date(now - 1000).toISOString();
  const c = { id: "timer-test", players: [], locations: [place("x", { turnState: { mode: "combat", deadlineAt: at } })] };
  live.reportPlayback(c.id, { active: true, locationIds: ["x"] }, now);
  c.presenting = live.playbackOf(c.id);
  assert.equal(playingAt(c, "x"), true);
  assert.equal(playingAt(c, "y"), false);
  assert.equal(live.effectiveDeadline(c, c.locations[0]), undefined);
  live.reportPlayback(c.id, { active: false }, now);
  c.presenting = live.playbackOf(c.id);
  assert.ok(Date.parse(live.effectiveDeadline(c, c.locations[0])) > now + 14_000);
  c.presenting = { active: true, updatedAt: now - 120_000 };
  assert.equal(playingAt(c), false, "a closed TV never locks the table");
  live.forgetTable(c.id);
});

test("a round nobody is waiting on has no timer, and the next one starts afresh", async (t) => {
  const { id, send, seen } = await table(t);
  send("a", "mill");
  await until(async () => (await store.getCampaign(id)).locations[0].pendingActions?.a);
  const c = await store.getCampaign(id);
  c.locations[0].pendingActions = {};
  c.locations[0].turnState.deadlineAt = new Date(Date.now() - 5000).toISOString();
  await store.saveCampaign(c);
  assert.equal((await seen()).locations[0].turnState.deadlineAt, undefined);
  send("a", "mill");
  assert.ok(Date.parse((await seen()).locations[0].turnState.deadlineAt) > Date.now() + 14_000);
  await until(async () => (await store.getCampaign(id)).locations[0].pendingActions?.a);
  assert.ok(Date.parse((await store.getCampaign(id)).locations[0].turnState.deadlineAt) > Date.now() + 14_000);
});

test("each group sees its own scene and choices", () => {
  const c = { players: [], images: [{ id: "i", url: "/cave.png" }], currentImageUrl: "/mill.png", focusedLocationId: "mill", currentScene: "The mill", dmStatus: "Writing", partyActions: [{ title: "Mill" }],
    locations: [place("mill"), place("cave", { imageId: "i", partyActions: [{ title: "Cave" }] })] };
  const cave = sceneAt(c, "cave");
  assert.deepEqual([cave.currentImageUrl, cave.currentScene, cave.dmStatus, cave.partyActions[0].title], ["/cave.png", "The cave", undefined, "Cave"]);
  assert.equal(sceneAt(c, "mill"), c);
});

test("a table seats twelve, and coming back always works", async (t) => {
  const { POST } = require("../src/app/api/join/route.ts");
  const { id } = await table(t, { heroes: Object.fromEntries(Array.from({ length: MAX_HEROES }, (_, i) => [`p${i}`, "mill"])) });
  const c = await store.getCampaign(id);
  c.status = "lobby"; await store.saveCampaign(c);
  const join = (name) => POST(new Request("http://test", { method: "POST", body: JSON.stringify({ joinCode: c.joinCode, name }) }));
  const full = await join("Newcomer");
  assert.equal(full.status, 409);
  assert.match((await full.json()).error, /full/);
  assert.equal((await join("p3")).status, 200);
  assert.equal((await store.getCampaign(id)).players.length, MAX_HEROES);
});
