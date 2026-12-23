import * as THREE from "three/webgpu";
import type { AmbienceMood, AmbienceVisual, SceneSetting, StageEffectKind } from "@/lib/campaign/types";
import type { Air } from "./genres";
import { approach, clamp01, mix, smooth } from "./util";

/**
 * The light and weather of a game in progress. The storyteller asks for a
 * mood, how strongly, and weather to go with it; this works out what that
 * means for the sky, the land and the camera, and moves there gently.
 */
export type Weather = Exclude<AmbienceVisual, "none">;
export type Wish = {
  mood: AmbienceMood; intensity: number; visuals?: readonly AmbienceVisual[];
  /** Address of the painting that the weather plays over. Its colours light the weather. */
  painting?: string;
  /** What is above the scene. Unset is the open sky. */
  setting?: SceneSetting;
};
/** How much of each weather reaches a place that has no open sky. */
const SHELTER: Partial<Record<SceneSetting, Partial<Record<Weather, number>>>> = {
  indoors: { rain: 0, snow: 0, lightning: 0.45, ash: 0.5, fog: 0.6, world: 0.3 },
  underground: { rain: 0, snow: 0, lightning: 0, lightrays: 0.4, ash: 0.6, world: 0.2 },
  underwater: { rain: 0, snow: 0, lightning: 0.2, embers: 0.15, ash: 0.4, world: 0, fog: 0.7 },
};
export const WEATHERS: Weather[] = ["motes", "embers", "ash", "rain", "snow", "fog", "lightning", "lightrays", "world"];

/** The mood a world is made in. Every other mood is told as a change from this one. */
const CALM = {
  /** Strength of the sun or moon, and of the light from the sky as a whole. */
  power: 4, fill: 1,
  stars: 0,
  /** How thick the air is, as a multiple of the genre's own, and the mist lying on the ground. */
  haze: 1, mist: 0,
  /** Cloud in the sky, how dark it is, and how much sun it keeps off the land. */
  cover: 0.14, murk: 0, shade: 0.35,
  wind: 0.8, lamps: 1, rim: 1.5, rays: 0, aurora: 0,
  /** A sun or moon that can be seen. */
  disc: 0,
  vivid: 1,
  /** Lightning beyond the hills, lamps that gutter, and how hard the land answers the drums. */
  storm: 0, gutter: 0, throb: 0.06,
  /* Where the camera stands: how far off, how high, what it looks up to, and how it wanders. */
  near: 6.5, high: 0.165, up: 0.9, swing: 0.34, pace: 0.045,
  /* Specks in the air: how many, how fast they rise, how far they stray, how large they are. */
  specks: 0.3, rise: 0.05, stray: 0.22, grain: 0.02,
};
type Numbers = typeof CALM;
type Colours = { sky: THREE.Color; horizon: THREE.Color; sun: THREE.Color; mote: THREE.Color; spark: THREE.Color };
/** Where the light falls from, and where its glow stands in the sky. */
type Ways = { from: THREE.Vector3; glow: THREE.Vector3 };
/** One state of light, air and camera. Any two can be blended. */
export type Look = Numbers & Colours & Ways;

type V3 = [number, number, number];
type Recipe = Partial<Numbers> & {
  /** Sky, horizon and sun, and how far they take over from the genre's own. */
  air?: [string, string, string]; turn?: number;
  /** Told by daylight. Genres that live at night only go part of the way. */
  bright?: boolean;
  specksOf?: [string, string];
  from?: V3; glow?: V3;
};
const FROM: V3 = [-0.62, 0.7, 0.42], GLOW: V3 = [-0.45, 0.3, -0.85];

export const MOODS: Record<AmbienceMood, Recipe> = {
  calm: {},
  // The hour before a storm: the sun behind cloud, a wind getting up.
  tense: {
    air: ["#2b3844", "#6d7b77", "#d9e2c6"], turn: 0.75, specksOf: ["#a9bcc4", "#6f8794"], from: [-0.8, 0.42, 0.3],
    power: 2.1, fill: 0.5, haze: 1.3, cover: 0.62, murk: 0.6, shade: 0.8, wind: 1.7, lamps: 1.35, storm: 0.4, throb: 0.1, vivid: 0.9,
    near: 5.9, high: 0.12, up: 0.98, swing: 0.3, pace: 0.055, specks: 0.4, rise: -0.03, stray: 0.5,
  },
  // Hard sun, long shadows and racing cloud.
  adrenaline: {
    air: ["#1a5cb0", "#ffd584", "#ffefb8"], turn: 0.55, bright: true, specksOf: ["#ffd75c", "#59e0c8"], from: [-0.86, 0.4, 0.3],
    power: 5.2, fill: 0.8, haze: 0.8, cover: 0.42, murk: 0.1, shade: 0.9, wind: 2.8, rays: 0.35, vivid: 1.16, throb: 0.3,
    near: 5.2, high: 0.12, up: 0.92, swing: 0.5, pace: 0.11, specks: 0.7, rise: 0.5, stray: 0.8,
  },
  // A red sun going down through smoke.
  battle: {
    air: ["#1c0c0c", "#a8431b", "#ff8a48"], turn: 0.88, specksOf: ["#ffb35c", "#ff5c3c"], from: [-0.86, 0.34, -0.06], glow: [-0.34, 0.045, -1],
    power: 2.9, fill: 0.36, haze: 1.35, cover: 0.66, murk: 0.8, shade: 0.6, wind: 2, lamps: 1.7, rim: 2.4, disc: 0.7, vivid: 1.05, throb: 0.3,
    near: 5, high: 0.105, up: 0.98, swing: 0.42, pace: 0.075, specks: 0.8, rise: 0.55, stray: 0.7,
  },
  // The land against a sky like an open wound, seen from below.
  boss: {
    air: ["#070209", "#5c0e1a", "#ff4b40"], turn: 0.95, specksOf: ["#ff4c5c", "#8a3cff"], from: [0.5, 0.42, -0.75], glow: [0.2, 0.05, -1],
    power: 1.7, fill: 0.24, haze: 1.2, mist: 0.35, cover: 0.9, murk: 1, shade: 0.4, wind: 2.4, lamps: 1.9, rim: 3.6, storm: 0.5, throb: 0.38,
    near: 4.6, high: 0.05, up: 1.2, swing: 0.22, pace: 0.05, specks: 0.9, rise: 0.32, stray: 0.9,
  },
  // Moonlight on mist, with every window lit.
  mystery: {
    air: ["#0a0728", "#322d6b", "#8f8aff"], turn: 0.92, specksOf: ["#b59cff", "#6f7cff"], from: [0.45, 0.62, -0.3], glow: [0.3, 0.12, -1],
    power: 1.15, fill: 0.3, stars: 0.9, haze: 1.2, mist: 0.7, cover: 0.3, murk: 0.2, shade: 0.35, wind: 0.6, lamps: 2.1, rim: 1.8, disc: 1, throb: 0.05,
    near: 6.1, high: 0.12, up: 1.02, swing: 0.4, pace: 0.032, specks: 0.7, rise: 0.06, stray: 0.45, grain: 0.024,
  },
  // Fog, and lights that may not last.
  dread: {
    air: ["#030506", "#1c2725", "#84a99b"], turn: 0.95, specksOf: ["#8a929c", "#4b525c"], from: [0.3, 0.8, -0.4],
    power: 0.75, fill: 0.28, haze: 1.9, mist: 1, cover: 0.85, murk: 0.9, shade: 0.5, wind: 0.5, lamps: 1, rim: 0.9, vivid: 0.75, gutter: 1, throb: 0.08,
    near: 6.2, high: 0.085, up: 1.08, swing: 0.2, pace: 0.028, specks: 0.55, rise: -0.12, stray: 0.3,
  },
  // Sunrise behind the mountains.
  triumph: {
    air: ["#2a66c0", "#ffab52", "#ffc768"], turn: 0.85, bright: true, specksOf: ["#ffe08a", "#ffc23c"], from: [-0.84, 0.36, 0.14], glow: [-0.22, 0.055, -1],
    power: 4.9, fill: 0.8, haze: 0.95, cover: 0.28, shade: 0.3, wind: 1.3, lamps: 1.1, rim: 2.6, rays: 0.75, disc: 1, vivid: 1.12, throb: 0.25,
    near: 6.6, high: 0.095, up: 1.12, swing: 0.5, pace: 0.06, specks: 0.9, rise: 0.3, stray: 0.4, grain: 0.026,
  },
  // Northern lights over a sleeping country.
  wonder: {
    air: ["#03102a", "#17525f", "#7fe3da"], turn: 0.93, specksOf: ["#8affd8", "#5cc9ff"], from: [0.4, 0.7, -0.35], glow: [0.4, 0.3, -1],
    power: 1.05, fill: 0.3, stars: 1, mist: 0.4, cover: 0.08, shade: 0, wind: 0.8, lamps: 2, rim: 2.2, aurora: 1, vivid: 1.12, throb: 0.1,
    near: 6.7, high: 0.06, up: 1.42, swing: 0.4, pace: 0.04, specks: 0.9, rise: 0.12, stray: 0.4, grain: 0.026,
  },
  // A low grey sky with the colour gone out of everything.
  somber: {
    air: ["#3f4b5c", "#7c8899", "#c4d0e2"], turn: 0.86, specksOf: ["#c2cddf", "#8a99b4"],
    power: 1.1, fill: 0.62, haze: 1.5, mist: 0.5, cover: 0.95, murk: 0.4, shade: 0.3, wind: 0.7, lamps: 1.6, rim: 0.8, vivid: 0.62, throb: 0.03,
    near: 7.2, high: 0.17, up: 0.9, swing: 0.28, pace: 0.028, specks: 0.35, rise: -0.1, stray: 0.25,
  },
  // The last of the light, with the first stars out.
  outro: {
    air: ["#1b2450", "#de7c48", "#ffaa66"], turn: 0.86, specksOf: ["#ffe08a", "#aebdd6"], from: [-0.9, 0.26, 0.1], glow: [-0.3, 0.04, -1],
    power: 3, fill: 0.42, stars: 0.5, haze: 1.1, mist: 0.25, cover: 0.3, murk: 0.15, shade: 0.3, wind: 0.9, lamps: 1.9, rim: 2.4, rays: 0.4, disc: 1, throb: 0.08,
    near: 7, high: 0.09, up: 1.22, swing: 0.42, pace: 0.032, specks: 0.6, rise: 0.16, stray: 0.35,
  },
};

/** What a mood makes of one genre's light, at the strength the storyteller chose. */
export function lookOf(air: Air, { mood, intensity }: Wish): Look {
  const m = MOODS[mood] ?? MOODS.calm, k = 0.55 + 0.45 * clamp01(intensity);
  const own: Numbers = { ...CALM, power: air.sunPower, fill: air.fill, stars: air.stars };
  const look = { ...own } as Look;
  for (const key of Object.keys(CALM) as (keyof Numbers)[]) look[key] = mix(own[key], m[key] ?? own[key], k);
  const turn = (m.turn ?? 0) * k, [mote, spark] = m.specksOf ?? [air.accent, air.sun], horizon = new THREE.Color(air.horizon);
  // A city of the night has bright hours too, but never the noon of a farming country.
  const night = m.bright ? clamp01(1 - (horizon.r * 0.21 + horizon.g * 0.72 + horizon.b * 0.07) / 0.35) : 0, dusk = 1 - night * 0.62;
  look.power = mix(look.power, own.power * 1.3, night * 0.75);
  const [sky, low, sun] = (m.air ?? [air.sky, air.horizon, air.sun]).map((c) => new THREE.Color(c));
  look.sky = new THREE.Color(air.sky).lerp(sky.multiplyScalar(dusk), turn);
  look.horizon = horizon.lerp(low.multiplyScalar(dusk), turn);
  look.sun = new THREE.Color(air.sun).lerp(sun, turn);
  look.mote = new THREE.Color(mote);
  look.spark = new THREE.Color(spark);
  look.from = new THREE.Vector3(...FROM).lerp(new THREE.Vector3(...(m.from ?? FROM)), k).normalize();
  look.glow = new THREE.Vector3(...GLOW).lerp(new THREE.Vector3(...(m.glow ?? GLOW)), k).normalize();
  return look;
}

/** Moves one look part of the way towards another. */
export function blend(look: Look, goal: Look, k: number) {
  for (const key of Object.keys(goal) as (keyof Look)[]) {
    const to = goal[key];
    if (typeof to === "number") (look as Numbers)[key as keyof Numbers] = mix(look[key] as number, to, k);
    else (look[key] as THREE.Color).lerp(to as THREE.Color, k);
  }
  return look;
}
const copyOf = (look: Look) => Object.fromEntries(Object.entries(look).map(([key, v]) => [key, typeof v === "number" ? v : v.clone()])) as Look;

const GREY = new THREE.Color(0.86, 1, 1.24), SOOT = new THREE.Color(1.12, 1, 0.86), PALE = new THREE.Color(0.95, 1, 1.08), BLAZE = new THREE.Color("#ff7434"), tone = new THREE.Color();
/** Takes the colour out of the sky but leaves the hour as it is, so rain at night stays dark. */
const dull = (color: THREE.Color, k: number, tint: THREE.Color, light = 1) =>
  color.lerp(tone.copy(tint).multiplyScalar((color.r * 0.21 + color.g * 0.72 + color.b * 0.07) * light), k);

export type Levels = Record<Weather, number>;
/** What weather does to the light a mood has made. */
export function underWeather(look: Look, w: Levels) {
  const { rain, snow, fog, ash, embers, lightning: storm, lightrays } = w;
  const shut = Math.max(rain, storm, snow * 0.8, ash * 0.7);
  for (const color of [look.sky, look.horizon]) {
    dull(color, Math.max(rain * 0.7, storm * 0.8), GREY, 0.62);
    dull(color, snow * 0.65, PALE, 1.12);
    dull(color, ash * 0.6, SOOT, 0.6);
    dull(color, fog * 0.3, PALE, 1);
  }
  look.horizon.lerp(BLAZE, embers * 0.22);
  look.cover = Math.max(look.cover, shut * 0.95, lightrays * 0.4);
  look.murk = Math.max(look.murk, rain * 0.5, storm * 0.85, ash * 0.45);
  look.shade = mix(Math.max(look.shade, lightrays * 0.75), 0.3, shut);
  look.power *= (1 - rain * 0.55) * (1 - storm * 0.35) * (1 - fog * 0.4) * (1 - ash * 0.4) * (1 - snow * 0.35);
  look.fill *= 1 - Math.max(rain * 0.12, storm * 0.3, ash * 0.2);
  look.stars *= 1 - Math.max(shut, fog * 0.8);
  look.disc *= 1 - Math.max(shut, fog * 0.6);
  look.aurora *= 1 - shut * 0.7;
  look.haze *= 1 + rain * 0.6 + snow * 0.9 + fog * 2.2 + ash * 0.8;
  look.mist = Math.max(look.mist, fog, rain * 0.3, snow * 0.2);
  look.wind += rain * 0.5 + storm * 0.9;
  look.lamps += Math.max(rain * 0.4, storm * 0.5, fog * 0.35, snow * 0.4, ash * 0.3);
  look.vivid *= 1 - Math.max(rain * 0.12, snow * 0.08, ash * 0.2, fog * 0.12);
  look.rays = Math.max(look.rays * (1 - shut), lightrays);
  look.storm = Math.max(look.storm * (1 - snow), storm);
  return look;
}

/** How long a burst of weather lasts, in seconds: as long as the sound that comes with it. */
const SPAN = 7;

export function createClimate(air: Air) {
  let wish: Wish = { mood: "calm", intensity: 0.5 };
  const mood = lookOf(air, wish), now = Object.fromEntries(WEATHERS.map((name) => [name, 0])) as Levels;
  let bursts: { kind: StageEffectKind; strength: number; at: number }[] = [];
  let clock = 0, first = true, goal = lookOf(air, wish), wet = 0, settled = 0, soot = 0;
  /** The strongest running burst of a kind, quick to rise and slow to pass. */
  const felt = (kind: string) =>
    bursts.reduce((most, b) => (b.kind === kind ? Math.max(most, b.strength * smooth(0, 1.1, clock - b.at) * smooth(SPAN, SPAN * 0.55, clock - b.at)) : most), 0);
  return {
    ask(next: Wish) {
      wish = next;
      goal = lookOf(air, next);
    },
    burst(kind: StageEffectKind, strength: number) {
      if (!WEATHERS.includes(kind as Weather)) return false;
      bursts.push({ kind, strength: clamp01(strength), at: clock });
      return true;
    },
    clear() { bursts = []; },
    /** Moves on by `dt`. Without time passing everything is where it is going to be. */
    step(dt: number, snap = false) {
      clock += dt;
      const jump = snap || first;
      first = false;
      if (bursts.length) bursts = bursts.filter((b) => clock - b.at < SPAN);
      blend(mood, goal, jump ? 1 : approach(dt, 0.42));
      for (const name of WEATHERS) {
        const standing = wish.visuals?.includes(name) ? 1 : 0;
        const here = SHELTER[wish.setting ?? "outdoors"]?.[name] ?? 1;
        now[name] = Math.max(jump ? standing * here : now[name] + (standing * here - now[name]) * approach(dt, 0.5), felt(name) * here);
      }
      const near = (value: number, to: number, up: number, down: number) => (jump ? to : value + (to - value) * approach(dt, to > value ? up : down));
      wet = near(wet, now.rain, 0.22, 0.05);
      settled = near(settled, Math.max(now.snow, now.ash * 0.5), 0.05, 0.08);
      if (settled > 0.02) soot = near(soot, now.ash > now.snow ? 1 : 0, 0.3, 0.3);
      return { look: underWeather(copyOf(mood), now), weather: now, wet, settled, soot };
    },
  };
}
export type Climate = ReturnType<typeof createClimate>;
