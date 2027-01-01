import type { Campaign, Location, SuggestedAction } from "@/lib/campaign/types";
import { partialWindow } from "@/lib/tools/dice";
import { fullRules } from "@/lib/rules/sheet";
import { normalizeActions } from "./turnPayload";

type ChoiceCheck = SuggestedAction & { dc: number; partialWindow?: number; task?: string; steps?: number; onPartial?: string };
type Plan = { turnId: string; playerId: string; locationId: string; state: string; checks: ChoiceCheck[] };

// A hint for the very next turn only. Nothing private goes on the controller,
// into the transcript, or into a save. Eviction simply restores normal planning.
const cache = globalThis as typeof globalThis & { __mythChoiceChecks?: Map<string, Plan> };
const plans = cache.__mythChoiceChecks ??= new Map<string, Plan>();

export function canPlanChecks(campaign: Campaign) {
  return campaign.players.length === 1 && !fullRules(campaign);
}

export function extractChecks(groups: unknown, playerId: string): ChoiceCheck[] {
  const checks: ChoiceCheck[] = [];
  if (!groups || typeof groups !== "object") return checks;
  // Strip annotations from legacy dictionaries too, without trusting them as plans.
  const entries = Array.isArray(groups) ? groups : Object.values(groups).map(actions => ({ actions }));
  for (const group of entries) {
    if (!Array.isArray(group?.actions)) continue;
    for (const item of group.actions) {
      if (!item || typeof item !== "object") continue;
      const dc = item.checkDc;
      const window = item.partialWindow, { task, steps, onPartial } = item;
      for (const key of ["partialWindow", "checkDc", "task", "steps", "onPartial"]) delete item[key];
      if (!playerId || group.playerId !== playerId || !Number.isInteger(dc) || dc < 1 || dc > 30) continue;
      const [choice] = normalizeActions([item]);
      if (choice && choice.prompt.length <= 4000) checks.push({ ...choice, dc, ...(window !== undefined && { partialWindow: partialWindow(window) }),
        ...(typeof task === "string" && task.trim() && { task: task.trim().slice(0, 80) }), ...(Number.isInteger(steps) && { steps }), ...((onPartial === "progress" || onPartial === "cost") && { onPartial }) });
    }
  }
  return checks;
}

// Compare play state, excluding polling timestamps and late portrait/background jobs.
function stateOf(campaign: Campaign, loc: Location) {
  const hero = campaign.players[0];
  return JSON.stringify([campaign.difficulty, campaign.rollMode, campaign.tasks || [], loc.name, loc.cover, loc.exits, loc.hazards || [], loc.zones, loc.connections,
    loc.objects.map(o => [o.name, o.zoneId, o.state, o.takeable === true, o.kind, o.traits, o.note]),
    campaign.storyCharacters.filter(n => n.locationId === loc.id).map(n => [n.id, n.zoneId, n.status, n.canAct, n.conditions, n.stats || []]),
    hero.zoneId, hero.characterName, hero.inventory, hero.abilities, hero.conditions, hero.stats, hero.status]);
}

export function rememberChecks(campaign: Campaign, checks: ChoiceCheck[]) {
  plans.delete(campaign.id);
  if (!checks.length || !canPlanChecks(campaign) || campaign.status !== "active" || !campaign.directionTurnId) return;
  const hero = campaign.players[0];
  const loc = campaign.locations?.find(l => l.id === campaign.focusedLocationId);
  if (!loc || loc.id !== hero.locationId || loc.turnState?.mode === "combat") return;
  if (plans.size >= 128) plans.delete(plans.keys().next().value!);
  plans.set(campaign.id, { turnId: campaign.directionTurnId, playerId: hero.id,
    locationId: loc.id, state: stateOf(campaign, loc), checks: checks.slice(0, 4) });
}

export function takeCheck(campaign: Campaign, loc: Location) {
  const plan = plans.get(campaign.id);
  plans.delete(campaign.id);
  if (!plan || plan.turnId !== campaign.directionTurnId || !canPlanChecks(campaign) ||
      campaign.status !== "active" || loc.turnState?.mode === "combat" ||
      loc.id !== plan.locationId || campaign.focusedLocationId !== loc.id) return;
  const hero = campaign.players[0];
  const move = loc.pendingActions?.[hero.id];
  if (hero.id !== plan.playerId || hero.locationId !== loc.id || hero.away || hero.canAct === false ||
      !move?.display || move.say || move.partyActionId || move.fight || stateOf(campaign, loc) !== plan.state) return;
  const matches = (choice: SuggestedAction) => choice.title === move.display && choice.prompt === move.action;
  const checks = plan.checks.filter(matches);
  if (checks.length !== 1 || campaign.playerActions[hero.id]?.filter(matches).length !== 1) return;
  const { title, prompt: _prompt, ...ruling } = checks[0];
  return { playerId: hero.id, ...ruling, reason: title, d20Mode: "normal" as const };
}
