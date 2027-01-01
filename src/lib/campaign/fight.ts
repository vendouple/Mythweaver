import { averageOf, chanceToHit, effectiveDc, rollDice } from "@/lib/tools/dice";
import { check, helpless, relieve } from "@/lib/rules/checks";
import { fullRules, isDead, mod, swings } from "@/lib/rules/sheet";
import { EFFECT_LABELS } from "@/lib/rules/spells";
import { change, left, listed, note, plainLine, say, showThrow, strike, tell, together, verb, type Blow } from "./blows";
import { splitArmy } from "./army";
import { canJumpIn, distance, findFighter, fightMoveText, foesStanding, heroesHere, hpOf, isFoe, nameOf, numbersOf, readyToFight, standing, stepToward, type Fighter } from "./battlefield";
import { calm, castSpell, deathSave, featureOf, playFeature, rally, turnEnds, type Deed } from "./magic";
import { harmWords, normalizeAttacks, normalizePhases, splitEntry, spend } from "./kit";
import { heroName } from "./seats";
import { safePushDisplayEvent } from "./store";
import { isEligible, startCombat, turnDeadline } from "./turns";
import { spellOf } from "@/lib/rules/spells";
import type { Campaign, FightMove, FoePlan, Location, Player, StoryCharacter } from "./types";

/**
 * Classic battles, settled by the app.
 *
 * Heroes and foes share one turn order. Ordinary moves are decided here at once
 * with real dice; the storyteller hears about them once, when the round is over.
 * Callers hold the campaign lock and save afterwards.
 */

export * from "./battlefield";

/* ── Setting up ─────────────────────────────────────────────────────────── */

/**
 * What the storyteller says about a foe's strength, checked and kept. By the
 * light rules, numbers the table has fought against hold until something in the
 * story changes them. Returns what was therefore left alone.
 */
export function armFoe(npc: StoryCharacter, raw: Record<string, unknown>, campaign?: Campaign): string[] {
  const defense = Number(raw.defense), attacks = normalizeAttacks(raw.attacks), hp = Math.round(Number(raw.hp)), health = hpOf(npc), kept: string[] = [], book = !campaign || fullRules(campaign);
  const fight = campaign?.locations?.find((l) => l.turnState?.foes?.includes(npc.id))?.turnState;
  const settled = !book && !!npc.attacks?.length && (!fight || !!fight.announced) && !(typeof raw.change === "string" && raw.change.trim());
  const set = (what: string, same: boolean, apply: () => void) => { if (same) return; if (settled) kept.push(what); else apply(); };
  if (Number.isFinite(defense) && defense > 0) { const to = Math.max(5, Math.min(25, Math.round(defense))); set("defense", npc.defense === to, () => { npc.defense = to; }); }
  if (attacks) set("attacks", JSON.stringify(npc.attacks) === JSON.stringify(attacks), () => { npc.attacks = attacks; });
  if (hp > 0) {
    if (!health) npc.stats = [...(npc.stats || []), { name: "HP", value: hp, maxValue: hp, color: "red" }];
    // Wounds it already carries stay.
    else if (!book && health.value > 0 && !npc.unitOf) set("hp", health.maxValue === hp, () => { health.value = Math.max(1, hp - Math.max(0, health.maxValue - health.value)); health.maxValue = hp; });
  }
  if (typeof raw.intent === "string" && raw.intent.trim()) npc.plan = planOf(raw, campaign);
  if (!campaign) return kept;
  for (const kind of ["resists", "weak", "immune"] as const) { const words = harmWords(raw[kind]); if (words) set(kind, JSON.stringify(npc[kind]) === JSON.stringify(words), () => { npc[kind] = words; }); }
  if (!book) {
    const phases = normalizePhases(raw.phases);
    if (phases) set("phases", JSON.stringify(npc.phases) === JSON.stringify(phases), () => { npc.phases = phases; });
    return kept;
  }
  if (Number.isFinite(Number(raw.saves))) npc.saves = Math.max(-3, Math.min(8, Math.round(Number(raw.saves))));
  if (typeof raw.creature === "string" && raw.creature.trim()) npc.creature = raw.creature.trim().toLowerCase().slice(0, 24);
  return kept;
}

/** The numbers a story update may carry for somebody: what they plan, and by the light rules what the story has changed about them. */
export function foeNumbers(update: Record<string, unknown>, campaign: Campaign): Record<string, unknown> {
  const keys = ["intent", "intentMove", "intentTarget", ...(fullRules(campaign) ? [] : ["defense", "attacks", "resists", "weak", "immune", "phases", "change"])];
  return Object.fromEntries(keys.filter((k) => update[k] !== undefined).map((k) => [k, update[k]]));
}

/** A foe does not grow tougher in the middle of a fight just because it is losing. */
export function steadyStats(campaign: Campaign, npc: StoryCharacter, update: Record<string, unknown>): any[] {
  const stats = update.stats as any[], hp = hpOf(npc);
  const fought = campaign.locations?.some((l) => l.turnState?.mode === "combat" && l.turnState.announced && l.turnState.foes?.includes(npc.id));
  if (fullRules(campaign) || !hp || !fought || (typeof update.change === "string" && update.change.trim())) return stats;
  return stats.map((s) => (String(s?.name).toUpperCase() === "HP" ? { ...s, maxValue: hp.maxValue, value: Math.min(hp.maxValue, Number(s.value)) } : s));
}

/** What a hero fights with and how hard they are to hit, by the light rules. A sheet has its own numbers. */
export function armHero(hero: Player, raw: Record<string, unknown>, campaign: Campaign) {
  if (fullRules(campaign)) return;
  const attacks = normalizeAttacks(raw.attacks), defense = Number(raw.defense);
  if (attacks) hero.attacks = attacks;
  // An empty list hands the choice back to what they carry.
  else if (Array.isArray(raw.attacks) && !raw.attacks.length) hero.attacks = undefined;
  if (Number.isFinite(defense) && defense > 0) hero.defense = Math.max(5, Math.min(25, Math.round(defense)));
}

const percent = (chance: number) => `${Math.round(chance * 100)}%`;
/** What the numbers come to once difficulty is counted, so the storyteller can judge the fight before the first blow. */
export function sizeUp(campaign: Campaign, loc: Location) {
  const heroes = heroesHere(campaign, loc).filter((p) => standing(p, loc)), level = campaign.difficulty;
  if (!heroes.length) return [];
  const mean = (list: number[]) => list.reduce((sum, n) => sum + n, 0) / list.length;
  return foesStanding(campaign, loc).filter(readyToFight).map((foe) => {
    const strikes = foe.attacks!, hurts = mean(strikes.map((a) => averageOf(a.damage)));
    const hits = mean(heroes.flatMap((p) => strikes.map((a) => chanceToHit(effectiveDc(numbersOf(campaign, p).defense, level, true, a.toHit), a.toHit))));
    const blows = heroes.map((p) => numbersOf(campaign, p).attacks.map((a) => {
      const chance = chanceToHit(effectiveDc(foe.defense ?? 10, level, false, a.toHit), a.toHit);
      return { chance, worth: chance * averageOf(a.damage) };
    }).reduce((a, b) => (b.worth > a.worth ? b : a)));
    return { id: foe.id, name: foe.name, hitsHeroes: percent(hits), heroesHitIt: percent(mean(blows.map((b) => b.chance))),
      attacksToFellIt: Math.ceil((hpOf(foe)?.value || 1) / Math.max(0.5, mean(blows.map((b) => b.worth)))), heroes: heroes.length,
      itsHitsToDropAHero: Math.ceil(Math.min(...heroes.map((p) => hpOf(p)?.value ?? 20)) / Math.max(1, hurts)) };
  });
}

function planOf(raw: Record<string, unknown>, campaign?: Campaign): FoePlan {
  const wanted = String(raw.intentTarget || "").trim().toLowerCase();
  const target = wanted ? campaign?.players.find((p) => p.id.toLowerCase() === wanted || heroName(p).toLowerCase() === wanted) : undefined;
  const move = raw.intentMove === "defend" || raw.intentMove === "other" ? raw.intentMove : "attack";
  return { text: String(raw.intent).replace(/\s+/g, " ").trim().slice(0, 90), move, ...(target ? { targetId: target.id } : {}) };
}

/** What a fighter throws for initiative. A sheet's Dexterity counts. */
const initiative = (one?: Fighter) => rollDice("1d20").total + quickness(one);
const quickness = (one?: Fighter) => (one && "sheet" in one && one.sheet ? mod(one.sheet.scores.dex) : 0);
const seat = (order: string[], rolls: Record<string, number>, id: string) => {
  const at = order.findIndex((other) => (rolls[other] ?? 0) < rolls[id]);
  return at < 0 ? [...order, id] : [...order.slice(0, at), id, ...order.slice(at)];
};

/**
 * Start a fight. When every foe's numbers are known the app runs it; otherwise
 * the older way is used, where the storyteller plays the whole enemy side.
 * Calling it again during a fight brings reinforcements into the order.
 */
export function beginFight(campaign: Campaign, loc: Location, foeIds: string[], order?: string[]) {
  const named = foeIds.map((id) => campaign.storyCharacters.find((c) => c.id === id)).filter((c): c is StoryCharacter => !!c && c.canAct !== false);
  // Nobody fights beside the heroes and against them.
  for (const foe of named) foe.ally = undefined;
  // An army that came as one card is sorted into units. One the storyteller already split is left as it is.
  const foes = named.filter((f) => f.isGroup).length === 1 ? named.flatMap((f) => (loc.turnState?.foes?.includes(f.id) ? [f] : splitArmy(campaign, f))) : named;
  const now = loc.turnState;
  if (now?.mode === "combat" && now.classic) {
    for (const foe of foes.filter((f) => readyToFight(f) && !now.foes?.includes(f.id))) {
      now.foes = [...(now.foes || []), foe.id];
      now.rolls = { ...now.rolls, [foe.id]: initiative(foe) };
      now.order = seat(now.order || [], now.rolls, foe.id);
    }
    return;
  }
  if (!foes.length || !foes.every(readyToFight)) return startCombat(campaign, loc, order);
  const heroes = heroesHere(campaign, loc).filter(isEligible);
  if (!heroes.length) return startCombat(campaign, loc, order);
  const rolls = Object.fromEntries([...heroes, ...foes].map((one) => [one.id, initiative(one)]));
  // Heroes win ties.
  const ids = [...heroes, ...foes].map((one) => one.id).sort((a, b) => rolls[b] - rolls[a]);
  loc.turnState = { mode: "combat", classic: true, order: ids, activeId: ids[0], round: 1, foes: foes.map((f) => f.id), rolls, log: [], deadlineAt: turnDeadline() };
  loc.pendingActions = {};
}

/** Show the throws for initiative, once, after the passage that starts the fight. */
export function announceFight(campaign: Campaign, loc: Location) {
  const ts = loc.turnState;
  if (!ts?.classic || ts.announced || ts.mode !== "combat") return;
  ts.announced = true;
  for (const id of ts.order || []) {
    const hero = campaign.players.find((p) => p.id === id), total = ts.rolls?.[id];
    if (hero && total) safePushDisplayEvent(campaign, { type: "dice", speaker: heroName(hero), playerId: id, locationId: loc.id, content: "Initiative", dice: { notation: "1d20", rolls: [total - quickness(hero)], modifier: quickness(hero), total, reason: "Initiative" } });
  }
  const names = (ts.order || []).map((id) => findFighter(campaign, id)).filter((one): one is Fighter => !!one).map(nameOf);
  say(campaign, loc, `First to move: **${names[0]}**. Then ${listed(names.slice(1))}.`);
}

/* ── Whose turn ─────────────────────────────────────────────────────────── */

export type FightState = "on" | "won" | "lost";
export function fightState(campaign: Campaign, loc: Location): FightState {
  if (!foesStanding(campaign, loc).length) return "won";
  return heroesHere(campaign, loc).some((p) => standing(p, loc)) ? "on" : "lost";
}

/** Heroes who walked in during the fight take their place in the order. */
export function seatArrivals(campaign: Campaign, loc: Location): boolean {
  const ts = loc.turnState;
  if (ts?.mode !== "combat" || ts.telling === "end") return false;
  let added = false;
  for (const hero of heroesHere(campaign, loc)) {
    if (ts.order?.includes(hero.id) || !isEligible(hero)) continue;
    if (ts.classic) {
      ts.rolls = { ...ts.rolls, [hero.id]: initiative(hero) };
      ts.order = seat(ts.order || [], ts.rolls, hero.id);
    } else {
      ts.order = [...(ts.order || []), hero.id];
    }
    // Never interrupt the current actor. If this slot already passed, the
    // returning hero plays on the next lap, just like any other combatant.
    ts.activeId ??= hero.id;
    added = true;
  }
  return added;
}

/** Whether one side is finished. If so, the storyteller owes the table the ending. */
function settled(campaign: Campaign, loc: Location, tellNow: (blows: Blow[]) => void) {
  const state = fightState(campaign, loc);
  if (state === "on") return false;
  if (state === "won") tellNow(rally(campaign, loc));
  loc.turnState!.telling = "end";
  return true;
}

/**
 * The current turn is over. Ends the fight if one side is finished, else passes
 * to the next who can act and marks the round as owed when it comes full circle.
 * Whatever that brings with it is said at once, or added to `later` when blows
 * are still waiting to be told.
 */
export function passTurn(campaign: Campaign, loc: Location, later?: Blow[]) {
  const ts = loc.turnState;
  if (!ts?.classic || ts.mode !== "combat") return;
  const tellNow = (blows: Blow[]) => { for (const b of blows) { note(loc, b.line); if (later) later.push(b); else say(campaign, loc, b.line, b.about, b.facts); } };
  ts.spent = undefined;
  if (settled(campaign, loc, tellNow)) return;
  const was = ts.activeId, book = fullRules(campaign), last = findFighter(campaign, was);
  if (book && last) tellNow(turnEnds(last));
  seatArrivals(campaign, loc);
  const order = ts.order!, from = order.indexOf(was || "");
  const able = (id: string) => {
    const one = findFighter(campaign, id);
    return standing(one, loc) && (ts.foes?.includes(id) || isEligible(one as Player));
  };
  // With every player away the fight waits for one of them instead of running on without them.
  const anyone = heroesHere(campaign, loc).some((p) => able(p.id));
  let next: number | undefined;
  // By the book, those who are held or dying lose their turn but still throw to shake it off, so it can take several rounds until somebody can move.
  for (let at = from + 1; at <= from + order.length * (book && anyone ? 12 : ts.jumped?.length ? 2 : 1) && next === undefined; at++) {
    const id = order[at % order.length], one = findFighter(campaign, id);
    if (!one || one.locationId !== loc.id) continue;
    // Whoever acted out of turn has had this one already.
    if (ts.jumped?.includes(id)) {
      ts.jumped = ts.jumped.filter((other) => other !== id);
      ts.braced = ts.braced?.filter((other) => other !== id);
      continue;
    }
    if (anyone && !ts.foes?.includes(id) && ("away" in one && one.away || "wovenOut" in one && one.wovenOut)) continue;
    if (book && anyone && !standing(one, loc)) {
      const saved = "sheet" in one ? deathSave(campaign, loc, one as Player) : undefined;
      if (!saved) continue;
      tellNow([saved]);
    } else if (book && anyone && standing(one, loc) && helpless(one)) {
      tellNow([plainLine(`**${nameOf(one)}** cannot move.`, ts.foes?.includes(id) ? [] : [id]), ...turnEnds(one)]);
      continue;
    }
    if (anyone ? able(id) : !ts.foes?.includes(id) && standing(one, loc)) next = at;
  }
  if (next === undefined) { ts.telling = "end"; return; }
  if (book) relieve(findFighter(campaign, order[next % order.length])!, (e) => e.name === "prone");
  if (next >= order.length) {
    ts.round = (ts.round || 1) + Math.floor(next / order.length);
    if (ts.log?.length) ts.telling = "round";
  }
  ts.activeId = order[next % order.length];
  ts.jumped = ts.jumped?.length ? ts.jumped.filter((id) => findFighter(campaign, id)?.locationId === loc.id) : undefined;
  // People who left are only dropped once the turn has safely moved on.
  ts.order = order.filter((id) => findFighter(campaign, id)?.locationId === loc.id);
  ts.braced = ts.braced?.filter((id) => id !== ts.activeId);
  ts.deadlineAt = turnDeadline();
}

/* ── A hero's ordinary move ─────────────────────────────────────────────── */

/** Settle one ordinary move, and say whether the turn is over. Check it with `fightMoveProblem` first. */
export function playFightMove(campaign: Campaign, loc: Location, heroId: string, move: FightMove): boolean {
  const hero = campaign.players.find((p) => p.id === heroId)!, target = findFighter(campaign, move.targetId), ts = loc.turnState!;
  const text = fightMoveText(campaign, move), name = `**${heroName(hero)}**`;
  const card = (outcome?: "success" | "partial" | "failure", note?: string) => {
    campaign.seatMoves = { ...campaign.seatMoves, [heroId]: { text, at: new Date().toISOString(), told: true, ...(outcome ? { outcome } : {}), ...(note ? { note } : {}) } };
  };
  if (move.kind === "attack" && target) {
    const attack = numbersOf(campaign, hero).attacks.find((a) => a.name === move.with)!;
    if (!attack.ranged && distance(loc, hero, target)) hero.zoneId = target.zoneId;
    const blow = flurry(campaign, loc, hero, target, attack);
    say(campaign, loc, blow.line, blow.about, blow.facts);
    card(!blow.hit ? "failure" : blow.outcome === "partial-success" ? "partial" : "success", blow.hit ? `${blow.damage} damage` : "Missed");
  } else if (move.kind === "item" && target) {
    hero.inventory = spend(hero.inventory, move.with!);
    const amount = rollDice("2d4+2").total, fact = change(target, amount), given = (hpOf(target)?.value ?? 0) - (fact.from ?? 0);
    tell(campaign, loc, `${name} uses ${splitEntry(move.with!).name.toLowerCase()}${target.id === heroId ? "" : ` on ${nameOf(target)}`}: **${given}** health back${fact.kind === "rise" ? `, and ${nameOf(target)} stands up` : ""}.`, [heroId, target.id], [fact]);
    card("success", `${given} health back`);
  } else if (move.kind === "spell" || move.kind === "feature") {
    const spell = spellOf(move.with), feature = featureOf(move.with), aim = target || hero;
    const quick = move.kind === "spell" ? spell!.quick : feature!.quick;
    if (quick) ts.spent = { ...ts.spent, quick: true };
    const deed: Deed = move.kind === "spell" ? castSpell(campaign, loc, hero, spell!, aim, move.slot) : playFeature(campaign, loc, hero, feature!, aim);
    card(deed.outcome, deed.note);
    if (quick) return !stillOn(campaign, loc);
  } else if (move.kind === "help" && target && hero.sheet && "sheet" in target && target.sheet?.dying) {
    // By the book, a helping hand keeps the dying alive; only healing gets them up.
    const { roll } = check({ ...hero, sheet: hero.sheet }, { what: "medicine", save: false }, "normal", 10), made = roll.total >= 10;
    showThrow(campaign, loc, hero, `Medicine check for ${nameOf(target)}`, roll, { dc: 10, outcome: made ? "success" : "failure" });
    if (made) target.sheet.dying.stable = true;
    tell(campaign, loc, `${name} ${made ? `stops ${nameOf(target)}'s bleeding. They will live` : `cannot stop ${nameOf(target)}'s bleeding`}.`, [heroId, target.id]);
    card(made ? "success" : "failure", made ? "Stable" : "Still dying");
  } else if (move.kind === "help" && target) {
    if (target.canAct === false && (hpOf(target)?.value ?? 1) <= 0) {
      const fact = change(target, Math.max(1, Math.ceil((hpOf(target)?.maxValue || 4) / 4)));
      tell(campaign, loc, `${name} pulls ${nameOf(target)} back to their feet.`, [heroId, target.id], [fact]);
      card("success", "Back up");
    } else {
      ts.aided = [...new Set([...(ts.aided || []), target.id])];
      tell(campaign, loc, `${name} makes an opening for ${nameOf(target)}.`, [heroId, target.id]);
      card(undefined, "Next attack is easier");
    }
  } else if (move.kind === "move" && target?.zoneId) {
    hero.zoneId = stepToward(loc, hero.zoneId || "", target.zoneId);
    tell(campaign, loc, `${name} closes in on ${nameOf(target)}.`, [heroId]);
    card();
  } else {
    ts.braced = [...new Set([...(ts.braced || []), heroId])];
    tell(campaign, loc, `${name} braces for what is coming.`, [heroId]);
    card(undefined, "Harder to hit");
  }
  // Action Surge: this was only the first of two.
  if (ts.spent?.extra && stillOn(campaign, loc)) { ts.spent = { ...ts.spent, extra: undefined }; return false; }
  return true;
}
const stillOn = (campaign: Campaign, loc: Location) => { if (fightState(campaign, loc) !== "on") return false; loc.turnState!.deadlineAt = turnDeadline(); return true; };

/**
 * A hero's move and what it sets off: a swift foe may answer for a comrade who
 * was just struck, and the turn passes when it is used up. A hero with instant
 * speed can do this on somebody else's turn, which then simply goes on.
 */
export function heroMoves(campaign: Campaign, loc: Location, heroId: string, move: FightMove) {
  const ts = loc.turnState!, early = ts.activeId !== heroId, before = new Map(foesStanding(campaign, loc).map((foe) => [foe.id, hpOf(foe)?.value ?? 0]));
  if (early) {
    ts.jumped = [...(ts.jumped || []), heroId];
    tell(campaign, loc, `**${nameOf(findFighter(campaign, heroId)!)}** is faster than the eye and strikes out of turn.`, [heroId]);
  }
  const done = playFightMove(campaign, loc, heroId, move);
  const hurt = [...before].filter(([id, was]) => (hpOf(findFighter(campaign, id)!)?.value ?? 0) < was).map(([id]) => id);
  const helper = hurt.length ? foesStanding(campaign, loc).find((foe) => !hurt.includes(foe.id) && canJumpIn(campaign, loc, foe.id)) : undefined;
  if (helper && fightState(campaign, loc) === "on") {
    ts.jumped = [...(ts.jumped || []), helper.id];
    tell(campaign, loc, `**${helper.name}** ${verb(helper, "answers", "answer")} in an instant.`, []);
    for (const blow of foeTurn(campaign, loc, helper)) say(campaign, loc, blow.line, blow.about, blow.facts);
  }
  if (!early) { if (done || fightState(campaign, loc) !== "on") passTurn(campaign, loc); return; }
  if (!settled(campaign, loc, (blows) => { for (const b of blows) { note(loc, b.line); say(campaign, loc, b.line, b.about, b.facts); } })) ts.deadlineAt = turnDeadline();
}

/** Every swing the Attack move gives this hero, told as one line. */
function flurry(campaign: Campaign, loc: Location, hero: Player, first: Fighter, attack: ReturnType<typeof numbersOf>["attacks"][number]): Blow {
  const sheet = hero.sheet, fist = sheet?.className === "monk" && !attack.ranged ? numbersOf(campaign, hero).attacks.find((a) => a.name === "Unarmed Strike") : undefined;
  const all = [...Array.from({ length: sheet ? swings(sheet) : 1 }, () => attack), ...(fist ? [fist] : [])], blows: Blow[] = [];
  for (const one of all) {
    // When a foe falls, the next swing goes to another within reach.
    const target = standing(first, loc) ? first : foesStanding(campaign, loc).find((f) => one.ranged || distance(loc, hero, f) === 0);
    if (!target) break;
    const blow = strike(campaign, loc, hero, target, one);
    note(loc, blow.line + (blow.hit ? left(target) : ""));
    blows.push(blow);
  }
  return blows.length > 1 ? together(campaign, hero, blows) : blows[0];
}

/* ── The other side ─────────────────────────────────────────────────────── */

/** Play every foe whose turn comes before the next hero's. Their throws land together, then the blows are told. */
export function playFoes(campaign: Campaign, loc: Location) {
  const ts = loc.turnState!, lines: Blow[] = [];
  for (let guard = 0; guard < 24 && ts.classic && !ts.telling && ts.activeId && ts.foes?.includes(ts.activeId); guard++) {
    const foe = campaign.storyCharacters.find((c) => c.id === ts.activeId);
    if (foe && standing(foe, loc)) lines.push(...foeTurn(campaign, loc, foe));
    passTurn(campaign, loc, lines);
  }
  for (const blow of lines) say(campaign, loc, blow.line, blow.about, blow.facts);
}

function foeTurn(campaign: Campaign, loc: Location, foe: StoryCharacter): Blow[] {
  const ts = loc.turnState!, plan = foe.plan, line = (text: string, log = text): Blow[] => { note(loc, log); return [{ line: text, about: [], facts: [], damage: 0, hit: false }]; };
  // A plan is for one turn; until the storyteller makes a new one the foe simply fights.
  foe.plan = undefined;
  if (plan?.move === "defend") {
    ts.braced = [...new Set([...(ts.braced || []), foe.id])];
    return line(`**${foe.name}** ${verb(foe, "gives", "give")} ground and ${verb(foe, "guards", "guard")}.`);
  }
  if (plan?.move === "other") return line(`**${foe.name}** ${verb(foe, "makes", "make")} a move: ${plan.text}.`.replace(/([.!?])\.$/, "$1"), `${foe.name} now does what it meant to do: ${plan.text}. NOT RESOLVED YET: decide in the story what comes of it, without changing anyone's HP.`);
  const heroes = () => heroesHere(campaign, loc).filter((p) => standing(p, loc) && isEligible(p));
  const pick = (from: Player[]) => from[Math.floor(Math.random() * from.length)];
  // The units of one army share the blows the whole army would have struck.
  const blows: Blow[] = [], times = foe.isGroup && !foe.unitOf ? Math.max(1, Math.min(3, foe.count ?? 1)) : 1;
  for (let i = 0; i < times; i++) {
    const near = heroes().filter((p) => distance(loc, foe, p) < 2), wanted = i === 0 ? heroes().find((p) => p.id === plan?.targetId) : undefined;
    const target = wanted || pick(near.length ? near : heroes());
    if (!target) break;
    const far = distance(loc, foe, target), usable = foe.attacks!.filter((a) => a.ranged || far < 2);
    if (!usable.length) {
      foe.zoneId = stepToward(loc, foe.zoneId || "", target.zoneId || "");
      return line(`**${foe.name}** ${verb(foe, "closes", "close")} in on ${heroName(target)}.`);
    }
    const attack = usable[Math.floor(Math.random() * usable.length)];
    if (!attack.ranged && far) foe.zoneId = target.zoneId;
    const blow = strike(campaign, loc, foe, target, attack);
    note(loc, blow.line + (blow.hit ? left(target) : ""));
    blows.push(blow);
  }
  return blows.length > 1 ? [together(campaign, foe, blows)] : blows;
}

/* ── Handing over to the storyteller ────────────────────────────────────── */

const sheet = (campaign: Campaign, loc: Location, one: Fighter) => {
  const hp = hpOf(one), foe = isFoe(campaign, one);
  return `${nameOf(one)} [${one.id}] ${hp ? `${hp.value}/${hp.maxValue} HP` : "no HP"}, defense ${numbersOf(campaign, one).defense}${foe && one.isGroup ? `, ${one.count} standing` : ""}${standing(one, loc) ? "" : isDead(one) ? ", DEAD" : ", OUT"}${one.effects?.length ? `, ${one.effects.map((e) => EFFECT_LABELS[e.name].toLowerCase()).join(", ")}` : ""}`;
};

/** Everything the storyteller needs to tell what happened, and nothing to decide twice. */
export function fightBrief(campaign: Campaign, loc: Location): string {
  const ts = loc.turnState!, state = fightState(campaign, loc), over = ts.telling === "end";
  const foes = (ts.foes || []).map((id) => findFighter(campaign, id)).filter((f): f is Fighter => !!f);
  return [
    over
      ? `The fight at ${loc.name} is over: ${state === "won" ? "no foe is left standing" : "no hero is left standing"}. Tell how it ended.`
      : `Round ${Math.max(1, (ts.round || 2) - 1)} of the fight at ${loc.name} is over. Tell it as one short scene.`,
    `The app has already thrown every die and applied every wound. This is exactly what happened, in order:\n${(ts.log || []).map((l) => `- ${l}`).join("\n") || "- nothing yet"}`,
    `Everyone now: ${[...heroesHere(campaign, loc), ...foes].map((one) => sheet(campaign, loc, one)).join("; ")}.`,
    "The TV already showed each blow with its number. Do not list blows or numbers: give the round its shape, one or two turning points, a foe's voice, what the place suffers. Lines marked (already told) were told in full; at most refer back to them. Roll nothing, change no HP, contradict nothing.",
    over
      ? `${state === "won" ? "Show the quiet after the last blow and what the heroes can do now." : "Decide honestly what becomes of the fallen heroes: captured, rescued, left for dead, or the end of the saga through end_campaign. If the saga goes on, set canAct true and HP above 0 for those who live."} The table returns to free exploration, so give fresh playerActions.`
      : "Then end with every foe still standing showing what it means to do next, so the players can answer it. In npcUpdates give each of them intent (a few plain words the players will read, such as 'Aims at Mara'), intentMove (attack, defend or other) and intentTarget (a hero's id when it matters). Give each standing hero one or two playerActions that are bolder than an ordinary attack. If the foes would really flee or surrender now, tell it and call end_combat.",
  ].join("\n\n");
}

/** The storyteller has spoken, or could not. */
export function roundTold(campaign: Campaign, loc: Location, told: boolean) {
  const ts = loc.turnState;
  if (!ts?.classic || ts.mode !== "combat") return;
  const over = ts.telling === "end";
  ts.telling = undefined;
  // An untold round stays in the log and is told together with the next one.
  if (told) ts.log = [];
  if (over || fightState(campaign, loc) !== "on") { loc.turnState = { mode: "exploration" }; loc.pendingActions = {}; calm(campaign, loc); }
  else ts.deadlineAt = turnDeadline();
}

/** A hero did something the storyteller settled in full. */
export const noteTold = (loc: Location, who: string, what: string) => note(loc, `(already told) ${who}: ${what.replace(/\s+/g, " ").slice(0, 220)}`);

/** How the fight stands, for a storyteller asked about something in the middle of it. */
export function describeFight(campaign: Campaign, loc: Location): string {
  const ts = loc.turnState!, active = findFighter(campaign, ts.activeId);
  const names = (ts.order || []).map((id) => findFighter(campaign, id)).filter((o): o is Fighter => !!o).map(nameOf).join(" → ");
  return `COMBAT RUN BY THE APP, round ${ts.round || 1}. Order: ${names}. Active: ${active ? nameOf(active) : "nobody"}. The app settles ordinary attacks and plays every foe's turn itself with their stored numbers. When a hero's unusual move reaches you, resolve ONLY that move and its direct result, ${fullRules(campaign) ? "with roll_dice where risk matters and final HP in the updates" : "with roll_dice for a contested trick, resolve_attack for a blow and apply_damage for blasts, falls or improvised harm, which settle HP themselves"}; never act for a foe or for another hero, and do not end the round. To bring in reinforcements call start_combat with their numbers. Call end_combat only if the fight really stops. This round so far: ${(ts.log || []).join(" ") || "nothing yet"}`;
}


