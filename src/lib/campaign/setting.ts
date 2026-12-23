import type { Campaign, SceneSetting } from "./types";

export const SETTINGS: SceneSetting[] = ["outdoors", "indoors", "underground", "underwater"];

const WORDS: Array<[SceneSetting, RegExp]> = [
  ["underwater", /\b(underwater|submerged|sea ?bed|ocean floor|beneath the (?:waves|water|surface)|drowned (?:city|hall|temple))\b/i],
  ["underground", /\b(cave|cavern|grotto|tunnel|crypt|catacombs?|tomb|mine ?shaft|sewers?|dungeon|burrow|underground)\b/i],
  // Named first: a street outside a tavern is outdoors.
  ["outdoors", /\b(outside|outdoors|open air|street|alley|forest|woods|road|field|plain|desert|beach|shore|deck|dock|harbou?r|yard|courtyard|square|garden|rooftop|bridge over|mountains?|hill|swamp|valley|under the (?:sky|stars))\b/i],
  ["indoors", /\b(indoors|inside|room|hall|tavern|inn|corridor|hallway|chamber|cabin|cockpit|kitchen|office|library|carriage|railcar|cellar|basement|attic|bar|saloon|shop|warehouse|laborator(?:y|ies)|bedroom|lobby|galley|bunker|wagon)\b/i],
];

/** Whether there is sky, a roof, rock or water above a scene, so it never rains inside a room. */
export function settingOf(campaign: Pick<Campaign, "setting" | "ambience" | "currentScene" | "sceneDescription">): SceneSetting {
  if (campaign.setting) return campaign.setting;
  const heard = campaign.ambience?.acoustics || [];
  if (heard.includes("underwater")) return "underwater";
  if (heard.includes("outdoors")) return "outdoors";
  if (heard.includes("cave")) return "underground";
  if (heard.some((a) => a === "indoors" || a === "small-room" || a === "large-hall")) return "indoors";
  const text = `${campaign.currentScene || ""}. ${campaign.sceneDescription || ""}`;
  return WORDS.find(([, words]) => words.test(text))?.[0] || "outdoors";
}
