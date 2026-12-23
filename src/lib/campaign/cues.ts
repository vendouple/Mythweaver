import { EFFECT_KINDS, SFX_CUES } from "./stageCatalog";
import type { Campaign, DisplayEvent, SfxCue, StageEffectKind, StageFact, StageMark } from "./types";

/**
 * What makes the stage move. Effects come from three places: marks the
 * storyteller puts inside a sentence, an effect tied to a whole passage, and
 * facts, which are what really happened to somebody. Pure functions, shared by
 * the server, which decides, and the TV, which performs.
 */

/** Effects one answer may ask for, so they stay special. Facts are not counted. */
export const EFFECTS_PER_ANSWER = 3;

/** How much of a text has been read, counted without spaces and markdown, so it holds however the text is split up. */
export const lettersIn = (text: string) => text.replace(/[\s*`]/g, "").length;

/** Where in `plain` the letter numbered `at` stands. */
export function charAtLetter(plain: string, at: number): number {
  let seen = 0;
  for (let i = 0; i < plain.length; i++) {
    if (seen >= at) return i;
    if (!/[\s*`]/.test(plain[i])) seen += 1;
  }
  return plain.length;
}

const MARK = /\s*\[\[([^\]]*)\]\]/g;

/** Takes `[[door-slam]]` marks out of a text and remembers where they stood. */
export function takeMarks(raw: string): { text: string; marks: StageMark[] } {
  const marks: StageMark[] = [];
  let text = "", from = 0;
  for (const found of raw.matchAll(MARK)) {
    text += raw.slice(from, found.index);
    from = found.index + found[0].length;
    // A mark between two words must not join them.
    if (/\S$/.test(text) && /^[\p{L}\p{N}]/u.test(raw.slice(from))) text += " ";
    const name = found[1].trim().toLowerCase(), at = lettersIn(text);
    if ((EFFECT_KINDS as readonly string[]).includes(name)) marks.push({ at, visual: name as StageEffectKind });
    else if ((SFX_CUES as readonly string[]).includes(name)) marks.push({ at, cue: name as SfxCue });
  }
  return { text: (text + raw.slice(from)).trim(), marks };
}

export function normalizeMarks(raw: unknown): StageMark[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const marks = raw.flatMap((m): StageMark[] => {
    if (!m || typeof m !== "object" || !Number.isFinite(m.at) || m.at < 0) return [];
    if ((EFFECT_KINDS as readonly unknown[]).includes(m.visual)) return [{ at: m.at, visual: m.visual }];
    return (SFX_CUES as readonly unknown[]).includes(m.cue) ? [{ at: m.at, cue: m.cue }] : [];
  }).slice(0, 4);
  return marks.length ? marks : undefined;
}
export function normalizeFacts(raw: unknown): StageFact[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const facts = raw.flatMap((f): StageFact[] =>
    f && typeof f === "object" && typeof f.id === "string" && ["hit", "miss", "heal", "down", "rise"].includes(f.kind)
      ? [{ kind: f.kind, id: f.id, at: Number.isFinite(f.at) ? Math.max(0, f.at) : 0, share: Number.isFinite(f.share) ? Math.max(0, Math.min(1, f.share)) : 0, ...(Number.isFinite(f.from) ? { from: f.from } : {}) }] : []).slice(0, 6);
  return facts.length ? facts : undefined;
}

/** One effect for each passage and a few for each answer. A mark is the more exact wish, so it wins. */
export function rationEffects<T extends { marks?: StageMark[]; effect?: unknown }>(beats: T[], most = EFFECTS_PER_ANSWER): T[] {
  let left = most;
  return beats.map((beat) => {
    const marks = beat.marks?.slice(0, 1);
    if (!marks?.length && !beat.effect) return beat;
    if (left <= 0) return { ...beat, marks: undefined, effect: undefined };
    left -= 1;
    return marks?.length ? { ...beat, marks, effect: undefined } : beat;
  });
}

/** Hands marks and facts to the pieces a passage was split into. */
export function spreadCues(event: Pick<DisplayEvent, "marks" | "facts">, parts: DisplayEvent[]): DisplayEvent[] {
  if (!event.marks?.length && !event.facts?.length) return parts;
  let from = 0;
  return parts.map((part, index) => {
    const start = from, end = from += lettersIn(part.content || ""), last = index === parts.length - 1;
    const mine = <T extends { at: number }>(items: T[] | undefined) => {
      const here = items?.filter((item) => item.at >= start && (item.at < end || last)).map((item) => ({ ...item, at: Math.min(item.at - start, end - start) }));
      return here?.length ? here : undefined;
    };
    return { ...part, marks: mine(event.marks), facts: mine(event.facts) };
  });
}

export type Vitals = Map<string, { hp: number; max: number; up: boolean }>;

export function vitalsOf(campaign: Pick<Campaign, "players" | "storyCharacters">): Vitals {
  const vitals: Vitals = new Map();
  for (const one of [...campaign.players, ...campaign.storyCharacters]) {
    const hp = one.stats?.find((s) => s.name.toUpperCase() === "HP");
    if (hp && Number.isFinite(hp.value)) vitals.set(one.id, { hp: hp.value, max: Math.max(1, hp.maxValue || hp.value), up: one.canAct !== false && hp.value > 0 });
  }
  return vitals;
}

/** What happened to whom, read off the health of everyone at the table. */
export function factsBetween(before: Vitals, after: Vitals): Array<Omit<StageFact, "at">> {
  const facts: Array<Omit<StageFact, "at">> = [];
  for (const [id, now] of after) {
    const was = before.get(id);
    if (!was) continue;
    const share = Math.min(1, Math.abs(now.hp - was.hp) / now.max);
    const from = was.hp;
    if (was.up && !now.up) facts.push({ kind: "down", id, share, from });
    else if (!was.up && now.up) facts.push({ kind: "rise", id, share, from });
    else if (now.hp < was.hp) facts.push({ kind: "hit", id, share, from });
    else if (now.hp > was.hp) facts.push({ kind: "heal", id, share, from });
  }
  return facts;
}

const HARM = /\b(hits?|strikes?|slash\w*|cuts?|bites?|stabs?|pierc\w+|slams?|smash\w*|crash\w*|tears?|rips?|burn\w*|wound\w*|blood|bleeds?|falls?|collaps\w+|drops?|crumpl\w+|staggers?|sears?|punch\w*|claws?|sinks? into|catches)\b/i;
const MEND = /\b(heal\w*|mend\w*|warmth|knit\w*|clos\w+|recover\w*|restor\w+|breath\w*|bandag\w+|rises?|stands?|wakes?|potion)\b/i;
const plainOf = (text: string) => text.replace(/[*`]/g, "");

/** Puts each fact on the passage that tells it, at the word where it lands. */
export function placeFacts(events: DisplayEvent[], facts: Array<Omit<StageFact, "at">>, campaign: Pick<Campaign, "players" | "storyCharacters">) {
  const told = events.filter((e) => (e.type === "narration" || e.type === "dialogue") && e.content);
  if (!told.length) return;
  for (const fact of facts) {
    const words = fact.kind === "heal" || fact.kind === "rise" ? MEND : HARM;
    const name = [...campaign.storyCharacters].find((c) => c.id === fact.id)?.name.toLowerCase();
    const score = (event: DisplayEvent) => {
      const text = plainOf(event.content!);
      return (event.about?.includes(fact.id) || (name && text.toLowerCase().includes(name)) ? 2 : 0) + (words.test(text) ? 1 : 0);
    };
    const best = told.reduce((a, b) => (score(b) > score(a) ? b : a), told[0]);
    const text = plainOf(best.content!), word = text.search(words);
    best.facts = [...(best.facts || []), { ...fact, at: word < 0 ? Math.round(lettersIn(text) * 0.45) : lettersIn(text.slice(0, word)) }].slice(0, 6);
  }
}

export type Layer = { cue: SfxCue; gain?: number; /** Milliseconds after the effect starts. */ after?: number; /** Which way it is heard from: 0 left, 1 right. */ x?: number };
/** What one effect looks and sounds like. */
export type Strike = { visual?: StageEffectKind; layers: Layer[]; strength: number; /** Who it happens to. */ who?: string };

/** What each effect sounds like when nobody chose sounds for it. */
export function soundsOf(kind: StageEffectKind, strength: number, machines: boolean): Layer[] {
  switch (kind) {
    case "shake": return [{ cue: "rumble" }];
    case "flash": return [{ cue: "flash" }];
    case "darkness": return [...(machines ? [{ cue: "light-flicker" as const }, { cue: "power-down" as const, gain: 0.8, after: 900 }] : [{ cue: "wind-gust" as const, gain: 0.7 }]), { cue: "darkness", after: 1500 }];
    case "heartbeat": return [{ cue: "heartbeat" }];
    case "shockwave": return [{ cue: "explosion" }, { cue: "debris", gain: 0.7, after: 420 }];
    case "heal": return [{ cue: "heal" }];
    case "glitch": return [{ cue: "glitch" }, { cue: "radio-static", gain: 0.6, after: 250 }];
    case "spotlight": return [{ cue: "reveal" }];
    // The further away, the fainter the light and the later the thunder.
    case "lightning": return [{ cue: "thunder", after: Math.round((1 - Math.min(1, strength)) * 2600) }];
    case "hit": return [{ cue: "blunt-hit" }];
    case "fire": return [{ cue: "magic-fire" }, { cue: "fire-burst", gain: 0.6, after: 350 }];
    case "frost": return [{ cue: "magic-ice" }, { cue: "ice-crack", gain: 0.8, after: 1100 }];
    case "poison": return [{ cue: "magic-poison" }];
    case "holy": return [{ cue: "magic-holy" }];
    case "shadow": return [{ cue: "magic-dark" }];
    case "whispers": return [{ cue: "whisper", x: 0.05 }, { cue: "whisper", gain: 0.7, after: 2100, x: 0.95 }];
    case "timestop": return [{ cue: "time-hold" }, { cue: "clock-tick", gain: 0.8, after: 1100 }, { cue: "clock-tick", gain: 0.6, after: 2600 }];
    default: return [];
  }
}

/** How long, and how far, music and surroundings step back for an effect: [milliseconds, how much is left]. */
export const HUSH: Partial<Record<StageEffectKind, [number, number]>> = {
  darkness: [5200, 0.35], heartbeat: [5000, 0.12], shockwave: [2200, 0.3], timestop: [4200, 0.08], whispers: [5200, 0.4], shadow: [4500, 0.5],
};

const ELEMENTS: Array<[StageEffectKind, SfxCue, RegExp]> = [
  // Spells whose names say little about what they look like, or say the wrong thing.
  ["holy", "magic-holy", /\b(sacred flame|guiding bolt|moonbeam|starry wisp|spirit guardians|spiritual weapon|divine smite)\b/i],
  ["shadow", "magic-dark", /\b(chill touch|inflict wounds|vampiric touch|eldritch blast)\b/i],
  ["lightning", "magic-lightning", /\b(shocking grasp|chromatic orb|magic missile)\b/i],
  ["poison", "magic-poison", /\b(ray of sickness)\b/i],
  ["fire", "magic-fire", /\b(fire\w*|flam\w+|burn\w*|scorch\w*|ember\w*|blaz\w+|sear\w*|inferno)\b/i],
  ["frost", "magic-ice", /\b(ice|icy|frost\w*|freez\w+|frozen|chill\w*)\b/i],
  ["lightning", "magic-lightning", /\b(lightning|electr\w+|thunderbolt)\b/i],
  ["poison", "magic-poison", /\b(poison\w*|venom\w*|toxic|acid\w*)\b/i],
  ["holy", "magic-holy", /\b(holy|radiant|divine|sacred)\b/i],
  ["shadow", "magic-dark", /\b(necrotic|shadow magic|wither\w*|life-drain\w*|curse\w*)\b/i],
];
const BLOWS: Array<[SfxCue, RegExp]> = [
  ["explosion", /\b(thunderwave|shatter)\b/i],
  ["gunshot", /\b(bullets?|guns?|gunshots?|pistols?|rifles?|revolvers?|shoots?|shots?)\b/i],
  ["arrow", /\b(arrows?|crossbow|bowstring)\b/i],
  ["laser", /\b(lasers?|blasters?|plasma)\b/i],
  ["punch", /\b(punch\w*|fists?|kicks?|knuckles)\b/i],
  ["blade-hit", /\b(swords?|blades?|slash\w*|cuts?|kni(?:fe|ves)|daggers?|axes?|claws?|stabs?|spears?|teeth|bites?)\b/i],
  ["armor-hit", /\b(armou?r|shields?|plate|mail|helmets?)\b/i],
];

/** What a fact looks and sounds like. The words of its passage say what kind of blow it was. */
export function strikeOf(fact: StageFact, text: string): Strike {
  const words = plainOf(text), element = ELEMENTS.find(([, , pattern]) => pattern.test(words));
  const strength = Math.min(1, 0.35 + fact.share * 1.3), blow = BLOWS.find(([, pattern]) => pattern.test(words))?.[0] ?? "blunt-hit";
  switch (fact.kind) {
    case "miss": return { layers: [{ cue: "miss-whoosh", gain: 0.8 }], strength: 0.4, who: fact.id };
    case "heal": return { visual: "heal", layers: [{ cue: "heal" }], strength, who: fact.id };
    case "rise": return { visual: "holy", layers: [{ cue: "heal" }, { cue: "breathing-heavy", gain: 0.6, after: 700 }], strength: 0.6, who: fact.id };
    case "down": return { visual: "heartbeat", layers: [{ cue: element?.[1] ?? blow }, { cue: "body-fall", after: 420 }, { cue: "heartbeat", after: 1100 }], strength: 0.9, who: fact.id };
    default: return { visual: element && element[0] !== "lightning" ? element[0] : "hit", layers: [{ cue: element?.[1] ?? blow }], strength, who: fact.id };
  }
}
