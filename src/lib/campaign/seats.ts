import type { Campaign, DiceOutcome, DisplayEvent, PendingAction, Player, SeatMove, SeatOutcome } from "./types";
import { awaitingEntry } from "./turns";

/**
 * Seats: what the TV shows on each hero's card, and how a storyteller's answer
 * is tied back to the people it is about. Pure functions, shared by the server,
 * the TV and the phones.
 */

/** How much of a move fits on a card across the room. The storyteller still gets every word. */
export const SEAT_TEXT_MAX = 68;
const NOTE_WORDS = 8;
const DETAIL_MAX = 320;

export const heroName = (player: Pick<Player, "name" | "characterName">) => player.characterName || player.name;

/** One line for a card: no markdown, cut at a word, never mid-word unless there is no choice. */
export function shortMove(text: string, max = SEAT_TEXT_MAX): string {
  const flat = text.replace(/[*`_]/g, "").replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.–-]+$/, "")}…`;
}

export function seatOutcome(outcome: DiceOutcome | undefined): SeatOutcome | undefined {
  if (!outcome) return undefined;
  if (outcome === "partial-success") return "partial";
  return outcome.includes("success") ? "success" : "failure";
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const mentions = (text: string, name: string) =>
  name.length > 1 && new RegExp(`(?<![\\p{L}\\p{N}])${escape(name)}(?![\\p{L}\\p{N}])`, "iu").test(text);

/** Which heroes a passage is about: what the storyteller tagged, else who speaks, else who is named. */
export function resolveAbout(campaign: Pick<Campaign, "players">, raw: unknown, speaker = "", content = ""): string[] | undefined {
  const find = (key: string) => {
    const wanted = key.trim().toLowerCase();
    return campaign.players.find((p) => p.id.toLowerCase() === wanted || heroName(p).toLowerCase() === wanted || p.name.toLowerCase() === wanted);
  };
  const tagged = (Array.isArray(raw) ? raw : typeof raw === "string" ? [raw] : []).flatMap((item) => (typeof item === "string" ? find(item)?.id ?? [] : []));
  const spoken = find(speaker)?.id, playing = campaign.players.filter((p) => !p.away);
  const lone = playing.length === 1 && /^(narrator)?$/i.test(speaker.trim()) ? playing[0] : undefined;
  const ids = tagged.length ? tagged : [
    ...(spoken ? [spoken] : []),
    ...campaign.players.filter((p) => {
      const full = heroName(p), first = full.split(/\s+/)[0];
      // A first name counts only when no one else at the table shares it.
      const unique = campaign.players.filter((other) => heroName(other).split(/\s+/)[0].toLowerCase() === first.toLowerCase()).length === 1;
      // A lone hero is told the story as "you".
      if (lone === p && /\byou(r|rs|rself)?\b/i.test(content)) return true;
      return mentions(content, full) || (unique && first.length > 2 && mentions(content, first));
    }).map((p) => p.id),
  ];
  const unique = [...new Set(ids)];
  return unique.length ? unique : undefined;
}

/** Put a round's moves on the cards. The results arrive with the story. */
export function dealMoves(campaign: Campaign, moves: Array<{ playerId: string; text: string; say?: boolean }>, at = new Date().toISOString()) {
  const next = { ...(campaign.seatMoves || {}) };
  for (const move of moves) next[move.playerId] = { text: move.text, at, ...(move.say ? { say: true } : {}) };
  campaign.seatMoves = next;
}

/**
 * Stamp the cards once the answer is in. Dice are judged by the server, so a
 * roll always outranks what the storyteller says the result was.
 */
export function stampMoves(campaign: Campaign, raw: unknown, turnEvents: DisplayEvent[], playerIds: string[]) {
  const said = new Map<string, Record<string, unknown>>();
  for (const item of Array.isArray(raw) ? raw : []) {
    if (!item || typeof item !== "object") continue;
    const id = resolveAbout(campaign, item.playerId ?? item.playerName)?.[0];
    if (id) said.set(id, item);
  }
  const text = (value: unknown) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "");
  const moves = { ...(campaign.seatMoves || {}) };
  for (const id of new Set([...playerIds, ...said.keys()])) {
    const move = moves[id];
    if (!move) continue;
    const item = said.get(id);
    const roll = turnEvents.filter((e) => e.type === "dice" && e.playerId === id && e.dice?.outcome && !e.dice.isNpc).at(-1);
    const claimed = ["success", "partial", "failure"].includes(String(item?.outcome)) ? (item!.outcome as SeatOutcome) : undefined;
    moves[id] = {
      ...move,
      // A blow the app settled keeps its result, however the round is told.
      outcome: seatOutcome(roll?.dice?.outcome) || (move.told ? move.outcome : undefined) || claimed,
      note: text(item?.note).split(" ").slice(0, NOTE_WORDS).join(" ").slice(0, 64) || undefined,
      detail: text(item?.detail).slice(0, DETAIL_MAX) || undefined,
      told: true,
    };
  }
  campaign.seatMoves = moves;
}

export function normalizeSeatMoves(raw: unknown, players: Array<{ id: string }>): Record<string, SeatMove> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out: Record<string, SeatMove> = {};
  for (const { id } of players) {
    const m = (raw as Record<string, Partial<SeatMove>>)[id];
    if (!m || typeof m.text !== "string") continue;
    out[id] = {
      text: m.text,
      at: typeof m.at === "string" ? m.at : "",
      ...(m.say === true ? { say: true } : {}),
      outcome: m.outcome && ["success", "partial", "failure"].includes(m.outcome) ? m.outcome : undefined,
      note: typeof m.note === "string" ? m.note : undefined,
      detail: typeof m.detail === "string" ? m.detail : undefined,
      told: m.told === true || undefined,
    };
  }
  return Object.keys(out).length ? out : undefined;
}

export type SeatState = "down" | "away" | "acting" | "ready" | "thinking" | "told" | "resting";
export type SeatView = {
  state: SeatState;
  /** What is written on the card. */
  text?: string;
  say?: boolean;
  outcome?: SeatOutcome;
  note?: string;
};

/**
 * What one hero's card says right now.
 *
 * `busy` is true while the storyteller writes or the TV plays; until it ends,
 * cards keep the round that is being told. `revealed` holds the heroes whose
 * part of the story has been reached, so a stamp never spoils a result.
 * `lingering` leaves the results up for a moment after the story ends.
 */
export function seatView(
  campaign: Pick<Campaign, "locations" | "turnState" | "pendingActions" | "seatMoves">,
  player: Player,
  { busy, lingering = false, revealed, most = SEAT_TEXT_MAX }: { busy: boolean; lingering?: boolean; revealed: ReadonlySet<string>; /** Longest move to show, in letters. */ most?: number }
): SeatView {
  if (player.canAct === false) return { state: "down" };
  if (player.away) return { state: "away" };
  if (awaitingEntry(player)) return { state: "resting" };
  const place = campaign.locations?.find((l) => l.id === player.locationId);
  const turn = place?.turnState ?? campaign.turnState;
  const pending: PendingAction | undefined = (place?.pendingActions ?? campaign.pendingActions)?.[player.id];
  if (pending) return { state: "ready", text: shortMove(pending.display || pending.action, most), ...(pending.say ? { say: true } : {}) };
  const move = campaign.seatMoves?.[player.id];
  if ((busy || lingering) && move) {
    const shown = move.told && revealed.has(player.id);
    return { state: shown ? "told" : "ready", text: shortMove(move.text, most), ...(move.say ? { say: true } : {}), ...(shown ? { outcome: move.outcome, note: move.note } : {}) };
  }
  if (busy) return { state: "resting" };
  if (turn?.mode === "combat") return !turn.advancePending && !turn.telling && turn.activeId === player.id ? { state: "acting" } : { state: "resting" };
  return { state: "thinking" };
}

/** Which dice can share one throw: consecutive d20 checks that are not a natural 20 or 1. */
export function diceGroup(queue: DisplayEvent[], most = 3): number {
  let size = 0, thrown = 0;
  for (const event of queue) {
    const dice = event.type === "dice" ? event.dice : undefined;
    if (!dice || isCritical(event) || !isPlainD20(event)) break;
    thrown += dice.rolls.length;
    if (thrown > most && size) break;
    size += 1;
  }
  return size;
}
/** Throws whose 20s and 1s mean nothing special: initiative, and saves against a spell. */
export const isJustANumber = (reason?: string) => reason === "Initiative" || isSave(reason);
export const isSave = (reason?: string) => / save against /.test(reason || "");
const isPlainD20 = (event: DisplayEvent) => /^1d20\b/i.test(event.dice?.notation || "") || !!event.dice?.d20Mode;
const isCritical = (event: DisplayEvent) => {
  const dice = event.dice!;
  if (isJustANumber(dice.reason) && !/^critical/.test(dice.outcome || "")) return false;
  return /^critical/.test(dice.outcome || "") || [1, 20].includes(dice.total - dice.modifier);
};

/**
 * How long an answer may be. Reading time must not grow with the table, so
 * bigger groups share passages instead of getting one each.
 */
export function pacingDirective(heroes: number): string {
  if (heroes < 3) return "";
  const passages = Math.max(2, Math.ceil(heroes / 2)) + 1;
  return `Pacing for this table: ${heroes} heroes share this turn. Write at most ${passages} story[] passages and about ${heroes > 8 ? 210 : 170} words in total, however many people acted. Let one passage carry two or more heroes whose actions meet; never write one passage per hero and never restate what a player declared, because the TV already shows every declared action beside its hero. Tag each passage's heroes in "about", and use playerResults for what each hero individually got.`;
}
