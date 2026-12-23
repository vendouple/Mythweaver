"use client";
import FightOrder from "./FightOrder";
import FightPanel from "./FightPanel";
import DndSheet from "./DndSheet";
import { nextUp } from "@/lib/campaign/battlefield";
import { splitEntry } from "@/lib/campaign/kit";
import type { FightMove } from "@/lib/campaign/types";
import { isSideNotification } from "@/lib/campaign/notifications";

import { useEffect, useMemo, useRef, useState } from "react";
import type { DisplayEvent, SeatOutcome } from "@/lib/campaign/types";
import { api, accentColor, clearSeat, createActionId, StoredSeat, useCampaignPoll, type ChatTargetOption, type HousekeepingStatus, type NarrationFailure } from "@/lib/client/api";
import { sceneAt } from "@/lib/campaign/scene";
import { occupiedLocations, playingAt } from "@/lib/campaign/turns";
import { playSfx } from "@/lib/client/sfx";
import { renderInline, renderMarkdown } from "@/lib/client/markup";
import { CampaignThemeSettings } from "./CampaignThemeSettings";
import { NarrationSettings } from "./NarrationSettings";
import FateSeal from "./FateSeal";
import { CharacterVoiceSettings } from "./CharacterVoiceSettings";
import { ACCENT_THEMES, applyAccent, currentAccent, initAccent } from "@/lib/client/theme";
import { useThemeSkin } from "@/lib/client/skin";
import DiceTheater, { preloadDice, type DiceRollData } from "@/components/three/DiceTheater";
import StillCountry from "@/components/three/StillCountry";
import { themeVisual } from "@/components/three/themeVisuals";

type Tab = "act" | "sheet" | "party" | "quest" | "director";

/** After new story arrives, how long the TV gets to pick it up before this phone would unlock. */
const PICKUP_MS = 4000;

/** Why the table did not take a move. The words stay in the box. */
const REFUSED: Record<string, string> = {
  "no-target": "That can't be done any more. Pick again.",
  "out-of-reach": "Too far away. Move closer, or use something that reaches.",
  "no-item": "You no longer have that.",
  "no-spell": "Your hero can't do that.",
  "used-up": "You have none of that left. A rest brings it back.",
  "once-a-turn": "Only one of those a turn. Do something else, or finish your turn.",
  "not-a-person": "That spell only holds people.",
  "not-hurt": "They aren't hurt.",
  "telling": "The story moved on while you were writing. See what happened, then send it.",
  "not-your-turn": "It isn't your turn yet. Your words are kept here.",
  "cannot-act": "Your hero can't act right now. Your words are kept here.",
  "not-active": "This tale has ended.",
};
const RESULT: Record<SeatOutcome, string> = { success: "It worked", partial: "It partly worked", failure: "It went wrong" };

/**
 * A live countdown toward a turn/round deadline (turnState.deadlineAt). Ticks
 * locally twice a second so the bar depletes smoothly between server polls. The
 * full window length isn't stored on the turn state, so the first remaining
 * time we observe for a given deadline is treated as ~full — the bar stays
 * proportionally correct regardless of the server's configured timeout, and a
 * re-armed deadline (a new timestamp) resets the span.
 */
function useTurnCountdown(deadlineAt: string | undefined): { frac: number; seconds: number } | null {
  const [now, setNow] = useState(() => Date.now());
  const spanRef = useRef<{ key: string; total: number } | null>(null);
  useEffect(() => {
    if (!deadlineAt) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [deadlineAt]);
  if (!deadlineAt) {
    spanRef.current = null;
    return null;
  }
  const remaining = new Date(deadlineAt).getTime() - now;
  if (!spanRef.current || spanRef.current.key !== deadlineAt) {
    spanRef.current = { key: deadlineAt, total: Math.max(remaining, 1000) };
  } else if (remaining > spanRef.current.total) {
    spanRef.current.total = remaining;
  }
  const frac = Math.max(0, Math.min(1, remaining / spanRef.current.total));
  const seconds = Math.max(0, Math.ceil(remaining / 1000));
  return { frac, seconds };
}

/**
 * The phone becomes the character's talisman: their portrait and pulse up
 * top, the Weaver's latest words in the middle, and their fate — action
 * cards and a free-form voice — under the thumb.
 */
export default function Controller({ seat, onLeave }: { seat: StoredSeat; onLeave: () => void }) {
  const { campaign: live, refresh, lost, reconnecting, hostActive } = useCampaignPoll(seat.campaignId, false, seat.playerId);
  // A phone follows its own hero: when the party splits, this is their scene, not the one on the TV.
  const homeId = live?.players.find((player) => player.id === seat.playerId)?.locationId;
  const campaign = useMemo(() => live && sceneAt(live, homeId), [live, homeId]);
  // The phone wears the same world skin as the TV (D&D always reads as fantasy).
  const worldTheme = campaign?.musicThemeOverride || campaign?.musicTheme || (campaign?.campaignType === "dnd" ? "fantasy" : null);
  useThemeSkin(worldTheme);
  const [tab, setTab] = useState<Tab>("act");
  const draftKey = `mythweaver.draft.${seat.campaignId}.${seat.playerId}`;
  const [composer, setComposer] = useState("");
  const [saying, setSaying] = useState(false);
  // What a player is writing survives a locked screen or a reload.
  useEffect(() => { try { setComposer(localStorage.getItem(draftKey) || ""); } catch { /* Drafts still work without storage. */ } }, [draftKey]);
  const write = (text: string) => {
    setComposer(text);
    try { if (text) localStorage.setItem(draftKey, text); else localStorage.removeItem(draftKey); } catch { /* As above. */ }
  };
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [myDice, setMyDice] = useState<DiceRollData[]>([]);
  const [thrown, setThrown] = useState<string | null>(null);
  const miniDice = myDice[0];
  const [accent, setAccent] = useState("gold");
  const diceSeenRef = useRef<Set<string> | null>(null);

  // Director (party-leader-only) controls: whisper, model switch, host transfer,
  // housekeeping recovery.
  const [sway, setSway] = useState("");
  const [swayBusy, setSwayBusy] = useState(false);
  const [chatTargets, setChatTargets] = useState<ChatTargetOption[]>([]);
  const [selectedTargetId, setSelectedTargetId] = useState<string>("");
  const [switchBusy, setSwitchBusy] = useState(false);
  const [transferTargetId, setTransferTargetId] = useState<string>("");
  const [transferBusy, setTransferBusy] = useState(false);
  const [housekeeping, setHousekeeping] = useState<HousekeepingStatus | null>(null);
  const [housekeepingBusy, setHousekeepingBusy] = useState(false);
  const [narrationFailure, setNarrationFailure] = useState<NarrationFailure | null>(null);
  const [targetConfigured, setTargetConfigured] = useState(true);
  const [retryTurnBusy, setRetryTurnBusy] = useState(false);
  const [directorMsg, setDirectorMsg] = useState<string | null>(null);
  const [nudgeBusy, setNudgeBusy] = useState(false);
  useEffect(() => {
    setAccent(initAccent() || currentAccent());
    preloadDice();
  }, []);

  const me = useMemo(
    () => campaign?.players.find((player) => player.id === seat.playerId) || null,
    [campaign?.players, seat.playerId]
  );
  const isLeader = campaign?.partyLeaderId === seat.playerId;
  const color = accentColor(me?.color);
  const weaving = !!campaign?.dmStatus || (!!live?.telling && live.telling === homeId);
  // Writing ends long before the TV has told the story, and the TV reports what
  // it still has to play. A closed TV goes stale, so it can never lock a table.
  const presenting = !!live && playingAt(live, homeId);
  // Between the two there is a moment when the TV has not picked the story up yet.
  const latestStoryId = campaign?.displayEvents.filter((e) => !e.echo && (e.type === "narration" || e.type === "dialogue") && (!e.locationId || e.locationId === homeId)).at(-1)?.id;
  const heardRef = useRef(latestStoryId);
  const [arriving, setArriving] = useState(false);
  useEffect(() => {
    if (!latestStoryId || heardRef.current === latestStoryId) return;
    const first = heardRef.current === undefined;
    heardRef.current = latestStoryId;
    if (first || !hostActive) return;
    setArriving(true);
    const timer = setTimeout(() => setArriving(false), PICKUP_MS);
    return () => clearTimeout(timer);
    // hostActive only decides whether there is a TV to wait for.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestStoryId]);
  const locked = weaving || presenting || arriving;

  // Structured lifecycle gate: a stunned/incapacitated/dead player cannot act
  // this turn. Undefined = able (back-compat). Drives a hard controller lock.
  const canAct = me ? me.canAct !== false : true;
  const dying = me?.sheet?.dying;
  const downReason = me && me.canAct === false
    ? dying && !dying.stable ? `You are dying: ${dying.made} of 3 saves made, ${dying.failed} of 3 failed. A friend can still heal you` : dying ? "You will live, but you are out cold until somebody heals you" : (me.status || (me.conditions && me.conditions[0]) || "You can't act right now")
    : null;
  // Turn model (#1) — read MY location's turn state (the party may be split).
  const myLoc = campaign?.locations?.find((l) => l.id === me?.locationId);
  const myTurnState = myLoc?.turnState;
  const turnMode = myTurnState?.mode || "exploration";
  const isCombat = turnMode === "combat";
  const activeId = myTurnState?.activeId;
  const myCombatTurn = isCombat && activeId === seat.playerId;
  const activePlayer = campaign?.players.find((p) => p.id === activeId);
  const activeName = activeId === "enemies"
    ? "the enemies"
    : activePlayer ? (activePlayer.characterName || activePlayer.name) : null;
  const foeTurn = isCombat ? campaign?.storyCharacters.find((c) => c.id === activeId) : undefined;
  const lockedIn = !!(me && myLoc?.pendingActions && myLoc.pendingActions[me.id]);
  const pendingCount = myLoc?.pendingActions ? Object.keys(myLoc.pendingActions).length : 0;
  // Turn-timeout bar: the round/turn auto-resolves at turnState.deadlineAt. Show
  // a depleting countdown when it's ticking for THIS player — their combat turn,
  // or an armed exploration round they're part of — so nobody is surprised by a
  // silent auto-resolve. Hidden while the Weaver is working (deadline is stale).
  const countdown = useTurnCountdown(myTurnState?.deadlineAt);
  // In combat you must wait for your turn; in exploration everyone may lock in.
  const turnBlocked = isCombat && !myCombatTurn;
  // Every group can move whenever it likes; the TV shows one of them at a time.
  const split = !!live && occupiedLocations(live).length > 1;
  const screenElsewhere = split && !!live && playingAt(live) && !presenting;
  const myLocName = myLoc?.name;
  const canMove = campaign?.status === "active" && canAct && !locked && !turnBlocked;
  const myMove = me ? campaign?.seatMoves?.[me.id] : undefined;

  // Tell a player it is up to them, even when the phone lies on the table.
  const waiting = canMove && !lockedIn;
  const wasWaiting = useRef<boolean | null>(null);
  useEffect(() => {
    if (!campaign) return;
    const before = wasWaiting.current;
    wasWaiting.current = waiting;
    if (before === null || before || !waiting) return;
    playSfx("your-turn");
    navigator.vibrate?.([60, 50, 110]);
  }, [waiting, campaign]);
  const hurry = waiting && !!countdown && countdown.seconds > 0 && countdown.seconds <= 10;
  useEffect(() => {
    if (!hurry) return;
    playSfx("timer-warning");
    navigator.vibrate?.(90);
  }, [hurry]);

  // Play a compact dice cinematic when the Weaver rolls for *this* player.
  useEffect(() => {
    if (!campaign) return;
    if (!diceSeenRef.current) {
      diceSeenRef.current = new Set(campaign.displayEvents.map((event) => event.id));
      return;
    }
    const seen = diceSeenRef.current;
    for (const event of campaign.displayEvents) {
      if (seen.has(event.id)) continue;
      seen.add(event.id);
      if (event.type === "dice" && event.dice && event.playerId === seat.playerId) {
        const dice = event.dice;
        setMyDice((queue) => [...queue, {
          id: event.id,
          notation: dice.notation,
          reason: dice.reason || event.content || "Fate decides",
          rolls: dice.rolls,
          modifier: dice.modifier,
          total: dice.total,
          d20Mode: dice.d20Mode,
          dc: dice.dc,
          outcome: dice.outcome,
          speaker: event.speaker,
          color,
          isNpc: dice.isNpc
        }]);
      }
    }
  }, [campaign, seat.playerId, color]);

  const latestBeat: DisplayEvent | null = useMemo(() => {
    if (!campaign) return null;
    return (
      [...campaign.displayEvents]
        .reverse()
        .find((event) => !event.echo && !isSideNotification(event) && (!event.locationId || event.locationId === homeId) && (event.type === "narration" || event.type === "dialogue" || event.type === "system")) || null
    );
  }, [campaign, homeId]);

  const myActions = campaign && me ? campaign.playerActions[me.id] || [] : [];
  const partyActions = campaign?.partyActions || [];

  const act = async (prompt: string, display?: string, partyActionId?: string, typed?: "do" | "say", fight?: FightMove) => {
    if (!campaign || !me || sending || !canMove) return;
    setSending(true);
    setSendError(null);
    playSfx("send");
    try {
      const { blocked } = await api.chat({
        campaignId: campaign.id,
        playerId: me.id,
        action: prompt,
        displayAction: display,
        actionId: createActionId(),
        partyActionId,
        fight,
        say: typed === "say"
      });
      // Only words the table took leave the box. A tapped card never touches a draft.
      if (blocked) setSendError(REFUSED[blocked] || "The table could not take that yet. Your words are kept here.");
      else if (typed) write("");
      await refresh();
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "The Weaver did not hear you. Try again.");
    } finally {
      setSending(false);
    }
  };

  /** Start a move from the sheet, after anything already written. */
  const prefill = (start: string) => {
    setTab("act");
    setSaying(false);
    write(composer.trim() ? `${composer.trim()} ${start}` : start);
  };

  const resolveNow = async () => {
    if (!campaign || sending) return;
    setSending(true);
    try {
      await api.party({ campaignId: campaign.id, action: "resolveRound", playerId: seat.playerId });
      await refresh();
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "Could not resolve the round.");
    } finally {
      setSending(false);
    }
  };

  const begin = async () => {
    if (!campaign) return;
    setStarting(true);
    playSfx("confirm");
    try {
      await api.party({ campaignId: campaign.id, action: "start", playerId: seat.playerId });
      await refresh();
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "The tale would not begin.");
    } finally {
      setStarting(false);
    }
  };

  const leave = () => {
    // Best-effort server notice so initiative/lock-ins don't wait on us.
    if (campaign && me) {
      api.party({ campaignId: campaign.id, action: "leave", playerId: me.id }).catch(() => {});
    }
    clearSeat();
    onLeave();
  };

  // Director controls (party leader only) — load targets, the outstanding
  // narration failure, and the housekeeping sweep state when the host tab
  // opens. Re-read whenever the Weaver goes idle too: a turn that dies while
  // the leader is sitting on this tab has to surface without them reopening it,
  // since the whole design is that the table WAITS for a host decision.
  const campaignId = campaign?.id;
  useEffect(() => {
    if (!isLeader || tab !== "director" || !campaignId) return;
    let cancelled = false;
    api.listChatTargets(campaignId).then((res) => {
      if (cancelled) return;
      setChatTargets(res.targets);
      // Seed the dropdown only while it's empty. This refetch also runs whenever
      // the Weaver goes idle, and overwriting the value here would silently
      // throw away a selection the leader had picked but not applied yet — then
      // "Apply" would report success having changed nothing.
      setSelectedTargetId((previous) => previous || res.selectedChatTargetId);
      setTargetConfigured(res.selectedTargetConfigured !== false);
      setNarrationFailure(res.narrationFailure || null);
    }).catch(() => {});
    api.housekeepingStatus(campaignId).then((res) => {
      if (cancelled) return;
      setHousekeeping(res.status);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [isLeader, tab, campaignId, weaving]);

  const nudgeBackdrop = async () => {
    if (!campaign) return;
    setNudgeBusy(true);
    setDirectorMsg(null);
    try {
      await api.party({ campaignId: campaign.id, action: "nudge", playerId: seat.playerId });
      setDirectorMsg("Backdrop nudge sent.");
    } catch (err) {
      setDirectorMsg(err instanceof Error ? err.message : "Could not nudge the backdrop.");
    } finally {
      setNudgeBusy(false);
    }
  };

  const setBackground = async (url: string) => {
    if (!campaign) return;
    setDirectorMsg(null);
    try {
      await api.party({ campaignId: campaign.id, action: "setBackground", playerId: seat.playerId, url });
      await refresh();
    } catch (err) {
      setDirectorMsg(err instanceof Error ? err.message : "Could not change the backdrop.");
    }
  };

  const sendSway = async () => {
    if (!campaign || !sway.trim()) return;
    setSwayBusy(true);
    setDirectorMsg(null);
    try {
      await api.party({ campaignId: campaign.id, action: "sway", guidance: sway.trim(), playerId: seat.playerId });
      setSway("");
      setDirectorMsg("Whisper sent.");
    } catch (err) {
      setDirectorMsg(err instanceof Error ? err.message : "The whisper was lost.");
    } finally {
      setSwayBusy(false);
    }
  };

  const switchModel = async () => {
    if (!campaign || !selectedTargetId) return;
    setSwitchBusy(true);
    setDirectorMsg(null);
    try {
      await api.switchModel(
        campaign.id,
        seat.playerId,
        selectedTargetId,
        narrationFailure ? `host switch after ${narrationFailure.code || narrationFailure.status || "a failure"} on ${narrationFailure.targetId}` : "host switch"
      );
      await refresh();
      setDirectorMsg(
        narrationFailure?.canRetry
          ? "Narration target updated. Retry the failed turn to pick the story back up."
          : "Narration target updated — the next turn uses it."
      );
    } catch (err) {
      setDirectorMsg(err instanceof Error ? err.message : "Could not switch the narration target.");
    } finally {
      setSwitchBusy(false);
    }
  };

  // Replay the exact turn that failed, on whatever target is selected now.
  // Nothing retries on its own — the table deliberately waits for this.
  const retryFailedTurn = async () => {
    if (!campaign) return;
    setRetryTurnBusy(true);
    setDirectorMsg(null);
    try {
      const res = await api.retryFailedTurn(campaign.id, seat.playerId);
      setNarrationFailure(null);
      await refresh();
      setDirectorMsg(`The Weaver is retrying the turn on ${res.target}…`);
    } catch (err) {
      setDirectorMsg(err instanceof Error ? err.message : "Could not retry the failed turn.");
    } finally {
      setRetryTurnBusy(false);
    }
  };

  const transferHost = async () => {
    if (!campaign || !transferTargetId) return;
    if (!confirm(`Transfer the host role to ${campaign.players.find((p) => p.id === transferTargetId)?.characterName || "that player"}? You will lose host authority immediately.`)) return;
    setTransferBusy(true);
    setDirectorMsg(null);
    try {
      await api.transferHost(campaign.id, seat.playerId, transferTargetId);
      setTransferTargetId("");
      await refresh();
      setDirectorMsg("Host role transferred.");
    } catch (err) {
      setDirectorMsg(err instanceof Error ? err.message : "Could not transfer the host role.");
    } finally {
      setTransferBusy(false);
    }
  };

  // Manual memory-housekeeping retry: clears the failure cooldown/budget and
  // STARTS one sweep. The sweep itself runs detached on the server — it must
  // never hold up the table — so this returns as soon as it has kicked off and
  // the result shows up the next time the status is read.
  const retryHousekeeping = async () => {
    if (!campaign) return;
    setHousekeepingBusy(true);
    setDirectorMsg(null);
    try {
      const res = await api.retryHousekeeping(campaign.id, seat.playerId);
      setHousekeeping(res.status);
      setDirectorMsg(
        !res.status.configured
          ? "Housekeeping is off — no fast model is configured."
          : res.status.sweeping && !res.ran
            ? "A sweep is already running — give it a moment."
            : !res.ran
              ? "Nothing to sweep right now."
              : "Sweep started — it runs in the background. Reopen this tab to see the result."
      );
    } catch (err) {
      setDirectorMsg(err instanceof Error ? err.message : "Could not start the memory sweep.");
    } finally {
      setHousekeepingBusy(false);
    }
  };

  /* ------------------------------------------------------------------ */

  if (!campaign || !me) {
    return (
      <div className="controller screen">
        <StillCountry />
        <div className="portal-veil" />
        <div className="loading-center">
          <span className="forge-circle" aria-hidden />
          <p>{reconnecting ? "Reconnecting…" : lost ? "The table is unreachable." : !campaign ? "Finding your seat…" : "Your seat is gone — the saga may have been deleted."}</p>
          {(lost || campaign) && <button className="ghost-button" onClick={leave}>Leave the table</button>}
        </div>
      </div>
    );
  }

  // Lobby waiting room --------------------------------------------------
  if (campaign.status === "lobby") {
    const forging = (me.status || "").toLowerCase().includes("generating");
    return (
      <div className="controller screen lobby-wait">
        <StillCountry theme={themeVisual(worldTheme).key} seed={campaign.joinCode} />
        <div className="portal-veil" />
        {!hostActive ? <div className="net-banner host-down">Waiting for the screen to reconnect…</div> : null}
        <div className="wait-center">
          <div className="wait-portrait" style={{ borderColor: color }}>
            {me.portraitUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={me.portraitUrl} alt={me.characterName || me.name} />
            ) : (
              <span className="forge-circle" aria-hidden />
            )}
          </div>
          <h1 className="wait-name" style={{ color }}>{me.characterName || me.name}</h1>
          <p className="wait-status">
            {forging ? "The Weaver forges your likeness and legend…" : me.status || "Seated. The tale waits."}
          </p>
          {me.background && !forging ? <p className="wait-blurb">{me.background.slice(0, 220)}{me.background.length > 220 ? "…" : ""}</p> : null}

          <div className="wait-party">
            {campaign.players.filter((player) => player.id !== me.id).map((player) => (
              <span key={player.id} className="wait-party-chip" style={{ borderColor: accentColor(player.color) }}>
                {player.characterName || player.name}
              </span>
            ))}
          </div>

          {isLeader ? (
            <button className="summon-button" disabled={starting || forging} onClick={begin}>
              {starting ? "The seal breaks…" : "⟡ Begin the Adventure"}
            </button>
          ) : (
            <p className="wait-hint">The party leader&apos;s phone holds the seal to begin.</p>
          )}
          {sendError ? <div role="alert" className="form-error">{sendError}</div> : null}
          <button className="ghost-button leave" onClick={leave}>Leave the table</button>
        </div>
      </div>
    );
  }

  // Active controller ----------------------------------------------------
  const hp = me.stats.find((stat) => stat.name.toUpperCase() === "HP");
  const otherStats = me.stats.filter((stat) => stat.name.toUpperCase() !== "HP");
  const npcsMet = campaign.storyCharacters.filter(
    (npc) => !npc.claimedByPlayerId && npc.status !== "Future NPC" && (npc.portraitUrl || (npc.stats && npc.stats.length > 0) || npc.status)
  );

  return (
    <div className="controller screen active" style={{ ["--seat-color" as any]: color }}>
      {reconnecting ? (
        <div className="net-banner reconnecting">Reconnecting…</div>
      ) : !hostActive ? (
        <div className="net-banner host-down">Waiting for the screen to reconnect…</div>
      ) : null}
      <header className="talisman">
        {campaign.currentImageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="talisman-scene" src={campaign.currentImageUrl} alt="" />
        )}
        <div className="talisman-portrait" style={{ borderColor: color }}>
          {me.portraitUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={me.portraitUrl} alt={me.characterName || me.name} />
          ) : (
            <span className="forge-circle small" aria-hidden />
          )}
        </div>
        <div className="talisman-core">
          <span className="talisman-name" style={{ color }}>{me.characterName || me.name}</span>
          {hp ? (
            <span className="rail-hp big">
              <span className="rail-hp-fill" style={{ width: `${Math.max(0, Math.min(100, (hp.value / Math.max(hp.maxValue, 1)) * 100))}%` }} />
              <span className="rail-hp-text">{hp.value}/{hp.maxValue} HP</span>
            </span>
          ) : null}
          {me.status ? <span className="talisman-status">{me.status}</span> : null}
        </div>
      </header>

      <div className="controller-story">
        {latestBeat ? (
          <>
            {latestBeat.speaker && latestBeat.speaker.toUpperCase() !== "NARRATOR" ? (
              <span className="story-speaker">{latestBeat.speaker}</span>
            ) : null}
            <p className="story-text">{renderInline(latestBeat.content || "")}</p>
          </>
        ) : (
          <p className="story-text muted">{campaign.overview}</p>
        )}
      </div>

      <main className="controller-body">
        {tab === "act" ? (
          <section className="act-panel">
            {split && myLocName ? (
              <div className="turn-banner">
                ⌖ You&apos;re at {myLocName}{screenElsewhere ? ". The screen is with another group, but you can go ahead." : ""}
              </div>
            ) : null}
            {!locked && !lockedIn && myMove?.told && (myMove.outcome || myMove.note || myMove.detail) ? (
              <div className={`my-result ${myMove.outcome ? `went-${myMove.outcome}` : ""}`}>
                <strong>{myMove.outcome ? RESULT[myMove.outcome] : "What came of it"}{myMove.note ? `: ${myMove.note}` : ""}</strong>
                {myMove.detail ? <p>{myMove.detail}</p> : null}
              </div>
            ) : null}
            {isCombat ? <FightOrder campaign={campaign} loc={myLoc} me={me.id} /> : null}
            {isCombat ? (
              <div className={`turn-banner ${myCombatTurn ? "yours" : ""}`}>
                {activeId === "enemies" || foeTurn
                  ? foeTurn ? `${foeTurn.name} is moving…` : "The enemies are acting…"
                  : myCombatTurn
                    ? "Your turn. Make your move."
                    : nextUp(campaign, myLoc) === me.id
                    ? `You're next, after ${activeName || "this turn"}. Get your move ready.`
                    : `Waiting — it's ${activeName || "another hero"}'s turn.`}
                {myTurnState?.round ? <span className="turn-round"> · Round {myTurnState.round}</span> : null}
              </div>
            ) : null}
            {countdown && countdown.seconds > 0 && !locked && canAct &&
             ((isCombat && myCombatTurn) || (!isCombat && !!myTurnState?.deadlineAt)) ? (
              <div className={`timeout-bar ${countdown.frac <= 0.25 ? "urgent" : ""}`}>
                <span className="timeout-bar-fill" style={{ width: `${countdown.frac * 100}%` }} />
                <span className="timeout-bar-label">
                  {isCombat
                    ? `Your turn ends in ${countdown.seconds}s`
                    : lockedIn
                      ? `Round resolves in ${countdown.seconds}s`
                      : `Lock in — ${countdown.seconds}s left`}
                </span>
              </div>
            ) : null}
            {isCombat && myTurnState?.classic && myLoc && canAct ? (
              <FightPanel campaign={campaign} loc={myLoc} me={me} open={canMove && !sending}
                onMove={(move) => act("", undefined, undefined, undefined, move)} onTry={(words, display) => act(words, display)} />
            ) : null}
            {!canAct ? (
              <div className="weaving-lock downed">
                <span className="sigil-ring small" aria-hidden />
                <span>{downReason} — you sit this one out.</span>
              </div>
            ) : locked ? (
              <div className="weaving-lock">
                <span className="sigil-ring small" aria-hidden />
                <span>{weaving ? campaign.dmStatus || "The Weaver takes up your scene…" : "Your story is playing on the screen."} Write your next move below while you watch.</span>
              </div>
            ) : turnBlocked ? (
              <div className="weaving-lock">
                <span className="sigil-ring small" aria-hidden />
                <span>It&apos;s {activeName || "another hero"}&apos;s turn. Get your own move ready below.</span>
              </div>
            ) : (
              <>
                {lockedIn && !isCombat ? (
                  <div className="turn-banner locked">Locked in ✓ — waiting for the party. Tap again to change.</div>
                ) : null}
                {myActions.length ? (
                  <div className="action-stack">
                    {myActions.map((action, index) => (
                      <button
                        key={`${action.title}-${index}`}
                        className="action-card"
                        disabled={sending}
                        onClick={() => act(action.prompt, action.title)}
                      >
                        <span className="action-glyph" aria-hidden>❯</span>
                        {action.title}
                      </button>
                    ))}
                  </div>
                ) : myTurnState?.classic ? null : (
                  <p className="panel-hint center">The Weaver has left your path open — write your own move below.</p>
                )}
                {partyActions.length ? (
                  <div className="action-stack party">
                    <span className="action-stack-label">Together{isCombat ? "" : " (all must agree)"}</span>
                    {partyActions.map((action, index) => (
                      <button
                        key={`${action.title}-${index}`}
                        className="action-card party"
                        disabled={sending}
                        onClick={() => act(action.prompt, action.title, `party:${index}`)}
                      >
                        <span className="action-glyph" aria-hidden>❖</span>
                        {action.title}
                      </button>
                    ))}
                  </div>
                ) : null}
                {isLeader && !isCombat && pendingCount > 0 ? (
                  <button className="ghost-button resolve-now" disabled={sending} onClick={resolveNow}>
                    Resolve the round now ({pendingCount} locked in)
                  </button>
                ) : null}
              </>
            )}

            <div className={`composer ${waiting ? "is-yours" : ""}`}>
              <div className="composer-mode" role="group" aria-label="What kind of move">
                <button type="button" aria-pressed={!saying} onClick={() => setSaying(false)}>Do</button>
                <button type="button" aria-pressed={saying} onClick={() => setSaying(true)}>Say</button>
              </div>
              <textarea
                className="field textarea slim"
                rows={2}
                aria-label={saying ? "Your words" : "Your action"}
                value={composer}
                placeholder={!canAct ? "Your hero can't act right now." : saying ? "What do you say, word for word?" : canMove ? "What do you do?" : "Get your next move ready…"}
                onChange={(event) => write(event.target.value)}
              />
              <button
                className="primary-button"
                disabled={!canMove || sending || !composer.trim()}
                onClick={() => act(composer.trim(), undefined, undefined, saying ? "say" : "do")}
              >
                {sending ? "Sending…" : !canMove ? "Not yet" : saying ? "Say it" : "Do it"}
              </button>
            </div>
            {sendError ? <div role="alert" className="form-error">{sendError}</div> : null}
          </section>
        ) : null}

        {tab === "sheet" ? (
          <section className="sheet-panel">
            <CharacterVoiceSettings campaign={campaign} characterId={me.id} onChange={async (voiceId, delivery) => {
              await api.party({ campaignId: campaign.id, action: "setCharacterVoice", playerId: seat.playerId, characterId: me.id, voiceId, delivery });
              await refresh();
            }} />
            {me.sheet ? <DndSheet campaign={campaign} me={me} onRest={canMove && !isCombat ? (kind) => { setTab("act"); void act(kind === "short" ? "I suggest we take a short rest here, about an hour." : "I suggest we make camp and take a long rest for the night.", `Suggests a ${kind} rest`); } : undefined} /> : null}
            {otherStats.length ? (
              <>
                <span className="director-label">Traits</span>
                <div className="stat-grid">
                  {otherStats.map((stat) => (
                    <div key={stat.name} className="stat-cell">
                      <div className="stat-head">
                        <span className="stat-name">{stat.name}</span>
                        <span className="stat-value">{stat.value}/{stat.maxValue}</span>
                      </div>
                      <span className="stat-bar">
                        <span
                          className="stat-bar-fill"
                          style={{
                            width: `${Math.max(0, Math.min(100, (stat.value / Math.max(stat.maxValue, 1)) * 100))}%`,
                            background: accentColor(stat.color, "var(--gold)")
                          }}
                        />
                      </span>
                    </div>
                  ))}
                </div>
              </>
            ) : null}

            {me.sheet && !me.abilities.length ? null : <><span className="director-label">Abilities</span>
            <div className="kit-stack">
              {me.abilities.length ? me.abilities.map((ability, index) => {
                const { name, detail } = splitEntry(ability);
                return (
                  <button key={`${ability}-${index}`} className="kit-card ability" disabled={!canAct} onClick={() => prefill(`I use ${name}: `)}>
                    <span className="kit-head">
                      <span className="kit-glyph" aria-hidden>✧</span>
                      <span className="kit-name">{name}</span>
                      <span className="kit-use" aria-hidden>use ❯</span>
                    </span>
                    {detail ? <span className="kit-detail">{detail}</span> : null}
                  </button>
                );
              }) : <span className="panel-hint">Raw talent only, so far.</span>}
            </div></>}

            <span className="director-label">Inventory</span>
            <div className="kit-stack">
              {me.inventory.length ? me.inventory.map((item, index) => {
                const { name, detail } = splitEntry(item);
                return (
                  <button key={`${item}-${index}`} className="kit-card" disabled={!canAct} onClick={() => prefill(`I use my ${name}: `)}>
                    <span className="kit-head">
                      <span className="kit-glyph" aria-hidden>✦</span>
                      <span className="kit-name">{name}</span>
                      <span className="kit-use" aria-hidden>use ❯</span>
                    </span>
                    {detail ? <span className="kit-detail">{detail}</span> : null}
                  </button>
                );
              }) : <span className="panel-hint">Empty pockets, big dreams.</span>}
            </div>

            {me.background ? (
              <details className="sheet-fold">
                <summary className="director-label">Backstory</summary>
                <p className="sheet-prose">{me.background}</p>
              </details>
            ) : null}
            {me.personality ? (
              <details className="sheet-fold">
                <summary className="director-label">Personality</summary>
                <p className="sheet-prose">{me.personality}</p>
              </details>
            ) : null}
            {me.notes ? (
              <details className="sheet-fold">
                <summary className="director-label">Notes</summary>
                <p className="sheet-prose small">{me.notes}</p>
              </details>
            ) : null}

            <span className="director-label">Table colors</span>
            <div className="accent-row">
              {ACCENT_THEMES.map((themeOption) => (
                <button
                  key={themeOption.key}
                  className={`accent-swatch ${accent === themeOption.key ? "current" : ""}`}
                  style={{ background: themeOption.swatch }}
                  title={themeOption.label}
                  aria-label={themeOption.label}
                  onClick={() => { applyAccent(themeOption.key); setAccent(themeOption.key); playSfx("tap", 0.5); }}
                />
              ))}
            </div>

            <button className="ghost-button leave" onClick={leave}>Leave the table</button>
          </section>
        ) : null}

        {tab === "party" ? (
          <section className="party-panel">
            {campaign.players.filter((player) => player.id !== me.id).map((player) => {
              const pColor = accentColor(player.color);
              const pHp = player.stats.find((stat) => stat.name.toUpperCase() === "HP");
              return (
                <div key={player.id} className="party-row" style={{ borderColor: `${pColor}55` }}>
                  <div className="party-face">
                    {player.portraitUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={player.portraitUrl} alt={player.characterName || player.name} />
                    ) : <span className="forge-circle small" aria-hidden />}
                  </div>
                  <div className="party-info">
                    <span className="party-name" style={{ color: pColor }}>
                      {player.characterName || player.name}
                      {campaign.partyLeaderId === player.id ? " ♛" : ""}
                    </span>
                    {pHp ? (
                      <span className="rail-hp mini">
                        <span className="rail-hp-fill" style={{ width: `${Math.max(0, Math.min(100, (pHp.value / Math.max(pHp.maxValue, 1)) * 100))}%` }} />
                        <span className="rail-hp-text">{pHp.value}/{pHp.maxValue}</span>
                      </span>
                    ) : null}
                    {player.status ? <span className="party-detail">{player.status}</span> : null}
                    {campaign.showPartyInventories && player.inventory.length ? (
                      <span className="party-detail">Carries: {player.inventory.slice(0, 4).join(", ")}</span>
                    ) : null}
                    {campaign.showPartyAbilities && player.abilities.length ? (
                      <span className="party-detail">Knows: {player.abilities.slice(0, 4).join(", ")}</span>
                    ) : null}
                  </div>
                </div>
              );
            })}
            {npcsMet.length ? <span className="director-label">Faces you&apos;ve met</span> : null}
            {npcsMet.map((npc) => (
              <div key={npc.id} className="party-row npc" style={{ borderColor: `${accentColor(npc.color, "#9aa4c0")}44` }}>
                <div className="party-face">
                  {npc.portraitUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={npc.portraitUrl} alt={npc.name} />
                  ) : <span className="party-face-glyph" aria-hidden>?</span>}
                </div>
                <div className="party-info">
                  {(() => {
                    const nHp = (npc.stats || []).find((stat) => stat.name.toUpperCase() === "HP");
                    const isGroup = npc.isGroup || (npc.count !== undefined && npc.count !== 1);
                    return (
                      <>
                        <span className="party-name" style={{ color: accentColor(npc.color, "#9aa4c0") }}>
                          {npc.name}{isGroup && npc.count !== undefined ? ` ×${npc.count}` : ""}
                        </span>
                        {nHp ? (
                          <span className="rail-hp mini">
                            <span className="rail-hp-fill" style={{ width: `${Math.max(0, Math.min(100, (nHp.value / Math.max(nHp.maxValue, 1)) * 100))}%` }} />
                            <span className="rail-hp-text">{nHp.value}/{nHp.maxValue}</span>
                          </span>
                        ) : null}
                        {isGroup && npc.count !== undefined ? (
                          <span className="party-detail">{npc.count} left{npc.maxCount ? `/${npc.maxCount}` : ""}{npc.status ? ` · ${npc.status}` : ""}</span>
                        ) : npc.status ? <span className="party-detail">{npc.status}</span> : null}
                      </>
                    );
                  })()}
                </div>
              </div>
            ))}
          </section>
        ) : null}

        {tab === "quest" ? (
          <section className="quest-panel">
            {campaign.showQuestOnController && campaign.questLog ? (
              <div className="quest-text">{renderMarkdown(campaign.questLog)}</div>
            ) : (
              <p className="panel-hint center">The quest is kept close to the Weaver&apos;s chest.</p>
            )}
          </section>
        ) : null}

        {tab === "director" && isLeader ? (
          <section className="director-panel">
            <span className="director-label">Whisper to the Weaver</span>
            <textarea
              className="field textarea slim"
              rows={3}
              placeholder="Sway the story: “introduce a rival”, “raise the stakes”, “wrap this scene soon”…"
              aria-label="Whisper to the Weaver"
              value={sway}
              onChange={(event) => setSway(event.target.value)}
            />
            <button className="oracle-button" disabled={swayBusy || !sway.trim()} onClick={sendSway}>
              {swayBusy ? "Whispering…" : "✦ Whisper"}
            </button>

            <span className="director-label">Stage direction</span>
            <button className="ghost-button" disabled={nudgeBusy} onClick={nudgeBackdrop}>
              {nudgeBusy ? "Nudging…" : "Nudge backdrop to match the scene"}
            </button>
            {campaign.images.length ? (
              <div className="gallery">
                {campaign.images.slice(-8).map((image) => (
                  <button
                    key={image.id}
                    className={`gallery-thumb ${campaign.currentImageUrl === image.url ? "current" : ""}`}
                    title={image.prompt}
                    onClick={() => setBackground(image.url)}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={image.url} alt={image.prompt.slice(0, 60)} />
                  </button>
                ))}
              </div>
            ) : null}

            <CampaignThemeSettings campaign={campaign} onChange={async theme => {
              await api.party({ campaignId: campaign.id, action: "setMusicTheme", playerId: seat.playerId, theme });
              await refresh();
            }} />
            <NarrationSettings campaign={campaign} onChange={async settings => { await api.party({ campaignId: campaign.id, action: "updateSettings", playerId: seat.playerId, ...settings }); await refresh(); }} />

            {narrationFailure ? (
              <>
                <span className="director-label">Narration failed</span>
                <p className="panel-hint small">
                  The tale stalled on <strong>{narrationFailure.targetId}</strong>
                  {narrationFailure.step ? ` at step ${narrationFailure.step}` : ""}
                  {narrationFailure.status ? ` — HTTP ${narrationFailure.status}` : ""}
                  {narrationFailure.code ? ` (${narrationFailure.code})` : ""}.
                  <br />
                  {narrationFailure.message}
                  <br />
                  Nothing switched itself. {chatTargets.length > 1 ? "Pick another model below if this one is broken, then retry." : "Retry, or fix the provider."}
                </p>
                {narrationFailure.canRetry ? (
                  <button className="oracle-button" disabled={retryTurnBusy || weaving} onClick={retryFailedTurn}>
                    {retryTurnBusy ? "Retrying…" : "↻ Retry the failed turn"}
                  </button>
                ) : (
                  <p className="panel-hint small">
                    {weaving ? "The Weaver is working — wait for this turn to finish." : "This turn can't be replayed; the party can simply act again."}
                  </p>
                )}
              </>
            ) : null}

            {chatTargets.length > 1 ? (
              <>
                <span className="director-label">Narration model</span>
                <p className="panel-hint small">
                  Switch after a provider failure. The next turn uses the selected target.
                  {!targetConfigured ? (
                    <><br />⚠ This campaign is pinned to <strong>{selectedTargetId}</strong>, which is no longer configured on the server — narration is running on the default target.</>
                  ) : null}
                </p>
                <select
                  className="field"
                  value={selectedTargetId}
                  onChange={(event) => setSelectedTargetId(event.target.value)}
                >
                  {chatTargets.map((target) => (
                    <option key={target.id} value={target.id} disabled={target.supportsTools === false}>
                      {target.label} · {target.alias} ({target.model}){target.supportsTools === false ? " — no tool calling" : ""}
                    </option>
                  ))}
                </select>
                <button className="ghost-button" disabled={switchBusy} onClick={switchModel}>
                  {switchBusy ? "Switching…" : "✷ Apply narration target"}
                </button>
              </>
            ) : null}

            <span className="director-label">Memory housekeeping</span>
            <p className="panel-hint small">
              {!housekeeping ? "Loading…" : !housekeeping.configured ? (
                <>No fast model configured — housekeeping is off.</>
              ) : (
                <>
                  {housekeeping.pending
                    ? housekeeping.running
                      ? "A summary sweep is due and will run after this turn."
                      : housekeeping.skipReason === "cooldown"
                        ? `Sweep paused (cooldown until ${housekeeping.skipUntil ? new Date(housekeeping.skipUntil).toLocaleTimeString() : "later"}).`
                        : housekeeping.skipReason === "failure_budget"
                          ? `Sweep paused after ${housekeeping.consecutiveFailures} consecutive failures.`
                          : "A summary sweep is due."
                    : "Nothing to sweep right now."}
                  {housekeeping.lastSuccessAt ? (
                    <><br />Last sweep: {new Date(housekeeping.lastSuccessAt).toLocaleString()}</>
                  ) : null}
                  {housekeeping.lastError ? (
                    <><br />Last error: {housekeeping.lastError}</>
                  ) : null}
                </>
              )}
            </p>
            <button
              className="ghost-button"
              disabled={housekeepingBusy || !housekeeping?.configured || !housekeeping?.pending || !!housekeeping?.sweeping}
              onClick={retryHousekeeping}
            >
              {housekeepingBusy ? "Starting…" : housekeeping?.sweeping ? "Sweeping…" : "⟳ Retry housekeeping now"}
            </button>

            <span className="director-label">Transfer host role</span>
            <p className="panel-hint small">Hand the party-leader role to another active player. You lose host authority immediately.</p>
            <select
              className="field"
              value={transferTargetId}
              onChange={(event) => setTransferTargetId(event.target.value)}
            >
              <option value="">Pick a player…</option>
              {campaign.players
                .filter((player) => player.id !== seat.playerId && !player.away)
                .map((player) => (
                  <option key={player.id} value={player.id}>
                    {player.characterName || player.name}
                  </option>
                ))}
            </select>
            <button className="ghost-button" disabled={transferBusy || !transferTargetId} onClick={transferHost}>
              {transferBusy ? "Transferring…" : "♛ Transfer host"}
            </button>

            {directorMsg ? <div className="form-error">{directorMsg}</div> : null}
          </section>
        ) : null}
      </main>

      <nav className="controller-tabs" aria-label="Player controls">
        {([
          ["act", "Act", "❯"],
          ["sheet", "Sheet", "✦"],
          ["party", "Party", "❖"],
          ["quest", "Quest", "⟡"],
          ...(isLeader ? ([["director", "Host", "✷"]] as Array<[Tab, string, string]>) : [])
        ] as Array<[Tab, string, string]>).map(([key, label, glyph]) => (
          <button key={key} aria-current={tab === key ? "page" : undefined} className={`tab-button ${tab === key ? "current" : ""}`} onClick={() => { playSfx("tap", 0.6); setTab(key); }}>
            <span aria-hidden>{glyph}</span>
            {label}
          </button>
        ))}
      </nav>

      {miniDice && thrown !== miniDice.id ? (
        <FateSeal key={miniDice.id} reason={miniDice.reason} color={color} onThrow={() => setThrown(miniDice.id)} />
      ) : miniDice ? (
        <DiceTheater theme={worldTheme} key={miniDice.id} roll={miniDice} compact onDone={() => setMyDice((queue) => queue.slice(1))} />
      ) : null}
    </div>
  );
}
