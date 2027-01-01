import { effectiveDc, judgeD20Outcome, lightDamage, rollD20Mode, rollDice, type DiceOutcome, type DiceRoll } from "@/lib/tools/dice";
import { ABILITY_NAMES, type Ability } from "@/lib/rules/classes";
import { afflict, attackMode, blessing, breakFocus, harm, has, helpless, laidOpen, relieve, save, throwD20, type Mode } from "@/lib/rules/checks";
import { fullRules, proficiency, type Effect } from "@/lib/rules/sheet";
import { EFFECT_LABELS, effectRules } from "@/lib/rules/spells";
import { lettersIn } from "./cues";
import { distance, findFighter, heroesHere, hpOf, isFoe, nameOf, numbersOf, standing, type Fighter } from "./battlefield";
import { safePushDisplayEvent } from "./store";
import type { Attack, Campaign, Location, StageFact } from "./types";

/** Blows and wounds, and the short lines that tell them. Shared by ordinary moves, foes and magic. */

/** Something that happened, and the letter of its line where it lands (the first when left out). */
export type Struck = Omit<StageFact, "at"> & { at?: number };
export type Blow = { line: string; about: string[]; facts: Struck[]; outcome?: DiceOutcome; damage: number; hit: boolean };
export const plainLine = (line: string, about: string[] = [], facts: Struck[] = []): Blow => ({ line, about, facts, damage: 0, hit: false });

export const listed = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
export function say(campaign: Campaign, loc: Location, content: string, about: string[] = [], facts: Struck[] = []) {
  safePushDisplayEvent(campaign, { type: "narration", speaker: "NARRATOR", quick: true, content, about, locationId: loc.id, facts: facts.map((f) => ({ ...f, at: f.at ?? 0 })) });
}
/** For the storyteller, who hears about the round when it is over. */
export const note = (loc: Location, text: string) => { if (loc.turnState?.classic) loc.turnState.log = [...(loc.turnState.log || []), text.replace(/\*/g, "")].slice(-60); };
export function tell(campaign: Campaign, loc: Location, line: string, about: string[], facts: Struck[] = []) {
  say(campaign, loc, line, about, facts);
  note(loc, line);
}
export const left = (one: Fighter) => { const hp = hpOf(one); return hp ? ` (${nameOf(one)} now ${hp.value}/${hp.maxValue} HP)` : ""; };
/** A pack hits, one raider hits: "the raiders hit", "the captain hits". */
export const verb = (one: Fighter, alone: string, together: string) => ("isGroup" in one && one.isGroup && /s$/i.test(one.name) ? together : alone);
export const aboutHeroes = (campaign: Campaign, ids: string[]) => ids.filter((id) => campaign.players.some((p) => p.id === id));
export const everyone = (campaign: Campaign): Fighter[] => [...campaign.players, ...campaign.storyCharacters];

export function showThrow(campaign: Campaign, loc: Location, who: Fighter, what: string, roll: DiceRoll, more: { mode?: Mode; dc?: number; outcome?: DiceOutcome; margin?: number }) {
  const foe = isFoe(campaign, who);
  safePushDisplayEvent(campaign, {
    type: "dice", speaker: nameOf(who), playerId: foe ? undefined : who.id, locationId: loc.id, content: what,
    dice: { ...roll, reason: what, d20Mode: more.mode || "normal", dc: more.dc, outcome: more.outcome, margin: more.margin ?? (more.dc === undefined ? undefined : roll.total - more.dc), isNpc: foe },
  });
}

/* ── Wounds ─────────────────────────────────────────────────────────────── */

/** Take health away or give it back, and say what that did. */
export function change(one: Fighter, by: number): Omit<StageFact, "at"> {
  const hp = hpOf(one)!, from = hp.value, was = one.canAct !== false && from > 0;
  hp.value = Math.max(0, Math.min(hp.maxValue, from + by));
  const share = Math.min(1, Math.abs(hp.value - from) / Math.max(1, hp.maxValue)), sheet = "sheet" in one ? one.sheet : undefined;
  if ("isGroup" in one && one.isGroup && one.count) one.count = Math.min(one.count, Math.ceil((hp.value / Math.max(1, hp.maxValue)) * (one.maxCount || one.count)));
  if (hp.value === 0) {
    one.canAct = false;
    one.conditions = [...new Set([...(one.conditions || []), "downed"])];
    if (sheet && was) sheet.dying = { made: 0, failed: 0 };
    return { kind: was ? "down" : "hit", id: one.id, share, from };
  }
  if (!was) {
    one.canAct = true;
    one.conditions = (one.conditions || []).filter((c) => !/down|unconscious|dying/i.test(c));
    if (sheet) sheet.dying = undefined;
    return { kind: "rise", id: one.id, share, from };
  }
  return { kind: by < 0 ? "hit" : "heal", id: one.id, share, from };
}

/** Harm somebody by the full rules, with everything that being hurt sets off. */
export function wound(campaign: Campaign, target: Fighter, damage: number): { fact: Omit<StageFact, "at">; aside: string } {
  const hp = hpOf(target)!, sheet = "sheet" in target ? target.sheet : undefined, name = nameOf(target);
  let aside = "", taken = damage;
  if (sheet?.ancestry === "orc" && damage >= hp.value && hp.value > 1 && !sheet.used.relentless) {
    taken = hp.value - 1; sheet.used.relentless = 1; aside = ` ${name} refuses to fall.`;
  }
  const fact = change(target, -taken);
  if (damage > 0 && relieve(target, (e) => !!effectRules(e.name).wakes).length && fact.kind !== "down") aside += ` ${name} snaps out of it.`;
  if (damage > 0 && everyone(campaign).some((one) => one.effects?.some((e) => e.focus && e.by === target.id))) {
    if (fact.kind === "down" || !save(target, "con", Math.max(10, Math.floor(damage / 2))).made) {
      const lost = breakFocus(everyone(campaign), target.id).map((e) => EFFECT_LABELS[e].toLowerCase());
      if (fact.kind !== "down") aside += ` ${name} loses hold of the spell (${lost.join(", ")}).`;
    }
  }
  if (fact.kind === "down") relieve(target, (e) => e.name === "raging" || e.name === "smiting");
  return { fact, aside };
}

/** Dice such as 2d6+3, or a plain number. A perfect hit throws the dice twice; the bonus counts once. */
function throwDamage(text: string, twice: boolean): number {
  if (/^-?\d+$/.test(text)) return Number(text);
  const first = rollDice(text), again = twice ? rollDice(text) : undefined;
  return first.total + (again ? again.total - again.modifier : 0);
}

/* ── One attack ─────────────────────────────────────────────────────────── */

/** One attack, from the throw to the wound. The throw is shown at once; the caller says the line. */
export function strike(campaign: Campaign, loc: Location, attacker: Fighter, target: Fighter, attack: Attack, spell = false): Blow {
  const ts = loc.turnState, foe = isFoe(campaign, attacker);
  const helped = !!ts?.aided?.includes(attacker.id), braced = !!ts?.braced?.includes(target.id);
  if (helped) ts!.aided = ts!.aided!.filter((id) => id !== attacker.id);
  if (fullRules(campaign)) return strikeByTheBook(campaign, loc, attacker, target, attack, { helped, braced, spell });
  const defense = numbersOf(campaign, target).defense, mode: Mode = helped === braced ? "normal" : helped ? "advantage" : "disadvantage";
  const roll = rollD20Mode(mode, attack.toHit || 0), natural = roll.total - roll.modifier;
  const dc = effectiveDc(defense, campaign.difficulty, foe, roll.modifier);
  const { outcome, margin } = judgeD20Outcome({ total: roll.total, natural, dc, partialWindow: foe ? 0 : 2 });
  const crit = outcome === "critical-success", graze = outcome === "partial-success";
  const hit = crit || graze || outcome === "strong-success" || outcome === "success";
  showThrow(campaign, loc, attacker, `${attack.name} at ${nameOf(target)}`, roll, { mode, dc, outcome, margin });
  if (!hit) return missed(campaign, attacker, target, attack, outcome);
  const { damage, fact, aside } = hurt(target, lightDamage(throwDamage(attack.damage, crit), graze), attack.type);
  return landed(campaign, attacker, target, attack, outcome, damage, fact, crit, graze ? "grazes" : undefined, aside);
}

/** Harm by the light rules: what it is made of counts, and a worn down boss may change. */
export function hurt(target: Fighter, amount: number, type?: string): { damage: number; fact: Struck; aside: string } {
  const damage = harm(target, amount, type);
  const fact: Struck = damage ? change(target, -damage) : { kind: "miss", id: target.id, share: 0 };
  return { damage, fact, aside: `${damage < amount ? (damage ? " It only half bites." : " It does nothing.") : damage > amount ? " It cuts deep." : ""}${nextPhase(target)}` };
}

/** What a boss turns into once its health has fallen far enough. Falling beats changing. */
function nextPhase(target: Fighter): string {
  const hp = hpOf(target);
  if (!("phases" in target) || !target.phases?.length || !hp || hp.value <= 0) return "";
  const due = target.phases.filter((p) => hp.value <= hp.maxValue * p.at / 100);
  if (!due.length) return "";
  target.phases = target.phases.filter((p) => !due.includes(p));
  if (!target.phases.length) target.phases = undefined;
  for (const { defense, attacks, resists, weak, immune } of due) Object.assign(target, JSON.parse(JSON.stringify({ defense, attacks, resists, weak, immune })));
  target.plan = undefined;
  return ` **${target.name}** changes: ${due.map((p) => p.name).join("; ")}.`;
}

function missed(campaign: Campaign, attacker: Fighter, target: Fighter, attack: Attack, outcome?: DiceOutcome): Blow {
  return { line: `**${nameOf(attacker)}** ${verb(attacker, "misses", "miss")} ${nameOf(target)} with ${attack.name.toLowerCase()}.`, about: aboutHeroes(campaign, [attacker.id, target.id]), facts: [{ kind: "miss", id: target.id, share: 0 }], outcome, damage: 0, hit: false };
}
function landed(campaign: Campaign, attacker: Fighter, target: Fighter, attack: Attack, outcome: DiceOutcome | undefined, damage: number, fact: Struck, crit: boolean, how?: string, aside = ""): Blow {
  const b = nameOf(target);
  const line = `**${nameOf(attacker)}** ${crit ? `${verb(attacker, "lands", "land")} a perfect hit on` : how || verb(attacker, "hits", "hit")} ${b} with ${attack.name.toLowerCase()} for **${damage}**${fact.kind === "down" ? `, and ${b} ${verb(target, "goes", "go")} down` : ""}.${aside}`;
  return { line, about: aboutHeroes(campaign, [attacker.id, target.id]), facts: [fact], outcome, damage, hit: true };
}

function strikeByTheBook(campaign: Campaign, loc: Location, attacker: Fighter, target: Fighter, attack: Attack, how: { helped: boolean; braced: boolean; spell: boolean }): Blow {
  const sheet = "sheet" in attacker ? attacker.sheet : undefined, near = distance(loc, attacker, target) === 0;
  if (attack.save) return forced(campaign, loc, attacker, target, attack, attack.save);
  const inspired = has(attacker, "inspired") ? rollDice(attacker.effects?.find((e) => e.name === "inspired")?.dice || "1d6").total : 0;
  const mode = attackMode(attacker, target, { ranged: attack.ranged, near, helped: how.helped, braced: how.braced && !helpless(target) });
  const roll = throwD20(attacker, mode, (attack.toHit || 0) + blessing(attacker) + inspired), natural = roll.total - roll.modifier, dc = numbersOf(campaign, target).defense;
  const hit = natural === 20 || (natural !== 1 && roll.total >= dc), crit = natural === 20 || (hit && near && laidOpen(target));
  const outcome: DiceOutcome = crit ? "critical-success" : natural === 1 ? "critical-failure" : hit ? "success" : "failure";
  showThrow(campaign, loc, attacker, `${attack.name} at ${nameOf(target)}`, roll, { mode, dc, outcome });
  relieve(attacker, (e) => effectRules(e.name).once === "strikes");
  relieve(target, (e) => effectRules(e.name).once === "struck");
  if (!hit) return missed(campaign, attacker, target, attack, outcome);

  // Every kind of harm is thrown and weighed on its own, since a foe may shrug off one and not another.
  const parts: Array<[string, string | undefined]> = [[attack.damage, attack.type], ...(attack.more ? [[attack.more, attack.type] as [string, string | undefined]] : [])];
  const hands = !how.spell && !attack.ranged, smite = hands ? attacker.effects?.find((e) => e.name === "smiting") : undefined;
  if (smite?.dice) {
    parts.push(...smite.dice.split(",").map((d): [string, string | undefined] => [d, smite.type]));
    if ("creature" in target && /undead|fiend|demon|devil/i.test(target.creature || "")) parts.push(["1d8", smite.type]);
    relieve(attacker, (e) => e.name === "smiting");
  }
  for (const mark of target.effects || []) if ((mark.name === "marked" || mark.name === "hexed") && mark.by === attacker.id && mark.dice) parts.push([mark.dice, mark.type]);
  if (sheet) {
    const ally = heroesHere(campaign, loc).some((p) => p.id !== attacker.id && standing(p, loc) && !helpless(p) && distance(loc, p, target) === 0);
    if (sheet.className === "rogue" && !how.spell && attack.precise && (mode === "advantage" || (mode === "normal" && ally))) parts.push([`${Math.ceil(sheet.level / 2)}d6`, attack.type]);
    if (hands && has(attacker, "raging")) parts.push(["2", attack.type]);
    if (sheet.ancestry === "goliath" && (sheet.used.burn || 0) < proficiency(sheet.level)) { parts.push(["1d10", "fire"]); sheet.used.burn = (sheet.used.burn || 0) + 1; }
  }
  const thrown = parts.map(([dice, type]) => [Math.max(1, throwDamage(dice, crit)), type] as const);
  const raw = thrown.reduce((sum, [n]) => sum + n, 0), damage = thrown.reduce((sum, [n, type]) => sum + harm(target, n, type), 0);
  const { fact, aside } = wound(campaign, target, damage);
  let after = damage < raw ? (damage ? " It only half bites." : " It does nothing.") : damage > raw ? " It cuts deep." : "";
  if (attack.condition && fact.kind !== "down") {
    afflict(target, { name: attack.condition, by: attacker.id, rounds: attack.dc ? 10 : 1, ...(attack.dc ? { save: { ability: "con", dc: attack.dc } } : {}) });
    after += ` ${nameOf(target)} is ${EFFECT_LABELS[attack.condition].toLowerCase()}.`;
  }
  return landed(campaign, attacker, target, attack, outcome, damage, fact, crit, undefined, after + aside);
}

/** Something the target has to save against, such as a dragon's breath. Half the harm on a success. */
function forced(campaign: Campaign, loc: Location, attacker: Fighter, target: Fighter, attack: Attack, ability: Ability): Blow {
  const [{ made, damage, fact, note: word, aside }] = resist(campaign, loc, attacker, [target], { what: attack.name, ability, dc: attack.dc || 12, dice: [attack.damage, ...(attack.more ? [attack.more] : [])], type: attack.type, half: true, effect: attack.condition ? { name: attack.condition, by: attacker.id, rounds: 10, save: { ability, dc: attack.dc || 12 } } : undefined });
  return { line: `**${nameOf(attacker)}** ${verb(attacker, "uses", "use")} ${attack.name.toLowerCase()} on ${nameOf(target)}: **${damage}**${word}.${aside}`, about: aboutHeroes(campaign, [target.id]), facts: [fact], outcome: made ? "failure" : "success", damage, hit: true };
}

type Forced = { what: string; ability: Ability; dc: number; dice: string[]; type?: string; half?: boolean; effect?: Effect };
export type Resisted = { target: Fighter; made: boolean; damage: number; fact: Struck; note: string; aside: string };
/** Everyone in the way saves on their own against one throw of damage. */
export function resist(campaign: Campaign, loc: Location, by: Fighter, targets: Fighter[], what: Forced): Resisted[] {
  const thrown = what.dice.reduce((sum, dice) => sum + throwDamage(dice, false), 0);
  return targets.map((target) => {
    const { roll, mode, made } = save(target, what.ability, what.dc, what.effect?.name);
    showThrow(campaign, loc, target, `${ABILITY_NAMES[what.ability]} save against ${what.what}`, roll, { mode, dc: what.dc, outcome: made ? "success" : "failure" });
    const damage = harm(target, made ? (what.half ? Math.floor(thrown / 2) : 0) : thrown, what.type);
    const { fact, aside } = damage ? wound(campaign, target, damage) : { fact: { kind: made || !what.effect ? "miss" as const : "hit" as const, id: target.id, share: 0 }, aside: "" };
    const holds = !made && what.effect && fact.kind !== "down";
    if (holds) afflict(target, what.effect!);
    const words = [fact.kind === "down" ? "down" : "", made ? (what.half && damage ? "half" : "resists") : "", holds ? EFFECT_LABELS[what.effect!.name].toLowerCase() : ""].filter(Boolean);
    return { target, made, damage, fact, aside, note: words.length ? ` (${words.join(", ")})` : "" };
  });
}

/** Several blows by one fighter, read once: "Raiders hit Bo for 8 and 2, Ann for 3, and miss once." */
export function together(campaign: Campaign, one: Fighter, blows: Blow[], how = ""): Blow {
  const hits = blows.filter((b) => b.hit), misses = blows.length - hits.length, facts: Struck[] = [];
  let line = `**${nameOf(one)}**`;
  [...new Set(hits.map((b) => b.facts[0].id))].forEach((id, i, all) => {
    const target = findFighter(campaign, id)!, mine = hits.filter((b) => b.facts[0].id === id);
    line += `${i ? "," : ` ${verb(one, "hits", "hit")}`}${i && i === all.length - 1 && !misses ? " and" : ""} ${nameOf(target)}${i ? "" : how} for `;
    mine.forEach((b, n) => {
      facts.push({ ...b.facts[0], at: lettersIn(line) });
      line += `${n ? (n === mine.length - 1 ? " and " : ", ") : ""}**${b.damage}**${b.facts[0].kind === "down" ? " (down)" : ""}`;
    });
  });
  const missed = blows.filter((b) => !b.hit).map((b) => b.facts[0]);
  if (missed.length) line += `${hits.length ? ", and" : ""} ${verb(one, "misses", "miss")}${hits.length ? ` ${["once", "twice"][missed.length - 1] || `${missed.length} times`}` : `${how} every time`}`;
  facts.push(...missed.map((f) => ({ ...f, at: lettersIn(line) })));
  return { line: `${line}.`, about: [...new Set(blows.flatMap((b) => b.about))], facts, outcome: hits[0]?.outcome || blows[0]?.outcome, damage: hits.reduce((sum, b) => sum + b.damage, 0), hit: hits.length > 0 };
}
