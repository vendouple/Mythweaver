import { createHash } from "node:crypto";
import type { Campaign } from "@/lib/campaign/types";
import { safePushDisplayEvent } from "@/lib/campaign/store";
import { awaitingEntry } from "@/lib/campaign/turns";
import { change, hurt, showThrow } from "@/lib/campaign/blows";
import { findFighter, hpOf, nameOf, numbersOf } from "@/lib/campaign/battlefield";
import { effectiveDc, judgeD20Outcome, lightDamage, rollD20Mode, rollDice } from "./dice";

export type AttackContext = { actionKey: string; enemyPhase: boolean };

/** Simple rules-light attacks only. Caller holds the campaign lock, as for all DM tools. */
export function resolveAttack(campaign: Campaign, args: Record<string, unknown>, context: AttackContext) {
  if (campaign.campaignType === "dnd" && campaign.rulesMode === "full") throw new Error("Use the DM's individual tools for full 5e attacks and reactions.");
  if (campaign.status !== "active") throw new Error("Attacks require an active campaign.");
  const strikeId = typeof args.strikeId === "string" ? args.strikeId.trim() : "";
  if (!strikeId || strikeId.length > 80) throw new Error("Provide a stable strikeId (1-80 characters) for this attack; reuse it on retry.");
  const key = `${context.actionKey}:${strikeId}`;
  const signature = createHash("sha256").update(JSON.stringify([args.attackerId, args.targetId, args.dc, args.damageDice, args.d20Mode || "normal", args.partialDamage, args.attackName, args.toHit, args.damageType])).digest("hex");
  const prior = campaign.attackReceipts?.find(r => r.key === key);
  if (prior) {
    if (prior.signature !== signature) throw new Error("This strikeId already resolved with different arguments; read the existing result instead of rerolling.");
    return { ...prior.result, deduplicated: true };
  }
  const entities = [...campaign.players, ...campaign.storyCharacters];
  const attacker = entities.find(e => e.id === args.attackerId);
  const target = entities.find(e => e.id === args.targetId);
  if (!attacker || !target || attacker === target) throw new Error("Choose distinct existing attacker and target IDs.");
  if (campaign.players.some(p => (p === attacker || p === target) && (p.away || awaitingEntry(p)))) {
    throw new Error("Both combatants must be present in the fight.");
  }
  const isNpc = campaign.storyCharacters.includes(attacker as Campaign["storyCharacters"][number]);
  if (isNpc && !context.enemyPhase) throw new Error("NPC compound attacks are only allowed in the enemy phase; use individual tools for reactions.");
  if (!isNpc && context.enemyPhase) throw new Error("The enemy phase cannot attack on behalf of a player.");
  const location = campaign.locations?.find(l => l.id === attacker.locationId);
  if (!location || location.id !== campaign.focusedLocationId || target.locationId !== location.id) throw new Error("Attacker and target must be in the focused location.");
  if (location.turnState?.mode === "combat" && !isNpc && location.turnState.activeId !== attacker.id) throw new Error("It is not this player's turn.");
  if (attacker.zoneId && target.zoneId && attacker.zoneId !== target.zoneId) throw new Error("Cross-zone attacks need the DM's range/ability handling; use individual tools.");
  const attackerHp = attacker.stats?.find(s => s.name.toUpperCase() === "HP");
  const hp = target.stats?.find(s => s.name.toUpperCase() === "HP");
  if (attacker.canAct === false || ("away" in attacker && attacker.away) || !attackerHp || !Number.isFinite(attackerHp.value) || attackerHp.value <= 0) throw new Error("The attacker is unable to act or has no established HP.");
  if (!hp || !Number.isFinite(hp.value) || !Number.isFinite(hp.maxValue) || hp.value <= 0 || hp.maxValue <= 0) throw new Error("The target needs established positive HP and max HP.");
  // Numbers already on the table beat ones said from memory.
  const base = target.defense ?? args.dc;
  const known = typeof args.attackName === "string" ? numbersOf(campaign, attacker).attacks.find((a) => a.name.toLowerCase() === String(args.attackName).trim().toLowerCase()) : undefined;
  const toHit = Math.max(-5, Math.min(15, Math.round(known?.toHit ?? (Number(args.toHit) || 0))));
  const type = known?.type ?? (typeof args.damageType === "string" ? args.damageType : undefined);
  if (typeof base !== "number" || !Number.isInteger(base) || base < 1 || base > 30) throw new Error("Provide an established integer base defense DC between 1 and 30.");
  const notation = known?.damage ?? (typeof args.damageDice === "string" ? args.damageDice.trim().replace(/\s+/g, "") : "");
  const match = notation.match(/^(\d*)d(\d+)([+-]\d+)?$/i);
  if (!match || Number(match[1] || 1) < 1 || Number(match[1] || 1) > 100 || Number(match[2]) < 2 || Number(match[2]) > 1000 || Math.abs(Number(match[3] || 0)) > 1000) throw new Error("Provide valid established damage dice (for example 1d6+2).");
  const mode = args.d20Mode || "normal";
  if (mode !== "normal" && mode !== "advantage" && mode !== "disadvantage") throw new Error("Invalid d20Mode.");
  if (!["none", "half", "full"].includes(String(args.partialDamage))) throw new Error("Declare partialDamage as none, half, or full using the campaign's established rules.");
  // All validation happens before the first random draw or mutation.
  const dc = effectiveDc(base, campaign.difficulty, isNpc, toHit);
  const attack = rollD20Mode(mode, toHit);
  const judged = judgeD20Outcome({ total: attack.total, natural: attack.total - attack.modifier, dc, partialWindow: isNpc || args.partialDamage === "none" ? 0 : 2 });
  const partial = judged.outcome === "partial-success";
  const hit = ["critical-success", "strong-success", "success"].includes(judged.outcome || "") || (partial && args.partialDamage !== "none");
  const damage = hit ? rollDice(notation) : undefined;
  if (damage && judged.outcome === "critical-success") {
    // Double the dice, keeping the flat bonus once and both throws on the TV.
    const extra = rollDice(notation);
    damage.rolls = [...damage.rolls, ...extra.rolls];
    damage.total += extra.total - extra.modifier;
    damage.notation = damage.notation.replace(/^\d*d/i, damage.rolls.length + "d");
  }
  const hpBefore = hp.value;
  const harmed = damage ? hurt(target, lightDamage(damage.total, partial && args.partialDamage === "half"), type) : undefined;
  const appliedDamage = harmed?.damage ?? 0;
  const speaker = "characterName" in attacker ? attacker.characterName || attacker.name : attacker.name;
  safePushDisplayEvent(campaign, { type: "dice", speaker, playerId: isNpc ? undefined : attacker.id, content: "Attack check",
    dice: { ...attack, reason: "Attack check", d20Mode: mode, dc, ...judged, isNpc } });
  if (damage) safePushDisplayEvent(campaign, { type: "dice", speaker, playerId: isNpc ? undefined : attacker.id, content: "Attack damage",
    dice: { ...damage, reason: "Attack damage", isNpc } });
  const result = { ok: true, attackerId: attacker.id, targetId: target.id, attack: { ...attack, dc, ...judged },
    hit, damage, appliedDamage, hpBefore, hpAfter: hp.value, targetCanAct: target.canAct, ...(harmed?.aside ? { effect: harmed.aside.replace(/\*/g, "").trim() } : {}),
    instruction: "Damage and HP are already applied. Narrate these exact results; do not reroll or subtract the damage again." };
  campaign.attackReceipts = [...(campaign.attackReceipts || []).slice(-63), { key, signature, result }];
  return result;
}

const DICE = /^(\d{0,2})d(\d{1,3})([+-]\d{1,3})?$/i;

/**
 * Harm or healing outside an ordinary attack: a blast, a fall, a collapsing
 * roof, a clever trick, a potion. One throw for everybody in the way, weighed
 * and applied for each of them exactly once.
 */
export function applyDamage(campaign: Campaign, args: Record<string, unknown>, context: AttackContext) {
  if (campaign.campaignType === "dnd" && campaign.rulesMode === "full") throw new Error("Full D&D has its own tools for harm and healing.");
  if (campaign.status !== "active") throw new Error("Harm needs an active campaign.");
  const harmId = typeof args.harmId === "string" ? args.harmId.trim() : "", ids = Array.isArray(args.targetIds) ? [...new Set(args.targetIds.map(String))] : [];
  if (!harmId || harmId.length > 80) throw new Error("Provide a stable harmId (1-80 characters); reuse it on retry.");
  const key = `${context.actionKey}:harm:${harmId}`;
  const signature = createHash("sha256").update(JSON.stringify([ids, args.dice, args.type, args.dodgeDc, args.heal === true])).digest("hex");
  const prior = campaign.attackReceipts?.find(r => r.key === key);
  if (prior) {
    if (prior.signature !== signature) throw new Error("This harmId was already applied with different arguments. Use the result you have.");
    return { ...prior.result, deduplicated: true };
  }
  const notation = String(args.dice ?? "").replace(/\s+/g, ""), match = notation.match(DICE);
  if (!match || Number(match[1] || 1) < 1 || Number(match[1] || 1) > 40 || Number(match[2]) < 2 || Number(match[2]) > 100) throw new Error("Provide dice such as 3d6 or 2d4+2.");
  if (!ids.length || ids.length > 16) throw new Error("Name 1-16 targetIds.");
  const heal = args.heal === true, dodge = args.dodgeDc === undefined ? undefined : Number(args.dodgeDc);
  if (dodge !== undefined && (!Number.isInteger(dodge) || dodge < 1 || dodge > 30)) throw new Error("dodgeDc is a whole number from 1 to 30.");
  const targets = ids.map((id) => {
    const one = findFighter(campaign, id), hp = one && hpOf(one);
    if (!one || one.locationId !== campaign.focusedLocationId) throw new Error(`No ${id} in this scene.`);
    if ("joinedAt" in one && (one.away || awaitingEntry(one))) throw new Error(`${nameOf(one)} is outside the scene.`);
    if (!hp || !Number.isFinite(hp.value) || hp.maxValue <= 0) throw new Error(`${nameOf(one)} has no established HP.`);
    if (one.conditions?.some((c) => /\bdead\b/i.test(c))) throw new Error(`${nameOf(one)} is dead.`);
    return one;
  });
  const location = campaign.locations!.find(l => l.id === campaign.focusedLocationId)!, what = String(args.reason || (heal ? "Healing" : "Harm")).slice(0, 80);
  const thrown = rollDice(notation), amount = Math.max(1, thrown.total);
  safePushDisplayEvent(campaign, { type: "dice", speaker: what, content: what, dice: { ...thrown, reason: what, isNpc: false } });
  const results = targets.map((one) => {
    const before = hpOf(one)!.value;
    if (heal) { change(one, amount); return { id: one.id, name: nameOf(one), healed: hpOf(one)!.value - before, hpBefore: before, hpAfter: hpOf(one)!.value }; }
    let share = 1, escape: string | undefined;
    if (dodge !== undefined && !heal) {
      const npc = campaign.storyCharacters.includes(one as Campaign["storyCharacters"][number]), roll = rollD20Mode("normal"), dc = effectiveDc(dodge, campaign.difficulty, npc);
      const { outcome, margin } = judgeD20Outcome({ total: roll.total, natural: roll.total, dc, partialWindow: 0 });
      showThrow(campaign, location, one, `Escaping: ${what}`, roll, { dc, outcome, margin });
      escape = outcome;
      share = outcome === "critical-success" ? 0 : outcome === "success" || outcome === "strong-success" ? 0.5 : 1;
    }
    const { damage, aside } = share ? hurt(one, lightDamage(amount, share < 1), typeof args.type === "string" ? args.type : undefined) : { damage: 0, aside: "" };
    return { id: one.id, name: nameOf(one), damage, ...(escape ? { escape } : {}), hpBefore: before, hpAfter: hpOf(one)!.value, ...(aside ? { effect: aside.replace(/\*/g, "").trim() } : {}), ...(one.canAct === false ? { down: true } : {}) };
  });
  const result = { ok: true, thrown, results, changed: ids, instruction: "Already applied. Narrate these exact results; do not roll or change this HP again." };
  campaign.attackReceipts = [...(campaign.attackReceipts || []).slice(-63), { key, signature, result }];
  return result;
}
