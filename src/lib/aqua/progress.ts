import { publishDirectorActivity } from "./directorActivity";
import { scrubLogText } from "@/lib/campaign/store";

/** Concise progress is on by default; DEBUG_VERBOSE remains for detailed diagnostics. */
export function dmProgress(campaignId: string, phase: string, message: string) {
  const clean = (value: string, max: number) => scrubLogText(value, max).replace(/[\r\n\t]/g, " ");
  publishDirectorActivity(campaignId, clean(phase, 20), clean(message, 360));
  if (/^(0|false|no|off)$/i.test(process.env.DM_PROGRESS_LOGS?.trim() || "")) return;
  console.info(`[DMaster][${clean(campaignId, 45)}][${clean(phase, 20)}] ${clean(message, 360)}`);
}

export const seconds = (ms: number) => `${(ms / 1000).toFixed(2)}s`;
