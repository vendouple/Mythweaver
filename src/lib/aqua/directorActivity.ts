/** Ephemeral host-only diagnostics; never part of campaign state or model context. */
export type DirectorActivity = { id: string; at: number; phase: string; message: string };
type Listener = (activity: DirectorActivity) => void;
const channels: Map<string, Set<Listener>> = ((globalThis as any).__directorActivityChannels ??= new Map());
let sequence = 0;

export function publishDirectorActivity(campaignId: string, phase: string, message: string): void {
  const listeners = channels.get(campaignId);
  if (!listeners?.size) return;
  const activity = { id: `${Date.now()}-${++sequence}`, at: Date.now(), phase, message };
  for (const listener of listeners) {
    try { listener(activity); } catch { /* A disconnected viewer cannot interrupt a turn. */ }
  }
}

export function subscribeDirectorActivity(campaignId: string, listener: Listener): () => void {
  let listeners = channels.get(campaignId);
  if (!listeners) { listeners = new Set(); channels.set(campaignId, listeners); }
  listeners.add(listener);
  return () => {
    listeners!.delete(listener);
    if (!listeners!.size) channels.delete(campaignId);
  };
}
