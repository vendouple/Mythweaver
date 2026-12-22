import type { DisplayEvent } from "./types";
export type SpeechPart = { role: "narrator" | "character"; text: string; speaker?: string };
export function plainSpeechText(text: string): string {
  return text.replace(/\*+/g, "").replace(/`+/g, "").replace(/_([^_]+)_/g, "$1").replace(/\s+/g, " ").trim();
}
/** Reject invented, missing, reordered, or duplicated words in model-provided speech. */
export function validatedSpeechParts(raw: unknown, content: string): SpeechPart[] | undefined {
  if (!Array.isArray(raw) || !raw.length || raw.length > 32) return undefined;
  const parts: SpeechPart[] = [];
  for (const item of raw) {
    if (!item || !["narrator", "character"].includes(item.role) || typeof item.text !== "string") return undefined;
    const text = plainSpeechText(item.text);
    if (!text) return undefined;
    if (item.speaker !== undefined && (typeof item.speaker !== "string" || !item.speaker.trim() || item.speaker.length > 160)) return undefined;
    parts.push({ role: item.role, text, ...(item.role === "character" && item.speaker ? { speaker: item.speaker.trim() } : {}) });
  }
  return parts.map(p => p.text).join(" ") === plainSpeechText(content) ? parts : undefined;
}
function stageDirection(text: string): boolean {
  return /^(?:from|above|below|behind|beside|across|nearby|meanwhile)\b.*(?:voice|says?|calls?|speaks?|whispers?|steady|quiet|soft|loud|:)\s*:?$/i.test(text) ||
    /^(?:he|she|they|his|her|their|the|a|an|you|your)\b.*\b(?:nods?|smiles?|laughs?|shrugs?|sighs?|waves?|turns?|steps?|looks?|grins?|frowns?|raises?|lowers?|leans?|pauses?|gasps?|whispers?|descends?|climbs?|reaches?|pulls?|pushes?|tightens?|stills?|clicks?|cracks?|glances?|checks?|opens?|shuts?|closes?|snaps?|holds?|catches|sets?|places?|takes?|grips?|sweeps?|falters?|points?|shakes?|lifts?|presses?|folds?|braces?|chalks?|pockets?)\b/i.test(text) ||
    /^(?:nods?|smiles?|laughs?|shrugs?|sighs?|waves?|turns?|steps?|looks?|grins?|frowns?|raises?|lowers?|leans?|pauses?|gasps?|whispers?)\b/i.test(text);
}
/** Legacy mixed beats: italic actions are narrated; inline emphasis stays dialogue. */
export function inferredSpeechParts(content: string, defaultRole: SpeechPart["role"]): SpeechPart[] {
  const parts: SpeechPart[] = [];
  const append = (role: SpeechPart["role"], text: string) => {
    if (!text) return;
    if (parts.at(-1)?.role === role) parts[parts.length - 1].text += text;
    else parts.push({ role, text });
  };
  // Quotes on action beats are dialogue; surrounding actions stay with the narrator.
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|_[^_]+_|“[^”]+”|"[^"\n]+"|‘[^’]+’|(?<!\w)'[^'\n]+'(?!\w))/g;
  let cursor = 0;
  for (const match of content.matchAll(pattern)) {
    append(defaultRole, content.slice(cursor, match.index));
    const token = match[0];
    const italic = (token.startsWith("*") && !token.startsWith("**")) || token.startsWith("_");
    const quoted = /^[“"‘']/.test(token);
    const text = plainSpeechText(token);
    const role = italic && stageDirection(text) ? "narrator" : quoted ? "character" : defaultRole;
    if (italic && role === "narrator" && /[“"‘']/.test(text)) {
      for (const part of inferredSpeechParts(text, "narrator")) append(part.role, ` ${part.text} `);
    } else append(role, text);
    cursor = match.index! + token.length;
  }
  append(defaultRole, content.slice(cursor));
  return parts.map(p => ({ ...p, text: plainSpeechText(p.text) })).filter(p => p.text);
}

/** Speaker headings are metadata, not words a character says aloud. */
export function prepareSpeechEvent(event: DisplayEvent): DisplayEvent {
  if (!["narration", "dialogue", "playerAction"].includes(event.type)) return event;
  const original = event.content || "";
  const escaped = (event.speaker || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const prefix = escaped ? original.match(new RegExp(`^\\s*(?:\\*\\*)?${escaped}(?:\\*\\*)?\\s*:\\s*`, "i"))?.[0] : undefined;
  const content = prefix ? original.slice(prefix.length) : original;
  const hasActions = [...content.matchAll(/(?:\*([^*]+)\*|_([^_]+)_)/g)].some(m => stageDirection(m[1] || m[2]));
  const defaultRole = event.type === "dialogue" || (event.type === "playerAction" && (!!prefix || hasActions)) ? "character" : "narrator";
  const validated = validatedSpeechParts(event.speechParts, original);
  const explicit = validated && prefix ? projectSpeechParts(validated, content).parts : validated;
  // Markdown action spans are an explicit narration boundary, even if a model
  // accidentally labels the entire mixed paragraph as character dialogue.
  const parts = (hasActions && !explicit?.some(p => p.role === "narrator")) || !explicit?.length ? inferredSpeechParts(content, defaultRole) : explicit;
  return { ...event, content, speechParts: enforceActionRoles(content, parts) };
}

/** Italic stage directions cannot be voiced as dialogue, even in saved mixed parts. */
function enforceActionRoles(content: string, parts: SpeechPart[]): SpeechPart[] {
  const plain = plainSpeechText(content);
  const actions: Array<[number, number]> = [];
  let searchFrom = 0;
  for (const m of content.matchAll(/(?:\*([^*]+)\*|_([^_]+)_)/g)) {
    const text = plainSpeechText(m[1] || m[2]);
    const start = plain.indexOf(text, searchFrom);
    if (start < 0) continue;
    searchFrom = start + text.length;
    if (stageDirection(text)) {
      let offset = start;
      for (const part of inferredSpeechParts(text, "narrator")) {
        const lo = plain.indexOf(part.text, offset);
        if (lo < 0) continue;
        if (part.role === "narrator") actions.push([lo, lo + part.text.length]);
        offset = lo + part.text.length;
      }
    }
  }
  if (!actions.length) return parts;
  let cursor = 0;
  const corrected: SpeechPart[] = [];
  for (const part of parts) {
    const start = cursor, end = start + part.text.length;
    const cuts = [...new Set([start, end, ...actions.flatMap(([lo, hi]) => [Math.max(start, Math.min(end, lo)), Math.max(start, Math.min(end, hi))])])].sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const lo = cuts[i], hi = cuts[i + 1];
      const text = plain.slice(lo, hi).trim();
      if (!text) continue;
      const role = actions.some(([a, b]) => lo >= a && hi <= b) ? "narrator" : part.role;
      const speaker = role === "character" ? part.speaker : undefined;
      const previous = corrected.at(-1);
      if (previous?.role === role && previous.speaker === speaker) previous.text += ` ${text}`;
      else corrected.push({ role, text, ...(speaker ? { speaker } : {}) });
    }
    cursor = end + 1;
  }
  return corrected;
}
/** Project roles onto the exact subtitle chunks without replaying the full source beat. */
export function projectSpeechParts(parts: SpeechPart[], chunkText: string, startAt = 0): { parts: SpeechPart[]; end: number } {
  const compact = (text: string) => plainSpeechText(text).replace(/\s/g, "");
  const whole = parts.map(p => compact(p.text)).join("");
  const chunk = compact(chunkText);
  const start = whole.indexOf(chunk, startAt);
  if (start < 0) return { parts: [], end: startAt };
  const end = start + chunk.length;
  let cursor = 0;
  const projected: SpeechPart[] = [];
  for (const part of parts) {
    const positions = [...part.text.matchAll(/\S/g)].map(m => m.index!);
    const lo = Math.max(start, cursor) - cursor;
    const hi = Math.min(end, cursor + positions.length) - cursor;
    if (hi > lo) projected.push({ role: part.role, ...(part.speaker ? { speaker: part.speaker } : {}), text: part.text.slice(positions[lo], hi < positions.length ? positions[hi] : part.text.length).trim() });
    cursor += positions.length;
  }
  return { parts: projected, end };
}
