import { rollD20Mode, rollDice, type DiceRoll } from "@/lib/tools/dice";
import { ABILITIES, ABILITY_NAMES, SKILLS, ancestryOf, type Ability, type Skill } from "./classes";
import { checkBonus, saveBonus, type Effect, type Sheet } from "./sheet";
import { CONDITIONS, effectRules, type EffectName } from "./spells";

/** Dice as full D&D throws them: advantage, bonuses, saves and what harm really does. Works on heroes and foes alike. */

export type Mode = "normal" | "advantage" | "disadvantage";
export type Bearer = { id: string; sheet?: Sheet; effects?: Effect[]; conditions?: string[]; saves?: number; resists?: string[]; weak?: string[]; immune?: string[] };

/** Everything that hangs on somebody, including conditions the storyteller wrote in plain words. */
export function effectsOn(one: Pick<Bearer, "effects" | "conditions">): Effect[] {
  const own = one.effects || [], told = (one.conditions || []).map((c) => c.trim().toLowerCase()).filter((c): c is (typeof CONDITIONS)[number] => (CONDITIONS as readonly string[]).includes(c));
  return [...own, ...[...new Set(told)].filter((name) => !own.some((e) => e.name === name)).map((name) => ({ name }))];
}
export const has = (one: Bearer, name: EffectName) => effectsOn(one).some((e) => e.name === name);
export const helpless = (one: Bearer) => effectsOn(one).some((e) => effectRules(e.name).helpless);
export const laidOpen = (one: Bearer) => effectsOn(one).some((e) => effectRules(e.name).laidOpen);

export function afflict(one: Bearer, effect: Effect) {
  const same = (e: Effect) => e.name === effect.name && (!["marked", "hexed"].includes(e.name) || e.by === effect.by);
  one.effects = [...(one.effects || []).filter((e) => !same(e)), effect];
}
/** End effects, both the counted ones and those written in plain words. */
export function relieve(one: Bearer, gone: (e: Effect) => boolean): EffectName[] {
  const ended = effectsOn(one).filter(gone).map((e) => e.name);
  if (!ended.length) return [];
  const rest = (one.effects || []).filter((e) => !gone(e));
  one.effects = rest.length ? rest : undefined;
  if (one.conditions) one.conditions = one.conditions.filter((c) => !ended.includes(c.trim().toLowerCase() as EffectName));
  return ended;
}

/** One d20. A halfling throws a 1 again. */
export function throwD20(one: Bearer, mode: Mode, bonus: number): DiceRoll {
  const roll = rollD20Mode(mode, bonus);
  if (one.sheet?.ancestry !== "halfling" || !roll.rolls.includes(1)) return roll;
  const rolls = roll.rolls.map((n) => (n === 1 ? rollDice("1d20").rolls[0] : n));
  const kept = mode === "advantage" ? Math.max(...rolls) : mode === "disadvantage" ? Math.min(...rolls) : rolls[0];
  return { ...roll, rolls, total: kept + roll.modifier };
}
/** What Bless adds and Bane takes, thrown anew each time. */
export const blessing = (one: Bearer) => effectsOn(one).reduce((sum, e) => sum + (effectRules(e.name).die || 0) * (effectRules(e.name).die ? rollDice("1d4").total : 0), 0);

const weigh = (good: boolean, bad: boolean): Mode => (good === bad ? "normal" : good ? "advantage" : "disadvantage");
export function attackMode(attacker: Bearer, target: Bearer, how: { ranged?: boolean; near: boolean; helped?: boolean; braced?: boolean }): Mode {
  const mine = effectsOn(attacker), theirs = effectsOn(target), prone = theirs.some((e) => e.name === "prone"), close = how.near && !how.ranged;
  return weigh(!!how.helped || theirs.some((e) => effectRules(e.name).easyToHit) || (prone && close), !!how.braced || mine.some((e) => effectRules(e.name).clumsy) || (prone && !close));
}

/** A saving throw. `against` is what it would leave behind, which some ancestries shrug off more easily. */
export function save(one: Bearer, ability: Ability, dc: number, against?: EffectName): { roll: DiceRoll; made: boolean; mode: Mode } {
  const { ancestry, className, level = 1 } = one.sheet || {}, body = ability === "str" || ability === "dex";
  const mode = weigh(
    (ancestry === "gnome" && ["int", "wis", "cha"].includes(ability)) || (ancestry === "dwarf" && against === "poisoned") || (ancestry === "elf" && against === "entranced") || (ancestry === "halfling" && against === "frightened")
      || (className === "barbarian" && ability === "dex" && level >= 2) || (ability === "str" && has(one, "raging")),
    ability === "dex" && has(one, "restrained"));
  const roll = throwD20(one, mode, saveBonus(one, ability) + blessing(one));
  return { roll, mode, made: roll.total >= dc && !(body && effectsOn(one).some((e) => ["paralyzed", "stunned", "unconscious"].includes(e.name))) };
}

/** What an amount of one kind of harm really does to them. */
export function harm(one: Bearer, amount: number, type = ""): number {
  const kind = type.toLowerCase(), listed = (list?: string[]) => !!kind && !!list?.some((l) => l.toLowerCase().includes(kind)), resists = one.sheet && ancestryOf(one.sheet.ancestry).resists;
  if (listed(one.immune)) return 0;
  const half = listed(one.resists) || (!!kind && resists === kind) || (has(one, "raging") && ["slashing", "piercing", "bludgeoning"].includes(kind));
  return (half ? Math.floor(amount / 2) : amount) * (listed(one.weak) ? 2 : 1);
}

/** Take a caster's mind off whatever they were holding up. */
export function breakFocus(everyone: Bearer[], casterId: string): EffectName[] {
  return [...new Set(everyone.flatMap((one) => relieve(one, (e) => !!e.focus && e.by === casterId)))];
}
export const focusOf = (everyone: Bearer[], casterId: string): EffectName | undefined => everyone.flatMap((one) => one.effects || []).find((e) => e.focus && e.by === casterId)?.name;

/** The end of somebody's turn: what they shake off, what runs out, and who falls from drowsy into sleep. */
export function endOfTurn(one: Bearer): { shook: EffectName[]; slept: boolean } {
  const shook: EffectName[] = [];
  let slept = false;
  const next = (one.effects || []).flatMap((e): Effect[] => {
    if (e.save && save(one, e.save.ability, e.save.dc, e.name).made) { shook.push(e.name); return []; }
    if (e.name === "incapacitated" && e.save) { slept = true; return [{ ...e, name: "unconscious", save: undefined }]; }
    if (e.rounds === undefined) return [e];
    return e.rounds > 1 ? [{ ...e, rounds: e.rounds - 1 }] : [];
  });
  if (one.effects) one.effects = next.length ? next : undefined;
  // What the storyteller wrote in plain words has no end of its own; nobody is left frozen for more than a turn.
  const frozen = (c: string) => ["stunned", "paralyzed", "incapacitated", "unconscious"].includes(c.trim().toLowerCase());
  if (one.conditions?.some(frozen)) { shook.push(...one.conditions.filter(frozen).map((c) => c.trim().toLowerCase() as EffectName)); one.conditions = one.conditions.filter((c) => !frozen(c)); }
  return { shook, slept };
}

/** Read "Stealth", "strength save" or "DEX saving throw" as something the sheet has a number for. */
export function readCheck(text: string): { what: Skill | Ability; save: boolean; label: string } | undefined {
  const said = text.toLowerCase(), saving = /\bsav(e|ing)\b/.test(said);
  const skill = (Object.keys(SKILLS) as Skill[]).find((s) => said.includes(s));
  if (skill && !saving) return { what: skill, save: false, label: skill.replace(/^./, (c) => c.toUpperCase()) };
  const ability = ABILITIES.find((a) => new RegExp(`\\b(${a}|${ABILITY_NAMES[a]})\\b`, "i").test(said));
  return ability ? { what: ability, save: saving, label: `${ABILITY_NAMES[ability]} ${saving ? "save" : "check"}` } : undefined;
}
/** A check or save with everything the sheet and the hero's state do to it. */
export function check(one: Bearer & { sheet: Sheet }, asked: { what: Skill | Ability; save: boolean }, wanted: Mode, dc: number): { roll: DiceRoll; mode: Mode } {
  if (asked.save && wanted === "normal") { const { roll, mode } = save(one, asked.what as Ability, dc); return { roll, mode }; }
  const mode = asked.save ? wanted : weigh(wanted === "advantage", wanted === "disadvantage" || effectsOn(one).some((e) => effectRules(e.name).clumsy && e.name !== "restrained"));
  return { roll: throwD20(one, mode, asked.save ? saveBonus(one, asked.what as Ability) + blessing(one) : checkBonus(one.sheet, asked.what)), mode };
}
