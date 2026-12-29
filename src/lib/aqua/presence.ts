import {
  applyFocus, DEPARTURE_WEAVE_GRACE_MS, ensureLocations, getCampaign, getCampaignLock, isHostHeartbeatActive,
  playerLastSeen, reconcilePresence, resumeCombatTimers, safePushDisplayEvent, saveCampaign, seatIsAway, seatNeedsSync
} from "@/lib/campaign/store";
import { seatArrivals } from "@/lib/campaign/fight";
import { projectLive, setTelling } from "@/lib/campaign/live";
import { hasStory, playingAt, readyLocations } from "@/lib/campaign/turns";
import type { Campaign, Location, Player } from "@/lib/campaign/types";
import { buildAbsenceBriefing, runDungeonMaster, runProfileGeneration, serverError } from "./chat";
import { isRetryableError } from "./client";
import { runRounds } from "./rounds";

export type PresenceBatch = { joined: string[]; returned: string[]; departed: string[] };
const PROFILE_LIMIT = 3;
const BATCH_MS = 650;
// The last successful poll varies by phone even when the whole room loses
// Wi-Fi at once. Allow one short, bounded window after the first expiry.
const DEPARTURE_WINDOW_MS = 6_000;
const PROFILES = "Generating profile...";
const state = globalThis as typeof globalThis & {
  __profileJobs?: Map<string, Set<string>>;
  __presenceJobs?: Set<string>;
};
const profiles = state.__profileJobs ??= new Map<string, Set<string>>();
const jobs = state.__presenceJobs ??= new Set<string>();

/** Profile providers run concurrently. The durable pending status doubles as
 * the queue, so opening a table after a process restart resumes unfinished work. */
function fillProfileSlots(campaign: Campaign) {
  if (campaign.status === "completed") return;
  const running = profiles.get(campaign.id) ?? new Set<string>();
  for (const player of campaign.players) {
    if (running.size >= PROFILE_LIMIT) break;
    if (player.status !== PROFILES || running.has(player.id)) continue;
    profiles.set(campaign.id, running);
    running.add(player.id);
    void forge(campaign.id, player.id).catch(error => serverError("Profiles", "Could not finish a profile", error))
      .finally(async () => {
        running.delete(player.id);
        if (!running.size) profiles.delete(campaign.id);
        // Pick the next player from a fresh snapshot, never an old join response.
        try { observeTable(await getCampaign(campaign.id)); }
        catch { /* The host may have deleted this table. */ }
      });
  }
}

async function forge(campaignId: string, playerId: string) {
  // One budget for the entire sheet, including tool calls and retries.
  const deadline = Date.now() + 60_000;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await runProfileGeneration(campaignId, playerId, deadline);
      return;
    } catch (error) {
      serverError("Profiles", `Profile attempt ${attempt} failed for ${playerId}`, error);
      if (deadline - Date.now() < 4000 || !isRetryableError(error, (error as { status?: number })?.status)) break;
      if (attempt < 3) await new Promise(resolve => setTimeout(resolve, 3000));
    }
  }
  const release = await getCampaignLock(campaignId).acquire();
  try {
    const campaign = await getCampaign(campaignId);
    const player = campaign.players.find(p => p.id === playerId);
    if (!player || player.status !== PROFILES || campaign.status === "completed") return;
    // Their submitted identity, HP and any class gear are still usable. Never
    // put a raw provider error in a player's notes or clear another turn's status.
    player.status = "Ready (using original sheet)";
    await saveCampaign(campaign);
  } finally {
    release();
  }
}

function due(campaignId: string, p: Player, now: number): keyof PresenceBatch | undefined {
  if (p.status === PROFILES) return;
  if (p.away) {
    if (!p.wovenOut && !p.arrivalPending && (p.left || (p.awaySince != null && now - p.awaySince >= DEPARTURE_WEAVE_GRACE_MS))) return "departed";
  } else if (playerLastSeen(campaignId, p.id) !== undefined) {
    if (p.wovenOut) return "returned";
    if (p.arrivalPending) return "joined";
  }
}

/** Polls remain lock-free. Only a transition, overdue story or unfinished
 * profile needs a worker. Simultaneous phones share the same short batch window. */
export function observeTable(campaign: Campaign) {
  if (campaign.status === "completed") return;
  fillProfileSlots(campaign);
  const now = Date.now();
  // A restart can leave a fully saved result waiting for initiative to pass.
  let needed = campaign.status === "active" && !campaign.dmStatus && !campaign.telling && !!readyLocations(campaign).length;
  for (const p of campaign.players) {
    if (seatNeedsSync(campaign.id, p.id) || (p.away && p.awaySince == null) ||
        seatIsAway(campaign.id, p, now) !== !!p.away || (campaign.status === "active" && due(campaign.id, p, now))) needed = true;
  }
  if (!needed || jobs.has(campaign.id)) return;
  jobs.add(campaign.id);
  setTimeout(() => {
    void syncTable(campaign.id)
      .catch(error => serverError("Presence", `Failed to update table ${campaign.id}`, error))
      .finally(() => jobs.delete(campaign.id));
  }, BATCH_MS).unref();
}

/** Fight arrivals are mechanical. Never spend a turn or wait on the model
 * to let someone back into initiative, even during an ongoing outage. */
export function syncCombatPresence(campaign: Campaign) {
  return syncLocalPresence(campaign, loc => loc.turnState?.mode === "combat");
}

/** A failed story must keep its retry, even when the leader who can retry it
 * is returning. An unavailable storyteller cannot block a seat indefinitely. */
function syncLocalPresence(campaign: Campaign, include: (place: Location) => boolean) {
  let changed = false;
  for (const loc of campaign.locations || []) {
    if (!include(loc)) continue;
    const fight = loc.turnState?.mode === "combat";
    const incoming: Player[] = [], leaving: Player[] = [];
    for (const p of campaign.players.filter(p => p.locationId === loc.id)) {
      const kind = due(campaign.id, p, Date.now());
      if (!kind) continue;
      if (kind === "departed") {
        p.wovenOut = true;
        campaign.playerActions[p.id] = [];
        leaving.push(p);
      } else {
        p.arrivalPending = undefined;
        p.wovenOut = false;
        p.awaySince = undefined;
        incoming.push(p);
      }
    }
    if (seatArrivals(campaign, loc)) changed = true;
    const note = (heroes: Player[], line: string) => {
      if (!heroes.length) return;
      changed = true;
      safePushDisplayEvent(campaign, {
        type: "system", speaker: "SYSTEM", locationId: loc.id, about: heroes.map(p => p.id),
        content: line + heroes.map(p => p.characterName || p.name).join(", ") + "."
      });
    };
    note(leaving, fight ? "Out of the fight for now — " : "Resting out of harm’s way — ");
    note(incoming, fight ? "Joining the fight — " : "Back with the party — ");
  }
  if (changed) resumeCombatTimers(campaign);
  return changed;
}

/** One scene per turn, with all of its arrivals, departures and returns. */
export function nextPresenceBatch(campaign: Campaign, now = Date.now()) {
  if (campaign.status !== "active" || campaign.dmStatus || campaign.narrationFailure?.payload ||
      !hasStory(campaign)) return;
  // Do not continually spend provider retries during an outage.
  if (campaign.presenceRetryAt && now < campaign.presenceRetryAt) return;
  const live = projectLive(campaign);
  if (playingAt(live, undefined, now) || live.telling || readyLocations(live).length) return;
  // Give a live TV one poll to pick up freshly committed beats.
  const latest = [...campaign.displayEvents].reverse().find(e => e.type === "narration" || e.type === "dialogue");
  if (latest && isHostHeartbeatActive(campaign.id) && now - Date.parse(latest.createdAt) < 2200) return;

  for (const loc of live.locations || []) {
    if (loc.turnState?.mode === "combat" || Object.keys(loc.pendingActions || {}).length) continue;
    const here = campaign.players.filter(p => p.locationId === loc.id);
    const batch: PresenceBatch = { joined: [], returned: [], departed: [] };
    // Let a burst of newcomers arrive as one group. A slow profile must not
    // hold up already-ready seats forever.
    const forging = here.some(p => !p.away && p.status === PROFILES);
    for (const p of here) {
      const kind = due(campaign.id, p, now);
      if (!kind) continue;
      if (kind === "joined" && forging && now - Date.parse(p.joinedAt || "") < 20_000) continue;
      batch[kind].push(p.id);
    }
    if (batch.departed.length && !batch.joined.length && !batch.returned.length &&
        !here.some(p => p.left && batch.departed.includes(p.id))) {
      const expiries = here.filter(p => p.away && !p.wovenOut && !p.arrivalPending && p.status !== PROFILES && p.awaySince != null)
        .map(p => p.awaySince! + DEPARTURE_WEAVE_GRACE_MS);
      const until = Math.min(...expiries) + DEPARTURE_WINDOW_MS;
      if (now < until && expiries.some(at => at > now && at <= until)) continue;
    }
    if (batch.joined.length || batch.returned.length || batch.departed.length) return { locationId: loc.id, batch };
  }
}

function describeChanges(campaign: Campaign, batch: PresenceBatch) {
  const lines = ["Update the party in one short, coherent in-world scene. Cover each listed hero exactly once."];
  for (const p of campaign.players) {
    const name = `${p.characterName || p.name} (${p.id})`;
    if (batch.joined.includes(p.id)) lines.push(`New arrival: ${name}. Introduce them using their existing profile.`);
    if (batch.returned.includes(p.id)) lines.push(`Returning: ${name}. Welcome them back using their existing sheet.`, ...buildAbsenceBriefing(campaign, p));
    if (batch.departed.includes(p.id)) lines.push(`Departing: ${name}. Park them safely somewhere recoverable. Do not kill them, remove items or offer choices.`);
  }
  lines.push(
    "Do not mention phones, connections or game mechanics. Keep the current background and genre.",
    "Preserve the current turn, health, inventory and combat order. Do not advance time or resolve a move.",
    "Give fresh playerActions to every able hero present in this scene, including all arrivals and returns."
  );
  return lines.join("\n");
}

/** Never reserve a departure in advance. Re-read both the saved campaign and
 * live heartbeats after taking the lock, then commit with the story itself. */
export async function syncTable(campaignId: string) {
  const release = await getCampaignLock(campaignId).acquire();
  let changed = false;
  let telling = false;
  try {
    const campaign = ensureLocations(await getCampaign(campaignId));
    if (campaign.status === "completed") return;
    changed = reconcilePresence(campaign);
    if (campaign.status === "active") {
      const recovering = !!campaign.narrationFailure?.payload && hasStory(campaign);
      if (recovering ? syncLocalPresence(campaign, () => true) : syncCombatPresence(campaign)) changed = true;
    }
    if (changed) await saveCampaign(campaign);
    // Reconciliation can unblock a round. Resolve it first. If someone came
    // back during the save, the next pass sees their heartbeat before narrating.
    if (campaign.players.some(p => seatIsAway(campaignId, p) !== !!p.away)) return;
    if (campaign.status === "active" && readyLocations(campaign).length) {
      changed = true;
      return;
    }
    const next = nextPresenceBatch(campaign);
    if (!next) return;
    const loc = campaign.locations!.find(l => l.id === next.locationId)!;
    setTelling(campaignId, loc.id);
    telling = true;
    if (campaign.focusedLocationId !== loc.id) {
      applyFocus(campaign, loc);
      await saveCampaign(campaign);
    }
    try {
      await runDungeonMaster(campaignId, "SYSTEM", describeChanges(campaign, next.batch), {
        hiddenUserMessage: true, presence: next.batch, settled: true
      });
    } catch (error) {
      const previous = campaign.presenceRetry;
      const sameGroup = !previous || (previous.locationId === loc.id &&
        [...next.batch.joined, ...next.batch.returned, ...next.batch.departed].some(id => previous.ids.includes(id)));
      if (!campaign.presenceRetryAt || !sameGroup) throw error; // next poll retries with a fresh roster
      // Two failed attempts must not strand the players. Keep the sheet and
      // existing choices, and record only transitions that are still true.
      const current = await getCampaign(campaignId);
      reconcilePresence(current);
      // Include a phone that came back during attempt two, even if it was
      // still offline when the failed request was composed.
      syncLocalPresence(current, place => place.id === loc.id);
      current.presenceRetryAt = undefined;
      current.presenceRetry = undefined;
      await saveCampaign(current);
    }
  } finally {
    if (telling) setTelling(campaignId, undefined);
    release();
    if (changed || telling) runRounds(campaignId);
  }
}
