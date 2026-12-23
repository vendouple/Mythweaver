import { playingAt, TURN_TIMEOUT_MS, turnMode } from "./turns";
import type { Campaign, Location, PendingAction } from "./types";

/**
 * What is happening at a table right now, kept in memory beside the saved game.
 *
 * The campaign lock is held for the whole time the storyteller writes, so
 * anything that must not wait for it lives here: moves sent by groups whose
 * scene is not being written, and the TV's report of what it is playing.
 */
type Move = PendingAction & { locationId: string };
type Playback = { active: boolean; updatedAt: number; locationIds?: string[] };
type Table = {
  /** Counts how often moves left the inbox for the saved game. */
  filed: number; inbox: Map<string, Move>; telling?: string; playback?: Playback; toldAt: Map<string, number> };

const tables: Map<string, Table> = ((globalThis as any).__liveTables ??= new Map<string, Table>());
function table(campaignId: string): Table {
  let t = tables.get(campaignId);
  if (!t) tables.set(campaignId, (t = { inbox: new Map(), toldAt: new Map(), filed: 0 }));
  return t;
}

/** Hand in a move. It is picked up as soon as the storyteller is free. */
export const postMove = (campaignId: string, playerId: string, move: Move) => void table(campaignId).inbox.set(playerId, move);
export const withdrawMove = (campaignId: string, playerId: string) => void table(campaignId).inbox.delete(playerId);
export const forgetTable = (campaignId: string) => void tables.delete(campaignId);

/** The place the storyteller is writing for, if any. */
export const setTelling = (campaignId: string, locationId?: string) => { table(campaignId).telling = locationId; };
export const tellingAt = (campaignId: string) => tables.get(campaignId)?.telling;

export const playbackOf = (campaignId: string) => tables.get(campaignId)?.playback;
/** The TV says which places still have story left to play. A place that drops off the list has been told. */
export function reportPlayback(campaignId: string, report: { active: boolean; locationIds?: string[] }, now = Date.now()) {
  const t = table(campaignId);
  const still = new Set(report.active ? report.locationIds : []);
  for (const id of t.playback?.active ? t.playback.locationIds || [] : []) if (!still.has(id)) t.toldAt.set(id, now);
  t.playback = { ...report, updatedAt: now };
}

/** Whether a waiting move still makes sense where its hero is now. */
function placeFor(campaign: Campaign, playerId: string, move: Move): Location | undefined {
  const player = campaign.players.find((p) => p.id === playerId);
  if (!player || player.canAct === false || player.locationId !== move.locationId) return undefined;
  const loc = campaign.locations?.find((l) => l.id === move.locationId);
  return loc && (turnMode(loc) !== "combat" || loc.turnState?.activeId === playerId) ? loc : undefined;
}

/** The first move of a round starts its timer, whatever an abandoned round left behind. */
function addMove(loc: Location, playerId: string, pending: PendingAction) {
  if (turnMode(loc) === "exploration" && !(loc.turnState?.deadlineAt && Object.keys(loc.pendingActions || {}).length)) {
    loc.turnState = { ...loc.turnState, mode: "exploration", deadlineAt: new Date(Date.parse(pending.lockedAt) + TURN_TIMEOUT_MS).toISOString() };
  }
  loc.pendingActions = { ...(loc.pendingActions || {}), [playerId]: pending };
}

/**
 * Write the waiting moves into the campaign. Only call this while holding the
 * campaign lock, then save, then pass the result to `movesFiled`: a move leaves
 * the inbox only once it is safely in the saved game.
 */
export function collectMoves(campaign: Campaign): Map<string, Move> {
  const taken = new Map(table(campaign.id).inbox);
  for (const [playerId, move] of taken) {
    const loc = placeFor(campaign, playerId, move);
    const { locationId: _, ...pending } = move;
    if (loc) addMove(loc, playerId, pending);
  }
  return taken;
}

export function movesFiled(campaignId: string, taken: Map<string, Move>) {
  const t = table(campaignId);
  // Someone may have changed their mind while the game was being saved.
  for (const [playerId, move] of taken) if (t.inbox.get(playerId) === move) t.inbox.delete(playerId);
  if (taken.size) t.filed++;
}

/** Load a table as clients should see it. Reads again if moves were filed meanwhile, or they would seem to vanish. */
export async function readLive(campaignId: string, load: (id: string) => Promise<Campaign>): Promise<Campaign> {
  for (let tries = 0; ; tries++) {
    const before = table(campaignId).filed;
    const campaign = await load(campaignId);
    if (tries > 3 || table(campaignId).filed === before) return projectLive(campaign);
  }
}

/** When this place's timer runs out. It never runs while its story is still being played on the TV. */
export function effectiveDeadline(campaign: Campaign, loc: Location, now = Date.now()): string | undefined {
  const at = loc.turnState?.deadlineAt;
  const waiting = turnMode(loc) === "combat" || Object.keys(loc.pendingActions || {}).length > 0;
  if (!at || !waiting || playingAt(campaign, loc.id, now)) return undefined;
  const told = tables.get(campaign.id)?.toldAt.get(loc.id);
  return told ? new Date(Math.max(Date.parse(at), told + TURN_TIMEOUT_MS)).toISOString() : at;
}

/** The campaign as the TV and phones should see it: saved state plus moves still in the inbox. Never save this. */
export function projectLive(campaign: Campaign): Campaign {
  const t = tables.get(campaign.id);
  const copy: Campaign = { ...campaign, locations: campaign.locations?.map((l) => ({ ...l, turnState: l.turnState && { ...l.turnState }, pendingActions: { ...(l.pendingActions || {}) } })) };
  for (const [playerId, { locationId, ...pending }] of t?.inbox || []) {
    const loc = placeFor(copy, playerId, { locationId, ...pending });
    if (!loc) continue;
    addMove(loc, playerId, pending);
  }
  for (const loc of copy.locations || []) if (loc.turnState) loc.turnState.deadlineAt = effectiveDeadline(copy, loc);
  copy.telling = t?.telling;
  const shown = copy.locations?.find((l) => l.id === copy.focusedLocationId) || copy.locations?.[0];
  if (shown) { copy.turnState = shown.turnState; copy.pendingActions = shown.pendingActions; }
  return copy;
}

