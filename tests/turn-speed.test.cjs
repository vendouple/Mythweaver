const assert = require("node:assert/strict");
const { test } = require("node:test");
const store = require("../src/lib/campaign/store.ts");
const client = require("../src/lib/aqua/client.ts");
const chat = require("../src/lib/aqua/chat.ts");
const tools = require("../src/lib/tools/registry.ts");
const { extractChecks, rememberChecks, takeCheck } = require("../src/lib/aqua/choiceChecks.ts");
const { seatOutcome } = require("../src/lib/campaign/seats.ts");

const choice = { title: "Cross the ledge", prompt: "I edge along the ledge." };
const tool = (name, args) => ({ id: name, type: "function", function: { name, arguments: JSON.stringify(args) } });
const story = (content, extra) => tool("narrate_turn", {
  story: [{ speaker: "NARRATOR", content }],
  direction: { music: { mood: "tense" }, combat: "keep", sceneDescription: "A narrow ledge." },
  ...extra,
});
const moves = () => ({ hero: { action: choice.prompt, display: choice.title, lockedAt: new Date().toISOString() } });
function fixture() {
  return {
    status: "active", ttsEnabled: false, musicTheme: "modern", difficulty: "hard", rollMode: "standard",
    currentScene: "Ledge", focusedLocationId: "room", storyCharacters: [],
    players: [{ id: "hero", name: "Eve", locationId: "room", inventory: [], abilities: [], stats: [{ name: "HP", value: 12, maxValue: 12 }] }],
    locations: [{ id: "room", name: "Ledge", objects: [], cover: [], exits: [], turnState: { mode: "exploration" } }],
    backdropReview: { scene: "Ledge", description: "A narrow ledge.", imageUrl: "/image.png", locationId: "room" },
    currentImageUrl: "/image.png", playerActions: { hero: [choice] },
  };
}

// Real draft, disk round-trip and dice. Only the provider and optional art are stubbed.
async function table(t, answer) {
  const c = Object.assign(await store.createCampaign("Speed test", "A mountain crossing."), fixture());
  t.after(async () => { await store.deleteCampaign(c.id); });
  t.mock.method(tools, "queueMissingPlayerPortraits", () => {});
  t.mock.method(store, "logCampaignDebug", async () => {});
  t.mock.method(store, "logCampaignEvent", async () => {});
  t.mock.method(client, "aquaConfig", () => ({ chatModel: "mock", fastModel: "", maxContextChars: 20000 }));
  const calls = [];
  t.mock.method(client, "aquaFetch", async (_, init) => {
    const request = JSON.parse(init.body);
    calls.push(request);
    return { message: { tool_calls: answer(calls.length, request) } };
  });
  await store.saveCampaign(c);
  store.recordPlayerHeartbeat(c.id, "hero");
  return { id: c.id, calls };
}

test("solo card applies the real difficulty-adjusted die before the first completion and batches writes", async t => {
  const { id, calls } = await table(t, (step, request) => {
    if (step === 1) {
      assert.match(JSON.stringify(request.tools), /checkDc/);
      return [story("The wind picks up.", { playerActions: [{ playerId: "hero", actions: [{ ...choice, checkDc: 10 }] }] })];
    }
    assert.equal(step, 2);
    assert.doesNotMatch(JSON.stringify(request.tools), /"name":"roll_dice"/);
    assert.match(JSON.stringify(request.messages), /Authoritative roll_dice result/);
    assert.equal(request.messages.filter(m => m.content.includes(choice.prompt)).length, 1, "the declaration only: phone options go by title and the transcript does not echo it");
    return [
      tool("update_location", { hazards: ["Loose gravel"] }),
      tool("set_ambience", { mood: "tense", visuals: ["rain"] }),
      tool("write_campaign_file", { path: "quest_log.md", content: "Find a shelter." }),
      story("The wind shifts.", { memory: "The wind shifted." }),
    ];
  });
  await chat.runDungeonMaster(id, "Eve", "I look around.", { playerId: "hero" });
  const c = await store.getCampaign(id);
  assert.doesNotMatch(JSON.stringify(c), /checkDc/);
  c.locations[0].pendingActions = moves();
  store.applyFocus(c, c.locations[0]);
  await store.saveCampaign(c);
  const result = await chat.resolveExplorationRound(id, "room");
  assert.equal(calls.length, 2);
  const dice = result.displayEvents.filter(e => e.type === "dice");
  assert.equal(dice.length, 1);
  assert.equal(dice[0].dice.dc, 12);
  assert.equal(dice[0].playerId, "hero");
  assert.equal(result.seatMoves.hero.outcome, seatOutcome(dice[0].dice.outcome));
  assert.deepEqual(result.locations[0].hazards, ["Loose gravel"]);
  assert.deepEqual(result.ambience.visuals, ["rain"]);
  assert.match(result.questLog, /Find a shelter/);
  assert.equal(result.memory, "The wind shifted.");
  assert.equal(result.messages.filter(m => m.content === choice.prompt).length, 1);
});

test("failed writes require a correction before narration is accepted", async t => {
  const { id, calls } = await table(t, (step, request) => {
    if (step === 1) return [tool("set_ambience", { mood: "invalid" }), story("Discard me.")];
    assert.match(request.messages.at(-1).content, /Invalid narrate_turn/);
    return [story("Clouds gather.")];
  });
  const { campaign } = await chat.runDungeonMaster(id, "Eve", "I watch.", { playerId: "hero" });
  assert.equal(calls.length, 2);
  assert.doesNotMatch(JSON.stringify(campaign.messages), /Discard me/);
  assert.match(JSON.stringify(campaign.messages), /Clouds gather/);
});

test("a cached check is single-use and never overrides stale, typed, shared, combat or full-rules choices", () => {
  const groups = [{ playerId: "hero", actions: [0, 31, "12", 2.5, 10].map(checkDc => ({ ...choice, checkDc })) }];
  const checks = extractChecks(groups, "hero");
  assert.deepEqual(checks, [{ ...choice, dc: 10 }]);
  assert.doesNotMatch(JSON.stringify(groups), /checkDc/);
  const legacy = { hero: [{ ...choice, checkDc: 12 }] };
  assert.deepEqual(extractChecks(legacy, "hero"), []);
  assert.deepEqual(legacy.hero, [choice]);
  for (const change of [
    c => c.directionTurnId = "new", c => c.difficulty = "easy", c => c.players[0].inventory.push("Rope"),
    c => c.players.push({ id: "other" }), c => c.playerActions.hero = [],
    c => Object.assign(c, { campaignType: "dnd", rulesMode: "full" }),
    (_, l) => l.turnState.mode = "combat", (_, l) => l.pendingActions.hero.display = undefined,
    (_, l) => l.pendingActions.hero.action += " Quickly!", (_, l) => l.pendingActions.hero.say = true,
    (_, l) => l.pendingActions.hero.partyActionId = "party:0", (_, l) => l.objects.push({ name: "Ladder" }),
    null,
  ]) {
    const c = { ...fixture(), id: "fast", directionTurnId: "current" }, l = c.locations[0];
    rememberChecks(c, checks);
    l.pendingActions = moves();
    if (change) change(c, l);
    assert.equal(takeCheck(c, l)?.dc, change ? undefined : 10);
    assert.equal(takeCheck(c, l), undefined);
  }
});

test("a provider cannot reroll a prepared outcome even if it ignores the offered tools", async t => {
  const { id, calls } = await table(t, (step, request) => {
    if (step === 1) return [story("The path narrows.", { playerActions: [{ playerId: "hero", actions: [{ ...choice, checkDc: 12 }] }] })];
    if (step === 2) return [tool("roll_dice", { playerId: "hero", dc: 1 })];
    assert.equal(step, 3);
    assert.match(request.messages.at(-1).content, /without rerolling/);
    return [story("The rocks shift.")];
  });
  await chat.runDungeonMaster(id, "Eve", "I check the path.", { playerId: "hero" });
  const c = await store.getCampaign(id);
  c.locations[0].pendingActions = moves();
  await store.saveCampaign(c);
  const result = await chat.resolveExplorationRound(id, "room");
  assert.equal(calls.length, 3);
  assert.deepEqual(result.displayEvents.filter(e => e.type === "dice").map(e => e.dice.dc), [14]);
});

test("free text still gets normal tools, and encoded direction needs no follow-up", async t => {
  const { id, calls } = await table(t, (step, request) => {
    assert.equal(step, 1);
    assert.ok(request.tools.some(t => t.function.name === "roll_dice"));
    assert.ok(request.tools.some(t => t.function.name === "set_focus"));
    assert.equal(request.tools.some(t => t.function.name === "generate_image"), false);
    assert.doesNotMatch(request.messages[1].content, /I wave/);
    assert.equal(request.messages[1].content.split("A mountain crossing.").length, 2);
    return [story("A climber waves back.", { direction: JSON.stringify({ music: { mood: "wonder" }, combat: "keep", sceneDescription: "A narrow ledge." }) })];
  });
  const { campaign } = await chat.runDungeonMaster(id, "Eve", "I wave.", { playerId: "hero" });
  assert.equal(calls.length, 1);
  assert.equal(campaign.ambience.mood, "wonder");
});

test("subtitle timing includes elapsed reveal and audio wait while leaving a readable tail", () => {
  const { remainingReadMs } = require("../src/lib/campaign/beats.ts");
  const line = "There are ten words for us to read right here.";
  assert.equal(remainingReadMs(line, 0), 4400);
  assert.equal(remainingReadMs(line, 900), 3500);
  assert.equal(remainingReadMs(line, 15000), 1200);
  assert.equal(remainingReadMs("Wait!", 0), 2400);
  assert.equal(remainingReadMs("word ".repeat(200), 0), 32000);
});

test("only a pending voice clip asks the TV to poll again", async t => {
  const runtime = require("../src/lib/tts/runtime.ts");
  const { GET } = require("../src/app/api/tts/route.ts");
  t.mock.method(runtime, "readClip", () => undefined);
  t.mock.method(runtime, "getClip", (_, __, status) => ({ status, error: "internal info" }));
  for (const [state, expected] of [["pending", 409], ["cancelled", 410], ["failed", 410]]) {
    const response = await GET(new Request("http://localhost/api/tts?action=clip&campaignId=test&batchId=batch&hostToken=host&clipId=" + state));
    assert.equal(response.status, expected);
    assert.doesNotMatch(await response.text(), /internal info/);
  }
});

test("a near miss can persist as unfinished work without another check to finish", async t => {
  const dice = require("../src/lib/tools/dice.ts");
  t.mock.method(dice, "rollD20Mode", () => ({ notation: "1d20", rolls: [8], total: 8, modifier: 0 }));
  const { id } = await table(t, () => []);
  const check = { playerId: "hero", d20Mode: "normal", dc: 8, reason: "Pick lock" };
  const result = await tools.runTool(id, "roll_dice", check);
  assert.equal(result.dc, 10); // Hard adds two.
  assert.equal(result.outcome, "partial-success");
  const setLock = state => tools.runTool(id, "update_location", { objects: [{ name: "Lock", state }] });
  await setLock({ locked: true, progress: "last pin" });
  const read = async () => (await store.getCampaign(id)).locations[0].objects[0].state;
  assert.deepEqual(await read(), { locked: true, progress: "last pin" });
  await setLock({ locked: false });
  assert.equal((await read()).locked, false);
  assert.equal((await store.getCampaign(id)).displayEvents.filter(e => e.type === "dice").length, 1);
  const binary = await tools.runTool(id, "roll_dice", { ...check, partialWindow: 0 });
  assert.equal(binary.outcome, "failure");
});
