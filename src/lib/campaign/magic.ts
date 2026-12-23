import { rollDice } from "@/lib/tools/dice";
import { afflict, breakFocus, endOfTurn, relieve } from "@/lib/rules/checks";
import { FEATURES, type FeatureInfo } from "@/lib/rules/classes";
import { isDead, mod, proficiency, raysOf, slotsFor, spellAttack, spellDc, spellDice, usesLeft, type Effect } from "@/lib/rules/sheet";
import { EFFECT_LABELS, type Spell } from "@/lib/rules/spells";
import { change, everyone, left, listed, note, plainLine, resist, showThrow, strike, tell, say, together, wound, type Blow, type Struck } from "./blows";
import { distance, foesStanding, heroesHere, hpOf, nameOf, standing, type Fighter } from "./battlefield";
import { lettersIn } from "./cues";
import type { Campaign, Location, Player } from "./types";

/** Spells, class features and dying, by the full rules. Only heroes with a sheet come here. */

/** What a move did, for the hero's card. */
export type Deed = { note?: string; outcome?: "success" | "partial" | "failure" };
const missing = (one: Fighter) => { const hp = hpOf(one); return hp ? hp.maxValue - hp.value : 0; };

/** Who a spell reaches: the one it is aimed at, then whoever stands closest to them. */
export function reached(campaign: Campaign, loc: Location, hero: Player, spell: Pick<Spell, "target" | "most" | "how">, aimed: Fighter): Fighter[] {
  if (spell.target === "self") return [hero];
  if (spell.target === "foe" || spell.target === "friend") return [aimed];
  const others: Fighter[] = spell.target === "foes"
    ? foesStanding(campaign, loc).filter((f) => f.id !== aimed.id && distance(loc, aimed, f) === 0)
    : heroesHere(campaign, loc).filter((p) => p.id !== aimed.id && !p.away && !isDead(p) && (spell.how !== "heal" || missing(p) > 0)).sort((a, b) => missing(b) - missing(a));
  return [aimed, ...others].slice(0, spell.most || 1);
}

export function castSpell(campaign: Campaign, loc: Location, hero: Player, spell: Spell, aimed: Fighter, wanted?: number): Deed {
  const sheet = hero.sheet!, open = slotsFor(sheet, spell), slot = wanted !== undefined && open.includes(wanted) ? wanted : open[0] ?? spell.level, ts = loc.turnState, me = `**${nameOf(hero)}**`;
  if (slot > 0) {
    sheet.slotsUsed = Array.from({ length: Math.max(slot, sheet.slotsUsed.length) }, (_, i) => (sheet.slotsUsed[i] || 0) + (i + 1 === slot ? 1 : 0));
    if (ts?.classic) ts.spent = { ...ts.spent, slot: true };
  }
  // A new spell of this kind takes the mind off the last one.
  if (spell.focus) breakFocus(everyone(campaign), hero.id);
  if (spell.touch && distance(loc, hero, aimed)) hero.zoneId = aimed.zoneId;
  const targets = reached(campaign, loc, hero, spell, aimed), dice = spellDice(sheet, spell, slot), dc = spellDc(sheet), ids = [hero.id, ...targets.map((t) => t.id)];
  const effect: Effect | undefined = spell.effect && { name: spell.effect.name, by: hero.id, rounds: spell.effect.rounds, ...(spell.focus ? { focus: true } : {}), ...(spell.effect.again && spell.save ? { save: { ability: spell.save, dc } } : {}), ...(dice.length && spell.how === "boon" ? { dice: dice.join(","), type: spell.type } : {}) };

  if (spell.how === "attack") {
    const blows: Blow[] = [];
    for (let i = 0; i < raysOf(sheet, spell, slot); i++) {
      // Rays left over when a foe falls go to the next one.
      const target = standing(aimed, loc) || !i ? aimed : foesStanding(campaign, loc).sort((a, b) => distance(loc, aimed, a) - distance(loc, aimed, b))[0];
      if (!target) break;
      const blow = strike(campaign, loc, hero, target, { name: spell.name, damage: dice[0], ...(dice[1] ? { more: dice[1] } : {}), toHit: spellAttack(sheet), ranged: !spell.touch, type: spell.type }, true);
      if (blow.hit && effect && blow.facts[0].kind !== "down") { afflict(target, effect); blow.line += ` ${nameOf(target)} is ${EFFECT_LABELS[effect.name].toLowerCase()}.`; }
      if (blow.hit && spell.drains) { const back = change(hero, Math.floor(blow.damage / 2)); blow.line += ` ${me} takes back **${(hpOf(hero)?.value ?? 0) - (back.from ?? 0)}**.`; blow.facts.push(back); }
      note(loc, blow.line + (blow.hit ? left(target) : ""));
      blows.push(blow);
    }
    const told = blows.length > 1 ? together(campaign, hero, blows, ` with ${spell.name.toLowerCase()}`) : blows[0];
    say(campaign, loc, told.line, told.about, told.facts);
    return { outcome: told.hit ? "success" : "failure", note: told.hit ? `${told.damage} damage` : "Missed" };
  }

  let line = `${me} casts ${spell.name}`;
  const facts: Struck[] = [];
  if (spell.how === "save") {
    const felt = resist(campaign, loc, hero, targets, { what: spell.name, ability: spell.save!, dc, dice, type: spell.type, half: spell.half, effect });
    line += ":";
    felt.forEach((r, i) => {
      line += `${i ? "," : ""} ${nameOf(r.target)}`;
      facts.push({ ...r.fact, at: lettersIn(line) });
      line += `${dice.length ? ` **${r.damage}**` : ""}${r.note}`;
    });
    line += `.${felt.map((r) => r.aside).join("")}`;
    tell(campaign, loc, line, ids.filter((id) => campaign.players.some((p) => p.id === id)), facts);
    const total = felt.reduce((sum, r) => sum + r.damage, 0), caught = felt.filter((r) => !r.made).length;
    return { outcome: caught === felt.length ? "success" : total || caught ? "partial" : "failure", note: total ? `${total} damage` : caught ? `${caught} caught` : "They resist" };
  }
  if (spell.how === "sure") {
    const damage = Array.from({ length: raysOf(sheet, spell, slot) }, () => rollDice(dice[0]).total).reduce((a, b) => a + b, 0), { fact, aside } = wound(campaign, aimed, damage);
    tell(campaign, loc, `${line} at ${nameOf(aimed)} for **${damage}**${fact.kind === "down" ? `, and ${nameOf(aimed)} goes down` : ""}.${aside}`, [hero.id], [fact]);
    return { outcome: "success", note: `${damage} damage` };
  }
  if (spell.how === "heal") {
    let total = 0;
    line += ":";
    targets.forEach((target, i) => {
      if (isDead(target)) { target.conditions = (target.conditions || []).filter((c) => !/dead|died/i.test(c)); target.status = undefined; }
      const fact = change(target, dice.length ? Math.max(1, dice.reduce((sum, d) => sum + rollDice(d).total, 0)) : 1), given = (hpOf(target)?.value ?? 0) - (fact.from ?? 0);
      line += `${i ? "," : ""} ${target.id === hero.id ? "themselves" : nameOf(target)}`;
      facts.push({ ...fact, at: lettersIn(line) });
      line += ` **+${given}**${fact.kind === "rise" ? " (up again)" : ""}`;
      total += given;
    });
    tell(campaign, loc, `${line}.`, ids, facts);
    return { outcome: "success", note: `${total} health back` };
  }
  if (effect) targets.forEach((target) => afflict(target, effect));
  else targets.forEach((target) => relieve(target, (e) => ["blinded", "poisoned", "paralyzed"].includes(e.name)));
  tell(campaign, loc, `${line}${targets[0].id === hero.id && targets.length === 1 ? "" : ` on ${listed(targets.map(nameOf))}`}.`, ids.filter((id) => campaign.players.some((p) => p.id === id)));
  return { note: spell.text };
}

/* ── Class features ─────────────────────────────────────────────────────── */

export const featureOf = (id?: string): FeatureInfo | undefined => FEATURES.find((f) => f.id === id);

export function playFeature(campaign: Campaign, loc: Location, hero: Player, feature: FeatureInfo, aimed: Fighter): Deed {
  const sheet = hero.sheet!, me = `**${nameOf(hero)}**`, use = (n = 1) => { sheet.used[feature.id] = (sheet.used[feature.id] || 0) + n; };
  const heal = (target: Fighter, amount: number, how: string): Deed => {
    const fact = change(target, amount), given = (hpOf(target)?.value ?? 0) - (fact.from ?? 0);
    tell(campaign, loc, `${me} ${how}: **+${given}** health${fact.kind === "rise" ? `, and ${nameOf(target)} stands up` : ""}.`, [hero.id, target.id], [fact]);
    return { outcome: "success", note: `${given} health back` };
  };
  switch (feature.id) {
    case "second-wind": use(); return heal(hero, rollDice("1d10").total + sheet.level, "catches a second wind");
    case "lay-on-hands": { const amount = Math.min(usesLeft(sheet, feature), missing(aimed)); use(amount); return heal(aimed, amount, `lays hands on ${aimed.id === hero.id ? "the wound" : nameOf(aimed)}`); }
    case "action-surge": use(); loc.turnState!.spent = { ...loc.turnState!.spent, extra: true }; tell(campaign, loc, `${me} surges forward and will act twice.`, [hero.id]); return { note: "Two actions" };
    case "rage": use(); afflict(hero, { name: "raging", by: hero.id, rounds: 10 }); tell(campaign, loc, `${me} flies into a rage.`, [hero.id]); return { note: "Raging" };
    case "inspiration": use(); afflict(aimed, { name: "inspired", by: hero.id, rounds: 10, dice: sheet.level >= 5 ? "1d8" : "1d6" }); tell(campaign, loc, `${me} inspires ${nameOf(aimed)}.`, [hero.id, aimed.id]); return { note: `${nameOf(aimed)} is inspired` };
    default: {
      use();
      const felt = resist(campaign, loc, hero, reached(campaign, loc, hero, { target: "foes", most: 3, how: "save" }, aimed), { what: feature.name, ability: "dex", dc: 8 + proficiency(sheet.level) + mod(sheet.scores.con), dice: [sheet.level >= 5 ? "2d10" : "1d10"], type: "fire", half: true });
      let line = `${me} breathes fire:`;
      const facts = felt.map((r, i): Struck => { line += `${i ? "," : ""} ${nameOf(r.target)}`; const at = lettersIn(line); line += ` **${r.damage}**${r.note}`; return { ...r.fact, at }; });
      tell(campaign, loc, `${line}.${felt.map((r) => r.aside).join("")}`, [hero.id], facts);
      return { outcome: "success", note: `${felt.reduce((sum, r) => sum + r.damage, 0)} damage` };
    }
  }
}

/* ── Between turns ──────────────────────────────────────────────────────── */

/** What wears off when somebody's turn ends. */
export function turnEnds(one: Fighter): Blow[] {
  const { shook, slept } = endOfTurn(one), name = `**${nameOf(one)}**`;
  return [...(shook.length ? [plainLine(`${name} shakes it off: no longer ${listed(shook.map((e) => EFFECT_LABELS[e].toLowerCase()))}.`)] : []), ...(slept ? [plainLine(`${name} falls asleep.`)] : [])];
}

/** A hero at death's door throws for their life when their turn comes. */
export function deathSave(campaign: Campaign, loc: Location, hero: Player): Blow | undefined {
  const dying = hero.sheet?.dying;
  if (!dying || dying.stable || isDead(hero) || !hpOf(hero)) return undefined;
  const natural = rollDice("1d20").total, name = `**${nameOf(hero)}**`;
  showThrow(campaign, loc, hero, "Death save", { notation: "1d20", rolls: [natural], modifier: 0, total: natural }, { dc: 10, outcome: natural === 20 ? "critical-success" : natural === 1 ? "critical-failure" : natural >= 10 ? "success" : "failure" });
  if (natural === 20) return plainLine(`${name} opens their eyes and stands.`, [hero.id], [change(hero, 1)]);
  if (natural >= 10) dying.made += 1; else dying.failed += natural === 1 ? 2 : 1;
  if (dying.failed >= 3) {
    hero.sheet!.dying = undefined;
    hero.conditions = [...new Set([...(hero.conditions || []), "dead"])];
    return plainLine(`${name} breathes their last.`, [hero.id], [{ kind: "down", id: hero.id, share: 1 }]);
  }
  if (dying.made >= 3) { dying.stable = true; return plainLine(`${name} is still down, but will live.`, [hero.id]); }
  return plainLine(natural >= 10 ? `${name} holds on (${dying.made} of 3).` : `${name} slips further away (${dying.failed} of 3).`, [hero.id]);
}

/** The last foe is down: the fallen who still breathe get up. */
export function rally(campaign: Campaign, loc: Location): Blow[] {
  return heroesHere(campaign, loc).filter((p) => p.sheet?.dying && !isDead(p) && hpOf(p)?.value === 0).map((p) => plainLine(`**${nameOf(p)}** comes round, barely.`, [p.id], [change(p, 1)]));
}
/** The fight is over, and with it everything that only lasts minutes. */
export function calm(campaign: Campaign, loc: Location) {
  for (const one of everyone(campaign)) if (one.locationId === loc.id && one.effects) { const kept = one.effects.filter((e) => e.name === "mage-armored"); one.effects = kept.length ? kept : undefined; }
}
