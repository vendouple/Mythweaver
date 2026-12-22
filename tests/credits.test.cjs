const assert = require("node:assert/strict");
const { test } = require("node:test");
const store = require("../src/lib/campaign/store.ts");
const { runTool, toolDefinitions } = require("../src/lib/tools/registry.ts");
const { scoreCredits, creditCast, verdicts } = require("../src/lib/client/credits.ts");

const ending = { kind: "defeat", title: "Low Water", summary: "The sluice broke." };
const players = [
  { id: "a", name: "Abel", characterName: "Finch" },
  { id: "b", name: "Blue", characterName: "Finch" },
  { id: "c", name: "Cora", characterName: "Moth" }
];

test("ending tool and save round trip preserve a loss, its legacy and personal deeds", async t => {
  const schema = toolDefinitions.find(d => d.function.name === "end_campaign").function.parameters.properties;
  assert.equal(schema.legacy.type, "string");
  assert.equal(schema.cast.items.properties.deed.type, "string");
  const campaign = await store.createCampaign("Ending round trip", "A broken floodgate.");
  t.after(() => store.deleteCampaign(campaign.id));
  await runTool(campaign.id, "end_campaign", {
    ...ending, legacy: " The ferry made it across. ",
    cast: [{ playerId: "a", deed: " Held the line. " }, { playerId: "b", deed: "  " }]
  });
  const saved = await store.getCampaign(campaign.id);
  assert.equal(saved.status, "completed");
  assert.equal(saved.ending.kind, "defeat");
  assert.equal(saved.ending.legacy, "The ferry made it across.");
  assert.equal(saved.ending.cast.length, 1);
  assert.equal(saved.ending.cast[0].deed, "Held the line.");
  assert.equal((await runTool(campaign.id, "end_campaign", { ...ending, kind: "victory" })).ending.kind, "defeat");
});

test("cast credits prefer ids, reject ambiguous names and use only the player's own public record", () => {
  const credits = creditCast(players, {
    ...ending,
    cast: [
      { name: "Finch", deed: "Ambiguous" },
      { playerId: "b", name: "Abel", deed: "Opened the gate." },
      { name: "moth", fate: "Stayed behind." }
    ]
  }, [
    { playerId: "a", type: "playerAction", content: "Wait" },
    { playerId: "a", type: "playerAction", content: "Brace the door" },
    { playerId: "a", type: "dice", dice: { total: 0 } },
    { playerId: "a", type: "dice", dice: { total: 18, isNpc: true } },
    { playerId: "b", type: "playerAction", content: "Turn the key" }
  ]);
  assert.equal(credits[0].deed, undefined);
  assert.equal(credits[0].move, "Brace the door");
  assert.equal(credits[0].stats[0].value, "0");
  assert.equal(credits[1].deed, "Opened the gate.");
  assert.equal(credits[1].move, undefined);
  assert.equal(credits[2].fate, "Stayed behind.");
});

test("old saves skip empty passages, with one stop per hero even after defeat", () => {
  for (const kind of Object.keys(verdicts)) {
    const e = { ...ending, kind };
    const beats = scoreCredits(e, creditCast(players, e, []));
    assert.deepEqual(beats.map(b => b.id), ["strike", "loom", "kind", "title", "epilogue", "cast", "cast", "cast", "fin", "hold"]);
    assert.deepEqual(beats.filter(b => b.id === "cast").map(b => b.index), [0, 1, 2]);
    assert.equal(beats.at(-1).seconds, Infinity);
    assert.ok(beats.slice(1).every((b, i) => b.start === beats[i].start + beats[i].seconds));
  }
  const full = { ...ending, legacy: "Still afloat.", highlights: ["One", "Two"], stats: [{ label: "Bells", value: "3" }] };
  assert.deepEqual(scoreCredits(full, []).slice(5).map(b => b.id), ["chronicle", "chronicle", "ledger", "legacy", "fin", "hold"]);
});
