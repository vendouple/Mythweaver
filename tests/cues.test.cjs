const test = require("node:test");
const assert = require("node:assert/strict");
const { takeMarks, rationEffects, spreadCues, factsBetween, placeFacts, vitalsOf, strikeOf, soundsOf, charAtLetter, lettersIn } = require("../src/lib/campaign/cues.ts");
const { settingOf } = require("../src/lib/campaign/setting.ts");
const { expandPlaybackEvent } = require("../src/lib/campaign/beats.ts");
const { normalizeTurnPayload } = require("../src/lib/aqua/turnPayload.ts");
const { EFFECT_KINDS, SFX_CUES } = require("../src/lib/campaign/stageCatalog.ts");
const { study } = require("../src/components/three/forge/painting.ts");
const { toGrey, spreadNear } = require("../src/lib/server/depth.ts");
const fs = require("node:fs"), path = require("node:path");

const at = (text, mark) => text.slice(charAtLetter(text, mark.at)).trimStart();

test("a mark leaves the text and keeps its word", () => {
  const { text, marks } = takeMarks("The door [[door-slam]]slams behind *you*. [[ Darkness ]] Then nothing. [[nonsense]]");
  assert.equal(text, "The door slams behind *you*. Then nothing.");
  assert.deepEqual(marks.map((m) => m.cue || m.visual), ["door-slam", "darkness"]);
  assert.match(at(text, marks[0]), /^slams/);
  assert.equal(takeMarks("A[[knock]]B").text, "A B");
  assert.equal(takeMarks("Wait[[knock]].").text, "Wait.");
});

test("one effect for each passage and three for each answer", () => {
  const mark = { at: 0, cue: "knock" };
  const out = rationEffects([{ marks: [mark, mark], effect: { visual: "shake" } }, {}, { effect: { visual: "flash" } }, { marks: [mark] }, { marks: [mark] }]);
  assert.equal(out[0].marks.length, 1);
  assert.equal(out[0].effect, undefined);
  assert.ok(out[2].effect);
  assert.ok(out[3].marks);
  assert.equal(out[4].marks, undefined);
});

test("an answer is cleaned of marks everywhere it is shown or spoken", () => {
  const out = normalizeTurnPayload({ story: [{ speaker: "NARRATOR", content: "A bell [[bell]] rings.", speechParts: [{ role: "narrator", text: "A bell [[bell]] rings." }] }, { content: "[[bell]]" }] });
  assert.equal(out.story.length, 1);
  assert.equal(out.story[0].content, "A bell rings.");
  assert.equal(out.story[0].speechParts[0].text, "A bell rings.");
  assert.equal(out.story[0].marks[0].cue, "bell");
  assert.equal(normalizeTurnPayload({ story: [{ content: "[[bell]]" }] }), null);
});

test("marks follow their word when a long passage is split", () => {
  const { text, marks } = takeMarks(`${"The hall is long and quiet and full of old dust. ".repeat(9)}Then the roof [[explosion]]bursts open above them all.`);
  const parts = expandPlaybackEvent({ id: "e", type: "narration", speaker: "NARRATOR", content: text, marks, createdAt: "" }, { players: [], storyCharacters: [] });
  assert.ok(parts.length > 1);
  const holders = parts.filter((p) => p.marks);
  assert.equal(holders.length, 1);
  assert.match(at(holders[0].content, holders[0].marks[0]), /^bursts/);
  assert.equal(spreadCues({}, parts), parts);
});

test("facts come from the health of the table and land on the right passage", () => {
  const one = (id, value, canAct = true) => ({ id, name: id, canAct, stats: [{ name: "HP", value, maxValue: 20 }] });
  const before = vitalsOf({ players: [one("ana", 20), one("bo", 6), one("cy", 5)], storyCharacters: [one("Wolf", 20)] });
  const table = { players: [one("ana", 14), one("bo", 0, false), one("cy", 12)], storyCharacters: [one("Wolf", 20), one("New", 4)] };
  const facts = factsBetween(before, vitalsOf(table));
  assert.deepEqual(facts.map((f) => [f.id, f.kind]), [["ana", "hit"], ["bo", "down"], ["cy", "heal"]]);
  const events = [
    { id: "1", type: "narration", content: "Snow falls on the pass.", about: [] },
    { id: "2", type: "narration", content: "The wolf's *claws* cut across Ana's arm.", about: ["ana"] },
    { id: "3", type: "narration", content: "Bo staggers and drops.", about: ["bo"] },
    { id: "4", type: "dialogue", content: "Warmth floods back into Cy.", about: ["cy"] },
  ];
  placeFacts(events, facts, table);
  assert.equal(events[0].facts, undefined);
  assert.deepEqual(events.slice(1).map((e) => e.facts.map((f) => f.id)), [["ana"], ["bo"], ["cy"]]);
  assert.match(at("The wolf's claws cut across Ana's arm.", events[1].facts[0]), /^claws/);
  assert.equal(strikeOf(events[1].facts[0], events[1].content).layers[0].cue, "blade-hit");
  assert.equal(strikeOf({ kind: "hit", id: "a", at: 0, share: 0.5 }, "Flames roll over him.").visual, "fire");
});

test("every sound an effect uses is recorded and can be called", () => {
  const files = new Set(fs.readdirSync(path.join(__dirname, "../public/music/SFX")).map((f) => f.replace(/\.\w+$/, "")));
  for (const cue of SFX_CUES) assert.ok(files.has(cue), cue);
  for (const kind of EFFECT_KINDS) for (const wired of [true, false]) for (const layer of soundsOf(kind, 0.5, wired)) assert.ok(SFX_CUES.includes(layer.cue), layer.cue);
  assert.ok(soundsOf("lightning", 0.2, false)[0].after > soundsOf("lightning", 1, false)[0].after);
});

test("a scene knows whether there is a roof", () => {
  assert.equal(settingOf({ currentScene: "The Drowsy Fox tavern" }), "indoors");
  assert.equal(settingOf({ currentScene: "Street outside the tavern" }), "outdoors");
  assert.equal(settingOf({ currentScene: "Old mine shaft" }), "underground");
  assert.equal(settingOf({ currentScene: "Forest", ambience: { acoustics: ["cave"] } }), "underground");
  assert.equal(settingOf({ currentScene: "Forest", setting: "underwater" }), "underwater");
});

test("lamps are found in a picture and a bright sky is not one", () => {
  const wide = 256, tall = 144, rgba = new Uint8ClampedArray(wide * tall * 4).fill(12);
  const paint = (x0, y0, x1, y1, c) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) rgba.set([...c, 255], (y * wide + x) * 4); };
  paint(0, 0, wide, 40, [190, 210, 255]);
  paint(60, 90, 66, 96, [255, 200, 90]);
  const { lamps } = study(rgba, wide, tall), red = (x, y) => lamps[(y * wide + x) * 4];
  assert.ok(red(63, 93) > 150);
  assert.ok(red(128, 10) < 40);
});

test("depth is spread to the whole range and edges stay near", () => {
  const grey = toGrey(Float32Array.from([2, 4, 6, 10]));
  assert.ok(grey.at(-1) > grey[0]);
  const spread = spreadNear(Uint8Array.from([0, 0, 200, 0, 0]), 5, 1);
  assert.ok(spread[1] > 0 && spread[3] > 0);
});

test("sound levels belong to real sounds and stay within reason", () => {
  const { SFX_LEVELS, SFX_ENDS, AMBIENCE_LEVELS } = require("../src/lib/client/sfxLevels.ts"), { SFX_CUES, AMBIENCE_SOUNDS } = require("../src/lib/campaign/stageCatalog.ts");
  for (const name of Object.keys(AMBIENCE_LEVELS)) assert.ok(AMBIENCE_SOUNDS.includes(name), name);
  for (const [name, [louder, skip]] of Object.entries(SFX_LEVELS)) assert.ok(SFX_CUES.includes(name) && Math.abs(louder) <= 14 && skip >= 0 && skip < 3, name);
  for (const name of Object.keys(SFX_ENDS)) assert.ok(SFX_CUES.includes(name), name);
});
