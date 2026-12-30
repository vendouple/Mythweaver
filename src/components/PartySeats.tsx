"use client";

import { useLayoutEffect, useRef } from "react";
import { hpOf, nextUp } from "@/lib/campaign/battlefield";
import type { Look } from "@/lib/campaign/looks";
import { heroName, seatView, type SeatState, type SeatView } from "@/lib/campaign/seats";
import type { Campaign, Player, SeatOutcome } from "@/lib/campaign/types";
import { accentColor } from "@/lib/client/api";
import Icon, { type IconName } from "./Icon";
import Token from "./Token";

export const STAMPS: Record<SeatOutcome, string> = { success: "Success", partial: "Partly", failure: "Failed" };
export const MARKS: Record<SeatOutcome, IconName> = { success: "check", partial: "half", failure: "close" };
const WAITING: Partial<Record<SeatState, string>> = { thinking: "Deciding", acting: "Your move", away: "Away", down: "Down" };
/** Up to here everybody's move stands above their own head. A bigger party shares one board. */
const OWN_CARDS = 4;
/** Past this many the portrait moves from the side of the card to its top. */
const SIDE_BY_SIDE = 8;
const WHOLE_MOVE = 400;

/** Everything a hero can run out of besides health. */
export const barsOf = (player: Pick<Player, "stats">) => (player.stats || []).filter((s) => s.name.toUpperCase() !== "HP" && s.maxValue > 0);

function Result({ view }: { view: SeatView }) {
  if (!view.outcome && !view.note) return null;
  return (
    <p className="seat-result">
      {view.outcome ? <strong><Icon name={MARKS[view.outcome]} />{STAMPS[view.outcome]}</strong> : null}
      {view.note ? <span>{view.note}</span> : null}
    </p>
  );
}

/**
 * The party, sitting along the bottom edge of the TV like people at a table,
 * and what everybody is doing. The stage hears how tall this is, so the story
 * is always written above it and never behind it.
 */
export default function PartySeats({
  campaign, here, elsewhere, busy, lingering, revealed, speaking, struck, looks, rolling, rolled, telling, open,
}: {
  campaign: Campaign;
  /** Heroes in the scene on screen, in table order. */
  here: Player[];
  /** Heroes whose scene is somewhere else. */
  elsewhere: Player[];
  busy: boolean;
  lingering: boolean;
  revealed: ReadonlySet<string>;
  /** Heroes the current passage is about. */
  speaking: readonly string[];
  /** Who was just hit or healed. The key changes each time, so it can happen twice. */
  struck?: { id: string; kind: "hit" | "heal"; key: number } | null;
  looks: ReadonlyMap<string, Look[]>;
  /** Whose dice are in the air right now. */
  rolling: readonly string[];
  /** How this round's dice fell, for those the table has seen. */
  rolled: ReadonlyMap<string, SeatOutcome>;
  /** A passage is on screen, so only the heroes in it show their move. */
  telling: boolean;
  /** Somebody asked to see every plan in full. */
  open: boolean;
}) {
  const root = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = root.current, stage = el?.closest<HTMLElement>(".stage");
    if (!el || !stage) return;
    const measure = () => stage.style.setProperty("--seats", `${el.offsetHeight}px`);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => { watch.disconnect(); stage.style.removeProperty("--seats"); };
  }, [here.length + elsewhere.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!here.length && !elsewhere.length) return null;

  const viewOf = (player: Player, most?: number) => seatView(campaign, player, { busy, lingering, revealed, most });
  const place = campaign.locations?.find((l) => l.id === here[0]?.locationId);
  const fighting = (place?.turnState ?? campaign.turnState)?.mode === "combat";
  // The dice name the move themselves, and in a fight the story line does.
  const quiet = rolling.length > 0 || (fighting && !open);
  const own = here.length <= OWN_CARDS && !open;
  const plans = own || quiet && !open ? [] : here.map((player) => ({ player, view: viewOf(player, open ? WHOLE_MOVE : undefined) }))
    .filter(({ player, view }) => view.text && (open || !telling || speaking.includes(player.id)));
  const able = here.filter((p) => !["down", "away"].includes(viewOf(p).state));
  // Once the first new plan is in, the last round is over, even while its results still stand.
  const choosing = !busy && !fighting && !able.some((p) => viewOf(p).state === "told");
  const decided = able.filter((p) => viewOf(p).state === "ready").length;

  const seat = (player: Player) => {
    const view = viewOf(player), hp = hpOf(player), state = looks.get(player.id) || [], bars = barsOf(player), outcome = rolled.get(player.id);
    const word = view.state === "down" && (hp?.value ?? 1) > 0 ? "Misses a turn"
      : WAITING[view.state] ?? (!busy && view.state === "resting" && nextUp(campaign, place) === player.id ? "Next" : undefined);
    const move = own && !quiet && view.text;
    return (
      <li key={player.id} data-player={player.id} tabIndex={0} style={{ ["--seat" as string]: accentColor(player.color) }}
        className={`seat is-${view.state} ${speaking.includes(player.id) ? "is-speaking" : ""} ${rolling.includes(player.id) ? "is-rolling" : ""} ${struck?.id === player.id ? `is-struck-${struck.kind}-${struck.key % 2}` : ""}`}>
        {move ? (
          <div key={view.text} className={`seat-move ${view.say ? "is-said" : ""} ${view.outcome ? `went-${view.outcome}` : ""}`}>
            {/* Announced once here; the story itself never repeats it. */}
            <p className="seat-text">{view.text}</p>
            <Result view={view} />
          </div>
        ) : word ? (
          <p className={`seat-waiting ${view.state === "acting" ? "is-turn" : ""}`}><span>{word}</span>{view.state === "thinking" ? <i aria-hidden /> : null}</p>
        ) : null}
        <div className="seat-plate">
          <Token name={heroName(player)} src={player.portraitUrl} hp={hp} look={state[0]?.kind} />
          <span className="seat-who">
            <span className="seat-name">{heroName(player)}</span>
            {state.length ? <span className={`seat-look look-${state[0].kind}`}>{state.slice(0, 2).map((l) => l.label).join(", ")}</span> : null}
            {bars.length ? <span className="seat-bars">{bars.slice(0, 3).map((bar) => (
              <i key={bar.name} role="meter" aria-label={bar.name} aria-valuemin={0} aria-valuemax={bar.maxValue} aria-valuenow={bar.value} style={{ ["--fill" as string]: Math.max(0, Math.min(1, bar.value / bar.maxValue)), ["--bar" as string]: accentColor(bar.color, "#8f7bff") }} />
            ))}</span> : null}
          </span>
          {busy && outcome && !rolling.includes(player.id) ? <span className={`seat-mark went-${outcome}`} aria-label={STAMPS[outcome]}><Icon name={MARKS[outcome]} /></span>
            : choosing && view.state === "ready" ? <span className="seat-mark is-in" aria-label="Decided"><Icon name="check" /></span> : null}
        </div>
      </li>
    );
  };

  const groups = [...new Set(elsewhere.map((p) => p.locationId))].map((id) => {
    const loc = campaign.locations?.find((l) => l.id === id), people = elsewhere.filter((p) => p.locationId === id);
    const states = people.map((p) => seatView(campaign, p, { busy: false, revealed }).state), ready = states.filter((s) => s === "ready").length;
    const state = campaign.telling === id ? "Up next" : loc?.turnState?.mode === "combat" ? "Fighting" : !ready ? "Deciding" : ready === states.filter((s) => s === "ready" || s === "thinking").length ? "Ready" : `${ready} of ${people.length} decided`;
    return { id: id || "elsewhere", name: loc?.name || "Elsewhere", people, state };
  });

  return (
    <section ref={root} className={`party ${here.length > SIDE_BY_SIDE ? "is-packed" : ""}`} aria-label="The party">
      {plans.length || (!own && choosing && decided) ? (
        <div className={`plans ${open ? "is-open" : ""}`} data-columns={plans.length > 8 ? 4 : Math.min(4, Math.max(1, plans.length))}>
          {choosing ? <p className="plans-count" role="status">{decided} of {able.length} have decided</p> : null}
          <ul>
            {plans.map(({ player, view }) => (
              <li key={player.id} style={{ ["--seat" as string]: accentColor(player.color) }} className={`plan ${view.say ? "is-said" : ""} ${view.outcome ? `went-${view.outcome}` : ""}`}>
                <strong>{heroName(player)}</strong>
                <p className="seat-text">{view.say ? `“${view.text}”` : view.text}</p>
                <Result view={view} />
              </li>
            ))}
          </ul>
        </div>
      ) : open ? <p className="plans-count">Nobody has decided yet</p> : null}
      <ul className="party-seats" data-count={here.length}>
        {here.map(seat)}
        {groups.map((group) => (
          <li key={group.id} className="seat-group">
            <span className="seat-group-name">{group.name}</span>
            <span className="seat-group-row">
              {group.people.map((p) => <span key={p.id} data-player={p.id} tabIndex={0} title={heroName(p)} style={{ ["--seat" as string]: accentColor(p.color) }}><Token name={heroName(p)} src={p.portraitUrl} hp={hpOf(p)} look={looks.get(p.id)?.[0]?.kind} /></span>)}
            </span>
            <span className="seat-group-state">{group.state}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
