import type { Campaign } from "./types";

/** One identity rule for speech casting, subtitles, portraits and highlights. */
export function resolveSpeaker(campaign: Pick<Campaign, "players" | "storyCharacters">, speaker: string) {
  const key = speaker.trim().toLowerCase();
  return [...campaign.players, ...campaign.storyCharacters.filter(c => c.status !== "Future NPC")]
    .find(c => c.id.toLowerCase() === key || c.name.toLowerCase() === key || ("characterName" in c && c.characterName?.toLowerCase() === key));
}

export function speakerName(character: ReturnType<typeof resolveSpeaker>): string {
  return character ? ("characterName" in character && character.characterName) || character.name : "NARRATOR";
}
