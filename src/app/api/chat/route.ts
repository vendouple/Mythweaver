import { NextResponse } from "next/server";
import { runDungeonMaster, resolveExplorationRound, advanceCombatAndRunEnemies, serverLog, serverError } from "@/lib/aqua/chat";
import { getCampaign, getCampaignLock, saveCampaign, safePushDisplayEvent, reconcilePresence, ensureLocations, getPlayerLocation, logCampaignEvent } from "@/lib/campaign/store";
import { createId } from "@/lib/utils/ids";
import { turnMode, allLockedIn, armExplorationDeadline, syncFocusedMirror, isPlayersLocationActive, getActiveLocation } from "@/lib/campaign/turns";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const requestStartedAt = Date.now();
  const requestId = createId("request");
  let lockWaitMs = 0;
  let campaignId = "";
  let playerId = "";
  try {
    const body = await request.json();
    campaignId = String(body.campaignId || "");
    playerId = String(body.playerId || "");
    const action = String(body.action || "");
    serverLog("API chat", `Incoming POST request | Campaign: ${campaignId} | Player: ${playerId} | Action: "${action}"`);
    if (!campaignId || !playerId || !action.trim()) return NextResponse.json({ error: "campaignId, playerId, and action are required" }, { status: 400 });

    const waitingAt = Date.now();
    const release = await getCampaignLock(campaignId).acquire();
    lockWaitMs = Date.now() - waitingAt;
    try {
      const campaign = await getCampaign(campaignId);
      const player = campaign.players.find((item) => item.id === playerId);
      if (!player) return NextResponse.json({ error: "Player not found" }, { status: 404 });
      const playerName = player.characterName || player.name;

      // Lifecycle guard (#8/#15): a stunned/incapacitated/dead player cannot act.
      // The controller already hard-locks; this rejects any stale/forced submit.
      if (player.canAct === false) {
        serverLog("Action Guard", `Rejected action from ${playerName}: canAct=false (${player.status || "incapacitated"})`);
        return NextResponse.json({ campaign, blocked: "cannot-act" });
      }

      const actionId = body.actionId ? String(body.actionId) : undefined;

      // Duplicate check: skip processing if duplicate actionId or exact same action within 45 seconds
      const isActionIdDuplicate = actionId && campaign.messages.some((m) => m.id === actionId);

      const recentUserMsg = [...campaign.messages].reverse().find(
        (m) => m.role === "user" && m.name === playerName
      );
      let isTimeDuplicate = false;
      if (recentUserMsg && recentUserMsg.content === action) {
        const elapsed = Date.now() - new Date(recentUserMsg.createdAt).getTime();
        if (elapsed < 45000) {
          isTimeDuplicate = true;
        }
      }

      if (isActionIdDuplicate || isTimeDuplicate) {
        serverLog("Duplicate Guard", `Ignored duplicate action from ${playerName} (actionId duplicate: ${!!isActionIdDuplicate}, time duplicate: ${isTimeDuplicate})`);
        return NextResponse.json({ campaign });
      }

      const displayAction = body.displayAction ? String(body.displayAction) : undefined;
      const partyActionId = body.partyActionId ? String(body.partyActionId) : undefined;

      // Presence reconcile (#2): mark disconnected players away so they don't
      // block a round, and weave the transition into the timeline.
      const presence = reconcilePresence(campaign);
      for (const id of presence.wentAway) {
        const p = campaign.players.find((x) => x.id === id);
        if (p) safePushDisplayEvent(campaign, { type: "system", speaker: "SYSTEM", content: `${p.characterName || p.name} slips from the weave — disconnected.` });
      }
      for (const id of presence.returned) {
        const p = campaign.players.find((x) => x.id === id);
        if (p) safePushDisplayEvent(campaign, { type: "system", speaker: "SYSTEM", content: `${p.characterName || p.name} returns to the table.` });
      }
      if (presence.wentAway.length || presence.returned.length) await saveCampaign(campaign);

      // ── Turn model (#1), scoped to the acting player's LOCATION (#split) ──
      ensureLocations(campaign);
      const loc = getPlayerLocation(campaign, playerId);

      // Split-party spotlight: locations take turns. Only the group at the
      // active location may act; everyone else is locked until the rotation
      // reaches their scene (their controller shows a waiting banner).
      if (!isPlayersLocationActive(campaign, playerId)) {
        const active = getActiveLocation(campaign);
        serverLog("Turn Guard", `Rejected ${playerName}'s action — the spotlight is at ${active?.name || "another location"}, not ${loc.name}.`);
        return NextResponse.json({ campaign, blocked: "not-your-location" });
      }

      if (turnMode(loc) === "combat") {
        // Sequential initiative: only this location's active player may act.
        if (loc.turnState?.activeId !== playerId) {
          serverLog("Turn Guard", `Rejected ${playerName}'s action — not their turn (active=${loc.turnState?.activeId}).`);
          return NextResponse.json({ campaign, blocked: "not-your-turn" });
        }
        await runDungeonMaster(campaignId, playerName, action, { playerId, displayAction, actionId });
        // Advance initiative in THIS location; run its enemy phase on wrap.
        const fresh = await advanceCombatAndRunEnemies(campaignId, loc.id);
        return NextResponse.json({ campaign: fresh });
      }

      // Exploration: record this player's lock-in in their location; resolve the
      // round once every able + present player THERE has locked in.
      loc.pendingActions = loc.pendingActions || {};
      loc.pendingActions[playerId] = {
        action,
        display: displayAction,
        actionId,
        partyActionId,
        lockedAt: new Date().toISOString()
      };
      armExplorationDeadline(loc);
      // Focus the TV on where the action is happening. The gate above already
      // guaranteed this is the spotlight location (or the party isn't split),
      // so pinning the scheduler here keeps a later split rotating from the
      // scene the story actually left off at.
      campaign.focusedLocationId = loc.id;
      campaign.activeLocationId = loc.id;
      syncFocusedMirror(campaign);
      await saveCampaign(campaign);

      if (allLockedIn(campaign, loc)) {
        const resolved = await resolveExplorationRound(campaignId, loc.id);
        return NextResponse.json({ campaign: resolved });
      }
      return NextResponse.json({ campaign, locked: true });
    } finally {
      release();
    }
  } catch (error) {
    serverError("API chat", `Error processing chat request for campaign: ${campaignId}`, error);
    // Players get to see WHAT broke — never the provider's raw response body.
    // A failed completion's message is `API 401: {…}`, and providers routinely
    // echo the offending request back inside it, headers included; that string
    // used to be written straight into a display event on the TV and every
    // phone. The full text stays in the server console and debug.log.
    const status = typeof (error as { status?: unknown })?.status === "number" ? (error as { status: number }).status : undefined;
    const code = typeof (error as { code?: unknown })?.code === "string" ? (error as { code: string }).code : undefined;
    const detail = [status ? `HTTP ${status}` : null, code].filter(Boolean).join(" ");
    if (campaignId) {
      try {
        const campaign = await getCampaign(campaignId);
        const player = campaign.players.find((item) => item.id === playerId);
        const speaker = player?.characterName || player?.name || "Dungeon Master";
        campaign.dmStatus = undefined;
        campaign.dmPhase = undefined;
        safePushDisplayEvent(campaign, {
          type: "system",
          speaker: "DM Error",
          playerId: player?.id,
          content: `${speaker}'s action couldn't be resolved (the storyteller stumbled${detail ? ` — ${detail}` : ""}). Your previous choices have been restored. The party leader can switch the narration model or retry the turn from the Host tab.`
        });
        await saveCampaign(campaign);
      } catch (saveError) {
        serverError("API chat", `Failed to persist DM error event for campaign: ${campaignId}`, saveError);
      }
    }
    return NextResponse.json(
      { error: `The storyteller stumbled${detail ? ` (${detail})` : ""} — your choices were restored. The host can switch models or retry from the Host tab.` },
      { status: 500 }
    );
  } finally {
    if (campaignId) void logCampaignEvent(campaignId, "INFO", "Narration", "Action request finished", {
      requestId, durationMs: Date.now() - requestStartedAt, lockWaitMs
    });
  }
}
