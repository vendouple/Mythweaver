import { createId } from "@/lib/utils/ids";
import { calm } from "./magic";
import { applyFocus } from "./store";
import { awaitingEntry, endCombat } from "./turns";
import type { Campaign, Location, Player, StoryCharacter } from "./types";

/** Who is where. Every move goes through here, so a place, a spot in it and the way between never disagree. */

type Mover = Player | StoryCharacter;
const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/^(the|a|an) /, "");
const present = (p: Player) => !p.away && !awaitingEntry(p);

/** A place by id or by name, as the storyteller says it. */
export function findPlace(campaign: Campaign, token: unknown): Location | undefined {
  const text = typeof token === "string" ? token.trim() : "";
  if (!text) return undefined;
  const places = campaign.locations || [];
  return places.find((l) => l.id === text) || places.find((l) => plain(l.name) === plain(text));
}

export function addPlace(campaign: Campaign, id: string, name: string): Location {
  const loc: Location = { id: id || createId("loc"), name: name || "A place", objects: [], cover: [], exits: [], createdAt: new Date().toISOString() };
  (campaign.locations ||= []).push(loc);
  return loc;
}

/** Remember that one can walk between two places. What is already known about the way is kept. */
export function joinPlaces(a: Location | undefined, b: Location | undefined) {
  if (!a || !b || a === b) return;
  for (const [from, to] of [[a, b], [b, a]]) {
    if (!from.connections?.some((c) => c.destinationId === to.id)) from.connections = [...(from.connections || []), { destinationId: to.id }].slice(-20);
  }
}

/** Stand somebody in a zone of the place they are in. A spot nobody described yet is added next to where they were. */
export function standIn(campaign: Campaign, one: Mover, token: unknown) {
  const text = typeof token === "string" ? token.trim() : "", loc = campaign.locations?.find((l) => l.id === one.locationId);
  if (!text || !loc) return;
  const zone = loc.zones?.find((z) => z.id === text) || loc.zones?.find((z) => plain(z.name) === plain(text));
  if (!zone) {
    const from = loc.zones?.find((z) => z.id === one.zoneId);
    loc.zones = [...(loc.zones || []), { id: text, name: text, adjacentZoneIds: from ? [from.id] : [] }];
  }
  one.zoneId = zone?.id ?? text;
}

/** Take somebody to another place. Their old spot means nothing there. Says whether they moved. */
export function goTo(campaign: Campaign, one: Mover, to: Location): boolean {
  if (one.locationId === to.id) return false;
  for (const other of campaign.locations || []) if (other.id !== to.id && other.pendingActions) delete other.pendingActions[one.id];
  one.locationId = to.id;
  one.zoneId = undefined;
  return true;
}

/** Where a turn's update puts somebody. A hero may walk into a place nobody wrote down yet; anyone else stays put instead of vanishing. */
export function applyPosition(campaign: Campaign, one: Mover, update: { locationId?: unknown; zoneId?: unknown }) {
  const token = typeof update.locationId === "string" ? update.locationId.trim() : "";
  if (token) {
    const from = campaign.locations?.find((l) => l.id === one.locationId);
    let to = findPlace(campaign, token);
    if (!to && campaign.players.includes(one as Player) && !/^loc[_-][\w-]*\d/.test(token)) {
      const name = token.replace(/^loc[_-]/, "").replace(/[_-]+/g, " ").trim();
      to = addPlace(campaign, token.replace(/\s+/g, "-").toLowerCase(), name.charAt(0).toUpperCase() + name.slice(1));
    }
    // Where a hero has walked there is a way. Others may come by roads nobody has seen.
    if (to && goTo(campaign, one, to) && campaign.players.includes(one as Player)) joinPlaces(from, to);
  }
  standIn(campaign, one, update.zoneId);
}

export const whereHeroesAre = (campaign: Campaign) => new Map(campaign.players.map((p) => [p.id, p.locationId]));

/**
 * After heroes moved: companions go along once nobody is left behind for them
 * to stay with, and the TV follows when the place it shows has emptied into
 * one other. Heroes still standing elsewhere keep their own scene.
 */
export function followHeroes(campaign: Campaign, before: Map<string, string | undefined>, placed: ReadonlySet<string> = new Set()): boolean {
  const moved = campaign.players.filter((p) => present(p) && before.has(p.id) && before.get(p.id) !== p.locationId);
  for (const origin of new Set(moved.map((p) => before.get(p.id)))) {
    const left = moved.filter((p) => before.get(p.id) === origin), to = new Set(left.map((p) => p.locationId));
    if (!origin || to.size !== 1 || campaign.players.some((p) => present(p) && p.locationId === origin)) continue;
    const target = campaign.locations?.find((l) => l.id === left[0].locationId), behind = campaign.locations?.find((l) => l.id === origin);
    if (!target) continue;
    // A fight everybody has run from is over. Whoever gives chase starts a new one.
    if (behind?.turnState?.mode === "combat") { endCombat(behind); calm(campaign, behind); }
    for (const npc of campaign.storyCharacters) if (npc.ally && npc.locationId === origin && npc.canAct !== false && !placed.has(npc.id)) goTo(campaign, npc, target);
    if (campaign.focusedLocationId === origin) { applyFocus(campaign, target); return true; }
  }
  return false;
}

/** The shortest known way from one place to another, without the start. */
export function routeBetween(campaign: Campaign, from: string, to: string): Location[] | undefined {
  const places = campaign.locations || [], came = new Map([[from, ""]]), queue = [from];
  for (let at = queue.shift(); at !== undefined && !came.has(to); at = queue.shift()) {
    const here = places.find((l) => l.id === at);
    const next = [...(here?.connections || []).map((c) => c.destinationId), ...places.filter((l) => l.connections?.some((c) => c.destinationId === at)).map((l) => l.id)];
    for (const id of next) if (!came.has(id) && places.some((l) => l.id === id)) { came.set(id, at); queue.push(id); }
  }
  if (from === to || !came.has(to)) return undefined;
  const way: Location[] = [];
  for (let at = to; at !== from; at = came.get(at)!) way.unshift(places.find((l) => l.id === at)!);
  return way;
}

/** Where each group stands, what it last did and how it could meet the others. */
export function describeGroups(campaign: Campaign, now = Date.now()): string {
  const groups = (campaign.locations || []).map((loc) => ({ loc, heroes: campaign.players.filter((p) => p.locationId === loc.id && present(p)) })).filter((g) => g.heroes.length);
  const spot = (loc: Location, id?: string) => (id ? ` (${loc.zones?.find((z) => z.id === id)?.name || id})` : "");
  return groups.map(({ loc, heroes }) => {
    const companions = campaign.storyCharacters.filter((c) => c.locationId === loc.id && c.ally && c.canAct !== false).map((c) => c.name);
    const waited = groups.length > 1 && loc.lastBeatAt ? Math.round((now - Date.parse(loc.lastBeatAt)) / 60_000) : 0;
    // The group being played has its moves in the request itself.
    const did = loc.id === campaign.focusedLocationId ? [] : heroes.map((p) => campaign.seatMoves?.[p.id]?.text && `${p.characterName || p.name}: ${campaign.seatMoves[p.id].text.slice(0, 110)}`).filter(Boolean);
    const ways = groups.filter((g) => g.loc !== loc).map((g) => {
      const way = routeBetween(campaign, loc.id, g.loc.id), time = way && loc.connections?.find((c) => c.destinationId === way[0].id)?.travelTime;
      return `${g.loc.name}: ${way ? way.map((l) => l.name).join(" > ") + (time ? ` (first leg ${time})` : "") : "no known way"}`;
    });
    return `- ${loc.name} [${loc.id}]: ${heroes.map((p) => `${p.characterName || p.name}${spot(loc, p.zoneId)}`).join(", ")}${companions.length ? `; with ${companions.join(", ")}` : ""}${did.length ? `. Last moves: ${did.join(" | ")}` : ""}${ways.length ? `. Way to the others: ${ways.join("; ")}` : ""}${waited > 0 ? `. Waiting ${waited} min` : ""}`;
  }).join("\n");
}
