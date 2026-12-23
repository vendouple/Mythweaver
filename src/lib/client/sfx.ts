"use client";

import { loadSfxManifest } from "@/lib/client/audio";
import { acousticProfile, impulse } from "@/lib/client/ambience";
import { SFX_ENDS, SFX_LEVELS } from "@/lib/client/sfxLevels";
import type { AmbienceAcoustic, SfxCue } from "@/lib/campaign/types";

/**
 * Table foley. Core UI cues have WebAudio fallbacks; other missing cues
 * stay silent. Drop a matching file into
 * public/music/SFX/ (e.g. "join.mp3", "beat.mp3") and it is used instead.
 */

export type SfxName = SfxCue
  | "arch-failure"
  | "arch-strain"
  | "constellation-link"
  | "d20-drag"
  | "d20-edge-01"
  | "d20-edge-02"
  | "d20-edge-03"
  | "d20-fracture"
  | "d20-lift"
  | "d20-pair-01"
  | "d20-pair-02"
  | "d20-radiance"
  | "d20-release"
  | "d20-resonance"
  | "d20-rim"
  | "d20-ripple"
  | "d20-rock"
  | "d20-seat"
  | "d20-shatter"
  | "d20-skid"
  | "d20-spin"
  | "d20-strike-01"
  | "d20-strike-02"
  | "eclipse"
  | "facet-pass"
  | "ferry-creak"
  | "ferry-wake"
  | "fleet-ignition"
  | "glacier-song"
  | "gold-engrave"
  | "gold-retract"
  | "gold-trace"
  | "iron-stairs"
  | "keystone"
  | "last-ember"
  | "meteor-pass"
  | "oven-door"
  | "paper-lantern"
  | "portal"
  | "rail-doors"
  | "rail-flyby"
  | "relay-bank"
  | "rift-open"
  | "root-split"
  | "sail-fill"
  | "seal-open"
  | "star-pin"
  | "steam-whistle"
  | "stone-rise"
  | "thread-release"
  | "time-hold"
  | "vault-rotate"
  | "wet-tires"
  | "world-awaken"
  | "world-fold"
  | "your-turn"      // phone: it is up to you
  | "timer-warning"  // phone: ten seconds left
  | "tap"        // small UI touch (action card, tab)
  | "confirm"    // begin / summon buttons
  | "send"       // free-form action dispatched to the Weaver
  | "join";      // a hero takes a seat in the lobby

let sfxMuted = false;
let fileMap: Record<string, string> | null = null;
let manifestPromise: Promise<void> | null = null;
let ctx: AudioContext | null = null;
const playingFiles = new Set<HTMLAudioElement>();
const playingSynths = new Map<GainNode, ReturnType<typeof setTimeout>>();
let playbackGeneration = 0;

const SFX_VOLUME_KEY = "mythweaver-sfx-volume";

/** User SFX volume 0..1, restored from a previous session. */
let sfxVolume = 1;
if (typeof window !== "undefined") {
  const raw = window.localStorage.getItem(SFX_VOLUME_KEY);
  const parsed = raw == null ? NaN : parseFloat(raw);
  if (Number.isFinite(parsed)) sfxVolume = Math.min(1, Math.max(0, parsed));
}

export function sfxSetMuted(muted: boolean) {
  sfxMuted = muted;
  if (muted) sfxStop();
}

/** Cancel active cues and cues still waiting for the manifest. */
export function sfxStop() {
  playbackGeneration += 1;
  for (const element of playingFiles) {
    element.pause();
    element.removeAttribute("src");
    element.load();
  }
  playingFiles.clear();
  for (const [master, timer] of playingSynths) {
    clearTimeout(timer);
    master.disconnect();
  }
  playingSynths.clear();
}

/** Set the user SFX volume (0..1). Persists across sessions. */
export function sfxSetVolume(next: number) {
  sfxVolume = Math.min(1, Math.max(0, next));
  if (typeof window !== "undefined") {
    window.localStorage.setItem(SFX_VOLUME_KEY, String(sfxVolume));
  }
}

export function sfxGetVolume() {
  return sfxVolume;
}

function ensureManifest() {
  if (manifestPromise) return manifestPromise;
  manifestPromise = loadSfxManifest()
    .then((files) => {
      fileMap = {};
      for (const url of files) {
        const base = url.split("/").pop() || "";
        const name = base.replace(/\.[a-z0-9]+$/i, "").toLowerCase();
        fileMap[name] = url;
      }
    })
    .catch(() => {
      fileMap = {};
    });
  return manifestPromise;
}

function audioContext(): AudioContext | null {
  try {
    const Ctor = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctor) return null;
    if (!ctx) ctx = new Ctor();
    if (ctx.state === "suspended") ctx.resume().catch(() => undefined);
    return ctx;
  } catch {
    return null;
  }
}

/** The place the story is in, for sounds that happen there. Table sounds do not echo. */
let room: { input: AudioNode; close(): void } | null = null, roomKey = "";
let places: AmbienceAcoustic[] = [];
export function sfxSetSpace(acoustics: AmbienceAcoustic[]) { places = acoustics; }

let guard: DynamicsCompressorNode | null = null;
/** Several loud sounds at once are pressed together here instead of crackling. */
function outOf(context: AudioContext): AudioNode {
  if (guard) return guard;
  guard = context.createDynamicsCompressor();
  guard.threshold.value = -6;
  guard.knee.value = 4;
  guard.ratio.value = 16;
  guard.attack.value = 0.002;
  guard.release.value = 0.15;
  guard.connect(context.destination);
  return guard;
}

function roomOf(context: AudioContext): AudioNode {
  const key = places.join();
  if (room && roomKey === key) return room.input;
  const old = room;
  // Sounds still ringing keep their old room until they are done.
  if (old) setTimeout(() => old.close(), 12000);
  const profile = acousticProfile(places), filter = context.createBiquadFilter(), dry = context.createGain(), wet = context.createGain(), echo = context.createConvolver();
  filter.type = "lowpass";
  filter.frequency.value = profile.cutoff;
  dry.gain.value = 1 - profile.reverb * 0.3;
  // Even under the open sky a loud sound comes back a little.
  wet.gain.value = Math.max(0.08, profile.reverb * 1.3);
  echo.buffer = impulse(context, Math.max(1.1, profile.duration), profile.decay);
  filter.connect(dry).connect(outOf(context));
  filter.connect(echo).connect(wet).connect(outOf(context));
  roomKey = key;
  room = { input: filter, close() { for (const node of [filter, dry, wet, echo]) node.disconnect(); } };
  return filter;
}

function makeNoise(context: AudioContext, seconds: number) {
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * seconds), context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  const source = context.createBufferSource();
  source.buffer = buffer;
  return source;
}

function tone(
  context: AudioContext,
  master: GainNode,
  opts: { type?: OscillatorType; from: number; to?: number; at?: number; dur: number; peak: number }
) {
  const start = context.currentTime + (opts.at ?? 0);
  const osc = context.createOscillator();
  osc.type = opts.type ?? "sine";
  osc.frequency.setValueAtTime(opts.from, start);
  if (opts.to) osc.frequency.exponentialRampToValueAtTime(Math.max(opts.to, 1), start + opts.dur);
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(opts.peak, start + Math.min(0.03, opts.dur / 3));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + opts.dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(start);
  osc.stop(start + opts.dur + 0.05);
}

const SYNTHS: Partial<Record<SfxName, (context: AudioContext, master: GainNode) => void>> = {
  tap(context, master) {
    tone(context, master, { type: "sine", from: 540, to: 340, dur: 0.09, peak: 0.5 });
  },
  confirm(context, master) {
    tone(context, master, { type: "triangle", from: 523, dur: 0.16, peak: 0.45 });
    tone(context, master, { type: "triangle", from: 784, at: 0.09, dur: 0.28, peak: 0.4 });
  },
  send(context, master) {
    const noise = makeNoise(context, 0.35);
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(400, context.currentTime);
    filter.frequency.exponentialRampToValueAtTime(2400, context.currentTime + 0.3);
    filter.Q.value = 2.5;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.35, context.currentTime + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.34);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    noise.start();
    tone(context, master, { type: "sine", from: 660, to: 990, dur: 0.22, peak: 0.18 });
  },
  join(context, master) {
    [523.25, 659.25, 783.99].forEach((freq, index) => {
      tone(context, master, { type: "triangle", from: freq, at: index * 0.11, dur: 0.9 - index * 0.15, peak: 0.32 / (index * 0.4 + 1) });
    });
  },
  beat(context, master) {
    // A soft page-turn: a whisper of filtered noise, barely there.
    const noise = makeNoise(context, 0.28);
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2600, context.currentTime);
    filter.frequency.exponentialRampToValueAtTime(500, context.currentTime + 0.26);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.1, context.currentTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.27);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    noise.start();
  },
  flash(context, master) {
    const noise = makeNoise(context, 0.5);
    const filter = context.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 1400;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.5, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.5);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    noise.start();
    tone(context, master, { type: "sine", from: 1320, to: 440, dur: 0.5, peak: 0.25 });
  },
  rumble(context, master) {
    const noise = makeNoise(context, 0.9);
    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 140;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.8, context.currentTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.9);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    noise.start();
    tone(context, master, { type: "sine", from: 60, to: 32, dur: 0.9, peak: 0.6 });
  },
  darkness(context, master) {
    tone(context, master, { type: "sine", from: 220, to: 48, dur: 1.6, peak: 0.35 });
    tone(context, master, { type: "sine", from: 226, to: 52, at: 0.05, dur: 1.6, peak: 0.2 });
  },
  heartbeat(context, master) {
    for (let i = 0; i < 2; i += 1) {
      tone(context, master, { type: "sine", from: 58, to: 40, at: i * 0.32, dur: 0.22, peak: 0.7 });
    }
  }
};

export type SfxSource = "recorded" | "synthesized" | "missing";

/** Describes available assets, not whether browser autoplay permits playback. */
export async function sfxSources(names: readonly SfxName[]): Promise<Record<string, SfxSource>> {
  await ensureManifest();
  return Object.fromEntries(names.map((name) => [name, fileMap?.[name] ? "recorded" : SYNTHS[name] ? "synthesized" : "missing"]));
}

/**
 * Fire a cue. Silently does nothing if audio is unavailable or muted. With
 * `place` it happens in the story: heard from 0 (left) to 1 (right), with the
 * echo of where the heroes are.
 */
export function playSfx(name: SfxName, volume = 1, signal?: AbortSignal, place?: { x: number }) {
  if (signal?.aborted) return;
  if (sfxMuted || sfxVolume <= 0) return;
  if (!fileMap) {
    const generation = playbackGeneration;
    ensureManifest().then(() => {
      if (generation === playbackGeneration) playSfx(name, volume, signal, place);
    });
    return;
  }
  try {
    const fileUrl = fileMap?.[name];
    if (fileUrl) {
      const el = new Audio(fileUrl);
      const [louder, skip] = SFX_LEVELS[name] ?? [0, 0], level = 10 ** (louder / 20), full = 0.55 * Math.max(0, volume) * sfxVolume;
      el.volume = Math.min(1, full * level);
      if (skip) el.currentTime = skip;
      playingFiles.add(el);
      const stop = () => { el.pause(); release(); };
      let side: StereoPannerNode | undefined, fading: ReturnType<typeof setTimeout> | undefined;
      const release = () => {
        clearTimeout(fading);
        side?.disconnect();
        signal?.removeEventListener("abort", stop);
        playingFiles.delete(el);
      };
      signal?.addEventListener("abort", stop, { once: true });
      el.addEventListener("ended", release, { once: true });
      el.addEventListener("error", release, { once: true });
      const context = place ? audioContext() : null;
      // An element handed to a sleeping context would be silent, so then it plays plainly.
      if (place && context?.state === "running") {
        side = context.createStereoPanner();
        side.pan.value = Math.max(-0.8, Math.min(0.8, (place.x - 0.5) * 1.7));
        // An element cannot play louder than its file, so here the level is set after it.
        const gain = context.createGain();
        gain.gain.value = level;
        el.volume = Math.min(1, full);
        context.createMediaElementSource(el).connect(gain).connect(side).connect(roomOf(context));
        // Let the echo ring out before the sound is let go.
        const last = side;
        side = undefined;
        el.addEventListener("ended", () => setTimeout(() => last.disconnect(), 200), { once: true });
      }
      const fade = () => {
        if (el.volume < 0.02) return stop();
        el.volume *= 0.82;
        fading = setTimeout(fade, 50);
      };
      if (SFX_ENDS[name]) fading = setTimeout(fade, SFX_ENDS[name] * 1000);
      el.play().catch(release);
      return;
    }
    const synth = SYNTHS[name];
    if (!synth) return;
    const context = audioContext();
    if (!context) return;
    const master = context.createGain();
    master.gain.value = 0.16 * volume * sfxVolume;
    master.connect(context.destination);
    synth(context, master);
    playingSynths.set(master, setTimeout(() => {
      master.disconnect();
      playingSynths.delete(master);
    }, 2200));
  } catch {
    // Foley is decoration; never let it break the game.
  }
}
