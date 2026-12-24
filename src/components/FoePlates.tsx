import { accentColor } from "@/lib/client/api";
import { EFFECT_LABELS } from "@/lib/rules/spells";
import type { StoryCharacter } from "@/lib/campaign/types";
import Icon from "./Icon";
import Token from "./Token";
import Vital from "./Vital";

/** Everyone else in the scene, down the right side of the TV. In a fight the foes lead, each with what it is about to do. */
export default function FoePlates({ cast, foes, activeId, speaker, struck }: {
  cast: StoryCharacter[];
  /** Ids of those being fought. Empty outside a fight. */
  foes: readonly string[];
  activeId?: string;
  speaker?: string;
  struck?: { id: string; kind: "hit" | "heal"; key: number } | null;
}) {
  return (
    <ul className="foe-plates" aria-label={foes.length ? "Foes" : "In this scene"}>
      {cast.map((npc) => {
        const foe = foes.includes(npc.id), down = npc.canAct === false;
        const hp = (npc.stats || []).find((stat) => stat.name.toUpperCase() === "HP");
        const group = npc.isGroup || (npc.count !== undefined && npc.count !== 1);
        const effects = npc.effects?.map((e) => EFFECT_LABELS[e.name]).join(", ");
        const heads = group && npc.maxCount && npc.maxCount <= 10 ? npc.maxCount : 0;
        return (
          <li key={npc.id} data-npc={npc.id} style={{ ["--seat" as string]: foe ? undefined : accentColor(npc.color, "#9aa4c0") }}
            className={`foe-plate ${foe ? "is-foe" : ""} ${foes.length && activeId === npc.id ? "is-now" : ""} ${down ? "is-down" : ""} ${speaker?.toLowerCase() === npc.name.toLowerCase() ? "is-speaking" : ""} ${struck?.id === npc.id ? `is-struck-${struck.kind}-${struck.key % 2}` : ""}`}>
            <Token name={npc.name} src={npc.portraitUrl} foe={foe} />
            <div className="foe-body">
              <span className="foe-name">{npc.name}{group && npc.count !== undefined && !heads ? ` ×${npc.count}` : ""}</span>
              {heads ? <span className="foe-heads" role="img" aria-label={`${npc.count} of ${heads} left`}>{Array.from({ length: heads }, (_, i) => <i key={i} className={i < (npc.count ?? 0) ? "" : "is-gone"} />)}</span> : null}
              {hp ? <Vital hp={hp} foe={foe} /> : null}
              {effects ? <span className="foe-state">{effects}</span> : null}
              {foe && npc.plan && !down ? <span className="foe-plan"><Icon name="target" />{npc.plan.text}</span> : npc.status || down ? <span className="foe-state">{npc.status || "Down"}</span> : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
