"use client";

import { useSyncExternalStore } from "react";

/** "Fewer flashes", for people that flashing light hurts. Remembered on this screen. */
const KEY = "mythweaver-fewer-flashes";
const listeners = new Set<() => void>();
const read = () => { try { return window.localStorage.getItem(KEY) === "1"; } catch { return false; } };

export function setGentle(on: boolean) {
  try { window.localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* Not remembered here. */ }
  for (const tell of listeners) tell();
}
export const useGentle = () => useSyncExternalStore((tell) => { listeners.add(tell); return () => { listeners.delete(tell); }; }, read, () => false);
