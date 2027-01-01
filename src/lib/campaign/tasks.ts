import { createId } from "@/lib/utils/ids";
import type { DiceOutcome } from "@/lib/tools/dice";
import type { Campaign, Task } from "./types";

/**
 * Work on an obstacle that outlives one roll. A simple task is one step; a
 * layered one is four, six or eight, like a progress clock. What was earned
 * stays earned, and the same unchanged attempt is never rolled twice.
 */

const MOST_TASKS = 48;
const STATES = ["open", "ready", "done", "failed"] as const;
const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").replace(/^ ?(the|a|an) /, "").trim();
const won = (outcome: string) => outcome === "success" || outcome === "strong-success" || outcome === "critical-success";
const steps = (value: unknown) => Math.max(1, Math.min(8, Math.round(Number(value)) || 1));

export function normalizeTasks(raw: unknown): Task[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const tasks = raw.flatMap((t): Task[] => {
    if (!t || typeof t !== "object" || typeof t.id !== "string" || typeof t.name !== "string" || !t.name.trim()) return [];
    const size = steps(t.size), last = t.last;
    return [{
      id: t.id, name: t.name.slice(0, 80), size, done: Math.max(0, Math.min(size, Math.round(Number(t.done)) || 0)),
      status: STATES.includes(t.status) ? t.status : "open",
      ...(typeof t.locationId === "string" ? { locationId: t.locationId } : {}),
      ...(typeof t.note === "string" && t.note.trim() ? { note: t.note.slice(0, 200) } : {}),
      ...(last && typeof last.outcome === "string" ? { last: { outcome: last.outcome, ...(Number.isFinite(last.dc) ? { dc: last.dc } : {}), ...(typeof last.playerId === "string" ? { playerId: last.playerId } : {}), ...(typeof last.turn === "string" ? { turn: last.turn } : {}) } } : {}),
      updatedAt: typeof t.updatedAt === "string" ? t.updatedAt : new Date().toISOString(),
    }];
  });
  return tasks.length ? tasks.slice(-MOST_TASKS) : undefined;
}

/** By id anywhere, or by name at this place. Two vaults in two towns are two tasks. */
export function findTask(campaign: Campaign, token: unknown, locationId?: string): Task | undefined {
  const text = typeof token === "string" ? token.trim() : "";
  if (!text) return undefined;
  const tasks = campaign.tasks || [], name = plain(text);
  return tasks.find((t) => t.id === text) || tasks.find((t) => plain(t.name) === name && (!t.locationId || !locationId || t.locationId === locationId));
}

function startTask(campaign: Campaign, name: string, locationId: string | undefined, size: unknown): Task {
  const task: Task = { id: createId("task"), name: name.trim().slice(0, 80), ...(locationId ? { locationId } : {}), size: steps(size), done: 0, status: "open", updatedAt: new Date().toISOString() };
  const kept = [...(campaign.tasks || [])];
  // Finished work makes room first, oldest first.
  while (kept.length >= MOST_TASKS) {
    const old = kept.findIndex((t) => t.status === "done" || t.status === "failed");
    kept.splice(Math.max(0, old), 1);
  }
  campaign.tasks = [...kept, task];
  return task;
}

const brief = (t: Task) => ({ id: t.id, name: t.name, status: t.status, progress: `${t.done}/${t.size}`, ...(t.note ? { note: t.note } : {}) });

/** Whether this attempt needs a throw at all. Anything returned is the answer instead of one. */
export function settleWithoutRoll(task: Task | undefined, changed: unknown, by: { turn?: string; playerId?: string } = {}): Record<string, unknown> | undefined {
  // Progress earned a moment ago is finished with the next action, not this one.
  if (task?.last && by.turn && task.last.turn === by.turn && task.last.playerId === by.playerId) {
    return { ok: true, rolled: false, deduplicated: true, outcome: task.last.outcome, dc: task.last.dc, task: brief(task), note: "This hero's action already rolled for this task. Use that result; anything further takes their next action." };
  }
  if (!task || (typeof changed === "string" && changed.trim())) return undefined;
  if (task.status === "done") return { ok: true, rolled: false, outcome: "success", task: brief(task), note: "This was already accomplished. No roll; carry on from there." };
  if (task.status === "ready") {
    task.status = "done"; task.done = task.size; task.updatedAt = new Date().toISOString();
    return { ok: true, rolled: false, outcome: "success", task: brief(task), note: "Earlier progress finishes this with the action just spent. Success without a roll." };
  }
  if (task.status === "failed") return { error: `"${task.name}" has failed for good. Nothing was rolled. Offer another route, or pass changed if the world has really reopened it.` };
  if (task.last && !won(task.last.outcome) && task.last.outcome !== "partial-success") {
    return { error: `"${task.name}" was already tried like this and failed (${task.last.outcome}). Nothing was rolled. Let that result stand and show its consequence, or pass changed with what is really different now: another approach, tool, helper, or new circumstances.` };
  }
  return undefined;
}

/** Write a result onto the task, so it survives the turn, the save and whoever tries next. */
export function recordAttempt(campaign: Campaign, args: Record<string, unknown>, locationId: string | undefined, result: { outcome: DiceOutcome; dc?: number; playerId?: string; turn?: string }) {
  if (typeof args.task !== "string" || !args.task.trim()) return undefined;
  const task = findTask(campaign, args.task, locationId) || startTask(campaign, args.task, locationId, args.steps);
  const cost = args.onPartial === "cost", { outcome } = result;
  // A fresh reason to roll reopens what was nearly or wholly finished.
  if (task.status !== "open") { if (task.status !== "ready") task.done = 0; task.status = "open"; }
  if (task.size === 1) {
    if (won(outcome) || (outcome === "partial-success" && cost)) task.done = 1;
    else if (outcome === "partial-success") task.status = "ready";
  } else {
    task.done = Math.min(task.size, task.done + (outcome === "critical-success" ? 4 : outcome === "strong-success" ? 3 : outcome === "success" || (outcome === "partial-success" && cost) ? 2 : outcome === "partial-success" ? 1 : 0));
  }
  if (task.done >= task.size) task.status = "done";
  task.last = { outcome, ...(result.dc !== undefined ? { dc: result.dc } : {}), ...(result.playerId ? { playerId: result.playerId } : {}), ...(result.turn ? { turn: result.turn } : {}) };
  task.updatedAt = new Date().toISOString();
  const word = task.status === "done" ? (outcome === "partial-success" ? "Done, at a cost: name the cost." : "Done.")
    : task.status === "ready" ? "Nearly done and saved. Spending one more action finishes it without a roll, unless circumstances change."
    : outcome === "partial-success" ? "Progress saved." : won(outcome) ? "Progress saved; more remains." : "No progress. Something must change before another try.";
  return { ...brief(task), meaning: word };
}

/** What the storyteller sets down about a task without a roll: preparation, setbacks, a closed door. */
export function updateTask(campaign: Campaign, args: Record<string, unknown>, locationId?: string) {
  const name = typeof args.task === "string" ? args.task.trim() : "";
  if (!name) return { error: "Name the obstacle in task." };
  const task = findTask(campaign, name, locationId) || startTask(campaign, name, locationId, args.steps);
  if (args.steps !== undefined) task.size = steps(args.steps);
  if (Number.isFinite(Number(args.done)) && args.done !== undefined) task.done = Math.max(0, Math.round(Number(args.done)));
  task.done = Math.min(task.size, task.done);
  if (typeof args.note === "string") task.note = args.note.trim().slice(0, 200) || undefined;
  if (STATES.includes(args.status as Task["status"])) task.status = args.status as Task["status"];
  else if (args.done !== undefined) task.status = task.done >= task.size ? "done" : "open";
  if (task.status === "done") task.done = task.size;
  // Something the storyteller changed by hand is a changed situation.
  task.last = undefined;
  task.updatedAt = new Date().toISOString();
  return { ok: true, task: brief(task) };
}

/** Unfinished work, nearest first. */
export function describeTasks(campaign: Campaign, here?: string, rolls = true): string {
  const live = (campaign.tasks || []).filter((t) => t.status === "open" || t.status === "ready");
  if (!live.length) return "";
  const order = [...live].sort((a, b) => Number(b.locationId === here) - Number(a.locationId === here) || b.updatedAt.localeCompare(a.updatedAt));
  const where = (t: Task) => (t.locationId && t.locationId !== here ? ` at ${campaign.locations?.find((l) => l.id === t.locationId)?.name || "another place"}` : "");
  const lines = order.slice(0, 12).map((t) => `- ${t.name} [${t.id}]${where(t)}: ${t.status === "ready" ? "one more action finishes it, NO roll" : `${t.done}/${t.size}`}${t.last ? `, last try ${t.last.outcome}` : ""}${t.note ? `. ${t.note}` : ""}`);
  return `Unfinished tasks (saved progress. ${rolls ? "Use these exact ids in roll_dice.task; never start a renamed copy or roll an unchanged attempt again" : "Record changes with update_task under these exact ids"}):\n${lines.join("\n")}${order.length > 12 ? `\n- and ${order.length - 12} older ones` : ""}`;
}
