import { crowdDots, isCrowd } from "@/lib/campaign/army";
import { hpOf } from "@/lib/campaign/battlefield";
import type { Look } from "@/lib/campaign/looks";
import type { StoryCharacter } from "@/lib/campaign/types";
import { accentColor } from "@/lib/client/api";
import Icon from "./Icon";
import Token from "./Token";

/** How many of a crowd are left: one dot each for a small band, ten equal shares for an army. */
export function Crowd({ count, maxCount }: { count: number; maxCount: number }) {
  const small = maxCount <= 10;
  return (
    <span className="foe-crowd">
      <span className="foe-heads" role="img" aria-label={`${count} of ${maxCount} left`}>{crowdDots(count, maxCount).map((full, i) => <i key={i} style={{ ["--full" as string]: full }} />)}</span>
      {small ? null : <span className="foe-left" aria-hidden><b>{count}</b> of {maxCount} left</span>}
    </span>
  );
}

/**
 * Everyone in the scene who is not a hero. Friends stand on the left of the TV
 * and everybody else on the right, where in a fight each foe shows what it is
 * about to do.
 */
export default function FoePlates({ cast, foes, allies, more = 0, activeId, speaker, struck, looks }: {
  cast: StoryCharacter[];
  /** Ids of those being fought. Empty outside a fight. */
  foes: readonly string[];
  /** This is the heroes' own side. */
  allies?: boolean;
  /** Foes there was no room for. */
  more?: number;
  activeId?: string;
  speaker?: string;
  struck?: { id: string; kind: "hit" | "heal"; key: number } | null;
  looks: ReadonlyMap<string, Look[]>;
}) {
  if (!cast.length) return null;
  return (
    <ul className={`foe-plates ${allies ? "is-allies" : ""}`} data-count={cast.length} aria-label={allies ? "Allies" : foes.length ? "Foes" : "In this scene"}>
      {cast.map((npc) => {
        const foe = foes.includes(npc.id), down = npc.canAct === false && (hpOf(npc)?.value ?? 0) <= 0, state = looks.get(npc.id) || [];
        const crowd = isCrowd(npc) && npc.count !== undefined;
        return (
          <li key={npc.id} data-npc={npc.id} tabIndex={0} style={{ ["--seat" as string]: foe ? undefined : accentColor(npc.color, "#9aa4c0") }}
            className={`foe-plate ${foe ? "is-foe" : ""} ${foes.length && activeId === npc.id ? "is-now" : ""} ${down ? "is-down" : ""} ${speaker?.toLowerCase() === npc.name.toLowerCase() ? "is-speaking" : ""} ${struck?.id === npc.id ? `is-struck-${struck.kind}-${struck.key % 2}` : ""}`}>
            <Token name={npc.name} src={npc.portraitUrl} foe={foe} hp={hpOf(npc)} look={state[0]?.kind} />
            <div className="foe-body">
              <span className="foe-name">{npc.name}</span>
              {crowd ? <Crowd count={npc.count!} maxCount={npc.maxCount || npc.count!} /> : null}
              {state.length && !down ? <span className={`seat-look look-${state[0].kind}`}>{state.slice(0, 2).map((l) => l.label).join(", ")}</span> : null}
              {foe && npc.plan && !down ? <span className="foe-plan"><Icon name="target" />{npc.plan.text}</span> : npc.status || down ? <span className="foe-state">{npc.status || "Down"}</span> : null}
            </div>
          </li>
        );
      })}
      {more ? <li className="foe-more">{more} more behind them</li> : null}
    </ul>
  );
}
