import { NextResponse } from "next/server";
import { getCampaign, getCampaignLock, saveCampaign, safePushDisplayEvent, ensureLocations, getFocusedLocation, getPlayerLocation, applyFocus, leaveSeat, ownsSeat, reconcilePresence, claimHostSession, isHostSessionToken, isHostHeartbeatActive, seatIsAway, logCampaignEvent, archiveTomeEdit } from "@/lib/campaign/store";
import { listChatTargets, DEFAULT_CHAT_TARGET_ID, isChatTargetConfigured } from "@/lib/aqua/client";
import { observeTable } from "@/lib/aqua/presence";
import { runRounds } from "@/lib/aqua/rounds";
import { effectiveDeadline, forScreens, projectLive, reportPlayback, setTelling } from "@/lib/campaign/live";
import { runDungeonMaster, repaintBackdrop, advanceCombatAndRunEnemies, closeBeat, serverLog, serverError, getHousekeepingStatus, retryHousekeepingNow } from "@/lib/aqua/chat";
import { turnMode, eligiblePlayerIdsInLocation, getActiveLocation, hasStory, ENEMY_SLOT } from "@/lib/campaign/turns";
import type { Campaign } from "@/lib/campaign/types";
import { isValidVoiceId } from "@/lib/tts/voices";
import { ttsApiConfig } from "@/lib/tts/provider";
import { MUSIC_THEMES, type MusicTheme } from "@/lib/campaign/musicTheme";

export const dynamic = "force-dynamic";

/**
 * Who may perform each party action.
 *
 *   leader — only the current party leader (the single player host). When no
 *            leader is set yet, any joined player qualifies: an unowned
 *            campaign has no host role to protect, and this preserves the
 *            original `start` semantics exactly.
 *   host   — the player host OR the live TV screen. The TV owns the stage
 *            controls in the Director's Drawer; the leader has the same powers
 *            from their phone.
 *   tv     — the TV screen only (its own telemetry and deadline backstops).
 *   player — any joined player, acting for themselves.
 *   open   — read-only, or self-gating (claimHost sits behind a user prompt).
 *
 * Declared as ONE table on purpose. With the check written inline per handler,
 * force-resolve, skip-turn, nudge, settings, reset-turn, set-background and
 * message editing all shipped with no check at all — anyone who could reach the
 * LAN and guess a campaign id could drive another table's session. An action
 * missing from this table falls through to `leader`, so a newly added action
 * fails closed instead of shipping open.
 */
type PartyAuthority = "leader" | "host" | "tv" | "player" | "open";

const ACTION_AUTHORITY: Record<string, PartyAuthority> = {
  start: "host",
  switchModel: "leader",
  transferHost: "leader",
  retryHousekeeping: "leader",
  retryFailedTurn: "host",
  sway: "host",
  nudge: "host",
  resolveRound: "host",
  skipTurn: "host",
  resetTurn: "host",
  setBackground: "host",
  updateSettings: "host",
  setCharacterVoice: "player",
  setMusicTheme: "host",
  editMessage: "host",
  editEvent: "host",
  presenting: "tv",
  leave: "player",
  claimHost: "open",
  listChatTargets: "open",
  housekeepingStatus: "open"
};

const AUTHORITY_MESSAGE: Record<PartyAuthority, string> = {
  leader: "Only the party leader can do that",
  host: "Only the host screen or the party leader can do that",
  tv: "Only the host screen can do that",
  player: "You must be seated at this table to do that",
  open: "Not permitted"
};

/** The one gate every action passes (see ACTION_AUTHORITY). Returns the refusal, if any. */
function authorize(subject: Campaign, action: string, body: Record<string, unknown>) {
  const authority: PartyAuthority = ACTION_AUTHORITY[action] ?? "leader";
  if (authority === "open") return undefined;
  const actorId = String(body.playerId || "");
  const hostToken = String(body.hostToken || "").trim();
  const actor = actorId && subject.players.find(player => player.id === actorId);
  const isJoinedPlayer = !!actor && ownsSeat(actor, body.seatToken) && (!actor.left || action === "leave");
  // No leader claimed yet → any seated player counts as the host.
  const isLeader = isJoinedPlayer && (!subject.partyLeaderId || subject.partyLeaderId === actorId);
  const isTv = !!hostToken && isHostSessionToken(subject.id, hostToken);
  // A disconnected leader cannot recover a stalled fight. The current TV
  // can replay that same turn while the leader is away, never switch models.
  if (action === "retryFailedTurn" && !isLeader && isTv) {
    const leader = subject.players.find(p => p.id === subject.partyLeaderId);
    if (!isHostHeartbeatActive(subject.id) || (leader && !seatIsAway(subject.id, leader))) {
      return NextResponse.json({ error: "The party leader can retry this turn from their phone." }, { status: 403 });
    }
  }
  const allowed =
    authority === "leader" ? isLeader
      : authority === "host" ? (isLeader || isTv)
        : authority === "tv" ? isTv
          : isJoinedPlayer;
  if (allowed) return undefined;
  serverLog("API party", `Rejected unauthorized '${action}' on campaign ${subject.id} (needs ${authority})`);
  void logCampaignEvent(subject.id, "WARN", "Host", "Unauthorized party action rejected", {
    action,
    requiredAuthority: authority,
    actorPlayerId: actorId || undefined,
    actorIsJoined: isJoinedPlayer,
    hadHostToken: !!hostToken
  });
  return NextResponse.json({ error: AUTHORITY_MESSAGE[authority] }, { status: 403 });
}

export async function POST(request: Request) {
  let campaignId = "";
  let action = "";
  try {
    const body = await request.json().catch(() => ({}));
    campaignId = String(body.campaignId || "");
    action = String(body.action || "");
    serverLog("API party", `Incoming POST request | Campaign: ${campaignId} | Action: ${action}`);
    if (!campaignId || !action) return NextResponse.json({ error: "campaignId and action are required" }, { status: 400 });

    // Read-only projections are served WITHOUT taking the campaign lock. Both
    // are polled by the Director's Drawer, and a running turn holds the lock for
    // its whole duration — so queueing these behind it made the drawer's own
    // status requests hang for as long as the turn took, which is precisely
    // when a host most wants to read them.
    if (action === "listChatTargets" || action === "housekeepingStatus") {
      const campaign = await getCampaign(campaignId);
      if (action === "housekeepingStatus") {
        return NextResponse.json({ status: getHousekeepingStatus(campaign) });
      }
      // alias + label + model only — never base URLs or API keys. The current
      // selection is included so the UI can mark it, along with the outstanding
      // narration failure so both surfaces can show WHY the host is being asked
      // to pick, and offer the retry.
      const targets = listChatTargets();
      const { payload, ...failure } = campaign.narrationFailure || {};
      return NextResponse.json({
        targets,
        selectedChatTargetId: campaign.selectedChatTargetId || DEFAULT_CHAT_TARGET_ID,
        // False when an .env edit removed the alias this campaign is pinned to:
        // narration silently runs on the default, and the UI should say so
        // rather than showing a selector stuck on a target that is gone.
        selectedTargetConfigured: isChatTargetConfigured(campaign.selectedChatTargetId),
        narrationFailure: campaign.narrationFailure
          ? { ...failure, canRetry: !!payload && !campaign.dmStatus }
          : undefined
      });
    }

    // A new TV must be able to take over even halfway through a slow call.
    if (action === "claimHost") {
      const token = String(body.hostToken || "").trim();
      if (!token) return NextResponse.json({ error: "hostToken is required" }, { status: 400 });
      await getCampaign(campaignId);
      claimHostSession(campaignId, token);
      return NextResponse.json({ ok: true });
    }
    // A second tap or a lost start acknowledgement can be answered from
    // the running opening, without waiting behind the first provider call.
    if (action === "start" || action === "retryFailedTurn") {
      const campaign = await getCampaign(campaignId, "table");
      const denied = authorize(campaign, action, body);
      if (denied) return denied;
      if (action === "start" && campaign.status === "active" && (!body.retryOpening || campaign.dmStatus || hasStory(campaign))) {
        return NextResponse.json({ campaign: forScreens(campaign) });
      }
      if (action === "retryFailedTurn" && campaign.dmStatus) return NextResponse.json({ error: "The Weaver is already working." }, { status: 409 });
    }

    // These must not wait for the storyteller either, so they stay outside the lock.
    if (action === "presenting" || action === "resolveRound") {
      const campaign = ensureLocations(await getCampaign(campaignId, "table"));
      const denied = authorize(campaign, action, body);
      if (denied) return denied;
      if (action === "presenting") {
        // What the TV still has to play. Phones in those places stay locked and their timers wait.
        const order = Number.isSafeInteger(body.sequence) ? { host: String(body.hostToken), sequence: Number(body.sequence) } : undefined;
        reportPlayback(campaignId, { active: !!body.active, locationIds: Array.isArray(body.locationIds) ? body.locationIds.map(String) : undefined }, Date.now(), order);
        return NextResponse.json({ ok: true });
      }
      // Go with whoever has decided: the leader's "go now", or the TV when a round's time is up.
      const loc = campaign.locations!.find((l) => l.id === String(body.locationId || "")) || getPlayerLocation(campaign, String(body.playerId || ""));
      const due = Date.parse(projectLive(campaign).locations!.find((l) => l.id === loc.id)?.turnState?.deadlineAt || "");
      if (campaign.status === "active" && turnMode(loc) === "exploration" &&
          (!body.auto || (Date.now() > due && (!body.deadlineAt || Date.parse(String(body.deadlineAt)) === due)))) runRounds(campaignId, loc.id);
      return NextResponse.json({ ok: true });
    }

    const release = await getCampaignLock(campaignId).acquire();
    let handedOff = false;
    // Hand the currently held lock directly to background work. Releasing
    // and queueing again allowed a second start/retry to slip between them.
    const background = (task: () => Promise<void>) => {
      handedOff = true;
      void task().catch(err => serverError("API party background", `Failed to finish ${action} for ${campaignId}`, err))
        .finally(() => { release(); runRounds(campaignId); });
    };

    try {
      const denied = authorize(await getCampaign(campaignId), action, body);
      if (denied) return denied;

      if (action === "start") {
        const campaign = await getCampaign(campaignId);

        const resuming = campaign.status === "active" && body.retryOpening === true && !campaign.dmStatus && !hasStory(campaign)
          && (body.failureAt || "") === (campaign.narrationFailure?.at || "");
        if (campaign.status === "active" && !resuming) return NextResponse.json({ campaign: forScreens(campaign) });
        if (campaign.status !== "lobby" && !resuming) return NextResponse.json({ error: "This adventure has ended." }, { status: 409 });
        if (reconcilePresence(campaign)) await saveCampaign(campaign);
        if (campaign.players.some(p => !p.away && p.status === "Generating profile...")) {
          observeTable(campaign);
          return NextResponse.json({ error: "Wait for the remaining character sheets to finish." }, { status: 409 });
        }
        if (!campaign.players.some(p => !p.away)) return NextResponse.json({ error: "Wait for at least one player to reconnect." }, { status: 409 });
        // Lobby seats that never entered the opening get a proper arrival,
        // not a departure from a story they were never in.
        for (const player of campaign.players) player.arrivalPending = player.away || undefined;
        campaign.status = "active";
        campaign.dmStatus = "Preparing the initial scenario...";
        campaign.dmPhase = "signal";
        campaign.overview = "The Dungeon Master is preparing the opening scene...";
        campaign.currentScene = "A quiet chamber where legends begin. The air is thick with anticipation.";
        await saveCampaign(campaign);

        const opener = [
          "Start the couch campaign now.",
          campaign.campaignType === "dnd"
            ? `Campaign type: Dungeons & Dragons (${campaign.rulesMode === "full" ? "full 5e rules" : "rules-light D&D"}).`
            : "Campaign type: standard tabletop RPG, not D&D. Preserve the setup's genre and do not add fantasy/D&D assumptions unless already present.",
          "Batch independent setup tools together. Read required results before finishing:",
          "1. Call generate_image for the opening background, and call update_location to seed the opening scene's objects, cover, exits, hazards, and a few useful narrative zones.",
          "2. Call write_campaign_file for quest_log.md (one goal, 2-4 short things to do first), and write_campaign_file for storyline.md with your private arc (chapters, intended ending, 'Current: Chapter 1').",
          "3. If no ending/goal exists, decide hidden high-level win/loss conditions in storyline.md but do not put them in quest_log.md.",
          "4. Preserve the generated player profiles. Fill only missing inventory, abilities, status, and stats; do not replace their established identities or gear. Put phone choices in narrate_turn playerActions.",
          "5. Read the PRIVATE CAST PLAN. Introduce only opening characters whose triggers fit this scene, using npcUpdates with their exact plannedNpcId and name. This promotes them into the visible roster; unintroduced cast members must remain completely secret. Portraits are generated only after promotion.",
          "6. Call set_ambience for the opening scene's mood" + (campaign.musicTheme ? "." : ", and call set_theme ONCE with the campaign's genre score."),
          "7. END by calling narrate_turn EXACTLY ONCE with the opening story beats, title, currentScene, overview, playerActions, and partyActions. Do not write prose or JSON outside of narrate_turn.",
          campaign.isRandomized ? "Surprise campaign: invent a creative campaign title and pass it as narrate_turn's title." : "",
          campaign.startingStory.trim() ? `Starting background story to adapt (the players have read it, so do not retell it; start with them in the scene): ${campaign.startingStory}` : "No starting story was provided; adapt the joined player backgrounds into an opening scene."
        ].filter(Boolean).join("\n");

        background(async () => {
          await runDungeonMaster(campaignId, "Party Leader", opener, { hiddenUserMessage: true });
        });

        return NextResponse.json({ campaign: forScreens(campaign) });
      }

      if (action === "sway") {
        const guidance = String(body.guidance || "").trim();
        if (!guidance) return NextResponse.json({ error: "guidance is required" }, { status: 400 });
        serverLog("API party", `Swaying campaign: ${campaignId} | Guidance: "${guidance}"`);
        const result = await runDungeonMaster(campaignId, "Game Master", `Game Master guidance: ${guidance}`, { hiddenUserMessage: true });
        // A fight may have broken out with a foe to move first.
        runRounds(campaignId);
        return NextResponse.json(result);
      }

      if (action === "nudge") {
        serverLog("API party", `Nudge (repaint backdrop) for campaign: ${campaignId}`);
        const before = await getCampaign(campaignId);
        if (before.status !== "active") {
          return NextResponse.json({ error: "Can only nudge an active campaign" }, { status: 400 });
        }
        // Pure visual refresh: the scene-director reuses a fitting past backdrop
        // or paints a fresh one. No story turn, so pending choices are untouched.
        const campaign = await repaintBackdrop(campaignId, { force: true });
        return NextResponse.json({ campaign: forScreens(campaign) });
      }

      if (action === "skipTurn") {
        // Advance the ACTIVE location's combat past an idle/absent active player.
        const campaign = await getCampaign(campaignId);
        ensureLocations(campaign);
        const loc = campaign.locations!.find((l) => l.id === String(body.locationId || "")) || getActiveLocation(campaign) || getFocusedLocation(campaign);
        if (campaign.status !== "active" || turnMode(loc) !== "combat") {
          return NextResponse.json({ campaign: forScreens(campaign) });
        }
        if (reconcilePresence(campaign)) await saveCampaign(campaign);
        if (!eligiblePlayerIdsInLocation(campaign, loc.id).length) return NextResponse.json({ campaign: forScreens(campaign) });
        // A timeout from an earlier TV poll may cross an accepted move.
        const latest = projectLive(campaign).locations?.find(place => place.id === loc.id);
        if (latest?.pendingActions?.[loc.turnState?.activeId || ""]) {
          runRounds(campaignId);
          return NextResponse.json({ campaign: forScreens(campaign) });
        }
        if (body.auto && body.activeId && body.activeId !== loc.turnState?.activeId) return NextResponse.json({ campaign: forScreens(campaign) });
        const due = effectiveDeadline(campaign, loc);
        if (body.auto && (!(Date.now() > Date.parse(due || "")) || (body.deadlineAt && body.deadlineAt !== due))) return NextResponse.json({ campaign: forScreens(campaign) });
        if (loc.turnState?.advancePending || loc.turnState?.telling || loc.turnState?.activeId === ENEMY_SLOT || loc.turnState?.foes?.includes(loc.turnState.activeId || "")) {
          // Not a player's turn: something was interrupted, so pick the fight up where it stopped.
          runRounds(campaignId);
          return NextResponse.json({ campaign: forScreens(campaign) });
        }
        const activeId = loc.turnState?.activeId;
        const actor = campaign.players.find((p) => p.id === activeId);
        if (actor) {
          safePushDisplayEvent(campaign, {
            type: "system",
            speaker: "SYSTEM",
            content: `${actor.characterName || actor.name} hesitates — the moment slips past.`
          });
          await saveCampaign(campaign);
        }
        serverLog("API party", `Skipping combat turn for ${campaignId}/${loc.id} (active=${activeId}, auto=${!!body.auto})`);
        const fresh = await advanceCombatAndRunEnemies(campaignId, loc.id, false);
        runRounds(campaignId);
        return NextResponse.json({ campaign: forScreens(fresh) });
      }

      if (action === "leave") {
        const campaign = await getCampaign(campaignId);
        ensureLocations(campaign);
        const pid = String(body.playerId || "");
        const player = campaign.players.find((p) => p.id === pid);
        if (campaign.status === "completed" || !player || player.left) return NextResponse.json({ campaign: forScreens(campaign) });
        leaveSeat(campaign, player, true);
        safePushDisplayEvent(campaign, {
          type: "system", speaker: "SYSTEM", about: [pid], locationId: player.locationId,
          content: `${player.characterName || player.name} steps away from the table.`
        });
        await saveCampaign(campaign);
        if (campaign.status === "active") runRounds(campaignId);
        observeTable(campaign);
        return NextResponse.json({ campaign: forScreens(campaign) });
      }

      if (action === "editMessage") {
        const campaign = await getCampaign(campaignId);
        const messageId = String(body.messageId || "");
        const content = String(body.content || "");
        serverLog("API party", `Editing assistant message: ${messageId} in campaign: ${campaignId}`);
        const message = campaign.messages.find((item) => item.id === messageId && item.role === "assistant");
        if (!message) return NextResponse.json({ error: "Assistant message not found" }, { status: 404 });
        message.content = content;
        await saveCampaign(campaign);
        return NextResponse.json({ campaign: forScreens(campaign) });
      }

      if (action === "editEvent") {
        const campaign = await getCampaign(campaignId);
        const eventId = String(body.eventId || "");
        const newContent = String(body.content || "");
        serverLog("API party", `Editing event: ${eventId} in campaign: ${campaignId}`);
        const event = campaign.displayEvents.find((e) => e.id === eventId);
        if (!event) return NextResponse.json({ error: "Event not found" }, { status: 404 });
        
        const oldContent = event.content || "";
        event.content = newContent;

        // Sync with assistant messages
        for (let i = campaign.messages.length - 1; i >= 0; i--) {
          const msg = campaign.messages[i];
          if (msg.role === "assistant") {
            try {
              const startIdx = msg.content.indexOf("{");
              const endIdx = msg.content.lastIndexOf("}");
              if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
                const jsonStr = msg.content.substring(startIdx, endIdx + 1);
                const parsed = JSON.parse(jsonStr);
                let updated = false;
                if (parsed && Array.isArray(parsed.story)) {
                  for (const segment of parsed.story) {
                    if (segment && segment.content === oldContent && (!event.speaker || segment.speaker === event.speaker)) {
                      segment.content = newContent;
                      updated = true;
                    }
                  }
                }
                if (updated) {
                  msg.content = msg.content.substring(0, startIdx) + JSON.stringify(parsed) + msg.content.substring(endIdx + 1);
                  break;
                }
              }
            } catch (err) {
              // ignore
            }

            if (msg.content.trim() === oldContent.trim()) {
              msg.content = newContent;
              break;
            }
          }
        }

        await saveCampaign(campaign);
        await archiveTomeEdit(campaign, event);
        return NextResponse.json({ campaign: forScreens(campaign) });
      }

      if (action === "resetTurn") {
        // Host-triggered recovery for a stuck turn (item #1): force-clear
        // dmStatus/dmPhase and restore whatever choices were on the table
        // before the stuck turn, without waiting for the stale-status timeout.
        // Use when a DM call is abandoned mid-retry (server restart, crashed
        // process) and the table is frozen with a permanent "weaving" lock.
        const campaign = await getCampaign(campaignId);
        if (!campaign.dmStatus) return NextResponse.json({ campaign: forScreens(campaign) });
        serverLog("API party", `Host force-reset a stuck turn for campaign: ${campaignId}`);
        campaign.dmStatus = undefined;
        campaign.dmPhase = undefined;
        setTelling(campaignId, undefined);
        safePushDisplayEvent(campaign, {
          type: "system",
          speaker: "SYSTEM",
          content: "The host reset a stalled turn — the table is unstuck."
        });
        await saveCampaign(campaign);
        return NextResponse.json({ campaign: forScreens(campaign) });
      }

      if (action === "setBackground") {
        const campaign = await getCampaign(campaignId);
        const url = String(body.url || "").trim();
        if (!url || !campaign.images.some((img) => img.url === url)) {
          return NextResponse.json({ error: "Unknown background url" }, { status: 400 });
        }
        campaign.currentImageUrl = url;
        await saveCampaign(campaign);
        return NextResponse.json({ campaign: forScreens(campaign) });
      }

      if (action === "setCharacterVoice") {
        const campaign = await getCampaign(campaignId);
        const playerId = String(body.playerId || "");
        if (body.characterId !== playerId) return NextResponse.json({ error: "You can only change your own character voice" }, { status: 403 });
        const voiceId = body.voiceId;
        if (body.delivery !== undefined && !["natural", "robotic"].includes(body.delivery)) return NextResponse.json({ error: "Invalid voice delivery" }, { status: 400 });
        if (typeof voiceId !== "string" || (voiceId !== "" && voiceId !== "none" && !ttsApiConfig().voices.includes(voiceId)))
          return NextResponse.json({ error: "Choose an available voice, Automatic, or None" }, { status: 400 });
        campaign.ttsCharacterVoices ||= {};
        if (!voiceId) delete campaign.ttsCharacterVoices[playerId];
        else campaign.ttsCharacterVoices[playerId] = { voiceId, source: "manual", ...((body.delivery || campaign.ttsCharacterVoices[playerId]?.delivery) ? { delivery: body.delivery || campaign.ttsCharacterVoices[playerId]?.delivery } : {}) };
        await saveCampaign(campaign);
        return NextResponse.json({ campaign: forScreens(campaign) });
      }

      if (action === "updateSettings") {
        const campaign = await getCampaign(campaignId);
        serverLog("API party", `Updating settings for campaign: ${campaignId}`);
        if (body.showQuestOnTV !== undefined) campaign.showQuestOnTV = !!body.showQuestOnTV;
        if (body.showQuestOnController !== undefined) campaign.showQuestOnController = !!body.showQuestOnController;
        if (body.showPartyInventories !== undefined) campaign.showPartyInventories = !!body.showPartyInventories;
        if (body.showPartyAbilities !== undefined) campaign.showPartyAbilities = !!body.showPartyAbilities;
        if (body.showHeroAbilities !== undefined) campaign.showHeroAbilities = !!body.showHeroAbilities;
        if (body.showNpcInventories !== undefined) campaign.showNpcInventories = !!body.showNpcInventories;
        if (body.showNpcAbilities !== undefined) campaign.showNpcAbilities = !!body.showNpcAbilities;
        if (body.ttsEnabled !== undefined) campaign.ttsEnabled = !!body.ttsEnabled;
        if (body.ttsVolume !== undefined) {
          const volume = Number(body.ttsVolume);
          if (!Number.isFinite(volume)) return NextResponse.json({ error: "Voice volume must be a number" }, { status: 400 });
          campaign.ttsVolume = Math.max(0, Math.min(1, volume));
        }
        if (body.ttsVoiceId !== undefined) {
          const voiceId = String(body.ttsVoiceId || "").trim();
          if (!voiceId) campaign.ttsVoiceId = undefined;
          else if (!isValidVoiceId(voiceId) || !ttsApiConfig().voices.includes(voiceId)) return NextResponse.json({ error: "Invalid voice" }, { status: 400 });
          else campaign.ttsVoiceId = voiceId;
        }
        if (body.ttsCharacterVoice !== undefined) {
          const { characterId, voiceId, delivery } = body.ttsCharacterVoice || {};
          if (delivery !== undefined && !["natural", "robotic"].includes(delivery)) return NextResponse.json({ error: "Invalid voice delivery" }, { status: 400 });
          const known = [...campaign.players, ...campaign.storyCharacters.filter(c => c.status !== "Future NPC")].some(c => c.id === characterId);
          if (!known || typeof voiceId !== "string" || (voiceId && voiceId !== "none" && !ttsApiConfig().voices.includes(voiceId))) return NextResponse.json({ error: "Choose an introduced character and an available API voice or None" }, { status: 400 });
          campaign.ttsCharacterVoices ||= {};
          if (!voiceId) delete campaign.ttsCharacterVoices[characterId];
          else campaign.ttsCharacterVoices[characterId] = { voiceId, source: "manual", ...((delivery || campaign.ttsCharacterVoices[characterId]?.delivery) ? { delivery: delivery || campaign.ttsCharacterVoices[characterId]?.delivery } : {}) };
        }
        await saveCampaign(campaign);
        return NextResponse.json({ campaign: forScreens(campaign) });
      }

      if (action === "setMusicTheme") {
        const campaign = await getCampaign(campaignId);
        const theme = String(body.theme || "").trim();
        if (theme && !MUSIC_THEMES.includes(theme as MusicTheme)) {
          return NextResponse.json({ error: "Unknown music theme" }, { status: 400 });
        }
        campaign.musicThemeOverride = theme ? theme : undefined;
        await saveCampaign(campaign);
        void logCampaignEvent(campaignId, "INFO", "Host", "Campaign theme override changed", {
          theme: campaign.musicThemeOverride || "automatic"
        });
        return NextResponse.json({ campaign: forScreens(campaign) });
      }

      if (action === "switchModel") {
        // Manual narration target switch after a provider failure. MANUAL ONLY
        // — never auto-failed-over. Party-leader authority is enforced by the
        // gate at the top of this handler.
        const campaign = await getCampaign(campaignId);
        const playerId = String(body.playerId || "");
        const targetId = String(body.targetId || "").trim();
        const targets = listChatTargets();
        const candidate = targets.find((t) => t.id === targetId);
        if (!candidate) {
          return NextResponse.json({ error: "Unknown narration target" }, { status: 400 });
        }
        // Narration is entirely tool-driven (narrate_turn ends every turn and
        // all state changes go through tools), so a target declared without tool
        // support cannot narrate at all. Refuse it here rather than letting the
        // host switch onto it and discover a 400 "does not support tools" on
        // their next turn — which is exactly how this went wrong before.
        if (!candidate.supportsTools) {
          return NextResponse.json(
            { error: `${candidate.label} is configured as not supporting tool calling, which narration requires — pick another target` },
            { status: 400 }
          );
        }
        const previousTargetId = campaign.selectedChatTargetId || DEFAULT_CHAT_TARGET_ID;
        if (previousTargetId === targetId) {
          return NextResponse.json({ campaign: forScreens(campaign) });
        }
        campaign.selectedChatTargetId = targetId === DEFAULT_CHAT_TARGET_ID ? undefined : targetId;
        await saveCampaign(campaign);
        const target = targets.find((t) => t.id === targetId);
        serverLog("API party", `Host ${playerId} switched narration target ${previousTargetId} → ${targetId} for campaign: ${campaignId}`);
        void logCampaignEvent(campaignId, "INFO", "Provider", "Narration target switched", {
          actorPlayerId: playerId,
          from: previousTargetId,
          to: targetId,
          toLabel: target?.label,
          toModel: target?.model,
          // Why the host switched. Falls back to the failure that prompted it,
          // so the log explains the change even when the UI sent no reason.
          reason: String(body.reason || "").trim().slice(0, 200) ||
            (campaign.narrationFailure
              ? `after ${campaign.narrationFailure.code || campaign.narrationFailure.status || "a failure"} on ${campaign.narrationFailure.targetId}`
              : "host switch")
        });
        return NextResponse.json({ campaign: forScreens(campaign) });
      }

      if (action === "transferHost") {
        // Transfer the SINGLE player-host/party-leader role to another joined
        // player. Exclusive transfer — the current host loses authority
        // immediately. Party-leader authority is enforced by the gate at the top
        // of this handler. The live-TV hostToken system is separate and
        // unaffected.
        const campaign = await getCampaign(campaignId);
        const playerId = String(body.playerId || "");
        const targetPlayerId = String(body.targetPlayerId || "").trim();
        if (!targetPlayerId) {
          return NextResponse.json({ error: "targetPlayerId is required" }, { status: 400 });
        }
        if (targetPlayerId === playerId) {
          return NextResponse.json({ error: "You are already the host" }, { status: 400 });
        }
        const target = campaign.players.find((p) => p.id === targetPlayerId);
        if (!target) {
          return NextResponse.json({ error: "Target player is not in this campaign" }, { status: 400 });
        }
        if (target.away) {
          return NextResponse.json({ error: "Target player is currently away — pick an active player" }, { status: 400 });
        }
        const previousLeaderId = campaign.partyLeaderId;
        campaign.partyLeaderId = targetPlayerId;
        safePushDisplayEvent(campaign, {
          type: "system",
          speaker: "SYSTEM",
          content: `The host role passes to ${target.characterName || target.name}.`
        });
        await saveCampaign(campaign);
        serverLog("API party", `Host role transferred ${previousLeaderId} → ${targetPlayerId} for campaign: ${campaignId}`);
        void logCampaignEvent(campaignId, "INFO", "Host", "Host role transferred", {
          actorPlayerId: playerId,
          fromPlayerId: previousLeaderId,
          toPlayerId: targetPlayerId,
          toName: target.characterName || target.name
        });
        return NextResponse.json({ campaign: forScreens(campaign) });
      }

      if (action === "retryHousekeeping") {
        // Manual housekeeping retry: clears the failure cooldown/budget and
        // STARTS one sweep. Party-leader authority comes from the gate above.
        // The sweep runs detached — it must never hold up the table — so this
        // returns the pre-sweep status and the host refreshes to see the result.
        const playerId = String(body.playerId || "");
        const result = await retryHousekeepingNow(campaignId);
        serverLog("API party", `Host ${playerId} manually retried housekeeping for campaign: ${campaignId} (started=${result.ran})`);
        return NextResponse.json(result);
      }

      if (action === "retryFailedTurn") {
        // Replay the exact turn that exhausted its retries, on whatever target
        // is selected NOW. This is the other half of manual recovery: switching
        // the model alone doesn't un-stick a turn the table already lost, and
        // the composed action string can't be rebuilt from the restored choices
        // (an exploration round folds every lock-in into one prompt), so it was
        // preserved on campaign.narrationFailure.payload when the turn died.
        //
        // Never replays automatically and never re-runs a turn that succeeded:
        // narrationFailure is cleared by any successful turn.
        const campaign = await getCampaign(campaignId);
        const playerId = String(body.playerId || "");
        const failure = campaign.narrationFailure;
        if (!failure?.payload) {
          return NextResponse.json({ error: "There is no failed turn to retry" }, { status: 400 });
        }
        if (campaign.status !== "active" || (body.failureAt && body.failureAt !== failure.at)) {
          return NextResponse.json({ error: "The table has moved on. Check the current turn." }, { status: 409 });
        }
        if (campaign.dmStatus) {
          return NextResponse.json({ error: "The Weaver is already working — wait for this turn to finish" }, { status: 409 });
        }
        const { playerName, action: failedAction, playerIds, locationId } = failure.payload;
        if (reconcilePresence(campaign)) await saveCampaign(campaign);
        if (!campaign.players.some(p => !p.away && (!locationId || p.locationId === locationId))) {
          return NextResponse.json({ error: "Wait for someone in this scene to reconnect." }, { status: 409 });
        }
        const targetId = campaign.selectedChatTargetId || DEFAULT_CHAT_TARGET_ID;
        serverLog("API party", `Host ${playerId} retrying the failed turn for campaign ${campaignId} on target ${targetId}`);
        void logCampaignEvent(campaignId, "INFO", "Narration", "Failed turn retry requested", {
          actorPlayerId: playerId,
          target: targetId,
          originalFailure: { at: failure.at, targetId: failure.targetId, code: failure.code, status: failure.status }
        });
        // The first attempt already recorded the action. Keep the failure
        // until a successful commit so a restart cannot lose the retry.
        background(async () => {
            const fresh = await getCampaign(campaignId);
            const place = ensureLocations(fresh).locations!.find((l) => l.id === locationId) || getFocusedLocation(fresh);
            if (place.id !== fresh.focusedLocationId) {
              applyFocus(fresh, place);
              await saveCampaign(fresh);
            }
            const actor = place.turnState?.activeId;
            const combatActor = turnMode(place) === "combat" && actor &&
              (playerIds?.includes(actor) || (actor === ENEMY_SLOT && playerName === "Enemies")) ? actor : undefined;
            await runDungeonMaster(campaignId, playerName, failedAction, { hiddenUserMessage: true, playerIds, combatActor });
            // The turn is now truly over: pass it on, exactly as if it had worked the first time.
            if (combatActor) await advanceCombatAndRunEnemies(campaignId, place.id);
            else await closeBeat(campaignId, place.id);
        });
        return NextResponse.json({ retrying: true, target: targetId });
      }

      return NextResponse.json({ error: "Unknown party action" }, { status: 400 });
    } finally {
      if (!handedOff) release();
    }
  } catch (error) {
    serverError("API party", `Error processing party action '${action}' for campaign: ${campaignId}`, error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unknown party error" }, { status: 500 });
  }
}
