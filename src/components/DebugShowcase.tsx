"use client";

import { useEffect, useMemo, useState } from "react";
import type { DebugTable } from "@/components/StageDebugPanel";
import type { Campaign, DiceOutcome, DisplayEvent, SeatOutcome } from "@/lib/campaign/types";
import { bgmStop } from "@/lib/client/audio";
import { ambienceStop } from "@/lib/client/ambience";
import { sfxStop } from "@/lib/client/sfx";
import HostStage from "@/components/HostStage";

const timestamp = "2026-01-01T00:00:00.000Z";

const debugCampaign: Campaign = {
  id: "debug-showcase",
  title: "The Third Bell",
  joinCode: "DEBUG",
  status: "active",
  players: [
    {
      id: "debug-hero",
      name: "Preview Player",
      characterName: "Aster Vale",
      status: "Ready",
      inventory: ["Star-forged blade", "Healing draught"],
      abilities: ["Radiant Guard", "Fate Step"],
      notes: "UI preview character",
      stats: [{ name: "HP", value: 18, maxValue: 24 }],
      color: "gold"
    }
  ],
  startingStory: "A visual preview outside the saved campaign archive.",
  storyCharacters: [
    {
      id: "debug-npc",
      name: "The Adversary",
      description: "A stand-in for NPC presentation.",
      status: "Watching",
      inventory: [],
      abilities: ["Threaten"],
      color: "red"
    }
  ],
  currentScene: "The ferryman’s gate",
  overview: "A lantern flickers on the far bank.",
  displayEvents: [
    { id: "debug-away", type: "system", speaker: "Table", content: "Aster Vale returns to the table.", createdAt: timestamp },
    { id: "debug-dialogue", type: "dialogue", speaker: "The Adversary", content: "One bell for the ferry. Two for the dead. What do you think the third one means?", createdAt: timestamp },
    { id: "debug-action", type: "playerAction", speaker: "Aster Vale", content: "I wedge my blade between the rusted bars.", itemUsed: "Star-forged blade", createdAt: timestamp },
    { id: "debug-roll", type: "dice", speaker: "Aster Vale", dice: { notation: "1d20+3", rolls: [8, 17], d20Mode: "advantage", modifier: 3, total: 20, dc: 15, outcome: "strong-success", reason: "Force open the gate" }, createdAt: timestamp },
    {
      id: "debug-narration",
      type: "narration",
      speaker: "NARRATOR",
      content: "The gate gives way. Across the water, the ferryman raises a **lantern** and rings the bell a *third* time.",
      createdAt: timestamp
    }
  ],
  suggestedActions: [],
  playerActions: {},
  partyActions: [],
  memory: "Debug showcase only.",
  images: [],
  portraits: [],
  ambience: { mood: "calm", intensity: 0.65, updatedAt: timestamp },
  effects: [],
  messages: [],
  campaignType: "tabletop",
  musicTheme: "fantasy",
  campaignLength: "short",
  rulesMode: "casual",
  difficulty: "medium",
  rollMode: "standard",
  questLog: "Reach the ferry before nightfall\nFind the source of the bell",
  showQuestOnTV: true,
  showQuestOnController: true,
  showPartyInventories: true,
  showPartyAbilities: true,
  showNpcInventories: true,
  showNpcAbilities: true,
  ttsEnabled: true,
  ttsVoiceId: undefined,
  ttsVolume: 1,
  createdAt: timestamp,
  updatedAt: timestamp
};

/** Name, colour, move, roll, outcome, note. */
const SAMPLE: Array<[string, string, string, number, SeatOutcome, string]> = [
  ["Aster Vale", "gold", "Cuts the rope holding the drawbridge", 17, "success", "The bridge drops"],
  ["Bram Oakhand", "#6fb7ff", "Calms the panicking horses before they drag the wagon and everybody in it over the edge", 8, "partial", "Two horses bolt"],
  ["Cyra", "#e58cff", "Searches the hold", 5, "failure", "Only wet straw"],
  ["Dagny Stormborn-Ravensworth", "#7fe0a0", "Climbs the mast with the lantern", 18, "success", "Spots the far shore"],
  ["Eli", "#ff9c6a", "Holds the door", 12, "partial", "Shoulder gives way"],
  ["Fenn", "#8fe3e8", "Sings to keep everyone steady", 15, "success", "The crew stops shaking"],
  ["Greta Holt", "#ff7a8a", "Shoots at the shape in the water", 4, "failure", "The bolt sinks"],
  ["Hob", "#c9d36a", "Hides under the table", 14, "success", "Nobody looks down"],
  ["Isolde", "#d8dcef", "Reads the runes on the anchor", 16, "success", "They are a warning"],
  ["Jory", "#a98bff", "Bribes the ferryman with the last silver", 11, "partial", "He wants more"],
  ["Kestrel", "#c99a63", "Races along the rail to cut the second rope", 19, "success", "Both ropes are gone"],
  ["Lune", "#7f95ff", "Holds the ward against the cold", 6, "failure", "Frost creeps in"],
];
const ROLLED: Record<SeatOutcome, DiceOutcome> = { success: "success", partial: "partial-success", failure: "failure" };

/** Health, conditions and everything else worth looking at on the sample heroes. */
const HEALTH = [18, 9, 5, 22, 14, 20, 2, 11, 24, 16, 7, 19];
const STATES: Record<number, string[]> = { 1: ["poisoned"], 3: ["raging"], 5: ["blessed"], 8: ["shielded"], 9: ["stunned"], 11: ["frozen"] };
const bars = (i: number) => [{ name: "HP", value: HEALTH[i], maxValue: 24 }, ...[["Stamina", "#e0c04a"], ["Focus", "#8f7bff"], ["Resolve", "#5bc0d8"]].slice(0, [1, 1, 2, 1, 1, 3][i % 6]).map(([name, color], n) => ({ name, color, value: 4 + ((i * 3 + n * 2) % 7), maxValue: 10 }))];
const KNOWS = ["Steady hands: never drops what matters", "Second wind (once a day, gets back up)"];

/** A party in the middle of a round, with nothing saved and no storyteller asked. */
function sampleTable({ heroes, phase, split, connection }: DebugTable, round: number): Partial<Campaign> {
  if (phase === "fight") {
    const fight = sampleFight(heroes, round);
    if (!connection) return fight;
    // Exercise the same rail, turn indicator, table notice and Tome as play
    // without ever acquiring a seat or submitting a move to a real campaign.
    const resumed = connection === "resumed";
    const activeId = fight.players!.at(-1)!.id;
    const affected = fight.players!.filter(p => connection !== "partial" || p.id !== activeId);
    for (const player of affected) player.away = !resumed;
    const names = affected.map(p => p.characterName).join(", ");
    const turn = fight.locations![0].turnState!;
    turn.activeId = activeId;
    fight.turnState = turn;
    fight.seatMoves = {};
    fight.overview = connection === "paused" ? "The fight waits for a hero to return."
      : `It’s ${fight.players!.at(-1)!.characterName}’s turn on the bridge.`;
    fight.displayEvents = [...debugCampaign.displayEvents, {
      id: `debug-${round}-connection`, createdAt: new Date().toISOString(), locationId: "bridge",
      type: "system", speaker: "SYSTEM", about: affected.map(p => p.id),
      content: `${names} ${resumed ? "reconnected to" : "disconnected from"} the table.`,
    }];
    return fight;
  }
  const cast = SAMPLE.slice(0, heroes), id = (i: number) => `debug-hero-${i}`, at = new Date().toISOString();
  const event = (e: Partial<DisplayEvent> & Pick<DisplayEvent, "type">, n: string): DisplayEvent => ({ id: `debug-${round}-${n}`, createdAt: at, ...e });
  const passages = [
    "The rope parts with a crack and the drawbridge slams down across the black water.",
    "Hooves hammer the planks. Two horses tear loose, and below deck there is nothing but straw.",
    "From the masthead the lantern swings, once, twice, and finds a line of pale sand.",
    "Something very large turns over beneath the hull.",
  ];
  const place = (i: number) => (split && i % 4 > 1 ? "cellar" : "bridge");
  const spot = { objects: [], cover: [], exits: [], createdAt: at };
  return {
    focusedLocationId: "bridge",
    locations: split ? [{ ...spot, id: "bridge", name: "The Black Bridge" }, { ...spot, id: "cellar", name: "The Smugglers' Cellar", ambience: { mood: "mystery", intensity: 0.6, updatedAt: at } }] : undefined,
    players: cast.map(([characterName, color], i) => ({
      locationId: split ? place(i) : undefined,
      id: id(i), name: `Player ${i + 1}`, characterName, color, inventory: [], abilities: KNOWS, notes: "", stats: bars(i), conditions: STATES[i],
    })),
    pendingActions: phase === "choosing"
      ? Object.fromEntries(cast.flatMap(([, , action], i) => (i % 3 === 2 ? [] : [[id(i), { action, lockedAt: at }]])))
      : undefined,
    seatMoves: phase === "story"
      ? Object.fromEntries(cast.map(([, , text, , outcome, note], i) => [id(i), { text, at, outcome, note, told: true }]))
      : undefined,
    displayEvents: phase === "story" ? [
      ...debugCampaign.displayEvents,
      ...cast.map(([speaker, , reason, roll, outcome], i) => event({
        type: "dice", speaker, playerId: id(i), content: reason, locationId: split ? place(i) : undefined,
        dice: { notation: "1d20+2", reason, rolls: [roll], modifier: 2, total: roll + 2, dc: 15, outcome: ROLLED[outcome] },
      }, `roll-${i}`)).sort((a, b) => (a.locationId || "").localeCompare(b.locationId || "")),
      ...passages.map((content, n) => event({
        type: "narration", speaker: "NARRATOR", content,
        // The bridge slams on its word, and the hooves cost somebody a little blood.
        ...(n === 0 ? { marks: [{ at: 26, cue: "door-slam" as const, visual: "shake" as const }] } : n === 1 ? { facts: [{ kind: "hit" as const, id: id(1 % heroes), at: 5, share: 0.2 }] } : {}),
        locationId: split ? place(n) : undefined, about: cast.map((_, i) => id(i)).filter((_, i) => i % 4 === n),
      }, `line-${n}`)),
    ] : debugCampaign.displayEvents,
  };
}

/** The end of a round: two foes strike back, then it is a hero's turn. */
function sampleFight(heroes: number, round: number): Partial<Campaign> {
  const at = new Date().toISOString(), id = (i: number) => `debug-hero-${i}`, last = heroes - 1;
  const cast = SAMPLE.slice(0, heroes), names = cast.map(([name]) => name);
  const event = (e: Partial<DisplayEvent> & Pick<DisplayEvent, "type">, n: string): DisplayEvent => ({ id: `debug-${round}-${n}`, createdAt: at, locationId: "bridge", ...e });
  const roll = (speaker: string, reason: string, face: number, outcome: DiceOutcome, playerId?: string) => event({ type: "dice", speaker, playerId, content: reason, dice: { notation: "1d20", reason, rolls: [face], modifier: 0, total: face, dc: 10, outcome, isNpc: !playerId } }, `roll-${speaker}`);
  const foe = (key: string, name: string, value: number, maxValue: number, plan: string) => ({ id: key, name, description: "", locationId: "bridge", stats: [{ name: "HP", value, maxValue }], defense: 12, attacks: [{ name: "Hooked blade", damage: "1d8" }], plan: { text: plan, move: "attack" as const } });
  const foes = ["captain", "raiders", "shots", "flankers"], order = [id(0), "captain", ...cast.slice(1, 4).map((_, i) => id(i + 1)), "raiders", "shots", ...cast.slice(4).map((_, i) => id(i + 4)), "flankers"];
  const unit = (key: string, name: string, count: number, maxCount: number, plan: string) => ({ ...foe(key, name, count, maxCount, plan), isGroup: true, count, maxCount });
  return {
    ambience: { mood: "battle", intensity: 0.8, updatedAt: at },
    focusedLocationId: "bridge",
    locations: [{ id: "bridge", name: "The Black Bridge", objects: [], cover: [], exits: [], createdAt: at, turnState: { mode: "combat", classic: true, round: 2, order, activeId: id(0), foes } }],
    turnState: { mode: "combat", classic: true, round: 2, order, activeId: id(0), foes },
    players: cast.map(([characterName, color], i) => ({
      locationId: "bridge", id: id(i), name: `Player ${i + 1}`, characterName, color, inventory: [], abilities: i === 5 ? ["Instant speed: moves before thought", ...KNOWS] : KNOWS, notes: "", stats: bars(i).map((s) => (s.name === "HP" && !i ? { ...s, value: 11 } : s)), conditions: STATES[i],
    })),
    storyCharacters: [{ ...foe("captain", "Captain Rusk", 9, 26, `Aims at ${names[0]}`), description: "A broad woman in a dented breastplate, one eye gone white.", conditions: ["enraged"] },
      unit("raiders", "Raider front ranks", 25, 40, "Push across the bridge"), unit("shots", "Raider sharpshooters", 20, 20, "Take aim from the rocks"), unit("flankers", "Raider flankers", 3, 8, "Circle behind you"),
      { ...foe("ally", "Old Maren", 12, 16, ""), plan: undefined, ally: true, color: "#8fd6c0", status: "Guards the wounded" }],
    seatMoves: { [id(last)]: { text: "Attacks Captain Rusk with crossbow", at, outcome: "success", note: "8 damage", told: true } },
    displayEvents: [
      ...debugCampaign.displayEvents,
      roll(names[last], "Crossbow at Captain Rusk", 16, "strong-success", id(last)),
      event({ type: "narration", speaker: "NARRATOR", quick: true, content: `**${names[last]}** hits Captain Rusk with crossbow for **8**.`, about: [id(last)], facts: [{ kind: "hit", id: "captain", at: 0, share: 0.3, from: 17 }] }, "blow-1"),
      roll("Captain Rusk", `Hooked blade at ${names[0]}`, 14, "success"),
      roll("Raider front ranks", `Hooked blade at ${names[last]}`, 6, "failure"),
      event({ type: "narration", speaker: "NARRATOR", quick: true, content: `**Captain Rusk** hits ${names[0]} with hooked blade for **7**.`, about: [id(0)], facts: [{ kind: "hit", id: id(0), at: 0, share: 0.3, from: 18 }] }, "blow-2"),
      event({ type: "narration", speaker: "NARRATOR", quick: true, content: `**Raider front ranks** miss ${names[last]} with hooked blade.`, about: [id(last)], facts: [{ kind: "miss", id: id(last), at: 0, share: 0 }] }, "blow-3"),
    ],
  };
}

export default function DebugShowcase({ onExit }: { onExit: () => void }) {
  const [table, setTable] = useState<DebugTable & { round: number }>();
  const campaign = useMemo(() => (table ? { ...debugCampaign, ...sampleTable(table, table.round) } : debugCampaign), [table]);
  // The gallery previews music (mood/outro/theme tabs) — silence the bard on exit.
  useEffect(() => () => {
    bgmStop();
    ambienceStop();
    sfxStop();
  }, []);
  return (
    <>
      <HostStage campaign={campaign} onExit={onExit} theme="fantasy" debugMode
        onDebugTable={(next) => setTable((now) => ({ ...next, round: (now?.round ?? 0) + 1 }))} />
    </>
  );
}
