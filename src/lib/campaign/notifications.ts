import type { DisplayEvent } from "./types";

/** Operational updates never take a turn on the story stage. */
export function isSideNotification(event: DisplayEvent): boolean {
  return (event.type === "system" && event.speaker !== "Host") ||
    (event.type === "scene" && event.content === "The TV scene background shifts.");
}

export function notificationTitle(event: DisplayEvent): string {
  if (event.type === "scene") return "Backdrop updated";
  if (/disconnected|steps away/i.test(event.content || "")) return "Player away";
  if (/returns to the table|reconnected|rejoined/i.test(event.content || "")) return "Player returned";
  return event.speaker === "DM Error" ? "Story update failed" : "Table update";
}
