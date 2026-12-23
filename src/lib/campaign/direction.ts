import { SETTINGS } from "./setting";
import type { AmbienceMood, Campaign, SceneSetting } from "./types";

export const DIRECTION_MOODS: AmbienceMood[] = ["calm", "tense", "adrenaline", "battle", "boss", "mystery", "dread", "triumph", "wonder", "somber"];
export type BackdropIntent = { mode: "keep" | "reuse" | "new"; backgroundId?: string; prompt?: string };
export type TurnDirection = {
  sceneDescription?: string;
  setting?: SceneSetting;
  backdrop?: BackdropIntent;
  music?: { mood: AmbienceMood; intensity?: number; changeTrack?: boolean };
  combat?: "keep" | "start" | "end";
};

export const directionSchema = {
  type: "object", description: "Own the final physical scene and music. Supply every turn. Keep only when the displayed image depicts the actual place, not merely the same theme. Tools already queued must not be duplicated.",
  required: ["sceneDescription", "setting", "backdrop", "music", "combat"],
  properties: {
    combat: { type: "string", enum: ["keep", "start", "end"], description: "Independent of mood. Start ONLY when an identified hostile actually engages; end only an existing fight clearly over. Threats, dread, countdowns and environmental HP mean keep." },
    sceneDescription: { type: "string", description: "Concrete physical setting AFTER these beats: room/area, visible features, lighting. Not plot summary." },
    setting: { type: "string", enum: SETTINGS, description: "What is above this scene: sky, a roof, rock or water. Weather only falls outdoors." },
    backdrop: { type: "object", required: ["mode"], properties: {
      mode: { type: "string", enum: ["keep", "reuse", "new"] },
      backgroundId: { type: "string", description: "Existing image ID for reuse." },
      prompt: { type: "string", description: "For new: self-contained visual image prompt, no unexplained proper names." }
    } },
    music: { type: "object", required: ["mood"], properties: {
      mood: { type: "string", enum: DIRECTION_MOODS }, intensity: { type: "number", minimum: 0, maximum: 1 },
      changeTrack: { type: "boolean", description: "True for an earned musical transition even within the same mood; avoid changing songs on ordinary dialogue turns." }
    } }
  }
};

export function normalizeDirection(raw: unknown, campaign: Campaign): TurnDirection {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const value = raw as Record<string, any>;
  const result: TurnDirection = {};
  if (["keep", "start", "end"].includes(value.combat)) result.combat = value.combat;
  if (typeof value.sceneDescription === "string" && value.sceneDescription.trim()) result.sceneDescription = value.sceneDescription.trim().slice(0, 2400);
  const setting = SETTINGS.find((s) => s === value.setting);
  if (setting) result.setting = setting;
  const b = value.backdrop;
  if (b && typeof b === "object") {
    if (b.mode === "keep" && campaign.currentImageUrl) result.backdrop = { mode: "keep" };
    if (b.mode === "reuse" && typeof b.backgroundId === "string" && campaign.images.some(i => i.id === b.backgroundId && i.url)) result.backdrop = { mode: "reuse", backgroundId: b.backgroundId };
    if (b.mode === "new" && typeof b.prompt === "string" && b.prompt.trim()) result.backdrop = { mode: "new", prompt: b.prompt.trim().slice(0, 6000) };
  }
  const m = value.music;
  if (m && DIRECTION_MOODS.includes(m.mood)) result.music = {
    mood: m.mood, ...(typeof m.intensity === "number" && Number.isFinite(m.intensity) ? { intensity: Math.max(0, Math.min(1, m.intensity)) } : {}),
    changeTrack: m.changeTrack === true
  };
  return result;
}

/** Combined attacks are deterministic; they do not require a Decisions credential. */
export function compoundAttacksEnabled(): boolean {
  return !/^(0|false|no|off)$/i.test(process.env.COMPOUND_ATTACKS_ENABLED?.trim() || "");
}

/** Preserve the displayed depiction separately from the scene we want to paint. */
export function reconcileBackdropRequest(campaign: Campaign, turnId: string): void {
  const request = campaign.backdropRequest;
  if (!request) return;
  if (request.turnId === turnId && request.status === "pending") {
    // Image tools run before narrate_turn establishes the final scene label.
    request.scene = campaign.currentScene;
    request.locationId = campaign.focusedLocationId;
    request.description = campaign.sceneDescription;
  } else if (request.status === "pending" && (request.scene !== campaign.currentScene || request.locationId !== campaign.focusedLocationId || request.description !== campaign.sceneDescription)) {
    request.status = "superseded";
  }
}
