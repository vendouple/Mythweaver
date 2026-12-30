import type { Campaign, CampaignEnding, EndingKind, Player } from "@/lib/campaign/types";

export const ENDINGS: EndingKind[] = ["victory", "defeat", "bittersweet", "escape", "draw", "cliffhanger"];

// Placeholder endings, one per kind — stand-ins until a real saga is picked.
const SAMPLES: Record<EndingKind, Pick<CampaignEnding, "title" | "summary" | "highlights" | "worldFate" | "epitaph" | "legacy">> = {
  victory: {
    title: "The Weaver's Crown",
    summary: "Against every prophecy, the party stood at the world's hinge and pushed. The dark tide broke, and dawn kept its appointment.",
    worldFate: "The morning came up over Aelis unbroken, for the first time in nine years.",
    epitaph: "The bells rang all day, and nobody asked them to stop.",
    highlights: ["The final roll was a natural 20", "The Adversary knelt at last", "The realm remembers its saviors"]
  },
  defeat: {
    title: "The Long Dark",
    summary: "The pumps gave out before the third bell. Waist-deep in the nave, the party kept the west gate open until the last ferry cleared the chain.",
    worldFate: "Aelis went under, tower by tower. Only the bell of the cathedral stayed above the water.",
    legacy: "On the far shore, twenty-three passengers stepped off a ferry that should never have cleared the gate.",
    epitaph: "The ferryman still counts them twice.",
    highlights: ["Vess traded the crown for a coil of rope.", "The choir pulled the chain by hand.", "At the second bell, a light answered from the far shore."]
  },
  bittersweet: {
    title: "The Price of Dawn",
    summary: "The city was saved, but not everyone walked out of the fire to see it. Victory tastes of ash and morning rain.",
    worldFate: "Half of Aelis woke to the light. The other half is still burning, and will be for years.",
    epitaph: "They saved what they could. It was not everything.",
    highlights: ["The ritual was broken — at a cost", "A hero stayed behind", "The survivors carry the flame"]
  },
  escape: {
    title: "Ashes at Our Heels",
    summary: "No one won. The party simply refused to be there when the ceiling came down, and the desert swallowed the rest.",
    worldFate: "Aelis is still down there, still turning, still theirs — and they are not going back.",
    epitaph: "Behind them, a light. Ahead of them, nothing they recognised.",
    highlights: ["The vault door shut behind them", "Nothing followed them out", "The map now has a blank space"]
  },
  draw: {
    title: "Neither Side Yielded",
    summary: "Two forces spent themselves down to the last ember and found the scales exactly level. The war simply stopped.",
    worldFate: "Aelis stopped turning. Nothing has moved on it since, and nothing has fallen off it either.",
    epitaph: "Held. Not won, not lost. Held.",
    highlights: ["Both banners still stand", "The bargain holds — for now", "Nobody speaks of who started it"]
  },
  cliffhanger: {
    title: "The Door Opens Inward",
    summary: "The seal cracked, the light inside was wrong, and something on the other side said a name nobody had spoken aloud.",
    worldFate: "There is a seam under Aelis now, and it is getting wider while everyone sleeps.",
    epitaph: "It knew one of their names. It has not used the others yet.",
    highlights: ["The name was one of theirs", "The countdown never reached zero", "Someone was already inside"]
  }
};

const LONG_SAMPLE = {
  title: "The Seventeen Bells of the Drowned Cathedral Ring Out at Last",
  summary:
    "It took every debt, every favour and every lie the party had ever told, and in the end the bells rang anyway — which is either a triumph or a warning, depending on which of them you ask about it afterwards.",
  worldFate:
    "Ys is above the water for the first time in four hundred years, and it is not clear that this was an improvement.",
  epitaph: "Seventeen bells. Five seals. Two of them holding.",
  highlights: [
    "The first bell woke the harbour",
    "A vow was broken to keep a better one",
    "The Cartographer was never found",
    "Two of the seals hold; five do not",
    "The tide has not gone out since",
    "Nobody has slept properly since either"
  ]
};

const NAMES = [
  { characterName: "Vess Aldemar", name: "Jo", color: "cyan" },
  { characterName: "Brother Quill", name: "Sam", color: "gold" },
  { characterName: "Sixteen-Teeth", name: "Ade", color: "#e0654f" },
  { characterName: "The Cartographer", name: "Min", color: "#7b6cff" },
  { characterName: "Hesper Vane", name: "Rue", color: "#4fd8a8" },
  { characterName: "Tal Vane", name: "Alex", color: "blue" },
  { characterName: "Magpie", name: "Riley", color: "#ffa389" },
  { characterName: "Dagny Stormborn-Ravensworth", name: "Ash", color: "#ade799" },
  { characterName: "Isolde Marsh", name: "Kit", color: "#d8dcef" },
  { characterName: "Jory", name: "Lee", color: "#a98bff" },
  { characterName: "Kestrel", name: "Pat", color: "#c99a63" },
  { characterName: "Lune", name: "Sky", color: "#7f95ff" }
];

const FATES = [
  "Walked out first and did not look back at the water.",
  "Stayed to read the last rites over a bell that would not stop ringing.",
  "Took the ledger, the blame, and a very fast horse.",
  "Is still down there, drawing the parts of the map nobody asked for.",
  "Kept one promise out of three, which is better than the odds allowed."
];

const EPITHETS = ["Who Held the Line", "Of the Quiet Rites", "The Unpaid Debt", "Last of the Mapmakers", "Who Counted the Bells"];

export function makePlayers(count: number): Player[] {
  return NAMES.slice(0, count).map((entry, index) => ({
    id: `p_${index}`,
    name: entry.name,
    characterName: entry.characterName,
    color: entry.color,
    background: "",
    personality: "",
    notes: "",
    status: "Ready",
    inventory: [],
    abilities: [],
    stats: [
      { name: "HP", value: index === 2 ? 0 : 9 + index * 3, maxValue: 24, color: "red" },
      { name: "Resolve", value: 6, maxValue: 10 }
    ]
  })) as Player[];
}

export type DebugFinale = Pick<Campaign, "players" | "title" | "displayEvents"> & { ending: CampaignEnding };

export function sampleFinale(kind: EndingKind, count: number, long: boolean, bare: boolean): DebugFinale {
  const samplePlayers = makePlayers(count);
  const base = long ? LONG_SAMPLE : SAMPLES[kind];
  const ending: CampaignEnding = {
    kind,
    title: base.title,
    summary: base.summary,
    // `bare` is the worst-case shape: no world-fate line, no epitaph, so the
    // reel has to fall back to the per-kind copy and drop the FIN sub-line.
    worldFate: bare ? undefined : base.worldFate,
    legacy: bare || long ? undefined : SAMPLES[kind].legacy,
    epitaph: bare ? undefined : base.epitaph,
    endedAt: new Date().toISOString(),
    highlights: bare ? undefined : base.highlights,
    stats: bare ? undefined : kind === "defeat" && !long ? [
        { label: "Passengers ashore", value: "23" },
        { label: "Bells sounded", value: "2" },
        { label: "Ferries saved", value: "1" },
        { label: "Crown traded for", value: "One rope" }
      ] : [
          { label: "Battles Won", value: "12" },
          { label: "Natural 20s", value: "4" },
          { label: "Allies Made", value: "7" },
          { label: "Gold Squandered", value: "All of it" }
        ],
    cast: bare
      ? undefined
      : samplePlayers.map((player, index) => ({
          playerId: player.id,
          name: player.characterName,
          title: EPITHETS[index % EPITHETS.length],
          deed: kind === "defeat" && !long ? [
            "Lashed the west gate open with the last coil of rope.",
            "Rang the evacuation bell until the tower listed.",
            "Cut the ferry free with a borrowed knife.",
            "Marked a safe passage through the drowned market.",
            "Counted every passenger on the far bank."
          ][index % 5] : undefined,
          fate: kind === "defeat" && !long ? undefined : FATES[index % FATES.length],
          stats: kind !== "defeat" && index % 2 ? [{ label: "Lies Told", value: String(3 + index) }] : undefined
        }))
  };
  return { ending, players: samplePlayers, title: long ? "The Drowned Cathedral of Ys" : "The Bells of Aelis", displayEvents: [] };
}
