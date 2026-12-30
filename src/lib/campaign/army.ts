import type { Attack, Campaign, PlayerStat, StoryCharacter } from "./types";

/**
 * Big crowds are not one creature. When the storyteller pools an army into a
 * single card, the app sorts it into units, each with its own card, picture,
 * weapons and place in the turn order.
 */

/** From this many heads on, one card is too few. */
export const ARMY_SIZE = 30;
/** A crowd is drawn as dots: one each up to this many, then each dot is an equal share. */
export const CROWD_DOTS = 10;

type Unit = { key: string; share: number; looks: string; weapons: (attacks: Attack[]) => Attack[] };
const close = (attacks: Attack[]) => { const near = attacks.filter((a) => !a.ranged); return near.length ? near : attacks; };
const far = (attacks: Attack[]) => attacks.filter((a) => a.ranged);
// The names end in s, so a unit "hits" or "hit" the way any other pack does.
const FRONT: Unit = { key: "front ranks", share: 8, looks: "The front ranks, shoulder to shoulder and closest to the enemy", weapons: close };
const SHOTS: Unit = { key: "sharpshooters", share: 4, looks: "The sharpshooters, spread out behind cover with their ranged weapons raised", weapons: far };
const FLANK: Unit = { key: "flankers", share: 4, looks: "The flankers, light and quick, circling to the side", weapons: close };
const REAR: Unit = { key: "reserves", share: 4, looks: "The reserves, waiting at the back in formation", weapons: (attacks) => attacks };

export const isCrowd = (npc: Pick<StoryCharacter, "isGroup" | "count">) => !!npc.isGroup || (npc.count !== undefined && npc.count !== 1);
const hpOf = (stats?: PlayerStat[]) => stats?.find((s) => s.name.toUpperCase() === "HP");

/** Cut a whole number into shares that add up to it again. */
function shareOut(total: number, shares: number[]): number[] {
  const sum = shares.reduce((a, b) => a + b, 0), parts = shares.map((s) => Math.floor((total * s) / sum));
  for (let rest = total - parts.reduce((a, b) => a + b, 0), i = 0; rest > 0; rest--, i = (i + 1) % parts.length) parts[i]++;
  return parts;
}

/**
 * Sort one pooled army into units. The army keeps its card as the front ranks,
 * so everything that already points at it still does; the others are new. Heads
 * and health add up to what they were. Anything else comes back unchanged.
 */
export function splitArmy(campaign: Campaign, army: StoryCharacter): StoryCharacter[] {
  const size = army.maxCount ?? army.count ?? 0, now = army.count ?? size, hp = hpOf(army.stats), attacks = army.attacks || [];
  if (!isCrowd(army) || army.unitOf || size < ARMY_SIZE || !hp || !attacks.length) return [army];
  const kinds = [FRONT, ...(far(attacks).length ? [SHOTS] : []), FLANK, REAR].slice(0, size >= 80 ? 4 : size >= 50 ? 3 : 2);
  if (now < kinds.length || hp.value < kinds.length) return [army];
  const shares = kinds.map((k) => k.share), sizes = shareOut(size, shares), heads = shareOut(now, shares), most = shareOut(Math.max(hp.maxValue, hp.value), shares), health = shareOut(hp.value, shares);
  const name = army.name, base = `${name}${/s$/i.test(name) ? "’" : "’s"}`, about = army.description;
  const units = kinds.map((kind, i): StoryCharacter => {
    const one: StoryCharacter = i ? { ...army, id: `${army.id}-${kind.key.replace(/\s/g, "-")}`, portraitUrl: undefined, plan: undefined } : army;
    return Object.assign(one, {
      name: `${base} ${kind.key}`, description: `${kind.looks}. ${about}`.trim(), unitOf: army.id, isGroup: true, maxCount: sizes[i], count: heads[i],
      attacks: kind.weapons(attacks).map((a) => ({ ...a })),
      stats: (army.stats || []).map((s) => (s.name.toUpperCase() === "HP" ? { ...s, value: health[i], maxValue: most[i] } : { ...s })),
    });
  });
  campaign.storyCharacters.push(...units.slice(1));
  return units;
}

/** How full each of a crowd's dots is, 0 to 1. A hundred people are ten dots of ten. */
export function crowdDots(count: number, maxCount: number): number[] {
  const most = Math.max(1, maxCount), dots = Math.min(CROWD_DOTS, most), full = (Math.max(0, Math.min(count, most)) / most) * dots;
  return Array.from({ length: dots }, (_, i) => Math.max(0, Math.min(1, full - i)));
}

/** What a painter should draw: one face, or a whole crowd. */
export function portraitPrompt(npc: Pick<StoryCharacter, "description" | "isGroup" | "count">, elsewhere: string): string {
  const looks = (npc.description || "").trim(), known = looks.length >= 20;
  if (isCrowd(npc)) return `Group portrait of several people together, a tight crowd filling the frame, no single hero: ${known ? looks : `a nameless band from ${elsewhere}`}. Cinematic lighting, dramatic atmosphere.`;
  return `Close-up character portrait${known ? `: ${looks}` : ` of a mysterious figure from ${elsewhere}`}. Cinematic lighting, detailed face, dramatic atmosphere.`;
}
