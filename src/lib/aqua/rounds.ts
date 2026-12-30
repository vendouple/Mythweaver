import { advanceCombatAndRunEnemies, closeBeat, resolveExplorationRound, runDungeonMaster, serverError, serverLog } from "./chat";
import { applyFocus, ensureLocations, getCampaign, getCampaignLock, reconcilePresence, safePushDisplayEvent, saveCampaign } from "@/lib/campaign/store";
import { collectMoves, movesFiled, setTelling } from "@/lib/campaign/live";
import { fightBrief, fightMoveProblem, heroMoves, noteTold, playFoes, roundTold, seatArrivals } from "@/lib/campaign/fight";
import { ENEMY_SLOT, isEligible, readyLocations, syncFocusedMirror, turnMode } from "@/lib/campaign/turns";
import type { Campaign, Location } from "@/lib/campaign/types";

/**
 * The one worker that turns waiting moves into story, one scene at a time.
 *
 * Phones hand their moves in and go; they never wait for the storyteller. While
 * the TV plays one group's scene, the next ready group's is already being
 * written.
 */
type Worker = { running: boolean; again: boolean; forced: Set<string> };
const workers: Map<string, Worker> = ((globalThis as any).__roundWorkers ??= new Map<string, Worker>());

/** Answer every group that is ready. `force` tells one place to go with whoever has decided. Returns at once. */
export function runRounds(campaignId: string, force?: string) {
  let worker = workers.get(campaignId);
  if (!worker) workers.set(campaignId, (worker = { running: false, again: false, forced: new Set() }));
  if (force) worker.forced.add(force);
  worker.again = true;
  if (!worker.running) void work(campaignId, worker);
}

async function work(campaignId: string, worker: Worker) {
  worker.running = true;
  try {
    while (worker.again) {
      worker.again = false;
      while (await oneRound(campaignId, worker.forced)) {
        // Let whoever queued for the lock in first: finished pictures, the picture choice for this scene, people leaving.
        await new Promise((r) => setTimeout(r, 60));
      }
    }
  } finally {
    worker.running = false;
    if (worker.again) runRounds(campaignId);
  }
}

/** Resolve the group that has waited longest. False when nobody is ready, or the storyteller failed. */
async function oneRound(campaignId: string, forced: Set<string>): Promise<boolean> {
  const release = await getCampaignLock(campaignId).acquire();
  let actor: { id: string; name: string } | undefined;
  try {
    const campaign = await getCampaign(campaignId);
    if (campaign.status !== "active") return false;
    ensureLocations(campaign);
    const present = reconcilePresence(campaign), moves = collectMoves(campaign);
    let seated = false;
    for (const place of campaign.locations!) if (seatArrivals(campaign, place)) seated = true;
    const save = async () => { await saveCampaign(campaign); movesFiled(campaignId, moves); };
    const loc = readyLocations(campaign, forced)[0];
    if (!loc) {
      // "Go now" with nobody decided means nothing; it must not rush the next round.
      forced.clear();
      if (present || seated || moves.size) await save();
      return false;
    }
    forced.delete(loc.id);
    setTelling(campaignId, loc.id);
    applyFocus(campaign, loc);
    campaign.activeLocationId = loc.id;
    if (turnMode(loc) !== "combat") {
      await save();
      await resolveExplorationRound(campaignId, loc.id);
      return true;
    }
    if (loc.turnState!.advancePending || (!loc.turnState!.classic && loc.turnState!.activeId === ENEMY_SLOT)) {
      await save();
      await advanceCombatAndRunEnemies(campaignId, loc.id);
      return true;
    }
    if (loc.turnState!.telling) {
      await save();
      return await tellRound(campaign, loc);
    }
    if (loc.turnState!.classic && loc.turnState!.foes?.includes(loc.turnState!.activeId!)) {
      playFoes(campaign, loc);
      syncFocusedMirror(campaign);
      await save();
      return true;
    }
    // Instant speed: these moves do not wait for the one whose turn it is.
    const early = loc.turnState!.classic ? Object.keys(loc.pendingActions || {}).find((id) => loc.pendingActions![id].fight?.jump && id !== loc.turnState!.activeId) : undefined;
    if (early) {
      const move = loc.pendingActions![early].fight!;
      delete loc.pendingActions![early];
      if (!fightMoveProblem(campaign, loc, early, move)) heroMoves(campaign, loc, early, move);
      syncFocusedMirror(campaign);
      await save();
      return true;
    }
    const playerId = loc.turnState!.activeId!;
    const player = campaign.players.find((p) => p.id === playerId);
    // Skip timed-out combatants only when another hero can still play here.
    // Their initiative slot survives the outage.
    if (!player || player.locationId !== loc.id || !isEligible(player)) {
      if (loc.pendingActions) delete loc.pendingActions[playerId];
      await save();
      await advanceCombatAndRunEnemies(campaignId, loc.id, false);
      return true;
    }
    const move = loc.pendingActions![playerId];
    actor = { id: playerId, name: player.characterName || player.name };
    delete loc.pendingActions![playerId];
    if (move.fight) {
      // The foe may have fallen since the move was sent; the turn is not lost for it.
      if (!fightMoveProblem(campaign, loc, playerId, move.fight)) {
        // A quick spell or a second action leaves the turn with the same hero.
        heroMoves(campaign, loc, playerId, move.fight);
      }
      syncFocusedMirror(campaign);
      await save();
      return true;
    }
    await save();
    await runDungeonMaster(campaignId, actor.name, move.action, { playerId, displayAction: move.display, actionId: move.actionId, say: move.say, combatActor: playerId });
    if (loc.turnState!.classic) await noteTelling(campaignId, loc.id, actor.name, move.display || move.action);
    await advanceCombatAndRunEnemies(campaignId, loc.id);
    return true;
  } catch (error) {
    serverError("Rounds", `Round failed for campaign: ${campaignId}`, error);
    await reportFailure(campaignId, error, actor);
    return false;
  } finally {
    setTelling(campaignId, undefined);
    release();
  }
}

/** Have the storyteller tell a round, or how the fight ended. If it cannot, the fight goes on and this round is told with the next. */
async function tellRound(campaign: Campaign, loc: Location): Promise<boolean> {
  const over = loc.turnState!.telling === "end";
  const heroes = campaign.players.filter((p) => p.locationId === loc.id && !p.away).map((p) => p.id);
  let failure: unknown;
  try {
    await runDungeonMaster(campaign.id, over ? "Fight's end" : "Round's end", fightBrief(campaign, loc), { hiddenUserMessage: true, playerIds: heroes, settled: !over || campaign.players.some((p) => heroes.includes(p.id) && p.canAct !== false) });
  } catch (error) { failure = error; }
  const now = await getCampaign(campaign.id), place = now.locations?.find((l) => l.id === loc.id);
  if (place) roundTold(now, place, !failure);
  // The next round's telling covers this one, so there is nothing for the host to retry.
  if (failure && !over && now.narrationFailure) now.narrationFailure = undefined;
  syncFocusedMirror(now);
  await saveCampaign(now);
  if (failure && over) throw failure;
  if (failure) serverError("Rounds", `A round could not be told for campaign: ${campaign.id}; the fight goes on`, failure);
  else await closeBeat(campaign.id, loc.id);
  return true;
}

async function noteTelling(campaignId: string, locationId: string, who: string, what: string) {
  const campaign = await getCampaign(campaignId), loc = campaign.locations?.find((l) => l.id === locationId);
  if (!loc?.turnState?.classic) return;
  noteTold(loc, who, what);
  await saveCampaign(campaign);
}

/**
 * Players see THAT it broke and what to do, never the provider's raw reply: it
 * can echo the request back, headers included. The full text stays in the log.
 */
async function reportFailure(campaignId: string, error: unknown, actor?: { id: string; name: string }) {
  const { status, code } = (error || {}) as { status?: unknown; code?: unknown };
  const detail = [typeof status === "number" ? `HTTP ${status}` : "", typeof code === "string" ? code : ""].filter(Boolean).join(" ");
  try {
    const campaign = await getCampaign(campaignId);
    campaign.dmStatus = undefined;
    campaign.dmPhase = undefined;
    safePushDisplayEvent(campaign, {
      type: "system",
      speaker: "DM Error",
      playerId: actor?.id,
      content: `${actor ? `${actor.name}'s action` : "The round"} couldn't be resolved (the storyteller stumbled${detail ? ` — ${detail}` : ""}). Your previous choices have been restored. The party leader can switch the narration model or retry the turn from the Host tab.`,
    });
    await saveCampaign(campaign);
    serverLog("Rounds", `Failure reported to the table for ${campaignId}`);
  } catch (saveError) {
    serverError("Rounds", `Could not report the failure for campaign: ${campaignId}`, saveError);
  }
}
