import { remediesOf, splitEntry, weaponsOf } from "./kit";
import { heroName } from "./seats";
import { isEligible } from "./turns";
import { FEATURES } from "@/lib/rules/classes";
import { armorClass, attacksOf, featuresOf, fullRules, isDead, slotsFor, usesLeft } from "@/lib/rules/sheet";
import { effectRules, spellOf } from "@/lib/rules/spells";
import type { Attack, Campaign, DisplayEvent, FightMove, Location, Player, StoryCharacter } from "./types";

/** How a fight looks from outside: whose turn it is, who can reach whom, which moves are open. Pure, shared by server, TV and phones. */

export type Fighter = Player | StoryCharacter;
const DEFENSE = 10;

export const hpOf = (one: Fighter) => one.stats?.find((s) => s.name.toUpperCase() === "HP");
export const isFoe = (campaign: Campaign, one: Fighter): one is StoryCharacter => campaign.storyCharacters.includes(one as StoryCharacter);
export const nameOf = (one: Fighter) => ("characterName" in one ? heroName(one) : one.name);
export const findFighter = (campaign: Campaign, id?: string): Fighter | undefined => campaign.players.find((p) => p.id === id) || campaign.storyCharacters.find((c) => c.id === id);

/** On their feet, whether or not their player is at the table. */
export const standing = (one: Fighter | undefined, loc: Location) => !!one && one.locationId === loc.id && one.canAct !== false && (hpOf(one)?.value ?? 1) > 0;
export const heroesHere = (campaign: Campaign, loc: Location) => campaign.players.filter((p) => p.locationId === loc.id);
export const foesStanding = (campaign: Campaign, loc: Location) => (loc.turnState?.foes || []).map((id) => campaign.storyCharacters.find((c) => c.id === id)).filter((c): c is StoryCharacter => standing(c, loc));
/** Whether the app has everything it needs to play this foe. */
export const readyToFight = (npc: StoryCharacter) => !!npc.attacks?.length && (hpOf(npc)?.value ?? 0) > 0 && npc.canAct !== false;

/** What hits them and what they hit with. */
export function numbersOf(campaign: Campaign, one: Fighter): { defense: number; attacks: Attack[] } {
  if (isFoe(campaign, one)) return { defense: one.defense ?? DEFENSE, attacks: one.attacks || [] };
  if (one.sheet) return { defense: armorClass(one) + (one.effects || []).reduce((sum, e) => sum + (effectRules(e.name).armor || 0), 0), attacks: attacksOf(one) };
  return { defense: one.defense ?? DEFENSE, attacks: weaponsOf(one) };
}

/** How far apart: 0 within arm's reach, 1 a step away, 2 further. Places without a map count as close. */
export function distance(loc: Location, a: Pick<Fighter, "zoneId">, b: Pick<Fighter, "zoneId">): 0 | 1 | 2 {
  if (!a.zoneId || !b.zoneId || a.zoneId === b.zoneId) return 0;
  const zone = (id: string) => loc.zones?.find((z) => z.id === id);
  const from = zone(a.zoneId), to = zone(b.zoneId);
  if (!from?.adjacentZoneIds.length || !to?.adjacentZoneIds.length) return 1;
  return from.adjacentZoneIds.includes(to.id) || to.adjacentZoneIds.includes(from.id) ? 1 : 2;
}

/** The next zone on the way there. */
export function stepToward(loc: Location, from: string, to: string): string {
  const came = new Map([[from, ""]]), queue = [from];
  for (let at = queue.shift(); at; at = queue.shift()) {
    if (at === to) break;
    for (const z of loc.zones || []) {
      const linked = z.adjacentZoneIds.includes(at) || loc.zones!.find((o) => o.id === at)?.adjacentZoneIds.includes(z.id);
      if (linked && !came.has(z.id)) { came.set(z.id, at); queue.push(z.id); }
    }
  }
  if (!came.has(to)) return to;
  let step = to;
  while (came.get(step) !== from) step = came.get(step)!;
  return step;
}

/** Keep the saved order intact, but only advertise turns that can be played. */
export function inInitiative(campaign: Pick<Campaign, "players" | "storyCharacters">, loc: Location, id: string) {
  const hero = campaign.players.find(p => p.id === id);
  return hero ? standing(hero, loc) && isEligible(hero) : standing(campaign.storyCharacters.find(npc => npc.id === id), loc);
}

const FAST = /\b(?:instant(?:aneous)?|super|god|light(?:ning)?|sonic|hyper)[\s-]?(?:speed|reflex(?:es)?)\b|\bspeedster\b|\btime[\s-]?stop/i;
/** Whether somebody is fast enough to act out of turn: as the storyteller says, else by what they can do. */
export const isSwift = (one: Pick<Fighter, "swift" | "abilities">) => one.swift ?? !!one.abilities?.some((ability) => FAST.test(ability));

/** Somebody with instant speed may act on another's turn, once, and then misses their own next one. The rule book of full D&D has no such thing. */
export function canJumpIn(campaign: Campaign, loc: Location | undefined, id: string): boolean {
  const ts = loc?.turnState, one = findFighter(campaign, id);
  if (!loc || ts?.mode !== "combat" || !ts.classic || ts.telling || ts.advancePending || ts.activeId === id || ts.jumped?.includes(id) || !ts.order?.includes(id)) return false;
  return !!one && !fullRules(campaign) && isSwift(one) && inInitiative(campaign, loc, id);
}

/** Who moves after the active one, for "you're next". */
export function nextUp(campaign: Pick<Campaign, "players" | "storyCharacters">, loc: Location | undefined): string | undefined {
  const ts = loc?.turnState;
  if (!loc || !ts?.classic || !ts.order?.length) return undefined;
  const from = ts.order.indexOf(ts.activeId || "");
  for (let i = 1; i < ts.order.length; i++) {
    const id = ts.order[(from + i) % ts.order.length];
    if (inInitiative(campaign, loc, id) && !ts.jumped?.includes(id)) return id;
  }
  return undefined;
}

export function readFightMove(raw: unknown): FightMove | undefined {
  const m = raw as Partial<FightMove> | undefined;
  if (!m || typeof m !== "object" || !["attack", "item", "defend", "help", "move", "spell", "feature"].includes(String(m.kind))) return undefined;
  return { kind: m.kind!, ...(typeof m.targetId === "string" ? { targetId: m.targetId } : {}), ...(typeof m.with === "string" ? { with: m.with.slice(0, 200) } : {}), ...(Number.isInteger(m.slot) ? { slot: m.slot } : {}), ...(m.jump === true ? { jump: true } : {}) };
}

/** Why this move cannot be made right now, or nothing when it can. */
export function fightMoveProblem(campaign: Campaign, loc: Location, heroId: string, move: FightMove): string | undefined {
  const hero = campaign.players.find((p) => p.id === heroId), target = findFighter(campaign, move.targetId);
  if (!hero || !loc.turnState?.classic) return "not-a-fight";
  if (move.jump && loc.turnState.activeId !== heroId && !canJumpIn(campaign, loc, heroId)) return "not-your-turn";
  if (move.kind === "defend") return undefined;
  if (move.kind === "spell" || move.kind === "feature") return magicProblem(loc, hero, target, move);
  if (!target || target.locationId !== loc.id) return "no-target";
  const foe = !!loc.turnState.foes?.includes(target.id);
  if (move.kind === "attack") {
    const attack = numbersOf(campaign, hero).attacks.find((a) => a.name === move.with);
    if (!attack || !foe || !standing(target, loc)) return "no-target";
    return !attack.ranged && distance(loc, hero, target) > 1 ? "out-of-reach" : undefined;
  }
  if (move.kind === "move") return foe && distance(loc, hero, target) > 0 ? undefined : "no-target";
  if (foe || !hpOf(target) || (target.conditions || []).some((c) => /\bdead\b/i.test(c))) return "no-target";
  if (move.kind === "item") return move.with && remediesOf(hero).includes(move.with) ? undefined : "no-item";
  return target.id === hero.id ? "no-target" : undefined;
}

function magicProblem(loc: Location, hero: Player, target: Fighter | undefined, move: FightMove): string | undefined {
  const spell = move.kind === "spell" ? spellOf(move.with) : undefined, feature = move.kind === "feature" && hero.sheet ? featuresOf(hero.sheet).find((f) => f.id === move.with) : undefined, spent = loc.turnState?.spent;
  if (!hero.sheet || (spell ? !hero.sheet.spells.includes(spell.id) : !feature)) return "no-spell";
  const what = (spell || feature)!;
  if (spell ? !slotsFor(hero.sheet, spell).length : !usesLeft(hero.sheet, feature!)) return "used-up";
  if ((what.quick && spent?.quick) || (spell?.level && spent?.slot)) return "once-a-turn";
  if (what.target === "self") return undefined;
  if (!target || target.locationId !== loc.id) return "no-target";
  const foe = !!loc.turnState?.foes?.includes(target.id);
  if (what.target === "foe" || what.target === "foes") {
    if (!foe || !standing(target, loc)) return "no-target";
    if (spell?.id === "hold-person" && "creature" in target && target.creature && !/person|human/i.test(target.creature)) return "not-a-person";
  } else {
    if (foe || !hpOf(target) || isDead(target) !== (spell?.id === "revivify")) return "no-target";
    const mends = spell?.how === "heal" || feature?.id === "lay-on-hands";
    if (mends && spell?.target !== "friends" && hpOf(target)!.value >= hpOf(target)!.maxValue) return "not-hurt";
  }
  return (spell ? spell.touch : feature!.id !== "inspiration") && distance(loc, hero, target) > 1 ? "out-of-reach" : undefined;
}

/** Words for the hero's card. */
export function fightMoveText(campaign: Campaign, move: FightMove): string {
  const target = findFighter(campaign, move.targetId), name = target ? nameOf(target) : "";
  switch (move.kind) {
    case "attack": return `Attacks ${name} with ${move.with?.toLowerCase()}`;
    case "item": return `Uses ${splitEntry(move.with || "").name.toLowerCase()} on ${name}`;
    case "help": return target && target.canAct === false ? `Helps ${name} up` : `Helps ${name}`;
    case "move": return `Closes in on ${name}`;
    case "spell": { const spell = spellOf(move.with); return `Casts ${spell?.name || "a spell"}${!spell || spell.target === "self" || spell.most ? "" : ` on ${name}`}`; }
    case "feature": return `Uses ${FEATURES.find((f) => f.id === move.with)?.name || "a feature"}`;
    default: return "Braces for the next blow";
  }
}


/* ── The TV keeps its secrets ───────────────────────────────────────────── */

/** Health as it was before the blows that have not been shown yet, so no bar drops while the die still rolls. */
export function holdHealth(campaign: Campaign, unshown: DisplayEvent[]): Campaign {
  const before = new Map<string, { from: number; up: boolean }>();
  for (const fact of unshown.flatMap((e) => e.facts || [])) if (fact.from !== undefined && !before.has(fact.id)) before.set(fact.id, { from: fact.from, up: fact.kind !== "rise" });
  if (!before.size) return campaign;
  const held = <T extends Fighter>(one: T): T => {
    const was = before.get(one.id);
    if (!was) return one;
    return { ...one, canAct: was.up ? (was.from > 0 ? undefined : one.canAct) : false, stats: one.stats?.map((s) => (s.name.toUpperCase() === "HP" ? { ...s, value: was.from } : s)) };
  };
  return { ...campaign, players: campaign.players.map(held), storyCharacters: campaign.storyCharacters.map(held) };
}
