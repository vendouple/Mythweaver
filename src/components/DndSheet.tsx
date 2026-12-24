"use client";

import { numbersOf } from "@/lib/campaign/battlefield";
import type { Campaign, Player } from "@/lib/campaign/types";
import { effectsOn, focusOf } from "@/lib/rules/checks";
import { ABILITIES, ABILITY_NAMES, SKILLS, ancestryOf, classOf, type Skill } from "@/lib/rules/classes";
import { CREDIT, checkBonus, featuresOf, mod, saveBonus, signed, slotsLeft, slotsOf, spellAttack, spellDc, usesLeft, usesOf } from "@/lib/rules/sheet";
import { EFFECT_LABELS, spellOf } from "@/lib/rules/spells";

const capital = (text: string) => text.replace(/^./, (c) => c.toUpperCase());

/** A hero's D&D sheet on their phone. Everything on it is worked out by the app. */
export default function DndSheet({ campaign, me, onRest }: { campaign: Campaign; me: Player; /** Suggest a rest to the table; left out when it cannot be done now. */ onRest?: (kind: "short" | "long") => void }) {
  const sheet = me.sheet!, info = classOf(sheet.className), { defense, attacks } = numbersOf(campaign, me), slots = slotsOf(sheet), left = slotsLeft(sheet);
  const hp = me.stats.find((s) => s.name.toUpperCase() === "HP"), effects = effectsOn(me), focus = focusOf([...campaign.players, ...campaign.storyCharacters], me.id);
  const tired = (!!hp && hp.value < hp.maxValue) || sheet.slotsUsed.some(Boolean) || Object.values(sheet.used).some(Boolean);
  return (
    <div className="dnd-sheet">
      <p className="dnd-who">Level {sheet.level} {ancestryOf(sheet.ancestry).name} {info.name}</p>
      <dl className="dnd-key">
        <div><dt>Armor class</dt><dd>{defense}</dd></div>
        <div><dt>Hit dice</dt><dd>{sheet.level - sheet.hitDiceUsed}<small>d{info.hitDie}</small></dd></div>
        {info.casts ? <><div><dt>Spell attack</dt><dd>{signed(spellAttack(sheet))}</dd></div><div><dt>Spell save</dt><dd>{spellDc(sheet)}</dd></div></> : null}
      </dl>
      {effects.length || focus ? <p className="dnd-effects">{effects.map((e) => <span key={e.name}>{EFFECT_LABELS[e.name]}</span>)}{focus ? <span>Holding a spell: {EFFECT_LABELS[focus].toLowerCase()}</span> : null}</p> : null}

      <h3 className="director-label">Ability scores</h3>
      <table className="dnd-scores" aria-label="Ability scores">
        <thead><tr><th scope="col">Ability</th><th scope="col">Score</th><th scope="col">Bonus</th><th scope="col">Save</th></tr></thead>
        <tbody>
          {ABILITIES.map((a) => (
            <tr key={a}><th scope="row">{ABILITY_NAMES[a]}</th><td>{sheet.scores[a]}</td><td>{signed(mod(sheet.scores[a]))}</td><td className={info.saves.includes(a) ? "is-trained" : ""}>{signed(saveBonus(me, a))}</td></tr>
          ))}
        </tbody>
      </table>

      <h3 className="director-label">Skills</h3>
      <ul className="dnd-list">{(Object.keys(SKILLS) as Skill[]).filter((s) => sheet.skills.includes(s)).map((s) => <li key={s}><b>{capital(s)}</b><span>{signed(checkBonus(sheet, s))}</span></li>)}</ul>

      <h3 className="director-label">Attacks</h3>
      <ul className="dnd-list">{attacks.map((a) => <li key={a.name}><b>{a.name}</b><span>{signed(a.toHit || 0)}, {a.damage} {a.type}</span></li>)}</ul>

      {slots.length ? (
        <>
          <h3 className="director-label">Spells</h3>
          <p className="dnd-slots">{slots.map((most, i) => (most ? <span key={i} aria-label={`Level ${i + 1} slots: ${left[i]} of ${most} left`}>Level {i + 1} {Array.from({ length: most }, (_, n) => <i key={n} aria-hidden className={n < left[i] ? "" : "is-spent"} />)}</span> : null))}</p>
          <ul className="dnd-list">{sheet.spells.map((id) => spellOf(id)!).map((s) => <li key={s.id}><b>{s.name}</b><span>{s.text}. {s.level ? `Level ${s.level}` : "Free"}</span></li>)}</ul>
          <p className="panel-hint">You can try any other spell your class knows by writing it. The storyteller decides what it does, and it uses a slot too.</p>
        </>
      ) : null}

      {featuresOf(sheet).length ? (
        <>
          <h3 className="director-label">Features</h3>
          <ul className="dnd-list">{featuresOf(sheet).map((f) => <li key={f.id}><b>{f.name}</b><span>{f.text}. {usesLeft(sheet, f)} of {usesOf(sheet, f)} left</span></li>)}</ul>
        </>
      ) : null}

      {onRest && tired ? (
        <>
          <h3 className="director-label">Suggest a rest</h3>
          <div className="fight-others">
            <button type="button" onClick={() => onRest("short")}>Short rest, an hour</button>
            <button type="button" onClick={() => onRest("long")}>Long rest, a night</button>
          </div>
        </>
      ) : null}
      <details className="sheet-fold"><summary className="director-label">About these rules</summary><p className="sheet-prose small">{CREDIT}</p></details>
    </div>
  );
}
