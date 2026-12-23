/**
 * Classes and ancestries for levels 1 to 5, for tables that play full D&D.
 * Rules from the System Reference Document 5.2.1 (see CREDIT in sheet.ts).
 */
export const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"] as const;
export type Ability = (typeof ABILITIES)[number];
export const ABILITY_NAMES: Record<Ability, string> = { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" };

export const SKILLS = {
  acrobatics: "dex", "animal handling": "wis", arcana: "int", athletics: "str", deception: "cha", history: "int", insight: "wis", intimidation: "cha", investigation: "int",
  medicine: "wis", nature: "int", perception: "wis", performance: "cha", persuasion: "cha", religion: "int", "sleight of hand": "dex", stealth: "dex", survival: "wis",
} as const satisfies Record<string, Ability>;
export type Skill = keyof typeof SKILLS;

/** Which weapons a class is trained with: all of them, only simple ones, or simple ones plus light and finesse ones. */
type Training = "all" | "simple" | "light";
export type ClassInfo = {
  name: string; blurb: string; hitDie: number; saves: [Ability, Ability];
  /** Best ability first; the standard array is dealt out in this order. */
  best: [Ability, Ability, Ability, Ability, Ability, Ability];
  skills: Skill[]; weapons: Training; armor: "none" | "light" | "medium" | "heavy"; shield?: boolean;
  /** Casting ability and how spell slots grow. */
  casts?: { with: Ability; slots: "full" | "half" | "pact"; prepared: number[]; cantrips: number };
  gear: string[]; words: RegExp;
};

const FULL = [4, 5, 6, 7, 9], HALF = [2, 3, 4, 5, 6];
export const CLASSES = {
  barbarian: { name: "Barbarian", blurb: "Hits hard, shrugs off blows", hitDie: 12, saves: ["str", "con"], best: ["str", "con", "dex", "wis", "cha", "int"], skills: ["athletics", "intimidation", "perception", "survival"], weapons: "all", armor: "medium", shield: true, gear: ["Greataxe", "Handaxe x4", "Explorer's pack"], words: /barbarian|berserk|rage/i },
  bard: { name: "Bard", blurb: "Inspires, heals and charms", hitDie: 8, saves: ["dex", "cha"], best: ["cha", "dex", "con", "wis", "int", "str"], skills: ["performance", "persuasion", "deception", "insight", "stealth"], weapons: "simple", armor: "light", casts: { with: "cha", slots: "full", prepared: FULL, cantrips: 2 }, gear: ["Leather armor", "Dagger x2", "Lute"], words: /\bbard|minstrel|musician|singer/i },
  cleric: { name: "Cleric", blurb: "Heals friends, burns the wicked", hitDie: 8, saves: ["wis", "cha"], best: ["wis", "con", "str", "cha", "dex", "int"], skills: ["medicine", "religion", "insight", "persuasion"], weapons: "simple", armor: "medium", shield: true, casts: { with: "wis", slots: "full", prepared: FULL, cantrips: 3 }, gear: ["Chain shirt", "Shield", "Mace", "Holy symbol"], words: /cleric|priest|acolyte|healer/i },
  druid: { name: "Druid", blurb: "Commands storm, root and flame", hitDie: 8, saves: ["int", "wis"], best: ["wis", "con", "dex", "int", "cha", "str"], skills: ["nature", "survival", "animal handling", "perception"], weapons: "simple", armor: "light", shield: true, casts: { with: "wis", slots: "full", prepared: FULL, cantrips: 3 }, gear: ["Leather armor", "Shield", "Sickle", "Druidic focus"], words: /druid|shaman/i },
  fighter: { name: "Fighter", blurb: "Master of every weapon", hitDie: 10, saves: ["str", "con"], best: ["str", "con", "dex", "wis", "cha", "int"], skills: ["athletics", "perception", "intimidation", "survival"], weapons: "all", armor: "heavy", shield: true, gear: ["Chain mail", "Greatsword", "Flail", "Javelin x8"], words: /fighter|soldier|warrior|knight|mercenary|guard/i },
  monk: { name: "Monk", blurb: "Fast fists, no armor", hitDie: 8, saves: ["str", "dex"], best: ["dex", "wis", "con", "str", "int", "cha"], skills: ["acrobatics", "stealth", "insight", "athletics"], weapons: "simple", armor: "none", gear: ["Spear", "Dagger x5", "Explorer's pack"], words: /\bmonk|martial artist/i },
  paladin: { name: "Paladin", blurb: "Holy warrior who smites and heals", hitDie: 10, saves: ["wis", "cha"], best: ["str", "cha", "con", "wis", "dex", "int"], skills: ["athletics", "persuasion", "religion", "intimidation"], weapons: "all", armor: "heavy", shield: true, casts: { with: "cha", slots: "half", prepared: HALF, cantrips: 0 }, gear: ["Chain mail", "Shield", "Longsword", "Javelin x6", "Holy symbol"], words: /paladin|crusader|templar/i },
  ranger: { name: "Ranger", blurb: "Hunter with bow and blade", hitDie: 10, saves: ["str", "dex"], best: ["dex", "wis", "con", "str", "int", "cha"], skills: ["survival", "perception", "stealth", "nature", "athletics"], weapons: "all", armor: "medium", shield: true, casts: { with: "wis", slots: "half", prepared: HALF, cantrips: 0 }, gear: ["Studded leather armor", "Longbow", "Shortsword", "Arrows x20"], words: /ranger|hunter|tracker|scout|archer/i },
  rogue: { name: "Rogue", blurb: "Strikes from the shadows", hitDie: 8, saves: ["dex", "int"], best: ["dex", "con", "cha", "wis", "int", "str"], skills: ["stealth", "sleight of hand", "acrobatics", "perception", "investigation", "deception"], weapons: "light", armor: "light", gear: ["Leather armor", "Shortsword", "Shortbow", "Dagger x2", "Thieves' tools"], words: /rogue|thief|assassin|burglar|smuggler/i },
  sorcerer: { name: "Sorcerer", blurb: "Born with raw magic", hitDie: 6, saves: ["con", "cha"], best: ["cha", "con", "dex", "wis", "int", "str"], skills: ["arcana", "persuasion", "deception", "intimidation"], weapons: "simple", armor: "none", casts: { with: "cha", slots: "full", prepared: [2, 4, 6, 7, 9], cantrips: 4 }, gear: ["Spear", "Dagger x2", "Arcane crystal"], words: /sorcer/i },
  warlock: { name: "Warlock", blurb: "Borrowed power, at a price", hitDie: 8, saves: ["wis", "cha"], best: ["cha", "con", "dex", "wis", "int", "str"], skills: ["arcana", "deception", "intimidation", "history"], weapons: "simple", armor: "light", casts: { with: "cha", slots: "pact", prepared: HALF, cantrips: 2 }, gear: ["Leather armor", "Sickle", "Dagger x2", "Occult orb"], words: /warlock|cultist|\bpact\b/i },
  wizard: { name: "Wizard", blurb: "A spell for everything", hitDie: 6, saves: ["int", "wis"], best: ["int", "con", "dex", "wis", "cha", "str"], skills: ["arcana", "history", "investigation", "insight"], weapons: "simple", armor: "none", casts: { with: "int", slots: "full", prepared: FULL, cantrips: 3 }, gear: ["Quarterstaff", "Dagger x2", "Spellbook"], words: /wizard|mage\b|arcanist|scholar/i },
} as const satisfies Record<string, ClassInfo>;
export type ClassId = keyof typeof CLASSES;
export const classOf = (id: ClassId): ClassInfo => CLASSES[id];

export type AncestryInfo = { name: string; blurb: string; resists?: string; words: RegExp };
export const ANCESTRIES = {
  human: { name: "Human", blurb: "One more skill", words: /\bhuman/i },
  dwarf: { name: "Dwarf", blurb: "Tough; resists poison", resists: "poison", words: /dwar[fv]/i },
  elf: { name: "Elf", blurb: "Hard to charm, sharp senses", words: /\bel(f|ves|ven)\b/i },
  halfling: { name: "Halfling", blurb: "Lucky: rerolls every 1", words: /halfling/i },
  dragonborn: { name: "Dragonborn", blurb: "Breathes fire and resists it", resists: "fire", words: /dragonborn/i },
  gnome: { name: "Gnome", blurb: "Mind resists magic", words: /gnome/i },
  goliath: { name: "Goliath", blurb: "Giant's strength, burning blows", words: /goliath/i },
  orc: { name: "Orc", blurb: "Refuses to fall, once a day", words: /\borc/i },
  tiefling: { name: "Tiefling", blurb: "Hellish blood; resists fire", resists: "fire", words: /tiefling/i },
} as const satisfies Record<string, AncestryInfo>;
export type AncestryId = keyof typeof ANCESTRIES;
export const ancestryOf = (id: AncestryId): AncestryInfo => ANCESTRIES[id];

/** Things a class or ancestry can do in a fight that the app settles by itself. */
export type FeatureInfo = {
  id: string; name: string; text: string; from: Partial<Record<ClassId | AncestryId, number>>;
  /** Made on top of the turn's main move. */
  quick?: boolean;
  target: "self" | "friend" | "foes";
  /** How often between long rests, at this level and with this proficiency bonus and Charisma. */
  uses: (level: number, proficiency: number, charisma: number) => number;
  /** Uses that a short rest brings back. */
  short?: number;
};
export const FEATURES: FeatureInfo[] = [
  { id: "second-wind", name: "Second Wind", text: "Get 1d10 + your level back", from: { fighter: 1 }, quick: true, target: "self", uses: (l) => (l >= 4 ? 3 : 2), short: 1 },
  { id: "action-surge", name: "Action Surge", text: "Act twice this turn", from: { fighter: 2 }, quick: true, target: "self", uses: () => 1, short: 1 },
  { id: "rage", name: "Rage", text: "+2 damage, half harm from weapons", from: { barbarian: 1 }, quick: true, target: "self", uses: (l) => (l >= 3 ? 3 : 2), short: 1 },
  { id: "lay-on-hands", name: "Lay on Hands", text: "Heal somebody from your pool", from: { paladin: 1 }, quick: true, target: "friend", uses: (l) => l * 5 },
  { id: "inspiration", name: "Bardic Inspiration", text: "A friend adds a die to their next attack", from: { bard: 1 }, quick: true, target: "friend", uses: (_l, _p, cha) => Math.max(1, cha) },
  { id: "breath", name: "Fire Breath", text: "Burn everyone close to your target", from: { dragonborn: 1 }, target: "foes", uses: (_l, p) => p },
];
