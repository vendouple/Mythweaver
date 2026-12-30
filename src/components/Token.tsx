import type { ReactNode } from "react";
import type { LookKind } from "@/lib/campaign/looks";

type Health = { value: number; maxValue: number };
const shareOf = (hp: Health) => Math.max(0, Math.min(1, hp.value / Math.max(hp.maxValue, 1)));

/**
 * Somebody's playing piece: a tile off the board with their face or initial on it. Foes stand on a tile turned the other way.
 * With `hp` the edge of the tile is their health: it drains round the edge, and turns yellow at half and red at a quarter.
 */
export default function Token({ name, src, color, foe, hp, look, children }: {
  name: string; src?: string; color?: string; foe?: boolean; hp?: Health;
  /** The state that lights the piece, such as rage. */
  look?: LookKind;
  /** Shown instead of the initial while there is no picture. */ children?: ReactNode;
}) {
  const seat = color ? { ["--seat" as string]: color } : undefined;
  const piece = (
    <span className={`token ${foe ? "is-foe" : ""}`} style={hp ? undefined : seat}>
      <span className="token-face" aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src ? <img src={src} alt="" /> : children ?? <b>{name.trim().slice(0, 1).toUpperCase()}</b>}
      </span>
    </span>
  );
  if (!hp) return piece;
  const share = shareOf(hp);
  return (
    <span className={`bust ${foe ? "is-foe" : share <= 0.25 ? "is-grave" : share <= 0.5 ? "is-worn" : ""} ${look ? `look-${look}` : ""}`} style={{ ...seat, ["--hp" as string]: share }}
      role="meter" aria-label={`${name}, health`} aria-valuemin={0} aria-valuemax={hp.maxValue} aria-valuenow={hp.value}>
      {piece}
      <b className="bust-hp" aria-hidden>{hp.value}</b>
    </span>
  );
}
