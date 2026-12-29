"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Campaign, CampaignSummary, Player, SuggestedAction } from "@/lib/campaign/types";
import type { TomeEntry } from "@/lib/campaign/tome";

export type { Campaign, CampaignSummary, Player, SuggestedAction };

/** Read-only snapshot of the campaign housekeeping sweep state. Mirrors
 *  getHousekeepingStatus() in aqua/chat.ts — keep the two in sync. */
export type HousekeepingStatus = {
  configured: boolean;
  pending: boolean;
  triggers: string[];
  running: boolean;
  /** A sweep is physically in flight right now (can be true for minutes). */
  sweeping?: boolean;
  skipReason?: string;
  skipUntil?: string;
  consecutiveFailures: number;
  lastAttemptAt?: string;
  lastSuccessAt?: string;
  cooldownUntil?: string;
  lastError?: string;
};

/** The outstanding narration failure the host is being asked to recover from. */
export type NarrationFailure = {
  at: string;
  targetId: string;
  status?: number;
  code?: string;
  message: string;
  step?: number;
  /** True when the exact failed turn can be replayed right now. */
  canRetry?: boolean;
};

/** A narration target as the host selector sees it — never any credentials. */
export type ChatTargetOption = {
  id: string;
  alias: string;
  label: string;
  model: string;
  /** Narration is tool-driven; a target without tool calling cannot be used. */
  supportsTools?: boolean;
};

export type ChatTargetsResult = {
  targets: ChatTargetOption[];
  selectedChatTargetId: string;
  /** False when the pinned alias no longer exists in the server config. */
  selectedTargetConfigured?: boolean;
  narrationFailure?: NarrationFailure;
};

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly retry = false) { super(message); }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new ApiError(data?.error || `Request failed (${response.status})`, response.status,
      !!data?.retry || !data || response.status >= 500 || [408, 425, 429].includes(response.status));
  }
  return data as T;
}

function post<T>(url: string, body: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  return request<T>(url, {
    method: "POST", signal,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
}

// A timer also works on older phone browsers without AbortSignal.timeout.
async function quickPost<T>(url: string, body: Record<string, unknown>, ms: number): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try { return await post<T>(url, body, controller.signal); }
  finally { clearTimeout(timer); }
}

let sequence = 0;
export function playbackSequence() {
  // A page refresh keeps the TV token, so an index starting at zero could
  // be older than the last report from the page it replaced.
  sequence = Math.max(sequence + 1, Math.round((performance.timeOrigin + performance.now()) * 1000));
  return sequence;
}

export const api = {
  tome: (id: string, hostToken: string, signal: AbortSignal) =>
    request<{ entries: TomeEntry[] }>(`/api/campaigns/${encodeURIComponent(id)}?tome=1&hostToken=${encodeURIComponent(hostToken)}`, { signal, cache: "no-store" }),
  listCampaigns: (signal?: AbortSignal) => request<{ campaigns: CampaignSummary[] }>("/api/campaigns", { signal }),
  createCampaign: (body: Record<string, unknown>) => post<{ campaign: Campaign }>("/api/campaigns", body),
  getCampaign: (id: string, host?: boolean, playerId?: string, hostToken?: string, seatToken?: string, signal?: AbortSignal) => {
    const qs = new URLSearchParams();
    if (host) qs.set("host", "1");
    if (playerId) qs.set("playerId", playerId);
    if (hostToken) qs.set("hostToken", hostToken);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<{ campaign: Campaign; hostActive?: boolean; hostSession?: { isLive: boolean } }>(
      `/api/campaigns/${encodeURIComponent(id)}${suffix}`,
      { signal, cache: "no-store", headers: seatToken ? { "x-seat-token": seatToken } : undefined }
    );
  },
  deleteCampaign: (id: string) =>
    request<{ success: boolean }>(`/api/campaigns/${encodeURIComponent(id)}`, { method: "DELETE" }),
  /** Pre-join projection: who's currently disconnected and reclaimable, with
   *  no story/message content leaked to someone who hasn't joined yet. */
  peekReconnect: (id: string, signal?: AbortSignal) =>
    request<{ id: string; title: string; status: string; reconnectable: { id: string; name: string; characterName?: string }[] }>(
      `/api/campaigns/${encodeURIComponent(id)}?peek=1`, { signal }
    ),
  join: (body: Record<string, unknown>, signal?: AbortSignal) =>
    post<{ campaignId: string; player: Player; isPartyLeader: boolean }>("/api/join", body, signal),
  chat: (body: Record<string, unknown>) => quickPost<{ campaign?: Campaign; error?: string; blocked?: string }>("/api/chat", body, 9000),
  party: (body: Record<string, unknown>, signal?: AbortSignal) => !signal && ["start", "claimHost", "resolveRound", "skipTurn", "retryFailedTurn"].includes(String(body.action))
    ? quickPost<{ campaign?: Campaign; error?: string }>("/api/party", body, 10000)
    : post<{ campaign?: Campaign; error?: string }>("/api/party", body, signal),
  setMusicTheme: (campaignId: string, theme: string | null, hostToken: string) =>
    post<{ campaign?: Campaign }>("/api/party", { campaignId, action: "setMusicTheme", theme: theme || "", hostToken }),
  listChatTargets: (campaignId: string) =>
    post<ChatTargetsResult>("/api/party", {
      campaignId,
      action: "listChatTargets"
    }),
  switchModel: (campaignId: string, playerId: string, targetId: string, reason?: string, seatToken?: string) =>
    post<{ campaign?: Campaign; error?: string }>("/api/party", {
      campaignId,
      action: "switchModel",
      playerId, seatToken,
      targetId,
      reason
    }),
  retryFailedTurn: (campaignId: string, playerId: string, seatToken?: string, failureAt?: string) =>
    quickPost<{ retrying: boolean; target: string }>("/api/party", {
      campaignId,
      action: "retryFailedTurn",
      playerId, seatToken, failureAt
    }, 10000),
  transferHost: (campaignId: string, playerId: string, targetPlayerId: string, seatToken?: string) =>
    post<{ campaign?: Campaign; error?: string }>("/api/party", {
      campaignId,
      action: "transferHost",
      playerId, seatToken,
      targetPlayerId
    }),
  housekeepingStatus: (campaignId: string) =>
    post<{ status: HousekeepingStatus }>("/api/party", {
      campaignId,
      action: "housekeepingStatus"
    }),
  retryHousekeeping: (campaignId: string, playerId: string, seatToken?: string) =>
    post<{ ran: boolean; status: HousekeepingStatus; error?: string }>("/api/party", {
      campaignId,
      action: "retryHousekeeping",
      playerId, seatToken
    }),
  generate: (body: Record<string, unknown>) => post<{ result: Record<string, any> }>("/api/generate", body),
  generateSceneImage: (campaignId: string, prompt: string) =>
    post<{ campaign: Campaign }>("/api/image", { campaignId, prompt }),
  listMusic: () =>
    request<{ tracks: string[]; byContext: Record<string, string[]>; sfx: string[] }>("/api/music")
};

/**
 * Polls a campaign with an adaptive cadence: quick while the DM is weaving,
 * relaxed when the table is idle. Pass host=true so the server records the
 * TV heartbeat (used to gate mid-session joins).
 */
export function useCampaignPoll(campaignId: string | null, host: boolean, playerId?: string, hostToken?: string, seatToken?: string) {
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [failures, setFailures] = useState(0);
  const [seatError, setSeatError] = useState<string>();
  const [hostActive, setHostActive] = useState(true);
  const [liveHost, setLiveHost] = useState(true);
  const refreshNow = useRef<() => Promise<void>>(async () => {});
  const refresh = useCallback(() => refreshNow.current(), []);

  useEffect(() => {
    if (!campaignId) return;
    let stopped = false, again = false, failed = 0;
    let timer: ReturnType<typeof setTimeout>;
    let active: AbortController | undefined;
    let flight: Promise<void> | undefined;
    setSeatError(undefined);
    setCampaign(null);
    setFailures(0);

    // One poll at a time. A refresh requested during a read gets a fresh
    // read after it, so a slow pre-action snapshot cannot win a race.
    const poll = async () => {
      clearTimeout(timer);
      do {
        again = false;
        active = new AbortController();
        const limit = setTimeout(() => active?.abort(), 8000);
        let delay = 1500;
        try {
          const { campaign: next, hostActive: hostUp, hostSession } =
            await api.getCampaign(campaignId, host, playerId, hostToken, seatToken, active.signal);
          if (stopped) return;
          failed = 0;
          setFailures(0);
          setCampaign(next);
          setHostActive(hostUp !== false);
          if (hostSession) setLiveHost(hostSession.isLive);
          delay = next.dmStatus || next.presenting?.active ? 1600 : next.status === "active" ? (host ? 1300 : 2400) : 2600;
        } catch (error) {
          if (stopped) return;
          if (error instanceof ApiError && !error.retry && (error.status === 404 || error.status === 409)) {
            setSeatError(error.message);
            setCampaign(null);
            stopped = true;
            return;
          }
          setFailures(++failed);
          delay = Math.min(6500, 700 * 2 ** Math.min(failed - 1, 4));
        } finally {
          clearTimeout(limit);
          active = undefined;
        }
        if (!again && !stopped) timer = setTimeout(start, delay + Math.random() * 250);
      } while (again && !stopped);
    };
    const start = () => {
      if (stopped) return Promise.resolve();
      if (flight) { again = true; return flight; }
      return flight = poll().finally(() => { flight = undefined; });
    };
    const wake = () => { if (!document.hidden) void start(); };
    const offline = () => { if (!stopped) { setFailures(n => Math.max(1, n)); active?.abort(); } };
    refreshNow.current = start;
    window.addEventListener("online", wake);
    window.addEventListener("offline", offline);
    window.addEventListener("pageshow", wake);
    document.addEventListener("visibilitychange", wake);
    void start();
    return () => {
      stopped = true;
      clearTimeout(timer);
      active?.abort();
      window.removeEventListener("online", wake);
      window.removeEventListener("offline", offline);
      window.removeEventListener("pageshow", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [campaignId, host, playerId, hostToken, seatToken]);

  return { campaign, refresh, lost: failures > 4, reconnecting: failures > 0, seatError, hostActive, liveHost };
}

export type StoredSeat = {
  campaignId: string;
  playerId: string;
  name: string;
  seatToken?: string;
  isPartyLeader?: boolean;
};

const SEAT_KEY = "mythweaver.seat";

export function loadSeat(): StoredSeat | null {
  try {
    const raw = localStorage.getItem(SEAT_KEY);
    if (!raw) return null;
    const seat = JSON.parse(raw) as StoredSeat;
    return seat.campaignId && seat.playerId ? seat : null;
  } catch {
    return null;
  }
}

export function saveSeat(seat: StoredSeat) {
  try {
    localStorage.setItem(SEAT_KEY, JSON.stringify(seat));
  } catch {
    // Private-mode storage failures are non-fatal; the player can rejoin by code.
  }
}

export function clearSeat(seat?: StoredSeat) {
  try {
    const stored = loadSeat();
    if (seat && stored && (seat.playerId !== stored.playerId || seat.campaignId !== stored.campaignId || seat.seatToken !== stored.seatToken)) return;
    localStorage.removeItem(SEAT_KEY);
  } catch {
    // ignore
  }
}

/** Player/NPC accent colors arrive as CSS names or hex from the AI. */
export function accentColor(value: string | undefined, fallback = "#c9a35c"): string {
  if (!value) return fallback;
  const v = value.trim();
  if (!v) return fallback;
  if (/^#[0-9a-f]{3,8}$/i.test(v)) return v;
  if (/^[a-z]+$/i.test(v)) return v;
  return fallback;
}

export function createSeatToken() {
  // getRandomValues works on plain HTTP LAN pages, where randomUUID may not.
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), byte => byte.toString(16).padStart(2, "0")).join("");
}

export function createActionId() {
  return `act_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

const TV_TOKEN_KEY = "mythweaver.tvToken";

/**
 * Per-TAB identity for a Host/TV view — deliberately sessionStorage, NOT
 * localStorage (which is shared across tabs and would defeat telling one TV
 * apart from another). Persists across a refresh of the same tab, cleared
 * when the tab closes, so reopening the same physical screen doesn't spuriously
 * look like a rival TV taking over.
 */
export function getTvToken(): string {
  const fresh = () => `tv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  try {
    let token = sessionStorage.getItem(TV_TOKEN_KEY);
    if (!token) {
      token = fresh();
      sessionStorage.setItem(TV_TOKEN_KEY, token);
    }
    return token;
  } catch {
    // Private-mode storage failures only affect the takeover-prompt UX (this
    // tab may look like a "new" TV on every remount) — never correctness, the
    // server still only ever treats one token as live at a time.
    return fresh();
  }
}
