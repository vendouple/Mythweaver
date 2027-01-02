import type { Ability } from "@/lib/rules/classes";
import type { Effect, Sheet } from "@/lib/rules/sheet";
import type { EffectName } from "@/lib/rules/spells";
export type Role = "system" | "user" | "assistant" | "tool";
export type CampaignType = "tabletop" | "dnd";

/** How often the DM should call for d20 checks. */
export type RollMode = "light" | "standard" | "heavy" | "all";

/** Campaign challenge tuning — shifts DCs, damage willingness, enemy competence. */
export type Difficulty = "easy" | "medium" | "hard" | "insane";

/**
 * How the saga closed (or is closing).
 *   victory     – the party won
 *   defeat      – the party lost / died / failed
 *   bittersweet – mixed result, gains paid for in losses
 *   escape      – survived by fleeing; the threat remains
 *   draw        – stalemate; neither side prevailed
 *   cliffhanger – the story stops mid-breath, deliberately unresolved
 */
export type EndingKind = "victory" | "defeat" | "bittersweet" | "escape" | "draw" | "cliffhanger";

/**
 * High-level loading phase the host PC uses to drive the timeline UI.
 * The DM/server writes this so the loading bar stays in lockstep with what
 * is actually happening (no more "painting image" while we are forging stats).
 *
 *   signal     – contacting Aqua / spinning up the DM
 *   world      – writing world lore / opening narrative
 *   scene      – composing the opening playable beat
 *   image      – painting a cinematic background or portrait
 *   sheet      – forging stats / inventory / abilities
 *   integrate  – splicing a player into the live timeline
 *   live       – about to hand control back to the table
 */
export type DmPhase =
  | "signal"
  | "world"
  | "scene"
  | "image"
  | "sheet"
  | "integrate"
  | "live";

export type PlayerStat = {
  name: string;
  value: number;
  maxValue: number;
  color?: string;
};

export type Player = {
  id: string;
  name: string;
  characterName?: string;
  background?: string;
  personality?: string;
  portraitUrl?: string;
  portraitPrompt?: string;
  status?: string;
  joinedAt?: string;
  inventory: string[];
  abilities: string[];
  notes: string;
  stats: PlayerStat[];
  color?: string;
  /**
   * Structured conditions and the enforced action gate. `status` remains a
   * free-text flavor line; `canAct === false` (dead/incapacitated/stunned)
   * hard-disables this player's controller for the turn. Undefined = able.
   */
  conditions?: string[];
  canAct?: boolean;
  /** Presence (Phase 5): last time this player's controller polled, ms epoch. */
  lastSeenAt?: number;
  /** Digest of the current controller's random claim. Older seats have none. */
  controllerHash?: string;
  /** A deliberate exit can only be undone by joining again, never by a late poll. */
  left?: boolean;
  /** Mid-game newcomers join initiative only once the story has introduced them. */
  arrivalPending?: boolean;
  /** True once the player explicitly left or their heartbeat timed out. */
  away?: boolean;
  /** Start of this absence. Keep it until any owed return has been narrated. */
  awaySince?: number;
  /**
   * True once a departure DM turn has written this hero out of the scene
   * (disconnect timeout). Cleared when they rejoin, so the return weave runs
   * exactly once per absence — never twice for the same disconnect.
   */
  wovenOut?: boolean;
  /** Which Location this player is currently in (party can split). */
  locationId?: string;
  /** Narrative zone within the current location. */
  zoneId?: string;
  /** What it takes to hit them. */
  defense?: number;
  attacks?: Attack[];
  /** Full D&D only. */
  sheet?: Sheet;
  effects?: Effect[];
  /** Fast enough to act out of turn in a fight, at the price of their next turn. */
  swift?: boolean;
};

/** One way to hurt somebody, settled by the app without asking the storyteller. */
export type Attack = {
  name: string;
  /** Dice, such as 1d8+2. */
  damage: string;
  toHit?: number;
  /** Reaches across the whole place. */
  ranged?: boolean;
  /** Kind of harm, such as fire. */
  type?: string;
  /** Full D&D only: a finesse or ranged weapon, which a rogue can place exactly. */
  precise?: boolean;
  /** Full D&D only: the target saves against `dc` instead of being rolled against. */
  save?: Ability;
  dc?: number;
  /** Full D&D only: what it leaves behind, such as poisoned. */
  condition?: EffectName;
  /** More dice of the same kind, thrown on top. */
  more?: string;
};

/** How a boss changes once its health falls to `at` percent. Each happens once. */
export type FoePhase = { at: number; name: string; defense?: number; attacks?: Attack[]; resists?: string[]; weak?: string[]; immune?: string[] };

/** Progress on an obstacle that takes more than one action. See tasks.ts. */
export type Task = {
  id: string;
  name: string;
  locationId?: string;
  /** Steps in all, and how many are behind them. */
  size: number;
  done: number;
  /** `ready`: one more action finishes it without a roll. */
  status: "open" | "ready" | "done" | "failed";
  note?: string;
  last?: { outcome: string; dc?: number; playerId?: string; /** The declared action it came from: one action, one throw. */ turn?: string };
  updatedAt: string;
};

/** One stretch of the saga, folded away by housekeeping and brought back when it matters again. */
export type Chapter = { id: string; title: string; text: string; /** People and places in it. */ names: string[]; createdAt: string };

/** What a foe means to do on its next turn. Everyone at the table can see it. */
export type FoePlan = { text: string; move: "attack" | "defend" | "other"; targetId?: string };

/** An ordinary move in a fight. Anything else goes to the storyteller in words. */
export type FightMove = {
  kind: "attack" | "item" | "defend" | "help" | "move" | "spell" | "feature";
  targetId?: string;
  /** Name of the attack, the inventory entry used, or the id of the spell or feature. */
  with?: string;
  /** Level of the spell slot used. The lowest that is left when not given. */
  slot?: number;
  /** Made out of turn by somebody with instant speed. */
  jump?: boolean;
};

export type StoryCharacter = {
  id: string;
  name: string;
  description: string;
  claimedByPlayerId?: string;
  portraitUrl?: string;
  status?: string;
  stats?: PlayerStat[];
  inventory?: string[];
  abilities?: string[];
  color?: string;
  /**
   * Group/mob support: when isGroup is true this NPC card represents a pool of
   * faceless rank-and-file (e.g. "Gang Members"), NOT a named individual.
   * `count` is how many are still standing; `maxCount` the size at first
   * encounter. Named/role NPCs (leader, lieutenant) are always their own
   * non-group card. The TV/controller show "×count" + "count left".
   */
  isGroup?: boolean;
  count?: number;
  maxCount?: number;
  /**
   * Structured combat conditions (Phase 3). Free-text `status` stays for
   * flavor; `canAct` is the enforced gate. A dead/incapacitated/stunned
   * combatant cannot act on its turn.
   */
  conditions?: string[];
  canAct?: boolean;
  /** Which Location this NPC/enemy is currently in. */
  locationId?: string;
  /** Narrative zone within the current location. */
  zoneId?: string;
  /** What it takes to hit them. */
  defense?: number;
  attacks?: Attack[];
  plan?: FoePlan;
  /** Rules-light only: what changes as it is worn down. */
  phases?: FoePhase[];
  /** Full D&D only: bonus on every saving throw. */
  saves?: number;
  /** Which kinds of harm hurt less, more or not at all. */
  resists?: string[];
  weak?: string[];
  immune?: string[];
  /** Full D&D only: person, beast, undead, fiend and so on. */
  creature?: string;
  effects?: Effect[];
  /** Fights and travels on the heroes' side. Shown on the left of the TV. */
  ally?: boolean;
  /** Fast enough to act out of turn in a fight, at the price of their next turn. */
  swift?: boolean;
  /** One unit of a bigger army: the id that army had. */
  unitOf?: string;
};

export type PlannedNpcDisposition = "friendly" | "neutral" | "suspicious" | "hostile" | "conflicted";
export type PlannedNpcArrival = "opening" | "early" | "middle" | "late";

/**
 * A private NPC concept prepared during campaign setup. Planned characters do
 * not enter the player-visible roster or receive a portrait until the DM
 * introduces them through an npcUpdate.
 */
export type PlannedNpc = {
  id: string;
  name: string;
  biography: string;
  traits: string[];
  motive: string;
  disposition: PlannedNpcDisposition;
  role: string;
  arrival: PlannedNpcArrival;
  introductionTrigger: string;
  appearance: string;
  introduced?: boolean;
  introducedAt?: string;
};

export type SuggestedAction = {
  title: string;
  prompt: string;
};

/**
 * One player's locked-in choice during an exploration round (simultaneous
 * lock-in). Cleared when the round resolves.
 */
export type PendingAction = {
  action: string;
  display?: string;
  actionId?: string;
  /** Spoken aloud rather than done: shown as a speech bubble. */
  say?: boolean;
  /** Set when the player opted into a shared "together" action (its index). */
  partyActionId?: string;
  /** An ordinary move in a fight, which the app settles on its own. */
  fight?: FightMove;
  lockedAt: string;
};

/**
 * Turn state for the two-mode turn system (#1):
 *   exploration – simultaneous lock-in: everyone picks, then one combined
 *                 resolution. No per-player freeze; controllers say "waiting".
 *   combat      – sequential initiative: activeId acts, resolves, next, then
 *                 the enemies act, then loop. Others are locked to "not your turn".
 */
export type TurnState = {
  mode: "exploration" | "combat";
  /** Combat only: initiative order of player ids. */
  order?: string[];
  /** Combat only: whose turn it is now (a player id), or "enemies" for the NPC phase. */
  activeId?: string;
  /** The actor's result is saved. Pass initiative exactly once when play resumes. */
  advancePending?: boolean;
  /** Combat only: 1-based round counter. */
  round?: number;
  /** ISO deadline for the current turn/round; past it, idle/absent actors are skipped. */
  deadlineAt?: string;
  /** Combat only: the app knows every foe's numbers and runs the fight; `order` then holds heroes and foes together. */
  classic?: boolean;
  /** Who is on the other side. */
  foes?: string[];
  /** What everybody threw for initiative. */
  rolls?: Record<string, number>;
  /** The throws have been shown. */
  announced?: boolean;
  /** What happened since the storyteller last spoke, in plain words. */
  log?: string[];
  /** The storyteller owes the table this round, or how the fight ended. */
  telling?: "round" | "end";
  /** Who is braced until their next turn. */
  braced?: string[];
  /** Who has help with their next attack. */
  aided?: string[];
  /** Who already acted out of turn, and so misses their next one. */
  jumped?: string[];
  /** Full D&D only: what the active hero has already used this turn. `extra` is a second action still to come. */
  spent?: { quick?: boolean; slot?: boolean; extra?: boolean };
};

/** A physical object present in a location (loot, cover prop, interactable). */
export type SceneObject = {
  name: string;
  note?: string;
  /** True when a player can pick this up into their inventory. */
  takeable?: boolean;
  /** Broad role; use "other" plus traits/state for unusual things. */
  kind?: "item" | "container" | "interactable" | "obstacle" | "clue" | "furniture" | "other";
  /** Narrative zone containing this object. */
  zoneId?: string;
  /** Flexible capabilities such as locked, readable, blocks-sight, or flammable. */
  traits?: string[];
  /** Small persistent facts such as locked=true, charges=2, or contents="medkit". */
  state?: Record<string, string | number | boolean>;
};

export type LocationZone = {
  id: string;
  name: string;
  description?: string;
  /** Zones reachable in one normal move. */
  adjacentZoneIds: string[];
};

export type LocationConnection = {
  destinationId: string;
  label?: string;
  /** Approximate journey cost, e.g. "1 turn", "5 minutes", or "several hours". */
  travelTime?: string;
  /** Whether ordinary voices carry between the locations. */
  communication?: "open" | "shouting" | "blocked";
};

/**
 * A tracked place in the world (Tier 1 grounding + Tier 2 split-party). Holds
 * the authoritative contents of the scene so the DM can't fabricate items/cover
 * and so multiple environments persist at once. Each location also carries its
 * own backdrop, ambience, and per-group turn state (the party can split).
 */
export type Location = {
  id: string;
  name: string;
  description?: string;
  /** What is physically here — the ONLY items/props that exist in this scene. */
  objects: SceneObject[];
  /** Named cover / terrain features usable in combat. */
  cover: string[];
  /** Where the party can go from here. */
  exits: string[];
  /** Narrative combat/exploration positions within this place. */
  zones?: LocationZone[];
  /** Structured links to other tracked locations. */
  connections?: LocationConnection[];
  hazards?: string[];
  /** Backdrop image id (from campaign.images) that depicts this place. */
  imageId?: string;
  /** Scene text the backdrop depicts (per-location analog of backdropScene). */
  backdropScene?: string;
  ambience?: Ambience;
  setting?: SceneSetting;
  /** Per-location turn state + exploration lock-ins for the group present here. */
  turnState?: TurnState;
  pendingActions?: Record<string, PendingAction>;
  /** Shared choices offered to the group here. */
  partyActions?: SuggestedAction[];
  /** How things stood here when the story last left. */
  lastSeen?: string;
  /** When this group's story last moved on. The longest waiting group goes next. */
  lastBeatAt?: string;
  createdAt: string;
};

export type MessageSegment = {
  speaker: "narrator" | "npc" | "system" | "player";
  name?: string;
  content: string;
};

/**
 * Server-judged d20 result spectrum. Not binary — margin vs DC matters.
 *   critical-success  – natural 20
 *   strong-success    – beat DC by 5+
 *   success           – meet/beat DC by 0–4
 *   partial-success   - within the declared window (default 2), below DC
 *   failure           - miss by 1-4 outside the window
 *   hard-failure      – miss by 5+
 *   critical-failure  – natural 1
 */
export type DiceOutcome =
  | "critical-success"
  | "strong-success"
  | "success"
  | "partial-success"
  | "failure"
  | "hard-failure"
  | "critical-failure";

export type DiceEvent = {
  notation: string;
  reason: string;
  rolls: number[];
  modifier: number;
  total: number;
  d20Mode?: "normal" | "advantage" | "disadvantage";
  /** Difficulty class the check was judged against (server-side). */
  dc?: number;
  /** How far the total sits from the DC (total - dc). Positive = over. */
  margin?: number;
  /** Server-judged result of the check — the narrator cannot fudge this. */
  outcome?: DiceOutcome;
  /** True when this roll is for an NPC/enemy (not a player). */
  isNpc?: boolean;
};

export type SeatOutcome = "success" | "partial" | "failure";

/** A hero's latest declared move, shown on their seat on the TV and answered on their phone. */
export type SeatMove = {
  text: string;
  say?: boolean;
  at: string;
  outcome?: SeatOutcome;
  /** A few words stamped on the seat once the story reaches this hero. */
  note?: string;
  /** One or two sentences for this player's own phone. */
  detail?: string;
  /** True once the storyteller has answered this move. */
  told?: boolean;
};

/** An effect or sound that lands on a word. `at` counts letters from the start, without spaces and markdown. */
export type StageMark = { at: number; visual?: StageEffectKind; cue?: SfxCue };
/** Something that really happened to someone, taken from the game and not from the prose. */
export type StageFact = {
  kind: "hit" | "miss" | "heal" | "down" | "rise";
  /** A hero or a character. */
  id: string;
  at: number;
  /** How big a part of their health it was, 0 to 1. */
  share: number;
  /** Their health before it, so a bar does not drop before the blow lands. */
  from?: number;
};

export type DisplayEvent = {
  /** Optional validated voice-role boundaries; visible content remains unchanged. */
  speechParts?: Array<{ role: "narrator" | "character"; text: string; speaker?: string }>;
  id: string;
  type: "narration" | "dialogue" | "playerAction" | "dice" | "scene" | "system";
  speaker?: string;
  playerId?: string;
  content?: string;
  /** Player ids this passage is about; their seats rise while it plays. */
  about?: string[];
  /** Where this happens, so the TV can cut there when it plays. */
  locationId?: string;
  /** Voice clips for this passage. */
  ttsBatchId?: string;
  /** A player's own words handed back. Shown on their seat, never performed. */
  echo?: boolean;
  /** A line of a fight: shown briskly, never voiced. */
  quick?: boolean;
  dice?: DiceEvent;
  itemUsed?: string;
  abilityUsed?: string;
  /**
   * A cinematic effect LINKED to this beat: it fires the moment this beat is
   * performed on the TV (not at turn start), so a spell discharge, thunderclap,
   * or heartbeat lands exactly on the line that earns it. Unlinked effects (fired
   * immediately) still travel via campaign.effects.
   */
  effect?: BeatEffect;
  /** Effects that land on a word inside this passage. */
  marks?: StageMark[];
  /** What this passage does to people, so the stage can show it. */
  facts?: StageFact[];
  createdAt: string;
};

export type ChatMessage = {
  id: string;
  role: Role;
  name?: string;
  content: string;
  segments?: MessageSegment[];
  createdAt: string;
};

/**
 * Mood palette the DM can set with the set_ambience tool. The host TV maps
 * each mood to a particle palette, fog density, color grade, and music bias.
 * "outro" is reserved for the closing credits after the campaign ends.
 */
export type AmbienceMood =
  | "calm"
  | "tense"
  | "adrenaline"
  | "battle"
  | "boss"
  | "mystery"
  | "dread"
  | "triumph"
  | "wonder"
  | "somber"
  | "outro";

export type AmbienceSound = (typeof import("./stageCatalog").AMBIENCE_SOUNDS)[number];
export type AmbienceAcoustic = (typeof import("./stageCatalog").AMBIENCE_ACOUSTICS)[number];

export type Ambience = {
  mood: AmbienceMood;
  /** 0..1 — how strongly the TV leans into the mood (particles, grade, pulse). */
  intensity: number;
  /** Optional flavor note, e.g. "rain hammers the tin roof". */
  note?: string;
  /** Optional long environmental beds selected by the DM. Empty/omitted = infer from scene text. */
  sounds?: AmbienceSound[];
  /** Acoustic treatment applied to the environmental beds. */
  acoustics?: AmbienceAcoustic[];
  /** DM-set weather over the light mood baseline. Omitted/empty = baseline only. */
  visuals?: AmbienceVisual[];
  updatedAt: string;
};

/** What is above a scene: sky, a roof, rock or water. */
export type SceneSetting = "outdoors" | "indoors" | "underground" | "underwater";
export type StageEffectKind = (typeof import("./stageCatalog").EFFECT_KINDS)[number];
export type AmbienceVisual = (typeof import("./stageCatalog").AMBIENCE_VISUALS)[number];
export type SfxCue = (typeof import("./stageCatalog").SFX_CUES)[number];

/** Cinematic effect queued by the DM via trigger_effect. Supports repeats. */
export type StageEffect = {
  id: string;
  /** Optional linked visual. Omitted for sound-only events. */
  kind?: StageEffectKind;
  /** One or more simultaneous one-shot cues. Missing files simply stay silent. */
  cues?: SfxCue[];
  /** 0..1 strength. */
  strength: number;
  /** How many times to fire (default 1). */
  repeat?: number;
  /** Delay in ms between repeats (default 0). */
  delayMs?: number;
  createdAt: string;
};

/**
 * A stage effect attached to a single story beat (DisplayEvent.effect). Same
 * knobs as StageEffect but without id/createdAt — it fires when the beat plays,
 * not the moment it lands in state.
 */
export type BeatEffect = {
  /** Optional synchronized visual enhancement. */
  visual?: StageEffectKind;
  /** One or more sounds fired when this beat begins performing. */
  cues?: SfxCue[];
  /** 0..1 strength. Default 0.6. */
  strength?: number;
  /** How many times to fire (1-12). Default 1. */
  repeat?: number;
  /** Delay in ms between repeats (0-10000). Default 0. */
  delayMs?: number;
};

export type SceneImage = {
  id: string;
  url: string;
  prompt: string;
  createdAt: string;
};

export type PortraitImage = {
  id: string;
  url: string;
  prompt: string;
  characterName: string;
  createdAt: string;
};

/** One line of the outro's stats board, e.g. { label: "Dragons Slain", value: "1" }. */
export type EndingStat = {
  label: string;
  value: string;
};

/**
 * One hero's credit line on the outro reel. The DM fills these so the credits
 * read like a film's cast crawl — each player gets an epithet, a fate/what they
 * did, and optional personal tallies. Matched back to a live Player by id or
 * name so the outro can also show their real final HP/portrait.
 */
export type EndingCastMember = {
  /** Player id (preferred) to match a live Player. */
  playerId?: string;
  /** Character or player name — a fallback match when no id is given. */
  name?: string;
  /** Epithet / title earned, e.g. "The Salt-Blind Prophet". */
  title?: string;
  /** A specific choice this player made at the table. */
  deed?: string;
  /** Where the closing scene left the character. */
  fate?: string;
  /** Optional personal tallies for their credit card (deeds, kills, lies). */
  stats?: EndingStat[];
};

/** Snapshot shown on the TV outro cinematic after the campaign ends. */
export type CampaignEnding = {
  kind: EndingKind;
  /** Short title, e.g. "The Fat Man Falls" or "Veridia Burns". */
  title: string;
  /** 1–3 sentence epilogue. */
  summary: string;
  /**
   * One line on what became of the WORLD, not the party — the outro's finale
   * shows the campaign's landscape meeting its fate, and this is the caption
   * under it. Without it the reel falls back to a generic line per kind
   * ("The world they fought for still stands."), which is true of every saga
   * and therefore about none of them.
   */
  worldFate?: string;
  /** The lasting consequence of a party choice, even on defeat. */
  legacy?: string;
  /** A short closing line held on the final frame. */
  epitaph?: string;
  /** When the ending was sealed. */
  endedAt: string;
  /** Optional highlight lines for the credits (key moments, final fates). */
  highlights?: string[];
  /** Optional campaign statistics for the outro's stats board. */
  stats?: EndingStat[];
  /** Optional per-player credit lines for the outro's cast reel. */
  cast?: EndingCastMember[];
};

export type Campaign = {
  /** Recent accepted controller requests, including app-resolved combat moves. */
  moveReceipts?: string[];
  /** Recent server-resolved strikes, keyed by action/turn and strike ID to avoid duplicate damage. */
  attackReceipts?: Array<{ key: string; signature: string; result: Record<string, unknown> }>;
  /** Unfinished and recent work, kept between turns. */
  tasks?: Task[];
  /** Older stretches of the story, each kept as it was first summed up. */
  chronicle?: Chapter[];
  /** Promises, debts and questions the story still owes an answer. */
  threads?: string[];
  id: string;
  title: string;
  joinCode: string;
  /** lobby → active → completed (after win/loss credits). */
  status: "lobby" | "active" | "completed";
  hostStartedAt?: string;
  hostActiveAt?: string;
  partyLeaderId?: string;
  /**
   * The narration provider/model target the host has manually selected for
   * this campaign. An alias resolved server-side by resolveChatTarget() in
   * aqua/client.ts — the campaign JSON stores ONLY the alias, never
   * credentials. Undefined/empty → the default target (CHAT_MODEL/BASE_URL/
   * API_KEY). Set by the `switchModel` party action after a provider failure.
   */
  selectedChatTargetId?: string;
  players: Player[];
  startingStory: string;
  storyCharacters: StoryCharacter[];
  /** Server-private setup plan, persisted outside campaign.json. */
  castPlan?: PlannedNpc[];
  currentScene: string;
  overview: string;
  displayEvents: DisplayEvent[];
  /** Survives the rolling live window, including long runs of table notices. */
  storyStarted?: boolean;
  suggestedActions: SuggestedAction[];
  playerActions: Record<string, SuggestedAction[]>;
  partyActions: SuggestedAction[];
  /**
   * Two-mode turn system (#1). Now stored PER-LOCATION (see `locations`); these
   * top-level fields are kept only for back-compat with old saves and mirror the
   * focused location's live turn state.
   */
  turnState?: TurnState;
  pendingActions?: Record<string, PendingAction>;
  /** Tracked places in the world. Always ≥1 (a default location is synthesized). */
  locations?: Location[];
  /** The location the TV is currently showing (intercut focus for split parties). */
  focusedLocationId?: string;
  /**
   * Split-party scheduler: the ONE location whose group may act right now.
   * The server rotates it round-robin — a location's group locks in, their
   * scene resolves (a full combat round counts as one beat), then the spotlight
   * moves to the next occupied location. Players elsewhere are hard-locked
   * until their scene comes up. Meaningless (and ignored) when the whole party
   * is in one place.
   */
  activeLocationId?: string;
  memory: string;
  images: SceneImage[];
  portraits: PortraitImage[];
  currentImageUrl?: string;
  /** What is above the current scene. Unset means it is worked out from the text. */
  setting?: SceneSetting;
  /** Final physical description, supplied by the main storyteller. */
  sceneDescription?: string;
  directionTurnId?: string;
  musicCueId?: string;
  /** Identity/revision of the artwork request, separate from the image on screen. */
  backdropRequest?: {
    id: string; turnId?: string; scene: string; locationId?: string; description?: string;
    status: "pending" | "ready" | "failed" | "superseded";
    prompt: string; startedAt: string;
  };
  backdropReview?: { scene: string; description: string; imageUrl: string; locationId?: string };
  /**
   * The scene text the current backdrop depicts. The server compares this to
   * currentScene after each turn: when the scene has moved materially and the
   * DM didn't repaint, a scene-director pass reuses or paints a fresh backdrop.
   * (The small RP model reliably forgets the backdrop — this is the guarantee.)
   */
  backdropScene?: string;
  ambience?: Ambience;
  effects?: StageEffect[];
  /** Earliest next attempt for a timed-out group arrival or departure. */
  presenceRetryAt?: number;
  presenceRetry?: { locationId: string; ids: string[] };
  dmStatus?: string;
  dmPhase?: DmPhase;
  /**
   * True while the TV is still typing out/holding this turn's beats. Broadcast
   * by the host so controllers can stay locked past the moment the server
   * finishes generating — narration can take much longer to PLAY than to
   * produce. Stale (old updatedAt) is treated as false so a closed TV can never
   * permanently lock the table.
   */
  presenting?: { active: boolean; updatedAt: number; /** Places with story left to play. */ locationIds?: string[] };
  /** Place the storyteller is writing for. Added for the TV and phones, never saved. */
  telling?: string;
  /** What each hero last did, and how it went, keyed by player id. */
  seatMoves?: Record<string, SeatMove>;
  /**
   * Running summary of everything BEFORE the recent transcript window, kept
   * current by the housekeeping pass (see runHousekeeping in aqua/chat.ts) so
   * the RP model retains long-term continuity without the full transcript
   * ballooning its context every turn. Empty until enough history piles up.
   */
  storySummary?: string;
  /**
   * Housekeeping operational metadata: cooldown, failure budget, and the
   * fingerprint of the last attempted input so unchanged failures aren't
   * retried every turn. Persisted on the campaign so a server restart
   * doesn't reset the suppression.
   */
  housekeeping?: {
    /** Consecutive failed sweeps since the last success. Reset on success. */
    consecutiveFailures: number;
    /** ISO timestamp of the last sweep attempt (success or failure). */
    lastAttemptAt?: string;
    /** ISO timestamp of the last successful sweep. */
    lastSuccessAt?: string;
    /** ISO timestamp of the last FAILED sweep (lastAttemptAt alone can't tell a failure from a success). */
    lastFailureAt?: string;
    /** ISO timestamp until which new sweeps are suppressed (cooldown). */
    cooldownUntil?: string;
    /** Bucketed fingerprint of the input at the last failed attempt — see housekeepingReasons(). */
    lastFailedFingerprint?: string;
    /** Roster and memory size after the last success, so only real growth asks for another sweep. */
    npcCount?: number;
    memoryChars?: number;
    /** Which thresholds triggered the last attempt, e.g. ["messages=61", "npcs=9"]. */
    lastReasons?: string[];
    /** How many stale messages the last attempt was going to fold into the summary. */
    staleCount?: number;
    /** The model the last attempt ran on (FAST_MODEL, or the chat model as fallback). */
    targetModel?: string;
    /** Scrubbed summary of the last failure (no secrets — see scrubLogText). */
    lastError?: string;
    /** Classified provider error code for the last failure, e.g. "unsupported_tools". */
    lastErrorCode?: string;
  };
  /**
   * The last narration failure that exhausted its retries on the selected
   * target, kept on campaign state so the host can SEE it and act on it — the
   * table is deliberately left waiting for a manual model switch or retry
   * rather than silently failing over to another provider. Cleared by the next
   * successful turn. `payload` is what a "Retry failed turn" replays; it never
   * contains provider credentials.
   */
  narrationFailure?: {
    at: string;
    /** The narration target alias the failure happened on ("default" when unset). */
    targetId: string;
    /** HTTP status, when the failure was an HTTP error. */
    status?: number;
    /** Classified code from classifyHttpError, e.g. "unsupported_tools". */
    code?: string;
    /** Scrubbed error summary safe to show the host. */
    message: string;
    /** How many DM tool-steps in the turn had got before it failed. */
    step?: number;
    /**
     * Everything needed to re-issue the exact turn that failed. The player
     * choices themselves are separately restored onto the campaign, but the
     * composed action string is not recoverable from them (an exploration round
     * folds every locked-in choice into one prompt), so it is preserved here.
     * Absent for machine-generated turns (an auto-ending), which a host should
     * not be offered a replay of.
     */
    payload?: {
      playerName: string;
      action: string;
      /** Heroes whose moves the turn answers, and where they are. */
      playerIds?: string[];
      locationId?: string;
    };
  };
  messages: ChatMessage[];
  campaignType?: CampaignType;
  /**
   * Score instrumentation flavor for this campaign (e.g. "fantasy", "scifi",
   * "modern"). Chosen once at campaign start; biases which music shelf plays.
   * Undefined → the neutral mood roots. See lib/campaign/musicTheme.ts.
   */
  musicTheme?: string;
  /** Host override for the score, TV presentation, and controller skin. */
  musicThemeOverride?: string;
  isRandomized?: boolean;
  campaignLength?: "auto" | "short" | "medium" | "long" | "extra_long" | "infinite";
  rulesMode?: "casual" | "full";
  /** Challenge tuning. Default medium. */
  difficulty?: Difficulty;
  /** How often d20 checks fire. Default standard (risk-gated). */
  rollMode?: RollMode;
  /** Filled when the campaign reaches a win/loss/bittersweet close. */
  ending?: CampaignEnding;
  /**
   * The DM's private story plan, mirrored from storyline.md in the campaign's
   * safe storage. High-level chapter arc, the intended ending, where the party
   * is now, and any deviations. Re-read from disk each turn (like questLog) so
   * it stays anchored in context without spending a read_campaign_file call.
   */
  storyline?: string;
  questLog?: string;
  showQuestOnTV?: boolean;
  showQuestOnController?: boolean;
  showPartyInventories?: boolean;
  showPartyAbilities?: boolean;
  /** Whether pointing at a hero on the TV lists their abilities. Unset means yes. */
  showHeroAbilities?: boolean;
  showNpcInventories?: boolean;
  showNpcAbilities?: boolean;
  /**
   * Campaign TTS settings. `ttsEnabled` defaults to true when unset so old
   * saves keep narrating; `ttsVoiceId` is a trimmed provider voice id or
   * undefined (provider default); `ttsVolume` is normalized to 0..1, default 1.
   */
  ttsEnabled?: boolean;
  ttsVoiceId?: string;
  ttsVolume?: number;
  /** Persistent API voice assignments; manual choices override automatic casting. */
  ttsCharacterVoices?: Record<string, { voiceId: string; source: "auto" | "manual"; delivery?: "natural" | "robotic" }>;
  /**
   * Transient in-memory registry pointer to the live TTS clip batch for the
   * current turn (see lib/tts/runtime.ts). NOT durable — batches live only in
   * server memory, so this id is meaningless after a restart and is never
   * written to campaign.json on load normalization.
   */
  ttsBatchId?: string;
  createdAt: string;
  updatedAt: string;
};

export type CampaignSummary = Pick<
  Campaign,
  | "id"
  | "title"
  | "joinCode"
  | "status"
  | "updatedAt"
  | "hostActiveAt"
  | "campaignType"
  | "isRandomized"
  | "campaignLength"
  | "rulesMode"
  | "difficulty"
  | "rollMode"
> & {
  playerCount: number;
  isHostActive?: boolean;
  endingKind?: EndingKind;
};
