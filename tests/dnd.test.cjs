const assert = require("node:assert/strict");
const { test } = require("node:test");
const store = require("../src/lib/campaign/store.ts");
const fight = require("../src/lib/campaign/fight.ts");
const ids = require("../src/lib/utils/ids.ts");
const rules = require("../src/lib/rules/sheet.ts");
const checks = require("../src/lib/rules/checks.ts");
const { CLASSES, ANCESTRIES, FEATURES } = require("../src/lib/rules/classes.ts");
const { SPELLS, spellOf, CONDITIONS } = require("../src/lib/rules/spells.ts");
const { runDndTool, sheetCheck } = require("../src/lib/tools/dnd.ts");
const { rollDice } = require("../src/lib/tools/dice.ts");

const hero = (id, className, more = {}, level = 1) => {
  const p = { id, name: id, characterName: id.toUpperCase(), inventory: [], abilities: [], notes: "", stats: [], locationId: "yard" };
  rules.equip(p, { className, ancestry: more.ancestry || "dwarf" });
  while (p.sheet.level < level) rules.levelUp(p);
  const { ancestry, ...rest } = more;
  return Object.assign(p, rest);
};
const foe = (id, more = {}) => ({ id, name: id, description: "", stats: [{ name: "HP", value: 40, maxValue: 40 }], defense: 12, attacks: [{ name: "Claw", damage: "1d6", toHit: 4, type: "slashing" }], locationId: "yard", ...more });
const table = (heroes, foes = [foe("ogre")]) => ({
  id: "dnd-test", status: "active", difficulty: "insane", campaignType: "dnd", rulesMode: "full", focusedLocationId: "yard", players: heroes, storyCharacters: foes,
  locations: [{ id: "yard", name: "The Yard", objects: [], cover: [], exits: [], createdAt: "" }], displayEvents: [], messages: [], images: [],
});
let made = 0;
/** Dice that fall as told: each entry is [face, sides]. */
const load = (t, ...throws) => {
  t.mock.restoreAll();
  t.mock.method(ids, "createId", (kind) => `${kind}_${++made}`);
  t.mock.method(Math, "random", () => { const [face, sides] = throws.shift() ?? assert.fail("one throw too many"); return (face - 0.5) / sides; });
  return throws;
};
/** A fight already under way, with the first hero to move. */
const begin = (c) => { const loc = c.locations[0]; loc.turnState = { mode: "combat", classic: true, announced: true, order: [...c.players, ...c.storyCharacters].map((x) => x.id), activeId: c.players[0].id, round: 1, foes: c.storyCharacters.map((f) => f.id), rolls: {}, log: [] }; return loc; };
const hp = (one) => one.stats.find((s) => s.name === "HP").value;
const play = (t, c, who, move, ...throws) => { const left = load(t, ...throws); const over = fight.playFightMove(c, c.locations[0], who, move); assert.equal(left.length, 0, "every loaded die was thrown"); t.mock.restoreAll(); return over; };

test("every class makes a sheet that works at every level", () => {
  for (const className of Object.keys(CLASSES)) for (const ancestry of Object.keys(ANCESTRIES)) {
    const p = hero("x", className, { ancestry }), start = p.stats[0].value;
    assert.equal(start, p.stats[0].maxValue);
    assert.ok(start >= 7 && start <= 16, `${className} ${start}`);
    for (let l = 2; l <= 5; l++) { assert.ok(rules.levelUp(p).length); assert.equal(p.sheet.level, l); assert.equal(p.stats[0].maxValue, rules.maxHpOf(p.sheet), `${className} ${l}`); }
    assert.deepEqual(rules.levelUp(p), [], "five is the most");
    assert.equal(new Set(p.sheet.skills).size, p.sheet.skills.length);
    for (const a of rules.attacksOf(p)) { assert.ok(/^\d+$/.test(a.damage) || rollDice(a.damage)); assert.ok(a.toHit >= 0); }
    if (CLASSES[className].casts) for (let l = 1; l <= rules.slotsOf(p.sheet).length; l++) if (rules.slotsOf(p.sheet)[l - 1]) assert.ok(p.sheet.spells.some((id) => spellOf(id).level === l), `${className} has nothing for level ${l}`);
  }
});

test("the numbers match the rulebook", () => {
  const fighter = hero("f", "fighter"), monk = hero("m", "monk"), wizard = hero("w", "wizard", { ancestry: "human" }), cleric = hero("c", "cleric");
  assert.deepEqual([rules.armorClass(fighter), rules.armorClass(monk), rules.armorClass(wizard), rules.armorClass(cleric)], [16, 15, 11, 15]);
  assert.equal(fighter.stats[0].value, 13, "d10 + Con 2 + dwarf 1");
  assert.deepEqual(rules.attacksOf(fighter)[0], { name: "Greatsword", damage: "2d6+3", toHit: 5, type: "slashing" });
  assert.deepEqual([rules.spellDc(wizard.sheet), rules.spellAttack(wizard.sheet)], [13, 5]);
  assert.deepEqual([1, 2, 3, 4, 5].map((l) => rules.slotsOf(hero("w", "wizard", {}, l).sheet)), [[2], [3], [4, 2], [4, 3], [4, 3, 2]]);
  assert.deepEqual([1, 3, 5].map((l) => rules.slotsOf(hero("w", "warlock", {}, l).sheet)), [[1], [0, 2], [0, 0, 2]]);
  assert.equal(rules.checkBonus(hero("r", "rogue").sheet, "stealth"), 7, "Dex 3 + expertise 4");
  assert.equal(rules.saveBonus(wizard, "int"), 5);
  assert.equal(hero("w", "wizard", {}, 4).sheet.scores.int, 19, "+2 at level 4");
  wizard.effects = [{ name: "mage-armored" }]; assert.equal(rules.armorClass(wizard), 14);
  fighter.inventory.push("Shield", "Plate armor +1"); assert.equal(rules.armorClass(fighter), 21);
});

test("spells, features and conditions only name things that exist", () => {
  assert.equal(new Set(SPELLS.map((s) => s.id)).size, SPELLS.length);
  for (const s of SPELLS) { for (const c of s.for) assert.ok(CLASSES[c].casts, `${s.id} for ${c}`); for (const d of [s.dice, s.more]) if (d) rollDice(d); if (s.how === "save") assert.ok(s.save); if (s.target.endsWith("s")) assert.ok(s.most > 1); }
  for (const f of FEATURES) for (const from of Object.keys(f.from)) assert.ok(CLASSES[from] || ANCESTRIES[from]);
  for (const c of CONDITIONS) assert.equal(checks.effectsOn({ conditions: [c.toUpperCase()] })[0].name, c);
  assert.ok(SPELLS.length >= 40);
});

test("a hit needs the armor class, whatever the campaign's difficulty; there are no grazes", (t) => {
  const c = table([hero("ann", "fighter")]), ogre = c.storyCharacters[0]; begin(c);
  const swing = (...dice) => play(t, c, "ann", { kind: "attack", targetId: "ogre", with: "Greatsword" }, ...dice);
  swing([6, 20]); assert.equal(hp(ogre), 40, "11 against 12");
  swing([7, 20], [3, 6], [4, 6]); assert.equal(hp(ogre), 30);
  swing([20, 20], [3, 6], [4, 6], [1, 6], [2, 6]); assert.equal(hp(ogre), 17, "dice twice, bonus once");
  swing([1, 20]); assert.equal(hp(ogre), 17);
});

test("resistance halves, weakness doubles, immunity stops harm", () => {
  const f = foe("x", { resists: ["fire"], weak: ["cold"], immune: ["poison"] });
  assert.deepEqual(["fire", "cold", "poison", "acid"].map((k) => checks.harm(f, 9, k)), [4, 18, 0, 9]);
  assert.equal(checks.harm(hero("d", "wizard", { ancestry: "tiefling" }), 9, "fire"), 4);
  assert.equal(checks.harm({ id: "b", effects: [{ name: "raging" }] }, 9, "slashing"), 4);
});

test("conditions turn into advantage and disadvantage, and cancel out", () => {
  const free = { id: "a" }, with_ = (...names) => ({ id: "b", effects: names.map((name) => ({ name })) });
  const mode = (a, b, how) => checks.attackMode(a, b, { near: true, ...how });
  assert.equal(mode(free, with_("restrained")), "advantage");
  assert.equal(mode(with_("poisoned"), free), "disadvantage");
  assert.equal(mode(with_("poisoned"), with_("restrained")), "normal");
  assert.equal(mode(free, with_("prone")), "advantage");
  assert.equal(mode(free, with_("prone"), { ranged: true }), "disadvantage");
});

test("a level 5 fighter strikes twice, and the second swing finds another foe", (t) => {
  const c = table([hero("ann", "fighter", {}, 5)], [foe("rat", { stats: [{ name: "HP", value: 5, maxValue: 5 }] }), foe("ogre")]); begin(c);
  play(t, c, "ann", { kind: "attack", targetId: "rat", with: "Greatsword" }, [15, 20], [3, 6], [3, 6], [15, 20], [3, 6], [3, 6]);
  assert.equal(hp(c.storyCharacters[0]), 0); assert.ok(hp(c.storyCharacters[1]) < 40);
  assert.match(c.displayEvents.at(-1).content, /rat for \*\*\d+\*\* \(down\), and? ?ogre|rat for \*\*\d+\*\* \(down\), ogre|ogre for/);
});

test("a rogue's sneak attack needs an opening", (t) => {
  const c = table([hero("ann", "rogue"), hero("bo", "fighter")]); begin(c);
  play(t, c, "ann", { kind: "attack", targetId: "ogre", with: "Shortsword" }, [15, 20], [4, 6], [5, 6]);
  assert.equal(hp(c.storyCharacters[0]), 40 - (4 + 3) - 5);
  const alone = table([hero("ann", "rogue")]); begin(alone);
  play(t, alone, "ann", { kind: "attack", targetId: "ogre", with: "Shortsword" }, [15, 20], [4, 6]);
  assert.equal(hp(alone.storyCharacters[0]), 33);
});

test("Fireball: one throw of damage, a save each, slots used", (t) => {
  const c = table([hero("wiz", "wizard", {}, 5)], [foe("a"), foe("b", { resists: ["fire"] })]); begin(c);
  const over = play(t, c, "wiz", { kind: "spell", with: "fireball", targetId: "a" }, ...Array(8).fill([4, 6]), [5, 20], [15, 20]);
  assert.equal(over, true);
  assert.equal(hp(c.storyCharacters[0]), 8, "32, failed"); assert.equal(hp(c.storyCharacters[1]), 32, "half for the save, half again for resisting");
  assert.deepEqual(rules.slotsLeft(c.players[0].sheet), [4, 3, 1]);
  const line = c.displayEvents.at(-1);
  assert.match(line.content, /WIZ\*\* casts Fireball: a \*\*32\*\*, b \*\*8\*\* \(half\)/);
  assert.equal(line.facts.length, 2);
});

test("a quick spell leaves the turn, but only one slot is spent on it", (t) => {
  const c = table([hero("cle", "cleric"), hero("bo", "fighter")]), loc = begin(c); c.players[1].stats[0].value = 0; c.players[1].canAct = false; c.players[1].conditions = ["downed"]; c.players[1].sheet.dying = { made: 1, failed: 2 };
  c.players[0].sheet.spells = ["sacred-flame", "healing-word", "guiding-bolt"];
  assert.equal(play(t, c, "cle", { kind: "spell", with: "healing-word", targetId: "bo" }, [2, 4], [3, 4]), false);
  assert.equal(hp(c.players[1]), 8); assert.equal(c.players[1].canAct, true); assert.equal(c.players[1].sheet.dying, undefined);
  const problem = (id, targetId = "ogre") => fight.fightMoveProblem(c, loc, "cle", { kind: "spell", with: id, targetId });
  assert.equal(problem("guiding-bolt"), "once-a-turn");
  assert.equal(problem("healing-word", "bo"), "once-a-turn");
  assert.equal(problem("sacred-flame"), undefined);
  assert.equal(problem("fireball"), "no-spell");
  c.players[0].sheet.slotsUsed = [2]; loc.turnState.spent = undefined;
  assert.equal(problem("guiding-bolt"), "used-up");
});

test("holding a spell: a new one replaces it, a wound can break it", (t) => {
  const c = table([hero("cle", "cleric"), hero("bo", "fighter")]), loc = begin(c), [cle, bo] = c.players; cle.sheet.spells = ["bless", "shield-of-faith"]; cle.sheet.level = 2;
  play(t, c, "cle", { kind: "spell", with: "bless", targetId: "bo" });
  assert.ok(checks.has(bo, "blessed") && checks.has(cle, "blessed"));
  loc.turnState.spent = undefined;
  play(t, c, "cle", { kind: "spell", with: "shield-of-faith", targetId: "bo" });
  assert.ok(!checks.has(bo, "blessed") && checks.has(bo, "shielded"));
  assert.equal(fight.numbersOf(c, bo).defense, 18);
  loc.turnState.activeId = "ogre"; cle.stats[0].value = 9; c.storyCharacters[0].plan = { text: "x", move: "attack", targetId: "cle" };
  load(t, [1, 1], [15, 20], [3, 6], [2, 20]); // Which attack, the throw, the harm, the failed save.
  fight.playFoes(c, loc); t.mock.restoreAll();
  assert.ok(!checks.has(bo, "shielded"));
});

test("Hold Person: the turn is lost, close hits are perfect, and they throw to get free", (t) => {
  const c = table([hero("cle", "cleric", {}, 3), hero("bo", "fighter")], [foe("thug", { creature: "person" }), foe("wolf", { creature: "beast" })]), loc = begin(c), thug = c.storyCharacters[0];
  c.players[0].sheet.spells.push("hold-person");
  assert.equal(fight.fightMoveProblem(c, loc, "cle", { kind: "spell", with: "hold-person", targetId: "wolf" }), "not-a-person");
  play(t, c, "cle", { kind: "spell", with: "hold-person", targetId: "thug" }, [3, 20]);
  assert.ok(checks.helpless(thug));
  load(t); fight.passTurn(c, loc); assert.equal(loc.turnState.activeId, "bo");
  play(t, c, "bo", { kind: "attack", targetId: "thug", with: "Greatsword" }, [9, 20], [8, 20], [1, 6], [1, 6], [1, 6], [1, 6]);
  assert.equal(hp(thug), 40 - 7, "4 dice and one bonus");
  load(t, [18, 20]); fight.passTurn(c, loc);
  assert.equal(loc.turnState.activeId, "wolf", "the held one lost its turn"); assert.ok(!checks.helpless(thug), "and broke free after it");
});

test("death saves come with the hero's turn; three of a kind settle it, a 20 stands them up", (t) => {
  const fall = (dying) => { const c = table([hero("ann", "fighter"), hero("bo", "fighter")]), bo = c.players[1]; begin(c); Object.assign(bo, { canAct: false, conditions: ["downed"] }); bo.stats[0].value = 0; bo.sheet.dying = dying; return [c, c.locations[0], bo]; };
  let [c, loc, bo] = fall({ made: 0, failed: 0 });
  load(t, [12, 20]); fight.passTurn(c, loc); assert.deepEqual(bo.sheet.dying, { made: 1, failed: 0 }); assert.equal(loc.turnState.activeId, "ogre");
  [c, loc, bo] = fall({ made: 0, failed: 1 }); load(t, [1, 20]); fight.passTurn(c, loc); assert.ok(rules.isDead(bo), "a 1 counts twice");
  [c, loc, bo] = fall({ made: 2, failed: 2 }); load(t, [10, 20]); fight.passTurn(c, loc); assert.equal(bo.sheet.dying.stable, true);
  [c, loc, bo] = fall({ made: 0, failed: 2 }); load(t, [20, 20]); fight.passTurn(c, loc); assert.equal(hp(bo), 1); assert.equal(loc.turnState.activeId, "bo", "and acts at once");
  [c, loc, bo] = fall({ made: 0, failed: 2 }); c.storyCharacters[0].stats[0].value = 0; load(t); fight.passTurn(c, loc); assert.equal(loc.turnState.telling, "end"); assert.equal(hp(bo), 1, "the fight is won, so they come round");
});

test("Action Surge gives a second move, Second Wind heals, and both run out", (t) => {
  const c = table([hero("ann", "fighter", {}, 2)]), loc = begin(c), ann = c.players[0]; ann.stats[0].value = 5;
  assert.equal(play(t, c, "ann", { kind: "feature", with: "second-wind", targetId: "ann" }, [6, 10]), false); assert.equal(hp(ann), 13);
  assert.equal(fight.fightMoveProblem(c, loc, "ann", { kind: "feature", with: "action-surge" }), "once-a-turn");
  loc.turnState.spent = undefined;
  assert.equal(play(t, c, "ann", { kind: "feature", with: "action-surge" }), false);
  assert.equal(play(t, c, "ann", { kind: "defend" }), false); assert.equal(play(t, c, "ann", { kind: "defend" }), true);
  loc.turnState.spent = undefined; assert.equal(fight.fightMoveProblem(c, loc, "ann", { kind: "feature", with: "action-surge" }), "used-up");
  assert.match(rules.takeRest(ann, "short", () => 1), /HP/); assert.equal(rules.usesLeft(ann.sheet, FEATURES.find((f) => f.id === "action-surge")), 1);
});

test("an orc refuses to fall once, a halfling throws a 1 again", (t) => {
  const c = table([hero("ork", "fighter", { ancestry: "orc" }), hero("hob", "rogue", { ancestry: "halfling" })]), loc = begin(c), ork = c.players[0]; ork.stats[0].value = 3;
  const hit = (...more) => { Object.assign(loc.turnState, { activeId: "ogre", telling: undefined }); c.storyCharacters[0].plan = { text: "x", move: "attack", targetId: "ork" }; load(t, [1, 1], [18, 20], [6, 6], ...more); fight.playFoes(c, loc); t.mock.restoreAll(); };
  hit(); assert.equal(hp(ork), 1); hit([12, 20]); assert.equal(hp(ork), 0); assert.deepEqual(ork.sheet.dying, { made: 1, failed: 0 }, "down this time, and the first death save is thrown");
  load(t, [1, 20], [14, 20]); assert.equal(checks.throwD20(c.players[1], "normal", 2).total, 16);
});

test("the storyteller's check takes its bonus from the sheet", (t) => {
  const c = table([hero("ann", "rogue")]);
  load(t, [9, 20]);
  const r = sheetCheck(c, { playerId: "ann", check: "Stealth", dc: 15 });
  assert.deepEqual([r.roll.total, r.outcome, r.label], [16, "success", "Stealth"]);
  load(t, [9, 20]); assert.equal(sheetCheck(c, { playerId: "ann", check: "dexterity saving throw", dc: 15 }).roll.total, 14);
  assert.equal(sheetCheck({ ...c, rulesMode: "casual" }, { playerId: "ann", check: "Stealth", dc: 15 }), undefined);
});

test("rests, levels and free casting go through the app", (t) => {
  const c = table([hero("wiz", "wizard")]), wiz = c.players[0]; wiz.sheet.slotsUsed = [2]; wiz.stats[0].value = 1;
  assert.match(runDndTool(c, "cast_spell", { playerId: "wiz", spell: "Detect Magic", level: 1 }).error, /no spell slot/);
  const rest = runDndTool(c, "take_rest", { kind: "long" }); assert.deepEqual(rest.changed, ["wiz"]); assert.equal(hp(wiz), wiz.stats[0].maxValue);
  const cast = runDndTool(c, "cast_spell", { playerId: "wiz", spell: "Detect Magic", level: 1 }); assert.equal(cast.saveDc, 13); assert.deepEqual(rules.slotsLeft(wiz.sheet), [1]);
  assert.match(runDndTool(c, "level_up", {}).result[0], /level 2/);
  begin(c); assert.match(runDndTool(c, "take_rest", { kind: "short" }).error, /fight/);
  assert.match(runDndTool({ ...c, rulesMode: "casual" }, "level_up", {}).error, /full D&D/);
});

test("an older full D&D save gets fitting sheets and keeps its health; other tables get none", async (t) => {
  const old = (rulesMode, campaignType = "dnd") => ({ ...table([{ id: "ann", name: "ann", characterName: "Ann", background: "An elven wizard of the tower", inventory: ["Quarterstaff"], abilities: ["Fire Bolt"], notes: "", stats: [{ name: "HP", value: 14, maxValue: 20 }, { name: "Intelligence", value: 18, maxValue: 20 }] }]), id: `dnd-old-${rulesMode}-${campaignType}`, title: "Old", rulesMode, campaignType });
  const fs = require("node:fs/promises"), path = require("node:path");
  for (const [mode, type] of [["full", "dnd"], ["casual", "dnd"], ["full", "tabletop"]]) {
    const c = old(mode, type), dir = path.join(process.cwd(), "data", "campaigns", c.id);
    try {
      await fs.mkdir(dir, { recursive: true }); await store.saveCampaign(c);
      const p = (await store.getCampaign(c.id)).players[0];
      if (mode === "full" && type === "dnd") {
        assert.deepEqual([p.sheet.className, p.sheet.ancestry, p.sheet.scores.int], ["wizard", "elf", 18]);
        assert.deepEqual(p.stats.map((s) => [s.name, s.value, s.maxValue]), [["HP", 14, 20]]);
      } else { assert.equal(p.sheet, undefined); assert.equal(p.stats.length, 2); }
    } finally { await fs.rm(dir, { recursive: true, force: true }); }
  }
});

test("spells look and sound like what they are, and saves are plain numbers", () => {
  const { strikeOf } = require("../src/lib/campaign/cues.ts"), { diceGroup } = require("../src/lib/campaign/seats.ts");
  const look = (id) => strikeOf({ kind: "hit", id: "x", at: 0, share: 0.3 }, `**WIZ** casts ${spellOf(id).name}: ogre **9**.`);
  assert.deepEqual(["fireball", "sacred-flame", "chill-touch", "ray-of-frost", "ray-of-sickness"].map((id) => look(id).visual), ["fire", "holy", "shadow", "frost", "poison"]);
  assert.equal(look("thunderwave").layers[0].cue, "explosion");
  const save = (natural, outcome) => ({ type: "dice", dice: { notation: "1d20", rolls: [natural], modifier: 1, total: natural + 1, reason: "Dexterity save against Fireball", outcome } });
  assert.equal(diceGroup([save(1, "failure"), save(20, "success")]), 2, "they land together");
});
