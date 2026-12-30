"use client";
import FightOrder from "./FightOrder";
import FightPanel from "./FightPanel";
import DndSheet from "./DndSheet";
import { canJumpIn, nextUp } from "@/lib/campaign/battlefield";
import { looksOf } from "@/lib/campaign/looks";
import { seatView, type SeatView } from "@/lib/campaign/seats";
import { splitEntry } from "@/lib/campaign/kit";
import type { FightMove } from "@/lib/campaign/types";
import { hasStory } from "@/lib/campaign/turns";
import { isSideNotification } from "@/lib/campaign/notifications";

import { useEffect, useMemo, useRef, useState } from "react";
import type { DisplayEvent, SeatOutcome } from "@/lib/campaign/types";
import { api, accentColor, clearSeat, createActionId, StoredSeat, useCampaignPoll, type ChatTargetOption, type HousekeepingStatus, type NarrationFailure } from "@/lib/client/api";
import { hasMove, moveContext } from "@/lib/campaign/live";
import { sceneAt } from "@/lib/campaign/scene";
import { awaitingEntry, midRound, occupiedLocations, playingAt } from "@/lib/campaign/turns";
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
import Icon, { type IconName } from "./Icon";
import Token from "./Token";
import Vital from "./Vital";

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
  "scene-changed": "The scene changed before your move arrived. Check the new turn and try again.",
  rejoining: "Your seat is reconnecting. Your move is still here.",
  "not-active": "This tale has ended.",
};
const NOBODY: ReadonlySet<string> = new Set();
/** What another hero is up to, never ahead of the story on the TV. */
function PartyPlan({ view }: { view: SeatView }) {
  if (!view.text) return view.state === "thinking" ? <span className="party-detail">Deciding…</span> : null;
  return <span className="party-plan"><b>{view.state === "told" ? "Did" : "Plan"}</b> {view.text}{view.outcome ? <em className={`went-${view.outcome}`}>{RESULT[view.outcome]}{view.note ? `: ${view.note}` : ""}</em> : null}</span>;
}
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
  const { campaign: live, refresh, lost, reconnecting, hostActive, seatError } =
    useCampaignPoll(seat.campaignId, false, seat.playerId, undefined, seat.seatToken);
  const actor = { playerId: seat.playerId, seatToken: seat.seatToken };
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
  // In case the reply was lost, reconcile the saved draft against a receipt,
  // including after a refresh. Never erase words edited since the tap.
  const receiptKey = draftKey + ".sent";
  const pendingMove = useRef<{ id: string; key: string; words?: string }>();
  useEffect(() => {
    try { pendingMove.current = JSON.parse(sessionStorage.getItem(receiptKey) || "null") || undefined; }
    catch { /* The in-memory copy still works. */ }
  }, [receiptKey]);
  useEffect(() => {
    const pending = pendingMove.current;
    if (!pending || !campaign || !hasMove(campaign, seat.playerId, pending.id)) return;
    if (pending.words && pending.words === composer) {
      setComposer("");
      try { localStorage.removeItem(draftKey); } catch { /* no storage */ }
    }
    pendingMove.current = undefined;
    setSendError(null);
    try { sessionStorage.removeItem(receiptKey); } catch { /* no storage */ }
  }, [campaign, composer, draftKey, receiptKey, seat.playerId]);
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
  // Once the TV acknowledges playback, its actual finish signal owns the lock.
  useEffect(() => {
    if (presenting || !hostActive) setArriving(false);
  }, [presenting, hostActive, latestStoryId]);
  const entering = !!me && (me.away || awaitingEntry(me));
  const opening = campaign?.status === "active" && !hasStory(campaign);
  const locked = weaving || presenting || arriving || entering || reconnecting || opening;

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
  const myCombatTurn = isCombat && !myTurnState?.advancePending && !myTurnState?.telling && activeId === seat.playerId;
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
  // Another group's fight keeps the floor until its round is over.
  const fightFirst = lockedIn && !locked ? campaign?.locations?.find((l) => l.id !== myLoc?.id && l.id === campaign.activeLocationId && midRound(l)) : undefined;
  const canMove = campaign?.status === "active" && canAct && !locked && !turnBlocked;
  // Instant speed: a move on somebody else's turn, paid for with the next one.
  const canLeap = !!campaign && !!me && campaign.status === "active" && !locked && !lockedIn && turnBlocked && canJumpIn(campaign, myLoc, me.id);
  const spentTurn = !!me && isCombat && !!myTurnState?.jumped?.includes(me.id);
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
    if (!campaign || !me || sending || !(canMove || (fight?.jump && canLeap))) return;
    setSending(true);
    setSendError(null);
    playSfx("send");
    try {
      const context = moveContext(campaign, me.id);
      const key = JSON.stringify([context, prompt, display, partyActionId, typed, fight]);
      const actionId = pendingMove.current?.key === key ? pendingMove.current.id : createActionId();
      pendingMove.current = { id: actionId, key, words: typed ? composer : undefined };
      try { sessionStorage.setItem(receiptKey, JSON.stringify(pendingMove.current)); } catch { /* no storage */ }
      const { blocked } = await api.chat({
        campaignId: campaign.id,
        ...actor,
        action: prompt,
        displayAction: display,
        actionId, context,
        partyActionId,
        fight,
        say: typed === "say"
      });
      // Only words the table took leave the box. A tapped card never touches a draft.
      if (blocked) setSendError(REFUSED[blocked] || "The table could not take that yet. Your words are kept here.");
      else if (typed) {
        setComposer(current => current === composer ? "" : current);
        try { if (localStorage.getItem(draftKey) === composer) localStorage.removeItem(draftKey); } catch { /* no storage */ }
      }
      await refresh();
    } catch (err) {
      if (pendingMove.current) setSendError("Waiting for confirmation. Your words are saved. You can retry the same move safely.");
      await refresh();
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
      await api.party({ campaignId: campaign.id, action: "resolveRound", ...actor });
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
      await api.party({ campaignId: campaign.id, action: "start", ...actor });
      await refresh();
    } catch (err) {
      setSendError(err instanceof Error ? err.message : "The tale would not begin.");
    } finally {
      setStarting(false);
    }
  };

  const leave = () => {
    // Best-effort server notice so initiative/lock-ins don't wait on us.
    if (campaign && me && campaign.status !== "completed" && !seatError) {
      api.party({ campaignId: campaign.id, action: "leave", ...actor }).catch(() => {});
    }
    clearSeat(seat);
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
      await api.party({ campaignId: campaign.id, action: "nudge", ...actor });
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
      await api.party({ campaignId: campaign.id, action: "setBackground", ...actor, url });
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
      await api.party({ campaignId: campaign.id, action: "sway", guidance: sway.trim(), ...actor });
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
        narrationFailure ? `host switch after ${narrationFailure.code || narrationFailure.status || "a failure"} on ${narrationFailure.targetId}` : "host switch",
        seat.seatToken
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
      const res = await api.retryFailedTurn(campaign.id, seat.playerId, seat.seatToken, narrationFailure?.at);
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
      await api.transferHost(campaign.id, seat.playerId, transferTargetId, seat.seatToken);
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
      const res = await api.retryHousekeeping(campaign.id, seat.playerId, seat.seatToken);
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
          {!seatError && <span className="forge-circle" aria-hidden />}
          <p role="status">{seatError || (lost ? "Still trying to reach the table…" : reconnecting ? "Reconnecting…" : !campaign ? "Finding your seat…" : "This seat is no longer available.")}</p>
          {reconnecting && <button className="ghost-button" onClick={refresh}>Try now</button>}
          {(seatError || lost || campaign) && <button className="ghost-button" onClick={leave}>{seatError ? "Find another seat" : "Leave the table"}</button>}
        </div>
      </div>
    );
  }

  const network = reconnecting ? (
    <div className="net-banner reconnecting" role="status">
      {lost ? "Still trying to reach the table…" : "Reconnecting…"}
      <button onClick={refresh}>Try now</button>
    </div>
  ) : !hostActive && campaign.status !== "completed" ? (
    <div className="net-banner host-down" role="status">Waiting for the screen to reconnect…</div>
  ) : null;

  // Lobby waiting room --------------------------------------------------
  if (campaign.status === "lobby") {
    const forging = me.status === "Generating profile...";
    const preparing = campaign.players.some(p => !p.away && p.status === "Generating profile...");
    return (
      <div className="controller screen lobby-wait">
        <StillCountry theme={themeVisual(worldTheme).key} seed={campaign.joinCode} />
        <div className="portal-veil" />
        {network}
        <div className="wait-center">
          <Token name={me.characterName || me.name} src={me.portraitUrl} color={color}>{forging ? <span className="forge-circle small" /> : undefined}</Token>
          <h1 className="wait-name">{me.characterName || me.name}</h1>
          <p className="wait-status">
            {forging ? "The Weaver forges your likeness and legend…" : me.status || "Seated. The tale waits."}
          </p>
          {me.background && !forging ? <p className="wait-blurb">{me.background.slice(0, 220)}{me.background.length > 220 ? "…" : ""}</p> : null}

          <div className="wait-party">
            {campaign.players.filter((player) => player.id !== me.id).map((player) => (
              <span key={player.id} className="wait-party-chip">
                <Token name={player.characterName || player.name} src={player.portraitUrl} color={accentColor(player.color)} />
                {player.characterName || player.name}{player.away ? " · Away" : ""}
              </span>
            ))}
          </div>

          {isLeader ? (
            <button className="summon-button" disabled={starting || preparing || reconnecting || entering} onClick={begin}>
              {starting ? "The seal breaks…" : preparing ? "Preparing the party…" : "Begin the adventure"}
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
      {network}
      <header className="talisman">
        {campaign.currentImageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="talisman-scene" src={campaign.currentImageUrl} alt="" />
        )}
        <Token name={me.characterName || me.name} src={me.portraitUrl} color={color} />
        <div className="talisman-core">
          <span className="talisman-name">{me.characterName || me.name}</span>
          {me.status ? <span className="talisman-status">{me.status}</span> : null}
        </div>
        {hp ? <Vital hp={hp} /> : null}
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
            {campaign.status === "completed" ? (
              <div className="phone-ending">
                <h2 className="panel-title">{campaign.ending?.title || "The tale has ended"}</h2>
                <p>{campaign.ending?.summary || campaign.overview}</p>
                {campaign.ending?.epitaph && <p>{campaign.ending.epitaph}</p>}
                <button className="ghost-button" onClick={leave}>Leave the table</button>
              </div>
            ) : <>
            {split && myLocName ? (
              <div className="turn-banner">
                <Icon name="pin" /><span>You&apos;re at {myLocName}{screenElsewhere ? ". The screen is with another group, but you can go ahead." : ""}</span>
              </div>
            ) : null}
            {!locked && !lockedIn && myMove?.told && (myMove.outcome || myMove.note || myMove.detail) ? (
              <div className={`my-result ${myMove.outcome ? `went-${myMove.outcome}` : ""}`}>
                <strong>{myMove.outcome ? RESULT[myMove.outcome] : "What came of it"}{myMove.note ? `: ${myMove.note}` : ""}</strong>
                {myMove.detail ? <p>{myMove.detail}</p> : null}
              </div>
            ) : null}
            {fightFirst ? <div className="turn-banner"><Icon name="sword" /><span>The fight at {fightFirst.name} finishes its round first. Your group goes next.</span></div> : null}
            {isCombat ? <FightOrder campaign={campaign} loc={myLoc} me={me.id} /> : null}
            {isCombat && (canAct || !myCombatTurn) ? (
              <div className={`turn-banner ${myCombatTurn ? "yours" : ""}`}>
                {activeId === "enemies" || foeTurn
                  ? foeTurn ? `${foeTurn.name} is moving…` : "The enemies are acting…"
                  : myCombatTurn
                    ? "Your turn. Make your move."
                    : spentTurn
                    ? "You already struck out of turn, so your next turn is skipped."
                    : nextUp(campaign, myLoc) === me.id
                    ? `You're next, after ${activeName || "this turn"}. Get your move ready.`
                    : `Waiting — it's ${activeName || "another hero"}'s turn.`}
                {myTurnState?.round && !myTurnState.classic ? <small>Round {myTurnState.round}</small> : null}
              </div>
            ) : null}
            {countdown && countdown.seconds > 0 && !locked && canAct &&
             ((isCombat && myCombatTurn) || (!isCombat && !!myTurnState?.deadlineAt)) ? (
              <div className={`timeout-bar ${countdown.frac <= 0.25 ? "urgent" : ""}`}>
                <span className="timeout-bar-fill" style={{ transform: `scaleX(${countdown.frac})` }} />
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
              <FightPanel campaign={campaign} loc={myLoc} me={me} open={(canMove || canLeap) && !sending} early={canLeap}
                onMove={(move) => act("", undefined, undefined, undefined, canLeap ? { ...move, jump: true } : move)} onTry={(words, display) => act(words, display)} />
            ) : null}
            {!canAct ? (
              <div className="weaving-lock downed">
                <span className="sigil-ring small" aria-hidden />
                <span>{downReason} — you sit this one out.</span>
              </div>
            ) : locked ? (
              <div className="weaving-lock">
                <span className="sigil-ring small" aria-hidden />
                <span>{reconnecting ? "Your draft stays on this phone while we reconnect."
                  : me.status === "Generating profile..." ? "Preparing your character sheet…"
                  : opening ? campaign.dmStatus ? "The Weaver is preparing the opening scene…" : "The opening was interrupted. Retry on the TV or from the leader’s Host tab."
                  : entering ? "Your seat is saved. Waiting for your place in the scene…"
                  : weaving ? campaign.dmStatus || "The Weaver takes up your scene…"
                  : "Your story is playing on the screen. You can write your next move below."}</span>
              </div>
            ) : turnBlocked ? (
              <div className="weaving-lock">
                <span className="sigil-ring small" aria-hidden />
                <span>{myTurnState?.advancePending ? "The last move is saved. Resuming the fight…"
                  : myTurnState?.telling ? "The Weaver is finishing the round…"
                  : `It’s ${activeName || "another hero"}’s turn. Get your own move ready below.`}</span>
              </div>
            ) : (
              <>
                {lockedIn && !isCombat ? (
                  <div className="turn-banner locked"><Icon name="check" /><span>Locked in. Waiting for the party. Tap again to change.</span></div>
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
                        <span>{action.title}</span>
                        <Icon name="next" />
                      </button>
                    ))}
                  </div>
                ) : myTurnState?.classic ? null : (
                  <p className="panel-hint center">The Weaver has left your path open — write your own move below.</p>
                )}
                {partyActions.length ? (
                  <div className="action-stack party">
                    <h3 className="action-stack-label">Together{isCombat ? "" : " (all must agree)"}</h3>
                    {partyActions.map((action, index) => (
                      <button
                        key={`${action.title}-${index}`}
                        className="action-card party"
                        disabled={sending}
                        onClick={() => act(action.prompt, action.title, `party:${index}`)}
                      >
                        <span>{action.title}</span>
                        <Icon name="party" />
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
            </>}
          </section>
        ) : null}

        {tab === "sheet" ? (
          <section className="sheet-panel">
            {me.sheet ? <DndSheet campaign={campaign} me={me} onRest={canMove && !isCombat ? (kind) => { setTab("act"); void act(kind === "short" ? "I suggest we take a short rest here, about an hour." : "I suggest we make camp and take a long rest for the night.", `Suggests a ${kind} rest`); } : undefined} /> : null}
            {otherStats.length ? (
              <>
                <h3 className="director-label">Traits</h3>
                <div className="stat-grid">
                  {otherStats.map((stat) => (
                    <div key={stat.name} className="stat-cell">
                      <div className="stat-head">
                        <span className="stat-name">{stat.name}</span>
                        <span className="stat-value">{stat.value}/{stat.maxValue}</span>
                      </div>
                      <span className="stat-bar">
                        <span className="stat-bar-fill" style={{ transform: `scaleX(${Math.max(0, Math.min(1, stat.value / Math.max(stat.maxValue, 1)))})`, background: accentColor(stat.color, "var(--gold)") }} />
                      </span>
                    </div>
                  ))}
                </div>
              </>
            ) : null}

            {me.sheet && !me.abilities.length ? null : <><h3 className="director-label">Abilities</h3>
            <div className="kit-stack">
              {me.abilities.length ? me.abilities.map((ability, index) => {
                const { name, detail } = splitEntry(ability);
                return (
                  <button key={`${ability}-${index}`} className="kit-card ability" disabled={!canAct} onClick={() => prefill(`I use ${name}: `)}>
                    <span className="kit-head">
                      <Icon name="spark" />
                      <span className="kit-name">{name}</span>
                      <span className="kit-use" aria-hidden>Use</span>
                    </span>
                    {detail ? <span className="kit-detail">{detail}</span> : null}
                  </button>
                );
              }) : <span className="panel-hint">Raw talent only, so far.</span>}
            </div></>}

            <h3 className="director-label">Inventory</h3>
            <div className="kit-stack">
              {me.inventory.length ? me.inventory.map((item, index) => {
                const { name, detail } = splitEntry(item);
                return (
                  <button key={`${item}-${index}`} className="kit-card" disabled={!canAct} onClick={() => prefill(`I use my ${name}: `)}>
                    <span className="kit-head">
                      <Icon name="bag" />
                      <span className="kit-name">{name}</span>
                      <span className="kit-use" aria-hidden>Use</span>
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

            <CharacterVoiceSettings campaign={campaign} characterId={me.id} onChange={async (voiceId, delivery) => {
              await api.party({ campaignId: campaign.id, action: "setCharacterVoice", ...actor, characterId: me.id, voiceId, delivery });
              await refresh();
            }} />
            <h3 className="director-label">Table colors</h3>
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
                <div key={player.id} className="party-row">
                  <Token name={player.characterName || player.name} src={player.portraitUrl} color={pColor} />
                  <div className="party-info">
                    <span className="party-name">
                      {player.characterName || player.name}
                      {campaign.partyLeaderId === player.id ? <em><Icon name="crown" />Party leader</em> : null}
                    </span>
                    {pHp ? <Vital hp={pHp} /> : null}
                    {looksOf(player).length ? <span className="party-looks">{looksOf(player).map((l) => <span key={l.label} className={`seat-look look-${l.kind}`}>{l.label}</span>)}</span> : null}
                    {player.status ? <span className="party-detail">{player.status}</span> : null}
                    <PartyPlan view={seatView(campaign, player, { busy: locked, lingering: !locked, revealed: locked ? NOBODY : new Set([player.id]), most: 400 })} />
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
            {npcsMet.length ? <h3 className="director-label">Faces you&apos;ve met</h3> : null}
            {npcsMet.map((npc) => (
              <div key={npc.id} className="party-row npc">
                <Token name={npc.name} src={npc.portraitUrl} color={accentColor(npc.color, "#9aa4c0")} />
                <div className="party-info">
                  {(() => {
                    const nHp = (npc.stats || []).find((stat) => stat.name.toUpperCase() === "HP");
                    const isGroup = npc.isGroup || (npc.count !== undefined && npc.count !== 1);
                    return (
                      <>
                        <span className="party-name">
                          {npc.name}{isGroup && npc.count !== undefined ? ` ×${npc.count}` : ""}
                        </span>
                        {nHp ? <Vital hp={nHp} /> : null}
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
              <div className="quest-text">{renderMarkdown(campaign.questLog.replace(/^(?![-*#\d\s])(.+)\r?\n(?=[^\s\-*#\d])/gm, "$1\n\n"))}</div>
            ) : (
              <p className="panel-hint center">The quest is kept close to the Weaver&apos;s chest.</p>
            )}
          </section>
        ) : null}

        {tab === "director" && isLeader ? (
          <section className="director-panel">
            <h3 className="director-label">Whisper to the Weaver</h3>
            <textarea
              className="field textarea slim"
              rows={3}
              placeholder="Sway the story: “introduce a rival”, “raise the stakes”, “wrap this scene soon”…"
              aria-label="Whisper to the Weaver"
              value={sway}
              onChange={(event) => setSway(event.target.value)}
            />
            <button className="oracle-button" disabled={swayBusy || !sway.trim()} onClick={sendSway}>
              <Icon name="spark" />{swayBusy ? "Whispering…" : "Whisper"}
            </button>

            <h3 className="director-label">Stage direction</h3>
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
              await api.party({ campaignId: campaign.id, action: "setMusicTheme", ...actor, theme });
              await refresh();
            }} />
            <NarrationSettings campaign={campaign} onChange={async settings => { await api.party({ campaignId: campaign.id, action: "updateSettings", ...actor, ...settings }); await refresh(); }} />

            {narrationFailure ? (
              <>
                <h3 className="director-label">Narration failed</h3>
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
                    {retryTurnBusy ? "Retrying…" : "Retry the failed turn"}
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
                <h3 className="director-label">Narration model</h3>
                <p className="panel-hint small">
                  Switch after a provider failure. The next turn uses the selected target.
                  {!targetConfigured ? (
                    <><br />This campaign is pinned to <strong>{selectedTargetId}</strong>, which is no longer configured on the server — narration is running on the default target.</>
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
                  {switchBusy ? "Switching…" : "Apply narration target"}
                </button>
              </>
            ) : null}

            <h3 className="director-label">Memory housekeeping</h3>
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
              {housekeepingBusy ? "Starting…" : housekeeping?.sweeping ? "Sweeping…" : "Retry housekeeping now"}
            </button>

            <h3 className="director-label">Transfer host role</h3>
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
              {transferBusy ? "Transferring…" : "Transfer host"}
            </button>

            {directorMsg ? <div className="form-error">{directorMsg}</div> : null}
          </section>
        ) : null}
      </main>

      <nav className="controller-tabs" aria-label="Player controls">
        {([
          ["act", "Act", "sword"],
          ["sheet", "Sheet", "sheet"],
          ["party", "Party", "party"],
          ["quest", "Quest", "quest"],
          ...(isLeader ? ([["director", "Host", "host"]] as Array<[Tab, string, IconName]>) : [])
        ] as Array<[Tab, string, IconName]>).map(([key, label, icon]) => (
          <button key={key} aria-current={tab === key ? "page" : undefined} className={`tab-button ${tab === key ? "current" : ""}`} onClick={() => { playSfx("tap", 0.6); setTab(key); }}>
            <Icon name={icon} />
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
