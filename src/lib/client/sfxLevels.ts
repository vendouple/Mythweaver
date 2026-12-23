/**
 * The recordings come from many places, so some are four times as loud as
 * others and some begin with silence. For each that is off: how much louder or
 * softer to play it, in decibels, and how many seconds to skip. That is silence,
 * except for the rumble, which takes three seconds to build.
 *
 * Measured on the loudest tenth of a second, as the ear hears it. Most aim for
 * -16 dB, blasts and roars for -13, small noises such as footsteps for -21, and
 * the page turn between passages, heard all evening, for -26.
 * A sound that is replaced with another recording needs new numbers here.
 */
export const SFX_LEVELS: Record<string, [louder: number, skip: number]> = {
  "airlock-close": [5, 0], "airlock-open": [-3, 0], alarm: [-4, 0.09], "alarm-ship": [0, 0.34], arrow: [0, 0.3],
  "arrow-flyby": [0, 0.19], "bat-swarm": [5, 0], beat: [-12, 0], bell: [-5, 0], "blade-hit": [-6, 0], "boulder-roll": [8, 0.08],
  "breathing-heavy": [-6, 0.09], "chain-rattle": [0, 0.12], "chest-open": [3, 0.17], "clock-tick": [0, 0.27], "code-beep": [-7, 0],
  "code-denied": [4, 0.08], "code-success": [4, 0], coin: [4, 0], "creature-roar": [-3, 0], "crowd-gasp": [0, 0.2],
  debris: [6, 0.13], discovery: [5, 0], "distant-scream": [-9, 0], "door-close": [6, 0.11], "door-creak": [-3, 0],
  "door-open": [3, 0], "door-slam": [8, 0], explosion: [7, 0], "fire-burst": [6, 0], gong: [-3, 0], gunshot: [6, 0], heal: [-3, 0],
  heartbeat: [4, 0.16], hiss: [-6, 0], horse: [-6, 0], "ice-crack": [4, 0], impact: [3, 0], "intro-rise": [0, 0.24],
  "item-pickup": [6, 0], "key-jingle": [-6, 0.13], magic: [-4, 0], "magic-dark": [-4, 0], "magic-ice": [4, 0.12],
  "magic-lightning": [-3, 0], "miss-whoosh": [3, 0], "monster-growl": [3, 0], "outro-resolve": [-7, 0], "page-turn": [3, 0],
  portal: [0, 0.12], portcullis: [0, 0.2], "potion-drink": [8, 0], "power-up": [3, 0], punch: [6, 0], "quill-write": [-2, 0],
  "radio-call": [0, 0.11], "radio-static": [-5, 0], reload: [-6, 0.07], "ricochet-metal": [4, 0], rockslide: [5, 0.43],
  "rope-bridge": [-3, 0.11], rumble: [0, 2.5], "safe-dial": [0, 0.41], "safe-dial-old": [-5, 0], scan: [-7, 0],
  "shield-break": [-3, 0], "sliding-door-heavy": [7, 0.27], "sliding-door-heavy-close": [-6, 0.17], "spell-charge": [8, 0],
  splash: [8, 0], "steam-hiss": [7, 0], summon: [-2, 0], sword: [-2, 0.15], "sword-draw": [-8, 0], teleport: [0, 0.11],
  thunder: [0, 0.08], "time-hold": [5, 0], "torch-ignite": [5, 0.07], trap: [4, 0], "tree-fall": [3, 0.4],
  "vault-close": [0, 0.48], "vault-close-heavy": [0, 0.69], "vault-close-light": [0, 0.21], "vault-open": [-3, 0.38],
  "vault-open-heavy": [-3, 0.08], "vault-open-light": [5, 0.44], "water-drip": [-6, 0], whisper: [0, 0.41],
  "wings-flap": [0, 0.15], "wolf-howl": [-10, 0.19],
};

/** Recordings that go on for longer than the moment they belong to, and when to fade them, in seconds. */
export const SFX_ENDS: Record<string, number> = { rumble: 1.6 };

/**
 * The same for the long background loops, by file name, to bring each to about
 * -19 LUFS. Some were recorded so quietly that they could not be heard at all.
 */
export const AMBIENCE_LEVELS: Record<string, number> = {
  battlefield: -3, castle: -8, desert: -3, dungeon: 10, forest: 18, industrial: -9, laboratory: 10, ocean: 28,
  rain: 12, village: -3, wasteland: -10, water: 11, "western-town": -3, wind: -3,
};
