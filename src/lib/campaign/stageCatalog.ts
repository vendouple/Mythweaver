/** Shared by model tools, persisted-state validation, and the stage preview UI. */
export const EFFECT_KINDS = [
  "shake", "flash", "embers", "fog", "rain", "snow", "darkness", "heartbeat",
  "shockwave", "heal", "glitch", "spotlight",
  "lightning", "hit", "fire", "frost", "poison", "holy", "shadow", "whispers", "timestop"
] as const;

export const SFX_CUES = [
  "beat", "heartbeat", "rumble", "flash", "darkness",
  "door-creak", "door-open", "door-close", "knock",
  "airlock-open", "airlock-close", "code-beep", "code-success", "code-denied",
  "alarm", "alarm-ship", "siren", "radio-static", "power-up", "power-down",
  "explosion", "gunshot", "shotgun", "laser", "impact", "debris", "glass-break",
  "sword", "arrow", "arrow-flyby", "shield", "footsteps", "horse",
  "thunder", "fire-burst", "splash", "wind-gust",
  "magic", "portal", "spell-fail", "creature-roar", "whisper",
  "trap", "lock-click", "coin", "item-pickup", "heal",
  "reveal", "discovery", "spell-charge", "shield-break",
  "teleport", "glitch", "scan", "radio-call", "reload", "ricochet", "ricochet-metal",
  "footsteps-stone", "footsteps-water", "footsteps-snow", "chain-rattle",
  "page-turn", "quill-write", "bell", "clock-tick", "crowd-gasp", "applause",
  "vault-open", "vault-open-light", "vault-open-heavy", "sliding-door-heavy", "sliding-door-heavy-close",
  "vault-close", "vault-close-light", "vault-close-heavy", "safe-dial", "safe-dial-old",
  "door-slam", "light-flicker", "blade-hit", "blunt-hit", "armor-hit", "miss-whoosh", "body-fall", "punch", "sword-draw", "whip-crack",
  "magic-fire", "magic-ice", "magic-lightning", "magic-poison", "magic-holy", "magic-dark", "magic-earth", "summon", "invisibility", "barrier-up",
  "ice-crack", "lava-bubble", "torch-ignite", "steam-hiss", "water-drip", "rockslide", "boulder-roll", "tree-fall", "branch-snap", "bush-rustle",
  "monster-growl", "wolf-howl", "bat-swarm", "wings-flap", "hiss", "bones-rattle", "distant-scream", "breathing-heavy",
  "chest-open", "potion-drink", "lockpick", "key-jingle", "portcullis", "rope-bridge", "gear-clank", "time-hold", "gong",
  "intro-rise", "outro-resolve"
] as const;

export const AMBIENCE_SOUNDS = [
  "none", "storm", "rain", "wind", "snow", "ocean", "water", "forest", "swamp", "desert", "insects", "birds",
  "cave", "dungeon", "tavern", "village", "castle", "city", "traffic", "crowd", "office", "industrial",
  "machinery", "electrical", "ventilation", "laboratory", "spaceship", "western-town", "wasteland",
  "battlefield", "fire", "supernatural", "underwater", "library", "cafe", "train", "harbor", "temple", "hospital",
  "rain-indoors", "night", "ship-deck", "sewer", "jungle", "meadow", "mountain", "glacier", "volcano",
  "camp", "mine", "ruins", "graveyard", "fey", "market", "mansion", "forge", "farm", "kitchen", "garden",
  "arena", "rooftop", "car", "aircraft", "bunker", "command-center", "clockwork", "server-room", "airship",
  "derelict", "alien-world", "neon-street"
] as const;

/**
 * Persistent weather the DM may layer over the stage with set_ambience, on
 * top of the light mood atmosphere it always shows. "world" is the campaign
 * theme's own signature overlay, opt-in only.
 */
export const AMBIENCE_VISUALS = [
  "none", "motes", "embers", "ash", "rain", "snow", "fog", "lightning", "lightrays", "world"
] as const;

export const AMBIENCE_ACOUSTICS = [
  "outdoors", "indoors", "small-room", "large-hall", "cave", "distant", "muffled", "underwater"
] as const;
