import { ABILITIES } from "@/lib/rules/classes";
import { CONDITIONS } from "@/lib/rules/spells";
import type { Attack, FoePhase, Player } from "./types";

/** What a hero carries, read as things to fight with. Pure, shared by server and phones. */

/** "Rope: twenty metres" or "Rope (twenty metres)" as a name and what is said about it. */
export function splitEntry(entry: string): { name: string; detail?: string } {
  const colon = entry.indexOf(":");
  if (colon > 0 && colon <= 48) {
    const detail = entry.slice(colon + 1).trim();
    if (detail) return { name: entry.slice(0, colon).trim(), detail };
  }
  const paren = entry.match(/^(.{3,}?)\s*\((.+)\)\s*$/);
  if (paren) return { name: paren[1].trim(), detail: paren[2].trim() };
  return { name: entry.trim() };
}

const NOT_A_WEAPON = /\b(ammo|ammunition|bullets?|shells|magazines?|arrows|bolts|quiver|sheath|scabbard|holster|oil|whetstone|permit|licen[cs]e|manual|parts?|kit)\b/i;
const WEAPONS: Array<[RegExp, string, string, boolean?]> = [
  [/\b(rocket launcher|grenade launcher|missile launcher|launcher|cannon|railgun)\b/i, "3d8", "explosive", true],
  [/\b(shotgun)\b/i, "2d6", "piercing", true],
  [/\b(great\s?club|maul)\b/i, "1d12", "bludgeoning"],
  [/\b(great\s?(sword|axe)|two-handed \w+|halberd|chainsaw|glaive)\b/i, "1d12", "slashing"],
  [/\b(blaster rifle|laser rifle|plasma \w+)\b/i, "1d10", "energy", true],
  [/\b(rifle|longbow|crossbow|carbine|harpoon gun)\b/i, "1d10", "piercing", true],
  [/\b(blaster|laser|phaser|taser)\b/i, "1d8", "energy", true],
  [/\b(sling)\b/i, "1d8", "bludgeoning", true],
  [/\b(pistol|gun|revolver|handgun|sidearm|bow|throwing \w+|javelins?)\b/i, "1d8", "piercing", true],
  [/\b(wand)\b/i, "1d8", "magic", true],
  [/\b(mace|war\s?hammer|hammer|bat|club|pipe|wrench|crowbar|flail)\b/i, "1d8", "bludgeoning"],
  [/\b(spear|trident|rapier|harpoon|pickaxe)\b/i, "1d8", "piercing"],
  [/\b(\w*sword|\w*blade|axe|hatchet|katana|sabre|saber|cutlass|machete|scythe|whip|cleaver)\b/i, "1d8", "slashing"],
  [/\b(staff|quarterstaff|cane|baton|brass knuckles)\b/i, "1d6", "bludgeoning"],
  [/\b(knife|dagger|shiv|scalpel|claws|stiletto)\b/i, "1d6", "piercing"],
  [/\b(torch)\b/i, "1d4", "fire"],
];

const DAMAGE = /^(\d{0,2})d(\d{1,3})([+-]\d{1,3})?$/i;
export const isDamage = (text: unknown): text is string => {
  const m = typeof text === "string" ? text.replace(/\s+/g, "").match(DAMAGE) : null;
  return !!m && Number(m[1] || 1) >= 1 && Number(m[1] || 1) <= 20 && Number(m[2]) >= 2 && Number(m[2]) <= 100;
};

export function normalizeAttacks(raw: unknown): Attack[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const attacks = raw.flatMap((a): Attack[] => {
    if (!a || typeof a !== "object" || typeof a.name !== "string" || !a.name.trim() || !isDamage(a.damage)) return [];
    const toHit = Number(a.toHit);
    return [{
      name: a.name.trim().slice(0, 48), damage: a.damage.replace(/\s+/g, ""),
      ...(Number.isFinite(toHit) && toHit ? { toHit: Math.max(-5, Math.min(15, Math.round(toHit))) } : {}),
      ...(a.ranged === true ? { ranged: true } : {}),
      ...(typeof a.type === "string" && a.type.trim() ? { type: a.type.trim().toLowerCase().slice(0, 24) } : {}),
      // Only given, and only used, in full D&D.
      ...(ABILITIES.includes(a.save) && Number(a.dc) > 0 ? { save: a.save } : {}),
      ...(Number(a.dc) > 0 ? { dc: Math.max(8, Math.min(20, Math.round(Number(a.dc)))) } : {}),
      ...((CONDITIONS as readonly string[]).includes(a.condition) ? { condition: a.condition } : {}),
    }];
  }).slice(0, 6);
  return attacks.length ? attacks : undefined;
}

/** Words for kinds of harm, as given. */
export const harmWords = (list: unknown) => (Array.isArray(list) && list.length ? list.map((w) => String(w).toLowerCase().slice(0, 24)).slice(0, 8) : undefined);

/** How a boss changes, most health first. */
export function normalizePhases(raw: unknown): FoePhase[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const phases = raw.flatMap((p): FoePhase[] => {
    const at = Math.round(Number(p?.at)), defense = Number(p?.defense), attacks = normalizeAttacks(p?.attacks);
    if (!p || typeof p !== "object" || !(at >= 1 && at <= 99) || typeof p.name !== "string" || !p.name.trim()) return [];
    return [{ at, name: p.name.replace(/\s+/g, " ").trim().slice(0, 90), ...(defense > 0 ? { defense: Math.max(5, Math.min(25, Math.round(defense))) } : {}), ...(attacks ? { attacks } : {}),
      // An empty list is meaningful here: the old weakness or armour is gone.
      ...Object.fromEntries((["resists", "weak", "immune"] as const).filter((k) => Array.isArray(p[k])).map((k) => [k, harmWords(p[k]) || []])) }];
  }).sort((a, b) => b.at - a.at).slice(0, 4);
  return phases.length ? phases : undefined;
}

const UNARMED: Attack = { name: "Bare hands", damage: "1d4", type: "bludgeoning" };

/** What this hero can hit with: what the storyteller set down, else what is in their hands. */
export function weaponsOf(player: Pick<Player, "inventory" | "attacks">): Attack[] {
  if (player.attacks?.length) return player.attacks.some((a) => a.name === UNARMED.name) ? player.attacks : [...player.attacks, UNARMED];
  const found = player.inventory.flatMap((entry): Attack[] => {
    const { name } = splitEntry(entry);
    if (NOT_A_WEAPON.test(name)) return [];
    const kind = WEAPONS.find(([pattern]) => pattern.test(name));
    return kind ? [{ name: name.slice(0, 48), damage: kind[1], type: kind[2], ...(kind[3] ? { ranged: true } : {}) }] : [];
  });
  return [...found.slice(0, 4), UNARMED];
}

const MENDS = /\b(heal\w*|med-?kit|medicine|first[- ]aid|bandages?|stim\w*|salve|poultice)\b/i;
/** Entries in the inventory that mend somebody. */
export const remediesOf = (player: Pick<Player, "inventory">) => player.inventory.filter((entry) => MENDS.test(splitEntry(entry).name));

/** One fewer of something: "Bandage x3" becomes "Bandage x2", and the last one is gone. */
export function spend(inventory: string[], entry: string): string[] {
  const at = inventory.indexOf(entry);
  if (at < 0) return inventory;
  const less = entry.replace(/(?:[x×]\s*(\d+)|(\d+)\s*[x×]|\((\d+)\))/i, (all, a, b, c) => all.replace(/\d+/, String(Number(a ?? b ?? c) - 1)));
  const left = Number(less.match(/(?:[x×]\s*(\d+)|(\d+)\s*[x×]|\((\d+)\))/i)?.slice(1).find(Boolean) ?? 0);
  return left > 0 ? inventory.map((item, i) => (i === at ? less : item)) : inventory.filter((_, i) => i !== at);
}
