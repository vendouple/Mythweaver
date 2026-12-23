import { splitEntry } from "@/lib/campaign/kit";
import type { Attack, Campaign, Player } from "@/lib/campaign/types";
import { ABILITIES, ABILITY_NAMES, ANCESTRIES, CLASSES, FEATURES, SKILLS, ancestryOf, classOf, type Ability, type AncestryId, type ClassId, type FeatureInfo, type Skill } from "./classes";
import { SPELLS, effectRules, spellOf, type EffectName, type Spell } from "./spells";

/**
 * A D&D character sheet and everything that can be worked out from it. Pure,
 * shared by server and phones. Only tables that play full D&D have sheets;
 * every other hero has none and nothing here applies to them.
 */

/** The wording the licence asks for, word for word. */
export const CREDIT = "This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.";
export const MAX_LEVEL = 5;

export type Sheet = {
  className: ClassId; ancestry: AncestryId; level: number;
  scores: Record<Ability, number>;
  skills: Skill[];
  /** Ids of the spells the app settles. */
  spells: string[];
  /** Spell slots used since the last long rest, by spell level from 1. */
  slotsUsed: number[];
  hitDiceUsed: number;
  /** Feature uses since they last came back. */
  used: Record<string, number>;
  /** At 0 HP: death saves made and failed. */
  dying?: { made: number; failed: number; stable?: boolean };
};
/** Something that hangs on a hero or a foe for a while. */
export type Effect = {
  name: EffectName;
  /** Whoever caused it. */
  by?: string;
  /** Turns of the one who has it until it ends by itself. */
  rounds?: number;
  /** Tried again at the end of each of their turns. */
  save?: { ability: Ability; dc: number };
  /** Ends when the caster's mind is broken off it. */
  focus?: boolean;
  /** Dice it adds to a hit. */
  dice?: string; type?: string;
};

export const fullRules = (campaign: Pick<Campaign, "campaignType" | "rulesMode"> | undefined) => campaign?.campaignType === "dnd" && campaign.rulesMode === "full";
export const mod = (score: number) => Math.floor((score - 10) / 2);
export const proficiency = (level: number) => (level >= 5 ? 3 : 2);
export const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

/* ── Making and reading a sheet ─────────────────────────────────────────── */

const pickBy = <T extends string>(from: Record<T, { words: RegExp }>, text: string, fallback: T): T => (Object.keys(from) as T[]).find((id) => from[id].words.test(text)) ?? fallback;
type Told = Pick<Player, "background" | "personality" | "notes" | "abilities" | "inventory" | "stats"> & Partial<Pick<Player, "characterName">>;

/** A new sheet. What is not chosen is read from the hero's own story, so older saves get something that fits. */
export function newSheet(from: Partial<Told>, chosen: { className?: string; ancestry?: string; level?: number } = {}): Sheet {
  const story = [from.background, from.notes, from.personality, ...(from.abilities || [])].filter(Boolean).join(" ");
  const className = chosen.className && chosen.className in CLASSES ? chosen.className as ClassId : pickBy(CLASSES, story, "fighter");
  const ancestry = chosen.ancestry && chosen.ancestry in ANCESTRIES ? chosen.ancestry as AncestryId : pickBy(ANCESTRIES, story, "human");
  const info = classOf(className);
  const scores = Object.fromEntries(ABILITIES.map((a) => [a, 10])) as Record<Ability, number>;
  // The standard array (15, 14, 13, 12, 10, 8), with a background's +2 and +1 on what matters most.
  info.best.forEach((a, i) => { scores[a] = [17, 15, 13, 12, 10, 8][i]; });
  for (const stat of from.stats || []) {
    const ability = ABILITIES.find((a) => ABILITY_NAMES[a].toLowerCase() === stat.name.toLowerCase() || a === stat.name.toLowerCase());
    if (ability && stat.value >= 3 && stat.value <= 20) scores[ability] = Math.round(stat.value);
  }
  const extra: Skill[] = ancestry === "human" ? ["perception", "insight", "athletics"] : ancestry === "elf" ? ["perception", "insight", "survival"] : [];
  const skills = [...new Set<Skill>([...info.skills.slice(0, className === "rogue" ? 5 : 4), ...extra.filter((s) => !info.skills.slice(0, 4).includes(s)).slice(0, 1)])];
  return learn({ className, ancestry, level: Math.max(1, Math.min(MAX_LEVEL, Math.round(chosen.level || 1))), scores, skills, spells: [], slotsUsed: [], hitDiceUsed: 0, used: {} });
}

/** Fill the spell list for this level, keeping what is already known. */
function learn(sheet: Sheet): Sheet {
  const casts = classOf(sheet.className).casts;
  if (!casts) return sheet;
  const own = SPELLS.filter((s) => (s.for as string[]).includes(sheet.className)), top = slotsOf(sheet).length;
  const room = casts.prepared[sheet.level - 1], cantrips = casts.cantrips + (casts.cantrips && sheet.level >= 4 ? 1 : 0);
  const known = sheet.spells.filter((id) => own.some((s) => s.id === id)), has = (lvl: (n: number) => boolean) => known.filter((id) => lvl(spellOf(id)!.level)).length;
  for (const s of own.filter((o) => o.level === 0)) if (has((l) => l === 0) < cantrips && !known.includes(s.id)) known.push(s.id);
  // The strongest circle gets at least two places, so a new level is felt.
  const wanted = [...own.filter((s) => s.level === top && top > 1).slice(0, 2), ...own.filter((s) => s.level > 0 && s.level <= top)];
  for (const s of wanted) if (has((l) => l > 0) < room && !known.includes(s.id)) known.push(s.id);
  return { ...sheet, spells: known.sort((a, b) => spellOf(a)!.level - spellOf(b)!.level) };
}

const whole = (raw: unknown, low: number, high: number, fallback: number) => (Number.isFinite(Number(raw)) && raw !== null && raw !== "" ? Math.max(low, Math.min(high, Math.round(Number(raw)))) : fallback);
/** A saved sheet, checked. */
export function readSheet(raw: unknown): Sheet | undefined {
  const s = raw as Partial<Sheet> | undefined;
  if (!s || typeof s !== "object" || !(String(s.className) in CLASSES)) return undefined;
  const base = newSheet({}, { className: s.className, ancestry: s.ancestry, level: s.level });
  const used = Object.fromEntries(Object.entries(s.used || {}).filter(([, n]) => Number(n) > 0).map(([k, n]) => [k, whole(n, 0, 99, 0)]));
  return {
    ...base,
    scores: Object.fromEntries(ABILITIES.map((a) => [a, whole(s.scores?.[a], 3, 20, base.scores[a])])) as Record<Ability, number>,
    skills: Array.isArray(s.skills) ? s.skills.filter((k): k is Skill => k in SKILLS) : base.skills,
    spells: Array.isArray(s.spells) ? s.spells.filter((id) => !!spellOf(id)) : base.spells,
    slotsUsed: Array.isArray(s.slotsUsed) ? s.slotsUsed.slice(0, 3).map((n) => whole(n, 0, 9, 0)) : [],
    hitDiceUsed: whole(s.hitDiceUsed, 0, base.level, 0), used,
    ...(s.dying ? { dying: { made: whole(s.dying.made, 0, 3, 0), failed: whole(s.dying.failed, 0, 3, 0), ...(s.dying.stable ? { stable: true } : {}) } } : {}),
  };
}
export function readEffects(raw: unknown): Effect[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const effects = raw.filter((e): e is Effect => !!e && typeof e === "object" && typeof e.name === "string" && !!effectRules(e.name as EffectName));
  return effects.length ? effects : undefined;
}

export const maxHpOf = (sheet: Sheet) => {
  const die = classOf(sheet.className).hitDie, con = mod(sheet.scores.con);
  return die + con + (sheet.level - 1) * Math.max(1, die / 2 + 1 + con) + (sheet.ancestry === "dwarf" ? sheet.level : 0);
};

const hpStat = (player: Pick<Player, "stats">) => player.stats.find((s) => s.name.toUpperCase() === "HP");
/** Give a hero their sheet, their gear and the health that goes with it. */
export function equip(player: Player, chosen: { className?: string; ancestry?: string } = {}) {
  player.sheet = newSheet(player, chosen);
  const hp = maxHpOf(player.sheet);
  player.stats = [{ name: "HP", value: hp, maxValue: hp, color: "red" }];
  player.inventory = [...classOf(player.sheet.className).gear, "Potion of Healing"];
}
/** Heroes of a full D&D table saved before there were sheets. Their health and belongings stay as they were. */
export function adoptSheet(player: Player) {
  if (!player.sheet) {
    player.sheet = newSheet(player);
    player.stats = player.stats.filter((s) => !ABILITIES.some((a) => ABILITY_NAMES[a].toLowerCase() === s.name.toLowerCase() || a === s.name.toLowerCase()));
  }
  const hp = hpStat(player);
  if (!hp) return;
  if (hp.value > 0) player.sheet.dying = undefined;
  else if (!player.sheet.dying && !isDead(player)) player.sheet.dying = { made: 0, failed: 0 };
}
/** The storyteller may set a hero's health, but not the numbers the sheet works out. */
export function settleStats(player: Player, stats: Player["stats"]) {
  const max = hpStat(player)?.maxValue;
  player.stats = stats;
  if (!player.sheet) return;
  player.stats = stats.filter((s) => !ABILITIES.some((a) => ABILITY_NAMES[a].toLowerCase() === s.name.toLowerCase() || a === s.name.toLowerCase()));
  const hp = hpStat(player);
  if (hp && max) { hp.maxValue = max; hp.value = Math.max(0, Math.min(max, hp.value)); }
  adoptSheet(player);
}
export const isDead = (one: { conditions?: string[] }) => !!one.conditions?.some((c) => /\bdead\b/i.test(c));

/* ── What the sheet adds up to ──────────────────────────────────────────── */

type Holder = { sheet?: Sheet; effects?: Effect[]; saves?: number; inventory?: string[] };
export const saveBonus = (one: Holder, ability: Ability) =>
  one.sheet ? mod(one.sheet.scores[ability]) + (classOf(one.sheet.className).saves.includes(ability) ? proficiency(one.sheet.level) : 0) : one.saves ?? 1;
export function checkBonus(sheet: Sheet, what: Skill | Ability): number {
  const ability = what in SKILLS ? SKILLS[what as Skill] : what as Ability, prof = proficiency(sheet.level);
  const expert = sheet.className === "rogue" && sheet.skills.slice(0, 2).includes(what as Skill);
  return mod(sheet.scores[ability]) + (sheet.skills.includes(what as Skill) ? prof * (expert ? 2 : 1) : 0);
}

const ARMOR: Array<[RegExp, number, number, ClassId | null]> = [
  // Name, armor class, most Dexterity that counts.
  [/\bplate( armou?r| mail)?\b(?<!half[- ]plate)/i, 18, 0, null], [/\bsplint\b/i, 17, 0, null], [/\bchain ?mail\b/i, 16, 0, null], [/\bring ?mail\b/i, 14, 0, null],
  [/\bhalf[- ]plate\b/i, 15, 2, null], [/\bbreastplate\b/i, 14, 2, null], [/\bscale ?mail\b/i, 14, 2, null], [/\bchain shirt\b/i, 13, 2, null], [/\bhide armou?r\b/i, 12, 2, null],
  [/\bstudded leather\b/i, 12, 9, null], [/\b(leather|padded) armou?r\b/i, 11, 9, null],
];
const plus = (name: string) => Number(name.match(/\+([1-3])\b/)?.[1] || 0);
export function armorClass(one: Holder): number {
  const sheet = one.sheet!, dex = mod(sheet.scores.dex), names = (one.inventory || []).map((i) => splitEntry(i).name);
  const worn = names.flatMap((n) => { const a = ARMOR.find(([p]) => p.test(n)); return a ? [a[1] + Math.min(dex, a[2]) + plus(n)] : []; });
  const bare = 10 + dex + (sheet.className === "barbarian" ? mod(sheet.scores.con) : sheet.className === "monk" ? mod(sheet.scores.wis) : 0);
  const shield = names.find((n) => /\bshield\b/i.test(n));
  return Math.max(bare, ...worn, one.effects?.some((e) => e.name === "mage-armored") ? 13 + dex : 0) + (shield && classOf(sheet.className).shield ? 2 + plus(shield) : 0);
}

type Weapon = { is: RegExp; dice: string; type: "slashing" | "piercing" | "bludgeoning"; far?: boolean; finesse?: boolean; simple?: boolean; thrown?: boolean };
const WEAPONS: Weapon[] = [
  { is: /great ?sword/i, dice: "2d6", type: "slashing" }, { is: /great ?axe/i, dice: "1d12", type: "slashing" }, { is: /\bmaul\b/i, dice: "2d6", type: "bludgeoning" }, { is: /great ?club/i, dice: "1d8", type: "bludgeoning", simple: true },
  { is: /halberd|glaive/i, dice: "1d10", type: "slashing" }, { is: /\bpike\b|\blance\b/i, dice: "1d10", type: "piercing" },
  { is: /heavy crossbow/i, dice: "1d10", type: "piercing", far: true }, { is: /hand crossbow/i, dice: "1d6", type: "piercing", far: true, finesse: true }, { is: /crossbow/i, dice: "1d8", type: "piercing", far: true, simple: true },
  { is: /longbow/i, dice: "1d8", type: "piercing", far: true }, { is: /shortbow|\bbow\b/i, dice: "1d6", type: "piercing", far: true, simple: true }, { is: /\bsling\b/i, dice: "1d4", type: "bludgeoning", far: true, simple: true },
  { is: /rapier/i, dice: "1d8", type: "piercing", finesse: true }, { is: /scimitar/i, dice: "1d6", type: "slashing", finesse: true }, { is: /short ?sword/i, dice: "1d6", type: "piercing", finesse: true },
  { is: /war ?hammer/i, dice: "1d8", type: "bludgeoning" }, { is: /\bflail\b|morningstar/i, dice: "1d8", type: "bludgeoning" }, { is: /war ?pick/i, dice: "1d8", type: "piercing" }, { is: /\bwhip\b/i, dice: "1d4", type: "slashing", finesse: true }, { is: /trident/i, dice: "1d8", type: "piercing", thrown: true },
  { is: /battle ?axe/i, dice: "1d8", type: "slashing" }, { is: /hand ?axe|hatchet/i, dice: "1d6", type: "slashing", simple: true, thrown: true }, { is: /javelin/i, dice: "1d6", type: "piercing", simple: true, thrown: true }, { is: /\bspear\b/i, dice: "1d6", type: "piercing", simple: true, thrown: true },
  { is: /dagger|\bknife\b/i, dice: "1d4", type: "piercing", simple: true, finesse: true, thrown: true }, { is: /quarterstaff|\bstaff\b/i, dice: "1d6", type: "bludgeoning", simple: true }, { is: /\bmace\b/i, dice: "1d6", type: "bludgeoning", simple: true },
  { is: /light hammer/i, dice: "1d4", type: "bludgeoning", simple: true, thrown: true }, { is: /\bclub\b/i, dice: "1d4", type: "bludgeoning", simple: true }, { is: /sickle/i, dice: "1d4", type: "slashing", simple: true },
  { is: /sword|katana|sabre|saber|blade\b/i, dice: "1d8", type: "slashing" }, { is: /\baxe\b/i, dice: "1d8", type: "slashing" }, { is: /\bhammer\b/i, dice: "1d8", type: "bludgeoning" },
];
const NOT_ONE = /\b(arrows?|bolts?|quiver|sheath|scabbard|case|oil|pack|holy symbol|oil)\b/i;
const withMod = (dice: string, n: number) => (n ? `${dice}${n > 0 ? "+" : ""}${n}` : dice);

/** What this hero can hit with, with the right bonus and damage. */
export function attacksOf(one: Holder): Attack[] {
  const sheet = one.sheet!, str = mod(sheet.scores.str), dex = mod(sheet.scores.dex), prof = proficiency(sheet.level), training = classOf(sheet.className).weapons;
  const monk = sheet.className === "monk";
  const found = (one.inventory || []).flatMap((entry): Attack[] => {
    const { name } = splitEntry(entry), weapon = NOT_ONE.test(name) ? undefined : WEAPONS.find((w) => w.is.test(name));
    if (!weapon) return [];
    const best = weapon.far ? dex : weapon.finesse || (monk && weapon.simple) ? Math.max(str, dex) : str, magic = plus(name);
    const trained = training === "all" || !!weapon.simple || (training === "light" && !!weapon.finesse);
    return [{
      name: name.replace(/\s*[x×]\s*\d+$/i, "").slice(0, 48), damage: withMod(weapon.dice, best + magic), toHit: best + magic + (trained ? prof : 0), type: weapon.type,
      ...(weapon.far || weapon.thrown ? { ranged: true } : {}), ...(weapon.finesse || weapon.far ? { precise: true } : {}),
    }];
  });
  const fist: Attack = monk
    ? { name: "Unarmed Strike", damage: withMod(sheet.level >= 5 ? "1d8" : "1d6", Math.max(str, dex)), toHit: Math.max(str, dex) + prof, type: "bludgeoning" }
    : { name: "Unarmed Strike", damage: String(Math.max(1, 1 + str)), toHit: str + prof, type: "bludgeoning" };
  const unique = found.filter((a, i) => found.findIndex((b) => b.name === a.name) === i).slice(0, 5);
  return monk ? [fist, ...unique] : [...unique, fist];
}
/** How many times the Attack move strikes. */
export const swings = (sheet: Sheet) => (sheet.level >= 5 && ["barbarian", "fighter", "monk", "paladin", "ranger"].includes(sheet.className) ? 2 : 1);

/* ── Magic ──────────────────────────────────────────────────────────────── */

/** Slots by spell level from 1, before any are used. */
export function slotsOf(sheet: Sheet): number[] {
  const casts = classOf(sheet.className).casts, l = sheet.level - 1;
  if (!casts) return [];
  if (casts.slots === "half") return [[2], [2], [3], [3], [4, 2]][l];
  if (casts.slots === "pact") return [[1], [2], [0, 2], [0, 2], [0, 0, 2]][l];
  return [[2], [3], [4, 2], [4, 3], [4, 3, 2]][l];
}
export const slotsLeft = (sheet: Sheet) => slotsOf(sheet).map((n, i) => Math.max(0, n - (sheet.slotsUsed[i] || 0)));
/** Slot levels this spell can be cast with right now, lowest first. A cantrip needs none. */
export const slotsFor = (sheet: Sheet, spell: Spell) => (spell.level === 0 ? [0] : slotsLeft(sheet).flatMap((n, i) => (n > 0 && i + 1 >= spell.level ? [i + 1] : [])));
export const castingMod = (sheet: Sheet) => { const casts = classOf(sheet.className).casts; return casts ? mod(sheet.scores[casts.with]) : mod(sheet.scores.con); };
export const spellDc = (sheet: Sheet) => 8 + proficiency(sheet.level) + castingMod(sheet);
export const spellAttack = (sheet: Sheet) => proficiency(sheet.level) + castingMod(sheet);
const times = (dice: string, n: number) => dice.replace(/^(\d+)/, (d) => String(Number(d) * n));
/** All the dice of one casting: cantrips grow at level 5, stronger slots add their own. */
export function spellDice(sheet: Sheet, spell: Spell, slot: number): string[] {
  if (!spell.dice) return [];
  const base = spell.level === 0 && sheet.level >= 5 && spell.id !== "eldritch-blast" ? times(spell.dice, 2) : spell.dice, up = Math.max(0, slot - spell.level);
  return [spell.addAbility ? withMod(base, castingMod(sheet)) : base, ...(up && spell.more ? [times(spell.more, up)] : [])];
}
export const raysOf = (sheet: Sheet, spell: Spell, slot: number) => (spell.id === "eldritch-blast" ? (sheet.level >= 5 ? 2 : 1) : (spell.rays || 1) + Math.max(0, slot - spell.level) * (spell.moreRays || 0));

/* ── Features ───────────────────────────────────────────────────────────── */

export const featuresOf = (sheet: Sheet): FeatureInfo[] => FEATURES.filter((f) => sheet.level >= Math.min(f.from[sheet.className] ?? 99, f.from[sheet.ancestry] ?? 99));
export const usesOf = (sheet: Sheet, f: FeatureInfo) => f.uses(sheet.level, proficiency(sheet.level), mod(sheet.scores.cha));
export const usesLeft = (sheet: Sheet, f: FeatureInfo) => Math.max(0, usesOf(sheet, f) - (sheet.used[f.id] || 0));

/* ── Rest and growth ────────────────────────────────────────────────────── */

/** Rest, and say what it brought back. `roll` throws one hit die. */
export function takeRest(player: Player, kind: "short" | "long", roll: (sides: number) => number): string {
  const sheet = player.sheet!, hp = hpStat(player);
  if (!hp || isDead(player)) return "nothing";
  const from = hp.value;
  player.effects = undefined;
  if (kind === "long") {
    hp.value = hp.maxValue; sheet.slotsUsed = []; sheet.used = {};
    sheet.hitDiceUsed = Math.max(0, sheet.hitDiceUsed - Math.max(1, Math.floor(sheet.level / 2)) * 2);
  } else {
    const con = mod(sheet.scores.con);
    if (hp.value <= 0) hp.value = 1;
    while (hp.value < hp.maxValue && sheet.hitDiceUsed < sheet.level) { hp.value = Math.min(hp.maxValue, hp.value + Math.max(1, roll(classOf(sheet.className).hitDie) + con)); sheet.hitDiceUsed += 1; }
    if (classOf(sheet.className).casts?.slots === "pact") sheet.slotsUsed = [];
    for (const f of featuresOf(sheet)) if (f.short && sheet.used[f.id]) sheet.used[f.id] = Math.max(0, sheet.used[f.id] - f.short);
  }
  sheet.dying = undefined;
  player.canAct = undefined;
  player.conditions = (player.conditions || []).filter((c) => !/down|dying|unconscious|asleep/i.test(c));
  return `${hp.value - from} HP${kind === "long" ? ", every spell slot and every feature" : ""} back`;
}

/** One level up, with everything it brings. */
export function levelUp(player: Player): string[] {
  const old = player.sheet!;
  if (old.level >= MAX_LEVEL) return [];
  const before = maxHpOf(old), scores = { ...old.scores }, news: string[] = [], next = old.level + 1;
  if (next === 4) {
    const [first, second] = classOf(old.className).best;
    if (scores[first] <= 18) { scores[first] += 2; news.push(`${ABILITY_NAMES[first]} +2`); } else { scores[first] = Math.min(20, scores[first] + 1); scores[second] = Math.min(20, scores[second] + 1); news.push(`${ABILITY_NAMES[first]} and ${ABILITY_NAMES[second]} +1`); }
  }
  const sheet = learn({ ...old, scores, level: next }), hp = hpStat(player), gain = maxHpOf(sheet) - before;
  player.sheet = sheet;
  if (hp) { hp.maxValue += gain; if (hp.value > 0) hp.value += gain; }
  news.unshift(`+${gain} HP`);
  if (swings(sheet) > swings(old)) news.push("Extra Attack");
  for (const f of featuresOf(sheet)) if (!featuresOf(old).includes(f)) news.push(f.name);
  for (const id of sheet.spells) if (!old.spells.includes(id)) news.push(spellOf(id)!.name);
  return news;
}
