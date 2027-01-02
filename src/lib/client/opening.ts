import { isSideNotification } from "@/lib/campaign/notifications";
import type { Campaign, DisplayEvent } from "@/lib/campaign/types";

/** How long the finished world holds on screen once its bar has genuinely
 *  reached 100% AND the die has put the last piece in place. */
export const FINALE_HOLD_MS = 1500;
/** Longest wait for that last piece after the bar is full. Only reached when
 *  the scene cannot report back, e.g. a tab that is not being drawn. */
export const WORLD_WAIT_MS = 10_000;
/** Longest wait for the bar itself, for a tab whose animation is paused. */
export const FINALE_SAFETY_MS = 15_000;

/** How much longer the loading screen stays once the opening is written. */
export function finaleWait(settled: boolean, worldBuilt: boolean): number {
  return settled ? (worldBuilt ? FINALE_HOLD_MS : WORLD_WAIT_MS) : FINALE_SAFETY_MS;
}

/**
 * What a stage does with the events it finds when it appears. After a loading
 * screen it performs everything written since `heard`, in order. Opened on a
 * story already under way it only puts the last line back up, and a finished
 * saga goes straight to its credits.
 */
export function firstBeats(campaign: Pick<Campaign, "status" | "displayEvents">, heard?: ReadonlySet<string>): { play: DisplayEvent[]; recap?: DisplayEvent } {
  if (heard) return { play: campaign.displayEvents.filter((event) => !heard.has(event.id) && !isSideNotification(event)) };
  if (campaign.status === "completed") return { play: [] };
  return { play: [], recap: [...campaign.displayEvents].reverse().find((event) => event.type === "narration" || event.type === "dialogue") };
}
