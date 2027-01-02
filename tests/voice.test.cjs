const test = require("node:test");
const assert = require("node:assert/strict");
const { firstBeats, finaleWait, FINALE_HOLD_MS } = require("../src/lib/client/opening.ts");
const { tellingPrompt, voiceReminder } = require("../src/lib/aqua/voice.ts");
const { resolveAbout } = require("../src/lib/campaign/seats.ts");
const { splitEntry } = require("../src/lib/campaign/kit.ts");

const event = (id, type, speaker = "NARRATOR") => ({ id, type, speaker, content: id, createdAt: "" });
const events = [event("intro", "system", "Host"), event("one", "narration"), event("two", "dialogue", "Ana"), event("bg", "system", "SYSTEM"), event("three", "narration")];

test("after the loading screen the whole opening plays in order, without the setup text", () => {
  const { play, recap } = firstBeats({ status: "active", displayEvents: events }, new Set(["intro"]));
  assert.deepEqual(play.map((e) => e.id), ["one", "two", "three"]);
  assert.equal(recap, undefined);
});

test("reloading mid-game only brings the last line back, and a finished saga brings none", () => {
  const { play, recap } = firstBeats({ status: "active", displayEvents: events });
  assert.equal(play.length, 0);
  assert.equal(recap.id, "three");
  assert.deepEqual(firstBeats({ status: "completed", displayEvents: events }), { play: [] });
});

test("the loading screen waits for its bar, then for its world, then only a moment", () => {
  assert.ok(finaleWait(false, false) > finaleWait(true, false));
  assert.equal(finaleWait(true, true), FINALE_HOLD_MS);
});

test("a lone hero is spoken to and several are named", () => {
  const ann = { id: "a", name: "Ann", characterName: "Ann Reed" }, bo = { id: "b", name: "Bo", characterName: "Bo Hale" };
  assert.match(tellingPrompt({ players: [ann] }), /call them "you"/);
  assert.match(tellingPrompt({ players: [ann, { ...bo, away: true }] }), /call them "you"/);
  assert.match(tellingPrompt({ players: [ann, bo] }), /by first name/);
  assert.match(voiceReminder({ players: [ann, bo] }), /heroes' names/);
  assert.deepEqual(resolveAbout({ players: [ann] }, undefined, "NARRATOR", "You open the door."), ["a"]);
  assert.equal(resolveAbout({ players: [ann] }, undefined, "Denny", "You should go."), undefined);
  assert.equal(resolveAbout({ players: [ann, bo] }, undefined, "NARRATOR", "You open the door."), undefined);
});

test("abilities written with a dash still split into a name and a detail", () => {
  assert.deepEqual(splitEntry("Ledger Sight — reads ledgers: fast"), { name: "Ledger Sight", detail: "reads ledgers: fast" });
  assert.deepEqual(splitEntry("Rope: twenty metres"), { name: "Rope", detail: "twenty metres" });
  assert.deepEqual(splitEntry("Hook-ladder"), { name: "Hook-ladder" });
});

test("staying in a place keeps what the storyteller last said, and going back to one brings it back", () => {
  const { applyFocus } = require("../src/lib/campaign/store.ts");
  const place = (id) => ({ id, name: id, description: `The ${id}.`, objects: [], cover: [], exits: [], createdAt: new Date().toISOString() });
  const c = { players: [], storyCharacters: [], images: [], partyActions: [], locations: [place("lobby"), place("roof")], focusedLocationId: "lobby", overview: "Denny is waiting for an answer.", currentScene: "lobby" };
  applyFocus(c, c.locations[0]);
  assert.equal(c.overview, "Denny is waiting for an answer.");
  applyFocus(c, c.locations[1]);
  assert.equal(c.overview, "The roof.");
  applyFocus(c, c.locations[0]);
  assert.equal(c.overview, "Denny is waiting for an answer.");
});
