const { test } = require("node:test");
const assert = require("node:assert/strict");
const store = require("../src/lib/campaign/store.ts");
const live = require("../src/lib/campaign/live.ts");
const turns = require("../src/lib/campaign/turns.ts");
const { MAX_HEROES } = turns;
const fight = require("../src/lib/campaign/fight.ts");
const client = require("../src/lib/aqua/client.ts");
const tools = require("../src/lib/tools/registry.ts");
const { nextPresenceBatch, syncTable, syncCombatPresence } = require("../src/lib/aqua/presence.ts");
const { advanceCombatAndRunEnemies, chooseCampaignTheme } = require("../src/lib/aqua/chat.ts");
const images = require("../src/lib/aqua/images.ts");
const { POST: paint } = require("../src/app/api/image/route.ts");
const { POST: join } = require("../src/app/api/join/route.ts");
const { POST: party } = require("../src/app/api/party/route.ts");
const { POST: move } = require("../src/app/api/chat/route.ts");
const { GET: poll } = require("../src/app/api/campaigns/[id]/route.ts");

const delay = ms => new Promise(r => setTimeout(r, ms));
const past = () => Date.now() - 600_000;
const earlier = () => new Date(past()).toISOString();
const post = (route, body) => route(new Request("http://table/", { method: "POST", body: JSON.stringify(body) }));
const get = (id, query, token) => poll(new Request("http://table/?" + query, { headers: token ? { "x-seat-token": token } : {} }), { params: { id } });
const waitFor = async (check) => {
  for (let i = 0; i < 230; i++) { if (await check()) return; await delay(20); }
  assert.fail("Timed out waiting for the table");
};
const hero = (id, extra) => ({ id, name: id, characterName: id.toUpperCase(), notes: "", inventory: ["Map"], abilities: [],
  locationId: "mill", stats: [{ name: "HP", value: 15, maxValue: 20 }], ...extra });
const location = (id, extra) => ({ id, name: id, createdAt: earlier(), objects: [], cover: [], exits: [], turnState: { mode: "exploration" }, ...extra });
const absent = { away: true, wovenOut: true, awaySince: past() };
const narrated = (text) => ({ message: { tool_calls: [{ id: "story", type: "function", function: { name: "narrate_turn",
  arguments: JSON.stringify({ story: [{ speaker: "NARRATOR", content: text }],
    playerUpdates: [{ playerId: "a", inventory: [], status: "Dead" }], direction: { combat: "start" } }) } }] } });
const turnReply = (content, extra) => {
  const reply = narrated(content);
  reply.message.tool_calls[0].function.arguments = JSON.stringify({
    story: [{ speaker: "NARRATOR", content }], currentScene: "The mill",
    direction: { combat: "keep", music: { mood: "calm" }, backdrop: { mode: "keep" } }, ...extra
  });
  return reply;
};

async function table(t, players = [], status = "active") {
  const c = await store.createCampaign("Connection test", "A mill.");
  Object.assign(c, { status, players, ttsEnabled: false, locations: [location("mill")], focusedLocationId: "mill", partyLeaderId: players[0]?.id });
  if (status === "active") store.safePushDisplayEvent(c, { type: "narration", speaker: "NARRATOR", content: "The wheel turns.", createdAt: earlier() });
  await store.saveCampaign(c);
  t.after(async () => {
    await delay(90);
    (await store.getCampaignLock(c.id).acquire())();
    await store.deleteCampaign(c.id);
  });
  t.mock.method(store, "logCampaignDebug", async () => {});
  t.mock.method(store, "logCampaignEvent", async () => {});
  t.mock.method(tools, "queueMissingPlayerPortraits", () => {});
  t.mock.method(client, "aquaConfig", () => ({ chatModel: "test", maxContextChars: 20_000 }));
  const calls = [];
  const provider = { answer: async () => narrated("Steps sound on the stair. " + calls.length) };
  t.mock.method(client, "aquaFetch", async (_, init, opts) => {
    const request = JSON.parse(init.body);
    calls.push({ request, prompt: request.messages.at(-1).content, opts });
    return provider.answer(request, opts);
  });
  const reserve = (body) => post(join, { joinCode: c.joinCode, ...body });
  const action = (action, body) => post(party, { campaignId: c.id, action, ...body });
  const read = () => store.getCampaign(c.id);
  return { c, read, reserve, action, calls, provider };
}

test("a twelve-phone burst reserves exactly twelve seats before any slow profile completes", async t => {
  const { c, reserve, read, provider, action } = await table(t, [], "lobby");
  let finish;
  const hold = new Promise(resolve => { finish = resolve; });
  let started = 0, active = 0, peak = 0;
  provider.answer = async request => {
    started++;
    peak = Math.max(peak, ++active);
    await hold;
    const name = request.messages[1].content.match(/Player Name: "([^"]+)"/)[1];
    await delay(name === "P0" ? 40 : 5);
    active--;
    return { message: { content: JSON.stringify({ playerUpdates: [{ notes: "Sheet for " + name }] }) } };
  };
  try {
    const requests = Array.from({ length: MAX_HEROES + 1 }, (_, i) => reserve({ name: "P" + i, seatToken: "claim" + i }));
    const results = await Promise.all(requests);
    const ok = results.filter(r => r.ok);
    assert.equal(ok.length, MAX_HEROES);
    assert.equal(results.filter(r => r.status === 409).length, 1);
    const seats = await Promise.all(ok.map(r => r.json()));
    assert.equal(new Set(seats.map(s => s.player.id)).size, MAX_HEROES);
    assert.equal(seats.filter(s => s.isPartyLeader).length, 1);
    const retry = await reserve({ name: seats[0].player.name, seatToken: "claim" + seats[0].player.name.slice(1), characterName: "Overwrite" });
    assert.equal((await retry.json()).player.id, seats[0].player.id);
    assert.equal((await reserve({ name: seats[0].player.name, seatToken: "impostor" })).status, 409);
    assert.equal((await action("start", { hostToken: "screen" })).status, 409);
    const snapshot = await read();
    assert.equal(snapshot.dmStatus, undefined);
    assert.ok(snapshot.players.every(p => p.status === "Generating profile..."));
    assert.equal(peak, 3);
  } finally { finish(); }
  await waitFor(async () => (await read()).players.every(p => p.status === "Ready"));
  const final = await read();
  assert.equal(started, MAX_HEROES);
  for (const p of final.players) {
    assert.equal(p.notes, "Sheet for " + p.name);
    assert.ok(store.playerLastSeen(c.id, p.id));
    assert.notEqual(p.characterName, "Overwrite");
  }
});

test("lobby setup can finish after a phone joins without rolling back the roster", async t => {
  const { c, read, reserve, provider } = await table(t, [hero("a"), hero("b", { away: true })], "lobby");
  let finish;
  provider.answer = async () => new Promise(resolve => { finish = resolve; });
  const choosing = chooseCampaignTheme(c.id);
  await waitFor(() => !!finish);
  try {
    const seat = await reserve({ rejoinPlayerId: "b", seatToken: "fresh" });
    assert.ok(seat.ok);
  } finally {
    finish({ message: { tool_calls: [{ id: "theme", type: "function", function: { name: "set_theme", arguments: JSON.stringify({ theme: "fantasy" }) } }] } });
  }
  const lobby = await choosing;
  assert.equal(lobby.musicTheme, "fantasy");
  const joined = (await read()).players.find(p => p.id === "b");
  assert.equal(joined.controllerHash, store.controllerHash("fresh"));
  assert.ok(!joined.away);
});

test("a slow backdrop cannot roll back a new player, their sheet, or the current scene", async t => {
  const { c, read, reserve, provider } = await table(t, [hero("a")]);
  let finish;
  t.mock.method(images, "generateImage", async prompt => ({ url: "/render.png", prompt }));
  t.mock.method(store, "downloadAndSaveImage", async () => new Promise(resolve => { finish = resolve; }));
  provider.answer = async () => ({ message: { content: JSON.stringify({ playerUpdates: [{ notes: "Seated before the image" }] }) } });
  const drawing = post(paint, { campaignId: c.id, prompt: "An old mill" });
  await waitFor(() => !!finish);
  try {
    const seat = await reserve({ name: "June", seatToken: "fresh" });
    assert.ok(seat.ok);
    await waitFor(async () => (await read()).players[1]?.status === "Ready");
    const current = await read();
    current.currentScene = "The next room";
    current.currentImageUrl = "/newer.png";
    await store.saveCampaign(current);
  } finally { finish("/mill.png"); }
  const result = await drawing;
  assert.ok(result.ok);
  assert.equal((await result.json()).applied, false);
  const after = await read();
  assert.equal(after.currentImageUrl, "/newer.png");
  assert.ok(after.images.some(i => i.url === "/mill.png"));
  assert.equal(after.players[1].notes, "Seated before the image");
});

test("intentional leave survives an old heartbeat; a reclaim race has one winner and invalidates stale phones", async t => {
  const { c, read, action, reserve } = await table(t, [hero("a", { controllerHash: store.controllerHash("old") })], "lobby");
  store.recordPlayerHeartbeat(c.id, "a");
  assert.ok((await action("leave", { playerId: "a", seatToken: "old" })).ok);
  assert.ok((await action("leave", { playerId: "a", seatToken: "old" })).ok);
  assert.equal((await get(c.id, "playerId=a", "old")).status, 409);
  assert.equal((await read()).displayEvents.filter(e => e.content.includes("steps away")).length, 1);
  const peek = await (await get(c.id, "peek=1")).json();
  assert.deepEqual(peek.reconnectable, [{ id: "a", name: "a", characterName: "A" }]);
  const [first, second] = await Promise.all(["one", "two"].map(seatToken => reserve({ seatToken, rejoinPlayerId: "a" })));
  assert.deepEqual([first.status, second.status].sort(), [200, 409]);
  const token = first.ok ? "one" : "two";
  const retry = await reserve({ rejoinPlayerId: "a", seatToken: token, characterName: "Overwrite" });
  assert.ok(retry.ok);
  assert.equal((await get(c.id, "playerId=a", "old")).status, 409);
  assert.equal((await action("leave", { playerId: "a", seatToken: "old" })).status, 403);
  assert.equal((await post(move, { campaignId: c.id, playerId: "a", seatToken: "old", action: "I hide" })).status, 409);
  const response = await get(c.id, "playerId=a", token);
  assert.ok(response.ok);
  const after = await read();
  assert.equal(after.players[0].away, false);
  assert.equal(after.players[0].characterName, "A");
  assert.equal(after.displayEvents.filter(e => e.content.includes("returns")).length, 1);
});

test("a full lobby survives repeated group outages, duplicate claims and stale phones waking up together", async t => {
  const ids = Array.from({ length: 8 }, (_, i) => "hero" + i);
  const token = (id, cycle) => id + "-phone-" + cycle;
  const players = ids.map((id, i) => hero(id, {
    status: "Ready", controllerHash: store.controllerHash(token(id, 0)), inventory: ["Key " + i]
  }));
  const { c, reserve, read, calls, action } = await table(t, players, "lobby");
  for (let cycle = 1; cycle <= 4; cycle++) {
    for (const id of ids) store.recordPlayerHeartbeat(c.id, id, past());
    await syncTable(c.id);
    assert.equal((await (await get(c.id, "peek=1")).json()).reconnectable.length, ids.length);
    const order = [...ids.slice(cycle), ...ids.slice(0, cycle)];
    const claim = id => reserve({ rejoinPlayerId: id, seatToken: token(id, cycle), characterName: "Do not overwrite" });
    const replies = await Promise.all([...order, ...order.slice().reverse()].map(claim));
    assert.ok(replies.every(r => r.ok));
    const stale = await Promise.all(ids.flatMap(id => [
      get(c.id, "playerId=" + id, token(id, cycle - 1)),
      action("leave", { playerId: id, seatToken: token(id, cycle - 1) }),
      get(c.id, "playerId=" + id, token(id, cycle))
    ]));
    assert.deepEqual(stale.map(r => r.status), ids.flatMap(() => [409, 403, 200]));
    const saved = await read();
    assert.equal(saved.partyLeaderId, ids[0]);
    assert.deepEqual(saved.players.map(p => p.id), ids);
    for (const [i, p] of saved.players.entries()) {
      assert.ok(!p.away && !p.left && store.ownsSeat(p, token(p.id, cycle)));
      assert.equal(p.characterName, p.id.toUpperCase());
      assert.deepEqual(p.inventory, ["Key " + i]);
    }
  }
  assert.equal(calls.length, 0);
});

test("a live heartbeat wins over a stale picker and phantom ids cannot create presence", async t => {
  const { c, reserve } = await table(t, [hero("a", { away: true, awaySince: past() })], "lobby");
  assert.ok((await get(c.id, "playerId=a")).ok);
  assert.equal((await reserve({ rejoinPlayerId: "a", seatToken: "new" })).status, 409);
  assert.equal((await get(c.id, "playerId=ghost")).status, 409);
  assert.equal(store.playerLastSeen(c.id, "ghost"), undefined);
  await waitFor(async () => !(await store.getCampaign(c.id)).players[0].away);
});

test("a whole-room blackout with no polls cannot resurrect old choices when all phones wake at once", async t => {
  const { c, read, calls } = await table(t, [hero("a"), hero("b")]);
  const loc = c.locations[0];
  loc.pendingActions = { a: { action: "Old saved choice", lockedAt: earlier() } };
  loc.turnState.deadlineAt = earlier();
  live.postMove(c.id, "b", { action: "Old unsaved choice", locationId: "mill", lockedAt: earlier() });
  await store.saveCampaign(c);
  for (const p of c.players) store.recordPlayerHeartbeat(c.id, p.id, past());
  // Even the TV lost its network, so there was never an away sweep. The
  // returning heartbeats arrive before the storyteller releases the lock.
  const release = await store.getCampaignLock(c.id).acquire();
  try {
    await Promise.all(c.players.map(p => get(c.id, "playerId=" + p.id)));
    const racing = await post(move, { campaignId: c.id, playerId: "a", action: "Too soon" });
    assert.equal((await racing.json()).blocked, "rejoining");
  } finally { release(); }
  await waitFor(async () => !(await read()).locations[0].turnState.deadlineAt);
  const back = await live.readLive(c.id, store.getCampaign);
  assert.deepEqual(back.locations[0].pendingActions, {});
  assert.ok(back.players.every(p => !p.away && !p.awaySince && !p.wovenOut));
  assert.equal(calls.length, 0);
  const fresh = await post(move, { campaignId: c.id, playerId: "b", action: "A fresh choice" });
  assert.equal((await fresh.json()).locked, true);
  await waitFor(async () => (await read()).locations[0].pendingActions?.b?.action === "A fresh choice");
});

test("a TV reopening a saved fight grants time for phones to load before its first automatic skip", async t => {
  const { c, read, action, calls } = await table(t, [hero("a"), hero("b")]);
  const loc = c.locations[0];
  turns.startCombat(c, loc);
  loc.turnState.deadlineAt = earlier();
  await store.saveCampaign(c);
  const host = async () => (await (await get(c.id, "host=1&hostToken=screen")).json()).campaign;
  const first = await host();
  assert.ok(Date.parse(first.turnState.deadlineAt) > Date.now() + 14000);
  await action("skipTurn", { hostToken: "screen", activeId: "a", auto: true, deadlineAt: loc.turnState.deadlineAt });
  assert.equal((await read()).locations[0].turnState.activeId, "a");
  assert.equal((await host()).turnState.deadlineAt, first.turnState.deadlineAt, "continuous polling cannot extend the turn");
  assert.equal(calls.length, 0);
});

test("server restart grants a finite grace only to previously present seats", async t => {
  const { c } = await table(t, [hero("a"), hero("b", absent)]);
  assert.equal(store.reconcilePresence(c), false);
  assert.equal(c.players[1].away, true);
  assert.equal(store.seatIsAway(c.id, c.players[0], Date.now() + 600_000), true);
  assert.equal(store.seatIsAway(c.id, c.players[1]), true);
  store.recordPlayerHeartbeat(c.id, "b");
  assert.equal(store.reconcilePresence(c), true);
  assert.ok(c.players[1].awaySince);
  assert.equal(c.players[1].wovenOut, true);
});

test("a short simultaneous outage drops stale moves and the deadline, with no DM calls", async t => {
  const { c, read, calls } = await table(t, [hero("a"), hero("b")]);
  const loc = c.locations[0];
  loc.pendingActions = { a: { action: "obsolete", lockedAt: earlier() } };
  loc.turnState.deadlineAt = earlier();
  live.postMove(c.id, "b", { action: "also obsolete", locationId: "mill", lockedAt: earlier() });
  await store.saveCampaign(c);
  for (const p of c.players) store.recordPlayerHeartbeat(c.id, p.id, past());
  await syncTable(c.id);
  const away = await live.readLive(c.id, store.getCampaign);
  assert.equal(away.players.filter(p => p.away).length, 2);
  assert.deepEqual(away.locations[0].pendingActions, {});
  assert.equal(away.locations[0].turnState.deadlineAt, undefined);
  for (const p of c.players) store.recordPlayerHeartbeat(c.id, p.id);
  await syncTable(c.id);
  const back = await read();
  assert.equal(back.players.filter(p => p.away || p.awaySince).length, 0);
  assert.equal(back.displayEvents.filter(e => e.content.includes("disconnected")).length, 1);
  assert.equal(back.displayEvents.filter(e => e.content.includes("reconnected")).length, 1);
  assert.equal(calls.length, 0);
});

test("a shared outage with staggered final polls produces one departure without waiting for unrelated outages", async t => {
  const now = Date.now(), since = now - store.DEPARTURE_WEAVE_GRACE_MS;
  const { c } = await table(t, [hero("a", { away: true, awaySince: since - 300 }), hero("b", { away: true, awaySince: since + 2500 }),
    hero("c", { away: true, awaySince: since + 9600 }), hero("d")]);
  assert.equal(nextPresenceBatch(c, now), undefined);
  assert.deepEqual(nextPresenceBatch(c, now + 3000).batch.departed, ["a", "b"]);
  c.players[0].left = true;
  assert.deepEqual(nextPresenceBatch(c, now).batch.departed, ["a"]);
});

test("parallel sweeps tell one departure, then one group return, preserving time away and sheets", async t => {
  const { c, calls, read } = await table(t, [hero("a", { away: true, awaySince: past() }), hero("b", { away: true, awaySince: past() }), hero("c")]);
  await Promise.all(Array.from({ length: 6 }, () => syncTable(c.id)));
  assert.equal(calls.length, 1);
  assert.match(calls[0].prompt, /Departing: A/);
  assert.match(calls[0].prompt, /Departing: B/);
  assert.ok((await read()).players.slice(0, 2).every(p => p.wovenOut));
  for (const id of ["a", "b"]) store.recordPlayerHeartbeat(c.id, id);
  await Promise.all(Array.from({ length: 4 }, () => syncTable(c.id)));
  assert.equal(calls.length, 2);
  assert.match(calls[1].prompt, /Returning: A/);
  assert.match(calls[1].prompt, /Returning: B/);
  assert.match(calls[1].prompt, /10 minutes/);
  assert.deepEqual(calls[1].request.tools.map(t => t.function.name), ["narrate_turn"]);
  const back = await read();
  assert.ok(back.players.every(p => !p.away && !p.wovenOut && !p.awaySince));
  assert.deepEqual(back.players[0].inventory, ["Map"]);
  assert.equal(back.locations[0].turnState.mode, "exploration");
});

test("a timeout rebuilds the whole return group, including a late phone, and does not replay stale departures", async t => {
  const { c, calls, provider, read } = await table(t, ["a", "b", "c"].map(id => hero(id, absent)));
  t.mock.method(console, "error", () => {});
  for (const id of ["a", "b"]) store.recordPlayerHeartbeat(c.id, id);
  provider.answer = async () => { store.recordPlayerHeartbeat(c.id, "c"); throw new Error("storyteller timeout"); };
  await assert.rejects(syncTable(c.id), /timeout/);
  const waiting = await read();
  assert.ok(waiting.players.every(p => p.wovenOut));
  assert.ok(!waiting.dmStatus && !waiting.narrationFailure);
  assert.equal(nextPresenceBatch(waiting), undefined);
  waiting.presenceRetryAt = Date.now() - 1;
  await store.saveCampaign(waiting);
  provider.answer = async () => narrated("Three shadows come through the gate.");
  await syncTable(c.id);
  assert.equal(calls.length, 2);
  for (const name of ["A", "B", "C"]) assert.ok(calls[1].prompt.includes("Returning: " + name));
  assert.ok((await read()).players.every(p => !p.away && !p.wovenOut));
});

test("a second provider timeout releases the whole group through a local notice", async t => {
  const { c, calls, provider, read } = await table(t, [hero("a", absent), hero("b", absent)]);
  t.mock.method(console, "error", () => {});
  for (const p of c.players) store.recordPlayerHeartbeat(c.id, p.id);
  c.presenceRetryAt = Date.now() - 1;
  await store.saveCampaign(c);
  provider.answer = async () => { throw new Error("unavailable"); };
  await syncTable(c.id);
  const after = await read();
  assert.ok(after.players.every(turns.isEligible));
  assert.match(after.displayEvents.at(-1).content, /A, B/);
  assert.equal(after.presenceRetryAt, undefined);
  await syncTable(c.id);
  assert.equal(calls.length, 1);
});

test("a late reconnect during a second timeout is included in the local return", async t => {
  const { c, calls, provider, read } = await table(t, [hero("a", absent), hero("b", absent)]);
  t.mock.method(console, "error", () => {});
  store.recordPlayerHeartbeat(c.id, "a");
  c.presenceRetryAt = Date.now() - 1;
  c.presenceRetry = { locationId: "mill", ids: ["a"] };
  await store.saveCampaign(c);
  provider.answer = async () => { store.recordPlayerHeartbeat(c.id, "b"); throw new Error("unavailable"); };
  await syncTable(c.id);
  await syncTable(c.id);
  const after = await read();
  assert.equal(calls.length, 1);
  assert.ok(after.players.every(turns.isEligible));
  assert.match(after.displayEvents.at(-1).content, /A, B/);
});

test("a returning leader can retry a failed scene without a return request erasing the failure", async t => {
  const { c, calls, read } = await table(t, [hero("a", absent), hero("b")]);
  const payload = { playerName: "The Party", action: "cross the bridge", playerIds: ["b"], locationId: "mill" };
  c.narrationFailure = { at: earlier(), targetId: "default", message: "Interrupted", payload };
  await store.saveCampaign(c);
  store.recordPlayerHeartbeat(c.id, "a");
  await syncTable(c.id);
  const fresh = await read();
  assert.ok(fresh.players.every(turns.isEligible));
  assert.deepEqual(fresh.narrationFailure.payload, payload);
  assert.equal(calls.length, 0);
});

test("a phone returning while its departure is generated cancels outdated narration", async t => {
  const { c, calls, provider, read } = await table(t, [hero("a", { away: true, awaySince: past() })]);
  provider.answer = async () => {
    store.recordPlayerHeartbeat(c.id, "a");
    return narrated("This line is already out of date.");
  };
  await syncTable(c.id);
  const now = await read();
  assert.equal(calls.length, 1);
  assert.ok(!now.players[0].away && !now.players[0].wovenOut);
  assert.equal(now.messages.filter(m => m.role === "assistant").length, 0);
  assert.ok(!now.dmStatus);
});

test("newcomers and a return are grouped by place and wait for a real gap in playback and choices", async t => {
  const { c } = await table(t, [hero("a", { arrivalPending: true }), hero("b", { arrivalPending: true }),
    hero("c", { wovenOut: true }), hero("d", { wovenOut: true, locationId: "yard" }), hero("e")]);
  c.locations.push(location("yard"));
  for (const p of c.players) store.recordPlayerHeartbeat(c.id, p.id);
  c.presenting = { active: true, updatedAt: Date.now() };
  assert.equal(nextPresenceBatch(c), undefined);
  c.presenting.updatedAt = past();
  assert.deepEqual(nextPresenceBatch(c), { locationId: "mill", batch: { joined: ["a", "b"], returned: ["c"], departed: [] } });
  live.postMove(c.id, "e", { locationId: "mill", action: "I wait.", lockedAt: earlier() });
  assert.equal(nextPresenceBatch(c), undefined, "a ready round takes precedence");
  c.players.push(hero("f"));
  assert.equal(nextPresenceBatch(c).locationId, "yard", "a partial round only holds up its own scene");
  c.status = "completed";
  assert.equal(nextPresenceBatch(c), undefined);
});

test("a delayed successful return is not repeated when an additional phone checks in mid-turn", async t => {
  const { c, calls, read, provider } = await table(t, ["a", "b", "c"].map(id => hero(id, absent)));
  for (const id of ["a", "b"]) store.recordPlayerHeartbeat(c.id, id);
  provider.answer = async () => {
    store.recordPlayerHeartbeat(c.id, "c");
    return narrated("A door opens " + calls.length);
  };
  await syncTable(c.id);
  await syncTable(c.id);
  assert.equal(calls.length, 2);
  assert.match(calls[0].prompt, /Returning: B/);
  assert.doesNotMatch(calls[0].prompt, /Returning: C/);
  assert.match(calls[1].prompt, /Returning: C/);
  assert.doesNotMatch(calls[1].prompt, /Returning: [AB]/);
  assert.ok((await read()).players.every(turns.isEligible));
});

test("a join that times out behind the storyteller cannot create a phantom seat later", async t => {
  const { c, reserve, read } = await table(t, [hero("a")]);
  const release = await store.getCampaignLock(c.id).acquire();
  try {
    const reply = await reserve({ name: "Waiting", seatToken: "slow" });
    assert.equal(reply.status, 409);
    assert.ok((await reply.json()).retry);
    assert.ok((await get(c.id, "playerId=a")).ok, "the locked storyteller never stops valid heartbeats");
  } finally { release(); }
  (await store.getCampaignLock(c.id).acquire())();
  assert.equal((await read()).players.length, 1);
});

test("a saved controller can resume during opening while a new hero waits; completion never restarts a saga", async t => {
  const { c, reserve, action, calls, read } = await table(t, [hero("a", { controllerHash: store.controllerHash("mine") })]);
  c.displayEvents = c.displayEvents.filter(e => e.type === "system");
  c.storyStarted = false;
  await store.saveCampaign(c);
  assert.ok((await get(c.id, "playerId=a", "mine")).ok);
  const newSeat = await reserve({ name: "Unknown", seatToken: "new" });
  assert.equal((await newSeat.json()).retry, true);
  assert.ok((await reserve({ name: "a", seatToken: "mine" })).ok);
  c.status = "completed";
  c.ending = { kind: "victory", title: "We made it", summary: "They went home.", endedAt: earlier() };
  await store.saveCampaign(c);
  assert.equal((await action("start", { playerId: "a", seatToken: "mine" })).status, 409);
  assert.equal((await reserve({ name: "Latecomer", seatToken: "new" })).status, 409);
  assert.equal((await (await get(c.id, "playerId=a", "mine")).json()).campaign.ending.title, "We made it");
  assert.equal((await read()).players.length, 1);
  assert.equal(calls.length, 0);
});

test("an abandoned sheet cannot hold up the opening, and a lost retry acknowledgement cannot open twice", async t => {
  const { c, read, action, provider } = await table(t, [hero("a", { status: "Generating profile..." }), hero("b")], "lobby");
  t.mock.method(console, "error", () => {});
  c.currentImageUrl = "/mill.png";
  await store.saveCampaign(c);
  store.claimHostSession(c.id, "tv");
  store.recordPlayerHeartbeat(c.id, "a", past());
  store.recordPlayerHeartbeat(c.id, "b");
  let openings = 0;
  provider.answer = async request => {
    if (request.messages.at(-1).content.includes("Start the couch campaign")) {
      if (++openings === 1) throw new Error("Timed out");
      await delay(100);
    }
    return turnReply("Sunlight reaches the mill.", { playerUpdates: [{ playerId: "a", inventory: [] }] });
  };
  assert.ok((await action("start", { hostToken: "tv" })).ok);
  await waitFor(async () => (await read()).narrationFailure?.payload);
  const interrupted = await read();
  assert.equal(interrupted.players[0].arrivalPending, true);
  assert.equal((await (await post(move, { campaignId: c.id, playerId: "b", action: "Jump" })).json()).blocked, "telling");
  const retry = { hostToken: "tv", retryOpening: true, failureAt: interrupted.narrationFailure.at };
  await action("start", { ...retry, failureAt: "obsolete" });
  assert.equal(openings, 1);
  await Promise.all([action("start", retry), action("start", retry)]);
  await waitFor(async () => turns.hasStory(await read()));
  const ready = await read();
  assert.equal(ready.narrationFailure, undefined);
  assert.deepEqual(ready.players[0].inventory, ["Map"]);
  assert.equal(ready.overview, "The mill");
  assert.equal(openings, 2);
});

test("permanent profile errors release the original playable sheet without burning retries", async t => {
  const { reserve, read, calls, provider } = await table(t, [], "lobby");
  t.mock.method(console, "error", () => {});
  provider.answer = async () => { throw Object.assign(new Error("Bad capability"), { status: 400 }); };
  assert.ok((await reserve({ name: "June", characterName: "Ari", seatToken: "one" })).ok);
  await waitFor(async () => (await read()).players[0].status === "Ready (using original sheet)");
  const player = (await read()).players[0];
  assert.equal(player.characterName, "Ari");
  assert.ok(turns.isEligible(player));
  assert.equal(calls.length, 1);
});

test("a missing combatant loses only that turn; a completely offline fight freezes and resumes once", async t => {
  const { c, calls, read } = await table(t, [hero("a"), hero("b"), hero("c")]);
  const loc = c.locations[0];
  turns.startCombat(c, loc);
  loc.pendingActions = { a: { action: "Never play this", lockedAt: earlier() } };
  await store.saveCampaign(c);
  store.recordPlayerHeartbeat(c.id, "a", past());
  store.recordPlayerHeartbeat(c.id, "b", past());
  store.recordPlayerHeartbeat(c.id, "c");
  await syncTable(c.id);
  await waitFor(async () => (await read()).locations[0].turnState.activeId === "c");
  store.recordPlayerHeartbeat(c.id, "c", past());
  await syncTable(c.id);
  const paused = (await read()).locations[0].turnState;
  assert.equal(paused.deadlineAt, undefined);
  assert.equal(paused.activeId, "c");
  assert.equal(paused.round, 1);
  assert.equal(calls.length, 0);
  for (const id of ["b", "c", "a"]) store.recordPlayerHeartbeat(c.id, id);
  await syncTable(c.id);
  const resumed = (await read()).locations[0];
  assert.deepEqual(resumed.turnState.order, ["a", "b", "c"]);
  assert.equal(resumed.turnState.activeId, "c");
  assert.ok(Date.parse(resumed.turnState.deadlineAt) > Date.now());
  assert.ok(!resumed.pendingActions?.a);
  assert.equal(calls.length, 0);
});

test("only the live TV can cover an absent leader to retry a stalled enemy turn and pass it on", async t => {
  const { c, action, read, provider } = await table(t, [hero("a"), hero("b")]);
  c.currentImageUrl = "/mill.png";
  turns.startCombat(c, c.locations[0]);
  c.locations[0].turnState.activeId = turns.ENEMY_SLOT;
  const failureAt = earlier();
  c.narrationFailure = { at: failureAt, targetId: "default", message: "Problem", payload: { playerName: "Enemies", action: "Enemy phase", playerIds: [], locationId: "mill" } };
  await store.saveCampaign(c);
  assert.equal(turns.readyLocations(c).length, 0, "a failed enemy phase needs a manual retry");
  const visible = await (await get(c.id, "playerId=b")).json();
  assert.ok(visible.campaign.narrationFailure && !visible.campaign.narrationFailure.payload);
  store.claimHostSession(c.id, "screen");
  const retry = { failureAt, hostToken: "screen" };
  assert.equal((await action("retryFailedTurn", retry)).status, 403);
  store.recordPlayerHeartbeat(c.id, "a", past());
  store.recordPlayerHeartbeat(c.id, "b");
  assert.equal((await action("retryFailedTurn", { playerId: "b" })).status, 403);
  assert.equal((await action("retryFailedTurn", { hostToken: "stale" })).status, 403);
  assert.equal((await action("retryFailedTurn", { ...retry, failureAt: "old" })).status, 409);
  provider.answer = async () => turnReply("The wolves slink back.", { playerUpdates: [{ playerId: "a", inventory: [] }] });
  assert.ok((await action("retryFailedTurn", retry)).ok);
  await waitFor(async () => (await read()).locations[0].turnState.activeId === "b");
  const after = await read();
  assert.equal(after.narrationFailure, undefined);
  assert.equal(after.locations[0].turnState.round, 2);
  assert.deepEqual(after.players[0].inventory, ["Map"]);
});

test("a save between the end of a player phase and the start of the enemy request recovers once", async t => {
  const { c, read, provider } = await table(t, [hero("a"), hero("b")]);
  c.currentImageUrl = "/mill.png";
  turns.startCombat(c, c.locations[0], ["a", "a", "b"]);
  c.locations[0].turnState.activeId = turns.ENEMY_SLOT;
  await store.saveCampaign(c);
  let count = 0;
  provider.answer = async request => {
    if (request.messages.at(-1).content.includes("enemies' turn")) count++;
    return turnReply("The archers loose a volley.");
  };
  await Promise.all([syncTable(c.id), syncTable(c.id), syncTable(c.id)]);
  await waitFor(async () => (await read()).locations[0].turnState.activeId === "a");
  const turn = (await read()).locations[0].turnState;
  assert.deepEqual(turn.order, ["a", "b"]);
  assert.equal(turn.round, 2);
  assert.equal(count, 1);
});

test("the last phones drop during an enemy action, then both reconnect without another enemy phase", async t => {
  const { c, calls, read, provider } = await table(t, [hero("a"), hero("b")]);
  c.currentImageUrl = "/mill.png";
  const loc = c.locations[0];
  turns.startCombat(c, loc);
  loc.turnState.activeId = "b";
  await store.saveCampaign(c);
  let enemies = 0;
  provider.answer = async request => {
    if (request.messages.at(-1).content.includes("enemies' turn")) {
      enemies++;
      for (const id of ["a", "b"]) store.recordPlayerHeartbeat(c.id, id, past());
    }
    return turnReply("The wolves scatter.");
  };
  await advanceCombatAndRunEnemies(c.id, loc.id);
  const paused = (await read()).locations[0].turnState;
  assert.equal(paused.advancePending, true);
  assert.equal(paused.activeId, turns.ENEMY_SLOT);
  assert.equal(paused.deadlineAt, undefined);
  assert.equal(paused.round, 1);
  assert.equal(enemies, 1);
  const before = calls.length;
  for (const id of ["a", "b"]) store.recordPlayerHeartbeat(c.id, id);
  await Promise.all([syncTable(c.id), syncTable(c.id)]);
  await waitFor(async () => (await read()).locations[0].turnState.activeId === "a");
  const resumed = (await read()).locations[0].turnState;
  assert.equal(resumed.advancePending, undefined);
  assert.equal(resumed.round, 2);
  assert.equal(calls.length, before);
});

test("a hero's committed action is handed off once if the party disappears while waiting on the narrator", async t => {
  const { c, read, provider } = await table(t, [hero("a"), hero("b")]);
  c.currentImageUrl = "/mill.png";
  turns.startCombat(c, c.locations[0]);
  await store.saveCampaign(c);
  provider.answer = async () => {
    for (const id of ["a", "b"]) store.recordPlayerHeartbeat(c.id, id, past());
    return turnReply("A throws the rope.");
  };
  assert.ok((await post(move, { campaignId: c.id, playerId: "a", actionId: "rope", action: "Throw the rope" })).ok);
  await waitFor(async () => (await read()).locations[0].turnState.advancePending);
  const saved = await read();
  assert.ok(saved.players.every(p => p.away));
  for (const id of ["b", "a"]) store.recordPlayerHeartbeat(c.id, id);
  await syncTable(c.id);
  await waitFor(async () => (await read()).locations[0].turnState.activeId === "b");
  const resumed = await read();
  assert.equal(resumed.locations[0].turnState.round, 1);
  assert.equal(resumed.displayEvents.filter(e => e.content === "A throws the rope.").length, 1);
  assert.equal(turns.canPlayerActNow(resumed, "a"), false);
  assert.equal(turns.canPlayerActNow(resumed, "b"), true);
});

test("a return in a later fight finds the current party and gets exactly one fresh slot without stealing the turn", async t => {
  const { c, read, calls } = await table(t, [hero("a", absent), hero("b", absent), hero("c", { locationId: "yard" })]);
  c.focusedLocationId = "yard";
  c.locations.push(location("yard", { turnState: { mode: "combat", classic: true, activeId: "c", round: 4, order: ["c", "rat"],
    rolls: { c: 12, rat: 9 }, foes: ["rat"], deadlineAt: new Date(Date.now() + 45_000).toISOString() } }));
  await store.saveCampaign(c);
  for (const p of c.players) store.recordPlayerHeartbeat(c.id, p.id);
  await syncTable(c.id);
  const current = await read();
  const turn = current.locations[1].turnState;
  assert.equal(turn.activeId, "c");
  assert.equal(turn.round, 4);
  assert.deepEqual(new Set(turn.order), new Set(["a", "b", "c", "rat"]));
  assert.equal(turn.deadlineAt, c.locations[1].turnState.deadlineAt);
  assert.ok(current.players.every(p => p.locationId === "yard" && turns.isEligible(p)));
  const rolls = { ...turn.rolls };
  assert.equal(syncCombatPresence(current), false);
  assert.deepEqual(turn.rolls, rolls);
  assert.equal(turn.order.length, 4);
  assert.equal(calls.length, 0);
});

test("a classic fight keeps initiative for a dropped player, never targets them and does not go on alone", async t => {
  const { c } = await table(t, [hero("a", { away: true }), hero("b")]);
  const loc = c.locations[0];
  c.storyCharacters = [{ id: "rat", name: "Rat", locationId: "mill", plan: { targetId: "a", move: "attack" },
    attacks: [{ name: "Bite", damage: "1d4", toHit: 100 }], stats: [{ name: "HP", value: 10, maxValue: 10 }] }];
  loc.turnState = { mode: "combat", classic: true, activeId: "rat", foes: ["rat"], round: 2, rolls: { rat: 18, a: 15, b: 8 }, order: ["rat", "a", "b"] };
  fight.playFoes(c, loc);
  assert.equal(c.players[0].stats[0].value, 15);
  assert.equal(loc.turnState.activeId, "b");
  store.recordPlayerHeartbeat(c.id, "a");
  store.reconcilePresence(c);
  syncCombatPresence(c);
  assert.equal(loc.turnState.activeId, "b");
  assert.equal(loc.turnState.rolls.a, 15);
  store.leaveSeat(c, c.players[0]);
  store.leaveSeat(c, c.players[1]);
  assert.deepEqual(turns.readyLocations(c), []);
  assert.equal(loc.turnState.deadlineAt, undefined);
});

test("a move receipt survives filing and prevents a retry from replacing a newer selection", async t => {
  const { c, read, calls } = await table(t, [hero("a"), hero("b")]);
  const apiMove = body => post(move, { campaignId: c.id, playerId: "a", ...body });
  const context = live.moveContext(c, "a");
  const first = { action: "I go north.", actionId: "first", context };
  assert.ok((await apiMove(first)).ok);
  await waitFor(async () => live.hasMove(await read(), "a", "first"));
  await apiMove({ action: "I go east.", actionId: "second" });
  await waitFor(async () => live.hasMove(await read(), "a", "second"));
  assert.equal((await (await apiMove(first)).json()).locked, true);
  assert.equal((await read()).locations[0].pendingActions.a.actionId, "second");
  assert.equal((await (await apiMove({ action: "A stale move", actionId: "third", context: "yesterday" })).json()).blocked, "scene-changed");
  assert.equal(calls.length, 0);
});

test("a lost reservation reply is recoverable under a held opening lock, and duplicate start is cheap", async t => {
  const { c, reserve, read, action } = await table(t, [hero("a", { controllerHash: store.controllerHash("original") })]);
  const unlock = await store.getCampaignLock(c.id).acquire();
  try {
    const result = await reserve({ campaignId: c.id, name: "Edited on refresh", seatToken: "original" });
    assert.ok(result.ok);
    assert.equal((await result.json()).player.id, "a");
    assert.ok((await action("start", { playerId: "a", seatToken: "original" })).ok);
    assert.ok((await action("claimHost", { hostToken: "second-tv" })).ok);
    assert.equal((await read()).players.length, 1);
    assert.ok(store.playerLastSeen(c.id, "a"));
  } finally { unlock(); }
});

test("out-of-order TV playback and slow narration never consume the player's clock", async t => {
  const { c, action, read } = await table(t, [hero("a"), hero("b")]);
  const loc = c.locations[0];
  turns.startCombat(c, loc);
  loc.turnState.deadlineAt = earlier();
  await store.saveCampaign(c);
  const report = (active, sequence) => action("presenting", { active, sequence, hostToken: "tv", locationIds: ["mill"] });
  store.claimHostSession(c.id, "tv");
  await report(true, 1);
  assert.equal(live.effectiveDeadline(await read(), loc), undefined);
  await report(false, 3);
  await report(true, 2);
  assert.equal(live.playbackOf(c.id).active, false);
  assert.ok(Date.parse(live.effectiveDeadline(await read(), loc)) > Date.now() + 14000);
  live.setTelling(c.id, "mill");
  assert.equal(live.effectiveDeadline(await read(), loc), undefined);
  live.setTelling(c.id, undefined);
  await action("skipTurn", { hostToken: "tv", activeId: "a", auto: true, deadlineAt: loc.turnState.deadlineAt });
  assert.equal((await read()).locations[0].turnState.activeId, "a");
  await report(true, 4);
  await action("claimHost", { hostToken: "new-tv" });
  assert.equal(live.playbackOf(c.id).active, false);
  assert.equal((await report(true, 5)).status, 403);
});

test("an old move retry cannot overwrite a revision waiting behind another scene", async t => {
  const { c, read } = await table(t, [hero("a"), hero("b")]);
  const send = actionId => post(move, { actionId, campaignId: c.id, playerId: "a", action: actionId });
  const unlock = await store.getCampaignLock(c.id).acquire();
  try {
    for (const id of ["first", "second", "first"]) assert.ok((await send(id)).ok);
    assert.equal((await live.readLive(c.id, store.getCampaign)).locations[0].pendingActions.a.action, "second");
  } finally { unlock(); }
  await waitFor(async () => live.hasMove(await read(), "a", "second"));
  assert.ok(live.hasMove(await read(), "a", "first"));
  assert.equal((await read()).locations[0].pendingActions.a.action, "second");
});

test("a server restart recovers the interrupted turn without committing its partial draft", async t => {
  const { c, read } = await table(t, [hero("a")]);
  const fs = require("node:fs/promises");
  const file = require("node:path").join(process.cwd(), "data", "campaigns", c.id, "campaign.json");
  const payload = { playerName: "A", action: "Open the gate", locationId: "mill", playerIds: ["a"] };
  c.dmStatus = "Waiting for the storyteller";
  await store.saveCampaign(c, { payload });
  store.startCampaignDraft(c.id, c);
  try {
    const draft = await read();
    store.safePushDisplayEvent(draft, { type: "dialogue", content: "Never published." });
    draft.status = "completed";
    draft.players[0].stats[0].value = 0;
    draft.dmPhase = "world";
    await store.saveCampaign(draft);
    assert.equal((await read()).dmStatus, c.dmStatus);
    const phone = (await (await get(c.id, "playerId=a")).json()).campaign;
    assert.equal(phone.dmPhase, "world");
    assert.equal(phone.status, "active");
    assert.equal(phone.players[0].stats[0].value, 15);
    assert.equal(phone.displayEvents.some(e => e.content === "Never published."), false);
    assert.equal((await store.readTome(c.id)).some(e => e.content === "Never published."), false);
  } finally { store.finishCampaignDraft(c.id); }
  const disk = JSON.parse(await fs.readFile(file, "utf8"));
  assert.equal(disk.displayEvents.some(e => e.content === "Never published."), false);
  disk.inFlight.session = "previous-server";
  await fs.writeFile(file, JSON.stringify(disk));
  const restored = await read();
  assert.equal(restored.dmStatus, undefined);
  assert.equal(restored.narrationFailure.code, "interrupted");
  assert.deepEqual(restored.narrationFailure.payload, payload);
  await store.saveCampaign(restored);
  assert.deepEqual((await read()).narrationFailure.payload, payload);
  assert.equal(JSON.parse(await fs.readFile(file, "utf8")).inFlight, undefined);
});

test("a director correction survives the live window without duplicating its place in the Tome", async t => {
  const { c, action, read } = await table(t, [hero("a")]);
  const entry = c.displayEvents.find(e => e.type === "narration");
  c.locations[0].name = "Ruined mill";
  store.safePushDisplayEvent(c, { type: "dialogue", speaker: "Keeper", content: "Later" });
  await store.saveCampaign(c);
  assert.ok((await action("editEvent", { playerId: "a", eventId: entry.id, content: "The wheel stops." })).ok);
  const edited = await read();
  for (let i = 0; i < 85; i++) store.safePushDisplayEvent(edited, { type: "system", speaker: "SYSTEM", content: "New " + i });
  await store.saveCampaign(edited);
  const entries = await store.readTome(c.id);
  assert.deepEqual(entries.filter(e => e.id === entry.id).map(e => e.content), ["The wheel stops."]);
  assert.equal(entries.find(e => e.id === entry.id).locationName, "mill");
  assert.equal(entries.find(e => e.content === "Later").locationName, "Ruined mill");
  assert.ok(entries.findIndex(e => e.id === entry.id) < entries.findIndex(e => e.content === "Later"));
});

test("eighty notices never restart a saga and its full Tome is requested only by the host", async t => {
  const { c, read } = await table(t, [hero("a")]);
  const { tomeMatches } = require("../src/lib/campaign/tome.ts");
  const roll = store.safePushDisplayEvent(c, { type: "dice", speaker: "Alex", dice: {
    reason: "Leap across the stream", notation: "1d20+3", rolls: [10], modifier: 3, total: 13, dc: 14, outcome: "failure"
  }});
  await store.saveCampaign(c);
  for (let n = 0; n < 85; n++) {
    store.safePushDisplayEvent(c, { type: "system", speaker: "SYSTEM", content: "Notice " + n });
    if (n % 20 === 0) await store.saveCampaign(c);
  }
  await store.saveCampaign(c);
  const current = await read();
  assert.equal(current.displayEvents.length, 80);
  assert.equal(turns.hasStory(current), true);
  assert.equal(current.displayEvents.some(e => e.type === "narration"), false);
  assert.equal((await get(c.id, "tome=1")).status, 403);
  store.claimHostSession(c.id, "tv");
  assert.equal((await get(c.id, "tome=1&hostToken=rival")).status, 403);
  const { entries } = await (await get(c.id, "tome=1&hostToken=tv")).json();
  assert.equal(entries.filter(e => e.id === roll.id).length, 1);
  assert.equal(entries.filter(e => tomeMatches(e, "Rolls", "alex dc 14 stream", "mill")).length, 1);
  assert.equal(entries.filter(e => tomeMatches(e, "Story", "wheel", "mill")).length, 1);
  assert.equal(entries.filter(e => tomeMatches(e, "Table", "notice", "")).length, 85);
  assert.equal(entries.filter(e => tomeMatches(e, "Chronicle", "notice", "")).length, 0);
  assert.equal(JSON.stringify(entries).includes("inFlight"), false);
});
