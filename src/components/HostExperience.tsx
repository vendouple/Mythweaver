"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { api, useCampaignPoll, getTvToken, Campaign } from "@/lib/client/api";
import { bgmSetContext, bgmSetTheme, bgmStop } from "@/lib/client/audio";
import { ambienceSetScene, ambienceStop } from "@/lib/client/ambience";
import { useWeaveProgress } from "@/lib/client/weaveProgress";
import { hasStory } from "@/lib/campaign/turns";
import { sceneAt } from "@/lib/campaign/scene";
import HostLobby from "@/components/HostLobby";
import HostStage from "@/components/HostStage";
import Weaving from "@/components/Weaving";
import StoryPause, { StoryPauseKind } from "@/components/StoryPause";
import MusicWidget from "@/components/MusicWidget";
import HostTakeoverPrompt from "@/components/HostTakeoverPrompt";
import StillCountry from "@/components/three/StillCountry";

/** How long the finished world holds on screen once its bar has genuinely
 *  reached 100% AND the die has put the last piece in place. */
const FINALE_HOLD_MS = 1500;
/** Longest wait for that last piece after the bar is full. Only reached when
 *  the scene cannot report back, e.g. a tab that is not being drawn. */
const WORLD_WAIT_MS = 10000;
/** Hard safety cap on the whole finale, timed from the lobby→weave completion
 *  edge. Only matters if `progress` somehow never settles (a bug) — normal
 *  runs settle well inside this and then follow the two limits above. */
const FINALE_SAFETY_MS = 9000;

type PauseInfo = { kind: StoryPauseKind; detail?: string; playerName?: string };

/** What the Weaver is splicing right now, if anything (mid-game only). */
function derivePause(campaign: Campaign, storyStarted: boolean): PauseInfo | null {
  if (campaign.status !== "active" || !storyStarted) return null;
  const status = campaign.dmStatus || "";
  if (/reintegrating/i.test(status)) return { kind: "reconnect", detail: status };
  if (/lost thread/i.test(status)) return { kind: "depart", detail: status };
  if (/integrating new player/i.test(status)) return { kind: "join", detail: status };
  return null;
}

/**
 * The TV's brain: polls the campaign as the host (heartbeat) and moves the
 * screen between the Gathering, the Weaving, and the living Stage.
 */
export default function HostExperience({ campaignId, onExit }: { campaignId: string; onExit: () => void }) {
  // Per-tab identity for the "single active TV" handshake — only one TV token
  // is ever live per campaign at a time; opening a second one prompts a
  // takeover instead of silently doubling audio/pacing.
  const tvToken = useMemo(() => getTvToken(), []);
  const { campaign, refresh, reconnecting, lost, liveHost, seatError } = useCampaignPoll(campaignId, true, undefined, tvToken);
  const [requestError, setRequestError] = useState("");
  const [retrying, setRetrying] = useState(false);
  // Music and ambience belong to the scene on screen, which the stage reports.
  const [place, setPlace] = useState<string>();
  const shown = useMemo(() => campaign && sceneAt(campaign, place), [campaign, place]);

  // "checking" until the first successful poll (matches the loading branch
  // below); never resolves off `lost`/reconnecting hiccups, so a network blip
  // can't misfire the conflict/deposed prompt. `everLiveRef` distinguishes a
  // brand-new tab losing the initial race ("conflict") from a tab that WAS
  // live and just got superseded ("deposed") — purely a copy/messaging choice,
  // both behave identically otherwise.
  const everLiveRef = useRef(false);
  useEffect(() => {
    // Gate on `campaign` too: liveHost's initial useState(true) default (an
    // "unknown yet" placeholder, not a real signal) must never count as
    // having-been-live before the first actual poll resolves — otherwise a
    // brand-new tab that loses the race would misreport as "deposed" instead
    // of "conflict".
    if (campaign && liveHost) everLiveRef.current = true;
  }, [campaign, liveHost]);
  const sessionState: "checking" | "live" | "conflict" | "deposed" = !campaign
    ? "checking"
    : liveHost
      ? "live"
      : everLiveRef.current
        ? "deposed"
        : "conflict";

  const request = async (action: "claimHost" | "start") => {
    setRetrying(true);
    setRequestError("");
    try {
      await api.party({ campaignId, action, hostToken: tvToken,
        ...(action === "start" ? { retryOpening: true, failureAt: campaign?.narrationFailure?.at } : {}) });
      await refresh();
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : "Could not reach the table.");
    } finally { setRetrying(false); }
  };

  const storyStarted = !!campaign && hasStory(campaign);

  // One bard for the whole host journey: lobby score → weaving score →
  // mood-matched stage score, crossfading at each transition.
  const mood = shown?.ambience?.mood;
  const musicCueId = campaign?.musicCueId;
  const status = campaign?.status;
  // When the saga has ended, the outro score is tailored to HOW it ended
  // (victory vs defeat vs cliffhanger…) via BGM/outro-<kind>/<genre>/.
  const endingKind = campaign?.ending?.kind;
  // The campaign's genre theme (fantasy/scifi/modern/…) chosen at start; it
  // biases the score toward BGM/<mood>/<theme>/ shelves, falling back to the
  // neutral mood roots when that themed shelf is empty. D&D always reads as
  // fantasy even before the classifier has run.
  const musicTheme = campaign?.musicTheme || (campaign?.campaignType === "dnd" ? "fantasy" : null);
  const activeMusicTheme = campaign?.musicThemeOverride || musicTheme;
  useEffect(() => {
    if (sessionState !== "live") return;
    bgmSetTheme(activeMusicTheme);
  }, [activeMusicTheme, sessionState]);
  useEffect(() => {
    if (sessionState !== "live") return;
    if (!status) return;
    if (status === "lobby") bgmSetContext("lobby");
    else if (status === "completed") bgmSetContext(endingKind ? `outro-${endingKind}` : "outro");
    else if (!storyStarted) bgmSetContext("weaving");
    else bgmSetContext(mood || "calm", musicCueId ? `${campaignId}:${musicCueId}` : undefined);
  }, [status, storyStarted, mood, endingKind, sessionState, musicCueId, campaignId]);
  useEffect(() => () => bgmStop(), []);
  useEffect(() => () => ambienceStop(), []);
  // Only the live TV owns audio: a conflict/deposed screen must fall silent
  // immediately rather than waiting for a full unmount (switching JSX branches
  // within the same mount does NOT stop audio.ts's module-level singleton on
  // its own — only this explicit call, or the unmount cleanup above, does).
  useEffect(() => {
    if (sessionState !== "live") bgmStop();
  }, [sessionState]);

  // Environmental beds are a separate lane from the score: scene language
  // chooses reusable loops such as rain, forest, tavern, machinery, cave, or
  // spaceship. Only active story play owns this lane; lobby/weaving stay quiet.
  useEffect(() => {
    if (sessionState !== "live" || !campaign || campaign.status !== "active" || !storyStarted) {
      ambienceStop();
      return;
    }
    if (!shown) return;
    const focusedLocation = shown.locations?.find((location) => location.id === shown.focusedLocationId);
    const recentStory = shown.displayEvents
      .filter((event) => (event.type === "narration" || event.type === "dialogue") && (!event.locationId || event.locationId === shown.focusedLocationId))
      .slice(-2)
      .map((event) => event.content)
      .join(" ");
    ambienceSetScene([
      shown.currentScene,
      shown.backdropScene,
      focusedLocation?.name,
      focusedLocation?.description,
      shown.ambience?.note,
      recentStory
    ].filter(Boolean).join(" "), {
      sounds: shown.ambience?.sounds,
      acoustics: shown.ambience?.acoustics
    });
  }, [campaign, shown, sessionState, storyStarted]);

  // Turn deadline backstop (#1/#2): the TV is always present, so it nudges the
  // server when a round/turn stalls at any place: resolving a round with whoever
  // locked in, or skipping an idle combatant. Fires at most once per deadline;
  // the server re-checks `auto`. Timers wait while a place's story is playing.
  const backstopRef = useRef(new Set<string>());
  useEffect(() => {
    if (sessionState !== "live") return;
    if (!campaign || campaign.status !== "active" || campaign.dmStatus || reconnecting) return;
    for (const { id, turnState } of campaign.locations || []) {
      if (!turnState?.deadlineAt || Date.now() <= Date.parse(turnState.deadlineAt)) continue;
      const key = `${id} ${turnState.deadlineAt}`;
      if (backstopRef.current.has(key)) continue;
      backstopRef.current.add(key);
      const action = turnState.mode === "combat" ? "skipTurn" : "resolveRound";
      api.party({ campaignId: campaign.id, action, auto: true, locationId: id, activeId: turnState.activeId, deadlineAt: turnState.deadlineAt, hostToken: tvToken })
        .finally(() => backstopRef.current.delete(key)).catch(() => undefined);
    }
  }, [campaign, sessionState, tvToken, reconnecting]);

  // The Weaving's monotonic progress — phases ratchet, status changes nudge,
  // and the bar never regresses no matter how the raw dmPhase jumps around.
  // Gated to the weave itself: the lobby's portrait forging emits dmPhase
  // "sheet" + status churn, which would pre-charge the model to ~90%.
  const weaveActive = !!campaign && campaign.status === "active" && !storyStarted;
  const weave = useWeaveProgress(weaveActive, campaign?.dmPhase, campaign?.dmStatus, storyStarted);

  // When the opening finishes, hold the forged world on screen until its own
  // bar has genuinely reached 100% and its landmark stands, then linger a
  // beat longer to take it in, before handing over to the stage. This used to be timed
  // off a fixed wall-clock window — if the bar was still climbing (say 57%)
  // when that window ran out, the screen cut straight to the live stage with
  // the animation never finishing. It's now driven by the bar's own state:
  // `weave.progress` (paced by useWeaveProgress's own aggregate close-out, see
  // that file) decides when the finale is actually done, not a guessed
  // duration. `inFinaleWindow` gates all of this to a transition genuinely
  // observed THIS mount — a fresh mount of an already-running story must
  // still skip straight to the stage with no finale at all.
  const inFinaleWindow = useRef(false);
  const finaleDeadlineRef = useRef(0);
  const [finaleHoldUntil, setFinaleHoldUntil] = useState<number | null>(null);
  const [worldBuilt, setWorldBuilt] = useState(false);
  const [, forceRender] = useState(0);
  const prevStoryStarted = useRef<boolean | null>(null);
  useEffect(() => {
    if (!campaign) return;
    const was = prevStoryStarted.current;
    prevStoryStarted.current = storyStarted;
    if (was === false && storyStarted && campaign.status === "active") {
      inFinaleWindow.current = true;
      finaleDeadlineRef.current = Date.now() + FINALE_SAFETY_MS;
      setFinaleHoldUntil(null);
      const safety = setTimeout(() => forceRender((n) => n + 1), FINALE_SAFETY_MS + 50);
      return () => clearTimeout(safety);
    }
  }, [campaign, storyStarted]);

  const settled = inFinaleWindow.current && storyStarted && weave.progress >= 0.999;
  useEffect(() => {
    if (!settled) return;
    const hold = worldBuilt ? FINALE_HOLD_MS : WORLD_WAIT_MS;
    setFinaleHoldUntil(Date.now() + hold);
    const timer = setTimeout(() => forceRender((n) => n + 1), hold + 50);
    return () => clearTimeout(timer);
  }, [settled, worldBuilt]);

  // Background profile preparation never covers a live story. An actual
  // intermission ends as soon as the turn commits, including at the 80-event cap.
  const visiblePause = campaign ? derivePause(campaign, storyStarted) : null;

  if (!campaign) {
    return (
      <div className="screen loading-screen">
        <StillCountry />
        <div className="portal-veil" />
        <div className="loading-center">
          {!seatError && <span className="forge-circle" aria-hidden />}
          <p>{seatError || (lost ? "The table is unreachable — is the server still running?" : "Opening the saga…")}</p>
          {reconnecting && <button className="ghost-button" onClick={refresh}>Try now</button>}
          {(lost || seatError) && <button className="ghost-button" onClick={onExit}>Back to title screen</button>}
        </div>
      </div>
    );
  }

  // Not the live TV: don't mount HostLobby/Weaving/HostStage at all, so none
  // of their audio/sfx/presenting side effects can run from this screen.
  if (sessionState === "conflict" || sessionState === "deposed") {
    return <HostTakeoverPrompt mode={sessionState} onTakeover={() => void request("claimHost")} busy={retrying} error={requestError} onExit={onExit} />;
  }

  const connection = reconnecting ? (
    <div role="status" className="tv-reconnect net-banner reconnecting">
      {lost ? "Still trying to reach the table…" : "Reconnecting to the table…"}
      <button onClick={refresh}>Try now</button>
      {lost && <button onClick={onExit}>Leave screen</button>}
    </div>
  ) : null;

  if (campaign.status === "lobby") {
    return (
      <>
        <HostLobby campaign={campaign} theme={activeMusicTheme} hostToken={tvToken} reconnecting={reconnecting} />
        <MusicWidget />
        {connection}
      </>
    );
  }

  const finaleCutoff = finaleHoldUntil ?? finaleDeadlineRef.current;
  const inFinale = inFinaleWindow.current && storyStarted && Date.now() < finaleCutoff;
  if (!storyStarted && !campaign.dmStatus) {
    return <div className="screen loading-screen">
      <StillCountry />
      <div className="loading-center is-plate">
        <h1 className="panel-title">The opening was interrupted</h1>
        <p>Your party and character sheets are saved. Retry here or change the storyteller from the leader’s phone.</p>
        <button className="primary-button" disabled={retrying || reconnecting} onClick={() => void request("start")}>
          {retrying ? "Resuming…" : "Retry opening"}
        </button>
        {requestError && <p className="form-error" role="alert">{requestError}</p>}
        <button className="ghost-button" onClick={onExit}>Back to title screen</button>
      </div>
      {connection}
    </div>;
  }
  if (!storyStarted || inFinale) {
    return (
      <>
        <Weaving
          title={campaign.isRandomized && !storyStarted ? "Breaking the seal…" : campaign.title}
          progress={weave.progress}
          complete={inFinale}
          joinCode={campaign.joinCode}
          theme={activeMusicTheme}
          onBuilt={() => setWorldBuilt(true)}
        />
        <MusicWidget />
        {connection}
      </>
    );
  }

  return (
    <>
      <HostStage campaign={campaign} onPlace={setPlace} onExit={onExit} theme={activeMusicTheme} />
      {visiblePause ? (
        <StoryPause kind={visiblePause.kind} detail={visiblePause.detail} playerName={visiblePause.playerName} theme={activeMusicTheme} />
      ) : null}
      <MusicWidget />
      {connection}
    </>
  );
}
