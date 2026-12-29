import type { Campaign, DisplayEvent } from "@/lib/campaign/types";
import { spreadCues } from "./cues";
import { prepareSpeechEvent, projectSpeechParts } from "./speechParts";
import { resolveSpeaker, speakerName } from "./speakers";

/*
 * The couch TV performs one bite-sized subtitle at a time. When the DM hands
 * us an over-long paragraph, we fan it out into several sequential beats (on
 * sentence, then word, boundaries) so it reads as a run of subtitles instead
 * of forcing an unusable scrollbar onto the television. Emphasis spans are
 * never cut mid-span — we only break where * and ` runs are balanced.
 */
export const BEAT_SPLIT_TARGET = 240; // aim for chunks around this many chars
export const BEAT_SPLIT_MAX = 340; // never let a single TV beat exceed this

/** About 170 words/minute including time spent reading during the reveal or waiting for audio. */
export function remainingReadMs(plain: string, elapsedMs: number) {
  const words = plain.split(/\s+/).filter(Boolean).length;
  const reading = Math.max(words * 350, plain.length * 35);
  const total = Math.max(2400, Math.min(900 + reading, 32000));
  // Even after a slow reveal, leave time to read the last words.
  return Math.max(1200, total - elapsedMs);
}

function marksBalanced(text: string) {
  return (text.match(/\*/g) || []).length % 2 === 0 && (text.match(/`/g) || []).length % 2 === 0;
}

function hardWrapByWords(text: string): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const out: string[] = [];
  let buf = "";
  for (const word of words) {
    const candidate = buf ? `${buf} ${word}` : word;
    if (candidate.length > BEAT_SPLIT_MAX && buf && marksBalanced(buf)) {
      out.push(buf);
      buf = word;
    } else {
      buf = candidate;
    }
  }
  if (buf) out.push(buf);
  return out;
}

export function splitLongContent(content: string): string[] {
  const text = content.trim();
  if (text.length <= BEAT_SPLIT_MAX) return [text];
  // Sentence-ish pieces, keeping terminal punctuation; hard-wrap any monster
  // sentence that is itself longer than the max.
  const pieces = text
    .split(/(?<=[.!?…])\s+(?=["'*(\[]?[A-Z0-9])/)
    .flatMap((piece) => (piece.length > BEAT_SPLIT_MAX ? hardWrapByWords(piece) : [piece]));
  const chunks: string[] = [];
  let buf = "";
  for (const piece of pieces) {
    const candidate = buf ? `${buf} ${piece}` : piece;
    if (candidate.length > BEAT_SPLIT_MAX && buf && marksBalanced(buf)) {
      chunks.push(buf);
      buf = piece;
    } else if (candidate.length >= BEAT_SPLIT_TARGET && marksBalanced(candidate)) {
      chunks.push(candidate);
      buf = "";
    } else {
      buf = candidate;
    }
  }
  if (buf.trim()) {
    if (chunks.length && !marksBalanced(buf)) {
      chunks[chunks.length - 1] = `${chunks[chunks.length - 1]} ${buf}`;
    } else {
      chunks.push(buf);
    }
  }
  return chunks.length ? chunks : [text];
}

/**
 * Expand one display event into the beats the chronicle will actually play:
 * long narration/dialogue/action beats fan out into several subtitle-sized
 * beats (each with a stable derived id); everything else passes through.
 */
export function expandDisplayEvent(event: DisplayEvent): DisplayEvent[] {
  event = prepareSpeechEvent(event);
  const splittable = event.type === "narration" || event.type === "dialogue" || event.type === "playerAction";
  const content = event.content || "";
  if (!splittable || content.length <= BEAT_SPLIT_MAX) return [event];
  const parts = splitLongContent(content);
  if (parts.length <= 1) return [event];
  // A linked effect fires once, on the first sub-beat only.
  let cursor = 0;
  return parts.map((part, index) => {
    const projected = projectSpeechParts(event.speechParts || [], part, cursor);
    cursor = projected.end;
    return {
      ...event,
      id: `${event.id}#${index}`,
      content: part,
      speechParts: projected.parts.length ? projected.parts : undefined,
      effect: index === 0 ? event.effect : undefined
    };
  });
}

/** Audio and TV share these exact IDs and speaker boundaries, including mixed acting beats. */
export function expandPlaybackEvent(raw: DisplayEvent, campaign: Campaign): DisplayEvent[] {
  return spreadCues(raw, splitPlaybackEvent(raw, campaign));
}
function splitPlaybackEvent(raw: DisplayEvent, campaign: Campaign): DisplayEvent[] {
  // A declared action already sits on its hero's seat; it is never read back.
  if (raw.echo) return [];
  const event = prepareSpeechEvent(raw);
  // Prose about a hero is voiced by the narrator, but it stays that hero's moment.
  if (!event.about?.length && event.playerId) event.about = [event.playerId];
  if (!["narration", "dialogue", "playerAction"].includes(event.type)) return [event];
  const groups: Array<{ speaker: string; playerId?: string; role: "narrator" | "character"; text: string }> = [];
  for (const part of event.speechParts || []) {
    const character = part.role === "character" ? resolveSpeaker(campaign, part.speaker || event.playerId || event.speaker || "NARRATOR") : undefined;
    const name = speakerName(character);
    const role = character ? "character" : "narrator";
    const previous = groups.at(-1);
    if (previous?.speaker === name && previous.role === role) previous.text += ` ${part.text}`;
    else groups.push({ speaker: name, playerId: character && campaign.players.some(p => p.id === character.id) ? character.id : undefined, role, text: part.text });
  }
  if (!groups.length) return expandDisplayEvent(event);
  return groups.flatMap((group, index) => expandDisplayEvent({
    ...event, id: groups.length === 1 ? event.id : `${event.id}#voice${index}`,
    content: group.text, speaker: group.speaker, playerId: group.playerId,
    type: group.role === "narrator" ? "narration" : "dialogue",
    speechParts: [{ role: group.role, text: group.text, ...(group.role === "character" ? { speaker: group.speaker } : {}) }],
    effect: index === 0 ? event.effect : undefined
  }));
}
