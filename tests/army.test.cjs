const assert = require("node:assert/strict");
const { test } = require("node:test");
const { crowdDots, portraitPrompt, splitArmy } = require("../src/lib/campaign/army.ts");
const { looksOf, streaksOf } = require("../src/lib/campaign/looks.ts");
const { resolveOrPromoteNpc } = require("../src/lib/campaign/store.ts");
const fight = require("../src/lib/campaign/fight.ts");
const { readyLocations } = require("../src/lib/campaign/turns.ts");

const HP = (value, maxValue = value) => [{ name: "HP", value, maxValue }];
const hero = (id, more = {}) => ({ id, name: id, characterName: id.toUpperCase(), inventory: ["Rifle"], abilities: [], notes: "", stats: HP(200), locationId: "yard", ...more });
const foe = (id, more = {}) => ({ id, name: id, description: "", stats: HP(120), defense: 10, attacks: [{ name: "Claw", damage: "1d6" }], locationId: "yard", ...more });
const army = (more = {}) => foe("army", { name: "Bridge raiders", description: "Ragged fighters in wet leather", isGroup: true, count: 100, maxCount: 100, portraitUrl: "/army.png", attacks: [{ name: "Hook", damage: "1d8" }, { name: "Crossbow", damage: "1d6", ranged: true }], ...more });
const table = (heroes, foes) => ({ id: "army-test", status: "active", difficulty: "medium", campaignType: "tabletop", focusedLocationId: "yard", players: heroes, storyCharacters: foes, displayEvents: [], messages: [], images: [],
  locations: [{ id: "yard", name: "The Yard", objects: [], cover: [], exits: [], createdAt: "" }] });
/** A fight in a fixed order, past the first throws. */
const fighting = (c, order, foes) => { c.locations[0].turnState = { mode: "combat", classic: true, order, activeId: order[0], round: 1, foes, rolls: {}, log: [] }; return c.locations[0]; };
const total = (list, of) => list.reduce((sum, one) => sum + of(one), 0);

test("an army of a hundred becomes units with their own weapons, and nobody is lost", () => {
  const c = table([hero("ann")], [army({ count: 90, stats: HP(100, 120) })]), units = splitArmy(c, c.storyCharacters[0]);
  assert.deepEqual(units.map((u) => u.name), ["Bridge raiders’ front ranks", "Bridge raiders’ sharpshooters", "Bridge raiders’ flankers", "Bridge raiders’ reserves"]);
  assert.deepEqual([total(units, (u) => u.count), total(units, (u) => u.maxCount), total(units, (u) => u.stats[0].value), total(units, (u) => u.stats[0].maxValue)], [90, 100, 100, 120]);
  assert.equal(units[0].id, "army", "what pointed at the army still finds it");
  assert.deepEqual(units[1].attacks.map((a) => a.name), ["Crossbow"]);
  assert.deepEqual(units[0].attacks.map((a) => a.name), ["Hook"]);
  assert.deepEqual(units.map((u) => !!u.portraitUrl), [true, false, false, false], "each new unit gets its own picture");
  assert.equal(c.storyCharacters.length, 4);
  assert.equal(splitArmy(c, units[0]).length, 1, "never twice");
});

test("small bands stay whole, and an army without bows has no sharpshooters", () => {
  const small = army({ count: 12, maxCount: 12 }), c = table([], [small]);
  assert.deepEqual(splitArmy(c, small), [small]);
  const swords = army({ attacks: [{ name: "Hook", damage: "1d8" }] });
  assert.ok(!splitArmy(table([], [swords]), swords).some((u) => /sharp/.test(u.name)));
});

test("a fight sorts one big crowd, but leaves an army the storyteller already split", () => {
  const one = table([hero("ann")], [foe("rusk"), army()]);
  fight.beginFight(one, one.locations[0], ["rusk", "army"]);
  assert.equal(one.locations[0].turnState.foes.length, 5);
  const two = table([hero("ann")], [army(), army({ id: "riders", name: "Riders" })]);
  fight.beginFight(two, two.locations[0], ["army", "riders"]);
  assert.equal(two.locations[0].turnState.foes.length, 2);
});

test("calling a split army by its old name reaches it, without making a second one or undoing the split", () => {
  const c = table([hero("ann")], [army()]);
  splitArmy(c, c.storyCharacters[0]);
  const update = { name: "Bridge raiders", count: 80, status: "Wavering" }, found = resolveOrPromoteNpc(c, update, "yard");
  assert.equal(found.id, "army");
  assert.deepEqual(update, { status: "Wavering" });
  assert.equal(resolveOrPromoteNpc(c, { name: "Bridge raiders' reserves" }, "yard").id, "army-reserves", "either kind of apostrophe");
});

test("ten dots stand for any crowd", () => {
  assert.deepEqual(crowdDots(3, 5), [1, 1, 1, 0, 0]);
  const dots = crowdDots(62, 100);
  assert.equal(dots.length, 10);
  assert.ok(dots.slice(0, 6).every((d) => d === 1) && Math.abs(dots[6] - 0.2) < 1e-9 && dots[7] === 0);
  assert.match(portraitPrompt(army(), "a tale"), /^Group portrait/);
  assert.match(portraitPrompt(foe("rusk"), "a tale"), /^Close-up/);
});

test("instant speed: one move out of turn, then the next turn is missed", () => {
  const c = table([hero("ann"), hero("flash", { abilities: ["Instant speed: moves before thought"] }), hero("cy")], [foe("rat")]);
  const loc = fighting(c, ["ann", "cy", "flash", "rat"], ["rat"]), swing = { kind: "attack", targetId: "rat", with: "Rifle" };
  assert.equal(fight.fightMoveProblem(c, loc, "cy", { ...swing, jump: true }), "not-your-turn", "only the fast ones");
  assert.equal(fight.fightMoveProblem(c, loc, "flash", { ...swing, jump: true }), undefined);
  fight.heroMoves(c, loc, "flash", { ...swing, jump: true });
  assert.equal(loc.turnState.activeId, "ann", "the turn it interrupted goes on");
  assert.equal(fight.fightMoveProblem(c, loc, "flash", { ...swing, jump: true }), "not-your-turn", "once");
  fight.heroMoves(c, loc, "ann", { kind: "defend" });
  assert.equal(fight.nextUp(c, loc), "rat");
  fight.heroMoves(c, loc, "cy", { kind: "defend" });
  assert.equal(loc.turnState.activeId, "rat", "its own turn is passed over");
  fight.playFoes(c, loc); loc.turnState.telling = undefined;
  assert.ok(fight.canJumpIn(c, loc, "flash"), "and then it is ready again");
  assert.equal(fight.canJumpIn({ ...c, campaignType: "dnd", rulesMode: "full" }, loc, "flash"), false);
});

test("a fast hero alone against one foe still gets the fight round to them again", () => {
  const c = table([hero("flash", { swift: true })], [foe("rat")]), loc = fighting(c, ["rat", "flash"], ["rat"]);
  fight.heroMoves(c, loc, "flash", { kind: "defend", jump: true });
  fight.passTurn(c, loc);
  assert.equal(loc.turnState.activeId, "rat");
  assert.equal(loc.turnState.telling, "round", "not the end of the fight");
});

test("ending a fight out of turn ends it", (t) => {
  t.mock.method(Math, "random", () => 0.9);
  const c = table([hero("ann"), hero("flash", { swift: true })], [foe("rat", { stats: HP(1) })]), loc = fighting(c, ["ann", "flash", "rat"], ["rat"]);
  fight.heroMoves(c, loc, "flash", { kind: "attack", targetId: "rat", with: "Rifle", jump: true });
  assert.equal(loc.turnState.telling, "end");
});

test("a fast foe answers for a comrade who was struck, then misses its turn", (t) => {
  t.mock.method(Math, "random", () => 0.9);
  const c = table([hero("ann"), hero("bo")], [foe("rat"), foe("blur", { swift: true })]), loc = fighting(c, ["ann", "blur", "bo", "rat"], ["rat", "blur"]);
  fight.heroMoves(c, loc, "ann", { kind: "attack", targetId: "rat", with: "Rifle" });
  assert.ok(c.displayEvents.some((e) => /\*\*blur\*\* answers in an instant/.test(e.content)));
  assert.equal(loc.turnState.activeId, "bo");
});

test("a fight on the floor finishes its round before another group goes, unless its clock ran out", () => {
  const c = table([hero("ann"), hero("bo", { locationId: "cave" })], [foe("rat")]);
  const loc = fighting(c, ["ann", "rat"], ["rat"]), cave = { id: "cave", name: "Cave", objects: [], cover: [], exits: [], createdAt: "", pendingActions: { bo: { action: "x", lockedAt: "" } } };
  c.locations.push(cave); c.activeLocationId = "yard";
  const ready = (forced) => readyLocations(c, forced).map((l) => l.id);
  loc.turnState.deadlineAt = new Date(Date.now() + 60_000).toISOString();
  assert.deepEqual(ready(), ["cave"], "nothing has happened in this round yet");
  loc.turnState.log = ["ann hits rat"];
  assert.deepEqual(ready(), []);
  assert.deepEqual(ready(new Set(["cave"])), ["cave"], "the host can still send them");
  loc.turnState.deadlineAt = new Date(Date.now() - 1).toISOString();
  assert.deepEqual(ready(), ["cave"]);
  loc.turnState.telling = "round"; loc.lastBeatAt = "2030";
  assert.deepEqual(ready(), ["yard", "cave"], "its story comes first");
});

test("what shows around a portrait: the worst first, and only runs the table has seen", () => {
  const kinds = (one, run) => looksOf(one, run).map((l) => l.kind);
  assert.deepEqual(kinds({ stats: HP(3, 20), conditions: ["raging", "stunned"] }), ["stunned", "rage", "hurt"]);
  assert.deepEqual(kinds({ stats: HP(20), canAct: false }), ["stunned"]);
  assert.deepEqual(kinds({ stats: HP(0, 20), conditions: ["downed"], canAct: false }), []);
  assert.deepEqual(kinds({ stats: HP(20), conditions: ["encouraged by the storm"] }), [], "a word inside a word is not a rage");
  assert.deepEqual(looksOf({ stats: HP(20) }, 3), [{ kind: "streak", label: "3 in a row" }]);
  const roll = (id, outcome) => ({ id, type: "dice", playerId: "a", createdAt: "", dice: { notation: "1d20", rolls: [9], modifier: 0, total: 9, outcome } });
  const events = [roll("1", "failure"), roll("2", "success"), roll("3", "partial-success"), roll("4", "strong-success"), roll("5", "critical-success")];
  assert.equal(streaksOf(events).get("a"), 3);
  assert.equal(streaksOf(events, new Set(["5"])).get("a"), 2);
});
