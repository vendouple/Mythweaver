import type { Ability, ClassId } from "./classes";

/** The spells the app settles by itself. Any other spell is judged by the storyteller. Numbers from the SRD 5.2.1. */

export const EFFECTS = {
  // What it does to the one who has it.
  blinded: { easyToHit: true, clumsy: true }, frightened: { clumsy: true }, poisoned: { clumsy: true },
  restrained: { easyToHit: true, clumsy: true }, prone: { clumsy: true },
  entranced: { helpless: true, wakes: true }, incapacitated: { helpless: true }, stunned: { helpless: true, easyToHit: true },
  paralyzed: { helpless: true, easyToHit: true, laidOpen: true }, unconscious: { helpless: true, easyToHit: true, laidOpen: true, wakes: true },
  outlined: { easyToHit: true }, lit: { easyToHit: true, once: "struck" }, mocked: { clumsy: true, once: "strikes" },
  blessed: { die: 1 }, baned: { die: -1 }, shielded: { armor: 2 }, "mage-armored": {}, raging: {}, marked: {}, hexed: {}, smiting: { once: "hits" }, inspired: { once: "strikes" },
} as const satisfies Record<string, EffectRules>;
export type EffectName = keyof typeof EFFECTS;
export type EffectRules = {
  /** Others have advantage against them. */
  easyToHit?: boolean;
  /** They have disadvantage on attacks and checks. */
  clumsy?: boolean;
  /** They lose their turn. */
  helpless?: boolean;
  /** A hit from close by is always a perfect one. */
  laidOpen?: boolean;
  /** Ends when they are hurt. */
  wakes?: boolean;
  /** Used up when they are struck, when they strike, or when they hit. */
  once?: "struck" | "strikes" | "hits";
  /** A d4 added to, or taken off, attacks and saves. */
  die?: 1 | -1;
  armor?: number;
};
/** Conditions the storyteller may write in plain words and the app then honours. */
export const CONDITIONS = ["blinded", "frightened", "poisoned", "restrained", "prone", "incapacitated", "stunned", "paralyzed", "unconscious"] as const satisfies EffectName[];
export const effectRules = (name: EffectName): EffectRules => EFFECTS[name] as EffectRules;
export const EFFECT_LABELS: Record<EffectName, string> = {
  blinded: "Blinded", frightened: "Frightened", poisoned: "Poisoned", restrained: "Held fast", prone: "Prone", entranced: "Entranced", incapacitated: "Drowsy", stunned: "Stunned", paralyzed: "Paralyzed",
  unconscious: "Asleep", outlined: "Outlined in light", lit: "Glowing", mocked: "Rattled", blessed: "Blessed", baned: "Cursed", shielded: "Shielded", "mage-armored": "Mage armor", raging: "Raging",
  marked: "Hunted", hexed: "Hexed", smiting: "Smite ready", inspired: "Inspired",
};

export type Spell = {
  id: string; name: string; level: 0 | 1 | 2 | 3; for: ClassId[]; text: string;
  how: "attack" | "save" | "sure" | "heal" | "boon";
  target: "foe" | "foes" | "friend" | "friends" | "self";
  /** How many it can reach when it covers an area or a group. */
  most?: number;
  touch?: boolean; quick?: boolean;
  dice?: string; type?: string; addAbility?: boolean;
  /** Added for each slot above the spell's own level. */
  more?: string; rays?: number; moreRays?: number;
  save?: Ability; half?: boolean;
  /** `again` means the target tries to shake it off at the end of each of its turns. */
  effect?: { name: EffectName; rounds?: number; again?: boolean };
  /** Lasts only while the caster keeps their mind on it. */
  focus?: boolean;
  /** The caster gets half the damage back. */
  drains?: boolean;
};

const MIN = 10;
export const SPELLS: Spell[] = [
  { id: "eldritch-blast", name: "Eldritch Blast", level: 0, for: ["warlock"], text: "A beam of force", how: "attack", target: "foe", dice: "1d10", type: "force" },
  { id: "fire-bolt", name: "Fire Bolt", level: 0, for: ["wizard", "sorcerer"], text: "A streak of fire", how: "attack", target: "foe", dice: "1d10", type: "fire" },
  { id: "sacred-flame", name: "Sacred Flame", level: 0, for: ["cleric"], text: "Holy fire from above", how: "save", save: "dex", target: "foe", dice: "1d8", type: "radiant" },
  { id: "produce-flame", name: "Produce Flame", level: 0, for: ["druid"], text: "Throw a flame from your hand", how: "attack", target: "foe", dice: "1d8", type: "fire" },
  { id: "starry-wisp", name: "Starry Wisp", level: 0, for: ["druid", "bard"], text: "A mote of starlight", how: "attack", target: "foe", dice: "1d8", type: "radiant" },
  { id: "vicious-mockery", name: "Vicious Mockery", level: 0, for: ["bard"], text: "Words that hurt and rattle", how: "save", save: "wis", target: "foe", dice: "1d6", type: "psychic", effect: { name: "mocked", rounds: 1 } },
  { id: "ray-of-frost", name: "Ray of Frost", level: 0, for: ["wizard", "sorcerer"], text: "A freezing beam", how: "attack", target: "foe", dice: "1d8", type: "cold" },
  { id: "chill-touch", name: "Chill Touch", level: 0, for: ["warlock", "sorcerer", "wizard"], text: "The grave's cold, by touch", how: "attack", touch: true, target: "foe", dice: "1d10", type: "necrotic" },
  { id: "shocking-grasp", name: "Shocking Grasp", level: 0, for: ["sorcerer", "wizard"], text: "Lightning from your hands", how: "attack", touch: true, target: "foe", dice: "1d8", type: "lightning" },
  { id: "acid-splash", name: "Acid Splash", level: 0, for: ["sorcerer", "wizard"], text: "Acid over two foes", how: "save", save: "dex", target: "foes", most: 2, dice: "1d6", type: "acid" },
  { id: "poison-spray", name: "Poison Spray", level: 0, for: ["druid", "warlock", "sorcerer", "wizard"], text: "A puff of poison", how: "attack", target: "foe", dice: "1d12", type: "poison" },

  { id: "cure-wounds", name: "Cure Wounds", level: 1, for: ["cleric", "druid", "bard", "paladin", "ranger"], text: "Heal by touch", how: "heal", touch: true, target: "friend", dice: "2d8", more: "2d8", addAbility: true },
  { id: "healing-word", name: "Healing Word", level: 1, for: ["cleric", "bard", "druid"], text: "Heal from afar, and still act", how: "heal", quick: true, target: "friend", dice: "2d4", more: "2d4", addAbility: true },
  { id: "divine-smite", name: "Divine Smite", level: 1, for: ["paladin"], text: "Your next hit burns with light", how: "boon", quick: true, target: "self", dice: "2d8", more: "1d8", type: "radiant", effect: { name: "smiting", rounds: 1 } },
  { id: "hunters-mark", name: "Hunter's Mark", level: 1, for: ["ranger"], text: "+1d6 to every hit on one foe", how: "boon", quick: true, focus: true, target: "foe", dice: "1d6", type: "force", effect: { name: "marked" } },
  { id: "hex", name: "Hex", level: 1, for: ["warlock"], text: "+1d6 to every hit on one foe", how: "boon", quick: true, focus: true, target: "foe", dice: "1d6", type: "necrotic", effect: { name: "hexed" } },
  { id: "magic-missile", name: "Magic Missile", level: 1, for: ["wizard", "sorcerer"], text: "Three darts that never miss", how: "sure", target: "foe", dice: "1d4+1", rays: 3, moreRays: 1, type: "force" },
  { id: "guiding-bolt", name: "Guiding Bolt", level: 1, for: ["cleric"], text: "Big hit; the next attack is easier", how: "attack", target: "foe", dice: "4d6", more: "1d6", type: "radiant", effect: { name: "lit", rounds: 1 } },
  { id: "burning-hands", name: "Burning Hands", level: 1, for: ["wizard", "sorcerer"], text: "Fire over close foes", how: "save", save: "dex", half: true, touch: true, target: "foes", most: 3, dice: "3d6", more: "1d6", type: "fire" },
  { id: "thunderwave", name: "Thunderwave", level: 1, for: ["druid", "bard", "sorcerer", "wizard"], text: "A crash of sound close by", how: "save", save: "con", half: true, touch: true, target: "foes", most: 3, dice: "2d8", more: "1d8", type: "thunder" },
  { id: "bless", name: "Bless", level: 1, for: ["cleric", "paladin"], text: "+1d4 to attacks and saves for three", how: "boon", focus: true, target: "friends", most: 3, effect: { name: "blessed", rounds: MIN } },
  { id: "dissonant-whispers", name: "Dissonant Whispers", level: 1, for: ["bard"], text: "A song only they hear", how: "save", save: "wis", half: true, target: "foe", dice: "3d6", more: "1d6", type: "psychic" },
  { id: "faerie-fire", name: "Faerie Fire", level: 1, for: ["bard", "druid"], text: "Outlined foes are easier to hit", how: "save", save: "dex", focus: true, target: "foes", most: 4, effect: { name: "outlined", rounds: MIN } },
  { id: "entangle", name: "Entangle", level: 1, for: ["druid", "ranger"], text: "Roots hold them fast", how: "save", save: "str", focus: true, target: "foes", most: 4, effect: { name: "restrained", rounds: MIN, again: true } },
  { id: "sleep", name: "Sleep", level: 1, for: ["wizard", "sorcerer", "bard"], text: "They grow drowsy, then sleep", how: "save", save: "wis", focus: true, target: "foes", most: 2, effect: { name: "incapacitated", rounds: MIN, again: true } },
  { id: "chromatic-orb", name: "Chromatic Orb", level: 1, for: ["sorcerer", "wizard"], text: "A sphere of lightning", how: "attack", target: "foe", dice: "3d8", more: "1d8", type: "lightning" },
  { id: "ray-of-sickness", name: "Ray of Sickness", level: 1, for: ["sorcerer", "wizard"], text: "Hurts and poisons", how: "attack", target: "foe", dice: "2d8", more: "1d8", type: "poison", effect: { name: "poisoned", rounds: 1 } },
  { id: "inflict-wounds", name: "Inflict Wounds", level: 1, for: ["cleric"], text: "Rot by touch", how: "save", save: "con", half: true, touch: true, target: "foe", dice: "2d10", more: "1d10", type: "necrotic" },
  { id: "shield-of-faith", name: "Shield of Faith", level: 1, for: ["paladin", "cleric"], text: "+2 armor for one", how: "boon", quick: true, focus: true, target: "friend", effect: { name: "shielded", rounds: 100 } },
  { id: "bane", name: "Bane", level: 1, for: ["warlock", "cleric", "bard"], text: "-1d4 to their attacks and saves", how: "save", save: "cha", focus: true, target: "foes", most: 3, effect: { name: "baned", rounds: MIN } },
  { id: "mage-armor", name: "Mage Armor", level: 1, for: ["wizard", "sorcerer"], text: "Armor of 13 + Dexterity until you rest", how: "boon", target: "self", effect: { name: "mage-armored" } },

  { id: "scorching-ray", name: "Scorching Ray", level: 2, for: ["wizard", "sorcerer"], text: "Three rays of fire", how: "attack", target: "foe", dice: "2d6", rays: 3, moreRays: 1, type: "fire" },
  { id: "hold-person", name: "Hold Person", level: 2, for: ["cleric", "warlock", "bard", "druid", "sorcerer", "wizard"], text: "Freeze one person in place", how: "save", save: "wis", focus: true, target: "foe", effect: { name: "paralyzed", rounds: MIN, again: true } },
  { id: "shatter", name: "Shatter", level: 2, for: ["bard", "sorcerer", "wizard"], text: "A burst that breaks stone", how: "save", save: "con", half: true, target: "foes", most: 4, dice: "3d8", more: "1d8", type: "thunder" },
  { id: "moonbeam", name: "Moonbeam", level: 2, for: ["druid"], text: "A pillar of pale light", how: "save", save: "con", half: true, target: "foes", most: 2, dice: "2d10", more: "1d10", type: "radiant" },
  { id: "spiritual-weapon", name: "Spiritual Weapon", level: 2, for: ["cleric"], text: "A floating blade strikes, and you still act", how: "attack", quick: true, target: "foe", dice: "1d8", more: "1d8", addAbility: true, type: "force" },
  { id: "acid-arrow", name: "Acid Arrow", level: 2, for: ["wizard"], text: "An arrow of acid", how: "attack", target: "foe", dice: "4d4", more: "1d4", type: "acid" },
  { id: "blindness", name: "Blindness", level: 2, for: ["sorcerer", "wizard", "bard", "cleric"], text: "Take one foe's sight", how: "save", save: "con", target: "foe", effect: { name: "blinded", rounds: MIN, again: true } },
  { id: "lesser-restoration", name: "Lesser Restoration", level: 2, for: ["cleric", "paladin", "ranger", "druid", "bard"], text: "End blindness, poison or paralysis", how: "boon", quick: true, touch: true, target: "friend" },

  { id: "fireball", name: "Fireball", level: 3, for: ["wizard", "sorcerer"], text: "A huge burst of fire", how: "save", save: "dex", half: true, target: "foes", most: 6, dice: "8d6", more: "1d6", type: "fire" },
  { id: "lightning-bolt", name: "Lightning Bolt", level: 3, for: ["wizard", "sorcerer"], text: "Lightning through a line of foes", how: "save", save: "dex", half: true, target: "foes", most: 4, dice: "8d6", more: "1d6", type: "lightning" },
  { id: "call-lightning", name: "Call Lightning", level: 3, for: ["druid"], text: "Pull a bolt from the storm", how: "save", save: "dex", half: true, target: "foes", most: 2, dice: "3d10", more: "1d10", type: "lightning" },
  { id: "spirit-guardians", name: "Spirit Guardians", level: 3, for: ["cleric"], text: "Spirits tear at close foes", how: "save", save: "wis", half: true, touch: true, target: "foes", most: 5, dice: "3d8", more: "1d8", type: "radiant" },
  { id: "mass-healing-word", name: "Mass Healing Word", level: 3, for: ["cleric", "bard"], text: "Heal everyone, and still act", how: "heal", quick: true, target: "friends", most: 6, dice: "2d4", more: "1d4", addAbility: true },
  { id: "hypnotic-pattern", name: "Hypnotic Pattern", level: 3, for: ["warlock", "bard", "sorcerer", "wizard"], text: "Foes stand entranced", how: "save", save: "wis", focus: true, target: "foes", most: 5, effect: { name: "entranced", rounds: MIN } },
  { id: "vampiric-touch", name: "Vampiric Touch", level: 3, for: ["warlock", "wizard", "sorcerer"], text: "Drain health by touch", how: "attack", touch: true, target: "foe", dice: "3d6", more: "1d6", type: "necrotic", drains: true },
  { id: "fear", name: "Fear", level: 3, for: ["warlock", "bard", "sorcerer", "wizard"], text: "Foes see what they dread", how: "save", save: "wis", focus: true, target: "foes", most: 4, effect: { name: "frightened", rounds: MIN, again: true } },
  { id: "revivify", name: "Revivify", level: 3, for: ["cleric", "druid"], text: "Bring back the newly dead", how: "heal", touch: true, target: "friend" },
];
export const spellOf = (id?: string): Spell | undefined => SPELLS.find((s) => s.id === id);
/** A spell the storyteller or a player wrote by name. */
export const spellNamed = (name: string): Spell | undefined => { const want = name.toLowerCase().replace(/[^a-z]/g, ""); return SPELLS.find((s) => s.name.toLowerCase().replace(/[^a-z]/g, "") === want); };
