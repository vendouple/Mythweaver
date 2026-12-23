const assert = require("node:assert/strict");
const { test } = require("node:test");
const store = require("../src/lib/campaign/store.ts");
const chat = require("../src/lib/aqua/chat.ts");
const live = require("../src/lib/campaign/live.ts");
const { runRounds } = require("../src/lib/aqua/rounds.ts");
const { advanceCombat, startCombat } = require("../src/lib/campaign/turns.ts");
const { remediesOf, spend, weaponsOf } = require("../src/lib/campaign/kit.ts");
const { diceGroup } = require("../src/lib/campaign/seats.ts");
const { rollD20Mode } = require("../src/lib/tools/dice.ts");
const fight = require("../src/lib/campaign/fight.ts");
const ids = require("../src/lib/utils/ids.ts");

const HP = (value, maxValue = value) => [{ name: "HP", value, maxValue }];
const hero = (id, more = {}) => ({ id, name: id, characterName: id.toUpperCase(), inventory: ["Rifle", "Sword"], abilities: [], notes: "", stats: HP(20), locationId: "yard", ...more });
const foe = (id, more = {}) => ({ id, name: id, description: "", stats: HP(12), defense: 10, attacks: [{ name: "Claw", damage: "1d6" }], locationId: "yard", ...more });
const table = (heroes = [hero("ann"), hero("bo")], foes = [foe("rat")]) => {
  const loc = { id: "yard", name: "The Yard", objects: [], cover: [], exits: [], createdAt: "" };
  return { id: "fight-test", status: "active", difficulty: "medium", campaignType: "tabletop", focusedLocationId: "yard", players: heroes, storyCharacters: foes, locations: [loc], displayEvents: [], messages: [], images: [] };
};
/** Dice that fall as told: each entry is [face, sides]. */
let made = 0;
const load = (t, ...throws) => {
  t.mock.method(ids, "createId", (kind) => `${kind}_${++made}`); // Making an id would use up a throw.
  t.mock.method(Math, "random", () => { const [face, sides] = throws.shift() ?? assert.fail("one throw too many"); return (face - 0.5) / sides; });
};
const begin = (t, c, ...faces) => { load(t, ...faces.map((f) => [f, 20])); fight.beginFight(c, c.locations[0], c.storyCharacters.map((f) => f.id)); t.mock.restoreAll(); return c.locations[0]; };

test("heroes and foes share one order, heroes first on a tie", (t) => {
  const c = table(), loc = begin(t, c, 7, 15, 15);
  assert.deepEqual(loc.turnState.order, ["bo", "rat", "ann"]);
  assert.equal(loc.turnState.activeId, "bo");
  fight.announceFight(c, loc); fight.announceFight(c, loc);
  assert.equal(c.displayEvents.filter((e) => e.type === "dice").length, 2, "shown once");
  assert.match(c.displayEvents.at(-1).content, /\*\*BO\*\*. Then rat and ANN/);
});

test("a foe without numbers leaves the fight to the storyteller", () => {
  const c = table(undefined, [foe("rat"), foe("ghost", { attacks: undefined })]), loc = c.locations[0];
  fight.beginFight(c, loc, ["rat", "ghost"]);
  assert.equal(loc.turnState.classic, undefined);
  assert.deepEqual(loc.turnState.order, ["ann", "bo"]);
});

test("an ordinary attack is thrown, applied and shown without the storyteller", (t) => {
  const c = table(), loc = begin(t, c, 20, 10, 5);
  load(t, [15, 20], [7, 10]);
  fight.playFightMove(c, loc, "ann", { kind: "attack", targetId: "rat", with: "Rifle" });
  assert.equal(c.storyCharacters[0].stats[0].value, 5);
  const [dice, line] = c.displayEvents;
  assert.equal(dice.dice.total, 15);
  assert.ok(line.quick && !line.ttsBatchId);
  assert.deepEqual([line.facts[0].kind, line.facts[0].id, line.facts[0].from], ["hit", "rat", 12]);
  assert.deepEqual([c.seatMoves.ann.outcome, c.seatMoves.ann.note], ["success", "7 damage"]);
  assert.match(loc.turnState.log[0], /rat now 5\/12 HP/);
});

test("a perfect hit doubles the dice but not the bonus, a near miss grazes, and a miss does nothing", (t) => {
  const c = table([hero("ann", { attacks: [{ name: "Axe", damage: "1d8+3" }] })], [foe("ogre", { stats: HP(40) })]), loc = begin(t, c, 20, 1), hp = c.storyCharacters[0].stats[0];
  const swing = (...dice) => { load(t, ...dice); fight.playFightMove(c, loc, "ann", { kind: "attack", targetId: "ogre", with: "Axe" }); t.mock.restoreAll(); };
  swing([20, 20], [4, 8], [5, 8]); assert.equal(hp.value, 28);
  swing([8, 20], [4, 8]); assert.equal(hp.value, 25, "half of 7, rounded down");
  swing([3, 20]); assert.equal(hp.value, 25);
});

test("foes hit more often on harder games, not less", (t) => {
  const dcOn = (difficulty) => {
    const c = table([hero("ann")], [foe("rat")]); c.difficulty = difficulty;
    const loc = begin(t, c, 1, 20);
    load(t, [1, 2], [1, 2], [1, 20]); fight.playFoes(c, loc); t.mock.restoreAll();
    return c.displayEvents.find((e) => e.dice).dice.dc;
  };
  assert.ok(dcOn("insane") < dcOn("medium") && dcOn("medium") < dcOn("easy"));
});

test("foes go for whom they said, throw together, and hand over to the next hero", (t) => {
  const c = table(undefined, [foe("rat", { plan: { text: "Aims at Bo", move: "attack", targetId: "bo" } }), foe("bat", { plan: { text: "Hides", move: "defend" } })]);
  const loc = begin(t, c, 3, 2, 20, 19);
  t.mock.method(Math, "random", () => 0.88);
  fight.playFoes(c, loc);
  assert.equal(c.players[0].stats[0].value, 20);
  assert.equal(c.players[1].stats[0].value, 14);
  assert.equal(loc.turnState.activeId, "ann");
  assert.deepEqual(loc.turnState.braced, ["bat"]);
  assert.deepEqual(c.displayEvents.map((e) => e.type), ["dice", "narration", "narration"]);
  assert.equal(c.storyCharacters[0].plan, undefined, "a plan is for one turn");
});

test("the round is owed once everyone has gone, and an ended fight at once", (t) => {
  const c = table([hero("ann")]), loc = begin(t, c, 20, 1), ts = loc.turnState;
  fight.playFightMove(c, loc, "ann", { kind: "defend" });
  fight.passTurn(c, loc);
  assert.equal(ts.activeId, "rat"); assert.equal(ts.telling, undefined);
  fight.playFoes(c, loc);
  assert.deepEqual([ts.activeId, ts.round, ts.telling], ["ann", 2, "round"]);
  assert.match(fight.fightBrief(c, loc), /Round 1 .*ANN braces/s);
  fight.roundTold(c, loc, false);
  assert.ok(ts.log.length, "an untold round waits for the next telling");
  c.storyCharacters[0].stats[0].value = 0;
  fight.passTurn(c, loc);
  assert.equal(ts.telling, "end");
  assert.match(fight.fightBrief(c, loc), /no foe is left standing/);
  fight.roundTold(c, loc, true);
  assert.equal(loc.turnState.mode, "exploration");
});

test("bracing makes a hero harder to hit until their next turn, and help makes one attack easier", (t) => {
  const c = table(), loc = begin(t, c, 20, 10, 5), ts = loc.turnState;
  fight.playFightMove(c, loc, "ann", { kind: "help", targetId: "bo" });
  fight.passTurn(c, loc);
  load(t, [2, 20], [16, 20], [4, 10]);
  fight.playFightMove(c, loc, "bo", { kind: "attack", targetId: "rat", with: "Rifle" });
  t.mock.restoreAll();
  assert.equal(c.displayEvents.find((e) => e.dice).dice.d20Mode, "advantage");
  assert.deepEqual(ts.aided, []);
  fight.playFightMove(c, loc, "bo", { kind: "defend" });
  assert.deepEqual(ts.braced, ["bo"]);
  fight.passTurn(c, loc); fight.passTurn(c, loc); ts.telling = undefined; fight.passTurn(c, loc);
  assert.equal(ts.activeId, "bo"); assert.deepEqual(ts.braced, []);
});

test("a fallen hero is skipped, can be helped up, and everyone falling ends the fight", (t) => {
  const c = table(), loc = begin(t, c, 20, 10, 5), ts = loc.turnState, bo = c.players[1];
  bo.stats[0].value = 0; bo.canAct = false; bo.conditions = ["downed"];
  assert.equal(fight.nextUp(c, loc), "rat");
  assert.equal(fight.fightMoveProblem(c, loc, "ann", { kind: "help", targetId: "bo" }), undefined);
  fight.playFightMove(c, loc, "ann", { kind: "help", targetId: "bo" });
  assert.deepEqual([bo.canAct, bo.stats[0].value, bo.conditions], [true, 5, []]);
  assert.equal(c.displayEvents.at(-1).facts[0].kind, "rise");
  bo.canAct = false; c.players[0].canAct = false;
  fight.passTurn(c, loc);
  assert.equal(ts.telling, "end"); assert.equal(fight.fightState(c, loc), "lost");
});

test("latecomers and reinforcements join the order; an empty table waits", (t) => {
  const c = table(), loc = begin(t, c, 20, 10, 5), ts = loc.turnState;
  c.players.push(hero("cy")); c.storyCharacters.push(foe("wolf"));
  load(t, [15, 20]); fight.beginFight(c, loc, ["wolf"]); t.mock.restoreAll();
  assert.deepEqual(ts.order, ["ann", "wolf", "bo", "rat"]);
  assert.equal(ts.activeId, "ann", "the fight does not start over");
  load(t, [12, 20]); fight.passTurn(c, loc); t.mock.restoreAll();
  assert.deepEqual(ts.order, ["ann", "wolf", "cy", "bo", "rat"]);
  for (const p of c.players) p.away = true;
  for (let i = 0; i < 5; i++) { fight.passTurn(c, loc); assert.ok(!ts.foes.includes(ts.activeId)); }
  // The older way seats them too.
  const old = table(); startCombat(old, old.locations[0]); old.players.push(hero("cy")); advanceCombat(old, old.locations[0]);
  assert.deepEqual(old.locations[0].turnState.order, ["ann", "bo", "cy"]);
});

test("reach: a blade needs a step or less, a rifle does not", (t) => {
  const zones = [["gate", ["yard"]], ["yard", ["gate", "roof"]], ["roof", ["yard"]]].map(([id, adjacentZoneIds]) => ({ id, name: id, adjacentZoneIds }));
  const c = table([hero("ann", { zoneId: "gate" })], [foe("rat", { zoneId: "roof" })]);
  c.locations[0].zones = zones;
  const loc = begin(t, c, 20, 1), can = (move) => fight.fightMoveProblem(c, loc, "ann", { targetId: "rat", ...move });
  assert.equal(can({ kind: "attack", with: "Sword" }), "out-of-reach");
  assert.equal(can({ kind: "attack", with: "Rifle" }), undefined);
  assert.equal(can({ kind: "attack", with: "Warhead" }), "no-target");
  fight.playFightMove(c, loc, "ann", { kind: "move", targetId: "rat" });
  assert.equal(c.players[0].zoneId, "yard");
  assert.equal(can({ kind: "attack", with: "Sword" }), undefined);
  fight.passTurn(c, loc);
});

test("packs lose members as they lose health", (t) => {
  const c = table([hero("ann")], [foe("thugs", { stats: HP(30), isGroup: true, count: 5, maxCount: 5 })]), loc = begin(t, c, 20, 1);
  load(t, [15, 20], [10, 10]);
  fight.playFightMove(c, loc, "ann", { kind: "attack", targetId: "thugs", with: "Rifle" });
  assert.equal(c.storyCharacters[0].count, 4);
});

test("a pack strikes three times and is read once", (t) => {
  const c = table(undefined, [foe("Raiders", { isGroup: true, count: 3, maxCount: 3 })]), loc = begin(t, c, 3, 2, 20);
  t.mock.method(Math, "random", () => 0.9);
  fight.playFoes(c, loc);
  const [line, ...more] = c.displayEvents.filter((e) => e.type === "narration");
  assert.equal(c.displayEvents.filter((e) => e.type === "dice").length, 3); assert.equal(more.length, 0);
  assert.equal(line.content, "**Raiders** hit BO for **6**, **6** and **6**.");
  assert.deepEqual(line.facts.map((f) => [f.kind, f.from]), [["hit", 20], ["hit", 14], ["hit", 8]]);
  assert.ok(line.facts[0].at < line.facts[1].at && line.facts[1].at < line.facts[2].at);
  assert.equal(c.players[1].stats[0].value, 2); assert.equal(loc.turnState.log.length, 3);
});

test("weapons and remedies are read from what a hero carries", () => {
  assert.deepEqual(weaponsOf(hero("ann", { inventory: ["Rusty Sword: old but keen", "Rifle ammo", "Silver pistol (6 shots)", "Rope"] })).map((w) => [w.name, w.damage, !!w.ranged]),
    [["Rusty Sword", "1d8", false], ["Silver pistol", "1d8", true], ["Bare hands", "1d4", false]]);
  const kit = ["Bandage x2", "Healing draught", "Lamp"];
  assert.deepEqual(remediesOf({ inventory: kit }), kit.slice(0, 2));
  assert.deepEqual(spend(kit, "Bandage x2"), ["Bandage x1", "Healing draught", "Lamp"]);
  assert.deepEqual(spend(["Bandage x1"], "Bandage x1"), []);
  assert.deepEqual(spend(kit, "Healing draught"), ["Bandage x2", "Lamp"]);
});

test("advantage keeps its bonus, and initiative 20s land with the rest", (t) => {
  load(t, [4, 20], [17, 20]);
  assert.deepEqual(rollD20Mode("advantage", 3), { notation: "1d20+3 advantage", rolls: [4, 17], modifier: 3, total: 20 });
  const roll = (total, more) => ({ type: "dice", dice: { notation: "1d20", rolls: [total], modifier: 0, total, reason: "Initiative", ...more } });
  assert.equal(diceGroup([roll(20), roll(1), roll(9)]), 3);
  assert.equal(diceGroup([roll(20, { dc: 10, outcome: "critical-success" }), roll(9)]), 0);
});

/* ── Through the round worker, with a stand-in storyteller ── */
const until = async (check) => { for (let i = 0; i < 300; i++) { if (await check()) return; await new Promise((r) => setTimeout(r, 15)); } assert.fail("timed out"); };

async function saved(t, { answer, foes = [foe("rat", { stats: HP(500) })] } = {}) {
  const c = await store.createCampaign("Fight test", "Steel.");
  t.after(async () => { for (let i = 0; i < 2; i++) { await new Promise((r) => setTimeout(r, 80)); (await store.getCampaignLock(c.id).acquire())(); } live.forgetTable(c.id); await store.deleteCampaign(c.id); });
  Object.assign(c, table([hero("ann"), hero("bo"), hero("cy")].map((h) => ({ ...h, stats: HP(900) })), foes), { id: c.id });
  fight.beginFight(c, c.locations[0], foes.map((f) => f.id));
  // Heroes first, so a new round always starts with a clean log.
  const ts = c.locations[0].turnState; ts.order = [...c.players, ...foes].map((x) => x.id); ts.activeId = ts.order[0];
  await store.saveCampaign(c);
  const asked = [];
  t.mock.method(chat, "runDungeonMaster", async (id, name, action, options = {}) => { asked.push({ name, action, options }); await answer?.(id, asked); });
  const now = () => store.getCampaign(c.id);
  const move = async (extra) => {
    const at = (await now()).locations[0].turnState, playerId = at.activeId;
    live.postMove(c.id, playerId, { action: "x", locationId: "yard", lockedAt: new Date().toISOString(), ...extra });
    runRounds(c.id);
    await until(async () => { const ts = (await now()).locations[0].turnState; return ts.mode !== "combat" || ts.activeId !== playerId || ts.round !== at.round; });
    await until(async () => { const ts = (await now()).locations[0].turnState; return !ts.telling && !live.tellingAt(c.id) && !ts.foes?.includes(ts.activeId); });
    return playerId;
  };
  runRounds(c.id);
  await until(async () => { const ts = (await now()).locations[0].turnState; return !ts.telling && !ts.foes.includes(ts.activeId) && !live.tellingAt(c.id); });
  return { id: c.id, asked, now, move };
}
const shoot = { fight: { kind: "attack", targetId: "rat", with: "Rifle" } };

test("a round of ordinary attacks costs one answer from the storyteller", async (t) => {
  const { asked, now, move } = await saved(t);
  asked.length = 0;
  const start = (await now()).locations[0].turnState.round;
  for (let i = 0; i < 9 && (await now()).locations[0].turnState.round === start; i++) await move(shoot);
  assert.equal(asked.length, 1);
  assert.equal(asked[0].name, "Round's end");
  assert.ok(asked[0].options.settled && asked[0].options.hiddenUserMessage);
  assert.deepEqual((await now()).locations[0].turnState.log, []);
});

test("an unusual move goes to the storyteller at once and is marked as told", async (t) => {
  const { asked, now, move } = await saved(t);
  const before = asked.length, who = await move({ action: "I cut the chandelier rope" });
  assert.match(asked[before].action, /chandelier/);
  assert.equal(asked[before].options.settled, undefined);
  const c = await now(), told = [...asked.slice(before + 1).map((a) => a.action), ...(c.locations[0].turnState.log || [])].join("\n");
  assert.match(told, new RegExp(`already told\\) ${who.toUpperCase()}: I cut the chandelier rope`));
});

test("a storyteller who stumbles does not stop the fight", async (t) => {
  const { now, move } = await saved(t, { answer: async () => { throw new Error("no answer"); } });
  t.mock.method(console, "error", () => {});
  for (let i = 0; i < 4; i++) await move(shoot);
  const ts = (await now()).locations[0].turnState;
  assert.equal(ts.mode, "combat"); assert.ok(ts.round >= 2); assert.ok(ts.log.length >= 4);
});

test("the last blow ends the fight with one telling, and the table is free again", async (t) => {
  const { asked, now, move } = await saved(t, { foes: [foe("rat", { stats: HP(1), defense: 5 })] });
  for (let i = 0; i < 40 && (await now()).locations[0].turnState.mode === "combat"; i++) await move(shoot);
  assert.equal((await now()).locations[0].turnState.mode, "exploration");
  assert.equal(asked.filter((a) => a.name === "Fight's end").length, 1);
});

test("what a fight needs survives saving", async (t) => {
  const { id, now } = await saved(t, { foes: [foe("rat", { stats: HP(50), zoneId: "roof", plan: { text: "Waits", move: "defend" } })] });
  const c = await now(); c.players[0].zoneId = "gate"; c.storyCharacters[0].plan = { text: "Aims at Ann", move: "attack", targetId: "ann" };
  c.locations[0].pendingActions = { ann: { action: "x", lockedAt: "", ...shoot } };
  await store.saveCampaign(c);
  const again = await store.getCampaign(id), ts = again.locations[0].turnState;
  assert.equal(again.players[0].zoneId, "gate"); assert.equal(again.storyCharacters[0].zoneId, "roof");
  assert.deepEqual(again.storyCharacters[0].plan, c.storyCharacters[0].plan);
  assert.deepEqual(again.locations[0].pendingActions.ann.fight, shoot.fight);
  assert.ok(ts.classic && ts.foes[0] === "rat" && ts.order.length === 4);
  assert.deepEqual(again.storyCharacters[0].attacks, [{ name: "Claw", damage: "1d6" }]);
});
