"use client";

import { useState } from "react";
import { distance, fightMoveProblem, foesStanding, heroesHere, hpOf, numbersOf } from "@/lib/campaign/battlefield";
import { remediesOf, splitEntry } from "@/lib/campaign/kit";
import { heroName } from "@/lib/campaign/seats";
import type { Campaign, FightMove, Location, Player } from "@/lib/campaign/types";
import { featuresOf, slotsLeft, swings, usesLeft } from "@/lib/rules/sheet";
import { spellOf } from "@/lib/rules/spells";
import Icon from "./Icon";
import Token from "./Token";
import Vital from "./Vital";

/** The question can open below the fold; bring it into view. */
const reveal = (el: HTMLElement | null) => el?.scrollIntoView({ block: "nearest" });
const NOT_NOW: Record<string, string> = { "out-of-reach": "Too far away", "used-up": "None left until you rest", "once-a-turn": "Already used this turn", "not-a-person": "Only works on people", "not-hurt": "Nobody is hurt", "no-target": "Nobody to use it on" };

/** A hero's turn in a fight: pick a foe, then what to do. One tap settles it. */
export default function FightPanel({ campaign, loc, me, open, early, onMove, onTry }: {
  campaign: Campaign; loc: Location; me: Player;
  /** It is this hero's turn and the table is listening. Until then the panel can be looked through. */
  open: boolean;
  /** It is somebody else's turn, and this hero is fast enough to act anyway. */
  early?: boolean;
  onMove: (move: FightMove) => void;
  /** Something the storyteller has to decide. */
  onTry: (words: string, display: string) => void;
}) {
  const foes = foesStanding(campaign, loc);
  const [picked, pick] = useState<string>();
  const [asking, ask] = useState<{ kind: "help" } | { kind: "item" | "spell" | "feature"; with: string; slot?: number } | null>(null);
  const [power, setPower] = useState(1);
  const target = foes.find((foe) => foe.id === picked) || foes.find((foe) => distance(loc, me, foe) < 2) || foes[0];
  const friends = heroesHere(campaign, loc).filter((p) => !p.away);
  const attacks = numbersOf(campaign, me).attacks, remedies = remediesOf(me);
  const send = (move: FightMove) => { ask(null); onMove(move); };
  const sheet = me.sheet, spent = loc.turnState?.activeId === me.id ? loc.turnState?.spent : undefined;
  const known = sheet?.spells.map((id) => spellOf(id)!) || [], features = sheet ? featuresOf(sheet) : [], left = sheet ? slotsLeft(sheet) : [];
  // The slot a spell goes off with: the chosen strength, or the nearest above it that is left.
  const slotFor = (level: number) => (level ? left.findIndex((n, i) => n > 0 && i + 1 >= Math.max(level, power)) + 1 || left.findIndex((n, i) => n > 0 && i + 1 >= level) + 1 : 0);
  /** One spell or feature: straight away on a foe or oneself, else ask who it is for. */
  const magic = (kind: "spell" | "feature", what: { id: string; name: string; text: string; target: string; quick?: boolean; level?: number }) => {
    const friendly = what.target === "friend" || what.target === "friends", slot = kind === "spell" ? slotFor(what.level || 0) : undefined, aim = what.target === "self" ? me.id : friendly ? undefined : target?.id;
    const problems = (friendly ? friends.map((p) => p.id) : [aim]).map((id) => fightMoveProblem(campaign, loc, me.id, { kind, with: what.id, targetId: id })), problem = problems.every(Boolean) ? problems[0] : undefined;
    const move = { kind, with: what.id, ...(slot ? { slot } : {}) } as const;
    return (
      <button key={what.id} type="button" className="action-card" disabled={!open || !!problem} aria-expanded={friendly ? asking?.kind === kind && "with" in asking && asking.with === what.id : undefined}
        onClick={() => (friendly ? ask(move) : send({ ...move, targetId: aim }))}>
        <span>{what.name}</span>
        <small>{(problem && NOT_NOW[problem]) || `${what.text}${slot ? `. Level ${slot} slot` : ""}${what.quick ? ". Keeps your turn" : ""}`}</small>
      </button>
    );
  };
  const far = target ? distance(loc, me, target) : 0;
  return (
    <div className={`fight-panel ${early ? "is-early" : ""}`}>
      {early ? <p className="fight-early" role="status"><Icon name="spark" /><span><b>Instant speed.</b> You can act right now, out of turn. You then miss your next turn.</span></p> : null}
      <div className="fight-foes" role="radiogroup" aria-label="Who to go for">
        {foes.map((foe) => {
          const hp = hpOf(foe), gap = distance(loc, me, foe);
          return (
            <button key={foe.id} type="button" role="radio" aria-checked={foe.id === target?.id} className="fight-foe" onClick={() => pick(foe.id)}>
              <Token name={foe.name} src={foe.portraitUrl} foe />
              <span className="fight-foe-name">{foe.name}{foe.isGroup && foe.count ? ` ×${foe.count}` : ""}</span>
              {hp ? <Vital hp={hp} foe /> : null}
              <span className="fight-foe-plan">{foe.plan?.text || (gap > 1 ? "Far away" : gap ? "A few steps away" : "Close by")}</span>
            </button>
          );
        })}
      </div>

      {target ? (
        <div className="fight-attacks">
          {attacks.map((attack) => {
            const problem = fightMoveProblem(campaign, loc, me.id, { kind: "attack", targetId: target.id, with: attack.name });
            return (
              <button key={attack.name} type="button" className="action-card is-attack" disabled={!open || !!problem} onClick={() => send({ kind: "attack", targetId: target.id, with: attack.name })}>
                <Icon name="sword" />
                <span>{attack.name}</span>
                <small>{problem ? "Too far away" : `${sheet && swings(sheet) > 1 ? `${swings(sheet)} strikes, ` : ""}${attack.damage}${attack.toHit ? `, ${attack.toHit > 0 ? "+" : ""}${attack.toHit} to hit` : ""}`}</small>
              </button>
            );
          })}
        </div>
      ) : null}

      {spent?.quick || spent?.extra ? <p className="panel-hint" role="status">{spent.extra ? "Two actions this turn: this is the first." : "Still your turn. Make your main move."}</p> : null}
      {features.length ? <div className="fight-spells" role="group" aria-label="Features"><h3 className="action-stack-label">Features</h3>{features.map((f) => magic("feature", { ...f, text: `${f.text}. ${usesLeft(sheet!, f)} left` }))}</div> : null}
      {known.length ? (
        <div className="fight-spells" role="group" aria-label="Spells">
          <h3 className="action-stack-label">Spells</h3>
          {left.filter(Boolean).length > 1 ? (
            <div className="fight-power" role="group" aria-label="Spell strength"><span>Spell strength</span>
              {left.map((n, i) => (n ? <button key={i} type="button" aria-pressed={power === i + 1} aria-label={`Level ${i + 1}, ${n} left`} onClick={() => setPower(i + 1)}>{i + 1}</button> : null))}
            </div>
          ) : null}
          {known.map((s) => magic("spell", s))}
        </div>
      ) : null}

      <div className="fight-others">
        <button type="button" disabled={!open} onClick={() => send({ kind: "defend" })}><Icon name="shield" />Defend</button>
        {friends.length > 1 ? <button type="button" disabled={!open} aria-expanded={asking?.kind === "help"} onClick={() => ask(asking?.kind === "help" ? null : { kind: "help" })}><Icon name="help" />Help</button> : null}
        {target && far > 0 ? <button type="button" disabled={!open} onClick={() => send({ kind: "move", targetId: target.id })}><Icon name="next" />Move closer</button> : null}
        {[...new Set(remedies)].map((entry) => (
          <button key={entry} type="button" disabled={!open} aria-expanded={asking?.kind === "item" && asking.with === entry} onClick={() => ask({ kind: "item", with: entry })}><Icon name="flask" />{splitEntry(entry).name}</button>
        ))}
      </div>
      {asking ? (
        <div ref={reveal} className="fight-others is-asking" role="group" aria-label={asking.kind === "help" ? "Help whom?" : "Use it on whom?"}>
          <span>{asking.kind === "help" ? "Help whom?" : "On whom?"}</span>
          {friends.filter((p) => asking.kind !== "help" || p.id !== me.id).map((p) => {
            const hp = hpOf(p);
            return <button key={p.id} type="button" disabled={!open || (!!sheet && !!fightMoveProblem(campaign, loc, me.id, { ...asking, targetId: p.id }))} onClick={() => send({ ...asking, targetId: p.id })}>{p.id === me.id ? "Me" : heroName(p)}{hp ? ` ${hp.value}/${hp.maxValue}` : ""}</button>;
          })}
        </div>
      ) : null}

      {me.abilities.length && target ? (
        <div className="fight-abilities">
          <h3 className="action-stack-label">Abilities (the storyteller decides)</h3>
          <div className="fight-others">
            {me.abilities.map((entry) => {
              const { name } = splitEntry(entry);
              return <button key={entry} type="button" disabled={!open || early} onClick={() => onTry(`I use my ability "${name}", going for ${target.name}.`, `Uses ${name}`)}>{name}</button>;
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
