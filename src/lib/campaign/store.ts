import { adoptSheet, fullRules, readEffects, readSheet } from "@/lib/rules/sheet";
import { mkdir, readFile, readdir, writeFile, appendFile, rm } from "fs/promises";
import { normalizeFacts, normalizeMarks } from "./cues";
import { SETTINGS } from "./setting";
import path from "path";
import {
  Ambience,
  AmbienceMood,
  Campaign,
  CampaignEnding,
  CampaignSummary,
  CampaignType,
  ChatMessage,
  Difficulty,
  DisplayEvent,
  EndingCastMember,
  EndingKind,
  Location,
  PendingAction,
  PlannedNpc,
  PlannedNpcArrival,
  PlannedNpcDisposition,
  Player,
  RollMode,
  SceneObject,
  StageEffect,
  StageEffectKind,
  StoryCharacter,
  SuggestedAction,
  TurnState
} from "./types";
import { createId, createJoinCode } from "@/lib/utils/ids";
import { MUSIC_THEMES, MusicTheme } from "./musicTheme";
import { normalizeCharacterVoices } from "@/lib/tts/casting";
import { prepareSpeechEvent, validatedSpeechParts } from "./speechParts";
import { normalizeSeatMoves } from "./seats";
import { mergeTomeEntries, tomeEntry, type TomeEntry } from "./tome";
import { normalizeAttacks, normalizePhases } from "./kit";
import { normalizeTasks } from "./tasks";
import { normalizeChronicle } from "./chronicle";
import { forgetTable, playbackOf, reportPlayback, withdrawMove } from "./live";
import { hasStory, isEligible, syncFocusedMirror, turnDeadline } from "./turns";
import { createHash } from "node:crypto";
import { AMBIENCE_SOUNDS, AMBIENCE_ACOUSTICS, AMBIENCE_VISUALS, EFFECT_KINDS, SFX_CUES } from "./stageCatalog";
import { decodeInlineImage, externalizeInlineImages, saveImageBuffer, writeFileAtomic } from "./assets";

const dataRoot = path.join(process.cwd(), "data", "campaigns");

type HostSession = { token: string; lastSeenAt: number };
const hostSessions: Map<string, HostSession> = ((globalThis as any).hostSessions ??= new Map<string, HostSession>());
const HOST_SESSION_STALE_MS = Math.max(5000, Number(process.env.HOST_SESSION_STALE_MS) || 15000);

/**
 * Passive per-poll heartbeat from a TV. Auto-adopts `token` as the live
 * session ONLY when nothing else currently holds it live (first open, or the
 * previous holder went stale) — never force-steals from a fresh rival, so a
 * second TV opening mid-session doesn't silently boot the first one. Callers
 * without a token (shouldn't happen post-migration) are treated as live for
 * back-compat rather than breaking the poll.
 */
export function touchHostSession(campaignId: string, token: string): { isLive: boolean } {
  if (!token) return { isLive: true };
  const existing = hostSessions.get(campaignId);
  const rivalFresh = !!existing && existing.token !== token && Date.now() - existing.lastSeenAt < HOST_SESSION_STALE_MS;
  if (rivalFresh) return { isLive: false };
  if (existing && existing.token !== token) reportPlayback(campaignId, { active: false });
  hostSessions.set(campaignId, { token, lastSeenAt: Date.now() });
  return { isLive: true };
}

/**
 * Explicit takeover: unconditionally installs `token` as the live session
 * regardless of a rival's freshness. Only reached after the user confirms the
 * "Already open on another screen — Take over?" prompt.
 */
export function claimHostSession(campaignId: string, token: string) {
  if (token && hostSessions.get(campaignId)?.token !== token) reportPlayback(campaignId, { active: false });
  if (token) hostSessions.set(campaignId, { token, lastSeenAt: Date.now() });
}

/**
 * Whether this token may act as the campaign's TV/Host screen — used to
 * authorize the stage controls and the TV's own telemetry on the party route.
 *
 * True when it IS the recorded session, when no session is recorded yet (a TV
 * that just opened hasn't claimed one, and its first calls must not be
 * rejected), and when the recorded rival has gone stale (a closed screen must
 * not lock out the one now in the room). Deliberately permissive: this is a
 * couch app on a LAN, and the point is that a party action carries *some* proof
 * of which surface it came from, not that the token is a secret.
 */
export function isHostSessionToken(campaignId: string, token: string): boolean {
  if (!token) return false;
  const existing = hostSessions.get(campaignId);
  if (!existing || existing.token === token) return true;
  return Date.now() - existing.lastSeenAt >= HOST_SESSION_STALE_MS;
}

export function isHostHeartbeatActive(campaignId: string): boolean {
  const session = hostSessions.get(campaignId);
  return !!session && Date.now() - session.lastSeenAt < HOST_SESSION_STALE_MS;
}

// A newly opened table gives controllers a full window to check in. A missing
// heartbeat after a restart is never evidence that an absent hero has returned.
const PLAYER_AWAY_MS = Math.max(8000, Number(process.env.PLAYER_AWAY_MS) || 20000);
// Distinct from PLAYER_AWAY_MS (which stays fast so a slow-loading phone never
// blocks other players' turns): this only delays the DM's "weave them out of
// the story" narration, so a real wifi blip — or a table resuming a session
// while phones are still reconnecting — has time to resolve before anyone's
// character is narratively parked somewhere.
export const DEPARTURE_WEAVE_GRACE_MS = Math.max(30_000, Number(process.env.DEPARTURE_WEAVE_GRACE_MS) || 120_000);
// A DM turn that never reaches its finally/catch (server restart, crashed
// process mid-retry) can leave dmStatus stuck forever, freezing every
// controller on reload (they hard-lock on dmStatus being set). Past this age,
// getCampaign clears it so the table can recover without host intervention.
const DM_STATUS_STALE_MS = Math.max(60_000, Number(process.env.DM_STATUS_STALE_MS) || 5 * 60_000);
// Shared by all route bundles in this server. A saved call from a previous
// process will never answer, however recent its last status update looks.
const runtime = globalThis as typeof globalThis & { __storySession?: string };
const session = runtime.__storySession ??= createId("server");
type PendingTurn = { payload?: NonNullable<Campaign["narrationFailure"]>["payload"] };
type SavedTurn = PendingTurn & { session: string };
type Heartbeat = { watchingSince: number; seen?: number; lapsed?: boolean };
const heartbeats: Map<string, Map<string, Heartbeat>> = ((globalThis as any).__seatHeartbeats ??= new Map());

function heartbeat(campaignId: string, playerId: string): Heartbeat {
  let seats = heartbeats.get(campaignId);
  if (!seats) heartbeats.set(campaignId, seats = new Map());
  let current = seats.get(playerId);
  if (!current) seats.set(playerId, current = { watchingSince: Date.now() });
  return current;
}

// Only a digest travels with the shared campaign. A superseded phone can
// neither keep its replacement online nor send a delayed leave on its behalf.
export function controllerHash(token: unknown): string | undefined {
  return typeof token === "string" && token.length > 0 && token.length <= 128
    ? createHash("sha256").update(token).digest("hex") : undefined;
}

export function ownsSeat(player: Player, token: unknown): boolean {
  return !player.controllerHash || player.controllerHash === controllerHash(token);
}

export function recordPlayerHeartbeat(campaignId: string, playerId: string, now = Date.now()) {
  if (!campaignId || !playerId) return;
  const beat = heartbeat(campaignId, playerId);
  // An entire room can lose connectivity or a slow turn can hold the lock
  // through an outage. Do not let the first new poll erase that interval.
  if (now - (beat.seen ?? beat.watchingSince) > PLAYER_AWAY_MS) beat.lapsed = true;
  beat.seen = now;
}

export function seatNeedsSync(campaignId: string, playerId: string): boolean {
  return !!heartbeats.get(campaignId)?.get(playerId)?.lapsed;
}

export function playerLastSeen(campaignId: string, playerId: string): number | undefined {
  return heartbeats.get(campaignId)?.get(playerId)?.seen;
}

export function seatIsAway(campaignId: string, player: Player, now = Date.now()): boolean {
  if (player.left) return true;
  const { seen, watchingSince } = heartbeat(campaignId, player.id);
  if (seen === undefined && player.away) return true;
  return now - (seen ?? watchingSince) > PLAYER_AWAY_MS;
}

/** A missing player must not hold a timer or leave a move to be played on return. */
export function leaveSeat(campaign: Campaign, player: Player, deliberate = false) {
  player.away = true;
  player.awaySince ??= Date.now();
  if (deliberate) {
    player.left = true;
    heartbeats.get(campaign.id)?.delete(player.id);
  }
  withdrawMove(campaign.id, player.id);
  for (const loc of campaign.locations || []) {
    if (loc.pendingActions) delete loc.pendingActions[player.id];
    const turn = loc.turnState;
    if (turn?.mode === "exploration" && !Object.keys(loc.pendingActions || {}).length) turn.deadlineAt = undefined;
    if (turn?.mode === "combat" && !campaign.players.some(p => p.locationId === loc.id && isEligible(p))) {
      turn.deadlineAt = undefined;
    }
  }
  syncFocusedMirror(campaign);
}

/** A paused fight gets a fresh timer when its first able hero comes back. */
export function resumeCombatTimers(campaign: Campaign) {
  for (const loc of campaign.locations || []) {
    const turn = loc.turnState;
    if (turn?.mode === "combat" && !turn.advancePending && !turn.deadlineAt && campaign.players.some(p => p.locationId === loc.id && isEligible(p))) {
      turn.deadlineAt = turnDeadline();
    }
  }
  syncFocusedMirror(campaign);
}

/** Reconcile every seat together under the campaign lock. Never change whether
 * the story has written someone out here. Only a committed story can do that. */
export function reconcilePresence(campaign: Campaign) {
  const wentAway: Player[] = [], returned: Player[] = [];
  let repaired = false;
  const now = Date.now();
  for (const player of campaign.players) {
    const away = seatIsAway(campaign.id, player, now);
    const beat = heartbeat(campaign.id, player.id);
    if (beat.lapsed && !away && !player.away && campaign.status === "active") {
      // No poll observed the gap. Withdraw only unplayed choices. The seat
      // can return immediately without spending a departure or a story turn.
      leaveSeat(campaign, player);
      const turn = campaign.locations?.find(l => l.id === player.locationId)?.turnState;
      if (turn?.mode === "combat" && turn.activeId === player.id) turn.deadlineAt = undefined;
    }
    beat.lapsed = false;
    if (away && !player.away) {
      leaveSeat(campaign, player);
      wentAway.push(player);
    } else if (away && player.awaySince == null) {
      // Old saves can have an away flag without a clock.
      player.awaySince = now;
      repaired = true;
    } else if (!away && player.away) {
      player.away = false;
      if (!player.wovenOut) player.awaySince = undefined;
      returned.push(player);
    }
  }
  if (returned.length) {
    // A party can move to another place (even another fight) during an
    // absence. Leave occupied split groups and paused encounters intact.
    const focus = getFocusedLocation(campaign);
    const occupied = new Set(campaign.players.filter(p => !returned.includes(p) && isEligible(p)).map(p => p.locationId));
    for (const p of returned) {
      const previous = getPlayerLocation(campaign, p.id);
      if (!occupied.has(previous.id) && occupied.has(focus.id) && previous.turnState?.mode !== "combat") {
        p.locationId = focus.id;
        p.zoneId = undefined;
      }
    }
    resumeCombatTimers(campaign);
  }
  const notify = (players: Player[], singular: string, plural: string) => {
    if (!players.length) return;
    const names = players.map(p => p.characterName || p.name);
    const content = names.length === 1 ? names[0] + singular : names.join(", ") + plural;
    safePushDisplayEvent(campaign, { type: "system", speaker: "SYSTEM", content, about: players.map(p => p.id) });
  };
  notify(wentAway, " slips from the weave — disconnected.", " disconnected from the table.");
  notify(returned, " returns to the table.", " reconnected to the table.");
  return repaired || wentAway.length + returned.length > 0;
}

class Mutex {
  private queue: Promise<void> = Promise.resolve();

  /** A controller can retry while a long model turn owns the lock. A timed
   * out waiter only releases its slot, it can never claim a seat later. */
  async acquireWithin(ms: number): Promise<(() => void) | undefined> {
    let timer: ReturnType<typeof setTimeout>;
    let expired = false;
    const timeout = new Promise<undefined>(resolve => {
      timer = setTimeout(() => { expired = true; resolve(undefined); }, ms);
    });
    const queued = this.acquire().then(release => {
      clearTimeout(timer);
      if (expired) { release(); return undefined; }
      return release;
    });
    return Promise.race([queued, timeout]);
  }

  async acquire(): Promise<() => void> {
    let release: () => void = () => {};
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    const current = this.queue;
    this.queue = next;
    await current;
    return release;
  }
}

const locks: Map<string, Mutex> = ((globalThis as any).locks ??= new Map<string, Mutex>());

// A phone that comes back while tools are running must not see a provisional
// ending, hit or relocation that may roll back. Share only progress until the
// storyteller commits. The model and its tools still see their latest work.
type TurnDraft = { checkpoint: Campaign; working: Campaign };
const activeDrafts: Map<string, TurnDraft> = ((globalThis as any).__turnDrafts ??= new Map<string, TurnDraft>());

export function startCampaignDraft(campaignId: string, campaign: Campaign) {
  const checkpoint = cloneCampaignWithPrivateState(campaign);
  activeDrafts.set(campaignId, { checkpoint, working: checkpoint });
}

export function getCampaignDraft(campaignId: string): Campaign | undefined {
  return activeDrafts.get(campaignId)?.working;
}

export function finishCampaignDraft(campaignId: string) {
  activeDrafts.delete(campaignId);
}


export function getCampaignLock(campaignId: string): Mutex {
  let lock = locks.get(campaignId);
  if (!lock) {
    lock = new Mutex();
    locks.set(campaignId, lock);
  }
  return lock;
}

function campaignDir(id: string) {
  if (!id || id !== safeSegment(id)) throw new Error("Invalid campaign id");
  return path.join(dataRoot, id);
}

function campaignFile(id: string) {
  return path.join(campaignDir(id), "campaign.json");
}

function environmentFile(id: string) {
  return path.join(campaignDir(id), "environment.json");
}

function castPlanFile(id: string) {
  return path.join(campaignDir(id), "cast-plan.json");
}

function setPrivateCastPlan(campaign: Campaign, castPlan: PlannedNpc[]) {
  Object.defineProperty(campaign, "castPlan", {
    value: castPlan,
    writable: true,
    configurable: true,
    enumerable: false
  });
}

function cloneCampaignWithPrivateState(campaign: Campaign): Campaign {
  const clone = JSON.parse(JSON.stringify(campaign)) as Campaign;
  setPrivateCastPlan(clone, JSON.parse(JSON.stringify(campaign.castPlan || [])) as PlannedNpc[]);
  return clone;
}

function safeSegment(value: string) {
  return value.replace(/[^a-zA-Z0-9_-]/g, "");
}

export function safeCampaignRelativePath(filePath: string) {
  const candidate = filePath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!candidate || candidate.split("/").includes("..") || path.win32.isAbsolute(candidate)) {
    throw new Error("Unsafe campaign file path");
  }
  const clean = path.posix.normalize(candidate).replace(/^(\.\/)+/, "");
  if (!clean || clean === ".") throw new Error("Unsafe campaign file path");
  return clean;
}

export async function ensureDataRoot() {
  await mkdir(dataRoot, { recursive: true });
}

// A group scanning the same code should read the archive once. Never cache a
// result past the overlapping requests; seat limits are checked under the lock.
let listing: Promise<CampaignSummary[]> | undefined;
export function listCampaigns(): Promise<CampaignSummary[]> {
  return listing ??= scanCampaigns().finally(() => { listing = undefined; });
}

async function scanCampaigns(): Promise<CampaignSummary[]> {
  await ensureDataRoot();
  const entries = await readdir(dataRoot, { withFileTypes: true });
  const campaigns = await Promise.all(
    entries
      .filter((entry) => entry.isDirectory())
      .map(async (entry): Promise<CampaignSummary | null> => {
        try {
          const campaign = await getCampaign(entry.name, "table");
          return {
            id: campaign.id,
            title: campaign.title,
            joinCode: campaign.joinCode,
            status: campaign.status,
            updatedAt: campaign.updatedAt,
            playerCount: campaign.players.length,
            hostActiveAt: campaign.hostActiveAt,
            isHostActive: campaign.status === "active" && isHostHeartbeatActive(campaign.id),
            campaignType: campaign.campaignType,
            isRandomized: campaign.isRandomized,
            campaignLength: campaign.campaignLength,
            rulesMode: campaign.rulesMode,
            difficulty: campaign.difficulty,
            rollMode: campaign.rollMode,
            endingKind: campaign.ending?.kind
          };
        } catch {
          return null;
        }
      })
  );
  return campaigns
    .filter((campaign): campaign is CampaignSummary => campaign !== null)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function createCampaign(
  title: string,
  startingStory: string,
  castPlan?: PlannedNpc[],
  isRandomized?: boolean,
  campaignLength?: string,
  rulesMode?: "casual" | "full",
  campaignType?: CampaignType,
  difficulty?: Difficulty | string,
  rollMode?: RollMode | string,
  ttsVoiceId?: string
) {
  await ensureDataRoot();
  const now = new Date().toISOString();
  const cleanStory = startingStory.trim();

  const validDifficulty: Difficulty[] = ["easy", "medium", "hard", "insane"];
  const validRollMode: RollMode[] = ["light", "standard", "heavy", "all"];
  const resolvedDifficulty: Difficulty = validDifficulty.includes(difficulty as Difficulty)
    ? (difficulty as Difficulty)
    : "medium";
  const resolvedRollMode: RollMode = validRollMode.includes(rollMode as RollMode)
    ? (rollMode as RollMode)
    : "standard";

  const campaign: Campaign = {
    id: createId("campaign"),
    title: title.trim() || "Untitled Adventure",
    joinCode: createJoinCode(),
    status: "lobby",
    hostStartedAt: now,
    players: [],
    startingStory: cleanStory,
    storyCharacters: [],
    rulesMode: rulesMode || "casual",
    difficulty: resolvedDifficulty,
    rollMode: resolvedRollMode,
    currentScene: cleanStory || "A quiet chamber where legends begin. The air is thick with anticipation.",
    overview: "Gathering players. Prepare for adventure...",
    displayEvents: [
      {
        id: createId("event"),
        type: "system",
        speaker: "Host",
        content: cleanStory || "A quiet chamber where legends begin. The air is thick with anticipation.",
        createdAt: now
      }
    ],
    suggestedActions: defaultSuggestedActions(),
    playerActions: {},
    partyActions: [],
    memory: cleanStory,
    images: [],
    portraits: [],
    messages: cleanStory
      ? [{ id: createId("msg"), role: "user", name: "Setup", content: cleanStory, createdAt: now }]
      : [],
    campaignType: campaignType === "dnd" ? "dnd" : "tabletop",
    isRandomized: !!isRandomized,
    campaignLength: (campaignLength as any) || "auto",
    showQuestOnTV: true,
    showQuestOnController: true,
    showPartyInventories: false,
    showPartyAbilities: false,
    showHeroAbilities: true,
    showNpcInventories: false,
    showNpcAbilities: false,
    ttsEnabled: true,
    ttsVoiceId,
    ttsVolume: 1,
    ttsCharacterVoices: {},
    ttsBatchId: undefined,
    createdAt: now,
    updatedAt: now
  };

  setPrivateCastPlan(campaign, normalizeCastPlan(castPlan));

  // D&D is always fantasy. Non-D&D campaigns leave the theme unset here and
  // let the DM AI pick the score before the lobby opens (see chooseCampaignTheme).
  campaign.musicTheme = campaignType === "dnd" ? "fantasy" : undefined;

  await mkdir(campaignDir(campaign.id), { recursive: true });
  await saveCampaign(campaign);
  // notes.md is the DM's free-form worldbuilding scratchpad — durable lore, NPC
  // relationships, hidden threads and secrets that don't fit the short in-context
  // memory line. (storyline.md holds the structured arc; quest_log.md holds the
  // player-facing objectives.) Seed it with a header explaining its purpose so a
  // brand-new campaign folder isn't just a bare title.
  await writeCampaignTextFile(
    campaign.id,
    "notes.md",
    `# ${campaign.title} — DM world notes\n\n> Free-form scratchpad for lore, NPC ties, secrets, and foreshadowing.\n> The arc lives in storyline.md; player objectives live in quest_log.md.\n\n${campaign.memory}\n`
  );
  return campaign;
}

// Only disk commits block readers. An overlapping burst of controller polls
// shares a read, never a mutable campaign object. If a write starts between
// campaign.json and environment.json, retry so a seat and its location agree.
const ioState = globalThis as typeof globalThis & {
  __tableWrites?: Map<string, Promise<void>>;
  __tableReads?: Map<string, Promise<Campaign>>;
};
const writes = ioState.__tableWrites ??= new Map<string, Promise<void>>();
const reads = ioState.__tableReads ??= new Map<string, Promise<Campaign>>();

export async function getCampaign(id: string, view: "table" | "turn" = "turn"): Promise<Campaign> {
  for (;;) {
    const before = writes.get(id);
    if (before) await before;
    if (writes.get(id) !== before) continue;
    const draft = activeDrafts.get(id);
    let current = view === "table" ? draft?.checkpoint : draft?.working;
    if (!current) {
      const read = reads.get(id) ?? loadCampaign(id).finally(() => { if (reads.get(id) === read) reads.delete(id); });
      reads.set(id, read);
      current = await read;
      if (writes.get(id) !== before || activeDrafts.has(id)) continue;
    }
    const campaign = cloneCampaignWithPrivateState(current);
    if (draft && view === "table") {
      campaign.dmStatus = draft.working.dmStatus ?? campaign.dmStatus;
      campaign.dmPhase = draft.working.dmPhase ?? campaign.dmPhase;
    }
    if (playbackOf(id)?.active && hostSessions.has(id) && !isHostHeartbeatActive(id)) reportPlayback(id, { active: false });
    campaign.presenting = playbackOf(id);
    return campaign;
  }
}

async function loadCampaign(id: string): Promise<Campaign> {
  const raw = await readFile(campaignFile(id), "utf8");
  let parsed: Partial<Campaign> & { inFlight?: SavedTurn };
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(`Campaign ${id} save is corrupt (invalid JSON in campaign.json): ${err instanceof Error ? err.message : String(err)}`);
  }
  try {
    const environment = JSON.parse(await readFile(environmentFile(id), "utf8")) as Record<string, any>;
    parsed.locations = environment.locations;
    parsed.focusedLocationId = environment.focusedLocationId;
    parsed.activeLocationId = environment.activeLocationId;
    for (const player of parsed.players || []) {
      const position = environment.playerPositions?.[player.id];
      if (position) Object.assign(player, position);
    }
    for (const npc of parsed.storyCharacters || []) {
      const position = environment.npcPositions?.[npc.id];
      if (position) Object.assign(npc, position);
    }
  } catch {
    // Legacy saves keep environment state in campaign.json and migrate on save.
  }
  if (raw.includes("data:image/")) {
    // Saves from before images moved to disk carry base64 inline; lift them
    // out now (files are content-hashed, so this is idempotent) and the next
    // save writes the slim JSON.
    await externalizeInlineImages(id, parsed).catch((err) => console.error(`[Store] Could not externalize inline images for ${id}:`, err));
  }
  let castPlan: unknown = (parsed as Campaign).castPlan;
  try {
    castPlan = JSON.parse(await readFile(castPlanFile(id), "utf8"));
  } catch {
    // Older campaigns have no private cast-plan file.
  }
  const campaign = normalizeCampaign(parsed);
  setPrivateCastPlan(campaign, normalizeCastPlan(castPlan));
  if (campaign.dmStatus) {
    const updatedAt = Date.parse(campaign.updatedAt || "");
    const interrupted = parsed.inFlight ? parsed.inFlight.session !== session : updatedAt < Date.now() - process.uptime() * 1000;
    if (interrupted || !Number.isFinite(updatedAt) || Date.now() - updatedAt > DM_STATUS_STALE_MS) {
      campaign.dmStatus = undefined;
      campaign.dmPhase = undefined;
      if (parsed.inFlight?.payload) {
        campaign.narrationFailure = {
          at: campaign.updatedAt, targetId: campaign.selectedChatTargetId || "default", code: "interrupted",
          message: "The server stopped before the storyteller finished. You can retry this turn.",
          payload: parsed.inFlight.payload
        };
      }
    }
  }
  try {
    campaign.questLog = await readCampaignTextFile(id, "quest_log.md");
  } catch {
    // Ignore if quest_log.md does not exist yet
  }
  try {
    campaign.storyline = await readCampaignTextFile(id, "storyline.md");
  } catch {
    // Ignore if storyline.md does not exist yet (written on the opening turn)
  }
  return campaign;
}

export async function saveCampaign(campaign: Campaign, pendingTurn?: PendingTurn) {
  campaign.updatedAt = new Date().toISOString();
  if (hasStory(campaign)) campaign.storyStarted = true;

  // A partial provider response belongs only to this process. The disk
  // checkpoint stays at the last complete turn until finishCampaignDraft.
  const draft = activeDrafts.get(campaign.id);
  if (draft) {
    draft.working = cloneCampaignWithPrivateState(campaign);
    return;
  }
  reads.delete(campaign.id);
  const previous = writes.get(campaign.id) ?? Promise.resolve();
  const commit = previous.then(() => commitCampaign(campaign, pendingTurn));
  // Retain a version token even after completion. Errors go to the writer,
  // never poison future reads or block the next save.
  writes.set(campaign.id, commit.catch(() => undefined));
  await commit;
}

async function commitCampaign(campaign: Campaign, pendingTurn?: PendingTurn) {
  await mkdir(campaignDir(campaign.id), { recursive: true });
  await writeCampaignStateFiles(campaign, pendingTurn);
  // Keep history off the polling path. A journal failure must never fail a
  // submitted move. The next save catches up from the live event window.
  await archiveTome(campaign).catch((error) => console.warn("Could not update the Tome", error?.code));
}

const archivedThrough = new Map<string, string>();

/** A director edit replaces the old text in place when the journal is read. */
export async function archiveTomeEdit(campaign: Campaign, event: DisplayEvent) {
  const entry = JSON.stringify(tomeEntry(event, campaign.locations));
  await appendFile(path.join(campaignDir(campaign.id), "tome.jsonl"), `\n${entry}`, "utf8");
}

export async function readTome(id: string): Promise<TomeEntry[]> {
  const raw = await readFile(path.join(campaignDir(id), "tome.jsonl"), "utf8").catch((error) => {
    if (error.code === "ENOENT") return "";
    throw error;
  });
  const events: TomeEntry[] = [];
  for (const line of raw.split("\n")) {
    if (!line) continue;
    try {
      const event = JSON.parse(line) as TomeEntry;
      if (event?.id) events.push(event);
    } catch { /* Ignore an interrupted append, keep the rest of the book. */ }
  }
  return mergeTomeEntries([], events);
}

async function archiveTome({ id, displayEvents, locations }: Campaign) {
  const last = displayEvents.at(-1)?.id;
  if (!last || last === archivedThrough.get(id)) return;
  const through = archivedThrough.get(id) ?? (await readTome(id)).at(-1)?.id;
  const fresh = displayEvents.slice(displayEvents.findIndex((event) => event.id === through) + 1);
  if (fresh.length) {
    const lines = fresh.map((event) => JSON.stringify(tomeEntry(event, locations))).join("\n");
    await appendFile(path.join(campaignDir(id), "tome.jsonl"), `\n${lines}`, "utf8");
  }
  archivedThrough.set(id, last);
}

async function writeCampaignStateFiles(campaign: Campaign, pendingTurn?: PendingTurn) {
  const campaignState = JSON.parse(JSON.stringify(campaign)) as Campaign & { inFlight?: SavedTurn };
  // The recovery prompt is disk-only until a restart interrupts the call.
  if (pendingTurn) campaignState.inFlight = { ...pendingTurn, session };
  // Never persist base64 images, whichever code path set them.
  await externalizeInlineImages(campaign.id, campaignState);
  delete campaignState.castPlan;
  delete campaignState.presenting;
  delete campaignState.locations;
  delete campaignState.focusedLocationId;
  delete campaignState.activeLocationId;
  for (const player of campaignState.players) {
    delete player.locationId;
    delete player.zoneId;
  }
  for (const npc of campaignState.storyCharacters) {
    delete npc.locationId;
    delete npc.zoneId;
  }
  await writeFileAtomic(campaignFile(campaign.id), JSON.stringify(campaignState, null, 2));
  await writeFileAtomic(castPlanFile(campaign.id), JSON.stringify(campaign.castPlan || [], null, 2));
  const environment = {
    version: 1,
    focusedLocationId: campaign.focusedLocationId,
    activeLocationId: campaign.activeLocationId,
    locations: campaign.locations || [],
    playerPositions: Object.fromEntries(campaign.players.map((p) => [p.id, { locationId: p.locationId, zoneId: p.zoneId }])),
    npcPositions: Object.fromEntries(campaign.storyCharacters.map((n) => [n.id, { locationId: n.locationId, zoneId: n.zoneId }]))
  };
  await writeFileAtomic(environmentFile(campaign.id), JSON.stringify(environment, null, 2));
}

export function isValidImageUrl(url: string | undefined | null): boolean {
  if (!url) return false;
  const u = url.trim();
  return u.startsWith("http://") || u.startsWith("https://") || u.startsWith("/") || u.startsWith("data:");
}

export function safePushDisplayEvent(campaign: Campaign, event: Omit<DisplayEvent, "id" | "createdAt"> & { id?: string; createdAt?: string }) {
  event = prepareSpeechEvent({ ...event, id: event.id || "", createdAt: event.createdAt || "" });
  const contentTrimmed = String(event.content || "").trim();

  // Enforce deduplication for narration and dialogue events
  // Two blows in a fight may read alike and still both happen.
  if (!event.quick && (event.type === "narration" || event.type === "dialogue")) {
    if (!contentTrimmed) return;
    const isDuplicate = campaign.displayEvents.slice(-15).some((e) => {
      return (e.type === "narration" || e.type === "dialogue") &&
             e.speaker === event.speaker &&
             String(e.content || "").trim() === contentTrimmed;
    });
    if (isDuplicate) {
      return; // Skip duplicate narration/dialogue
    }
  }

  campaign.displayEvents.push({
    id: event.id || createId("event"),
    type: event.type,
    speaker: event.speaker,
    playerId: event.playerId,
    content: event.content !== undefined ? contentTrimmed : undefined,
    about: event.about?.length ? event.about : undefined,
    locationId: event.locationId || campaign.focusedLocationId,
    ttsBatchId: event.ttsBatchId,
    echo: event.echo || undefined,
    ...(event.quick ? { quick: true } : {}),
    speechParts: validatedSpeechParts(event.speechParts, contentTrimmed),
    dice: event.dice,
    itemUsed: event.itemUsed,
    abilityUsed: event.abilityUsed,
    effect: event.effect ? normalizeBeatEffect(event.effect) : undefined,
    marks: normalizeMarks(event.marks),
    facts: normalizeFacts(event.facts),
    createdAt: event.createdAt || new Date().toISOString()
  });

  if (event.type === "narration" || event.type === "dialogue") campaign.storyStarted = true;
  campaign.displayEvents = campaign.displayEvents.slice(-80);
  return campaign.displayEvents[campaign.displayEvents.length - 1];
}

export async function appendMessage(campaign: Campaign, message: Omit<ChatMessage, "id" | "createdAt">) {
  campaign.messages.push({ ...message, id: createId("msg"), createdAt: new Date().toISOString() });
  await saveCampaign(campaign);
}

export function defaultSuggestedActions(): SuggestedAction[] {
  return [];
}

function normalizeCampaign(raw: Partial<Campaign> & { suggestedActions?: unknown[]; playerActions?: unknown; partyActions?: unknown[]; displayEvents?: unknown[] }): Campaign {
  const now = new Date().toISOString();
  const players = Array.isArray(raw.players) ? raw.players.map((player) => normalizePlayer(player as Partial<Player>, now)) : [];
  // Full D&D heroes always have a sheet; those saved before there were any get one that fits what they were.
  if (fullRules({ campaignType: normalizeCampaignType(raw), rulesMode: raw.rulesMode })) players.forEach(adoptSheet);
  const currentScene = String(raw.currentScene || "The adventure has not begun.");
  const status: Campaign["status"] =

    raw.status === "active" ? "active" : raw.status === "completed" ? "completed" : "lobby";
  const isCampaignActive = status === "active";
  const suggestedActions = normalizeSuggestedActions(raw.suggestedActions, !isCampaignActive && status !== "completed");
  const validDifficulty: Difficulty[] = ["easy", "medium", "hard", "insane"];
  const validRollMode: RollMode[] = ["light", "standard", "heavy", "all"];
  const normalized: Campaign = {
    id: String(raw.id || createId("campaign")),
    title: String(raw.title || "Untitled Adventure"),
    joinCode: String(raw.joinCode || createJoinCode()).toUpperCase(),
    status,
    hostStartedAt: raw.hostStartedAt,
    hostActiveAt: raw.hostActiveAt,
    partyLeaderId: raw.partyLeaderId || players[0]?.id,
    // Normalize the selected narration target alias: keep it as a trimmed
    // string or undefined. Unknown aliases are tolerated here and resolved
    // to the default at request time by resolveChatTarget(), so a stale
    // selection on an old save can never brick narration.
    selectedChatTargetId: typeof raw.selectedChatTargetId === "string" && raw.selectedChatTargetId.trim()
      ? raw.selectedChatTargetId.trim()
      : undefined,
    players,
    startingStory: String(raw.startingStory || raw.memory || ""),
    moveReceipts: Array.isArray(raw.moveReceipts) ? raw.moveReceipts.filter(id => typeof id === "string").slice(-96) : undefined,
    attackReceipts: Array.isArray(raw.attackReceipts) ? raw.attackReceipts.filter(r => r &&
      typeof r.key === "string" && typeof r.signature === "string" && r.result && typeof r.result === "object" && !Array.isArray(r.result)).slice(-64) : undefined,
    tasks: normalizeTasks(raw.tasks),
    chronicle: normalizeChronicle(raw.chronicle),
    threads: Array.isArray(raw.threads) ? raw.threads.map(String).filter(Boolean).slice(0, 12) : undefined,
    storyCharacters: Array.isArray(raw.storyCharacters) ? raw.storyCharacters.map(normalizeStoryCharacter) : [],
    currentScene,
    overview: String(raw.overview || currentScene),
    displayEvents: normalizeDisplayEvents(raw.displayEvents, currentScene, now),
    storyStarted: raw.storyStarted === true || undefined,
    suggestedActions,
    playerActions: normalizePlayerActions(raw.playerActions, players, suggestedActions, !isCampaignActive && status !== "completed"),
    partyActions: normalizeOptionalSuggestedActions(raw.partyActions),
    turnState: normalizeTurnState((raw as any).turnState),
    pendingActions: normalizePendingActions((raw as any).pendingActions),
    locations: normalizeLocations((raw as any).locations),
    focusedLocationId: typeof (raw as any).focusedLocationId === "string" ? (raw as any).focusedLocationId : undefined,
    activeLocationId: typeof (raw as any).activeLocationId === "string" ? (raw as any).activeLocationId : undefined,
    memory: String(raw.memory || ""),
    images: Array.isArray(raw.images) ? raw.images : [],
    portraits: Array.isArray(raw.portraits) ? raw.portraits : [],
    currentImageUrl: raw.currentImageUrl,
    sceneDescription: typeof raw.sceneDescription === "string" ? raw.sceneDescription : undefined,
    setting: SETTINGS.find((s) => s === raw.setting),
    directionTurnId: typeof raw.directionTurnId === "string" ? raw.directionTurnId : undefined,
    musicCueId: typeof raw.musicCueId === "string" ? raw.musicCueId : undefined,
    backdropRequest: raw.backdropRequest && typeof raw.backdropRequest.id === "string" && typeof raw.backdropRequest.scene === "string" &&
      typeof raw.backdropRequest.prompt === "string" && typeof raw.backdropRequest.startedAt === "string" &&
      ["pending", "ready", "failed", "superseded"].includes(raw.backdropRequest.status) ? raw.backdropRequest : undefined,
    backdropReview: raw.backdropReview && typeof raw.backdropReview.scene === "string" && typeof raw.backdropReview.description === "string" &&
      typeof raw.backdropReview.imageUrl === "string" ? raw.backdropReview : undefined,
    backdropScene: raw.backdropScene ? String(raw.backdropScene) : undefined,
    ambience: normalizeAmbience(raw.ambience),
    effects: normalizeEffects(raw.effects),
    presenceRetryAt: typeof raw.presenceRetryAt === "number" ? raw.presenceRetryAt : undefined,
    presenceRetry: raw.presenceRetry && typeof raw.presenceRetry.locationId === "string" && Array.isArray(raw.presenceRetry.ids)
      ? { locationId: raw.presenceRetry.locationId, ids: raw.presenceRetry.ids.filter(id => typeof id === "string") } : undefined,
    dmStatus: raw.dmStatus ? String(raw.dmStatus) : undefined,
    dmPhase: raw.dmPhase && typeof raw.dmPhase === "string" ? raw.dmPhase : undefined,
    seatMoves: normalizeSeatMoves(raw.seatMoves, players),
    storySummary: typeof raw.storySummary === "string" ? raw.storySummary.slice(0, 20_000) : undefined,
    housekeeping: (() => {
      const h = raw.housekeeping as Partial<NonNullable<Campaign["housekeeping"]>> | undefined;
      if (!h || typeof h !== "object") return undefined;
      return {
        consecutiveFailures: Math.max(0, Number(h.consecutiveFailures) || 0),
        lastAttemptAt: typeof h.lastAttemptAt === "string" ? h.lastAttemptAt : undefined,
        lastSuccessAt: typeof h.lastSuccessAt === "string" ? h.lastSuccessAt : undefined,
        lastFailureAt: typeof h.lastFailureAt === "string" ? h.lastFailureAt : undefined,
        cooldownUntil: typeof h.cooldownUntil === "string" ? h.cooldownUntil : undefined,
        lastFailedFingerprint: typeof h.lastFailedFingerprint === "string" ? h.lastFailedFingerprint : undefined,
        lastReasons: Array.isArray(h.lastReasons) ? h.lastReasons.map(String).slice(0, 8) : undefined,
        npcCount: Number.isFinite(Number(h.npcCount)) ? Number(h.npcCount) : undefined,
        memoryChars: Number.isFinite(Number(h.memoryChars)) ? Number(h.memoryChars) : undefined,
        staleCount: Number.isFinite(Number(h.staleCount)) ? Math.max(0, Math.round(Number(h.staleCount))) : undefined,
        targetModel: typeof h.targetModel === "string" ? h.targetModel.slice(0, 120) : undefined,
        // Re-scrub on load: an error string persisted by an older build never
        // went through the credential scrubber.
        lastError: typeof h.lastError === "string" ? scrubLogText(h.lastError, 200) : undefined,
        lastErrorCode: typeof h.lastErrorCode === "string" ? h.lastErrorCode.slice(0, 60) : undefined
      };
    })(),
    narrationFailure: (() => {
      const f = raw.narrationFailure as Partial<NonNullable<Campaign["narrationFailure"]>> | undefined;
      if (!f || typeof f !== "object" || typeof f.message !== "string") return undefined;
      const payload = f.payload && typeof f.payload === "object" ? f.payload : undefined;
      return {
        at: typeof f.at === "string" ? f.at : new Date().toISOString(),
        targetId: typeof f.targetId === "string" && f.targetId.trim() ? f.targetId.trim() : "default",
        status: Number.isFinite(Number(f.status)) ? Number(f.status) : undefined,
        code: typeof f.code === "string" ? f.code.slice(0, 60) : undefined,
        message: scrubLogText(f.message, 400),
        step: Number.isFinite(Number(f.step)) ? Math.max(0, Math.round(Number(f.step))) : undefined,
        payload: payload && typeof payload.action === "string" && payload.action.trim()
          ? {
              playerName: String(payload.playerName || "The Party"),
              action: String(payload.action),
              playerIds: Array.isArray(payload.playerIds) ? payload.playerIds.map(String) : undefined,
              locationId: typeof payload.locationId === "string" ? payload.locationId : undefined
            }
          : undefined
      };
    })(),
    messages: Array.isArray(raw.messages) ? raw.messages : [],
    campaignType: normalizeCampaignType(raw),
    musicTheme: MUSIC_THEMES.includes(raw.musicTheme as MusicTheme) ? raw.musicTheme : undefined,
    musicThemeOverride: MUSIC_THEMES.includes(raw.musicThemeOverride as MusicTheme) ? raw.musicThemeOverride : undefined,
    isRandomized: !!raw.isRandomized,
    campaignLength: raw.campaignLength || "auto",
    rulesMode: raw.rulesMode === "full" ? "full" : "casual",
    difficulty: validDifficulty.includes(raw.difficulty as Difficulty) ? (raw.difficulty as Difficulty) : "medium",
    rollMode: validRollMode.includes(raw.rollMode as RollMode) ? (raw.rollMode as RollMode) : "standard",
    ending: normalizeEnding(raw.ending),
    storyline: raw.storyline,
    questLog: raw.questLog,
    showQuestOnTV: raw.showQuestOnTV !== undefined ? !!raw.showQuestOnTV : true,
    showQuestOnController: raw.showQuestOnController !== undefined ? !!raw.showQuestOnController : true,
    showPartyInventories: raw.showPartyInventories !== undefined ? !!raw.showPartyInventories : false,
    showHeroAbilities: raw.showHeroAbilities !== false,
    showPartyAbilities: raw.showPartyAbilities !== undefined ? !!raw.showPartyAbilities : false,
    showNpcInventories: raw.showNpcInventories !== undefined ? !!raw.showNpcInventories : false,
    showNpcAbilities: raw.showNpcAbilities !== undefined ? !!raw.showNpcAbilities : false,
    // TTS settings: enabled defaults to true (old saves keep narrating), the
    // voice id is kept as a trimmed nonempty string or undefined, and volume
    // is clamped to 0..1 with a default of 1.
    ttsEnabled: raw.ttsEnabled !== undefined ? !!raw.ttsEnabled : true,
    ttsVoiceId: typeof raw.ttsVoiceId === "string" && raw.ttsVoiceId.trim() ? raw.ttsVoiceId.trim() : undefined,
    ttsVolume: Number.isFinite(Number(raw.ttsVolume)) ? Math.max(0, Math.min(1, Number(raw.ttsVolume))) : 1,
    ttsCharacterVoices: normalizeCharacterVoices(raw.ttsCharacterVoices),
    // Transient in-memory registry pointer (not durable): trim or drop.
    ttsBatchId: typeof raw.ttsBatchId === "string" && raw.ttsBatchId.trim() ? raw.ttsBatchId.trim() : undefined,
    createdAt: String(raw.createdAt || now),
    updatedAt: String(raw.updatedAt || now)
  };
  ensureLocations(normalized);
  return normalized;
}

const AMBIENCE_MOODS: AmbienceMood[] = ["calm", "tense", "adrenaline", "battle", "boss", "mystery", "dread", "triumph", "wonder", "somber", "outro"];
const ENDING_KINDS: EndingKind[] = ["victory", "defeat", "bittersweet", "escape", "draw", "cliffhanger"];

function normalizeEndingStats(raw: unknown): CampaignEnding["stats"] {
  if (!Array.isArray(raw)) return undefined;
  const stats = raw
    .filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
    .map((item) => ({
      label: String(item.label || "").trim(),
      value: String(item.value ?? "").trim()
    }))
    .filter((item) => item.label && item.value)
    .slice(0, 8);
  return stats.length ? stats : undefined;
}

function normalizeEndingCast(raw: unknown): EndingCastMember[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const cast = raw
    .filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
    .map((item) => {
      const member: EndingCastMember = {
        playerId: typeof item.playerId === "string" && item.playerId.trim() ? item.playerId.trim() : undefined,
        name: typeof item.name === "string" && item.name.trim() ? item.name.trim() : undefined,
        title: typeof item.title === "string" && item.title.trim() ? item.title.trim() : undefined,
        deed: typeof item.deed === "string" ? item.deed.trim().slice(0, 120) || undefined : undefined,
        fate: typeof item.fate === "string" && item.fate.trim() ? item.fate.trim() : undefined,
        stats: normalizeEndingStats(item.stats)?.slice(0, 4)
      };
      return member;
    })
    // Keep an entry only if it can be matched to a player and carries something.
    .filter((m) => (m.playerId || m.name) && (m.title || m.deed || m.fate || m.stats))
    .slice(0, 12);
  return cast.length ? cast : undefined;
}

function normalizeEnding(raw: unknown): CampaignEnding | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const item = raw as Partial<CampaignEnding>;
  const kind = ENDING_KINDS.includes(item.kind as EndingKind) ? (item.kind as EndingKind) : "bittersweet";
  const title = typeof item.title === "string" && item.title.trim() ? item.title.trim() : "The End";
  const summary = typeof item.summary === "string" && item.summary.trim() ? item.summary.trim() : "The saga closes.";
  return {
    kind,
    title,
    summary,
    worldFate: typeof item.worldFate === "string" && item.worldFate.trim() ? item.worldFate.trim().slice(0, 160) : undefined,
    legacy: typeof item.legacy === "string" ? item.legacy.trim().slice(0, 180) || undefined : undefined,
    epitaph: typeof item.epitaph === "string" && item.epitaph.trim() ? item.epitaph.trim().slice(0, 120) : undefined,
    endedAt: String(item.endedAt || new Date().toISOString()),
    highlights: Array.isArray(item.highlights)
      ? item.highlights.map(String).map((h) => h.trim()).filter(Boolean).slice(0, 12)
      : undefined,
    stats: normalizeEndingStats(item.stats),
    cast: normalizeEndingCast(item.cast)
  };
}

/** Valid, de-duplicated, at most 3; "none" (or nothing) means the light mood baseline only. */
export function normalizeAmbienceVisuals(raw: unknown): Ambience["visuals"] {
  if (!Array.isArray(raw)) return undefined;
  const picked = Array.from(new Set(raw.map(String)))
    .filter((v): v is NonNullable<Ambience["visuals"]>[number] => (AMBIENCE_VISUALS as readonly string[]).includes(v) && v !== "none")
    .slice(0, 3);
  return picked.length ? picked : undefined;
}

function normalizeAmbience(raw: unknown): Ambience | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const item = raw as Partial<Ambience>;
  const mood = AMBIENCE_MOODS.includes(item.mood as AmbienceMood) ? (item.mood as AmbienceMood) : "calm";
  const intensity = Math.max(0, Math.min(1, Number(item.intensity ?? 0.5)));
  const sounds = Array.isArray(item.sounds)
    ? item.sounds.filter((sound): sound is NonNullable<Ambience["sounds"]>[number] => AMBIENCE_SOUNDS.includes(sound as NonNullable<Ambience["sounds"]>[number])).slice(0, 2)
    : undefined;
  const acoustics = Array.isArray(item.acoustics)
    ? item.acoustics.filter((acoustic): acoustic is NonNullable<Ambience["acoustics"]>[number] => AMBIENCE_ACOUSTICS.includes(acoustic as NonNullable<Ambience["acoustics"]>[number])).slice(0, 2)
    : undefined;
  const visuals = normalizeAmbienceVisuals(item.visuals);
  return {
    mood,
    intensity: Number.isFinite(intensity) ? intensity : 0.5,
    note: typeof item.note === "string" ? item.note : undefined,
    sounds: sounds?.length ? sounds : undefined,
    acoustics: acoustics?.length ? acoustics : undefined,
    visuals,
    updatedAt: String(item.updatedAt || new Date().toISOString())
  };
}

function normalizeEffects(raw: unknown): StageEffect[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
    .map((item) => {
      const repeatRaw = Number(item.repeat ?? 1);
      const delayRaw = Number(item.delayMs ?? 0);
      const kind = EFFECT_KINDS.includes(item.kind as StageEffectKind) ? (item.kind as StageEffectKind) : undefined;
      const cues = Array.isArray(item.cues)
        ? item.cues.map(String).filter((cue): cue is import("./types").SfxCue => SFX_CUES.includes(cue as import("./types").SfxCue)).slice(0, 4)
        : undefined;
      return {
        id: String(item.id || createId("fx")),
        kind,
        cues: cues?.length ? cues : undefined,
        strength: Math.max(0, Math.min(1, Number(item.strength ?? 0.6))) || 0.6,
        repeat: Number.isFinite(repeatRaw) ? Math.max(1, Math.min(12, Math.round(repeatRaw))) : undefined,
        delayMs: Number.isFinite(delayRaw) ? Math.max(0, Math.min(10000, Math.round(delayRaw))) : undefined,
        createdAt: String(item.createdAt || new Date().toISOString())
      };
    })
    .filter((item) => item.kind || item.cues?.length)
    .slice(-12);
}

/**
 * Validate a beat-linked effect (DisplayEvent.effect) from untrusted model
 * output. Returns undefined when both the visual and cues are missing/invalid
 * so a bad payload simply drops the effect rather than firing a random one.
 */
export function normalizeBeatEffect(raw: unknown): import("./types").BeatEffect | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const item = raw as Record<string, unknown>;
  const visual = EFFECT_KINDS.includes(item.visual as StageEffectKind) ? item.visual as StageEffectKind : undefined;
  const cues = Array.isArray(item.cues)
    ? item.cues.map(String).filter((cue): cue is import("./types").SfxCue => SFX_CUES.includes(cue as import("./types").SfxCue)).slice(0, 4)
    : undefined;
  if (!visual && !cues?.length) return undefined;
  const strengthRaw = Number(item.strength ?? 0.6);
  const repeatRaw = Number(item.repeat ?? 1);
  const delayRaw = Number(item.delayMs ?? 0);
  return {
    visual,
    cues: cues?.length ? cues : undefined,
    strength: Number.isFinite(strengthRaw) ? Math.max(0, Math.min(1, strengthRaw)) : 0.6,
    repeat: Number.isFinite(repeatRaw) ? Math.max(1, Math.min(12, Math.round(repeatRaw))) : undefined,
    delayMs: Number.isFinite(delayRaw) ? Math.max(0, Math.min(10000, Math.round(delayRaw))) : undefined
  };
}

export function pushStageEffect(
  campaign: Campaign,
  kind: StageEffectKind,
  strength: number,
  opts?: { repeat?: number; delayMs?: number }
) {
  if (!campaign.effects) campaign.effects = [];
  const repeat = opts?.repeat != null && Number.isFinite(opts.repeat)
    ? Math.max(1, Math.min(8, Math.round(opts.repeat)))
    : undefined;
  const delayMs = opts?.delayMs != null && Number.isFinite(opts.delayMs)
    ? Math.max(0, Math.min(5000, Math.round(opts.delayMs)))
    : undefined;
  campaign.effects.push({
    id: createId("fx"),
    kind,
    strength: Math.max(0, Math.min(1, strength)),
    repeat,
    delayMs,
    createdAt: new Date().toISOString()
  });
  campaign.effects = campaign.effects.slice(-12);
}

export function pushStageSfx(
  campaign: Campaign,
  cues: import("./types").SfxCue[],
  opts?: { visual?: StageEffectKind; strength?: number; repeat?: number; delayMs?: number }
) {
  if (!campaign.effects) campaign.effects = [];
  const repeat = opts?.repeat != null && Number.isFinite(opts.repeat)
    ? Math.max(1, Math.min(12, Math.round(opts.repeat)))
    : undefined;
  const delayMs = opts?.delayMs != null && Number.isFinite(opts.delayMs)
    ? Math.max(0, Math.min(10000, Math.round(opts.delayMs)))
    : undefined;
  campaign.effects.push({
    id: createId("sfx"),
    kind: opts?.visual,
    cues: cues.slice(0, 4),
    strength: Math.max(0, Math.min(1, opts?.strength ?? 0.6)),
    repeat,
    delayMs,
    createdAt: new Date().toISOString()
  });
  campaign.effects = campaign.effects.slice(-12);
}

/** Seal the campaign with a win/loss/draw/cliffhanger/bittersweet/escape ending and clear controller actions. */
export function endCampaign(
  campaign: Campaign,
  payload: {
    kind: string;
    title: string;
    summary: string;
    worldFate?: string;
    legacy?: string;
    epitaph?: string;
    highlights?: string[];
    stats?: Array<{ label: string; value: string }>;
    cast?: unknown;
  }
) {
  const kind = ENDING_KINDS.includes(payload.kind as EndingKind) ? (payload.kind as EndingKind) : "bittersweet";
  const title = (payload.title || "The End").trim() || "The End";
  const summary = (payload.summary || "The saga closes.").trim() || "The saga closes.";
  const legacy = typeof payload.legacy === "string" ? payload.legacy.trim().slice(0, 180) || undefined : undefined;
  const worldFate = typeof payload.worldFate === "string" ? payload.worldFate.trim().slice(0, 160) || undefined : undefined;
  const epitaph = typeof payload.epitaph === "string" ? payload.epitaph.trim().slice(0, 120) || undefined : undefined;
  const highlights = Array.isArray(payload.highlights)
    ? payload.highlights.map(String).map((h) => h.trim()).filter(Boolean).slice(0, 12)
    : undefined;
  const stats = normalizeEndingStats(payload.stats);
  const cast = normalizeEndingCast(payload.cast);
  const endedAt = new Date().toISOString();
  campaign.status = "completed";
  campaign.ending = { kind, title, summary, worldFate, legacy, epitaph, endedAt, highlights, stats, cast };
  campaign.ambience = {
    mood: "outro",
    intensity: 0.7,
    note: title,
    updatedAt: endedAt
  };
  campaign.suggestedActions = [];
  campaign.partyActions = [];
  campaign.playerActions = {};
  campaign.turnState = { mode: "exploration" };
  campaign.pendingActions = {};
  for (const player of campaign.players) {
    campaign.playerActions[player.id] = [];
  }
  // Stand every location down. The campaign-level turnState cleared above is
  // only the focused location's mirror, so without this a finished saga can
  // still report "combat, round 4" at some other location — with a dead enemy
  // holding the turn and lock-ins pending for a scene that no longer exists.
  for (const location of campaign.locations || []) {
    location.turnState = { mode: "exploration" };
    location.pendingActions = {};
  }
  // Reconcile the NPC roster so the outro, the cast readout, and the saved
  // campaign agree with each other. `canAct` is the enforced gate, `status` is
  // free-text flavor, and mid-fight they drift apart: a foe drops to 0 HP (or a
  // pooled group is wiped to zero) while its entry still reads as able. Nothing
  // acts after the credits roll, so settle that here rather than leaving the
  // final state self-contradictory.
  for (const npc of campaign.storyCharacters) {
    const hp = (npc.stats || []).find((stat) => stat.name.toUpperCase() === "HP");
    const wipedGroup = npc.isGroup === true && npc.count === 0;
    const downed = (hp !== undefined && hp.value <= 0) || wipedGroup;
    if (!downed || npc.canAct === false) continue;
    npc.canAct = false;
    if (!npc.conditions?.length) npc.conditions = [wipedGroup ? "wiped out" : "dead"];
    if (!npc.status) npc.status = wipedGroup ? "Wiped out" : "Dead";
  }
  safePushDisplayEvent(campaign, {
    type: "system",
    speaker: "SYSTEM",
    content: `The saga ends - ${kind.toUpperCase()}: ${title}`
  });
}

function normalizeCampaignType(raw: Partial<Campaign>): CampaignType {
  if (raw.campaignType === "dnd" || raw.campaignType === "tabletop") return raw.campaignType;
  return raw.rulesMode === "full" ? "dnd" : "tabletop";
}

function normalizeStoryCharacter(char: any): StoryCharacter {
  return {
    id: String(char.id || createId("character")),
    name: String(char.name || "NPC"),
    description: String(char.description || ""),
    claimedByPlayerId: char.claimedByPlayerId,
    portraitUrl: char.portraitUrl,
    status: char.status,
    inventory: Array.isArray(char.inventory) ? char.inventory.map(String) : [],
    abilities: Array.isArray(char.abilities) ? char.abilities.map(String) : [],
    stats: Array.isArray(char.stats) ? char.stats.map((s: any) => ({
      name: String(s.name || "Stat"),
      value: Number(s.value ?? 0),
      maxValue: Number(s.maxValue ?? 10),
      color: s.color ? String(s.color) : undefined
    })) : [],
    color: char.color ? String(char.color) : undefined,
    isGroup: char.isGroup === true || undefined,
    count: Number.isFinite(Number(char.count)) ? Math.max(0, Math.round(Number(char.count))) : undefined,
    maxCount: Number.isFinite(Number(char.maxCount)) ? Math.max(0, Math.round(Number(char.maxCount))) : undefined,
    conditions: Array.isArray(char.conditions) ? char.conditions.map(String) : undefined,
    canAct: typeof char.canAct === "boolean" ? char.canAct : undefined,
    locationId: char.locationId ? String(char.locationId) : undefined,
    ...fightFields(char),
    ...(Number.isFinite(char.saves) ? { saves: char.saves } : {}),
    ...Object.fromEntries((["resists", "weak", "immune"] as const).filter((k) => Array.isArray(char[k])).map((k) => [k, char[k]!.map(String)])),
    ...(normalizePhases(char.phases) ? { phases: normalizePhases(char.phases) } : {}),
    ...(typeof char.creature === "string" ? { creature: char.creature } : {}),
    ...(readEffects(char.effects) ? { effects: readEffects(char.effects) } : {}),
    ...(typeof char.swift === "boolean" ? { swift: char.swift } : {}),
    ...(char.ally === true ? { ally: true } : {}),
    ...(typeof char.unitOf === "string" ? { unitOf: char.unitOf } : {}),
    ...(char.plan && typeof char.plan.text === "string" ? { plan: { text: char.plan.text, move: ["defend", "other"].includes(char.plan.move) ? char.plan.move : "attack", ...(typeof char.plan.targetId === "string" ? { targetId: char.plan.targetId } : {}) } } : {})
  };
}

/** Where somebody stands and what they fight with. Left out when unknown, so older saves read the same. */
function fightFields(one: { zoneId?: unknown; defense?: unknown; attacks?: unknown }) {
  const attacks = normalizeAttacks(one.attacks), defense = Number(one.defense);
  return {
    ...(typeof one.zoneId === "string" && one.zoneId ? { zoneId: one.zoneId } : {}),
    ...(one.defense !== undefined && Number.isFinite(defense) ? { defense } : {}),
    ...(attacks ? { attacks } : {})
  };
}

const PLANNED_NPC_DISPOSITIONS: PlannedNpcDisposition[] = ["friendly", "neutral", "suspicious", "hostile", "conflicted"];
const PLANNED_NPC_ARRIVALS: PlannedNpcArrival[] = ["opening", "early", "middle", "late"];

export function normalizeCastPlan(value: unknown): PlannedNpc[] {
  if (!Array.isArray(value)) return [];
  const text = (input: unknown, max: number) => String(input || "").trim().slice(0, max);
  return value.map((entry: any) => {
    const disposition = String(entry?.disposition || "neutral").toLowerCase() as PlannedNpcDisposition;
    const arrival = String(entry?.arrival || "early").toLowerCase() as PlannedNpcArrival;
    const requestedId = text(entry?.id, 160);
    return {
      id: /^[a-zA-Z0-9_-]+$/.test(requestedId) ? requestedId : createId("planned-npc"),
      name: text(entry?.name || "Stranger", 100) || "Stranger",
      biography: text(entry?.biography || entry?.description, 1_500),
      traits: Array.isArray(entry?.traits) ? entry.traits.map((trait: unknown) => text(trait, 120)).filter(Boolean).slice(0, 8) : [],
      motive: text(entry?.motive, 600),
      disposition: PLANNED_NPC_DISPOSITIONS.includes(disposition) ? disposition : "neutral",
      role: text(entry?.role || "wildcard", 100) || "wildcard",
      arrival: PLANNED_NPC_ARRIVALS.includes(arrival) ? arrival : "early",
      introductionTrigger: text(entry?.introductionTrigger, 600),
      appearance: text(entry?.appearance, 600),
      introduced: entry?.introduced === true || undefined,
      introducedAt: typeof entry?.introducedAt === "string" ? entry.introducedAt : undefined
    };
  }).slice(0, 16);
}

/**
 * Resolve a public NPC, or promote a matching private plan entry into the live
 * roster. The plan metadata remains private so the DM keeps motives and future
 * intent after the character appears.
 */
export function resolveOrPromoteNpc(
  campaign: Campaign,
  update: Record<string, any>,
  fallbackLocationId: string
): StoryCharacter | undefined {
  const updateId = String(update.id || update.plannedNpcId || "").trim();
  const plain = (name: string) => name.trim().toLowerCase().replace(/’/g, "'");
  const renameFrom = plain(String(update.renameFrom || ""));
  const updateName = String(update.name || "").trim();
  const normalizedName = plain(updateName);
  const existing =
    (updateId ? campaign.storyCharacters.find((npc) => npc.id === updateId) : undefined) ||
    (renameFrom ? campaign.storyCharacters.find((npc) => plain(npc.name) === renameFrom) : undefined) ||
    (normalizedName ? campaign.storyCharacters.find((npc) => plain(npc.name) === normalizedName) : undefined);
  // An army the app sorted into units may still be called by its old name. That
  // speaks to its front ranks, and what it says of the whole does not fit them.
  const units = normalizedName ? campaign.storyCharacters.filter((npc) => npc.unitOf && plain(npc.name).startsWith(`${normalizedName}'`)) : [];
  const front = existing?.unitOf ? (units.includes(existing) ? existing : undefined) : existing ? undefined : units[0];
  if (front) for (const field of ["name", "description", "isGroup", "count", "maxCount", "stats"]) delete update[field];
  if (existing || front) return existing || front;

  const plannedId = String(update.plannedNpcId || update.id || "").trim();
  const planned = (campaign.castPlan || []).find((npc) =>
    !npc.introduced && ((plannedId && npc.id === plannedId) || (normalizedName && npc.name.trim().toLowerCase() === normalizedName))
  );
  if (!planned) return undefined;

  planned.introduced = true;
  planned.introducedAt = new Date().toISOString();
  const npc: StoryCharacter = {
    id: planned.id,
    name: updateName || planned.name,
    description: typeof update.description === "string" && update.description.trim()
      ? update.description.trim()
      : planned.appearance,
    status: typeof update.status === "string" && update.status.trim() ? update.status : "Present",
    locationId: typeof update.locationId === "string" && update.locationId.trim()
      ? update.locationId.trim()
      : fallbackLocationId,
    inventory: [],
    abilities: [],
    stats: []
  };
  campaign.storyCharacters.push(npc);
  return npc;
}

function normalizePlayer(player: Partial<Player>, now: string): Player {
  return {
    id: String(player.id || createId("player")),
    name: String(player.name || "Player"),
    characterName: player.characterName,
    background: player.background,
    personality: player.personality,
    portraitUrl: player.portraitUrl,
    portraitPrompt: player.portraitPrompt,
    status: player.status,
    joinedAt: player.joinedAt || now,
    inventory: Array.isArray(player.inventory) ? player.inventory : [],
    abilities: Array.isArray(player.abilities) ? player.abilities : [],
    notes: String(player.notes || ""),
    stats: Array.isArray(player.stats) ? player.stats.map(s => ({
      name: String(s.name || "Stat"),
      value: Number(s.value ?? 0),
      maxValue: Number(s.maxValue ?? 10),
      color: s.color ? String(s.color) : undefined
    })) : [
      { name: "HP", value: 20, maxValue: 20, color: "red" }
    ],
    color: player.color ? String(player.color) : undefined,
    conditions: Array.isArray(player.conditions) ? player.conditions.map(String) : undefined,
    canAct: typeof player.canAct === "boolean" ? player.canAct : undefined,
    lastSeenAt: Number.isFinite(Number(player.lastSeenAt)) ? Number(player.lastSeenAt) : undefined,
    controllerHash: typeof player.controllerHash === "string" ? player.controllerHash : undefined,
    left: player.left === true || undefined,
    arrivalPending: player.arrivalPending === true || undefined,
    away: typeof player.away === "boolean" ? player.away : undefined,
    awaySince: Number.isFinite(Number(player.awaySince)) ? Number(player.awaySince) : undefined,
    wovenOut: typeof player.wovenOut === "boolean" ? player.wovenOut : undefined,
    locationId: player.locationId ? String(player.locationId) : undefined,
    ...fightFields(player),
    ...(readSheet(player.sheet) ? { sheet: readSheet(player.sheet) } : {}),
    ...(readEffects(player.effects) ? { effects: readEffects(player.effects) } : {}),
    ...(typeof player.swift === "boolean" ? { swift: player.swift } : {})
  };
}

function normalizeDisplayEvents(events: unknown[] | undefined, fallbackScene: string, now: string): DisplayEvent[] {
  if (!Array.isArray(events) || events.length === 0) {
    return [{ id: createId("event"), type: "scene", speaker: "Narrator", content: fallbackScene, createdAt: now }];
  }

  return events.map((event) => {
    const item = event as Partial<DisplayEvent>;
    const type = ["narration", "dialogue", "playerAction", "dice", "scene", "system"].includes(String(item.type)) ? item.type : "narration";
    return {
      id: String(item.id || createId("event")),
      type: type as DisplayEvent["type"],
      speaker: item.speaker,
      playerId: item.playerId,
      content: item.content,
      about: Array.isArray(item.about) && item.about.length ? item.about.map(String) : undefined,
      locationId: typeof item.locationId === "string" ? item.locationId : undefined,
      ttsBatchId: typeof item.ttsBatchId === "string" ? item.ttsBatchId : undefined,
      echo: item.echo === true || undefined,
      ...(item.quick === true ? { quick: true } : {}),
      speechParts: validatedSpeechParts(item.speechParts, String(item.content || "")),
      dice: item.dice,
      itemUsed: item.itemUsed,
      abilityUsed: item.abilityUsed,
      effect: item.effect ? normalizeBeatEffect(item.effect) : undefined,
      marks: normalizeMarks(item.marks),
      facts: normalizeFacts(item.facts),
      createdAt: String(item.createdAt || now)
    };
  }).slice(-80);
}

function normalizePlayerActions(rawActions: unknown, players: Player[], fallback: SuggestedAction[], useFallback = true) {
  const result: Record<string, SuggestedAction[]> = {};
  const input = rawActions && typeof rawActions === "object" ? rawActions as Record<string, unknown> : {};
  for (const player of players) {
    const playerInput = input[player.id] as unknown[] | undefined;
    if (playerInput !== undefined) {
      result[player.id] = normalizeSuggestedActions(playerInput, useFallback);
    } else {
      result[player.id] = useFallback ? fallback : [];
    }
  }
  return result;
}

function normalizeSuggestedActions(actions: unknown[] | undefined, useFallback = true): SuggestedAction[] {
  if (!Array.isArray(actions) || actions.length === 0) return useFallback ? defaultSuggestedActions() : [];
  return actions.map((action) => {
    if (typeof action === "string") return { title: action, prompt: action };
    const item = action as Partial<SuggestedAction>;
    return { title: String(item.title || item.prompt || "Act"), prompt: String(item.prompt || item.title || "Act") };
  }).slice(0, 6);
}

function normalizeOptionalSuggestedActions(actions: unknown[] | undefined): SuggestedAction[] {
  if (!Array.isArray(actions) || actions.length === 0) return [];
  return normalizeSuggestedActions(actions, false);
}

function normalizeTurnState(raw: any): TurnState | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const mode = raw.mode === "combat" ? "combat" : "exploration";
  return {
    mode,
    order: Array.isArray(raw.order) ? [...new Set<string>(raw.order.map(String))] : undefined,
    activeId: typeof raw.activeId === "string" ? raw.activeId : undefined,
    advancePending: (mode === "combat" && raw.advancePending === true) || undefined,
    round: Number.isFinite(Number(raw.round)) ? Math.max(0, Math.round(Number(raw.round))) : undefined,
    deadlineAt: typeof raw.deadlineAt === "string" ? raw.deadlineAt : undefined,
    ...(mode === "combat" && raw.classic === true ? {
      classic: true,
      foes: strings(raw.foes), log: strings(raw.log), braced: strings(raw.braced), aided: strings(raw.aided),
      ...(strings(raw.jumped).length ? { jumped: strings(raw.jumped) } : {}),
      rolls: Object.fromEntries(Object.entries(raw.rolls || {}).filter(([, n]) => Number.isFinite(n))) as Record<string, number>,
      announced: raw.announced === true || undefined,
      ...(raw.spent && typeof raw.spent === "object" ? { spent: raw.spent } : {}),
      telling: raw.telling === "round" || raw.telling === "end" ? raw.telling : undefined
    } : {})
  };
}
const strings = (raw: unknown): string[] => (Array.isArray(raw) ? raw.map(String) : []);

/**
 * Presence gate is stale-checked at read time rather than here: a raw shape
 * is trusted structurally, but callers should still ignore an old updatedAt
 * (see PRESENTING_STALE_MS) so a closed/crashed TV can never permanently lock
 * the controllers.
 */
export const DEFAULT_LOCATION_ID = "loc_default";

function normalizeSceneObjects(raw: any): SceneObject[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((o): SceneObject | null => {
      if (typeof o === "string") return { name: o.trim() };
      if (!o || typeof o !== "object") return null;
      const name = String(o.name || "").trim();
      if (!name) return null;
      return {
        name,
        note: typeof o.note === "string" ? o.note : undefined,
        takeable: typeof o.takeable === "boolean" ? o.takeable : undefined,
        kind: ["item", "container", "interactable", "obstacle", "clue", "furniture", "other"].includes(o.kind) ? o.kind : undefined,
        zoneId: typeof o.zoneId === "string" ? o.zoneId : undefined,
        traits: Array.isArray(o.traits) ? o.traits.map(String).filter(Boolean).slice(0, 12) : undefined,
        state: o.state && typeof o.state === "object" && !Array.isArray(o.state) ? o.state : undefined
      };
    })
    .filter((o): o is SceneObject => !!o)
    .slice(0, 30);
}

function normalizeLocations(raw: any): Location[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: Location[] = [];
  for (const l of raw) {
    if (!l || typeof l !== "object") continue;
    const id = String(l.id || "").trim();
    if (!id) continue;
    out.push({
      id,
      name: String(l.name || "A place").trim(),
      description: typeof l.description === "string" ? l.description : undefined,
      objects: normalizeSceneObjects(l.objects),
      cover: Array.isArray(l.cover) ? l.cover.map(String).filter(Boolean).slice(0, 20) : [],
      exits: Array.isArray(l.exits) ? l.exits.map(String).filter(Boolean).slice(0, 20) : [],
      zones: Array.isArray(l.zones) ? l.zones.map((z: any) => ({
        id: String(z.id || "").trim(),
        name: String(z.name || "").trim(),
        description: typeof z.description === "string" ? z.description : undefined,
        adjacentZoneIds: Array.isArray(z.adjacentZoneIds) ? z.adjacentZoneIds.map(String).filter(Boolean) : []
      })).filter((z: any) => z.id && z.name).slice(0, 20) : undefined,
      connections: Array.isArray(l.connections) ? l.connections.map((c: any) => ({
        destinationId: String(c.destinationId || "").trim(),
        label: typeof c.label === "string" ? c.label : undefined,
        travelTime: typeof c.travelTime === "string" ? c.travelTime : undefined,
        communication: ["open", "shouting", "blocked"].includes(c.communication) ? c.communication : undefined
      })).filter((c: any) => c.destinationId).slice(0, 20) : undefined,
      hazards: Array.isArray(l.hazards) ? l.hazards.map(String).filter(Boolean).slice(0, 20) : undefined,
      imageId: typeof l.imageId === "string" ? l.imageId : undefined,
      backdropScene: typeof l.backdropScene === "string" ? l.backdropScene : undefined,
      ambience: normalizeAmbience(l.ambience),
      turnState: normalizeTurnState(l.turnState),
      pendingActions: normalizePendingActions(l.pendingActions),
      partyActions: Array.isArray(l.partyActions) ? normalizeOptionalSuggestedActions(l.partyActions) : undefined,
      setting: SETTINGS.find((s) => s === l.setting),
      lastSeen: typeof l.lastSeen === "string" ? l.lastSeen.slice(0, 400) : undefined,
      lastBeatAt: typeof l.lastBeatAt === "string" ? l.lastBeatAt : undefined,
      createdAt: String(l.createdAt || new Date().toISOString())
    });
  }
  return out.length ? out : undefined;
}

/**
 * Guarantee the campaign has ≥1 location and that every player/NPC and the
 * focus point to a real one. Idempotent — the default location keeps a stable
 * id, so calling this on every load doesn't churn ids. Migrates legacy saves
 * (single implicit scene) into the locations model.
 */
export function ensureLocations(campaign: Campaign): Campaign {
  if (!Array.isArray(campaign.locations)) campaign.locations = [];
  if (campaign.locations.length === 0) {
    const imageId = campaign.currentImageUrl
      ? (campaign.images || []).find((img) => img.url === campaign.currentImageUrl)?.id
      : undefined;
    campaign.locations.push({
      id: DEFAULT_LOCATION_ID,
      name: campaign.currentScene || "The scene",
      description: campaign.overview || undefined,
      objects: [],
      cover: [],
      exits: [],
      imageId,
      backdropScene: campaign.backdropScene,
      ambience: campaign.ambience,
      turnState: campaign.turnState || { mode: "exploration" },
      pendingActions: campaign.pendingActions,
      createdAt: campaign.createdAt || new Date().toISOString()
    });
  }
  const ids = new Set(campaign.locations.map((l) => l.id));
  if (!campaign.focusedLocationId || !ids.has(campaign.focusedLocationId)) {
    campaign.focusedLocationId = campaign.locations[0].id;
  }
  // Somebody whose place is unknown is with the story, not back where it began.
  const fallback = campaign.focusedLocationId;
  // A stale spotlight (deleted/renamed location) heals itself lazily —
  // getActiveLocation() repairs it against the occupied set.
  if (campaign.activeLocationId && !ids.has(campaign.activeLocationId)) {
    campaign.activeLocationId = undefined;
  }
  for (const p of campaign.players) {
    if (!p.locationId || !ids.has(p.locationId)) p.locationId = fallback;
  }
  for (const c of campaign.storyCharacters) {
    if (!c.locationId || !ids.has(c.locationId)) c.locationId = fallback;
  }
  return campaign;
}

/** The location the TV is currently showing. Always returns one (ensures first). */
export function getFocusedLocation(campaign: Campaign): Location {
  ensureLocations(campaign);
  return (
    campaign.locations!.find((l) => l.id === campaign.focusedLocationId) || campaign.locations![0]
  );
}

/**
 * Cut the TV to a location: point focus at it and restore its backdrop, scene
 * text, and ambience so the shared screen shows that group's world. Also mirrors
 * the location's turn state up to the campaign (for the TV/host watchers).
 */
export function applyFocus(campaign: Campaign, loc: Location) {
  ensureLocations(campaign);
  if (campaign.focusedLocationId !== loc.id) {
    // Keep what the place being left looks like, so the TV can still show it.
    persistFocusedLocation(campaign);
    const leaving = campaign.locations!.find((l) => l.id === campaign.focusedLocationId);
    if (leaving && campaign.overview?.trim() && campaign.overview !== leaving.description) leaving.lastSeen = campaign.overview.trim().slice(0, 400);
    campaign.partyActions = loc.partyActions || [];
    campaign.sceneDescription = loc.description || undefined;
    // Only on arrival, and sooner what was last going on here than the scenery:
    // staying put must never replace what the storyteller just said.
    campaign.overview = loc.lastSeen || loc.description?.trim() || campaign.overview;
    campaign.setting = loc.setting;
    campaign.backdropReview = undefined;
    if (campaign.backdropRequest?.status === "pending") campaign.backdropRequest.status = "superseded";
  }
  campaign.focusedLocationId = loc.id;
  if (loc.name) campaign.currentScene = loc.name;
  if (loc.imageId) {
    const img = (campaign.images || []).find((i) => i.id === loc.imageId);
    if (img) campaign.currentImageUrl = img.url;
  }
  if (loc.ambience) campaign.ambience = loc.ambience;
  campaign.backdropScene = loc.backdropScene;
  // Mirror the focused location's live turn state up to the campaign.
  campaign.turnState = loc.turnState;
  campaign.pendingActions = loc.pendingActions;
}

/**
 * Save whatever backdrop/ambience the campaign currently shows back INTO the
 * focused location, so when the DM later cuts away and returns, applyFocus can
 * restore it instantly (no repaint). Call after a turn's backdrop reconcile.
 */
export function persistFocusedLocation(campaign: Campaign) {
  ensureLocations(campaign);
  const loc =
    campaign.locations!.find((l) => l.id === campaign.focusedLocationId) || campaign.locations![0];
  if (!loc) return;
  if (campaign.currentImageUrl) {
    const img = (campaign.images || []).find((i) => i.url === campaign.currentImageUrl);
    if (img) loc.imageId = img.id;
  }
  if (typeof campaign.backdropScene === "string") loc.backdropScene = campaign.backdropScene;
  if (campaign.ambience) loc.ambience = campaign.ambience;
  loc.partyActions = campaign.partyActions;
  loc.setting = campaign.setting;
}

/** The location a given player is in (falls back to the focused one). */
export function getPlayerLocation(campaign: Campaign, playerId: string): Location {
  ensureLocations(campaign);
  const player = campaign.players.find((p) => p.id === playerId);
  return (
    campaign.locations!.find((l) => l.id === player?.locationId) || getFocusedLocation(campaign)
  );
}

function normalizePendingActions(raw: any): Record<string, PendingAction> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: Record<string, PendingAction> = {};
  for (const [pid, val] of Object.entries(raw)) {
    const v = val as any;
    if (!v || typeof v !== "object" || typeof v.action !== "string") continue;
    out[pid] = {
      action: v.action,
      display: typeof v.display === "string" ? v.display : undefined,
      actionId: typeof v.actionId === "string" ? v.actionId : undefined,
      say: v.say === true || undefined,
      partyActionId: typeof v.partyActionId === "string" ? v.partyActionId : undefined,
      ...(v.fight && typeof v.fight === "object" && typeof v.fight.kind === "string" ? { fight: v.fight } : {}),
      lockedAt: typeof v.lockedAt === "string" ? v.lockedAt : new Date().toISOString()
    };
  }
  return Object.keys(out).length ? out : undefined;
}

export async function readCampaignTextFile(campaignId: string, filePath: string) {
  const safePath = safeCampaignRelativePath(filePath);
  if (["cast-plan.json", "tome.jsonl"].includes(safePath.toLowerCase())) throw new Error("Private campaign file");
  const fullPath = path.join(campaignDir(campaignId), safePath);
  const root = campaignDir(campaignId);
  if (!fullPath.startsWith(root)) throw new Error("Unsafe campaign file path");
  return readFile(fullPath, "utf8");
}

export async function writeCampaignTextFile(campaignId: string, filePath: string, content: string) {
  const safePath = safeCampaignRelativePath(filePath);
  if (["cast-plan.json", "tome.jsonl"].includes(safePath.toLowerCase())) throw new Error("Private campaign file");
  const fullPath = path.join(campaignDir(campaignId), safePath);
  const root = campaignDir(campaignId);
  if (!fullPath.startsWith(root)) throw new Error("Unsafe campaign file path");
  await mkdir(path.dirname(fullPath), { recursive: true });
  const output = safePath.toLowerCase() === "quest_log.md" ? sanitizeQuestLog(content) : content;
  await writeFileAtomic(fullPath, output);
}

function sanitizeQuestLog(content: string) {
  return content
    .split(/\r?\n/)
    .filter((line) => !/^\s*(?:[-*]\s*)?\*{0,2}(?:victory|defeat|win|lose|loss)\s+conditions?\*{0,2}\s*:/i.test(line))
    .join("\n")
    .trim();
}

export async function logCampaignDebug(campaignId: string, message: string) {
  try {
    const dir = campaignDir(campaignId);
    await mkdir(dir, { recursive: true });
    const logPath = path.join(dir, "debug.log");
    const timestamp = new Date().toISOString();
    // Provider error bodies pass through here verbatim (e.g. "[ERROR] Dungeon
    // Master error: API 401 {…}"), so this needs the same credential scrubbing
    // as the structured log. Length is left alone — this IS the human-readable
    // transcript and clamping it would gut its purpose.
    await appendFile(logPath, `[${timestamp}] ${scrubLogText(message, Number.MAX_SAFE_INTEGER)}\n`, "utf8");
  } catch (err) {
    console.error("Failed to write campaign debug log:", err);
  }
}

/**
 * Structured operational event log. Appends a single durable line to the
 * campaign's `debug.log` in the stable format:
 *   [timestamp] [LEVEL] [Category] Event | {redacted JSON metadata}
 *
 * This is the durable source of truth for provider attempts, retries,
 * timeouts, capability errors, housekeeping lifecycle, image lifecycle,
 * model/provider switches, and host transfers. `logCampaignDebug` stays
 * available for the existing free-form transcript lines.
 *
 * Metadata is redacted: API keys, authorization headers, and full provider
 * URLs containing secrets are stripped; oversized strings are truncated so a
 * giant prompt/result can't drown the log. Never throws — logging is best
 * effort and must never break a turn.
 */
export type CampaignLogLevel = "INFO" | "WARN" | "ERROR";
export type CampaignLogCategory =
  | "Narration"
  | "Housekeeping"
  | "Image"
  | "Provider"
  | "Host"
  | "TTS"
  | "System";

const LOG_META_MAX_CHARS = 1200;
const LOG_STRING_MAX_CHARS = 400;

/**
 * Credential-shaped substrings that must never reach debug.log or campaign.json.
 * Key-NAME matching only protects values we hand over deliberately; providers
 * routinely echo the offending request — headers and all — back inside an error
 * message, so a failure string is a genuine exfiltration path and has to be
 * scrubbed on its own contents.
 */
const SECRET_PATTERNS: RegExp[] = [
  // Authorization: Bearer <token>
  /\bbearer\s+[A-Za-z0-9._~+/=-]{8,}/gi,
  // Provider-prefixed keys (sk-…, gsk_…, xai-…, hf_…)
  /\b(?:sk|rk|gsk|xai|hf|pk|ak)[-_][A-Za-z0-9._-]{12,}\b/g,
  // key: value / api_key=value / "authorization":"value".
  // Only credential-SHAPED names: bare `secret` and `password` are deliberately
  // absent, because narration is scrubbed through here too and "The secret: the
  // Vault-of-Whispers lies below" is a story beat, not a leak. Values handed to
  // the logger under a credential key name are still caught by name in
  // redactLogValue; this pattern is for secrets embedded inside free text.
  /\b(?:api[-_ ]?key|apikey|access[-_ ]?token|auth[-_ ]?token|authorization|client[-_ ]?secret|api[-_ ]?secret)\b["']?\s*[:=]\s*["']?[^\s"',}\]]{8,}/gi
];

/**
 * Scrub credential-shaped text and clamp its length. Exported because provider
 * error strings also land in campaign.json (campaign.housekeeping.lastError,
 * the narration failure record) and are served to every controller from there —
 * they must be scrubbed by exactly the same rules as debug.log, not by a second
 * hand-rolled pass that will drift.
 */
export function scrubLogText(text: string, maxChars: number = LOG_STRING_MAX_CHARS): string {
  let out = String(text ?? "");
  for (const pattern of SECRET_PATTERNS) out = out.replace(pattern, "[redacted]");
  // Any absolute URL inside the text loses its query string — that's where
  // key-in-URL providers put the credential. The character class stops at JSON
  // punctuation and quotes: `\S+` would run past the end of the URL and swallow
  // the rest of a serialized object, and these lines are mostly JSON dumps.
  out = out.replace(/https?:\/\/[^\s"'<>\\)\]},]+/gi, (match) => redactUrl(match));
  return clampLogString(out, maxChars);
}

/** Clamp a single metadata string to the per-value budget. */
function clampLogString(value: string, maxChars: number = LOG_STRING_MAX_CHARS): string {
  return value.length > maxChars ? value.slice(0, maxChars) + `…(+${value.length - maxChars} chars)` : value;
}

function redactLogValue(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return scrubLogText(value);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (Array.isArray(value)) return value.map(redactLogValue);
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const keyLower = k.toLowerCase();
      if (keyLower === "apikey" || keyLower === "api_key" || keyLower === "authorization" || keyLower === "token" || keyLower === "key" || keyLower === "secret" || keyLower === "password") {
        out[k] = "[redacted]";
      } else if (keyLower === "baseurl" || keyLower === "base_url" || keyLower === "url") {
        // Structured metadata IS clamped (unlike the free-form transcript), so
        // put the length policy here rather than inside redactUrl.
        out[k] = clampLogString(redactUrl(String(v ?? "")));
      } else {
        out[k] = redactLogValue(v);
      }
    }
    return out;
  }
  return value;
}

/**
 * Strip credentials out of a URL: keep the origin and path (which is the useful
 * diagnostic), replace every query-parameter value and any embedded userinfo.
 * Providers that authenticate by `?key=` put the secret in exactly the part
 * that used to be logged verbatim.
 */
function redactUrl(url: string): string {
  const raw = String(url ?? "");
  if (!raw) return raw;
  try {
    const parsed = new URL(raw);
    // Rebuilt by hand rather than via toString(): that percent-encodes the
    // replacement markers (and anything else it dislikes), which turns a
    // readable diagnostic line into noise. Length is the caller's business —
    // logCampaignDebug deliberately does not clamp its transcript.
    const user = parsed.username || parsed.password ? "redacted@" : "";
    const query = Array.from(parsed.searchParams.keys()).map((key) => `${key}=[redacted]`).join("&");
    return `${parsed.protocol}//${user}${parsed.host}${parsed.pathname}${query ? `?${query}` : ""}`;
  } catch {
    // Not an absolute URL (a bare path, or malformed). Drop any query string
    // wholesale rather than guessing which parameter held the secret.
    return raw.split("?")[0];
  }
}

export async function logCampaignEvent(
  campaignId: string,
  level: CampaignLogLevel,
  category: CampaignLogCategory,
  event: string,
  metadata?: Record<string, unknown>
) {
  try {
    const dir = campaignDir(campaignId);
    await mkdir(dir, { recursive: true });
    const logPath = path.join(dir, "debug.log");
    const timestamp = new Date().toISOString();
    let metaStr = "";
    if (metadata && Object.keys(metadata).length) {
      try {
        const redacted = redactLogValue(metadata) as Record<string, unknown>;
        metaStr = " | " + JSON.stringify(redacted);
        if (metaStr.length > LOG_META_MAX_CHARS) {
          // Slicing the serialized JSON leaves an unparseable tail and breaks
          // the very format this log promises. Drop whole keys instead —
          // cheapest first so the scalars that identify the event survive — and
          // record which ones went.
          const entries = Object.entries(redacted).sort(
            (a, b) => (JSON.stringify(a[1]) || "").length - (JSON.stringify(b[1]) || "").length
          );
          const kept: Record<string, unknown> = {};
          const dropped: string[] = [];
          for (const [key, value] of entries) {
            const candidate = { ...kept, [key]: value };
            if ((" | " + JSON.stringify(candidate)).length <= LOG_META_MAX_CHARS) kept[key] = value;
            else dropped.push(key);
          }
          if (dropped.length) kept._dropped = dropped.join(",");
          const rebuilt = " | " + JSON.stringify(kept);
          metaStr = rebuilt.length > LOG_META_MAX_CHARS ? ' | {"_truncated":true}' : rebuilt;
        }
      } catch {
        metaStr = " | [metadata serialize failed]";
      }
    }
    await appendFile(logPath, `[${timestamp}] [${level}] [${category}] ${event}${metaStr}\n`, "utf8");
  } catch (err) {
    console.error("Failed to write campaign event log:", err);
  }
}

export async function downloadAndSaveImage(
  campaignId: string,
  url: string,
  category: "players" | "npcs" | "backgrounds",
  subId?: string
): Promise<string> {
  if (!url || url.startsWith("/")) return url;

  // Providers that answer with b64_json hand us a data: URL. Those used to be
  // passed straight through and stored inline (see assets.ts for the fallout).
  if (url.startsWith("data:")) {
    const decoded = decodeInlineImage(url);
    if (!decoded) return url;
    try {
      return await saveImageBuffer(campaignId, decoded.buffer, category, subId, decoded.mime);
    } catch (error) {
      console.error("Failed to save inline image to disk:", error);
      return url;
    }
  }

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(Math.max(5000, Number(process.env.IMAGE_DOWNLOAD_TIMEOUT_MS) || 45000)) });
    if (!response.ok) {
      throw new Error(`Failed to fetch image: ${response.status} ${response.statusText}`);
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    return await saveImageBuffer(campaignId, buffer, category, subId, response.headers.get("content-type"));
  } catch (error) {
    console.error("Failed to download and save image locally, using original URL:", error instanceof Error ? error.message : error);
    return url;
  }
}

export async function deleteCampaign(id: string) {
  const dir = campaignDir(id);
  const release = await getCampaignLock(id).acquire();
  try {
    await writes.get(id);
    await rm(dir, { recursive: true, force: true });
    reads.delete(id);
    writes.delete(id);
    archivedThrough.delete(id);
    forgetTable(id);
    heartbeats.delete(id);
    hostSessions.delete(id);
  } finally { release(); }
}
