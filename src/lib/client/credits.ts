import type { CampaignEnding, DisplayEvent, EndingKind, Player } from "@/lib/campaign/types";

export const verdicts: Record<EndingKind, { label: string; face: number | null; fate: string }> = {
  victory: { label: "Victory", face: 20, fate: "The world they fought for still stands." },
  defeat: { label: "Defeat", face: 1, fate: "The world slipped from their grasp." },
  bittersweet: { label: "Bittersweet", face: 11, fate: "The world bears the cost of what was saved." },
  escape: { label: "Escape", face: null, fate: "They left the world behind." },
  draw: { label: "Stalemate", face: null, fate: "The world holds its breath." },
  cliffhanger: { label: "To be continued", face: null, fate: "Their story is unfinished." }
};

function excerpt(text: string) {
  const line = text.trim().replace(/\s+/g, " ");
  return line.length > 130 ? line.slice(0, 127).trimEnd() + "…" : line;
}

/** Match by stable id first. A name alone is only safe if unique. */
export function creditCast(players: Player[], ending: CampaignEnding, events: DisplayEvent[]) {
  return players.map(player => {
    const name = player.characterName || player.name;
    const member = ending.cast?.find(m => m.playerId === player.id) ?? ending.cast?.find(m => {
      if (!m.name || (m.playerId && players.some(p => p.id === m.playerId))) return false;
      const matches = players.filter(p => [p.name, p.characterName].some(n => n?.toLowerCase() === m.name!.toLowerCase()));
      return matches.length === 1 && matches[0].id === player.id;
    });
    const record = events.filter(e => e.playerId === player.id);
    const move = record.filter(e => e.type === "playerAction" && e.content?.trim()).at(-1);
    const roll = record.filter(e => e.type === "dice" && e.dice && !e.dice.isNpc).at(-1)?.dice;
    const stats = member?.stats?.slice(0, 3) ?? (roll ? [{ label: "Last roll", value: String(roll.total) }] : []);
    return {
      player, name, title: member?.title, fate: member?.fate, stats,
      deed: member?.deed,
      move: !member?.deed && !member?.fate && move?.content ? excerpt(move.content) : undefined
    };
  });
}

export type Caption = "strike" | "loom" | "kind" | "title" | "epilogue" | "chronicle" | "ledger" | "cast" | "legacy" | "fin" | "hold";
export type CreditBeat = { id: Caption; index: number; start: number; seconds: number };

/** One seekable stop per passage, including each hero. Missing sections take no time. */
export function scoreCredits(ending: CampaignEnding, cast: ReturnType<typeof creditCast>) {
  const beats: CreditBeat[] = [];
  let start = 0;
  const add = (id: Caption, seconds: number, index = 0) => {
    beats.push({ id, seconds, index, start });
    start += seconds;
  };
  const read = (words: string, min = 4, max = 13) => Math.max(min, Math.min(max, 1.6 + words.length / 15));
  add("strike", 2.6);
  add("loom", read(ending.worldFate || "", 5.2));
  add("kind", 2.9);
  add("title", read(ending.title, 4.2));
  if (ending.summary) add("epilogue", read(ending.summary, 5, 20));
  ending.highlights?.slice(0, 6).forEach((line, i) => { if (line.trim()) add("chronicle", read(line), i); });
  if (ending.stats?.length) add("ledger", 4 + Math.min(6, ending.stats.length) * .55);
  cast.forEach((hero, i) => {
    const line = [hero.name, hero.title, hero.deed, hero.fate, hero.move, ...hero.stats.map(s => s.value)].filter(Boolean).join(" ");
    add("cast", read(line, 4.8, 16), i);
  });
  if (ending.legacy) add("legacy", read(ending.legacy, 5));
  add("fin", 6.4);
  add("hold", Infinity);
  return beats;
}
