import type { Campaign, DisplayEvent } from "./types";
import { isSideNotification } from "./notifications";

export type TomeEntry = Pick<DisplayEvent, "id" | "type" | "speaker" | "content" | "createdAt" | "locationId" | "dice" | "playerId" | "itemUsed" | "abilityUsed"> & {
  locationName?: string;
};

/** Persist just the words and rolls the table saw, including the place name at the time. */
export function tomeEntry(event: DisplayEvent, locations: Campaign["locations"]): TomeEntry {
  const { id, type, speaker, content, createdAt, locationId, dice, playerId, itemUsed, abilityUsed } = event;
  return { id, type, speaker, content, createdAt, locationId, dice, playerId, itemUsed, abilityUsed,
    locationName: locationId ? locations?.find((place) => place.id === locationId)?.name : undefined };
}

/** An edit replaces the text in its original position. A place may have
 * changed names since the scene was played. Keep its name from that day. */
export function mergeTomeEntries(history: TomeEntry[], incoming: TomeEntry[]): TomeEntry[] {
  const book = new Map(history.map(entry => [entry.id, entry]));
  for (const entry of incoming) {
    const original = book.get(entry.id);
    book.set(entry.id, original?.locationName && original.locationId === entry.locationId
      ? { ...entry, locationName: original.locationName } : entry);
  }
  return Array.from(book.values());
}

export const TOME_FILTERS = ["Chronicle", "Story", "Moves", "Rolls", "Table"] as const;
export type TomeFilter = typeof TOME_FILTERS[number];

export function tomeMatches(entry: TomeEntry, filter: TomeFilter, query: string, place: string) {
  if (place && entry.locationId !== place) return false;
  const category = isSideNotification(entry) ? "Table" : entry.type === "dice" ? "Rolls" : entry.type === "playerAction" ? "Moves" : "Story";
  if (filter === "Chronicle" ? category === "Table" : filter !== category) return false;
  if (!query.trim()) return true;
  const roll = entry.dice;
  const text = [entry.speaker, entry.content, entry.itemUsed, entry.abilityUsed, entry.locationName,
    roll?.reason, roll?.outcome?.replaceAll("-", " "), roll?.notation, roll?.total, roll?.d20Mode,
    roll?.dc != null ? `DC ${roll.dc}` : null].join(" ").replace(/[*_]/g, "").toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).every((word) => text.includes(word));
}
