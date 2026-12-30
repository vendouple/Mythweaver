"use client";

import { AMBIENCE_LEVELS } from "@/lib/client/sfxLevels";
import { loadAmbienceManifest } from "@/lib/client/audio";
import type { AmbienceAcoustic, AmbienceSound } from "@/lib/campaign/types";

type AmbienceState = {
  categories: string[];
  acoustics: AmbienceAcoustic[];
  muted: boolean;
  volume: number;
};

type AmbienceOptions = {
  sounds?: AmbienceSound[];
  acoustics?: AmbienceAcoustic[];
};

type ActiveLayer = {
  element: HTMLAudioElement;
  filter?: BiquadFilterNode;
  dry?: GainNode;
  wet?: GainNode;
  convolver?: ConvolverNode;
};

type CategoryRule = {
  category: string;
  pattern: RegExp;
  group: "weather" | "place" | "detail";
};

const CATEGORY_RULES: CategoryRule[] = [
  { category: "graveyard", pattern: /\b(graveyard|cemetery|churchyard|burial ground)\b/i, group: "place" },
  { category: "airship", pattern: /\b(airship|dirigible|zeppelin)\b/i, group: "place" },
  { category: "aircraft", pattern: /\b(aircraft|airplane|aeroplane|biplane|helicopter|cockpit)\b/i, group: "place" },
  { category: "derelict", pattern: /\b(derelict|abandoned (?:ship|station|vessel)|ghost ship)\b/i, group: "place" },
  { category: "alien-world", pattern: /\b(alien (?:world|planet|jungle|wilderness)|exoplanet)\b/i, group: "place" },
  { category: "ship-deck", pattern: /\b(ship deck|on deck|crow.s nest|sailing ship|galleon)\b/i, group: "place" },
  { category: "server-room", pattern: /\b(server room|data cent(?:er|re)|mainframe)\b/i, group: "place" },
  { category: "command-center", pattern: /\b(command cent(?:er|re)|control room|war room|operations room|mission control)\b/i, group: "place" },
  { category: "bunker", pattern: /\b(bunker|fallout shelter|bomb shelter)\b/i, group: "place" },
  { category: "sewer", pattern: /\b(sewers?|storm drain)\b/i, group: "place" },
  { category: "mine", pattern: /\b(mine ?shaft|mineshaft|mine tunnels?|abandoned mine|coal mine|silver mine|gold mine)\b/i, group: "place" },
  { category: "volcano", pattern: /\b(volcano|volcanic|lava|magma)\b/i, group: "place" },
  { category: "glacier", pattern: /\b(glacier|ice cave|ice cavern|ice shelf)\b/i, group: "place" },
  { category: "clockwork", pattern: /\b(clock ?tower|clockwork)\b/i, group: "place" },
  { category: "forge", pattern: /\b(the forge|blacksmith|smithy)\b/i, group: "place" },
  { category: "mansion", pattern: /\b(mansion|manor|country house)\b/i, group: "place" },
  { category: "fey", pattern: /\b(fey|feywild|fairy (?:glade|ring|court)|enchanted (?:glade|grove|forest))\b/i, group: "place" },
  { category: "neon-street", pattern: /\b(neon (?:street|alley|district|city)|megacity|arcology)\b/i, group: "place" },
  { category: "rooftop", pattern: /\b(rooftops?)\b/i, group: "place" },
  { category: "jungle", pattern: /\b(jungle|rainforest)\b/i, group: "place" },
  { category: "market", pattern: /\b(marketplace|market square|bazaar|street market)\b/i, group: "place" },
  { category: "farm", pattern: /\b(farm|farmyard|farmstead|barnyard)\b/i, group: "place" },
  { category: "garden", pattern: /\b(zen garden|temple garden|palace garden|walled garden|tea garden)\b/i, group: "place" },
  { category: "kitchen", pattern: /\b(kitchen)\b/i, group: "place" },
  { category: "arena", pattern: /\b(gladiators?|coliseum|colosseum|arena (?:floor|sands?|crowd))\b/i, group: "place" },
  { category: "mountain", pattern: /\b(mountainside|mountain (?:pass|peak|path|trail))\b/i, group: "place" },
  { category: "ruins", pattern: /\b(ruins|ruined (?:temple|city|tower|castle))\b/i, group: "place" },
  { category: "meadow", pattern: /\b(meadow|grassland|prairie)\b/i, group: "place" },
  { category: "camp", pattern: /\b(campsite|campfire|encampment|make camp)\b/i, group: "place" },
  { category: "car", pattern: /\b(inside the car|back ?seat|passenger seat|behind the wheel)\b/i, group: "place" },
  { category: "library", pattern: /\b(library|archives|reading room)\b/i, group: "place" },
  { category: "cafe", pattern: /\b(cafe|coffee shop|tearoom)\b/i, group: "place" },
  { category: "train", pattern: /\b(train|railway|railcar|subway)\b/i, group: "place" },
  { category: "harbor", pattern: /\b(harbor|harbour|dockside|wharf|marina)\b/i, group: "place" },
  { category: "temple", pattern: /\b(temple|shrine|monastery|cathedral)\b/i, group: "place" },
  { category: "hospital", pattern: /\b(hospital|clinic|infirmary)\b/i, group: "place" },
  { category: "storm", pattern: /\b(thunder|lightning|tempest|storm)\b/i, group: "weather" },
  { category: "rain-indoors", pattern: /\b(rain (?:on|against|at|drums on|drumming on|taps|lashes) (?:the )?(?:roof|windows?|glass|shutters|panes?|skylight))\b/i, group: "weather" },
  { category: "rain", pattern: /\b(rain|rainy|downpour|drizzle|monsoon)\b/i, group: "weather" },
  { category: "wind", pattern: /\b(wind|windy|gale|blizzard|snowstorm|howling)\b/i, group: "weather" },
  { category: "snow", pattern: /\b(snow|snowfall|tundra|frozen|ice field)\b/i, group: "weather" },
  { category: "ocean", pattern: /\b(ocean|sea|beach|shore|coast|waves|ship deck|sailing)\b/i, group: "place" },
  { category: "water", pattern: /\b(river|stream|waterfall|sewer|canal|fountain|underground lake)\b/i, group: "detail" },
  { category: "forest", pattern: /\b(forest|woods|woodland|grove|jungle|rainforest)\b/i, group: "place" },
  { category: "swamp", pattern: /\b(swamp|marsh|bog|wetland|mangrove)\b/i, group: "place" },
  { category: "desert", pattern: /\b(desert|dunes|sandstorm|badlands|arid)\b/i, group: "place" },
  { category: "night", pattern: /\b(night (?:air|sky)|under the stars|starlit|midnight)\b/i, group: "detail" },
  { category: "insects", pattern: /\b(crickets|cicadas|insects|mosquitoes|flies|night bugs)\b/i, group: "detail" },
  { category: "birds", pattern: /\b(birds|birdsong|aviary|seagulls|crows|ravens)\b/i, group: "detail" },
  { category: "cave", pattern: /\b(cave|cavern|grotto|underground chamber|mine shaft)\b/i, group: "place" },
  { category: "dungeon", pattern: /\b(dungeon|crypt|catacomb|tomb|prison|cellblock)\b/i, group: "place" },
  { category: "tavern", pattern: /\b(tavern|inn|alehouse|pub|feast hall)\b/i, group: "place" },
  { category: "village", pattern: /\b(village|medieval town|market square|farmstead|hamlet)\b/i, group: "place" },
  { category: "castle", pattern: /\b(castle|palace|throne room|great hall|fortress|keep)\b/i, group: "place" },
  { category: "city", pattern: /\b(city|street|alley|downtown|urban|neon|metropolis)\b/i, group: "place" },
  { category: "traffic", pattern: /\b(traffic|highway|cars|vehicles|intersection|roadway)\b/i, group: "detail" },
  { category: "crowd", pattern: /\b(crowd|market|bazaar|festival|arena|stadium|busy station)\b/i, group: "detail" },
  { category: "office", pattern: /\b(office|corporate|cubicle|conference room|workplace)\b/i, group: "place" },
  { category: "industrial", pattern: /\b(factory|warehouse|industrial|foundry|refinery|plant|workshop)\b/i, group: "place" },
  { category: "machinery", pattern: /\b(machine|machinery|generator|turbine|hydraulics|gears|conveyor|engine room)\b/i, group: "detail" },
  { category: "electrical", pattern: /\b(electric|electrical|electronics|server|computer|monitor|neon|transformer|substation|reactor)\b/i, group: "detail" },
  { category: "ventilation", pattern: /\b(vent|vents|ventilation|fan|fans|hvac|air duct|cooling system)\b/i, group: "detail" },
  { category: "laboratory", pattern: /\b(lab|laboratory|research facility|clean room|medical bay)\b/i, group: "place" },
  { category: "spaceship", pattern: /\b(spaceship|starship|space station|bridge|airlock|cargo bay|orbital|spacecraft)\b/i, group: "place" },
  { category: "western-town", pattern: /\b(saloon|frontier town|wild west|dusty street|ranch|stable)\b/i, group: "place" },
  { category: "wasteland", pattern: /\b(wasteland|post-apocalyptic|post apocalyptic|ruins|bunker|fallout|scrapyard)\b/i, group: "place" },
  { category: "battlefield", pattern: /\b(battlefield|war zone|trenches|artillery|gunfire|siege)\b/i, group: "place" },
  { category: "fire", pattern: /\b(fire|flames|campfire|bonfire|hearth|burning|inferno)\b/i, group: "detail" },
  { category: "supernatural", pattern: /\b(haunted|ghost|spirit|spectral|occult|ritual|portal|eldritch|cursed)\b/i, group: "detail" },
  { category: "underwater", pattern: /\b(underwater|submerged|beneath the waves|deep sea|ocean floor|scuba|diving bell)\b/i, group: "place" }
];

/** What to play when a bed the DM asked for has no recording yet. */
export const AMBIENCE_STAND_INS: Partial<Record<AmbienceSound, AmbienceSound>> = {
  "rain-indoors": "rain", night: "forest", "ship-deck": "ocean", sewer: "water", jungle: "forest",
  meadow: "forest", mountain: "wind", glacier: "snow", volcano: "fire", camp: "fire",
  mine: "cave", ruins: "wind", graveyard: "wind", fey: "forest", market: "village",
  mansion: "castle", forge: "fire", farm: "village", kitchen: "fire", garden: "water",
  arena: "battlefield", rooftop: "city", car: "city", aircraft: "machinery", bunker: "industrial",
  "command-center": "laboratory", clockwork: "machinery", "server-room": "laboratory", airship: "wind", derelict: "spaceship",
  "alien-world": "desert", "neon-street": "city",
};

const AMBIENCE_VOLUME_KEY = "mythweaver-ambience-volume";
const BASE_VOLUME = 0.22;
const FADE_MS = 1800;
const MAX_LAYERS = 2;

let userVolume = 0.65;
if (typeof window !== "undefined") {
  const parsed = parseFloat(window.localStorage.getItem(AMBIENCE_VOLUME_KEY) || "");
  if (Number.isFinite(parsed)) userVolume = Math.min(1, Math.max(0, parsed));
}

const state: AmbienceState = { categories: [], acoustics: [], muted: false, volume: userVolume };
const listeners = new Set<(next: AmbienceState) => void>();
const active = new Map<string, ActiveLayer>();
/** Beds currently playing as a one-shot stage accent (see ambienceAccent). */
const accents = new Map<string, { element: HTMLAudioElement; timer?: ReturnType<typeof setTimeout>; strength: number }>();
const fades = new Map<HTMLAudioElement, ReturnType<typeof setInterval>>();
const retiring = new Set<HTMLAudioElement>();
let accentGeneration = 0;
let desiredText = "";
let desiredOptions: AmbienceOptions = {};
let changeToken = 0;
let context: AudioContext | null = null;
/** How much of the surroundings an effect leaves standing. */
let hushed = 1;
let hushTimer: ReturnType<typeof setTimeout> | undefined;

function notify() {
  for (const listener of listeners) listener({ ...state, categories: [...state.categories], acoustics: [...state.acoustics] });
}

function targetVolume(layerCount = Math.max(active.size, 1)) {
  if (state.muted) return 0;
  return BASE_VOLUME * userVolume * hushed / Math.sqrt(layerCount);
}

/** An effect's own weather is over in seconds, so it may stand out from the surroundings and the music. */
const accentVolume = (strength: number) => Math.min(1, targetVolume() * 1.8 * strength);

function fade(element: HTMLAudioElement, from: number, to: number, onDone?: () => void) {
  clearInterval(fades.get(element));
  const started = performance.now();
  const timer = setInterval(() => {
    const progress = Math.min((performance.now() - started) / FADE_MS, 1);
    element.volume = Math.max(0, Math.min(1, from + (to - from) * progress));
    if (progress < 1) return;
    clearInterval(timer);
    fades.delete(element);
    onDone?.();
  }, 80);
  fades.set(element, timer);
}

function audioContext() {
  if (!context) context = new AudioContext();
  return context;
}

export function acousticProfile(acoustics: AmbienceAcoustic[]) {
  let cutoff = 20000;
  if (acoustics.includes("distant")) cutoff = Math.min(cutoff, 4200);
  if (acoustics.includes("muffled")) cutoff = Math.min(cutoff, 1500);
  if (acoustics.includes("underwater")) cutoff = Math.min(cutoff, 650);
  const space = acoustics.find((item) => item === "small-room" || item === "indoors" || item === "large-hall" || item === "cave");
  if (space === "small-room" || space === "indoors") return { cutoff, reverb: 0.18, duration: 0.45, decay: 2.2 };
  if (space === "large-hall") return { cutoff, reverb: 0.34, duration: 1.8, decay: 2.8 };
  if (space === "cave") return { cutoff, reverb: 0.44, duration: 2.8, decay: 3.6 };
  return { cutoff, reverb: acoustics.includes("underwater") ? 0.12 : 0, duration: 0.7, decay: 2.4 };
}

export function impulse(contextValue: AudioContext, duration: number, decay: number) {
  const length = Math.max(1, Math.floor(contextValue.sampleRate * duration));
  const buffer = contextValue.createBuffer(2, length, contextValue.sampleRate);
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let index = 0; index < length; index += 1) {
      data[index] = (Math.random() * 2 - 1) * Math.pow(1 - index / length, decay);
    }
  }
  return buffer;
}

/** Long recordings open with a slow fade, so they start somewhere after it. It also sounds less the same each time. */
function skipOpening(element: HTMLAudioElement) {
  element.onloadedmetadata = () => {
    element.onloadedmetadata = null;
    if (element.duration > 300) element.currentTime = 40 + Math.random() * 80;
  };
}

function routeLayer(element: HTMLAudioElement, acoustics: AmbienceAcoustic[]): ActiveLayer {
  try {
    const contextValue = audioContext();
    const source = contextValue.createMediaElementSource(element);
    const filter = contextValue.createBiquadFilter();
    const dry = contextValue.createGain();
    const wet = contextValue.createGain();
    const convolver = contextValue.createConvolver();
    const profile = acousticProfile(acoustics);
    filter.type = "lowpass";
    filter.frequency.value = profile.cutoff;
    dry.gain.value = 1 - profile.reverb * 0.35;
    wet.gain.value = profile.reverb;
    convolver.buffer = impulse(contextValue, profile.duration, profile.decay);
    // An element cannot play louder than its file, so quiet recordings are lifted here.
    const lift = contextValue.createGain(), file = decodeURIComponent(element.src.split("/").pop() || "").replace(/\.\w+$/, "").toLowerCase();
    lift.gain.value = 10 ** ((AMBIENCE_LEVELS[file] ?? 0) / 20);
    source.connect(lift).connect(filter);
    filter.connect(dry).connect(contextValue.destination);
    filter.connect(convolver).connect(wet).connect(contextValue.destination);
    return { element, filter, dry, wet, convolver };
  } catch {
    return { element };
  }
}

function applyAcoustics(layer: ActiveLayer, acoustics: AmbienceAcoustic[]) {
  if (!layer.filter || !layer.dry || !layer.wet || !layer.convolver || !context) return;
  const profile = acousticProfile(acoustics);
  layer.filter.frequency.setTargetAtTime(profile.cutoff, context.currentTime, 0.12);
  layer.dry.gain.setTargetAtTime(1 - profile.reverb * 0.35, context.currentTime, 0.12);
  layer.wet.gain.setTargetAtTime(profile.reverb, context.currentTime, 0.12);
  layer.convolver.buffer = impulse(context, profile.duration, profile.decay);
}

export function chooseCategories(text: string, available: Record<string, string[]>): string[] {
  const found: string[] = [];
  const usedGroups = new Set<CategoryRule["group"]>();
  for (const rule of CATEGORY_RULES) {
    if (!available[rule.category]?.length || !rule.pattern.test(text)) continue;
    if (usedGroups.has(rule.group)) continue;
    found.push(rule.category);
    usedGroups.add(rule.group);
    if (found.length >= MAX_LAYERS) break;
  }
  return found;
}

/** The beds that were asked for, each swapped for its stand-in while it has no recording. */
export function resolveBeds(sounds: AmbienceSound[], available: Record<string, string[]>): string[] {
  const beds = sounds.filter((sound) => sound !== "none").map((sound) => available[sound]?.length ? sound : AMBIENCE_STAND_INS[sound]);
  return [...new Set(beds)].filter((bed): bed is AmbienceSound => !!bed && !!available[bed]?.length).slice(0, MAX_LAYERS);
}

function randomTrack(tracks: string[]) {
  return tracks[Math.floor(Math.random() * tracks.length)];
}

async function applyScene(text: string, options: AmbienceOptions) {
  const token = ++changeToken;
  const library = await loadAmbienceManifest();
  if (token !== changeToken || text !== desiredText) return;
  const explicitSounds = options.sounds;
  const categories = explicitSounds?.includes("none")
    ? []
    : explicitSounds?.length
      ? resolveBeds(explicitSounds, library)
      : chooseCategories(text, library);
  const acoustics = options.acoustics || [];
  const wanted = new Set(categories);

  for (const [category, layer] of active) {
    if (wanted.has(category)) continue;
    active.delete(category);
    const element = layer.element;
    retiring.add(element);
    fade(element, element.volume, 0, () => {
      element.pause();
      element.removeAttribute("src");
      element.load();
      retiring.delete(element);
    });
  }

  const volume = targetVolume(categories.length);
  for (const layer of active.values()) {
    applyAcoustics(layer, acoustics);
    fade(layer.element, layer.element.volume, volume);
  }
  for (const category of categories) {
    if (active.has(category)) continue;
    const element = new Audio(randomTrack(library[category]));
    element.loop = true;
    element.preload = "auto";
    element.volume = 0;
    skipOpening(element);
    active.set(category, routeLayer(element, acoustics));
    element.play().then(() => {
      if (active.get(category)?.element === element) fade(element, element.volume, targetVolume());
    }).catch(() => undefined);
  }

  state.categories = categories;
  state.acoustics = acoustics;
  notify();
}

/** Select up to two compatible environmental beds from free-form scene text. */
export function ambienceSetScene(text: string, options: AmbienceOptions = {}) {
  const normalized = text.trim();
  if (normalized === desiredText && JSON.stringify(options) === JSON.stringify(desiredOptions)) return;
  desiredText = normalized;
  desiredOptions = options;
  applyScene(normalized, options).catch(() => undefined);
}

/**
 * Swell a matching environmental bed for one stage effect, then fade it out.
 *
 * The visual-only stage effects (rain, snow, fog, embers) used to be silent —
 * the DM could start a downpour on screen and the room stayed dry. This layers
 * the real environment recording underneath the visual for as long as the
 * effect lasts, then takes it away, WITHOUT disturbing the scene's standing
 * beds: it runs its own element outside the `applyScene` reconciler, so the
 * accent can't be reclaimed or cancelled by the next scene change.
 *
 * If the bed is already playing as a standing layer, this does nothing — the
 * room already sounds right and doubling it would just get loud.
 */
export async function ambienceAccent(sound: AmbienceSound, holdMs = 6000, strength = 1) {
  if (sound === "none" || state.muted || userVolume <= 0) return;
  if (active.has(sound)) return;
  if (accents.has(sound)) return;
  const generation = accentGeneration;
  try {
    const library = await loadAmbienceManifest();
    if (generation !== accentGeneration || state.muted || active.has(sound) || accents.has(sound)) return;
    const tracks = library[sound];
    if (!tracks?.length) return;
    const element = new Audio(randomTrack(tracks));
    element.loop = true;
    element.preload = "auto";
    element.volume = 0;
    const accent: { element: HTMLAudioElement; timer?: ReturnType<typeof setTimeout>; strength: number } = {
      element, strength: Math.max(0.2, Math.min(1, strength))
    };
    accents.set(sound, accent);
    skipOpening(element);
    routeLayer(element, state.acoustics);
    if (context?.state === "suspended") context.resume().catch(() => undefined);
    await element.play().catch(() => undefined);
    if (accents.get(sound) !== accent) return;
    const peak = accentVolume(accent.strength);
    fade(element, 0, peak);
    accent.timer = setTimeout(() => {
      accents.delete(sound);
      retiring.add(element);
      fade(element, element.volume, 0, () => {
        element.pause();
        element.removeAttribute("src");
        element.load();
        retiring.delete(element);
      });
    }, Math.max(500, holdMs));
  } catch {
    accents.delete(sound);
  }
}

/** Steps back to `left` of the surroundings for a moment, then returns. */
export function ambienceHush(ms: number, left: number) {
  const settle = () => { for (const layer of active.values()) fade(layer.element, layer.element.volume, targetVolume()); };
  clearTimeout(hushTimer);
  hushed = left;
  settle();
  hushTimer = setTimeout(() => { hushed = 1; settle(); }, ms);
}

export function ambienceSetVolume(next: number) {
  userVolume = Math.min(1, Math.max(0, next));
  state.volume = userVolume;
  if (typeof window !== "undefined") window.localStorage.setItem(AMBIENCE_VOLUME_KEY, String(userVolume));
  const volume = targetVolume();
  for (const layer of active.values()) {
    clearInterval(fades.get(layer.element));
    fades.delete(layer.element);
    layer.element.volume = volume;
  }
  for (const accent of accents.values()) {
    clearInterval(fades.get(accent.element));
    fades.delete(accent.element);
    accent.element.volume = accentVolume(accent.strength);
  }
  for (const element of retiring) {
    clearInterval(fades.get(element));
    fades.delete(element);
    element.pause();
    element.removeAttribute("src");
    element.load();
  }
  retiring.clear();
  notify();
}

export function ambienceGetVolume() {
  return userVolume;
}

export function ambienceSetMuted(muted: boolean) {
  state.muted = muted;
  ambienceSetVolume(userVolume);
}

export function subscribeAmbience(listener: (next: AmbienceState) => void) {
  listeners.add(listener);
  listener({ ...state, categories: [...state.categories], acoustics: [...state.acoustics] });
  return () => {
    listeners.delete(listener);
  };
}

export function ambienceResume() {
  context?.resume().catch(() => undefined);
  for (const layer of active.values()) layer.element.play().catch(() => undefined);
}

export function ambienceStop() {
  changeToken += 1;
  accentGeneration += 1;
  clearTimeout(hushTimer);
  hushed = 1;
  desiredText = "";
  desiredOptions = {};
  for (const timer of fades.values()) clearInterval(timer);
  fades.clear();
  for (const accent of accents.values()) clearTimeout(accent.timer);
  const elements = new Set([...retiring, ...Array.from(active.values(), (layer) => layer.element), ...Array.from(accents.values(), (accent) => accent.element)]);
  for (const element of elements) {
    element.pause();
    element.removeAttribute("src");
    element.load();
  }
  active.clear();
  retiring.clear();
  accents.clear();
  state.categories = [];
  state.acoustics = [];
  notify();
}
