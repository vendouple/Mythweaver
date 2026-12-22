"use client";
export type TtsServerStatus = { online: boolean; provider: "api"; model?: string };
export async function ttsServerStatus(): Promise<TtsServerStatus> {
  try {
    const response = await fetch("/api/tts?action=health", { cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    return { online: response.ok, provider: "api", model: typeof data.model === "string" ? data.model : undefined };
  } catch { return { online: false, provider: "api" }; }
}
