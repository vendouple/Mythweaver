import { findFighter, nameOf, standing } from "@/lib/campaign/battlefield";
import { accentColor } from "@/lib/client/api";
import type { Campaign, Location } from "@/lib/campaign/types";

/** Who moves now, who is next, and where the round ends. Read left to right. */
export default function FightOrder({ campaign, loc, me, moving }: { campaign: Campaign; loc?: Location; /** The blow on screen (a name, or a line that starts with one), when the game is already past it. */ moving?: string; /** Whose phone this is. */ me?: string }) {
  const ts = loc?.turnState;
  if (!loc || !ts?.classic || !ts.order?.length) return null;
  const active = Math.max(0, ts.order.indexOf(ts.activeId || ""));
  // The longest name wins, so "Rat King" is never taken for "Rat".
  const mover = moving ? [...ts.order].filter((id) => { const one = findFighter(campaign, id); return one && moving.replace(/^\*+/, "").startsWith(nameOf(one)); }).sort((a, b) => nameOf(findFighter(campaign, b)!).length - nameOf(findFighter(campaign, a)!).length)[0] : undefined;
  const shown = mover ? ts.order.indexOf(mover) : -1;
  const at = shown < 0 ? active : shown, round = (ts.round || 1) - (shown > active ? 1 : 0);
  const ids = [...ts.order.slice(at), ...ts.order.slice(0, at)].filter((id) => standing(findFighter(campaign, id), loc) || id === mover);
  // The TV shows who is coming up; the far end of a long order can wait.
  const seen = me ? ids : ids.slice(0, 7);
  return (
    <ol className={`fight-order ${me ? "on-phone" : ""}`} aria-label={`Turn order, round ${round}`}>
      {seen.map((id, index) => {
        const one = findFighter(campaign, id)!, foe = ts.foes?.includes(id);
        // The first of those who already went this round starts the next one.
        const wraps = index > 0 && ts.order!.indexOf(id) < at && ts.order!.indexOf(ids[index - 1]) >= at;
        return (
          <li key={id} className={`${foe ? "is-foe" : ""} ${index === 0 ? "is-now" : ""} ${wraps ? "is-next-round" : ""}`} aria-current={index === 0 ? "step" : undefined}
            style={{ ["--seat" as string]: accentColor(one.color, foe ? "#d0483c" : undefined) }}>
            {wraps ? <em>Round {round + 1}</em> : null}
            <span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {one.portraitUrl ? <img src={one.portraitUrl} alt="" /> : null}
              <b>{id === me ? "You" : nameOf(one)}</b>
            </span>
          </li>
        );
      })}
      {ids.length > seen.length ? <li><em>+{ids.length - seen.length} more</em></li> : null}
    </ol>
  );
}
