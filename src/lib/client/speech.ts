"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { bgmDuck } from "@/lib/client/audio";
import { playSpeechAudio, speechRequest } from "./speechPlayback";

export type SpeechStatus = "idle" | "pending" | "playing" | "done" | "failed";

const CLIP_POLL_MS = 450;
const CLIP_WAIT_MS = 45_000;

function clipUrl(campaignId: string, batchId: string, clipId: string, hostToken: string) {
  const query = new URLSearchParams({ action: "clip", campaignId, batchId, clipId, hostToken });
  return `/api/tts?${query.toString()}`;
}

/**
 * Owns exactly one ephemeral narration audio element for the TV. A pending or
 * failed clip resolves to `failed`, allowing HostStage to keep its normal text
 * pacing instead of ever freezing the table on a TTS problem.
 */
export function useTtsSpeech(campaignId: string, newestBatch: string | undefined, hostToken: string, enabled: boolean, volume: number) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const serialRef = useRef(0);
  const requestRef = useRef<AbortController | null>(null);
  const volumeRef = useRef(volume);
  // A new batch from another group must not restart the current line.
  const newestBatchRef = useRef(newestBatch);
  newestBatchRef.current = newestBatch;
  const [status, setStatus] = useState<SpeechStatus>("idle");

  const stop = useCallback(() => {
    serialRef.current += 1;
    requestRef.current?.abort();
    requestRef.current = null;
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    audioRef.current = null;
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    objectUrlRef.current = null;
    bgmDuck(false);
    setStatus("idle");
  }, []);

  useEffect(() => () => stop(), [stop]);

  useEffect(() => {
    volumeRef.current = volume;
    if (audioRef.current) audioRef.current.volume = Math.max(0, Math.min(1, volume));
  }, [volume]);

  const speak = useCallback(async (clipId: string, ownBatch?: string): Promise<boolean> => {
    stop();
    // A passage may belong to an earlier batch than the newest one.
    const batchId = ownBatch || newestBatchRef.current;
    if (!enabled || !batchId || !clipId) return false;
    const serial = serialRef.current;
    const controller = new AbortController();
    requestRef.current = controller;
    setStatus("pending");
    const deadline = Date.now() + CLIP_WAIT_MS;

    try {
      let response: Awaited<ReturnType<typeof speechRequest>> | undefined;
      while (Date.now() < deadline && serial === serialRef.current) {
        response = await speechRequest(clipUrl(campaignId, batchId, clipId, hostToken), controller.signal, Math.min(15000, Math.max(1, deadline - Date.now())));
        if (response.blob) break;
        // 409 means the server still has the clip queued. Other results are a
        // permanent per-beat fallback (missing, failed, expired, or auth).
        if (response.status !== 409) throw new Error(`clip unavailable (${response.status})`);
        await new Promise<void>((resolve) => window.setTimeout(resolve, CLIP_POLL_MS));
      }
      if (!response?.blob || serial !== serialRef.current) throw new Error("clip was not ready");

      const blob = response.blob;
      const textOnlyHold = response.partial;
      if (!blob.size || serial !== serialRef.current) throw new Error("empty clip");
      const objectUrl = URL.createObjectURL(blob);
      objectUrlRef.current = objectUrl;
      const audio = new Audio(objectUrl);
      audioRef.current = audio;
      audio.volume = Math.max(0, Math.min(1, volumeRef.current));

      await playSpeechAudio(audio, controller.signal, () => {
          if (serial === serialRef.current) {
            bgmDuck(true);
            setStatus("playing");
          }
      });
      if (serial !== serialRef.current) return false;
      bgmDuck(false);
      setStatus("done");
      return !textOnlyHold;
    } catch {
      if (serial === serialRef.current) {
        bgmDuck(false);
        setStatus("failed");
      }
      return false;
    } finally {
      if (serial === serialRef.current) {
        audioRef.current?.pause();
        audioRef.current = null;
        if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
        requestRef.current = null;
      }
    }
  }, [campaignId, enabled, hostToken, stop]);

  /** How far the voice has come, 0 to 1. Undefined while nobody speaks. */
  const heard = useCallback(() => {
    const audio = audioRef.current;
    return audio && !audio.paused && audio.duration > 0 && Number.isFinite(audio.duration) ? audio.currentTime / audio.duration : undefined;
  }, []);

  return { status, speak, stop, heard };
}
