"use client";

import { useLayoutEffect, useRef } from "react";
import { findFighter, inInitiative, nameOf } from "@/lib/campaign/battlefield";
import { accentColor } from "@/lib/client/api";
import type { Campaign, Location } from "@/lib/campaign/types";
import Token from "./Token";

const FOE = "#e2553f";

/** Who moves now, who is next, and where the round ends. Read left to right. */
export default function FightOrder({ campaign, loc, me, moving }: { campaign: Campaign; loc?: Location; /** The blow on screen (a name, or a line that starts with one), when the game is already past it. */ moving?: string; /** Whose phone this is. */ me?: string }) {
  const ts = loc?.turnState, order = (loc && ts?.classic && ts.order) || [];
  const active = Math.max(0, order.indexOf(ts?.activeId || ""));
  // The longest name wins, so "Rat King" is never taken for "Rat".
  const mover = moving ? order.filter((id) => { const one = findFighter(campaign, id); return one && moving.replace(/^\*+/, "").startsWith(nameOf(one)); }).sort((a, b) => nameOf(findFighter(campaign, b)!).length - nameOf(findFighter(campaign, a)!).length)[0] : undefined;
  const shown = mover ? order.indexOf(mover) : -1;
  const at = shown < 0 ? active : shown, round = (ts?.round || 1) - (shown > active ? 1 : 0);
  const ids = [...order.slice(at), ...order.slice(0, at)].filter((id) => inInitiative(campaign, loc!, id) || id === mover);
  const paused = !!ts?.classic && !!loc && !mover && campaign.players.some(p => p.locationId === loc.id && p.away) && ids.every(id => ts.foes?.includes(id));
  // The TV shows whose turn it is and the next four; the far end of a long order can wait.
  const seen = me ? ids : ids.slice(0, 5), line = seen.join();

  // When a turn passes, every piece slides up one place, and whoever just moved goes to the back.
  const track = useRef<HTMLOListElement>(null), was = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const now = new Map<string, number>(), still = track.current?.closest("[data-debug-reduced]") || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const li of Array.from(track.current?.children || []) as HTMLElement[]) {
      const id = li.dataset.id;
      if (!id) continue;
      const left = li.offsetLeft, before = was.current.get(id);
      now.set(id, left);
      if (still || before === left || !was.current.size) continue;
      const slides = before !== undefined && before > left;
      li.animate(slides ? [{ transform: `translateX(${before - left}px)` }, { transform: "none" }] : [{ opacity: 0, transform: "translateX(16px)" }, { opacity: 1, transform: "none" }],
        { duration: slides ? 420 : 240, easing: slides ? "cubic-bezier(0.77, 0, 0.175, 1)" : "cubic-bezier(0.23, 1, 0.32, 1)", delay: slides ? 0 : 180, fill: "backwards" });
    }
    was.current = now;
  }, [line]);

  if (paused) return <section className={`turn-track ${me ? "on-phone" : ""}`} aria-label="Fight paused">
    <strong className="turn-round">Round {round}<b>Paused</b></strong>
  </section>;
  if (!seen.length) return null;
  return (
    <section className={`turn-track ${me ? "on-phone" : ""}`} aria-label={`Turn order, round ${round}`}>
      <strong className="turn-round">Round <b>{round}</b></strong>
      <ol ref={track}>
        {seen.map((id, index) => {
          const one = findFighter(campaign, id)!, foe = !!ts!.foes?.includes(id);
          // The first of those who already went this round starts the next one.
          const wraps = index > 0 && order.indexOf(id) < at && order.indexOf(ids[index - 1]) >= at;
          return (
            <li key={id} data-id={id} className={`${foe ? "is-foe" : ""} ${index === 0 ? "is-now" : ""} ${wraps ? "is-next-round" : ""} ${index && ts!.jumped?.includes(id) ? "is-spent" : ""}`} title={index && ts!.jumped?.includes(id) ? "Already acted, misses this turn" : undefined} aria-current={index === 0 ? "step" : undefined}>
              {wraps ? <em>Round <b>{round + 1}</b></em> : null}
              <Token name={nameOf(one)} src={one.portraitUrl} foe={foe} color={foe ? FOE : accentColor(one.color)} />
              <span className="turn-name">{id === me ? "You" : nameOf(one)}</span>
            </li>
          );
        })}
        {ids.length > seen.length ? <li className="turn-more">+{ids.length - seen.length}</li> : null}
      </ol>
    </section>
  );
}
