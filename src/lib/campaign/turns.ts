import { Campaign, Location, Player } from "./types";

/**
 * Two-mode turn system (feedback #1), now PER-LOCATION so a split party works.
 *   exploration – simultaneous lock-in among the players present in a location:
 *                 they all pick, then ONE combined DM turn resolves them.
 *   combat      – sequential initiative within a location: the active player
 *                 acts, control passes to the next, then the enemies there act.
 *
 * Turn state + lock-ins live on each Location (loc.turnState / loc.pendingActions).
 * `syncFocusedMirror` copies the focused location's turn state up to the campaign
 * so the TV/host (which watch campaign.turnState) keep working unchanged.
 */

export const TURN_TIMEOUT_MS = Math.max(15000, Number(process.env.TURN_TIMEOUT_MS) || 90000);
export const ENEMY_SLOT = "enemies";

export function hasStory(campaign: Pick<Campaign, "status" | "storyStarted" | "displayEvents">) {
  return campaign.status === "completed" || !!campaign.storyStarted ||
    campaign.displayEvents.some(event => event.type === "narration" || event.type === "dialogue");
}

export function turnMode(loc: Location | undefined): "exploration" | "combat" {
  return loc?.turnState?.mode === "combat" ? "combat" : "exploration";
}

/** A seat and a place in the story are distinct during an arrival or return. */
export function awaitingEntry(player: Player): boolean {
  return !!(player.arrivalPending || player.wovenOut || player.status === "Generating profile...");
}

export function isEligible(player: Player): boolean {
  return player.canAct !== false && !player.away && !awaitingEntry(player);
}

/** Eligible players physically present in a given location. */
export function eligiblePlayerIdsInLocation(campaign: Campaign, locationId: string): string[] {
  return campaign.players.filter((p) => p.locationId === locationId && isEligible(p)).map((p) => p.id);
}

/** True when every eligible player in this location has locked in an action. */
export function allLockedIn(campaign: Campaign, loc: Location): boolean {
  const ids = eligiblePlayerIdsInLocation(campaign, loc.id);
  if (!ids.length) return false;
  const pending = loc.pendingActions || {};
  return ids.every((id) => !!pending[id]);
}

/** Whether it's this player's move right now (always true in exploration). */
export function canPlayerActNow(campaign: Campaign, playerId: string): boolean {
  const player = campaign.players.find((p) => p.id === playerId);
  if (!player || !isEligible(player)) return false;
  const loc = campaign.locations?.find((l) => l.id === player.locationId);
  if (!loc) return true;
  if (turnMode(loc) === "combat") return !loc.turnState?.telling && !loc.turnState?.advancePending && loc.turnState?.activeId === playerId;
  return true;
}

export function turnDeadline(): string {
  return new Date(Date.now() + TURN_TIMEOUT_MS).toISOString();
}

/** Begin sequential initiative in a location. `order` defaults to those present. */
export function startCombat(campaign: Campaign, loc: Location, order?: string[]) {
  const present = eligiblePlayerIdsInLocation(campaign, loc.id);
  const valid = (order && order.length ? order : present).filter((id) =>
    campaign.players.some((p) => p.id === id && p.locationId === loc.id)
  );
  const ids = valid.length ? [...new Set(valid)] : present;
  loc.turnState = { mode: "combat", order: ids, activeId: ids[0], round: 1, deadlineAt: turnDeadline() };
  loc.pendingActions = {};
}

/** Return a location to free exploration. */
export function endCombat(loc: Location) {
  loc.turnState = { mode: "exploration" };
  loc.pendingActions = {};
}

/**
 * Advance a location's combat pointer after the current actor finished. Drops
 * only players who physically LEFT the location; a transient disconnect
 * (away) or a knockdown (canAct:false) keeps its initiative slot — the pointer
 * just skips past them instead of dissolving the encounter (a couch player's
 * phone going quiet for one poll cycle must not end the fight). Inserts an
 * "enemies" phase after the last eligible player, and bumps the round when
 * wrapping. Returns the new activeId (may be ENEMY_SLOT).
 */
export function advanceCombat(campaign: Campaign, loc: Location): string | undefined {
  const ts = loc.turnState;
  if (!ts || ts.mode !== "combat") return undefined;
  // Whoever walked in since goes last among the heroes.
  ts.order = [...(ts.order || []), ...eligiblePlayerIdsInLocation(campaign, loc.id).filter((id) => !ts.order?.includes(id))];
  // Presence in the location keeps a slot; eligibility only decides whose turn
  // it actually is right now.
  const order = (ts.order || []).filter((id) =>
    campaign.players.some((p) => p.id === id && p.locationId === loc.id)
  );
  ts.order = order;
  if (!order.length) {
    // Nobody from this fight is even in the location anymore — the encounter
    // has nothing left to resolve.
    endCombat(loc);
    return undefined;
  }

  const canGo = (id: string) => {
    const player = campaign.players.find((p) => p.id === id);
    return !!player && isEligible(player);
  };

  let next: string;
  if (ts.activeId === ENEMY_SLOT) {
    next = order[0];
    ts.round = (ts.round || 1) + 1;
  } else {
    const idx = order.indexOf(ts.activeId || "");
    next = idx === -1 || idx >= order.length - 1 ? ENEMY_SLOT : order[idx + 1];
  }

  // Skip anyone away/incapacitated right now — they keep their initiative
  // slot for when they return; they just don't hold up the table today.
  let guard = 0;
  while (next !== ENEMY_SLOT && !canGo(next) && guard++ < order.length) {
    const idx = order.indexOf(next);
    next = idx >= order.length - 1 ? ENEMY_SLOT : order[idx + 1];
  }

  ts.activeId = next;
  ts.deadlineAt = turnDeadline();
  return ts.activeId;
}

/* ── Split-party scheduler ───────────────────────────────────────────────
 * Every group sends its moves whenever it likes. The storyteller still writes
 * one scene at a time, because the model mixed groups up when it was handed two.
 * Among the groups that are ready, the one that has waited longest goes next. A
 * fight keeps its place until its full round is over, then lets others in. A
 * group that has not decided yet is passed over, never waited for.
 */

/** Most heroes at one table. Twelve seats is what still reads across a room. */
export const MAX_HEROES = 12;

/** Past this age a "presenting" report is a closed TV, not a story still playing. */
export const PRESENTING_STALE_MS = 60_000;

/** True while the TV still has story to play, at one place or anywhere. */
export function playingAt(campaign: Pick<Campaign, "presenting">, locationId?: string, now = Date.now()): boolean {
  const p = campaign.presenting;
  if (!p?.active || now - p.updatedAt >= PRESENTING_STALE_MS) return false;
  return !locationId || !p.locationIds || p.locationIds.includes(locationId);
}

/** A fight that is part-way through its round and still has time on its clock. */
export function midRound(loc: Location): boolean {
  const ts = loc.turnState;
  if (ts?.mode !== "combat") return false;
  return ts.classic ? !!ts.telling || !!ts.log?.length : !!ts.advancePending || (!!ts.order?.length && ts.activeId !== ts.order[0]);
}

/**
 * Groups the storyteller could answer now, longest waiting first. A fight on
 * the floor finishes its round before anybody else goes, for as long as the
 * hero it waits for has time left. `forced` holds rounds told to go with
 * whoever is in, and those need not wait for a fight.
 */
export function readyLocations(campaign: Campaign, forced: ReadonlySet<string> = new Set()): Location[] {
  const places = (campaign.locations || []).filter((loc) => eligiblePlayerIdsInLocation(campaign, loc.id).length > 0 ||
    (loc.turnState?.classic && loc.turnState.telling && campaign.players.some(p => p.locationId === loc.id && !p.away && !awaitingEntry(p))));
  const ready = places.filter((loc) => {
    const pending = loc.pendingActions || {};
    if (turnMode(loc) === "combat") {
      const ts = loc.turnState!;
      // In a fight the app runs, foes and an owed round move on without anyone pressing anything.
      if (ts.advancePending || (ts.classic && (ts.telling || ts.foes?.includes(ts.activeId || "")))) return true;
      if (ts.activeId === ENEMY_SLOT) {
        // Recover a restart between handing over initiative and requesting
        // the enemy turn. A failed request still needs an explicit retry.
        const failed = campaign.narrationFailure?.payload;
        return !campaign.dmStatus && !(failed && (!failed.locationId || failed.locationId === loc.id));
      }
      const actor = campaign.players.find((p) => p.id === ts.activeId);
      // Somebody with instant speed does not wait for their turn.
      if (ts.classic && Object.values(pending).some((move) => move.fight?.jump)) return true;
      return !!pending[ts.activeId || ""] || !actor || actor.locationId !== loc.id || !isEligible(actor);
    }
    return allLockedIn(campaign, loc) || (forced.has(loc.id) && eligiblePlayerIdsInLocation(campaign, loc.id).some((id) => pending[id]));
  }).sort((a, b) => (a.lastBeatAt || "").localeCompare(b.lastBeatAt || ""));
  const fight = places.find((loc) => loc.id === campaign.activeLocationId && midRound(loc));
  if (!fight) return ready;
  if (ready.includes(fight)) return [fight, ...ready.filter((loc) => loc !== fight)];
  return Date.parse(fight.turnState?.deadlineAt || "") > Date.now() ? ready.filter((loc) => forced.has(loc.id)) : ready;
}

/** Locations that currently hold ≥1 present, able player (campaign order). */
export function occupiedLocations(campaign: Campaign): Location[] {
  return (campaign.locations || []).filter(
    (loc) => eligiblePlayerIdsInLocation(campaign, loc.id).length > 0
  );
}

/** True when the party is genuinely split across 2+ occupied locations. */
export function isPartySplit(campaign: Campaign): boolean {
  return occupiedLocations(campaign).length > 1;
}

/**
 * The location whose group may act right now. Falls back to (and repairs)
 * activeLocationId when it's unset, invalid, or points somewhere abandoned.
 */
export function getActiveLocation(campaign: Campaign): Location | undefined {
  const occupied = occupiedLocations(campaign);
  if (!occupied.length) {
    return (campaign.locations || []).find((l) => l.id === campaign.focusedLocationId) || campaign.locations?.[0];
  }
  const current = occupied.find((l) => l.id === campaign.activeLocationId);
  if (current) return current;
  // Repair: prefer wherever the TV is, else the first occupied location.
  const next = occupied.find((l) => l.id === campaign.focusedLocationId) || occupied[0];
  campaign.activeLocationId = next.id;
  return next;
}

/** Copy the focused location's live turn state up to the campaign for the TV/host. */
export function syncFocusedMirror(campaign: Campaign) {
  const loc =
    campaign.locations?.find((l) => l.id === campaign.focusedLocationId) || campaign.locations?.[0];
  if (!loc) return;
  campaign.turnState = loc.turnState;
  campaign.pendingActions = loc.pendingActions;
}

/**
 * Build the combined user message for a location's exploration round, honoring
 * "together" agreement: a party action fires as JOINT only when every eligible
 * player in the location opted into the SAME partyActionId; otherwise opt-ins
 * fall back to acting individually and dissenters act on their own.
 */
export function buildExplorationResolution(
  campaign: Campaign,
  loc: Location
): { action: string; displays: Array<{ playerId: string; name: string; display: string; action: string; say?: boolean }> } {
  const pending = loc.pendingActions || {};
  const displays: Array<{ playerId: string; name: string; display: string; action: string; say?: boolean }> = [];
  const eligible = eligiblePlayerIdsInLocation(campaign, loc.id);

  const byParty: Record<string, string[]> = {};
  for (const id of eligible) {
    const pa = pending[id];
    if (pa?.partyActionId) (byParty[pa.partyActionId] ||= []).push(id);
  }
  const unanimousParty = Object.entries(byParty).find(
    ([, ids]) => ids.length === eligible.length && eligible.length > 1
  );

  const nameOf = (pid: string) => {
    const p = campaign.players.find((x) => x.id === pid);
    return p?.characterName || p?.name || "A player";
  };

  const lines: string[] = [];
  for (const id of eligible) {
    const pa = pending[id];
    if (!pa) continue;
    displays.push({ playerId: id, name: nameOf(id), display: pa.display || pa.action, action: pa.action, say: pa.say });
    lines.push(`- ${nameOf(id)}: ${pa.action}`);
  }

  const where = ` (at ${loc.name})`;
  let header: string;
  if (unanimousParty) {
    header = `The group acts TOGETHER this round on a shared plan${where}. Resolve it as one coordinated action, then the consequences for everyone:`;
  } else {
    header =
      lines.length > 1
        ? `The group acts simultaneously this round${where}. Resolve ALL of these together in one flowing narration; a bad roll by one can complicate the others:`
        : `A player acts${where}:`;
  }
  return { action: `${header}\n${lines.join("\n")}`, displays };
}
