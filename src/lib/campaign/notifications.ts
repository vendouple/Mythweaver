import type { DisplayEvent } from "./types";

/** Operational updates never take a turn on the story stage. */
export function isSideNotification(event: DisplayEvent): boolean {
  return (event.type === "system" && event.speaker !== "Host") ||
    (event.type === "scene" && event.content === "The TV scene background shifts.");
}

export function notificationTitle(event: DisplayEvent): string {
  if (event.type === "scene") return "Backdrop updated";
  const group = (event.about?.length || 0) > 1;
  if (/disconnected|steps away|out of the fight for now|resting out of harm/i.test(event.content || "")) return group ? "Players away" : "Player away";
  if (/returns to the table|reconnected|rejoined|back with the party/i.test(event.content || "")) return group ? "Players returned" : "Player returned";
  return event.speaker === "DM Error" ? "Story update failed" : "Table update";
}

/** Drop a superseded toast, never the corresponding entry in the Tome. */
export function supersedesNotice(event: DisplayEvent, earlier: DisplayEvent) {
  const presence = (e: DisplayEvent) => e.type === "system" && e.speaker === "SYSTEM" &&
    (notificationTitle(e).startsWith("Player") || e.content?.startsWith("Joining the fight"));
  return presence(event) && presence(earlier) && event.about?.some(id => earlier.about?.includes(id));
}
