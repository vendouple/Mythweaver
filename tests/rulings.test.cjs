const assert = require("node:assert/strict");
const { test } = require("node:test");
const store = require("../src/lib/campaign/store.ts");
const dice = require("../src/lib/tools/dice.ts");
const tools = require("../src/lib/tools/registry.ts");
const tasks = require("../src/lib/campaign/tasks.ts");
const { applyDamage, resolveAttack } = require("../src/lib/tools/attack.ts");
const fight = require("../src/lib/campaign/fight.ts");
const blows = require("../src/lib/campaign/blows.ts");
const { projectLive } = require("../src/lib/campaign/live.ts");
const { extractChecks, rememberChecks, takeCheck } = require("../src/lib/aqua/choiceChecks.ts");

const HP = (value, maxValue = value) => [{ name: "HP", value, maxValue }];
const hero = (id, more = {}) => ({ id, name: id, characterName: id, joinedAt: "x", inventory: ["Sword"], abilities: [], notes: "", stats: HP(20), locationId: "room", ...more });
const foe = (id, more = {}) => ({ id, name: id, description: "", stats: HP(30), defense: 13, attacks: [{ name: "Claw", damage: "1d6" }], locationId: "room", ...more });
const fixture = (more = {}) => ({ status: "active", difficulty: "medium", rollMode: "standard", ttsEnabled: false, campaignType: "tabletop", focusedLocationId: "room", currentScene: "Room",
  players: [hero("ann"), hero("bo")], storyCharacters: [], displayEvents: [], playerActions: {}, partyActions: [],
  locations: [{ id: "room", name: "Room", objects: [], cover: [], exits: [], turnState: { mode: "exploration" } }], ...more });
async function saved(t, more) {
  const c = Object.assign(await store.createCampaign("Rulings test", "A vault."), fixture(more));
  t.after(() => store.deleteCampaign(c.id));
  await store.saveCampaign(c);
  return c.id;
}
/** d20s that fall as told. */
const falls = (t, ...faces) => t.mock.method(dice, "rollD20Mode", (_mode, modifier = 0) => { const f = faces.shift() ?? assert.fail("one throw too many"); return { notation: "1d20", rolls: [f], total: f + modifier, modifier }; });
const turn = (actionKey) => ({ actionKey, enemyPhase: false });
const check = (more) => ({ playerId: "ann", d20Mode: "normal", dc: 14, reason: "Pick lock", ...more });

test("every base DC shifts once on every difficulty, and difficulty alone never makes a task impossible", () => {
  const want = { easy: [2, 3, 8, 13, 14, 16, 18, 19, 28], medium: [3, 5, 10, 15, 16, 18, 20, 21, 30], hard: [5, 7, 12, 17, 18, 20, 20, 23, 32], insane: [7, 9, 14, 19, 20, 20, 20, 25, 34] };
  for (const [level, out] of Object.entries(want)) assert.deepEqual([3, 5, 10, 15, 16, 18, 20, 21, 30].map((dc) => dice.effectiveDc(dc, level)), out, level);
  assert.equal(dice.effectiveDc(20, "insane", false, 3), 23, "a bonus reaches further");
  assert.deepEqual(["easy", "medium", "hard", "insane"].map((d) => dice.effectiveDc(12, d, true)), [14, 12, 10, 8], "reversed for foes");
});

test("a 20 is the best that can be had: everything up to 20, a partial beyond it", () => {
  const judge = (baseDc, total, natural, partialWindow) => dice.judgeD20Outcome({ baseDc, dc: baseDc, total, natural, partialWindow }).outcome;
  assert.equal(judge(20, 20, 20), "critical-success");
  assert.equal(judge(21, 20, 20), "partial-success");
  assert.equal(judge(30, 20, 20, 0), "partial-success");
  assert.equal(judge(24, 25, 20), "critical-success", "a real bonus gets there");
  assert.equal(judge(3, 1, 1), "critical-failure");
  assert.equal(judge(21, 19, 19), "partial-success"); assert.equal(judge(21, 19, 19, 0), "failure");
});

test("a check without a ruling, or one that cannot succeed, is refused before the throw", async (t) => {
  const id = await saved(t); falls(t);
  t.mock.method(dice, "rollDice", () => assert.fail("must not roll"));
  for (const args of [check({ dc: undefined }), check({ dc: 0 }), check({ dc: 31 }), { notation: "1d20+2", reason: "Hm" }]) assert.match((await tools.runTool(id, "roll_dice", args)).error, /Nothing was rolled/);
});

test("progress survives turns and reloads, and finishing needs an action but no throw", async (t) => {
  const id = await saved(t); falls(t, 13);
  const first = await tools.runTool(id, "roll_dice", check({ task: "The vault lock", onPartial: "progress" }), turn("one"));
  assert.deepEqual([first.baseDc, first.dc, first.outcome, first.partialGives, first.task.status], [14, 14, "partial-success", "progress", "ready"]);
  const again = await tools.runTool(id, "roll_dice", check({ task: "vault lock" }), turn("one"));
  assert.ok(again.deduplicated && again.outcome === "partial-success", "the same action cannot finish its own near miss");
  const file = JSON.parse(await require("node:fs/promises").readFile(require("node:path").join("data", "campaigns", id, "campaign.json"), "utf8"));
  assert.equal(file.tasks[0].status, "ready", "on disk");
  assert.match(tasks.describeTasks(await store.getCampaign(id), "room"), /The vault lock.*NO roll/);
  const done = await tools.runTool(id, "roll_dice", check({ task: first.task.id, playerId: "bo" }), turn("two"));
  assert.deepEqual([done.rolled, done.outcome, done.task.status], [false, "success", "done"], "anybody may finish it");
  assert.equal((await store.getCampaign(id)).displayEvents.filter((e) => e.type === "dice").length, 1);
});

test("a failed attempt is never thrown again unchanged, by anybody, until something differs", async (t) => {
  const id = await saved(t); falls(t, 5, 16);
  assert.equal((await tools.runTool(id, "roll_dice", check({ task: "Lock" }), turn("one"))).task.status, "open");
  assert.match((await tools.runTool(id, "roll_dice", check({ task: "Lock" }), turn("two"))).error, /already tried/);
  assert.match((await tools.runTool(id, "roll_dice", check({ task: "lock", playerId: "bo" }), turn("two"))).error, /already tried/);
  assert.equal((await tools.runTool(id, "roll_dice", check({ task: "Lock", changed: "Bo found the right picks" }), turn("three"))).task.status, "done");
});

test("layered work adds up, a price buys the goal, and a binary check gives nothing", async (t) => {
  const id = await saved(t); falls(t, 14, 13, 20, 13, 13);
  const hack = (key) => tools.runTool(id, "roll_dice", check({ task: "Mainframe", steps: 6 }), turn(key));
  assert.equal((await hack("1")).task.progress, "2/6"); assert.equal((await hack("2")).task.progress, "3/6"); assert.equal((await hack("3")).task.status, "done");
  const paid = await tools.runTool(id, "roll_dice", check({ task: "Gate", onPartial: "cost" }), turn("4"));
  assert.equal(paid.task.status, "done"); assert.match(paid.task.meaning, /cost/);
  assert.equal((await tools.runTool(id, "roll_dice", check({ task: "Leap", partialWindow: 0 }), turn("5"))).outcome, "failure");
});

test("tasks are kept by place, and preparation counts without dice", async (t) => {
  const id = await saved(t);
  const c = await store.getCampaign(id);
  tasks.updateTask(c, { task: "Vault", steps: 4, done: 1, note: "Plans studied" }, "room");
  tasks.updateTask(c, { task: "Vault", steps: 4 }, "bank");
  assert.equal(c.tasks.length, 2);
  assert.match(tasks.describeTasks(c, "room"), /1\/4\. Plans studied/);
  assert.equal(projectLive(c).tasks, undefined, "screens never see the notes");
});

test("solo cards carry their task and go past 20, and a changed task cancels the plan", () => {
  const card = { title: "Crack it", prompt: "I crack it." };
  const groups = [{ playerId: "ann", actions: [{ ...card, checkDc: 24, task: "Vault", steps: 4, onPartial: "progress" }] }];
  const checks = extractChecks(groups, "ann");
  assert.deepEqual(groups[0].actions, [card], "nothing private reaches the phone");
  const c = { id: "solo-ruling", directionTurnId: "t", ...fixture(), players: [hero("ann")], playerActions: { ann: [card] } };
  const ready = () => { c.locations[0].pendingActions = {}; rememberChecks(c, checks); c.locations[0].pendingActions = { ann: { action: card.prompt, display: card.title } }; };
  ready(); assert.deepEqual(takeCheck(c, c.locations[0]), { playerId: "ann", dc: 24, task: "Vault", steps: 4, onPartial: "progress", reason: "Crack it", d20Mode: "normal" });
  ready(); tasks.updateTask(c, { task: "Vault", done: 1 }, "room"); assert.equal(takeCheck(c, c.locations[0]), undefined);
});

test("harm outside attacks is thrown once, weighed for each target and never applied twice", (t) => {
  const c = { id: "harm", ...fixture({ storyCharacters: [foe("imp", { immune: ["fire"] }), foe("ent", { weak: ["fire"] })] }) };
  const thrown = t.mock.method(dice, "rollDice", () => ({ notation: "2d6", rolls: [4, 4], total: 8, modifier: 0 }));
  const args = { harmId: "blast", targetIds: ["ann", "imp", "ent"], dice: "2d6", type: "fire", reason: "Gas explosion" };
  const first = applyDamage(c, args, turn("one"));
  assert.deepEqual(first.results.map((r) => r.damage), [8, 0, 16]);
  assert.equal(applyDamage(c, args, turn("one")).deduplicated, true);
  assert.equal(thrown.mock.callCount(), 1); assert.equal(c.players[0].stats[0].value, 12);
  assert.throws(() => applyDamage(c, { ...args, dice: "9d6" }, turn("one")), /already applied/);
  falls(t, 15, 4);
  const dodged = applyDamage(c, { harmId: "fall", targetIds: ["ann", "bo"], dice: "2d6", dodgeDc: 12, reason: "Falling beams" }, turn("two"));
  assert.deepEqual(dodged.results.map((r) => r.damage), [4, 8]);
  const healed = applyDamage(c, { harmId: "potion", targetIds: ["bo"], dice: "2d6", heal: true, reason: "Potion" }, turn("three"));
  assert.equal(healed.results[0].hpAfter, 20);
  assert.throws(() => applyDamage({ ...c, campaignType: "dnd", rulesMode: "full" }, args, turn("x")), /own tools/);
});

test("attacks use what the table knows: defense, weapon, kind of harm", (t) => {
  const c = { id: "atk", ...fixture({ storyCharacters: [foe("imp", { defense: 16, resists: ["slashing"] })] }) };
  falls(t, 15, 17);
  t.mock.method(dice, "rollDice", (notation) => { assert.equal(notation, "1d8"); return { notation, rolls: [7], total: 7, modifier: 0 }; });
  const args = { strikeId: "a", attackerId: "ann", targetId: "imp", dc: 5, damageDice: "9d9", attackName: "Sword", partialDamage: "none" };
  assert.equal(resolveAttack(c, args, turn("one")).hit, false, "16, not the 5 it was told");
  assert.equal(resolveAttack(c, { ...args, strikeId: "b" }, turn("one")).appliedDamage, 3);
});

test("established foes stay as they are unless the story changes them, and wounds stay", () => {
  const c = { id: "arm", ...fixture({ storyCharacters: [foe("ogre", { attacks: undefined, defense: undefined, stats: HP(25, 30) })] }) }, ogre = c.storyCharacters[0];
  const numbers = { defense: 12, hp: 40, attacks: [{ name: "Club", damage: "1d8" }], resists: ["cold"] };
  assert.deepEqual(fight.armFoe(ogre, numbers, c), []);
  assert.deepEqual([ogre.stats[0].value, ogre.stats[0].maxValue], [35, 40]);
  c.locations[0].turnState = { mode: "combat", classic: true, foes: ["ogre"], announced: false };
  assert.deepEqual(fight.armFoe(ogre, { defense: 14 }, c), [], "still being set up");
  c.locations[0].turnState.announced = true;
  assert.deepEqual(fight.armFoe(ogre, { defense: 18, hp: 90 }, c), ["defense", "hp"]);
  assert.deepEqual([ogre.defense, ogre.stats[0].maxValue], [14, 40]);
  assert.deepEqual(fight.steadyStats(c, ogre, { stats: [{ name: "HP", value: 80, maxValue: 90 }] }), [{ name: "HP", value: 40, maxValue: 40 }]);
  fight.armFoe(ogre, { defense: 9, change: "armour shattered" }, c);
  assert.equal(ogre.defense, 9);
});

test("the storyteller sees final odds, difficulty included", () => {
  const odds = (difficulty) => { const c = { id: "odds", ...fixture({ difficulty, storyCharacters: [foe("ogre")] }) }; c.locations[0].turnState = { mode: "combat", foes: ["ogre"] }; return fight.sizeUp(c, c.locations[0])[0]; };
  const medium = odds("medium"), insane = odds("insane"), easy = odds("easy");
  assert.equal(medium.hitsHeroes, "55%"); assert.equal(insane.hitsHeroes, "75%"); assert.equal(medium.heroesHitIt, "40%");
  assert.ok(insane.attacksToFellIt > medium.attacksToFellIt && medium.attacksToFellIt > easy.attacksToFellIt);
});

test("a boss changes once at each threshold, and only while it stands", () => {
  const c = { id: "boss", ...fixture({ storyCharacters: [foe("wyrm", { stats: HP(40), phases: [{ at: 50, name: "the shell cracks", defense: 9, weak: ["cold"] }, { at: 20, name: "it goes berserk", attacks: [{ name: "Frenzy", damage: "3d6" }] }] })] }) }, wyrm = c.storyCharacters[0];
  assert.equal(projectLive(c).storyCharacters[0].phases, undefined, "a surprise stays one");
  assert.match(blows.hurt(wyrm, 21).aside, /shell cracks/); assert.equal(wyrm.defense, 9);
  assert.equal(blows.hurt(wyrm, 1).aside, "");
  assert.match(blows.hurt(wyrm, 6, "cold").aside, /cut.*berserk/s); assert.equal(wyrm.attacks[0].name, "Frenzy");
  assert.equal(wyrm.phases, undefined);
});

test("full D&D keeps its own maths: no shift, no partials, a 20 as before", async (t) => {
  const id = await saved(t, { campaignType: "dnd", rulesMode: "full", difficulty: "insane" }); falls(t, 14, 20);
  const near = await tools.runTool(id, "roll_dice", { playerName: "Guard", isNpc: true, d20Mode: "normal", dc: 15, partialWindow: 4, task: "Door" });
  assert.deepEqual([near.dc, near.outcome, near.baseDc, near.task], [15, "failure", undefined, undefined]);
  assert.equal((await tools.runTool(id, "roll_dice", { playerName: "Guard", isNpc: true, d20Mode: "normal", dc: 25 })).outcome, "critical-success");
});
