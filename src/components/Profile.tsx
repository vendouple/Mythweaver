import { isCrowd } from "@/lib/campaign/army";
import { hpOf, isFoe, nameOf, numbersOf, type Fighter } from "@/lib/campaign/battlefield";
import { splitEntry } from "@/lib/campaign/kit";
import type { Look } from "@/lib/campaign/looks";
import type { SeatView } from "@/lib/campaign/seats";
import type { Campaign } from "@/lib/campaign/types";
import { accentColor } from "@/lib/client/api";
import { Crowd } from "./FoePlates";
import Icon from "./Icon";
import { barsOf, MARKS, STAMPS } from "./PartySeats";
import Token from "./Token";
import Vital from "./Vital";

/** Where on the stage somebody was pointed at, in percent, so a scaled stage needs no sums. */
export type Peek = { id: string; at: "party" | "left" | "right"; x: number; y: number };

/**
 * Who somebody is, opened by pointing at them on the TV. The whole room can
 * read it, so it holds what the table may know: never what a hero carries or
 * wrote about themselves, and never a foe's numbers or hidden powers.
 */
export default function Profile({ campaign, one, peek, looks, view }: { campaign: Campaign; one: Fighter; peek: Peek; looks: Look[]; /** A hero's move this round, as far as it may be shown. */ view?: SeatView }) {
  const npc = isFoe(campaign, one) ? one : undefined, foe = !!npc && !!campaign.locations?.some((l) => l.turnState?.foes?.includes(npc.id)), hp = hpOf(one);
  const abilities = npc ? (campaign.showNpcAbilities && !foe ? npc.abilities || [] : []) : campaign.showHeroAbilities === false ? [] : one.abilities || [], numbers = npc ? undefined : numbersOf(campaign, one);
  const sheet = "sheet" in one ? one.sheet : undefined;
  const spot = peek.at === "party" ? { left: `${peek.x}%`, bottom: `calc(${peek.y}% + 0.7rem)`, transform: `translateX(-${peek.x}%)`, maxHeight: `calc(${100 - peek.y}% - 1.4rem)` }
    : { [peek.at === "right" ? "right" : "left"]: `calc(${peek.x}% + 0.9rem)`, top: `${peek.y}%`, transform: `translateY(-${peek.y}%)`, maxHeight: "90%" };
  return (
    <aside className={`profile ${foe ? "is-foe" : ""}`} style={{ ...spot, ["--seat" as string]: foe ? "var(--foe)" : accentColor(one.color, "#9aa4c0") }} role="tooltip">
      <header>
        <Token name={nameOf(one)} src={one.portraitUrl} foe={foe} hp={hp} look={looks[0]?.kind} />
        <div>
          <h2>{nameOf(one)}</h2>
          {sheet ? <p>{[sheet.ancestry, sheet.className].map((w) => w.replace(/^./, (c) => c.toUpperCase())).join(" ")}, level {sheet.level}</p> : null}
          {one.status && one.status !== "Ready" ? <p>{one.status}</p> : null}
          {looks.length ? <p className="profile-looks">{looks.map((l) => <span key={l.label} className={`seat-look look-${l.kind}`}>{l.label}</span>)}</p> : null}
        </div>
      </header>
      {npc && isCrowd(npc) && npc.count !== undefined ? <Crowd count={npc.count} maxCount={npc.maxCount || npc.count} /> : null}
      {hp ? <div className="profile-stat"><span>Health</span><Vital hp={hp} foe={foe} /></div> : null}
      {foe ? null : barsOf({ stats: one.stats || [] }).map((bar) => (
        <div key={bar.name} className="profile-stat"><span>{bar.name}</span>
          <span className="seat-bars"><i style={{ ["--fill" as string]: Math.max(0, Math.min(1, bar.value / bar.maxValue)), ["--bar" as string]: accentColor(bar.color, "#8f7bff") }} /></span><b>{bar.value}/{bar.maxValue}</b></div>
      ))}
      {numbers && campaign.locations?.some((l) => l.id === one.locationId && l.turnState?.classic) ? <div className="profile-stat"><span>Defense</span><b>{numbers.defense}</b></div> : null}
      {view?.text ? <div className="profile-part"><h3>{view.state === "told" ? "Last move" : "Plan"}</h3><p>{view.text}</p>
        {view.outcome ? <p className={`went-${view.outcome}`}><span className="seat-result"><strong><Icon name={MARKS[view.outcome]} />{STAMPS[view.outcome]}</strong>{view.note}</span></p> : null}</div> : null}
      {npc?.plan && foe ? <p className="foe-plan"><Icon name="target" />{npc.plan.text}</p> : null}
      {npc?.description ? <p className="profile-about">{npc.description}</p> : null}
      {abilities.length ? <div className="profile-part"><h3>Abilities</h3><ul>{abilities.slice(0, 8).map((entry) => { const { name, detail } = splitEntry(entry); return <li key={entry}><b>{name}</b>{detail ? <span>{detail}</span> : null}</li>; })}</ul></div> : null}
    </aside>
  );
}
