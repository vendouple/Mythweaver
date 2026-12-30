const assert = require("node:assert/strict");
const { test } = require("node:test");
const { dealMoves, diceGroup, normalizeSeatMoves, pacingDirective, resolveAbout, seatView, shortMove, stampMoves } = require("../src/lib/campaign/seats.ts");
const { expandPlaybackEvent } = require("../src/lib/campaign/beats.ts");
const { planSpeechClips } = require("../src/lib/tts/plan.ts");

const at = "2026-01-01T00:00:00.000Z";
const table = () => ({
  players: [{ id: "a", name: "Ann", characterName: "Ava Stone" }, { id: "b", name: "Bob", characterName: "Bo" }, { id: "c", name: "Cy", characterName: "Ava Reed" }].map((p) => ({ ...p, locationId: "here" })),
  storyCharacters: [], locations: [{ id: "here", turnState: { mode: "exploration" } }],
});
const roll = (playerId, rolls, outcome, extra = {}) => ({ id: playerId + rolls, type: "dice", playerId, createdAt: at, dice: { notation: "1d20", reason: "", rolls, modifier: 0, total: rolls[0], outcome, ...extra } });

test("a declared action is never read back or voiced, but the story about a hero keeps who it is about", () => {
  const c = table(), echo = { id: "e", type: "playerAction", speaker: "Bo", playerId: "b", content: "I open the door", echo: true, createdAt: at };
  assert.deepEqual(expandPlaybackEvent(echo, c), []);
  assert.deepEqual(planSpeechClips({ ...c, ttsCharacterVoices: {} }, [echo]), []);
  const [told] = expandPlaybackEvent({ ...echo, echo: undefined, content: "Bo opens the door." }, c);
  assert.equal(told.speaker, "NARRATOR");
  assert.deepEqual(told.about, ["b"]);
});

test("passages find their heroes by tag, by speaker, then by name", () => {
  const c = table();
  assert.deepEqual(resolveAbout(c, ["b", "nobody", "Ava Reed"]), ["b", "c"]);
  assert.deepEqual(resolveAbout(c, undefined, "Bo", "The door gives."), ["b"]);
  assert.deepEqual(resolveAbout(c, undefined, "NARRATOR", "The rope snaps in Bo's hands."), ["b"]);
  // Two heroes share a first name, and "Bo" is not part of "Bones".
  assert.equal(resolveAbout(c, undefined, "NARRATOR", "Ava smiles at the Bones."), undefined);
});

test("long moves are cut at a word for the TV only", () => {
  const long = "I " + "carefully ".repeat(20) + "open the door";
  assert.ok(shortMove(long).length <= 68);
  assert.match(shortMove(long), /carefully…$/);
  assert.equal(shortMove("*Wait*"), "Wait");
});

test("server dice outrank what the storyteller claims, and results stay hidden until told", () => {
  const c = table();
  dealMoves(c, [{ playerId: "a", text: "Jump" }, { playerId: "b", text: "Wait" }], at);
  stampMoves(c, [{ playerId: "a", outcome: "success", note: "one two three four five six seven eight nine" }, { playerName: "Bo", outcome: "none", note: "Bored" }], [roll("a", [3], "hard-failure")], ["a", "b"]);
  assert.equal(c.seatMoves.a.outcome, "failure");
  assert.equal(c.seatMoves.a.note.split(" ").length, 8);
  assert.equal(c.seatMoves.b.outcome, undefined);
  const hidden = seatView(c, c.players[0], { busy: true, revealed: new Set() });
  assert.deepEqual(hidden, { state: "ready", text: "Jump" });
  assert.equal(seatView(c, c.players[0], { busy: true, revealed: new Set(["a"]) }).outcome, "failure");
  assert.equal(seatView(c, c.players[0], { busy: false, revealed: new Set() }).state, "thinking");
  c.locations[0].pendingActions = { a: { action: "Run away", lockedAt: at } };
  assert.equal(seatView(c, c.players[0], { busy: false, lingering: true, revealed: new Set(["a"]) }).text, "Run away");
  assert.deepEqual(normalizeSeatMoves(JSON.parse(JSON.stringify(c.seatMoves)), c.players), c.seatMoves);
});

test("checks share one throw until a natural 20 or 1, or until the tray is full", () => {
  const plain = roll("a", [12], "success");
  assert.equal(diceGroup([plain, plain, roll("b", [20], "critical-success"), plain]), 2);
  assert.equal(diceGroup([roll("b", [1], "critical-failure"), plain]), 0);
  assert.equal(diceGroup(Array(8).fill(plain)), 3);
  assert.equal(diceGroup([plain, roll("a", [4, 9], "failure", { d20Mode: "advantage", total: 9 }), roll("a", [6], undefined, { notation: "2d6" })]), 2);
});

test("bigger tables do not get longer stories", () => {
  assert.equal(pacingDirective(2), "");
  assert.match(pacingDirective(8), /at most 5 story/);
  assert.match(pacingDirective(12), /at most 7 story.*about 210 words/);
});
