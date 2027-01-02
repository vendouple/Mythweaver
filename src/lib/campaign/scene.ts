import type { Campaign } from "./types";

/**
 * The same campaign seen from one place: its picture, mood, choices and turn.
 * The TV uses it for the scene being played, a phone for its own hero's scene.
 */
export function sceneAt(campaign: Campaign, locationId?: string): Campaign {
  const loc = campaign.locations?.find((l) => l.id === locationId);
  if (!loc || loc.id === campaign.focusedLocationId) return campaign;
  return {
    ...campaign,
    focusedLocationId: loc.id,
    currentScene: loc.name,
    currentImageUrl: campaign.images.find((image) => image.id === loc.imageId)?.url,
    backdropScene: loc.backdropScene,
    sceneDescription: loc.description,
    setting: loc.setting,
    overview: loc.lastSeen || loc.description || campaign.overview,
    ambience: loc.ambience || campaign.ambience,
    turnState: loc.turnState,
    pendingActions: loc.pendingActions,
    partyActions: loc.partyActions || [],
    // Somebody else's scene is being written, not this one.
    dmStatus: undefined,
    dmPhase: undefined,
  };
}
