"use client";

import { useEffect, useRef, useState } from "react";
import Icon from "@/components/Icon";
import { MARKS } from "@/components/PartySeats";
import { isJustANumber, seatOutcome } from "@/lib/campaign/seats";
import { playSfx } from "@/lib/client/sfx";
import { handOf } from "./forge/hand";
import { themeVisual } from "./themeVisuals";
import type { DiceOutcome } from "@/lib/campaign/types";

export type DiceRollData = {
  id: string;
  notation: string;
  reason: string;
  rolls: number[];
  modifier: number;
  total: number;
  d20Mode?: "normal" | "advantage" | "disadvantage";
  dc?: number;
  outcome?: DiceOutcome;
  speaker?: string;
  /** The hero who rolls, so the TV can light their seat. */
  playerId?: string;
  color?: string;
  /** True when this roll is for an NPC/enemy. */
  isNpc?: boolean;
  /** One of many rolls in a fight: shown a little shorter. */
  brisk?: boolean;
  /** Several checks thrown together. The fields above describe the throw as a whole. */
  group?: DiceRollData[];
};

type Phase = "tumble" | "settle" | "reveal";

/** From the last die stopping to the total appearing. */
const SETTLE_SECONDS = 0.4;
/** How long a player waits for graphics before the result is simply shown. */
const PATIENCE = 6000;

const OUTCOME_LABELS: Record<DiceOutcome, string> = {
  "critical-success": "Triumph",
  "strong-success": "Strong Success",
  success: "Success",
  "partial-success": "Partial Success",
  failure: "Failure",
  "hard-failure": "Hard Failure",
  "critical-failure": "Catastrophe",
};

const tray = () => import("./forge/tray");
/** Fetches the dice and their physics early, so the first roll starts without a wait. */
export const preloadDice = () => void tray().then((m) => m.warm()).catch(() => undefined);

/** Which of a roll's dice counts, when two were thrown for one. */
const keptOf = (roll: DiceRollData) =>
  (roll.d20Mode === "advantage" || roll.d20Mode === "disadvantage") && roll.rolls.length >= 2 &&
  (roll.d20Mode === "advantage" ? roll.rolls[1] > roll.rolls[0] : roll.rolls[1] < roll.rolls[0]) ? 1 : 0;

export default function DiceTheater({
  roll,
  theme,
  compact = false,
  muted = false,
  onDone,
}: {
  roll: DiceRollData;
  theme?: string | null;
  compact?: boolean;
  muted?: boolean;
  onDone: () => void;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>("tumble");
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const sides = roll.d20Mode ? 20 : Number(/d\s*(\d+)/i.exec(roll.notation)?.[1]) || 6;
  const isD20 = sides === 20;
  const isDual = (roll.d20Mode === "advantage" || roll.d20Mode === "disadvantage") && roll.rolls.length >= 2;
  const chosenIndex = keptOf(roll);
  const headline = roll.total;
  // A 20 for initiative is a good start, not a perfect blow.
  const lone = isD20 && !isJustANumber(roll.reason) && (isDual || roll.rolls.length === 1) ? roll.rolls[chosenIndex] : 0;
  const critical: "high" | "low" | null = roll.group ? null :
    roll.outcome === "critical-success" || lone === 20
      ? "high"
      : roll.outcome === "critical-failure" || lone === 1
        ? "low"
        : null;
  const visual = themeVisual(theme);
  const accent = roll.isNpc
    ? "#c48a8a"
    : critical === "high"
      ? "#ffd76a"
      : critical === "low"
        ? "#ff6a5c"
        : visual.accentBright;
  const outcomeLabel = roll.outcome ? OUTCOME_LABELS[roll.outcome] : null;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const ctrl = new AbortController();
    const reduced = !!mount.closest("[data-debug-reduced]") || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hold = compact ? 2 : roll.group ? (roll.brisk ? 2.6 : 3.4) : roll.brisk && !critical ? 1.5 : 2.9;
    const say = (name: Parameters<typeof playSfx>[0], gain = 1) => { if (!mutedRef.current) playSfx(name, gain, ctrl.signal); };
    let raf = 0, timer = 0, stage: { dispose(): void } | undefined, started = false, done = false;
    const finish = () => {
      if (done) return;
      done = true;
      onDoneRef.current();
    };
    const reveal = () => {
      setPhase("reveal");
      if (critical) say(critical === "high" ? "d20-radiance" : "d20-fracture");
    };
    /** No graphics, or none in time: the number still arrives. */
    const plain = () => {
      if (started || ctrl.signal.aborted) return;
      started = true;
      say("d20-seat");
      reveal();
      timer = window.setTimeout(finish, hold * 1000);
    };
    const patience = window.setTimeout(plain, PATIENCE);

    const thrown = roll.group ? roll.group.flatMap((one) => one.rolls) : isDual ? roll.rolls.slice(0, 2) : roll.rolls;
    const { sides: body, dice } = handOf(sides, thrown);
    // Dice that do not count, by their place in the whole throw.
    let place = 0;
    const idle = (roll.group || [roll]).flatMap((one) => {
      const start = place;
      place += one.rolls.length;
      return one.d20Mode && one.d20Mode !== "normal" && one.rolls.length >= 2 ? [start + 1 - keptOf(one)] : [];
    });
    tray()
      .then(({ createTray }) => createTray(mount, {
        theme: visual.key, sides: body, dice, critical, reduced, small: compact,
        idle,
        stone: roll.isNpc ? "#2a1013" : visual.dice.body,
        metal: roll.isNpc ? "#e0a48c" : visual.accentBright,
        glow: accent,
        onHit: (hit, n) => {
          const force = Math.min(1, hit.power / 42);
          if (hit.kind === "die") say("d20-pair-01", 0.25 + force * 0.5);
          else if (force > 0.4) say(n % 2 ? "d20-strike-02" : "d20-strike-01", 0.35 + force * 0.5);
          else if (force > 0.06) say((["d20-edge-01", "d20-edge-02", "d20-edge-03"] as const)[n % 3], 0.2 + force);
        },
      }, ctrl.signal))
      .then((ready) => {
        if (!ready) return;
        if (started || ctrl.signal.aborted) return ready.dispose();
        started = true;
        stage = ready;
        window.clearTimeout(patience);
        const rest = reduced ? 0 : ready.seconds, shown = rest + (reduced ? 0 : SETTLE_SECONDS);
        const from = performance.now();
        let step: Phase = "tumble", held: number | undefined;
        // Dev only: hold the roll at one moment, so a throttled tab can be inspected.
        const dev = window as Window & { __diceAt?: (seconds: number) => number };
        if (process.env.NODE_ENV !== "production") dev.__diceAt = (seconds) => { held = seconds; return rest; };
        const loop = (now: number) => {
          const t = held ?? Math.max(0, (now - from) / 1000);
          if (step === "tumble" && t >= rest) {
            step = "settle";
            setPhase("settle");
            say("d20-seat");
          }
          if (step === "settle" && t >= shown) {
            step = "reveal";
            reveal();
          }
          try {
            ready.draw(t);
          } catch (error) {
            // Never leave the game waiting behind a frozen roll.
            console.warn("The dice stopped drawing", error);
            return finish();
          }
          if (t >= shown + hold) return finish();
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
      })
      .catch((error) => {
        if (ctrl.signal.aborted) return;
        console.warn("The dice could not be drawn", error);
        plain();
      });

    return () => {
      ctrl.abort();
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.clearTimeout(patience);
      stage?.dispose();
    };
    // The roll is immutable per mount; the parent remounts with a new key per event.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roll.id]);

  const modeLabel =
    roll.d20Mode === "advantage" ? "Advantage" : roll.d20Mode === "disadvantage" ? "Disadvantage" : null;

  return (
    <div
      className={`dice-theater ${compact ? "compact" : ""} phase-${phase} ${critical ? `crit-${critical}` : ""} ${roll.isNpc ? "npc-roll" : ""}`}
    >
      <div className="dice-theater-canvas" ref={mountRef} />
      <div className="dice-theater-chrome">
        <div className="dice-reason">
          {roll.speaker ? (
            <span className="dice-speaker" style={{ color: roll.color || accent }}>
              {roll.speaker}
            </span>
          ) : null}
          {roll.isNpc ? <span className="dice-mode mode-npc">Enemy</span> : null}
          <span className="dice-reason-text">{roll.reason}</span>
          {modeLabel ? <span className={`dice-mode mode-${roll.d20Mode}`}>{modeLabel}</span> : null}
        </div>
        {roll.group ? (
          <ul className="dice-group">
            {roll.group.map((one) => (
              <li key={one.id} className={one.outcome ? `verdict-${one.outcome}` : ""} style={{ ["--seat" as string]: one.color || accent }}>
                <span className="dice-group-who">{one.speaker || "Fate"}</span>
                <span className="dice-group-why">{one.reason}</span>
                <span className="dice-group-total">{one.total}</span>
                {one.dc ? <span className="dice-group-need">Needs {one.dc}</span> : null}
                {one.outcome ? <span className="dice-group-verdict"><Icon name={MARKS[seatOutcome(one.outcome)!]} />{OUTCOME_LABELS[one.outcome]}</span> : null}
              </li>
            ))}
          </ul>
        ) : <div className="dice-result" style={{ color: accent }}>
          <span className="dice-result-number">{headline}</span>
          {critical === "high" ? <span className="dice-crit-label">Critical!</span> : null}
          {critical === "low" ? <span className="dice-crit-label">Catastrophe</span> : null}
          {isDual ? (
            <span className="dice-dual-detail">
              {roll.rolls[0]} / {roll.rolls[1]} - kept {roll.rolls[chosenIndex]}
              {roll.modifier ? " " + (roll.modifier > 0 ? "+" : "−") + " " + Math.abs(roll.modifier) : ""}
            </span>
          ) : roll.modifier ? (
            <span className="dice-dual-detail">
              {roll.rolls.join(" + ")} {roll.modifier > 0 ? `+ ${roll.modifier}` : `- ${Math.abs(roll.modifier)}`}{" "}
              = {roll.total}
            </span>
          ) : roll.rolls.length > 1 ? (
            <span className="dice-dual-detail">
              {roll.rolls.join(" + ")} = {roll.total}
            </span>
          ) : null}
          {roll.dc && outcomeLabel ? (
            <span className={`dice-verdict verdict-${roll.outcome}`}>
              vs DC {roll.dc} - {outcomeLabel}
            </span>
          ) : null}
          <span className="dice-notation">{roll.notation}</span>
        </div>}
      </div>
    </div>
  );
}
