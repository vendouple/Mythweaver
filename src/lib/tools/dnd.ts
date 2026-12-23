import type { AquaToolDefinition } from "@/lib/aqua/client";
import { distance, findFighter, hpOf, nameOf, numbersOf } from "@/lib/campaign/battlefield";
import { say, strike } from "@/lib/campaign/blows";
import { castSpell } from "@/lib/campaign/magic";
import { heroName } from "@/lib/campaign/seats";
import { ensureLocations, getFocusedLocation, safePushDisplayEvent } from "@/lib/campaign/store";
import type { Campaign, Player } from "@/lib/campaign/types";
import { check, readCheck, type Mode } from "@/lib/rules/checks";
import { classOf } from "@/lib/rules/classes";
import { fullRules, levelUp, slotsLeft, spellAttack, spellDc, takeRest, type Sheet } from "@/lib/rules/sheet";
import { EFFECT_LABELS, spellNamed } from "@/lib/rules/spells";
import { judgeD20Outcome, rollDice } from "./dice";

/** What only a full D&D storyteller can ask for. The app does the maths; the storyteller only decides that it happens. */

const tool = (name: string, description: string, properties: Record<string, unknown>, required: string[]): AquaToolDefinition => ({ type: "function", function: { name, description, parameters: { type: "object", required, properties } } });
const heroIds = { type: "array", items: { type: "string" }, description: "Hero ids. Leave out for every hero at this place." };
export const dndTools: AquaToolDefinition[] = [
  tool("book_attack", "Full D&D: settle ONE attack outside the ordinary fight moves (an ambush, a daring stunt, a blow before initiative). The app rolls against armor class with the attacker's real bonus, adds class damage, applies resistance and changes HP. Never roll attack or damage dice yourself.", {
    attackerId: { type: "string" }, targetId: { type: "string" }, with: { type: "string", description: "Weapon or attack name. The attacker's first one when left out." },
    d20Mode: { type: "string", enum: ["normal", "advantage", "disadvantage"] },
  }, ["attackerId", "targetId"]),
  tool("cast_spell", "Full D&D: a hero casts a spell in a way the phone's spell buttons did not settle. Uses up the slot, and for common spells also rolls, saves and applies damage, healing or effects. For any other spell it returns the hero's spell attack bonus and save DC and you judge the rest. If it returns an error, the spell does not happen.", {
    playerId: { type: "string" }, spell: { type: "string", description: "Name of the spell." },
    level: { type: "number", description: "Slot level used; 0 for a cantrip." }, targetId: { type: "string", description: "Hero or NPC it is aimed at." },
  }, ["playerId", "spell"]),
  tool("take_rest", "Full D&D: the party rests. short = about an hour (hit dice, some features, a warlock's slots); long = a night in safety (all HP, slots and features). Call it whenever the story really gives them that time; never set those numbers yourself.", {
    kind: { type: "string", enum: ["short", "long"] }, playerIds: heroIds,
  }, ["kind"]),
  tool("level_up", "Full D&D: heroes gain one level (5 is the most). Call it at a milestone: a chapter closed, a major foe beaten, roughly every three or four real scenes. The app adds HP, slots, spells and features.", { playerIds: heroIds }, []),
];
export const DND_TOOLS = new Set(dndTools.map((t) => t.function.name));

const find = (campaign: Campaign, raw: unknown) => { const want = String(raw || "").trim(), low = want.toLowerCase(); return findFighter(campaign, want) || campaign.players.find((p) => heroName(p).toLowerCase() === low) || campaign.storyCharacters.find((c) => c.name.toLowerCase() === low); };

/** Run one of them. Changes the campaign; the caller saves. `changed` lists everybody whose health is now settled. */
export function runDndTool(campaign: Campaign, name: string, args: Record<string, unknown>): Record<string, unknown> {
  if (!fullRules(campaign)) return { error: "Only for campaigns that play full D&D." };
  ensureLocations(campaign);
  const loc = getFocusedLocation(campaign);
  const wanted = Array.isArray(args.playerIds) && args.playerIds.length ? args.playerIds.map((id) => find(campaign, id)) : campaign.players.filter((p) => p.locationId === loc.id && !p.away);
  const heroes = wanted.filter((p): p is Player & { sheet: Sheet } => !!p && "sheet" in p && !!p.sheet);
  const state = (ids: string[]) => ids.map((id) => findFighter(campaign, id)!).map((one) => ({ id: one.id, name: nameOf(one), hp: hpOf(one)?.value, maxHp: hpOf(one)?.maxValue }));

  if (name === "book_attack") {
    const attacker = find(campaign, args.attackerId), target = find(campaign, args.targetId);
    if (!attacker || !target) return { error: "Unknown attackerId or targetId." };
    if (!hpOf(target)) return { error: `${nameOf(target)} has no HP yet. Give it HP with npcUpdates or start_combat first.` };
    const attacks = numbersOf(campaign, attacker).attacks, said = String(args.with || "").toLowerCase();
    const attack = attacks.find((a) => said && (a.name.toLowerCase().includes(said) || said.includes(a.name.toLowerCase()))) || attacks[0];
    if (!attack) return { error: `${nameOf(attacker)} has no attacks. Give it some with start_combat.` };
    const ts = (loc.turnState ||= { mode: "exploration" });
    if (args.d20Mode === "advantage") ts.aided = [...(ts.aided || []), attacker.id];
    const guarded = ts.braced;
    if (args.d20Mode === "disadvantage") ts.braced = [...(guarded || []), target.id];
    if (!attack.ranged && distance(loc, attacker, target)) attacker.zoneId = target.zoneId;
    const blow = strike(campaign, loc, attacker, target, attack);
    ts.braced = guarded;
    say(campaign, loc, blow.line, blow.about, blow.facts);
    return { ok: true, hit: blow.hit, outcome: blow.outcome, damage: blow.damage, result: blow.line.replace(/\*/g, ""), now: state([target.id]), changed: [target.id], note: "Shown on the TV and HP already applied. Do not repeat the numbers or change that HP." };
  }

  if (name === "cast_spell") {
    const hero = find(campaign, args.playerId), sheet = hero && "sheet" in hero ? hero.sheet : undefined;
    if (!hero || !sheet) return { error: "Unknown playerId." };
    if (!classOf(sheet.className).casts) return { error: `${nameOf(hero)} is a ${classOf(sheet.className).name} and cannot cast spells.` };
    const spell = spellNamed(String(args.spell || "")), aim = args.targetId ? find(campaign, args.targetId) : hero, asked = Number(args.level), free = slotsLeft(sheet);
    const level = Math.max(spell?.level ?? 0, Number.isFinite(asked) ? Math.round(asked) : spell?.level ?? 1);
    if (level > 0 && !free.slice(level - 1).some((n) => n > 0)) return { error: `${nameOf(hero)} has no spell slot of level ${level} or higher left. The spell does not happen; say so in the story.` };
    const slot = level > 0 ? level + free.slice(level - 1).findIndex((n) => n > 0) : 0, numbers = { saveDc: spellDc(sheet), attackBonus: spellAttack(sheet) };
    const harmful = spell && (spell.target === "foe" || spell.target === "foes");
    if (spell && aim && hpOf(aim) && !(harmful && aim.id === hero.id)) {
      const before = new Map([...campaign.players, ...campaign.storyCharacters].map((one) => [one.id, hpOf(one)?.value]));
      const deed = castSpell(campaign, loc, hero as Player, spell, aim, slot);
      const changed = [...before].filter(([id, hp]) => hpOf(findFighter(campaign, id)!)?.value !== hp).map(([id]) => id);
      return { ok: true, slotUsed: slot, ...deed, result: String(campaign.displayEvents.at(-1)?.content || "").replace(/\*/g, ""), now: state(changed), changed, slotsLeft: slotsLeft(sheet), note: "Shown on the TV and already applied. Do not repeat the numbers or change that HP." };
    }
    if (slot) sheet.slotsUsed = Array.from({ length: Math.max(slot, sheet.slotsUsed.length) }, (_, i) => (sheet.slotsUsed[i] || 0) + (i + 1 === slot ? 1 : 0));
    return { ok: true, slotUsed: slot, ...numbers, slotsLeft: slotsLeft(sheet), note: "The slot is spent. You decide what the spell does, with roll_dice where it is uncertain." };
  }

  if (!heroes.length) return { error: "No such heroes here." };
  if (name === "take_rest") {
    if (loc.turnState?.mode === "combat") return { error: "Nobody can rest during a fight." };
    const kind = args.kind === "long" ? "long" : "short";
    const told = heroes.map((p) => `${heroName(p)}: ${takeRest(p, kind, (sides) => rollDice(`1d${sides}`).total)}`);
    safePushDisplayEvent(campaign, { type: "system", speaker: "SYSTEM", locationId: loc.id, content: `The party takes a ${kind} rest. ${told.join(". ")}.` });
    return { ok: true, result: told, now: state(heroes.map((p) => p.id)), changed: heroes.map((p) => p.id) };
  }
  const told = heroes.map((p) => { const news = levelUp(p); return news.length ? `${heroName(p)} reaches level ${p.sheet.level}: ${news.join(", ")}` : `${heroName(p)} is already at the highest level`; });
  safePushDisplayEvent(campaign, { type: "system", speaker: "SYSTEM", locationId: loc.id, content: `${told.join(". ")}.` });
  return { ok: true, result: told, now: state(heroes.map((p) => p.id)), changed: heroes.map((p) => p.id) };
}

/** A check or save for a hero with a sheet: the bonus and the state they are in come from the app. */
export function sheetCheck(campaign: Campaign, args: Record<string, unknown>) {
  const who = find(campaign, args.playerId || args.playerName), asked = readCheck(String(args.check || args.reason || ""));
  if (!fullRules(campaign) || !who || !("sheet" in who) || !who.sheet || !asked) return undefined;
  const dc = Number(args.dc) > 0 ? Math.min(30, Math.round(Number(args.dc))) : undefined, wanted = (["advantage", "disadvantage"].includes(String(args.d20Mode)) ? args.d20Mode : "normal") as Mode;
  const { roll, mode } = check({ ...who, sheet: who.sheet }, asked, wanted, dc ?? 10), natural = roll.total - roll.modifier;
  const { outcome, margin } = judgeD20Outcome({ total: roll.total, natural, dc, difficulty: "hard" });
  return { who, label: asked.label, roll, mode, dc, outcome, margin };
}

/** Who a hero is by the rules, for the storyteller. */
export function describeSheet(player: Player, campaign: Campaign): Record<string, unknown> | undefined {
  const s = player.sheet;
  if (!s) return undefined;
  const { defense, attacks } = numbersOf(campaign, player);
  return {
    class: classOf(s.className).name, ancestry: s.ancestry, level: s.level, armorClass: defense, abilityScores: s.scores, proficientSkills: s.skills, attacks: attacks.map((a) => a.name),
    ...(classOf(s.className).casts ? { spells: s.spells, spellSlotsLeft: slotsLeft(s), spellSaveDc: spellDc(s) } : {}),
    ...(player.effects?.length ? { effects: player.effects.map((e) => EFFECT_LABELS[e.name]) } : {}), ...(s.dying ? { dying: s.dying.stable ? "stable" : `${s.dying.made} saves made, ${s.dying.failed} failed` } : {}),
  };
}
