"use client";

import { nextUp } from "@/lib/campaign/battlefield";
import { accentColor } from "@/lib/client/api";
import { heroName, seatView, type SeatState } from "@/lib/campaign/seats";
import type { Campaign, Player, SeatOutcome } from "@/lib/campaign/types";
import { effectsOn } from "@/lib/rules/checks";
import { EFFECT_LABELS } from "@/lib/rules/spells";

const STAMPS: Record<SeatOutcome, string> = { success: "Success", partial: "Partly", failure: "Failed" };
const WAITING: Partial<Record<SeatState, string>> = { thinking: "Deciding", acting: "Your move", away: "Away", down: "Down" };

/**
 * The party, sitting along the bottom edge of the TV like people at a table.
 * Every declared move is up at once, beside the hero who made it.
 */
export default function PartySeats({
  campaign, here, elsewhere, busy, lingering, revealed, speaking, struck,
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
}) {
  if (!here.length && !elsewhere.length) return null;
  const seat = (player: Player, away: boolean) => {
    const color = accentColor(player.color);
    const hp = player.stats.find((stat) => stat.name.toUpperCase() === "HP");
    const share = hp ? Math.max(0, Math.min(1, hp.value / Math.max(hp.maxValue, 1))) : 1;
    const view = seatView(campaign, player, away ? { busy: false, revealed } : { busy, lingering, revealed });
    const elsewhereState = campaign.telling === player.locationId ? "up next" : view.state === "ready" ? "ready" : view.state === "thinking" ? "deciding" : "";
    const place = away ? campaign.locations?.find((l) => l.id === player.locationId)?.name : undefined;
    const home = campaign.locations?.find((l) => l.id === player.locationId);
    const waiting = WAITING[view.state] ?? (!busy && view.state === "resting" && nextUp(campaign, home) === player.id ? "Next" : undefined);
    const effects = !player.sheet ? "" : effectsOn(player).filter((e) => e.name !== "unconscious").slice(0, 2).map((e) => EFFECT_LABELS[e.name]).join(", ");
    return (
      <li key={player.id} data-player={player.id} style={{ ["--seat" as string]: color }}
        className={`seat is-${view.state} ${speaking.includes(player.id) ? "is-speaking" : ""} ${away ? "is-elsewhere" : ""} ${hp && share <= 0.3 && share > 0 ? "is-hurt" : ""} ${struck?.id === player.id ? `is-struck-${struck.kind}-${struck.key % 2}` : ""}`}>
        {view.text && !away ? (
          <div key={view.text} className={`seat-move ${view.say ? "is-said" : ""} ${view.outcome ? `went-${view.outcome}` : ""}`}>
            {/* Announced once here; the story itself never repeats it. */}
            <p className="seat-text">{view.text}</p>
            {view.outcome || view.note ? (
              <p className="seat-result">
                {view.outcome ? <strong>{STAMPS[view.outcome]}</strong> : null}
                {view.note ? <span>{view.note}</span> : null}
              </p>
            ) : null}
          </div>
        ) : waiting && !away ? (
          <p className="seat-waiting">{waiting}{view.state === "thinking" ? <i aria-hidden /> : null}</p>
        ) : null}
        <div className="seat-plate">
          <span className="seat-face">
            {player.portraitUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={player.portraitUrl} alt="" />
            ) : <b aria-hidden>{heroName(player).slice(0, 1)}</b>}
          </span>
          <span className="seat-who">
            <span className="seat-name">{heroName(player)}</span>
            {away ? <span className="seat-place">{elsewhereState ? <><i>{elsewhereState}</i> · </> : null}{place || "Elsewhere"}</span> : hp ? (
              <span className="seat-hp" aria-label={`${hp.value} of ${hp.maxValue} health`}>
                <span style={{ transform: `scaleX(${share})` }} />
                <em>{hp.value}/{hp.maxValue}</em>
              </span>
            ) : null}
            {!away && effects ? <span className="seat-place">{effects}</span> : null}
          </span>
        </div>
      </li>
    );
  };
  return (
    <ul className="party-seats" data-count={here.length + elsewhere.length} aria-label="The party">
      {here.map((p) => seat(p, false))}
      {elsewhere.map((p) => seat(p, true))}
    </ul>
  );
}
