import { createId } from "@/lib/utils/ids";
import { isValidVoiceId } from "./voices";
import { ttsApiConfig } from "./provider";
import { dmProgress, seconds } from "@/lib/aqua/progress";
import { combineSpeechAudio } from "./mix";

/** Server-only API speech batches; audio lives in memory until presentation finishes. */

export type ClipStatus = "pending" | "ready" | "failed" | "cancelled";
export type BatchStatus = "pending" | "generating" | "ready" | "failed" | "cancelled";

export type ClipRequest = {
  segments?: Array<{ text: string; voiceId: string; delivery?: "narrator" | "natural" | "robotic" }>;
  textOnlyHold?: boolean;
  /** Stable subtitle chunk id (the same id the TV is currently presenting). */
  id: string;
  text: string;
  voiceId: string;
  delivery?: "narrator" | "natural" | "robotic";
};

export type Clip = {
  segments?: Array<{ text: string; voiceId: string; delivery?: "narrator" | "natural" | "robotic" }>;
  textOnlyHold?: boolean;
  id: string;
  index: number;
  text: string;
  voiceId: string;
  delivery?: "narrator" | "natural" | "robotic";
  status: ClipStatus;
  contentType?: string;
  durationSeconds?: number;
  sampleRate?: number;
  byteLength?: number;
  error?: string;
};

export type ClipReadResult = {
  textOnlyHold?: boolean;
  buffer: Buffer;
  contentType: string;
  byteLength: number;
  durationSeconds?: number;
  sampleRate?: number;
};

export type BatchSummary = {
  batchId: string;
  campaignId: string;
  status: BatchStatus;
  createdAt: number;
  clips: Clip[];
};

type StoredClip = Clip & { audio?: Buffer };

type Batch = {
  abort?: AbortController;
  id: string;
  campaignId: string;
  createdAt: number;
  lastTouchedAt: number;
  clips: StoredClip[];
  cancelled: boolean;
  generating: boolean;
};

const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_TTL_MS = 10 * 60 * 1000;
const SWEEP_INTERVAL_MS = 60_000;
const MAX_TTL_SWEEP_INTERVAL_MS = 5 * 60 * 1000;

function requestTimeoutMs(): number {
  const value = Number(process.env.TTS_API_TIMEOUT_MS);
  return Number.isFinite(value) && value > 0 ? Math.min(value, 40_000) : DEFAULT_TIMEOUT_MS;
}

function ttlMs(): number {
  const value = Number(process.env.TTS_BATCH_TTL_MS);
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_TTL_MS;
}

// Global, dev-server-safe registry (survives HMR within a single process).
const batches: Map<string, Batch> = ((globalThis as any).__ttsBatches ??= new Map<string, Batch>());
let sweeper: ReturnType<typeof setInterval> | undefined = (globalThis as any).__ttsSweeper;

function keyFor(campaignId: string, batchId: string): string {
  return `${campaignId}::${batchId}`;
}

function touch(batch: Batch): void {
  batch.lastTouchedAt = Date.now();
}

function sweep(): void {
  const now = Date.now();
  const ttl = ttlMs();
  for (const [key, batch] of batches) {
    // Never evict an actively-generating batch; its own lifecycle will settle.
    if (batch.generating) continue;
    if (now - batch.lastTouchedAt > ttl) batches.delete(key);
  }
}

function ensureSweeper(): void {
  if (sweeper) return;
  sweeper = setInterval(sweep, SWEEP_INTERVAL_MS);
  // Do not keep the Node process alive solely for cleanup.
  if (typeof sweeper === "object" && sweeper && "unref" in sweeper) {
    (sweeper as { unref?: () => void }).unref?.();
  }
  (globalThis as any).__ttsSweeper = sweeper;
}

function toPublicClip(clip: StoredClip): Clip {
  const { audio: _audio, ...rest } = clip;
  return rest;
}

function toSummary(batch: Batch): BatchSummary {
  return {
    batchId: batch.id,
    campaignId: batch.campaignId,
    status: computeBatchStatus(batch),
    createdAt: batch.createdAt,
    clips: batch.clips.map(toPublicClip),
  };
}

function computeBatchStatus(batch: Batch): BatchStatus {
  if (batch.cancelled) return "cancelled";
  if (batch.generating) return "generating";
  const statuses = batch.clips.map((c) => c.status);
  if (statuses.every((s) => s === "pending")) return "pending";
  if (statuses.every((s) => s === "ready")) return "ready";
  if (statuses.some((s) => s === "failed")) return "failed";
  if (statuses.some((s) => s === "cancelled")) return "cancelled";
  return "generating";
}

/**
 * Create a batch and kick off sequential generation in the background.
 * Returns the batch summary immediately; poll `getBatch` for progress.
 */
export function createBatch(campaignId: string, clips: ClipRequest[]): BatchSummary {
  ensureSweeper();

  const batch: Batch = {
    id: createId("ttsb"),
    campaignId,
    createdAt: Date.now(),
    lastTouchedAt: Date.now(),
    cancelled: false,
    generating: false,
    clips: clips.map((c, index) => ({
      id: c.id,
      index,
      text: c.text,
      voiceId: c.voiceId,
      delivery: c.delivery,
      segments: c.segments,
      textOnlyHold: c.textOnlyHold,
      status: "pending" as ClipStatus,
    })),
  };

  batches.set(keyFor(campaignId, batch.id), batch);
  void runBatch(batch);
  return toSummary(batch);
}

async function runBatch(batch: Batch): Promise<void> {
  if (batch.generating) return;
  batch.generating = true;
  touch(batch);

  try {
    // Strictly sequential, in supplied order.
    for (const clip of batch.clips) {
      if (batch.cancelled) {
        if (clip.status === "pending") clip.status = "cancelled";
        continue;
      }
      await generateClip(batch, clip);
      touch(batch);
    }
  } finally {
    batch.generating = false;
    // If we were cancelled mid-flight, settle any stragglers.
    if (batch.cancelled) {
      for (const clip of batch.clips) {
        if (clip.status === "pending") clip.status = "cancelled";
      }
    }
    touch(batch);
  }
}

async function generateClip(batch: Batch, clip: StoredClip): Promise<void> {
  // Validate the voice id against discovered voices before hitting the model.
  if (!isValidVoiceId(clip.voiceId)) {
    clip.status = "failed";
    clip.error = `unknown or invalid voiceId: ${clip.voiceId}`;
    return;
  }

  const controller = new AbortController();
  batch.abort = controller;
  const startedAt = Date.now();
  dmProgress(batch.campaignId, "VOICE", `Synthesizing clip ${clip.index + 1}/${batch.clips.length} with ${clip.voiceId}.`);
  const timeout = setTimeout(() => controller.abort(), requestTimeoutMs());
  try {
    const segments = clip.segments?.length ? clip.segments : [{ text: clip.text, voiceId: clip.voiceId, delivery: clip.delivery }];
    if (segments.length > 32) throw new Error("Too many speech parts");
    const responses = [];
    // At most two independent speech calls at once; Promise.all preserves part order.
    for (let offset = 0; offset < segments.length; offset += 2) {
      if (controller.signal.aborted) throw new Error("Speech cancelled");
      const group = await Promise.all(segments.slice(offset, offset + 2).map((part, index) => {
        if (segments.length > 1) dmProgress(batch.campaignId, "VOICE", `Clip ${clip.index + 1}, part ${offset + index + 1}/${segments.length}: ${part.voiceId}.`);
        return synthesizeSpeech(part.text, part.voiceId, controller.signal, part.delivery);
      }));
      responses.push(...group);
    }
    if (responses.length > 1) dmProgress(batch.campaignId, "VOICE", `Combining ${responses.length} voice parts into one clip.`);
    clip.audio = responses.length === 1 ? responses[0].buffer : await combineSpeechAudio(responses.map(r => r.buffer), controller.signal);
    clip.contentType = responses.length === 1 ? responses[0].contentType : "audio/wav";
    clip.byteLength = clip.audio.byteLength;
    clip.status = "ready";
    clip.error = undefined;
    dmProgress(batch.campaignId, "VOICE", `Clip ${clip.index + 1} ready in ${seconds(Date.now() - startedAt)} (${clip.voiceId}).`);
  } catch (error) {
    controller.abort();
    // Never throw: a failed call marks the clip failed and the batch moves on.
    clip.status = batch.cancelled ? "cancelled" : "failed";
    clip.error = error instanceof Error ? error.message : String(error);
    dmProgress(batch.campaignId, "VOICE", `Clip ${clip.index + 1} ${clip.status} after ${seconds(Date.now() - startedAt)}; continuing available dialogue.`);
  } finally {
    batch.abort = undefined;
    clearTimeout(timeout);
  }
}

/** Generate one clip through the configured API speech endpoint. */
async function synthesizeSpeech(text: string, voiceId: string, signal: AbortSignal, delivery: "narrator" | "natural" | "robotic" = "natural"): Promise<{ buffer: Buffer; contentType: string }> {
  const config = ttsApiConfig();
  if (!config.apiKey) throw new Error("TTS_API_KEY is not set");
  if (!config.voices.includes(voiceId)) throw new Error("Speech voice is unavailable");
  const voice = voiceId;
  const direction = delivery === "robotic"
    ? "Use deliberate mechanical diction, controlled even timing, and restrained pitch variation. Remain intelligible. Do not add sound effects or spoken stage directions."
    : delivery === "narrator"
      ? "Tell the scene naturally to people at a table. Use clear, conversational phrasing, varied rhythm and restrained emotion. Avoid an announcer cadence, constant suspense or exaggerated drama. Let punctuation guide brief pauses. Read only the supplied text."
      : "Speak as a person addressing someone in the scene. Use natural phrasing, contractions as written, and emotion grounded in the words. Avoid a polished announcer cadence or exaggerated acting. Do not add filler, laughter, breaths or stage directions. Read only the supplied text.";
  const instructions = config.supportsInstructions ? [config.instructions, direction].filter(Boolean).join("\n") : "";
  let cancel: (() => void) | undefined;
  try {
    return await Promise.race([
      (async () => {
    const response = await fetch(`${config.baseUrl}/audio/speech`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.apiKey}` },
    body: JSON.stringify({
      model: config.model,
      input: text,
      voice,
      response_format: config.format,
      ...(instructions ? { instructions } : {}),
      ...(config.speed ? { speed: config.speed } : {}),
    }),
    signal,
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`TTS API responded ${response.status}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (!buffer.length) throw new Error("TTS API returned empty audio");
    return { buffer, contentType: response.headers.get("content-type")?.startsWith("audio/") ? response.headers.get("content-type")! : config.contentType };
      })(),
      new Promise<never>((_, reject) => {
        cancel = () => reject(new Error("Speech synthesis cancelled or timed out"));
        signal.addEventListener("abort", cancel, { once: true });
        if (signal.aborted) cancel();
      })
    ]);
  } finally { if (cancel) signal.removeEventListener("abort", cancel); }

}

/** Fetch a batch summary (no audio bytes). */
export function getBatch(campaignId: string, batchId: string): BatchSummary | undefined {
  const batch = batches.get(keyFor(campaignId, batchId));
  if (!batch) return undefined;
  touch(batch);
  return toSummary(batch);
}

/** Fetch public metadata for a single clip. */
export function getClip(campaignId: string, batchId: string, clipId: string): Clip | undefined {
  const batch = batches.get(keyFor(campaignId, batchId));
  if (!batch) return undefined;
  touch(batch);
  const clip = batch.clips.find((c) => c.id === clipId);
  return clip ? toPublicClip(clip) : undefined;
}

/**
 * Read a ready clip's audio buffer plus metadata. Returns `undefined` when
 * the clip does not exist or is not ready.
 */
export function readClip(campaignId: string, batchId: string, clipId: string): ClipReadResult | undefined {
  const batch = batches.get(keyFor(campaignId, batchId));
  if (!batch) return undefined;
  touch(batch);
  const clip = batch.clips.find((c) => c.id === clipId);
  if (!clip || clip.status !== "ready" || !clip.audio) return undefined;
  return {
    buffer: clip.audio,
    textOnlyHold: clip.textOnlyHold,
    contentType: clip.contentType ?? "audio/wav",
    byteLength: clip.byteLength ?? clip.audio.byteLength,
    durationSeconds: clip.durationSeconds,
    sampleRate: clip.sampleRate,
  };
}

/**
 * Abort in-flight API speech and cancel pending clips when a batch is released.
 */
export function cancelBatch(campaignId: string, batchId: string): boolean {
  const batch = batches.get(keyFor(campaignId, batchId));
  if (!batch) return false;
  batch.cancelled = true;
  batch.abort?.abort();
  touch(batch);
  for (const clip of batch.clips) {
    if (clip.status === "pending") clip.status = "cancelled";
  }
  return true;
}

/** Release a single batch, dropping all audio from memory. */
export function releaseBatch(campaignId: string, batchId: string): boolean {
  cancelBatch(campaignId, batchId);
  return batches.delete(keyFor(campaignId, batchId));
}

/** Release a campaign's older batches, keeping the newest few. */
export function releaseOlder(campaignId: string, keep: number): void {
  const mine = [...batches.values()].filter((b) => b.campaignId === campaignId).sort((a, b) => b.createdAt - a.createdAt);
  for (const batch of mine.slice(keep)) releaseBatch(campaignId, batch.id);
}

/** Release every batch belonging to a campaign. Returns the count removed. */
export function releaseCampaign(campaignId: string): number {
  let removed = 0;
  for (const [key, batch] of batches) {
    if (batch.campaignId === campaignId) {
      cancelBatch(campaignId, batch.id);
      batches.delete(key);
      removed += 1;
    }
  }
  return removed;
}

/** Configuration status; never spends a speech request for a status light. */
export async function speechHealth() {
  const config = ttsApiConfig();
  if (!config.apiKey) throw new Error("TTS_API_KEY is not set");
  return { status: "ok", provider: "api", model: config.model, supportsInstructions: config.supportsInstructions, voices: config.voices, defaultVoice: config.defaultVoice };
}
export async function speechVoiceIds(): Promise<string[]> {
  return (await speechHealth()).voices.filter(isValidVoiceId);
}
