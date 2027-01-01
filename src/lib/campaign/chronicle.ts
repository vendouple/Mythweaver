import { createId } from "@/lib/utils/ids";
import type { TomeEntry } from "./tome";
import type { Campaign, Chapter } from "./types";

/**
 * Long memory. A summary that is rewritten every time slowly forgets, so each
 * stretch of the saga is also kept as it was first summed up. Only the chapters
 * that touch the present scene go back to the storyteller; the rest wait here,
 * and every word the table saw stays searchable in the Tome.
 */

const MOST_CHAPTERS = 120;
const COMMON = new Set("about after again against all also and another are asks back been before being but came can could does down each even every from gets have hear here hero him his her into its just like look looks made make more most move much must near now off once one only onto other our out over own party player says she some still take takes than that the their them then there they this through tell time toward try turn under until use very was way were what when where which while who will with would you your".split(" "));

/** The words that could tie one scene to another. */
export function keywords(text: string): string[] {
  return [...new Set((text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).filter((w) => !COMMON.has(w)))];
}

export function normalizeChronicle(raw: unknown): Chapter[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const chapters = raw.flatMap((c): Chapter[] => (c && typeof c.id === "string" && typeof c.text === "string" && c.text.trim()
    ? [{ id: c.id, title: String(c.title || "").slice(0, 80), text: c.text.slice(0, 1_200), names: Array.isArray(c.names) ? c.names.map(String).slice(0, 16) : [], createdAt: String(c.createdAt || "") }] : []));
  return chapters.length ? chapters.slice(-MOST_CHAPTERS) : undefined;
}

/** Add what one sweep folded away. Returns nothing when the model gave nothing usable. */
export function chapterFrom(raw: unknown): Chapter | undefined {
  const c = raw as { title?: unknown; text?: unknown; names?: unknown } | undefined;
  if (!c || typeof c !== "object" || typeof c.text !== "string" || !c.text.trim()) return undefined;
  return normalizeChronicle([{ id: createId("chapter"), title: c.title, text: c.text.trim(), names: c.names, createdAt: new Date().toISOString() }])?.[0];
}

/** Older chapters that touch what is going on now, in the order they happened. */
export function relevantChapters(campaign: Campaign, now: string, most = 4): Chapter[] {
  const wanted = new Set(keywords(now)), chapters = campaign.chronicle || [];
  if (!wanted.size) return [];
  const scored = chapters.map((c, at) => {
    const names = new Set(keywords(c.names.join(" ")));
    return { c, at, score: keywords(`${c.title} ${c.text} ${c.names.join(" ")}`).reduce((sum, w) => sum + (wanted.has(w) ? (names.has(w) ? 3 : 1) : 0), 0) };
  }).filter((s) => s.score >= 3);
  return scored.sort((a, b) => b.score - a.score || b.at - a.at).slice(0, most).sort((a, b) => a.at - b.at).map((s) => s.c);
}

/** Look something up in everything that has happened. Only what the table saw, plus the DM's own records. */
export function recall(campaign: Campaign, tome: TomeEntry[], query: string, locationId?: string) {
  const words = keywords(query), score = (text: string) => { const has = new Set(keywords(text)); return words.reduce((n, w) => n + (has.has(w) ? 1 : 0), 0); };
  const best = <T,>(list: T[], text: (one: T) => string, most: number) => list.map((one, at) => ({ one, at, n: score(text(one)) })).filter((s) => s.n > 0)
    .sort((a, b) => b.n - a.n || b.at - a.at).slice(0, most).sort((a, b) => a.at - b.at).map((s) => s.one);
  const told = tome.filter((e) => e.content && (e.type === "narration" || e.type === "dialogue" || e.type === "playerAction") && (!locationId || e.locationId === locationId));
  return {
    moments: best(told, (e) => `${e.speaker || ""} ${e.content} ${e.locationName || ""}`, 10).map((e) => ({ who: e.speaker, text: e.content!.slice(0, 400), ...(e.locationName ? { at: e.locationName } : {}) })),
    chapters: best(campaign.chronicle || [], (c) => `${c.title} ${c.text} ${c.names.join(" ")}`, 4).map(({ title, text }) => ({ title, text })),
    people: best(campaign.storyCharacters, (c) => `${c.name} ${c.description}`, 4).map(({ id, name, description, status, conditions, locationId: at, inventory, abilities, stats, ally }) => ({ id, name, description, status, conditions, locationId: at, inventory, abilities, stats, ally })),
    places: best((campaign.locations || []).filter((l) => !locationId || l.id === locationId), (l) => `${l.id} ${l.name} ${l.description || ""}`, 3).map(({ id, name, description, objects, exits, hazards, connections, lastSeen }) => ({ id, name, description, objects, exits, hazards, connections, lastSeen })),
  };
}
