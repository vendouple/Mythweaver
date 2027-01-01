const assert = require("node:assert/strict");
const { test } = require("node:test");
const store = require("../src/lib/campaign/store.ts");
const client = require("../src/lib/aqua/client.ts");
const chat = require("../src/lib/aqua/chat.ts");
const tools = require("../src/lib/tools/registry.ts");
const { buildCampaignContext, focusPlan, plainMessage } = require("../src/lib/campaign/context.ts");
const { relevantChapters, recall } = require("../src/lib/campaign/chronicle.ts");
const where = require("../src/lib/campaign/positions.ts");

const hero = (id, locationId = "inn", more = {}) => ({ id, name: id, characterName: id, joinedAt: "x", inventory: [], abilities: [], notes: "", stats: [{ name: "HP", value: 20, maxValue: 20 }], locationId, ...more });
const place = (id, more = {}) => ({ id, name: id[0].toUpperCase() + id.slice(1), objects: [], cover: [], exits: [], turnState: { mode: "exploration" }, ...more });
const npc = (id, locationId, more = {}) => ({ id, name: id, description: `${id} looks on`, stats: [], locationId, ...more });
const fixture = (more = {}) => ({ id: "long", title: "Long", status: "active", campaignType: "dnd", difficulty: "medium", startingStory: "A road.", ttsEnabled: false, musicTheme: "modern", currentScene: "Inn", overview: "Rain on the roof",
  players: [hero("ann"), hero("bo")], storyCharacters: [], messages: [], displayEvents: [], images: [], playerActions: {}, partyActions: [], focusedLocationId: "inn",
  locations: [place("inn"), place("mill"), place("crypt")], ...more });
async function saved(t, more) {
  const { id: _, ...rest } = fixture(more);
  const c = Object.assign(await store.createCampaign("Long test", "A road."), rest);
  t.after(() => store.deleteCampaign(c.id));
  await store.saveCampaign(c);
  return c.id;
}
const said = (i, content) => ({ id: `m${i}`, role: i % 2 ? "assistant" : "user", name: i % 2 ? undefined : "ann", content, createdAt: "x" });
const told = (text) => JSON.stringify({ story: [1, 2, 3, 4, 5, 6].map((n) => ({ speaker: "NARRATOR", content: `${text} part ${n}` })), playerUpdates: [{}], direction: { music: {} } });

test("a saga with hundreds of people and places stays readable, and every id that matters is there", () => {
  const c = fixture({ storyCharacters: [npc("Mira", "inn"), npc("Oldrin", "crypt"), ...Array.from({ length: 200 }, (_, i) => npc(`extra${i}`, `far${i % 60}`, { portraitUrl: "/face.png" }))],
    images: Array.from({ length: 100 }, (_, i) => ({ id: `img${i}`, url: `/${i}.png`, prompt: "p".repeat(900) })), messages: [said(0, "I ask about Oldrin.")] });
  c.locations.push(...Array.from({ length: 60 }, (_, i) => place(`far${i}`, { description: "d".repeat(2000) })));
  c.locations[2].imageId = "img3";
  const text = buildCampaignContext(c);
  assert.ok(text.length < 24_000, `${text.length} characters`);
  const detail = text.match(/those who matter now: (\[.*\])/)[1];
  assert.deepEqual(JSON.parse(detail).map((n) => n.name), ["Mira", "Oldrin"], "who is here and who was named");
  assert.doesNotMatch(text, /face\.png/);
  assert.match(text, /"img3","place":"Crypt"/, "the picture of a place to return to");
});

test("nothing falls between the transcript and the summary", () => {
  const c = fixture({ messages: Array.from({ length: 40 }, (_, i) => said(i, i % 2 ? told(`beat${i}`) : `move${i}`)) });
  const text = buildCampaignContext(c);
  for (let i = 0; i < 40; i++) assert.ok(text.includes(i % 2 ? `beat${i} part 1` : `move${i}`), `message ${i}`);
  assert.match(plainMessage(told("x")), /part 1.*part 6/s, "every passage, none of the bookkeeping");
  assert.doesNotMatch(plainMessage(told("x")), /direction|playerUpdates/);
});

test("a long plan is cut around the chapter being played", () => {
  const plan = `# Plan\n${Array.from({ length: 12 }, (_, i) => `## Chapter ${i + 1}: part\n${`step${i + 1} `.repeat(150)}`).join("\n")}\nCurrent: Chapter 9`;
  const cut = focusPlan(plan);
  assert.ok(cut.length < 4_300); assert.match(cut, /Chapter 9: part\nstep9/); assert.match(cut, /^Current: Chapter 9/);
});

test("old chapters return when they matter, and recall finds the exact words", () => {
  const c = fixture({ chronicle: [{ id: "1", title: "The silver key", text: "Mira gave them a silver key.", names: ["Mira"], createdAt: "" }, { id: "2", title: "Storm", text: "A storm sank the ferry.", names: ["Ferry"], createdAt: "" }], storyCharacters: [npc("Mira", "inn")] });
  assert.deepEqual(relevantChapters(c, "They meet Mira again").map((x) => x.id), ["1"]);
  assert.match(buildCampaignContext(c), /Mira gave them a silver key/); assert.doesNotMatch(buildCampaignContext(c), /sank the ferry/);
  const tome = [{ id: "a", type: "dialogue", speaker: "Mira", content: "Never open the blue door.", locationId: "inn" }, { id: "b", type: "dice", content: "blue door" }];
  assert.deepEqual(recall(c, tome, "what about the blue door?").moments, [{ who: "Mira", text: "Never open the blue door." }]);
  assert.equal(recall(c, tome, "blue door", "mill").moments.length, 0);
});

test("a sweep lets go only of what it read, adds a chapter and keeps whoever is fighting", async (t) => {
  const id = await saved(t, { messages: Array.from({ length: 60 }, (_, i) => said(i, `${i} ${"word ".repeat(600)}`)),
    storyCharacters: [npc("Mira", "inn"), npc("Mira2", "inn", { inventory: ["Key"] }), npc("Rat", "mill"), npc("Rat2", "mill")],
    locations: [place("inn"), place("mill", { turnState: { mode: "combat", order: ["Rat2"], foes: ["Rat2"] } })] });
  t.mock.method(client, "aquaConfig", () => ({ chatModel: "mock", fastModel: "", maxContextChars: 200000 }));
  t.mock.method(store, "logCampaignEvent", async () => {});
  let read = "";
  const asked = t.mock.method(client, "aquaFetch", async (_, init) => {
    read = JSON.parse(init.body).messages[1].content;
    return { message: { tool_calls: [{ id: "h", type: "function", function: { name: "apply_housekeeping", arguments: JSON.stringify({ storySummary: "They set out.", chapter: { title: "Setting out", text: "They left the inn.", names: ["Inn"] }, openThreads: ["Mira wants her key"], duplicateNpcs: [{ keepId: "Mira", removeIds: ["Mira2"] }, { keepId: "Rat", removeIds: ["Rat2"] }] }) } }] } };
  });
  const sweep = async () => { const { ran } = await chat.retryHousekeepingNow(id); while (chat.isHousekeepingRunning(id)) await new Promise((r) => setTimeout(r, 5)); return ran; };
  assert.equal(await sweep(), true, "works without a small model");
  let c = await store.getCampaign(id);
  const first = Number(c.messages[0].id.slice(1));
  assert.ok(first > 0 && first < 40, "a long backlog goes in parts");
  assert.ok(read.includes(`${first - 1} word`) && !read.includes(`${first} word`), "read exactly what was dropped");
  assert.deepEqual([c.chronicle.length, c.threads[0], c.storyCharacters.map((n) => n.name).join()], [1, "Mira wants her key", "Mira,Rat,Rat2"]);
  assert.deepEqual(c.storyCharacters[0].inventory, ["Key"], "what only the copy knew is kept");
  while (await sweep());
  c = await store.getCampaign(id);
  assert.ok(c.messages.length <= 40 && asked.mock.callCount() < 5);
});

test("a big cast asks for a sweep once, not every turn", () => {
  const c = fixture({ storyCharacters: Array.from({ length: 12 }, (_, i) => npc(`n${i}`, "inn")) });
  assert.equal(chat.getHousekeepingStatus(c).pending, true);
  c.housekeeping = { npcCount: 12 }; assert.equal(chat.getHousekeepingStatus(c).pending, false);
  c.storyCharacters.push(...Array.from({ length: 6 }, (_, i) => npc(`m${i}`, "inn"))); assert.equal(chat.getHousekeepingStatus(c).pending, true);
});

test("a group travels whole: spot cleared, way remembered, companions along, screen with them", async (t) => {
  const id = await saved(t, { players: [hero("ann", "inn", { zoneId: "bar" }), hero("bo")], storyCharacters: [npc("Dog", "inn", { ally: true }), npc("Host", "inn")] });
  const part = await tools.runTool(id, "move_player", { playerIds: ["ann"], locationId: "the mill" });
  assert.deepEqual([part.locationId, part.tvFollowed, part.moved], ["mill", false, ["ann"]]);
  let c = await store.getCampaign(id);
  assert.deepEqual([c.players[0].zoneId, c.focusedLocationId, c.storyCharacters[0].locationId], [undefined, "inn", "inn"], "the dog stays with bo");
  const rest = await tools.runTool(id, "move_player", { playerIds: ["bo", "nobody"], locationId: "mill" });
  assert.deepEqual([rest.tvFollowed, rest.notMoved, rest.place.objects], [true, ["nobody"], []]);
  c = await store.getCampaign(id);
  assert.deepEqual([c.focusedLocationId, ...c.storyCharacters.map((n) => n.locationId)], ["mill", "mill", "inn"]);
  assert.equal(c.locations[0].lastSeen, "Rain on the roof");
  assert.ok(c.locations[0].connections.some((x) => x.destinationId === "mill"));
  assert.match((await tools.runTool(id, "move_player", { playerIds: ["nobody"], locationId: "inn" })).error, /Nobody moved/);
});

test("a story update can walk somebody into a new place, never into nowhere", async (t) => {
  const id = await saved(t, { storyCharacters: [npc("Host", "inn")] });
  await tools.runTool(id, "update_campaign_state", { playerUpdates: [{ playerId: "ann", locationId: "old bell tower", zoneId: "stairs" }], npcUpdates: [{ name: "Host", locationId: "somewhere-odd" }] });
  const c = await store.getCampaign(id), tower = c.locations.find((l) => l.name === "Old bell tower");
  assert.equal(c.players[0].locationId, tower.id); assert.ok(tower.zones.some((z) => z.id === "stairs"));
  assert.equal(c.storyCharacters[0].locationId, "inn");
  assert.equal(c.locations.length, 4);
});

test("leaving a fight ends it, and split groups know the way to each other", () => {
  const c = fixture({ locations: [place("inn", { connections: [{ destinationId: "mill", travelTime: "10 min" }], turnState: { mode: "combat", order: [], foes: [] } }), place("mill", { connections: [{ destinationId: "crypt" }] }), place("crypt")] });
  const before = where.whereHeroesAre(c);
  for (const p of c.players) where.goTo(c, p, c.locations[2]);
  assert.equal(where.followHeroes(c, before), true); assert.equal(c.locations[0].turnState.mode, "exploration");
  where.goTo(c, c.players[0], c.locations[0]);
  assert.match(where.describeGroups(c), /Inn \[inn\]: ann.*Crypt: Mill > Crypt \(first leg 10 min\)/);
});

test("objects that go unmentioned stay, with the progress made on them", async (t) => {
  const id = await saved(t);
  const set = (args) => tools.runTool(id, "update_location", args);
  await set({ objects: [{ name: "Chest", state: { locked: true, pins: 3 } }, { name: "Lamp" }] });
  await set({ objects: [{ name: "lamp", note: "lit" }, { name: "Rope" }] });
  await set({ removeObjects: ["Rope"] });
  const [inn] = (await store.getCampaign(id)).locations;
  assert.deepEqual(inn.objects.map((o) => [o.name.toLowerCase(), o.state?.pins, o.note]), [["chest", 3, undefined], ["lamp", undefined, "lit"]]);
});

test("a told journey lands in the new place: screen, scene label, passages and choices", async (t) => {
  const id = await saved(t, { messages: [said(1, told("before"))] });
  t.mock.method(tools, "queueMissingPlayerPortraits", () => {});
  for (const n of ["logCampaignDebug", "logCampaignEvent"]) t.mock.method(store, n, async () => {});
  t.mock.method(client, "aquaConfig", () => ({ chatModel: "mock", fastModel: "", maxContextChars: 200000 }));
  t.mock.method(client, "aquaFetch", async () => ({ message: { tool_calls: [{ id: "n", type: "function", function: { name: "narrate_turn", arguments: JSON.stringify({
    story: [{ speaker: "NARRATOR", content: "The wheel turns in the dark." }], direction: { music: { mood: "calm" }, combat: "keep", sceneDescription: "A mill." }, currentScene: "Inside the Mill",
    playerUpdates: ["ann", "bo"].map((playerId) => ({ playerId, locationId: "mill" })), playerActions: [{ playerId: "ann", actions: [{ title: "Listen", prompt: "I listen." }] }] }) } }] } }));
  await chat.runDungeonMaster(id, "ann", "We go to the mill.", { playerId: "ann", playerIds: ["ann", "bo"] });
  const c = await store.getCampaign(id);
  assert.deepEqual([c.focusedLocationId, c.currentScene, c.playerActions.ann[0].title, c.players[1].locationId], ["mill", "Inside the Mill", "Listen", "mill"]);
  assert.equal(c.displayEvents.find((e) => /wheel turns/.test(e.content)).locationId, "mill");
});
