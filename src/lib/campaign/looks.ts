import type { DisplayEvent, Player, StoryCharacter } from "./types";
import { effectsOn } from "@/lib/rules/checks";
import { EFFECT_LABELS, type EffectName } from "@/lib/rules/spells";
import { isJustANumber, seatOutcome } from "./seats";

/** What state somebody is in, as the table can see it: the light around their portrait and the word beside it. */

export type LookKind = "stunned" | "rage" | "burning" | "frozen" | "poison" | "cursed" | "guarded" | "blessed" | "hidden" | "hurt" | "streak";
export type Look = { kind: LookKind; label: string };

/** In order of importance: the first one lights the portrait. */
const WORDS: Array<[LookKind, RegExp]> = [
  ["stunned", /\b(stun|paraly[sz]|petrif|unconscious|asleep|sleeping|knocked out|dazed|incapacitat|entranced|held fast|restrain|bound|trapped)/i],
  ["rage", /\b(rag(e|es|ing)|berserk|frenz|rampag|enrag|unleash|overdrive|ultimate|awakened|transformed|empowered|supercharged|powered up)/i],
  ["burning", /\b(burn|on fire|ablaze|aflame|scorch)/i],
  ["frozen", /\b(froz|freez|frostbit|chilled|iced)/i],
  ["poison", /\b(poison|venom|toxic|infect|sick|diseas)/i],
  ["cursed", /\b(curs|hex|doom|haunt|corrupt|possess|frighten|terrif|baned|marked|hunted)/i],
  ["guarded", /\b(shield|ward|barrier|protected|armou?red|braced)/i],
  ["blessed", /\b(bless|inspir|hasted|haste|heroic|glowing|radiant|focused)/i],
  ["hidden", /\b(invisib|hidden|cloaked|unseen|stealth)/i],
];
const BY_EFFECT: Partial<Record<EffectName, LookKind>> = {
  stunned: "stunned", paralyzed: "stunned", unconscious: "stunned", incapacitated: "stunned", entranced: "stunned", restrained: "stunned",
  raging: "rage", smiting: "rage", poisoned: "poison", frightened: "cursed", hexed: "cursed", baned: "cursed", marked: "cursed",
  shielded: "guarded", "mage-armored": "guarded", blessed: "blessed", inspired: "blessed",
};
/** A run this long is worth showing. */
export const STREAK = 3;

type Someone = Pick<Player | StoryCharacter, "stats" | "conditions" | "effects" | "canAct">;

/** Everything visible about somebody's state, most telling first. `run` is how many rolls in a row went well. */
export function looksOf(one: Someone, run = 0): Look[] {
  const hp = one.stats?.find((s) => s.name.toUpperCase() === "HP"), share = hp ? hp.value / Math.max(1, hp.maxValue) : 1;
  if (hp && hp.value <= 0) return [];
  const found: Look[] = [];
  const add = (kind: LookKind, label: string) => { if (!found.some((l) => l.label.toLowerCase() === label.toLowerCase())) found.push({ kind, label }); };
  const conditions = (one.conditions || []).filter((c) => !/\b(dead|downed|dying)\b/i.test(c));
  for (const effect of effectsOn(one)) { const kind = BY_EFFECT[effect.name]; if (kind) add(kind, EFFECT_LABELS[effect.name]); }
  for (const words of conditions) {
    const kind = WORDS.find(([, test]) => test.test(words))?.[0];
    // The same condition may already stand there under the rule book's name.
    if (kind && !found.some((l) => l.kind === kind)) add(kind, words.trim().replace(/^./, (c) => c.toUpperCase()).slice(0, 24));
  }
  if (one.canAct === false && !found.some((l) => l.kind === "stunned")) add("stunned", "Can’t act");
  if (share <= 0.25) add("hurt", "Badly hurt");
  if (run >= STREAK) add("streak", `${run} in a row`);
  const rank: LookKind[] = [...WORDS.map(([kind]) => kind).slice(0, 2), "hurt", ...WORDS.map(([kind]) => kind).slice(2), "streak"];
  return found.sort((a, b) => rank.indexOf(a.kind) - rank.indexOf(b.kind));
}

/** Rolls that went well in a row, per hero, counting only dice the table has already seen. A partial success neither helps nor hurts. */
export function streaksOf(events: DisplayEvent[], unseen: ReadonlySet<string> = new Set()): Map<string, number> {
  const runs = new Map<string, number>();
  for (const event of events) {
    const outcome = event.type === "dice" && event.playerId && !event.dice?.isNpc && !unseen.has(event.id) && !isJustANumber(event.dice?.reason) ? seatOutcome(event.dice?.outcome) : undefined;
    if (outcome === "success") runs.set(event.playerId!, (runs.get(event.playerId!) || 0) + 1);
    else if (outcome === "failure") runs.set(event.playerId!, 0);
  }
  return runs;
}
