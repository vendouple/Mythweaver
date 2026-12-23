import { ABILITIES } from "@/lib/rules/classes";
import { CONDITIONS } from "@/lib/rules/spells";
import type { Attack, Player } from "./types";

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
const WEAPONS: Array<[RegExp, string, boolean?]> = [
  [/\b(great\s?(sword|axe|club)|two-handed \w+|halberd|maul|chainsaw|glaive)\b/i, "1d12"],
  [/\b(rifle|longbow|crossbow|carbine|shotgun|blaster rifle|launcher|cannon|harpoon gun)\b/i, "1d10", true],
  [/\b(pistol|gun|revolver|handgun|sidearm|bow|sling|blaster|laser|phaser|taser|throwing \w+|javelins?)\b/i, "1d8", true],
  [/\b(\w*sword|\w*blade|axe|hatchet|mace|war\s?hammer|hammer|spear|trident|katana|rapier|sabre|saber|cutlass|machete|bat|club|pipe|wrench|crowbar|scythe|flail|whip|pickaxe|harpoon|cleaver)\b/i, "1d8"],
  [/\b(knife|dagger|shiv|scalpel|staff|quarterstaff|cane|baton|claws|stiletto|brass knuckles)\b/i, "1d6"],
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

const UNARMED: Attack = { name: "Bare hands", damage: "1d4" };

/** What this hero can hit with: what the storyteller set down, else what is in their hands. */
export function weaponsOf(player: Pick<Player, "inventory" | "attacks">): Attack[] {
  if (player.attacks?.length) return player.attacks;
  const found = player.inventory.flatMap((entry): Attack[] => {
    const { name } = splitEntry(entry);
    if (NOT_A_WEAPON.test(name)) return [];
    const kind = WEAPONS.find(([pattern]) => pattern.test(name));
    return kind ? [{ name: name.slice(0, 48), damage: kind[1], ...(kind[2] ? { ranged: true } : {}) }] : [];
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
