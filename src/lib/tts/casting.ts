import type { Campaign } from "@/lib/campaign/types";
import { ttsApiConfig } from "./provider";
import { resolveSpeaker } from "@/lib/campaign/speakers";

export type CharacterVoice = { voiceId: string; source: "auto" | "manual"; delivery?: "natural" | "robotic" };
const PRESENTATION: Record<string, "masculine" | "feminine"> = {
  Harry: "masculine", Grant: "masculine", Jasper: "masculine", Ethan: "masculine", Dhruv: "masculine",
  Emily: "feminine", Harper: "feminine", Iris: "feminine", Olivia: "feminine", Sage: "feminine", Isla: "feminine", Priya: "feminine",
  onyx: "masculine", echo: "masculine", ash: "masculine", cedar: "masculine",
  nova: "feminine", shimmer: "feminine", coral: "feminine", marin: "feminine"
};
export function voiceCatalog() {
  return ttsApiConfig().voices.map(id => ({ id, style: PRESENTATION[id.split("-").at(-1)!] || "neutral" }));
}
export function normalizeCharacterVoices(raw: unknown): Record<string, CharacterVoice> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const voices: Record<string, CharacterVoice> = {};
  for (const [id, item] of Object.entries(raw).slice(0, 200)) {
    if (!id || ["__proto__", "constructor", "prototype"].includes(id) || !item || typeof item !== "object") continue;
    const value = item as Partial<CharacterVoice>;
    if (typeof value.voiceId === "string" && value.voiceId.length <= 128 && (value.source === "auto" || value.source === "manual")) voices[id] = { voiceId: value.voiceId, source: value.source, ...(value.delivery === "natural" || value.delivery === "robotic" ? { delivery: value.delivery } : {}) };
  }
  return voices;
}
export function narratorVoice(campaign: Campaign): string {
  const config = ttsApiConfig();
  const automatic = campaign.ttsCharacterVoices?.NARRATOR?.voiceId;
  return config.voices.includes(campaign.ttsVoiceId || "") ? campaign.ttsVoiceId! : config.voices.includes(automatic || "") ? automatic! : config.defaultVoice;
}
export function findSpeaker(campaign: Campaign, speaker: string) {
  return resolveSpeaker(campaign, speaker);
}
/** Cast only an explicitly suitable voice; silence is a valid, durable choice. */
export function characterVoice(campaign: Campaign, characterId: string, proposedVoice?: string, delivery?: unknown): string | null {
  const config = ttsApiConfig();
  campaign.ttsCharacterVoices ||= {};
  const existing = campaign.ttsCharacterVoices[characterId];
  if (existing?.voiceId === "none") return null;
  if (existing && config.voices.includes(existing.voiceId)) return existing.voiceId;
  // Preserve unavailable manual choices so a temporary catalog change never recasts them.
  if (existing?.source === "manual") return null;
  if (proposedVoice === undefined) return null;
  const chosen = config.voices.includes(proposedVoice) ? proposedVoice : "none";
  campaign.ttsCharacterVoices[characterId] = { voiceId: chosen, source: "auto",
    ...(delivery === "natural" || delivery === "robotic" ? { delivery } : {}) };
  return chosen === "none" ? null : chosen;
}
export function applyAutomaticVoices(campaign: Campaign, beats: Array<{ speaker: string; voiceId?: unknown; voiceDelivery?: unknown }>) {
  const narrator = beats.find(b => b.speaker.toUpperCase() === "NARRATOR" && typeof b.voiceId === "string");
  if (!campaign.ttsVoiceId && !campaign.ttsCharacterVoices?.NARRATOR && narrator && ttsApiConfig().voices.includes(narrator.voiceId as string)) {
    campaign.ttsCharacterVoices ||= {};
    campaign.ttsCharacterVoices.NARRATOR = { voiceId: narrator.voiceId as string, source: "auto" };
  }
  for (const beat of beats) {
    const character = findSpeaker(campaign, beat.speaker);
    if (character) characterVoice(campaign, character.id, typeof beat.voiceId === "string" ? beat.voiceId : undefined, beat.voiceDelivery);
  }
}
