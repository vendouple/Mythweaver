import type { Campaign, DisplayEvent } from "@/lib/campaign/types";
import { expandPlaybackEvent } from "@/lib/campaign/beats";
import { inferredSpeechParts, plainSpeechText, prepareSpeechEvent } from "@/lib/campaign/speechParts";
import { characterVoice, findSpeaker, narratorVoice } from "./casting";
import type { ClipRequest } from "./runtime";

/** Actions are narrator prose; only dialogue can select a character voice. */
export function planSpeechClips(campaign: Campaign, events: DisplayEvent[]): ClipRequest[] {
  const clips: ClipRequest[] = [];
  for (const rawEvent of events) {
    const event = prepareSpeechEvent(rawEvent);
    if (!["narration", "dialogue", "playerAction"].includes(event.type)) continue;
    for (const chunk of expandPlaybackEvent(event, campaign)) {
      const chunkCharacter = findSpeaker(campaign, chunk.playerId || chunk.speaker || "NARRATOR");
      const chunkParts = chunk.speechParts || inferredSpeechParts(chunk.content || "", chunkCharacter ? "character" : "narrator");
      const segments: Array<{ text: string; voiceId: string; delivery: "narrator" | "natural" | "robotic" }> = [];
      let textOnlyHold = false;
      for (const part of chunkParts) {
        const voiceId = part.role === "character" && chunkCharacter ? characterVoice(campaign, chunkCharacter.id) : narratorVoice(campaign);
        const delivery = part.role === "character" && chunkCharacter ? campaign.ttsCharacterVoices?.[chunkCharacter.id]?.delivery || "natural" : "narrator";
        if (voiceId === null) { textOnlyHold = true; continue; }
        if (segments.at(-1)?.voiceId === voiceId && segments.at(-1)?.delivery === delivery) segments[segments.length - 1].text += ` ${part.text}`;
        else segments.push({ text: part.text, voiceId, delivery });
      }
      if (!segments.length) continue;
      clips.push({ id: chunk.id, text: plainSpeechText(chunk.content || ""), voiceId: segments[0].voiceId, delivery: segments[0].delivery,
        ...(segments.length > 1 ? { segments } : { text: segments[0].text }), textOnlyHold });
    }
  }
  return clips;
}
