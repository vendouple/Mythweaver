import { createHash } from "node:crypto";
import type { Campaign } from "@/lib/campaign/types";
import { safePushDisplayEvent } from "@/lib/campaign/store";
import { awaitingEntry } from "@/lib/campaign/turns";
import { clampD20Dc, difficultyDcBias, foeDcBias, judgeD20Outcome, rollD20Mode, rollDice } from "./dice";

export type AttackContext = { actionKey: string; enemyPhase: boolean };

/** Simple rules-light attacks only. Caller holds the campaign lock, as for all DM tools. */
export function resolveAttack(campaign: Campaign, args: Record<string, unknown>, context: AttackContext) {
  if (campaign.campaignType === "dnd" && campaign.rulesMode === "full") throw new Error("Use the DM's individual tools for full 5e attacks and reactions.");
  if (campaign.status !== "active") throw new Error("Attacks require an active campaign.");
  const strikeId = typeof args.strikeId === "string" ? args.strikeId.trim() : "";
  if (!strikeId || strikeId.length > 80) throw new Error("Provide a stable strikeId (1-80 characters) for this attack; reuse it on retry.");
  const key = `${context.actionKey}:${strikeId}`;
  const signature = createHash("sha256").update(JSON.stringify([args.attackerId, args.targetId, args.dc, args.damageDice, args.d20Mode || "normal", args.partialDamage])).digest("hex");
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
  if (typeof args.dc !== "number" || !Number.isInteger(args.dc) || args.dc < 1 || args.dc > 30) throw new Error("Provide an established integer base defense DC between 1 and 30.");
  const notation = typeof args.damageDice === "string" ? args.damageDice.trim().replace(/\s+/g, "") : "";
  const match = notation.match(/^(\d*)d(\d+)([+-]\d+)?$/i);
  if (!match || Number(match[1] || 1) < 1 || Number(match[1] || 1) > 100 || Number(match[2]) < 2 || Number(match[2]) > 1000 || Math.abs(Number(match[3] || 0)) > 1000) throw new Error("Provide valid established damage dice (for example 1d6+2).");
  const mode = args.d20Mode || "normal";
  if (mode !== "normal" && mode !== "advantage" && mode !== "disadvantage") throw new Error("Invalid d20Mode.");
  if (!["none", "half", "full"].includes(String(args.partialDamage))) throw new Error("Declare partialDamage as none, half, or full using the campaign's established rules.");
  // All validation happens before the first random draw or mutation.
  const dc = clampD20Dc(Math.max(1, args.dc + (isNpc ? foeDcBias : difficultyDcBias)(campaign.difficulty)), campaign.difficulty);
  const attack = rollD20Mode(mode);
  const judged = judgeD20Outcome({ total: attack.total, natural: attack.total, dc, difficulty: campaign.difficulty });
  const partial = judged.outcome === "partial-success";
  const hit = ["critical-success", "strong-success", "success"].includes(judged.outcome || "") || (partial && args.partialDamage !== "none");
  const damage = hit ? rollDice(notation) : undefined;
  const appliedDamage = damage ? Math.max(0, Math.floor(damage.total * (partial && args.partialDamage === "half" ? 0.5 : 1))) : 0;
  const hpBefore = hp.value;
  hp.value = Math.max(0, hp.value - appliedDamage);
  if (hp.value === 0) {
    target.canAct = false;
    target.conditions = [...new Set([...(target.conditions || []), "downed"])];
  }
  const speaker = "characterName" in attacker ? attacker.characterName || attacker.name : attacker.name;
  safePushDisplayEvent(campaign, { type: "dice", speaker, playerId: isNpc ? undefined : attacker.id, content: "Attack check",
    dice: { ...attack, reason: "Attack check", d20Mode: mode, dc, ...judged, isNpc } });
  if (damage) safePushDisplayEvent(campaign, { type: "dice", speaker, playerId: isNpc ? undefined : attacker.id, content: "Attack damage",
    dice: { ...damage, reason: "Attack damage", isNpc } });
  const result = { ok: true, attackerId: attacker.id, targetId: target.id, attack: { ...attack, dc, ...judged },
    hit, damage, appliedDamage, hpBefore, hpAfter: hp.value, targetCanAct: target.canAct,
    instruction: "Damage and HP are already applied. Narrate these exact results; do not reroll or subtract the damage again." };
  campaign.attackReceipts = [...(campaign.attackReceipts || []).slice(-63), { key, signature, result }];
  return result;
}
