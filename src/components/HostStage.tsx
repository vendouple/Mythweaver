"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  AmbienceAcoustic,
  AmbienceMood,
  AmbienceSound,
  Campaign,
  CampaignEnding,
  DiceOutcome,
  DisplayEvent,
  EndingKind,
  EndingStat,
  Player,
  SeatOutcome,
  SfxCue,
  StageEffectKind,
  StoryCharacter
} from "@/lib/campaign/types";
import { firstBeats } from "@/lib/client/opening";
import { api, accentColor, getTvToken, playbackSequence, type ChatTargetOption, type HousekeepingStatus, type NarrationFailure } from "@/lib/client/api";
import { bgmDuck, bgmHush, bgmIsMuted, bgmSetContext, bgmSetTheme, bgmStop, subscribeBgm, type BgmContext } from "@/lib/client/audio";
import { ambienceSetScene, ambienceStop, ambienceAccent, ambienceHush } from "@/lib/client/ambience";
import { useGentle } from "@/lib/client/gentle";
import { playSfx, sfxSetSpace, sfxStop } from "@/lib/client/sfx";
import { parseInline, plainText, renderTokens } from "@/lib/client/markup";
import { useTtsSpeech } from "@/lib/client/speech";
import { CampaignThemeSettings } from "./CampaignThemeSettings";
import DirectorDebugFeed from "./DirectorDebugFeed";
import { NarrationSettings } from "./NarrationSettings";
import PartySeats from "./PartySeats";
import FightOrder from "./FightOrder";
import FoePlates from "./FoePlates";
import Icon from "./Icon";
import Profile, { type Peek } from "./Profile";
import { findFighter, holdHealth } from "@/lib/campaign/battlefield";
import { looksOf, streaksOf } from "@/lib/campaign/looks";
import SideNotifications from "./SideNotifications";
import { isSideNotification } from "@/lib/campaign/notifications";
import { ACCENT_THEMES, applyAccent, currentAccent, initAccent } from "@/lib/client/theme";
import { expandPlaybackEvent, remainingReadMs } from "@/lib/campaign/beats";
import { sceneAt } from "@/lib/campaign/scene";
import { diceGroup, isSave, seatOutcome, seatView } from "@/lib/campaign/seats";
import { isEligible } from "@/lib/campaign/turns";
import { charAtLetter, HUSH, lettersIn, soundsOf, strikeOf, type Strike } from "@/lib/campaign/cues";
import { settingOf } from "@/lib/campaign/setting";
import StageWorld, { type AtmosphereHandle } from "@/components/three/StageWorld";
import DiceTheater, { preloadDice, type DiceRollData } from "@/components/three/DiceTheater";
import DebugWorkbench from "./DebugWorkbench";
import { INITIAL_OPTIONS, DebugSceneView, type DebugScene } from "./DebugScenes";
import type { DebugFinale } from "./debugFinales";
import Tome from "./Tome";
import OutroTheater from "@/components/three/OutroTheater";
import { themeVisual, ThemeKey } from "@/components/three/themeVisuals";
import { useThemeSkin } from "@/lib/client/skin";
import StageDebugPanel, { type DebugBeat, type DebugTable } from "@/components/StageDebugPanel";

const MOOD_GRADES: Record<string, string> = {
  calm: "linear-gradient(180deg, rgba(30,24,10,0.12), rgba(5,7,13,0.55))",
  tense: "linear-gradient(180deg, rgba(10,20,28,0.3), rgba(4,6,10,0.68))",
  adrenaline: "linear-gradient(180deg, rgba(40,36,8,0.22), rgba(6,10,8,0.56))",
  battle: "linear-gradient(180deg, rgba(48,10,4,0.3), rgba(10,3,2,0.62))",
  boss: "linear-gradient(180deg, rgba(34,6,26,0.42), rgba(6,2,8,0.74))",
  mystery: "linear-gradient(180deg, rgba(22,12,48,0.32), rgba(6,4,16,0.66))",
  dread: "linear-gradient(180deg, rgba(6,8,12,0.5), rgba(2,3,5,0.8))",
  triumph: "linear-gradient(180deg, rgba(48,34,6,0.18), rgba(8,6,2,0.5))",
  wonder: "linear-gradient(180deg, rgba(6,34,38,0.26), rgba(3,8,12,0.58))",
  somber: "linear-gradient(180deg, rgba(14,18,28,0.4), rgba(4,6,10,0.72))",
  outro: "linear-gradient(180deg, rgba(48,36,12,0.28), rgba(8,6,4,0.7))"
};

type DebugMoodKey = AmbienceMood | `outro-${EndingKind}`;

/**
 * How recently an ending has to have landed for the outro to wait on the
 * turn's closing beats. A saga that just closed in front of the table gets its
 * final dialogue and epilogue first; reopening the TV on a long-finished
 * campaign still cuts straight to the credits.
 */
const FRESH_ENDING_MS = 5 * 60_000;

type Beat = DisplayEvent;
const NOBODY: readonly string[] = [];
/** How long results stay on the seats after the story has been told. */
const LINGER_MS = 12_000;
/** How long one blow of a fight stays up once it is written. */
const QUICK_MS = 1500;
/** How long the name card of a new place is up before its story starts. */
const CUT_MS = 2300;

/**
 * The environmental bed that belongs to each weather-style stage effect.
 *
 * `shake`/`flash`/`darkness`/`heartbeat` already have their own one-shot foley;
 * these four are pure particle systems, so they borrow the real recording of
 * the thing they're drawing. `embers` has no "embers" shelf — fire is what
 * embers come off, so that's the right bed.
 */
const EFFECT_AMBIENCE: Partial<Record<StageEffectKind, AmbienceSound>> = {
  rain: "rain",
  snow: "snow",
  fog: "wind",
  embers: "fire"
};
/** Genres whose lights hang on wires, so darkness sounds like the power failing. */
const WIRED = new Set<ThemeKey>(["scifi", "horror", "noir", "modern", "postapoc", "cyberpunk", "spaceopera", "urbanfantasy", "superhero"]);

/** Where somebody sits on the screen, 0 at the left and 1 at the right. */
const seatOf = (id: string) => {
  const seat = [...document.querySelectorAll<HTMLElement>("[data-player], [data-npc]")].find((el) => el.dataset.player === id || el.dataset.npc === id);
  const box = seat?.getBoundingClientRect();
  return box ? Math.max(0, Math.min(1, (box.left + box.width / 2) / window.innerWidth)) : 0.5;
};

/**
 * The living stage: painted scene, mood atmosphere, letterboxed chronicle
 * that performs story beats one at a time, hero rails, dice cinematics, and
 * a hidden director's drawer for the human host.
 */
export default function HostStage({
  campaign: live,
  heard,
  onExit,
  onPlace,
  theme,
  debugMode = false,
  onDebugTable
}: {
  campaign: Campaign;
  /** Set after a loading screen: the events from before the opening. The rest is performed. */
  heard?: ReadonlySet<string>;
  onExit: () => void;
  /** The place on screen changed, so music and ambience can follow it. */
  onPlace?: (locationId: string | undefined) => void;
  theme?: ThemeKey | string | null;
  debugMode?: boolean;
  /** Preview lab only: seats a sample party. */
  onDebugTable?: (table: DebugTable) => void;
}) {
  // This tab's TV identity. Every privileged party action the stage performs
  // (stage controls, playback telemetry) carries it so the server can tell a
  // host screen from an arbitrary caller — same per-tab token the poll and the
  // takeover prompt already use, so nothing new is stored.
  const tvToken = useMemo(() => getTvToken(), []);
  // The TV shows the place whose story it is playing, which can be a scene
  // behind the one the storyteller is already writing.
  const [place, setPlace] = useState(live.focusedLocationId);
  const scene = useMemo(() => sceneAt(live, place), [live, place]);
  const seenRef = useRef<Set<string> | null>(null);
  const queueRef = useRef<Beat[]>([]);
  // Beat ids whose linked effect has already fired — prevents re-firing on
  // re-render or on the refresh recap replay.
  const beatFxFiredRef = useRef<Set<string>>(new Set());
  const [currentBeat, setCurrentBeat] = useState<Beat | null>(null);
  // Nobody's health changes on screen before the blow that changes it has landed.
  const waitingBlows = [
    ...(currentBeat ? [{ ...currentBeat, facts: currentBeat.facts?.filter((_, i) => !beatFxFiredRef.current.has(`${currentBeat.id}@${(currentBeat.marks?.length ?? 0) + i}`) && !beatFxFiredRef.current.has(currentBeat.id.split("#")[0])) }] : []),
    ...queueRef.current,
    ...(seenRef.current ? scene.displayEvents.filter((e) => e.facts && !seenRef.current!.has(e.id)) : []),
  ].filter((e) => e.facts?.length);
  const heldKey = waitingBlows.flatMap((e) => e.facts!.map((f, i) => `${e.id}${i}`)).join();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const campaign = useMemo(() => holdHealth(scene, waitingBlows), [scene, heldKey]);
  const [cut, setCut] = useState<{ name: string; heroes: string } | null>(null);
  useEffect(() => { onPlace?.(place); }, [place, onPlace]);
  useEffect(() => {
    if (!cut) return;
    const timer = setTimeout(() => setCut(null), CUT_MS);
    return () => clearTimeout(timer);
  }, [cut]);
  const [debugOpen, setDebugOpen] = useState(debugMode);
  const [debugTheme, setDebugTheme] = useState<ThemeKey | null>(null);
  const [debugMood, setDebugMood] = useState<DebugMoodKey | null>(null);
  const [finale, setFinale] = useState<DebugFinale | null>(null);
  const debugOutro = finale?.ending.kind;
  const [options, setOptions] = useState(INITIAL_OPTIONS);
  const [extraEntries, setExtraEntries] = useState<DisplayEvent[]>([]);
  const [dicePreview, setDicePreview] = useState<{ compact: boolean; repeat: boolean }>();
  const [resetKey, setResetKey] = useState(0);
  const [stopCount, setStopCount] = useState(0);
  const [debugScene, setDebugScene] = useState<DebugScene | null>(null);
  const [previewKey, setPreviewKey] = useState(0);
  const [debugStopped, setDebugStopped] = useState(false);
  const [debugSigil, setDebugSigil] = useState(false);
  const [loomProgress, setLoomProgress] = useState(0.15);
  const visual = themeVisual(debugTheme || theme);
  useThemeSkin(visual.key);

  // Exercise the actual intro component, including its complete state and hold.
  useEffect(() => {
    if (debugScene !== "loom") return;
    const started = performance.now();
    setLoomProgress(0);
    const timer = setInterval(() => {
      const elapsed = performance.now() - started;
      setLoomProgress(Math.min(1, elapsed / 10000));
      if (elapsed >= 11500) setDebugScene(null);
    }, 100);
    return () => clearInterval(timer);
  }, [debugScene, previewKey]);
  /* ------------------------------------------------------------------ */
  /* Backdrop crossfade                                                  */
  /* ------------------------------------------------------------------ */
  const [layers, setLayers] = useState<Array<{ url: string; key: number }>>(() =>
    campaign.currentImageUrl ? [{ url: campaign.currentImageUrl, key: 0 }] : []
  );
  useEffect(() => {
    const url = campaign.currentImageUrl;
    if (!url) return;
    setLayers((prev) => {
      if (prev.length && prev[prev.length - 1].url === url) return prev;
      const next = [...prev, { url, key: (prev[prev.length - 1]?.key ?? 0) + 1 }];
      return next.slice(-2);
    });
  }, [campaign.currentImageUrl]);

  /* ------------------------------------------------------------------ */
  /* Chronicle playback                                                  */
  /* ------------------------------------------------------------------ */
  const beatStarted = useRef(0);
  const [shownChars, setShownChars] = useState(0);
  const [holdMs, setHoldMs] = useState(0);
  const [activeDice, setActiveDice] = useState<DiceRollData | null>(null);
  useEffect(preloadDice, []);
  const [tomeOpen, setTomeOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pump, setPump] = useState(0);
  const [speechOutcome, setSpeechOutcome] = useState<{ beatId: string; spoken: boolean } | null>(null);
  const presentedBatches = useRef(new Set<string>());

  // Parse the beat's inline markdown once; the typewriter walks visible
  // characters only, so *marks* never flash on screen mid-reveal.
  const beatTokens = useMemo(() => parseInline(currentBeat?.content || ""), [currentBeat]);
  const beatPlain = useMemo(() => plainText(beatTokens), [beatTokens]);
  const currentBeatId = currentBeat?.id;
  const currentBatchId = currentBeat?.ttsBatchId;
  const quick = !!currentBeat?.quick;

  // Ingest new display events into the playback queue (never replay history).
  useEffect(() => {
    if (!seenRef.current) {
      seenRef.current = new Set(campaign.displayEvents.map((event) => event.id));
      const { play, recap } = firstBeats(campaign, heard);
      for (const event of play) queueRef.current.push(...expandPlaybackEvent(event, campaign));
      if (play.length) setPump((n) => n + 1);
      if (recap) {
        beatFxFiredRef.current.add(recap.id); // don't replay its linked effect
        const [firstRecapBeat, ...remainingRecapBeats] = expandPlaybackEvent(recap, campaign);
        if (recap.locationId) setPlace(recap.locationId);
        setCurrentBeat(firstRecapBeat);
        queueRef.current.push(...remainingRecapBeats);
        setShownChars(plainText(parseInline(firstRecapBeat.content || "")).length);
      }
      return;
    }
    const seen = seenRef.current;
    let added = false;
    for (const event of campaign.displayEvents) {
      if (seen.has(event.id)) continue;
      seen.add(event.id);
      if (isSideNotification(event)) continue;
      for (const beat of expandPlaybackEvent(event, campaign)) queueRef.current.push(beat);
      added = true;
    }
    if (added) setPump((n) => n + 1);
    // campaign.status only steers the one-time recap decision above; re-running
    // on a status change is a no-op once every event is already seen, and so is
    // `heard`, which only matters on arrival.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaign]);

  const fighting = !!campaign.locations?.find((l) => l.id === place)?.turnState?.classic;
  const playersById = useMemo(() => {
    const map = new Map<string, Player>();
    for (const player of campaign.players) map.set(player.id, player);
    return map;
  }, [campaign.players]);
  const { speak: speakTts, stop: stopTts, heard: voiceAt } = useTtsSpeech(
    campaign.id,
    campaign.ttsBatchId,
    tvToken,
    !debugMode && campaign.ttsEnabled !== false,
    campaign.ttsVolume ?? 1
  );

  const advance = useCallback(() => {
    if (advanceTimer.current) {
      clearTimeout(advanceTimer.current);
      advanceTimer.current = null;
    }
    stopTts();
    setCurrentBeat(null);
    setHoldMs(0);
    setPump((n) => n + 1);
  }, [stopTts]);

  // Every poll brings a new campaign object; timers here must not restart for that.
  const liveRef = useRef(live);
  liveRef.current = live;
  const cutTo = useCallback((id: string) => {
    const live = liveRef.current;
    const loc = live.locations?.find((l) => l.id === id);
    setPlace(id);
    if (!loc) return;
    const heroes = live.players.filter((p) => p.locationId === id && !p.away).map((p) => p.characterName || p.name).join(", ");
    setCut({ name: loc.name, heroes });
  }, []);

  // Take the next beat when idle.
  useEffect(() => {
    // Nothing is taken while arriving: development runs arrival effects twice,
    // and the opening would lose its first line.
    if (!pump || currentBeat || activeDice || cut) return;
    const next = queueRef.current[0];
    if (!next) return;
    if (next.locationId && next.locationId !== place && liveRef.current.locations?.some((l) => l.id === next.locationId)) return cutTo(next.locationId);
    queueRef.current.shift();
    if (next.type === "dice" && next.dice) {
      const rollOf = (event: Beat): DiceRollData => {
        const dice = event.dice!, roller = event.playerId ? playersById.get(event.playerId) : undefined;
        return {
          id: event.id,
          notation: dice.notation,
          reason: dice.reason || event.content || "Fate decides",
          rolls: dice.rolls,
          modifier: dice.modifier,
          total: dice.total,
          d20Mode: dice.d20Mode,
          dc: dice.dc,
          outcome: dice.outcome,
          speaker: event.speaker !== "Dice" ? event.speaker : undefined,
          playerId: dice.isNpc ? undefined : event.playerId,
          isNpc: dice.isNpc,
          brisk: fighting,
          color: roller ? accentColor(roller.color) : (dice.isNpc ? "#c48a8a" : undefined)
        };
      };
      // Checks made together land together; a natural 20 or 1 is thrown alone.
      const waiting = [next, ...queueRef.current.filter((b, i, all) => all.slice(0, i + 1).every((x) => x.locationId === next.locationId))], together = diceGroup(waiting);
      if (together > 1) {
        queueRef.current.splice(0, together - 1);
        const cast = waiting.slice(0, together);
        const reason = cast.every((e) => e.dice?.reason === "Initiative") ? "Who moves first?" : cast.every((e) => isSave(e.dice?.reason)) ? "Who withstands it?" : cast.every((e) => e.dice?.isNpc) ? "The enemies strike" : "Everyone's fate at once";
        setActiveDice({ ...rollOf(next), reason, speaker: undefined, group: waiting.slice(0, together).map(rollOf) });
      } else setActiveDice(rollOf(next));
      return;
    }
    setCurrentBeat(next);
    setShownChars(0);
    setHoldMs(0);
    playSfx("beat");
  }, [pump, currentBeat, activeDice, cut, place, cutTo, playersById, fighting]);

  // Audio belongs only to the turn the TV is actively presenting. TTL still
  // protects a crashed tab, while this releases normally completed/skipped
  // batches as soon as the local queue drains.
  useEffect(() => {
    const needed = new Set([currentBeat, ...queueRef.current].flatMap((beat) => beat?.ttsBatchId || []));
    for (const batchId of presentedBatches.current) {
      if (needed.has(batchId)) continue;
      presentedBatches.current.delete(batchId);
      fetch("/api/tts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "release", campaignId: campaign.id, batchId, hostToken: tvToken })
      }).catch(() => undefined);
    }
    for (const batchId of needed) presentedBatches.current.add(batchId);
  }, [campaign.id, currentBeat, activeDice, pump, tvToken]);

  useEffect(() => {
    beatStarted.current = performance.now();
  }, [currentBeatId]);

  // TTS begins alongside the subtitle typewriter. The clip completion becomes
  // the beat barrier; missing, disabled, or failed clips use the remaining
  // text-only timing instead of blocking the table.
  useEffect(() => {
    if (!currentBeatId) {
      setSpeechOutcome(null);
      return;
    }
    let cancelled = false;
    // A blow in a fight is never voiced, so there is nothing to wait for.
    if (quick) { setSpeechOutcome({ beatId: currentBeatId, spoken: false }); return; }
    setSpeechOutcome(null);
    void speakTts(currentBeatId, currentBatchId).then((spoken) => {
      if (!cancelled) setSpeechOutcome({ beatId: currentBeatId, spoken });
    });
    return () => {
      cancelled = true;
      stopTts();
    };
  }, [currentBeatId, currentBatchId, quick, speakTts, stopTts]);

  // Typewriter + auto-advance (paced over visible characters only).
  useEffect(() => {
    if (!currentBeat) return;
    if (shownChars >= beatPlain.length) {
      if (!speechOutcome || speechOutcome.beatId !== currentBeat.id) return;
      if (speechOutcome.spoken) {
        const tail = 550;
        setHoldMs(tail);
        advanceTimer.current = setTimeout(advance, tail);
        return () => {
          if (advanceTimer.current) clearTimeout(advanceTimer.current);
        };
      }
      const hold = currentBeat.quick ? QUICK_MS : remainingReadMs(beatPlain, performance.now() - beatStarted.current);
      setHoldMs(hold);
      advanceTimer.current = setTimeout(advance, hold);
      return () => {
        if (advanceTimer.current) clearTimeout(advanceTimer.current);
      };
    }
    const step = beatPlain.length > 420 ? 4 : 2;
    // Slow frames must not stretch a passage by an extra render per tick.
    const timer = setTimeout(() => {
      const elapsedTicks = Math.floor((performance.now() - beatStarted.current) / 24);
      setShownChars(n => Math.min(Math.max(n + step, elapsedTicks * step), beatPlain.length));
    }, 24);
    return () => clearTimeout(timer);
  }, [currentBeat, beatPlain, shownChars, speechOutcome, advance]);

  // A seat keeps its move until the story has reached it, then shows how it went.
  const [told, setTold] = useState<ReadonlySet<string>>(new Set());
  const [lingering, setLingering] = useState(false);
  const busy = !!campaign.dmStatus || !!currentBeat || !!activeDice || queueRef.current.length > 0;
  const moveKeys = useMemo(
    () => Object.entries(campaign.seatMoves || {}).filter(([, move]) => move.told).map(([id, move]) => `${id} ${move.at}`),
    [campaign.seatMoves]
  );
  const moveKeysRef = useRef(moveKeys);
  moveKeysRef.current = moveKeys;
  const reached = currentBeat?.about && shownChars >= beatPlain.length ? currentBeat.about : null;
  useEffect(() => {
    if (!reached) return;
    setTold((now) => new Set([...now, ...moveKeysRef.current.filter((key) => reached.includes(key.split(" ")[0]))]));
  }, [reached]);
  useEffect(() => {
    if (busy) return;
    // A short wait, so the gap between an answer arriving and its first line spoils nothing.
    const show = setTimeout(() => { setTold(new Set(moveKeysRef.current)); setLingering(true); }, 500);
    const rest = setTimeout(() => setLingering(false), LINGER_MS);
    return () => { clearTimeout(show); clearTimeout(rest); setLingering(false); };
  }, [busy]);
  // Nothing left to play here: leave the results up a moment, then go where the story is being written.
  useEffect(() => {
    if (busy || !live.focusedLocationId || live.focusedLocationId === place) return;
    const go = setTimeout(() => cutTo(live.focusedLocationId!), 3500);
    return () => clearTimeout(go);
  }, [busy, live.focusedLocationId, place, cutTo]);
  const revealed = useMemo(() => new Set(moveKeys.filter((key) => told.has(key)).map((key) => key.split(" ")[0])), [moveKeys, told]);

  // How this round's dice fell, once the table has seen them land.
  const [rolled, setRolled] = useState<ReadonlyMap<string, SeatOutcome>>(new Map());
  const landed = useCallback((roll: DiceRollData | null) => {
    const fell = (roll?.group || (roll ? [roll] : [])).flatMap((one) => { const how = seatOutcome(one.outcome); return one.playerId && how ? [[one.playerId, how] as const] : []; });
    if (fell.length) setRolled((now) => new Map([...now, ...fell]));
  }, []);
  useEffect(() => { if (!busy) setRolled(new Map()); }, [busy]);
  const rolling = useMemo(() => (activeDice?.group || (activeDice ? [activeDice] : [])).flatMap((one) => one.playerId || []), [activeDice]);

  // The state each portrait shows. A condition the storyteller has only just
  // written waits, like health does, until the story reaches whoever has it.
  const steady = useRef(new Map<string, Pick<Player, "conditions" | "effects" | "canAct">>());
  const speakingKey = currentBeat?.about?.join() || "";
  const looks = useMemo(() => {
    const unseen = new Set([...queueRef.current, ...(activeDice?.group || (activeDice ? [activeDice] : []))].map((e) => e.id));
    const runs = streaksOf(campaign.displayEvents.filter((e) => e.type === "dice" && seenRef.current?.has(e.id)), unseen), about = speakingKey.split(",");
    return new Map([...campaign.players, ...campaign.storyCharacters].map((one) => {
      if (!busy || fighting || about.includes(one.id) || !steady.current.has(one.id)) steady.current.set(one.id, { conditions: one.conditions, effects: one.effects, canAct: one.canAct });
      return [one.id, looksOf({ ...one, ...steady.current.get(one.id) }, runs.get(one.id))];
    }));
    // The queue is a ref; `pump` says when it moved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaign.players, campaign.storyCharacters, campaign.displayEvents, activeDice, pump, busy, fighting, speakingKey]);

  // Pointing at anybody opens who they are. P opens everybody's plan.
  const [peek, setPeek] = useState<Peek | null>(null);
  const [plansOpen, setPlansOpen] = useState(false);
  const pointAt = useCallback((event: { target: EventTarget; currentTarget: HTMLElement }) => {
    const el = (event.target as HTMLElement).closest?.<HTMLElement>("[data-player], [data-npc]");
    if (!el) return setPeek(null);
    const id = el.dataset.player || el.dataset.npc!, stage = event.currentTarget.getBoundingClientRect(), box = el.getBoundingClientRect();
    const middle = ((box.top + box.height / 2 - stage.top) / stage.height) * 100;
    setPeek((was) => was?.id === id ? was : el.dataset.player ? { id, at: "party", x: ((box.left + box.width / 2 - stage.left) / stage.width) * 100, y: ((stage.bottom - box.top) / stage.height) * 100 }
      : el.closest(".is-allies") ? { id, at: "left", x: ((box.right - stage.left) / stage.width) * 100, y: middle } : { id, at: "right", x: ((stage.right - Math.min(box.left, el.firstElementChild!.getBoundingClientRect().left)) / stage.width) * 100, y: middle });
  }, []);

  // Space / click skips typing, then skips the hold.
  const skip = useCallback(() => {
    if (!currentBeat) return;
    if (shownChars < beatPlain.length) {
      setShownChars(beatPlain.length);
    } else {
      advance();
    }
  }, [currentBeat, beatPlain, shownChars, advance]);

  // The final "idle" message matters as much as the first "playing" one.
  // Refresh long beats and retry a lost acknowledgement, but never retry an
  // old beat over the new one, even when the browser wakes from sleep.
  useEffect(() => {
    if (debugMode) return;
    const active = !!currentBeat || !!activeDice || queueRef.current.length > 0;
    const locationIds = [...new Set([...(currentBeat || activeDice ? [place] : []), ...queueRef.current.map((beat) => beat.locationId)])].filter(Boolean);
    let stopped = false, timer: ReturnType<typeof setTimeout>, pending: AbortController | undefined;
    const send = async () => {
      if (stopped || pending) return;
      clearTimeout(timer);
      pending = new AbortController();
      const timeout = setTimeout(() => pending?.abort(), 5000);
      try {
        await api.party({ campaignId: campaign.id, action: "presenting", active, locationIds, hostToken: tvToken, sequence: playbackSequence() }, pending.signal);
        if (!stopped && active) timer = setTimeout(send, 6000);
      } catch {
        if (!stopped) timer = setTimeout(send, 1500);
      } finally { clearTimeout(timeout); pending = undefined; }
    };
    const wake = () => { if (!document.hidden) void send(); };
    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", wake);
    void send();
    return () => {
      stopped = true;
      pending?.abort();
      clearTimeout(timer);
      window.removeEventListener("online", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [campaign.id, currentBeat, activeDice, place, pump, tvToken, debugMode]);

  // Host fast-forward: flush the ENTIRE queue right now (not just the current
  // beat) and immediately tell the server playback is done, so a long turn
  // can be skipped in one motion and controllers unlock without waiting out
  // every remaining beat.
  const fastForwardAll = useCallback(() => {
    if (advanceTimer.current) {
      clearTimeout(advanceTimer.current);
      advanceTimer.current = null;
    }
    stopTts();
    queueRef.current = [];
    setCurrentBeat(null);
    setHoldMs(0);
    setShownChars(0);
    setActiveDice(null);
    setPump((n) => n + 1);
  }, [stopTts]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input,textarea,select,[contenteditable]")) return;
      if (event.code === "Space" && !drawerOpen && !tomeOpen && !debugScene && !debugOutro && !target?.closest("button,.debug-menu")) {
        event.preventDefault();
        if (event.shiftKey) fastForwardAll();
        else skip();
      }
      if (event.key.toLowerCase() === "d") {
        setTomeOpen(false);
        if (debugMode) setDebugOpen((open) => tomeOpen || !open);
        else setDrawerOpen((open) => !open);
      }
      if (event.key.toLowerCase() === "p") setPlansOpen((open) => !open);
      if (event.key.toLowerCase() === "t") {
        setDrawerOpen(false);
        setTomeOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [skip, fastForwardAll, debugMode, debugScene, debugOutro, drawerOpen, tomeOpen]);

  /* ------------------------------------------------------------------ */
  /* Ambience + stage effects                                            */
  /* ------------------------------------------------------------------ */
  const atmosphereRef = useRef<AtmosphereHandle>(null);
  const fxSeenRef = useRef<Set<string> | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [shaking, setShaking] = useState(false);
  const [flashKey, setFlashKey] = useState(0);
  const [screenEffect, setScreenEffect] = useState<{ kind: StageEffectKind; key: number; strength: number } | null>(null);
  const effectTimers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const timers = effectTimers.current;
    return () => { for (const timer of timers) clearTimeout(timer); timers.clear(); };
  }, []);

  useEffect(() => {
    if (!shakeKey) return;
    setShaking(true);
    const timer = setTimeout(() => setShaking(false), 800);
    return () => clearTimeout(timer);
  }, [shakeKey]);
  const [darkUntil, setDarkUntil] = useState(0);
  const [pulseUntil, setPulseUntil] = useState(0);

  const gentle = useGentle();
  const [rattling, setRattling] = useState(false);
  const [struck, setStruck] = useState<{ id: string; kind: "hit" | "heal"; key: number } | null>(null);
  const [murmur, setMurmur] = useState<{ key: number; words: string[] } | null>(null);
  const later = useCallback((ms: number, work: () => void) => {
    if (ms <= 0) return work();
    const timer = setTimeout(() => { effectTimers.current.delete(timer); work(); }, ms);
    effectTimers.current.add(timer);
  }, []);
  const saying = useRef("");
  saying.current = beatPlain;
  const wired = WIRED.has(visual.key);

  // What one effect looks and sounds like, now. The scene performs it from the
  // inside; the page's own simpler version is only for screens that cannot.
  const perform = useCallback((strike: Strike) => {
    const { visual: kind, strength, who } = strike, x = who ? seatOf(who) : 0.5;
    for (const layer of strike.layers) later(layer.after ?? 0, () => playSfx(layer.cue, (0.4 + 0.6 * strength) * (layer.gain ?? 1), undefined, { x: layer.x ?? x }));
    if (who && kind) setStruck((was) => ({ id: who, kind: kind === "heal" || kind === "holy" ? "heal" : "hit", key: (was?.key ?? 0) + 1 }));
    if (!kind) return;
    const hush = HUSH[kind];
    if (hush) { bgmHush(...hush); ambienceHush(...hush); }
    if (kind === "whispers") {
      const words = saying.current.split(/\s+/).filter((word) => word.length > 2), from = (n: number) => words.slice(Math.floor((words.length * n) / 3)).slice(0, 3).join(" ");
      setMurmur((was) => ({ key: (was?.key ?? 0) + 1, words: words.length > 5 ? [from(0), from(1), from(2)] : [] }));
    }
    const shown = atmosphereRef.current?.burst(kind, { strength, x }) ?? false;
    if (kind === "shake" || kind === "shockwave") {
      if (!shown) setShakeKey((k) => k + 1);
      else { setRattling(true); later(700, () => setRattling(false)); }
    }
    if (shown) return;
    switch (kind) {
      case "flash":
      case "lightning": if (!gentle) setFlashKey((k) => k + 1); break;
      case "darkness":
      case "shadow": setDarkUntil(Date.now() + 4500); break;
      case "heartbeat": setPulseUntil(Date.now() + 5200); break;
      case "shake": case "rain": case "snow": case "fog": case "embers": break;
      default: setScreenEffect((was) => ({ kind, strength, key: (was?.key ?? 0) + 1 }));
    }
  }, [gentle, later]);

  // Fire a single stage effect (with its repeat/delay envelope). Shared by the
  // turn-level effects queue (campaign.effects) and beat-linked effects that
  // fire the instant their story beat performs.
  const fireEffect = useCallback((kind: StageEffectKind | undefined, strength = 0.6, repeat?: number, delayMs?: number, cues?: SfxCue[]) => {
    const times = Math.max(1, Math.min(12, Math.round(Number(repeat) || 1)));
    const gap = Math.max(0, Math.min(10000, Number(delayMs) || 0));
    // The storyteller's own sounds replace the usual ones.
    const layers = cues?.length ? cues.map((cue) => ({ cue })) : kind ? soundsOf(kind, strength, wired) : [];
    // A downpour used to start on screen while the room stayed silent, so
    // weather swells its own recording for as long as it lasts.
    const bed = kind && !cues?.length ? EFFECT_AMBIENCE[kind] : undefined;
    for (let i = 0; i < times; i += 1) later(gap * i, () => {
      perform({ visual: kind, layers, strength });
      if (bed) ambienceAccent(bed, 7000, strength);
    });
  }, [later, perform, wired]);

  const acoustics = campaign.ambience?.acoustics?.join();
  useEffect(() => sfxSetSpace((acoustics ? acoustics.split(",") : []) as AmbienceAcoustic[]), [acoustics]);

  // Marks and facts wait for their word: the one being spoken when there is a
  // voice, otherwise the one being written.
  const typed = useRef(0), outcome = useRef(speechOutcome);
  typed.current = shownChars;
  outcome.current = speechOutcome;
  useEffect(() => {
    const beat = currentBeat;
    if (!beat || (!beat.marks && !beat.facts) || beatFxFiredRef.current.has(beat.id.split("#")[0])) return;
    const text = plainText(parseInline(beat.content || "")), all = Math.max(1, lettersIn(text));
    let waiting = [
      ...(beat.marks || []).map((mark) => ({ at: mark.at, fire: () => fireEffect(mark.visual, 0.8, 1, 0, mark.cue ? [mark.cue] : undefined) })),
      ...(beat.facts || []).map((fact) => ({ at: fact.at, fire: () => perform(strikeOf(fact, text)) })),
    ].map((item, index) => ({ ...item, key: `${beat.id}@${index}`, share: item.at / all, char: charAtLetter(text, item.at) }));
    const timer = setInterval(() => {
      const voice = voiceAt(), silent = outcome.current?.beatId === beat.id;
      waiting = waiting.filter((item) => {
        if (voice !== undefined ? voice < item.share : !silent || typed.current < item.char) return true;
        if (!beatFxFiredRef.current.has(item.key)) { beatFxFiredRef.current.add(item.key); item.fire(); }
        return false;
      });
      if (!waiting.length) clearInterval(timer);
    }, 50);
    return () => clearInterval(timer);
  }, [currentBeat, fireEffect, perform, voiceAt]);

  useEffect(() => {
    const effects = campaign.effects || [];
    if (!fxSeenRef.current) {
      fxSeenRef.current = new Set(effects.map((fx) => fx.id));
      return;
    }
    const seen = fxSeenRef.current;
    for (const fx of effects) {
      if (seen.has(fx.id)) continue;
      seen.add(fx.id);
      fireEffect(fx.kind, fx.strength, fx.repeat, fx.delayMs, fx.cues);
    }
  }, [campaign.effects, fireEffect]);

  // Beat-linked effects: fire the moment a beat carrying an `effect` starts
  // performing on the TV (so a thunderclap lands on the line, not at turn
  // start). Guarded by id so a re-render or refresh-recap never replays it.
  useEffect(() => {
    const beat = currentBeat;
    if (!beat?.effect || !beat.id) return;
    if (beatFxFiredRef.current.has(beat.id) || beatFxFiredRef.current.has(beat.id.split("#")[0])) return;
    beatFxFiredRef.current.add(beat.id);
    fireEffect(beat.effect.visual, beat.effect.strength ?? 0.6, beat.effect.repeat, beat.effect.delayMs, beat.effect.cues);
  }, [currentBeat, fireEffect]);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (darkUntil <= now && pulseUntil <= now) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [darkUntil, pulseUntil, now]);

  // The selected tab may be a per-ending outro score; those share the base
  // "outro" grade/atmosphere on screen while the music plays their own shelf.
  const moodKey: DebugMoodKey = debugMood || campaign.ambience?.mood || "calm";
  const mood: AmbienceMood = (moodKey.startsWith("outro-") ? "outro" : moodKey) as AmbienceMood;
  const intensity = campaign.ambience?.intensity ?? 0.5;

  /* ------------------------------------------------------------------ */
  /* Music — the shared bard (HostExperience picks the score by mood);   */
  /* here we only duck under dice, mute, and unblock autoplay.           */
  /* ------------------------------------------------------------------ */
  // Muting is owned by the floating MusicWidget now; we only mirror the shared
  // bard state so the dice cinematic can silence its own foley when muted.
  const [muted, setMuted] = useState(() => bgmIsMuted());

  useEffect(() => subscribeBgm(({ muted: isMuted }) => setMuted(isMuted)), []);

  useEffect(() => {
    bgmDuck(!!activeDice);
  }, [activeDice]);

  // Debug gallery doubles as a live music preview: theme tabs flip the score's
  // genre, mood/outro tabs play their shelf, and a selected outro finale plays
  // its per-ending score — so every BGM/<shelf>/<genre>/ combination can be
  // auditioned from the tabs. Live games never enter here (debugMode only);
  // HostExperience remains the single bard driver on a real stage.
  useEffect(() => {
    if (!debugMode) return;
    bgmSetTheme(visual.key === "none" ? null : visual.key);
  }, [debugMode, visual.key]);
  useEffect(() => {
    if (!debugMode) return;
    if (debugStopped) { bgmStop(); return; }
    const opening = debugScene === "loom" || debugScene === "scrub" || debugScene === "timing";
    const lobby = debugScene === "gather" || debugScene === "forge-lobby" || debugScene === "still";
    bgmSetContext(opening ? "weaving" : lobby ? "lobby" : debugOutro ? `outro-${debugOutro}` : (moodKey as BgmContext));
  }, [debugMode, debugOutro, debugScene, moodKey, debugStopped]);

  /* ------------------------------------------------------------------ */
  /* Director drawer                                                     */
  /* ------------------------------------------------------------------ */
  const [activityCampaign, setActivityCampaign] = useState<string | null>(null);
  const activityEnabled = activityCampaign === campaign.id;
  useEffect(() => {
    try { setActivityCampaign(localStorage.getItem(`mythweaver:director-debug:${campaign.id}`) === "on" ? campaign.id : null); }
    catch { setActivityCampaign(null); }
  }, [campaign.id]);
  const toggleActivity = () => {
    const enabled = !activityEnabled;
    setActivityCampaign(enabled ? campaign.id : null);
    try { localStorage.setItem(`mythweaver:director-debug:${campaign.id}`, enabled ? "on" : "off"); } catch { /* Session toggle still works. */ }
  };
  const [accent, setAccent] = useState("gold");
  useEffect(() => {
    setAccent(initAccent() || currentAccent());
  }, []);
  const [sway, setSway] = useState("");
  const [swayBusy, setSwayBusy] = useState(false);
  const [paintPrompt, setPaintPrompt] = useState("");
  const [paintBusy, setPaintBusy] = useState(false);
  const sendSway = async () => {
    if (!sway.trim()) return;
    setSwayBusy(true);
    try {
      await api.party({ campaignId: campaign.id, action: "sway", guidance: sway.trim(), hostToken: tvToken });
      setSway("");
    } catch {
      // The drawer shows dmStatus; a failed sway simply leaves the text in place.
    } finally {
      setSwayBusy(false);
    }
  };

  const paintScene = async () => {
    if (!paintPrompt.trim()) return;
    setPaintBusy(true);
    try {
      await api.generateSceneImage(campaign.id, paintPrompt.trim());
      setPaintPrompt("");
    } catch {
      // ignore; host can retry
    } finally {
      setPaintBusy(false);
    }
  };

  const [resetBusy, setResetBusy] = useState(false);
  const resetStuckTurn = async () => {
    setResetBusy(true);
    try {
      await api.party({ campaignId: campaign.id, action: "resetTurn", hostToken: tvToken });
    } catch {
      // ignore; host can retry
    } finally {
      setResetBusy(false);
    }
  };

  const [nudgeBusy, setNudgeBusy] = useState(false);
  const nudgeBackdrop = async () => {
    setNudgeBusy(true);
    try {
      // Ask the Weaver to repaint the backdrop to match the CURRENT scene
      // (a visual refresh — it does not advance the plot or touch choices).
      await api.party({ campaignId: campaign.id, action: "nudge", hostToken: tvToken });
    } catch {
      // ignore; host can retry
    } finally {
      setNudgeBusy(false);
    }
  };

  const toggleSetting = (key: string, value: boolean) => {
    api.party({ campaignId: campaign.id, action: "updateSettings", [key]: value, hostToken: tvToken }).catch(() => undefined);
  };

  // Narration target status (read-only on the TV): show which model/provider
  // is currently selected, and who the party leader is (the one who can
  // switch it from their phone). The TV host isn't necessarily the party
  // leader, so switching is done on the leader's controller, not here.
  const [chatTargets, setChatTargets] = useState<ChatTargetOption[]>([]);
  const [selectedTargetId, setSelectedTargetId] = useState<string>("");
  const [targetsLoaded, setTargetsLoaded] = useState(false);
  const [targetConfigured, setTargetConfigured] = useState(true);
  const [narrationFailure, setNarrationFailure] = useState<NarrationFailure | null>(null);
  const [retryingTurn, setRetryingTurn] = useState(false);
  const [retryError, setRetryError] = useState("");
  async function recoverTurn() {
    if (!narrationFailure || retryingTurn) return;
    setRetryingTurn(true);
    setRetryError("");
    try {
      await api.party({ action: "retryFailedTurn", campaignId: campaign.id, hostToken: tvToken, failureAt: narrationFailure.at });
      setNarrationFailure(null);
    } catch (error) {
      setRetryError(error instanceof Error ? error.message : "Could not reach the table. Try again.");
    } finally {
      setRetryingTurn(false);
    }
  }
  const [housekeeping, setHousekeeping] = useState<HousekeepingStatus | null>(null);
  useEffect(() => {
    if (!drawerOpen) return;
    let cancelled = false;
    api.listChatTargets(campaign.id).then((res) => {
      if (cancelled) return;
      setChatTargets(res.targets);
      setSelectedTargetId(res.selectedChatTargetId);
      setTargetConfigured(res.selectedTargetConfigured !== false);
      setNarrationFailure(res.narrationFailure || null);
      setTargetsLoaded(true);
    }).catch(() => {});
    api.housekeepingStatus(campaign.id).then((res) => {
      if (cancelled) return;
      setHousekeeping(res.status);
    }).catch(() => {});
    return () => { cancelled = true; };
    // Keyed on the IDLE BOOLEAN, not the dmStatus string: that string changes
    // several times a turn (phase updates, "retrying (2/3)"), and each change
    // would fire two more /api/party POSTs that queue behind the campaign lock
    // the running turn is holding — a request pile-up that starves the TV's own
    // poll of browser sockets.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawerOpen, campaign.id, !campaign.dmStatus, campaign.narrationFailure?.at]);
  const currentTarget = chatTargets.find((t) => t.id === selectedTargetId);
  const partyLeader = campaign.players.find((player) => player.id === campaign.partyLeaderId);

  const previewAmbience = (sound: AmbienceSound, acoustics: AmbienceAcoustic[] = []) => {
    ambienceSetScene(`Gallery preview: ${sound}`, { sounds: [sound], acoustics });
  };

  const rollPreview = (roll: DiceRollData, compact = false, repeat = false) => {
    setDebugScene(null);
    setFinale(null);
    setDicePreview({ compact, repeat });
    setActiveDice(roll);
    setExtraEntries((entries) => [...entries.slice(-79), {
      id: roll.id, speaker: roll.speaker, type: "dice", content: roll.reason, dice: roll, createdAt: new Date().toISOString()
    }]);
  };

  const previewDice = (outcome: DiceOutcome, isNpc = false) => {
    const natural = outcome === "critical-success" ? 20 : outcome === "critical-failure" ? 1 : outcome.includes("failure") ? 5 : 15;
    const total = natural + 3;
    rollPreview({
      id: `debug-${outcome}-${Date.now()}`,
      notation: "1d20+3",
      reason: `Debug preview: ${outcome.replaceAll("-", " ")}`,
      rolls: [natural],
      modifier: 3,
      total,
      d20Mode: "normal",
      dc: 15,
      outcome,
      speaker: isNpc ? "The Adversary" : "UI Preview Hero",
      isNpc,
      color: isNpc ? "#c48a8a" : visual.accentBright
    });
  };

  /** Queue a sample story beat so the chronicle typewriter can be tested live. */
  const previewBeat = (type: DebugBeat) => {
    setDebugScene(null);
    setFinale(null);
    const hero = campaign.players[0];
    const heroName = hero?.characterName || hero?.name || "The Hero";
    const npcName = campaign.storyCharacters[0]?.name || "The Adversary";
    const samples: Record<DebugBeat, Beat> = {
      narration: {
        id: `debug-beat-${Date.now()}`,
        type: "narration",
        speaker: "NARRATOR",
        content: "The lanterns gutter as something *vast* shifts beneath the floorboards — and every eye at the table turns toward the **sealed door**.",
        createdAt: new Date().toISOString()
      },
      dialogue: {
        id: `debug-beat-${Date.now()}`,
        type: "dialogue",
        speaker: npcName,
        content: "\"You were never meant to find this place,\" the voice purrs. \"*Stay.* We have so much to discuss.\"",
        createdAt: new Date().toISOString()
      },
      playerAction: {
        id: `debug-beat-${Date.now()}`,
        type: "playerAction",
        speaker: heroName,
        playerId: hero?.id,
        content: `${heroName} draws steel in one fluid motion and steps between the party and the dark.`,
        itemUsed: "Star-forged blade",
        createdAt: new Date().toISOString()
      },
      system: {
        id: `debug-beat-${Date.now()}`,
        type: "system",
        speaker: "SYSTEM",
        content: "Debug preview: a system beat crosses the chronicle.",
        createdAt: new Date().toISOString()
      }
    };
    setExtraEntries((entries) => [...entries.slice(-79), samples[type]]);
    queueRef.current.push(samples[type]);
    setPump((n) => n + 1);
  };

  /** Paint a procedural gradient backdrop so the Ken Burns crossfade can be tested without an image API. */
  const previewBackdrop = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 960;
    canvas.height = 540;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const hue = Math.floor(Math.random() * 360);
    const base = ctx.createLinearGradient(0, 0, 960, 540);
    base.addColorStop(0, `hsl(${hue}, 42%, 16%)`);
    base.addColorStop(1, `hsl(${(hue + 90) % 360}, 55%, 7%)`);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 960, 540);
    for (let i = 0; i < 6; i += 1) {
      const x = Math.random() * 960;
      const y = Math.random() * 540;
      const radius = 80 + Math.random() * 220;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
      glow.addColorStop(0, `hsla(${(hue + i * 40) % 360}, 70%, 55%, 0.22)`);
      glow.addColorStop(1, "hsla(0, 0%, 0%, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, 960, 540);
    }
    const url = canvas.toDataURL("image/jpeg", 0.85);
    setLayers((prev) => [...prev, { url, key: (prev[prev.length - 1]?.key ?? 0) + 1 }].slice(-2));
  };

  const stopPreview = useCallback(() => {
    setStopCount(n => n + 1);
    for (const timer of effectTimers.current) clearTimeout(timer);
    effectTimers.current.clear();
    atmosphereRef.current?.clear();
    setShaking(false);
    setShakeKey(0);
    setFlashKey(0);
    setScreenEffect(null);
    setRattling(false);
    setStruck(null);
    setMurmur(null);
    setDarkUntil(0);
    setPulseUntil(0);
    setActiveDice(null);
    fastForwardAll();
    setDicePreview(undefined);
    setCut(null);
    setFinale(null);
    setDebugScene(null);
    setDebugSigil(false);
    setDebugStopped(true);
    sfxStop();
    ambienceStop();
    bgmStop();
  }, [fastForwardAll]);
  const resetPreview = () => {
    stopPreview();
    setDebugTheme(null);
    setOptions(INITIAL_OPTIONS);
    setResetKey((n) => n + 1);
    setExtraEntries([]);
    onDebugTable?.({ heroes: 1, phase: "choosing" });
    setDebugMood(null);
    setLayers(campaign.currentImageUrl ? [{ url: campaign.currentImageUrl, key: 0 }] : []);
    setTomeOpen(false);
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.target instanceof Element && event.target.closest(".music-widget")) return;
      if (tomeOpen || drawerOpen) {
        event.preventDefault();
        setTomeOpen(false);
        setDrawerOpen(false);
      } else if (debugMode) {
        event.preventDefault();
        stopPreview();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [debugMode, stopPreview, drawerOpen, tomeOpen]);

  /* ------------------------------------------------------------------ */
  /* Derived                                                             */
  /* ------------------------------------------------------------------ */
  // The TV shows one location at a time (intercut). Rails show only who is
  // present in the focused location so a split party reads clearly.
  const focusedId = campaign.focusedLocationId;

  // A bogus focus (the DM cut to a location nobody is tracked in) must never
  // blank the stage — with an empty rail the TV showed bare chrome with no
  // party and no NPCs. When the focused location holds no players, fall back
  // to showing everyone (and every on-stage NPC) instead of nothing.
  const focusHasPlayers = useMemo(
    () => campaign.players.some((p) => !focusedId || !p.locationId || p.locationId === focusedId),
    [campaign.players, focusedId]
  );

  const railPlayers = useMemo(
    () =>
      focusHasPlayers
        ? campaign.players.filter((p) => !focusedId || !p.locationId || p.locationId === focusedId)
        : campaign.players.filter((p) => !p.away),
    [campaign.players, focusedId, focusHasPlayers]
  );

  const foes = campaign.turnState?.classic ? campaign.turnState.foes?.join() : undefined;
  const fightPaused = campaign.turnState?.mode === "combat" && railPlayers.some(p => p.away) && !railPlayers.some(isEligible);
  const rank = (npc: StoryCharacter) => (!foes ? 0 : !foes.split(",").includes(npc.id) ? 2 : npc.canAct === false ? 1 : 0);
  const speakerName = currentBeat?.speaker?.trim().toLowerCase();
  const { friends, others, unseen } = useMemo(
    () => {
      const present = campaign.storyCharacters
        // Show a foe the moment it appears — a portrait OR any tracked stat
        // (HP) is enough; enemies shouldn't be invisible until art is painted.
        .filter((npc) => !npc.claimedByPlayerId && npc.status !== "Future NPC" && (npc.portraitUrl || (npc.stats && npc.stats.length > 0) || npc.status))
        .filter((npc) => !focusHasPlayers || !focusedId || !npc.locationId || npc.locationId === focusedId)
        // In a fight the foes come first, those still standing above those who fell.
        .sort((a, b) => rank(a) - rank(b));
      const side = present.filter((npc) => npc.ally && !foes?.split(",").includes(npc.id)), rest = present.filter((npc) => !side.includes(npc));
      // Bystanders leave the screen to a fight, except while one of them speaks.
      const shown = foes ? rest.filter((npc) => foes.split(",").includes(npc.id) || npc.name.toLowerCase() === speakerName) : rest.slice(-4);
      return { friends: side.slice(-4), others: shown.slice(0, 6), unseen: Math.max(0, shown.length - 6) };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [campaign.storyCharacters, focusedId, focusHasPlayers, foes, foes ? speakerName : ""]
  );

  // Heroes whose scene is somewhere else sit at the end of the row, smaller.
  const elsewherePlayers = useMemo(
    () => campaign.players.filter((p) => !p.away && !railPlayers.includes(p)),
    [campaign.players, railPlayers]
  );
  const elsewhereCount = elsewherePlayers.length;

  const questLine = useMemo(() => {
    if (!campaign.showQuestOnTV || !campaign.questLog) return null;
    const line = campaign.questLog
      .split(/\r?\n/)
      .map((entry) =>
        entry
          .replace(/^#+\s*/, "")
          .replace(/^[-*]\s*/, "")
          .replace(/\*\*|\*|__|`/g, "")
          .trim()
      )
      .filter(Boolean);
    return line.slice(0, 2).join(" · ") || null;
  }, [campaign.showQuestOnTV, campaign.questLog]);

  const playerBySpeaker = (beat: Beat): Player | undefined => {
    if (beat.playerId) return playersById.get(beat.playerId);
    if (!beat.speaker) return undefined;
    const lower = beat.speaker.toLowerCase();
    return campaign.players.find((p) => (p.characterName || p.name).toLowerCase() === lower);
  };

  const speakerColor = (beat: Beat): string | undefined => {
    const player = playerBySpeaker(beat);
    if (player?.color) return accentColor(player.color);
    const npc = campaign.storyCharacters.find((item) => item.name.toLowerCase() === beat.speaker?.trim().toLowerCase());
    if (npc?.color) return accentColor(npc.color);
    return undefined;
  };

  const speakerPortrait = (beat: Beat): string | undefined => {
    const player = playerBySpeaker(beat);
    if (player?.portraitUrl) return player.portraitUrl;
    return campaign.storyCharacters.find((item) => item.name.toLowerCase() === beat.speaker?.trim().toLowerCase())?.portraitUrl;
  };

  const isNarrator = (beat: Beat) =>
    !beat.speaker || beat.speaker.toUpperCase() === "NARRATOR" || beat.type === "system" || beat.type === "scene";

  const dark = darkUntil > now;
  const pulsing = pulseUntil > now;

  // Fallback stats board tallied from the chronicle itself, used whenever the
  // AI didn't hand end_campaign an explicit stats array (and for debug outros).
  const derivedStats = useMemo<EndingStat[]>(() => {
    const diceEvents = campaign.displayEvents.filter((event) => event.type === "dice" && event.dice);
    const beats = campaign.displayEvents.filter((event) => event.type === "narration" || event.type === "dialogue").length;
    const nat20s = diceEvents.filter((event) => event.dice!.outcome === "critical-success").length;
    const nat1s = diceEvents.filter((event) => event.dice!.outcome === "critical-failure").length;
    const stats: EndingStat[] = [];
    if (beats) stats.push({ label: "Story Beats", value: String(beats) });
    if (diceEvents.length) stats.push({ label: "Fates Tempted", value: String(diceEvents.length) });
    if (nat20s) stats.push({ label: "Natural 20s", value: String(nat20s) });
    if (nat1s) stats.push({ label: "Natural 1s", value: String(nat1s) });
    if (campaign.images.length) stats.push({ label: "Scenes Painted", value: String(campaign.images.length) });
    stats.push({ label: "Heroes", value: String(campaign.players.length) });
    return stats.slice(0, 6);
  }, [campaign.displayEvents, campaign.images.length, campaign.players.length]);

  // Is there still narration to perform? `end_campaign` is a mid-turn tool
  // call, so a campaign flips to "completed" and saves BEFORE the turn's
  // closing beats exist — and the epilogue beats that follow arrive in a later
  // poll. Unseen events count as pending too: on the render right after a poll
  // the ingest effect hasn't run yet, and without that the outro would mount
  // for a frame before being torn down again.
  //
  // Only the ending gate consumes this, and the typewriter re-renders roughly
  // 40x a second, so it stays behind a status check rather than scanning the
  // whole chronicle on every keystroke of every beat.
  const beatsPending =
    campaign.status === "completed" &&
    (!!currentBeat ||
      !!activeDice ||
      queueRef.current.length > 0 ||
      // Unseen only counts once the ingest effect has run at least once.
      // `seenRef.current` is null on the very first render, and treating that as
      // "everything is unseen" made a reload of an already-finished saga wait on
      // a beat before showing the credits.
      (!!seenRef.current && campaign.displayEvents.some((event) => !isSideNotification(event) && !seenRef.current?.has(event.id))));

  // The outro plays for a truly completed saga, or for any finale picked in
  // the debug gallery (which never touches the stored campaign).
  const activeEnding = useMemo<CampaignEnding | null>(() => {
    if (finale) return finale.ending;
    if (campaign.status !== "completed" || !campaign.ending) return null;
    // Don't cut the ending's own scene off at the knees: while the Weaver is
    // still writing the epilogue, or while beats are still playing out, hold
    // the credits. Only for an ending that just happened.
    const endedAt = new Date(campaign.ending.endedAt).getTime();
    const fresh = Number.isFinite(endedAt) && Date.now() - endedAt < FRESH_ENDING_MS;
    if (fresh && (beatsPending || !!campaign.dmStatus)) return null;
    return campaign.ending.stats?.length ? campaign.ending : { ...campaign.ending, stats: derivedStats };
  }, [finale, campaign.status, campaign.ending, campaign.dmStatus, beatsPending, derivedStats]);

  const peeked = peek ? findFighter(campaign, peek.id) : undefined;
  const tome = tomeOpen ? <Tome campaign={debugMode ? { ...live, displayEvents: [...live.displayEvents, ...extraEntries] } : live}
    hostToken={debugMode ? undefined : tvToken} speakerColor={speakerColor} onClose={() => setTomeOpen(false)} /> : null;

  const stage = (
    <div
      className={`stage screen ${debugMode ? "stage-debug" : ""} ${shaking ? "stage-shake" : ""} ${rattling ? "stage-rattle" : ""} ${pulsing ? "stage-pulse" : ""} ${campaign.status === "completed" ? "stage-completed" : ""}`}
      data-music-theme={visual.key}
      onClick={skip}
      onMouseOver={pointAt}
      onMouseLeave={() => setPeek(null)}
      onFocus={pointAt}
      onBlur={() => setPeek(null)}
    >
      {/* Painted backdrop with Ken Burns crossfade */}
      <SideNotifications key={campaign.id} events={campaign.displayEvents} />
      <div className="stage-backdrop">
        {layers.map((layer, index) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={layer.key}
            src={layer.url}
            alt=""
            className={`backdrop-layer ${index === layers.length - 1 ? "front" : "back"} kenburns-${layer.key % 2}`}
          />
        ))}
      </div>

      {/* Unmounted under the finale: the reel covers the stage completely, so
          leaving this up ran a second WebGL context rendering weather nobody
          can see — on a smart TV that is the difference between a smooth
          finale and a stuttering one. */}
      {activeEnding || debugScene ? null : (
        <StageWorld ref={atmosphereRef} theme={visual.key} seed={debugMode ? options.code : campaign.joinCode} mood={mood} intensity={intensity} visuals={campaign.ambience?.visuals}
          painting={layers[layers.length - 1]?.url} setting={settingOf(campaign)} gentle={gentle} resting={!!activeDice} />
      )}

      <div className="stage-grade" style={{ background: MOOD_GRADES[mood] || MOOD_GRADES.calm }} />
      <div className="stage-grain" aria-hidden />
      <div className={`stage-darkness ${dark ? "on" : ""}`} aria-hidden />
      {flashKey ? <div key={`flash-${flashKey}`} className="stage-flash" aria-hidden /> : null}
      {screenEffect ? <div key={`screen-${screenEffect.key}`} className={`stage-screen-effect effect-${screenEffect.kind}`} style={{ opacity: screenEffect.strength }} aria-hidden><span /></div> : null}
      {murmur?.words.length ? <div key={`murmur-${murmur.key}`} className="stage-murmur" aria-hidden>{murmur.words.map((words, index) => <span key={index}>{words}</span>)}</div> : null}
      <div className="stage-vignette" aria-hidden />
      <div className="stage-floor" aria-hidden />

      {/* Top chrome */}
      <header className="stage-mast">
        <span className="stage-title">{campaign.title}</span>
        {(campaign.locations && campaign.locations.length > 1) ? (
          <span className="stage-place">
            <Icon name="pin" />
            <span>{campaign.locations.find((l) => l.id === focusedId)?.name || campaign.currentScene}</span>
            {elsewhereCount > 0 ? <em>{elsewhereCount} elsewhere</em> : null}
          </span>
        ) : null}
        {questLine && !foes ? <span className="stage-quest"><Icon name="quest" /><span>{questLine}</span></span> : null}
        {campaign.backdropRequest?.scene === campaign.currentScene && campaign.backdropRequest.status === "pending" ? (
          <span className="stage-note" role="status">Painting this scene…</span>
        ) : campaign.backdropRequest?.scene === campaign.currentScene && campaign.backdropRequest.status === "failed" ? (
          <span className="stage-note" role="status">Scene painting paused · use Nudge to retry</span>
        ) : campaign.ambience?.note && !foes ? <span className="stage-note">{campaign.ambience.note}</span> : null}
        <FoePlates allies cast={friends} foes={NOBODY} speaker={currentBeat?.speaker} struck={struck} looks={looks} />
      </header>
      {campaign.turnState?.mode === "combat" && !campaign.turnState.classic ? (
        <p className="stage-combat" role="status">
          <Icon name="sword" />{fightPaused ? "Fight paused" : "Combat"}{campaign.turnState.round ? `, round ${campaign.turnState.round}` : ""}
          {!fightPaused && campaign.turnState.activeId === "enemies" ? ". Enemies act" : ""}
        </p>
      ) : null}

      <FightOrder campaign={campaign} loc={campaign.locations?.find((l) => l.id === focusedId)}
        moving={activeDice?.speaker || (activeDice?.isNpc ? activeDice.group?.[0].speaker : undefined) || (currentBeat?.quick ? currentBeat.content : undefined)} />

      {cut ? (
        <div className="place-card" role="status">
          <strong>{cut.name}</strong>
          {cut.heroes ? <span>{cut.heroes}</span> : null}
        </div>
      ) : null}

      <PartySeats campaign={campaign} here={railPlayers} elsewhere={elsewherePlayers} busy={busy} lingering={lingering} revealed={revealed} speaking={currentBeat?.about || NOBODY} struck={struck}
        looks={looks} rolling={rolling} rolled={rolled} telling={!!currentBeat} open={plansOpen} />

      <FoePlates cast={others} more={unseen} foes={foes?.split(",") || NOBODY} activeId={campaign.turnState?.activeId} speaker={currentBeat?.speaker} struck={struck} looks={looks} />

      {peeked && peek ? <Profile campaign={campaign} one={peeked} peek={peek} looks={looks.get(peeked.id) || []}
        view={"characterName" in peeked || "notes" in peeked ? seatView(campaign, peeked as Player, { busy, lingering: true, revealed, most: 400 }) : undefined} /> : null}

      {/* The Chronicle — one beat at a time */}
      <section className="chronicle">
        {currentBeat ? (
          <div className={`beat beat-${currentBeat.type} ${isNarrator(currentBeat) ? "beat-narrator" : "beat-voiced"}`}>
            {!isNarrator(currentBeat) ? (
              <div className="beat-plate">
                {speakerPortrait(currentBeat) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="beat-face" src={speakerPortrait(currentBeat)} alt="" />
                ) : null}
                <span className="beat-speaker" style={{ color: speakerColor(currentBeat) }}>
                  {currentBeat.speaker}
                </span>
                {currentBeat.itemUsed ? <span className="beat-tag item"><Icon name="bag" />{currentBeat.itemUsed}</span> : null}
                {currentBeat.abilityUsed ? <span className="beat-tag ability"><Icon name="spark" />{currentBeat.abilityUsed}</span> : null}
              </div>
            ) : null}
            <p className={`beat-text ${currentBeat.type === "system" ? "system" : ""}`}>
              {renderTokens(beatTokens, shownChars)}
              {shownChars < beatPlain.length ? <span className="beat-caret" aria-hidden>❘</span> : null}
            </p>
            {holdMs > 0 && shownChars >= beatPlain.length ? (
              <span
                key={`hold-${currentBeat.id}`}
                className="beat-hold"
                style={{ animationDuration: `${holdMs}ms` }}
                aria-hidden
              />
            ) : null}
          </div>
        ) : campaign.dmStatus ? null : (
          <p className="chronicle-idle">{fightPaused ? "Fight paused. Waiting for a hero to reconnect." : campaign.overview}</p>
        )}
        {queueRef.current.length > 0 && currentBeat ? (
          <span className="chronicle-more" aria-hidden><Icon name="down" />{queueRef.current.length} more</span>
        ) : null}
      </section>

      {activityEnabled && !debugMode ? <DirectorDebugFeed key={campaign.id} campaignId={campaign.id} hostToken={tvToken} /> : null}
      {/* Oracle sigil — the DM is weaving */}
      {campaign.dmStatus || debugSigil ? (
        <div className="oracle-sigil" role="status">
          <span className="sigil-ring" aria-hidden />
          <span className="sigil-text">{campaign.dmStatus || "The Weaver is weaving…"}</span>
        </div>
      ) : null}

      {/* The Grand Outro — a Three.js finale choreographed by the ending kind */}
      {activeEnding ? (
        <OutroTheater
          key={`${activeEnding.kind}-${visual.key}-${debugOutro ? previewKey : "live"}`}
          ending={activeEnding}
          events={finale?.displayEvents ?? campaign.displayEvents}
          players={finale?.players ?? campaign.players}
          campaignTitle={finale?.title ?? campaign.title}
          theme={visual.key}
          seed={debugMode ? options.code : campaign.joinCode}
          onExit={debugOutro ? undefined : onExit}
        />
      ) : null}

      {activeDice ? (
        <DiceTheater theme={visual.key} key={activeDice.id} roll={activeDice} muted={muted} compact={dicePreview?.compact} onDone={() => {
          if (dicePreview?.repeat) setActiveDice({ ...activeDice, id: `roll-${Date.now()}` });
          else { landed(activeDice); setDicePreview(undefined); setActiveDice(null); }
        }} />
      ) : null}

      {/* Utility chrome */}
      {!debugMode ? <>
        <div className="stage-tools" onClick={(event) => event.stopPropagation()}>
          <span className="stage-join" title="New heroes can join any time">Join with <strong>{campaign.joinCode}</strong></span>
          <button className="tool-chip" aria-expanded={plansOpen} title="Everyone’s plans (P)" onClick={() => setPlansOpen((open) => !open)}><Icon name="party" />Plans</button>
          <button className="tool-chip" aria-expanded={tomeOpen} aria-controls={tomeOpen ? "tome" : undefined} onClick={() => { setDrawerOpen(false); setTomeOpen((open) => !open); }}><Icon name="book" />Tome</button>
          <button className="tool-chip" aria-expanded={drawerOpen} aria-controls="director-drawer" onClick={() => { setTomeOpen(false); setDrawerOpen((open) => !open); }}><Icon name="host" />Director</button>
        </div>
        {tome}
      </> : null}

      {/* Director's drawer */}
      {drawerOpen ? (
        <aside id="director-drawer" aria-label="Director’s drawer" className="director panel" onClick={(event) => event.stopPropagation()}>
          <div className="tome-head">
            <h2 className="panel-title">Director&apos;s drawer</h2>
            <button className="icon-button" aria-label="Close director’s drawer" onClick={() => setDrawerOpen(false)}><Icon name="close" /></button>
          </div>

          <h3 className="director-label">Whisper to the Weaver</h3>
          <textarea
            className="field textarea slim"
            rows={3}
            placeholder="Sway the story: “introduce a rival crew”, “raise the stakes”, “wrap this scene soon”…"
            aria-label="Whisper to the Weaver"
            value={sway}
            onChange={(event) => setSway(event.target.value)}
          />
          <button className="oracle-button" disabled={swayBusy || !sway.trim()} onClick={sendSway}>
            <Icon name="spark" />{swayBusy ? "Whispering…" : "Whisper"}
          </button>

          <CampaignThemeSettings campaign={campaign} onChange={theme => api.party({ campaignId: campaign.id, action: "setMusicTheme", theme, hostToken: tvToken })} />
          <h3 className="director-label">Live debugging</h3>
          <button className={`chip-toggle ${activityEnabled ? "selected" : ""}`} role="switch" aria-checked={activityEnabled} onClick={toggleActivity}>
            Live model activity {activityEnabled ? "on" : "off"}
          </button>
          <p className="panel-hint small">Streams request status, tool calls, outcomes, and timing above the loading indicator. Private model reasoning is not included. Saved on this screen for this campaign.</p>
          <h3 className="director-label">Paint a new backdrop</h3>
          <textarea
            className="field textarea slim"
            rows={2}
            placeholder="Describe the vista to paint…"
            aria-label="Backdrop description"
            value={paintPrompt}
            onChange={(event) => setPaintPrompt(event.target.value)}
          />
          <button className="oracle-button" disabled={paintBusy || !paintPrompt.trim()} onClick={paintScene}>
            <Icon name="brush" />{paintBusy ? "Painting…" : "Paint"}
          </button>

          <button className="ghost-button nudge" disabled={nudgeBusy} onClick={nudgeBackdrop}>
            <Icon name="refresh" />{nudgeBusy ? "Nudging the Weaver…" : "Nudge: repaint to match the scene"}
          </button>

          {campaign.dmStatus ? (
            <button
              className="ghost-button nudge"
              disabled={resetBusy}
              onClick={resetStuckTurn}
              title="Use only if the table is stuck on a turn that never finished (e.g. after a server hiccup)."
            >
              <Icon name="alert" />{resetBusy ? "Resetting…" : "Reset stuck turn"}
            </button>
          ) : null}

          <button
            className="ghost-button nudge"
            disabled={!currentBeat && queueRef.current.length === 0}
            onClick={fastForwardAll}
            title="Skip all remaining beats this turn and unlock the party's phones immediately (Shift+Space)"
          >
            <Icon name="skip" />Fast-forward this turn
          </button>

          {campaign.images.length ? (
            <>
              <h3 className="director-label">Recall a painted scene</h3>
              <div className="gallery">
                {campaign.images.slice(-8).map((image) => (
                  <button
                    key={image.id}
                    className={`gallery-thumb ${campaign.currentImageUrl === image.url ? "current" : ""}`}
                    title={image.prompt}
                    onClick={() => api.party({ campaignId: campaign.id, action: "setBackground", url: image.url, hostToken: tvToken }).catch(() => undefined)}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={image.url} alt={image.prompt.slice(0, 60)} />
                  </button>
                ))}
              </div>
            </>
          ) : null}

          <h3 className="director-label">Table colors</h3>
          <div className="accent-row">
            {ACCENT_THEMES.map((themeOption) => (
              <button
                key={themeOption.key}
                className={`accent-swatch ${accent === themeOption.key ? "current" : ""}`}
                style={{ background: themeOption.swatch }}
                title={themeOption.label}
                aria-label={themeOption.label}
                onClick={() => { applyAccent(themeOption.key); setAccent(themeOption.key); }}
              />
            ))}
          </div>

          <h3 className="director-label">Table settings</h3>
          <div className="director-toggles">
            {([
              ["showQuestOnTV", "Quest on the TV", campaign.showQuestOnTV],
              ["showQuestOnController", "Quest on phones", campaign.showQuestOnController],
              ["showPartyInventories", "Party sees inventories", campaign.showPartyInventories],
              ["showPartyAbilities", "Party sees abilities", campaign.showPartyAbilities],
              ["showHeroAbilities", "Abilities when you point at a hero", campaign.showHeroAbilities !== false]
            ] as Array<[string, string, boolean | undefined]>).map(([key, label, value]) => (
              <button key={key} aria-pressed={!!value} className={`chip-toggle tiny ${value ? "selected" : ""}`} onClick={() => toggleSetting(key, !value)}>
                {label}
              </button>
            ))}
          </div>

          {drawerOpen ? <NarrationSettings campaign={campaign} onChange={settings => api.party({ campaignId: campaign.id, action: "updateSettings", ...settings, hostToken: tvToken })} /> : null}

          <h3 className="director-label">Narration model</h3>
          <p className="panel-hint small">
            Current: {currentTarget
              ? `${currentTarget.label} · ${currentTarget.alias} (${currentTarget.model})`
              : !targetsLoaded
                ? "Loading…"
                : `${selectedTargetId || "default"} — not configured on the server, running on the default target`}
            {targetsLoaded && !targetConfigured && currentTarget ? (
              <><br />Pinned to <strong>{selectedTargetId}</strong>, which is no longer configured — narration is running on the default target.</>
            ) : null}
            <br />
            {partyLeader
              ? <>The party leader — <strong>{partyLeader.characterName || partyLeader.name}</strong> — switches the model from their phone after a failure.</>
              : <>The party leader switches the model from their phone after a failure.</>}
          </p>

          {narrationFailure ? (
            <>
              <h3 className="director-label">Narration failed</h3>
              <p className="panel-hint small">
                Stalled on <strong>{narrationFailure.targetId}</strong>
                {narrationFailure.step ? ` at step ${narrationFailure.step}` : ""}
                {narrationFailure.status ? ` — HTTP ${narrationFailure.status}` : ""}
                {narrationFailure.code ? ` (${narrationFailure.code})` : ""}
                {" "}at {new Date(narrationFailure.at).toLocaleTimeString()}.
                <br />
                {narrationFailure.message}
                <br />
                {narrationFailure.canRetry
                  ? partyLeader?.away ? "While the leader is away, you can retry this turn on the same model." : "The party leader can change models or retry from the Host tab."
                  : "The party can act again once the storyteller is ready."}
              </p>
              {narrationFailure.canRetry && partyLeader?.away && <>
                <button className="ghost-button" disabled={retryingTurn || !!campaign.dmStatus} onClick={recoverTurn}>
                  {retryingTurn ? "Retrying…" : "Retry the failed turn"}
                </button>
                {retryError && <p className="form-error" role="alert">{retryError}</p>}
              </>}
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
                {housekeeping.pending && !housekeeping.running ? (
                  <><br />The party leader can force a retry from their phone.</>
                ) : null}
              </>
            )}
          </p>

          <button className="ghost-button leave" onClick={onExit}>Leave the table (keeps the saga)</button>
        </aside>
      ) : null}
    </div>
  );
  if (!debugMode) return stage;
  const chooseScene = (scene: DebugScene) => {
    stopPreview();
    setDebugStopped(false);
    setDebugScene(scene);
    setPreviewKey((key) => key + 1);
    if (scene === "loom") { setLoomProgress(0); playSfx("intro-rise"); }
  };
  const onStage = (show: () => void) => {
    if (!debugScene && !finale) { show(); return; }
    stopPreview();
    const timer = setTimeout(() => { effectTimers.current.delete(timer); show(); }, 0);
    effectTimers.current.add(timer);
  };
  return (
    <DebugWorkbench options={options} open={debugOpen} tome={tome} onExit={onExit} onStop={stopPreview} onReset={resetPreview}
      onTome={() => setTomeOpen((open) => !open)} onToggle={() => { setTomeOpen(false); setDebugOpen((open) => tomeOpen || !open); }}
      preview={debugScene ? <div className="stage screen stage-debug">
        <DebugSceneView key={previewKey} scene={debugScene} theme={visual.key} mood={mood} options={options} loomProgress={loomProgress} stage={atmosphereRef} />
      </div> : stage}
      controls={<StageDebugPanel key={resetKey} stopCount={stopCount} theme={visual.key} mood={moodKey} scene={debugScene} outro={debugOutro} sigil={debugSigil}
        options={options} change={(patch) => setOptions((v) => ({ ...v, ...patch }))}
        onTheme={setDebugTheme}
        onMood={(next) => { setDebugStopped(false); setDebugScene(null); setFinale(null); setDebugMood(next as DebugMoodKey); }}
        onWorldMood={(next) => { setDebugStopped(false); setDebugMood(next as DebugMoodKey); }}
        onScene={chooseScene}
        onFinale={(ending) => { stopPreview(); setDebugStopped(false); setFinale(ending); setPreviewKey((key) => key + 1); playSfx("outro-resolve"); }}
        onEffect={(...args) => onStage(() => fireEffect(...args))}
        onWorldEffect={(kind, strength) => {
          if (debugScene !== "world") chooseScene("world");
          const burst = () => atmosphereRef.current?.burst(kind, { strength, x: 0.25 });
          if (debugScene === "world") burst();
          else {
            const timer = setTimeout(() => { effectTimers.current.delete(timer); burst(); }, 350);
            effectTimers.current.add(timer);
          }
        }}
        onClear={() => atmosphereRef.current?.clear()}
        onMoment={(kind, blow) => onStage(() => {
          const hero = railPlayers[Math.floor(Math.random() * railPlayers.length)];
          if (hero) perform(strikeOf({ kind, id: hero.id, at: 0, share: 0.45 }, blow));
        })}
        onTable={(table) => { stopPreview(); setDebugStopped(false); setExtraEntries([]); onDebugTable?.(table); }}
        onRoll={rollPreview} onDice={previewDice} onBeat={previewBeat} onAmbience={previewAmbience} onBackdrop={() => onStage(previewBackdrop)}
        onSigil={() => onStage(() => setDebugSigil((shown) => !shown))} onTome={() => setTomeOpen(true)}
      />}
    />
  );
}
