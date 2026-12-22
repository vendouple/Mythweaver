const assert = require('node:assert/strict');
const { test } = require('node:test');
const decisions = require('../src/lib/aqua/decisions.ts');
const store = require('../src/lib/campaign/store.ts');
const client = require('../src/lib/aqua/client.ts');
const images = require('../src/lib/aqua/images.ts');
const tools = require('../src/lib/tools/registry.ts');
const { runDungeonMaster, repaintBackdrop } = require('../src/lib/aqua/chat.ts');

function setup(t, values = {}) {
  const keys = new Set([...Object.keys(process.env).filter(k => k.startsWith('DECISION_')), ...Object.keys(values), 'DECISION_STAGE_ENABLED', 'DECISION_BACKDROP_ENABLED', 'COMPOUND_ATTACKS_ENABLED']);
  const previous = new Map([...keys].map(k => [k, process.env[k]]));
  for (const k of keys) delete process.env[k];
  Object.assign(process.env, { DECISION_API_KEY: `test-key-${t.name}`, DECISION_STAGE_ENABLED: 'false', DECISION_BACKDROP_ENABLED: 'false', COMPOUND_ATTACKS_ENABLED: 'false', ...values });
  t.after(() => { for (const k of new Set([...keys, 'DECISION_API_KEY'])) previous.get(k) === undefined ? delete process.env[k] : process.env[k] = previous.get(k); });
  const logs = [];
  logs.console = [];
  t.mock.method(console, 'info', (...args) => logs.console.push(args.join(' ')));
  t.mock.method(store, 'logCampaignEvent', async (...args) => { logs.push(args); });
  return logs;
}
test('legacy Decisions credentials cannot enable creative direction; attacks are independent', t => {
  setup(t, { DECISION_STAGE_ENABLED: 'true', DECISION_BACKDROP_ENABLED: 'true', COMPOUND_ATTACKS_ENABLED: '' });
  let config = decisions.decisionConfig();
  assert.equal(config.stage, false); assert.equal(config.backdrop, false); assert.equal(config.compoundAttacks, true);
  process.env.DECISION_API_KEY = '';
  assert.equal(decisions.decisionConfig().compoundAttacks, true);
  process.env.COMPOUND_ATTACKS_ENABLED = 'false';
  assert.equal(decisions.decisionConfig().compoundAttacks, false);
});

test('clear DMaster progress is visible without debug verbosity and redacts credentials', t => {
  const logs = setup(t, { DEBUG_VERBOSE: '0', DM_PROGRESS_LOGS: 'true' });
  const { dmProgress } = require('../src/lib/aqua/progress.ts');
  dmProgress('test-only', 'DECISION', 'Selecting mood\nAuthorization: Bearer sk-example-12345678901234567890');
  assert.equal(logs.console.length, 1);
  assert.match(logs.console[0], /\[DMaster\].*\[DECISION\].*Selecting mood/);
  assert.doesNotMatch(logs.console[0], /sk-example|\n/);
});
const question = decisions.choiceQuestion('route', 'Select a route.', [{ value: 'keep', description: 'Keep.' }, { value: 'change', description: 'Change.' }]);
function answer(q, selected, p = .99, confidence = .99) {
  return { type: 'choice', name: q.name, choice: selected, confidence,
    probabilities: q.choices.map(c => ({ value: c.value, probability: c.value === selected ? p : (1 - p) / (q.choices.length - 1) })) };
}
test('Decisions uses its own custom base path and key, without chat-specific options', async t => {
  setup(t, { DECISION_BASE_URL: 'https://decision.test/custom/v1///', DECISION_API_KEY: 'separate-key', API_KEY: 'narration-key', CHAT_REASONING_EFFORT: 'high' });
  t.mock.method(global, 'fetch', async (url, init) => {
    assert.equal(url, 'https://decision.test/custom/v1/decisions');
    assert.equal(init.headers.Authorization, 'Bearer separate-key');
    assert.equal(init.redirect, 'error');
    assert.equal(init.cache, 'no-store');
    const body = JSON.parse(init.body);
    assert.equal(body.model, 'gpt-6-luna');
    assert.equal(body.reasoning_effort, undefined);
    return { ok: true, json: async () => ({ answers: [answer(question, 'change')], usage: { input_tokens: 12 } }) };
  });
  const result = await decisions.requestDecisions('test-only', 'test', 'evidence', [question]);
  assert.equal(decisions.acceptedChoice(result.answers.route, .85), 'change');
});
test('Pollinations native Decisions sends state/questions records and normalizes probability maps', async t => {
  setup(t, { DECISION_BASE_URL: 'https://gen.pollinations.ai/alpha', DECISION_MODEL: 'microsoft/microsoft-decision-1' });
  t.mock.method(global, 'fetch', async (url, init) => {
    assert.equal(url, 'https://gen.pollinations.ai/alpha/decisions');
    const request = JSON.parse(init.body);
    assert.equal(request.state, 'A quiet room.');
    assert.deepEqual(Object.keys(request.questions.route.criteria), ['keep', 'change']);
    assert.equal(request.input, undefined);
    return { ok: true, json: async () => ({ answers: { route: { type: 'choice', choice: 'keep', confidence: .99, probabilities: { keep: .99, change: .01 } } } }) };
  });
  const result = await decisions.requestDecisions('test-only', 'native-test', 'A quiet room.', [question]);
  assert.equal(result.status, 'ok');
  assert.equal(decisions.acceptedChoice(result.answers.route, .85), 'keep');
});
test('missing separate key never sends narration credentials; insecure URL credentials are rejected', async t => {
  setup(t, { DECISION_API_KEY: '', API_KEY: 'never-send-me' });
  t.mock.method(global, 'fetch', async () => { throw new Error('must not fetch'); });
  assert.equal((await decisions.requestDecisions('test-only', 'test', '', [question])).status, 'unconfigured');
  process.env.DECISION_API_KEY = 'explicit';
  process.env.DECISION_BASE_URL = 'https://user:password@decision.test/v1';
  assert.equal((await decisions.requestDecisions('test-only', 'test', '', [question])).status, 'error');
});
test('malformed, duplicate, unknown and non-finite answers never become decisions', async t => {
  setup(t);
  const valid = answer(question, 'change');
  const bad = [[], [valid, valid], [{ ...valid, name: 'unknown' }], [{ ...valid, choice: 'invented' }],
    [{ ...valid, confidence: NaN }], [{ ...valid, probabilities: [{ value: 'change', probability: 1 }, { value: 'change', probability: 0 }] }],
    [{ ...valid, probabilities: [{ value: 'change', probability: .9 }, { value: 'keep', probability: .9 }] }]];
  for (let i = 0; i < bad.length; i++) {
    process.env.DECISION_API_KEY = `schema-${i}`;
    t.mock.method(global, 'fetch', async () => ({ ok: true, json: async () => ({ answers: bad[i] }) }));
    assert.equal((await decisions.requestDecisions('test-only', 'test', '', [question])).status, 'error');
  }
});
test('refusals and low confidence/probability leave decisions unaccepted', async t => {
  setup(t);
  t.mock.method(global, 'fetch', async () => ({ ok: true, json: async () => ({ answers: [{ name: 'route', type: 'refusal' }] }) }));
  assert.equal(decisions.acceptedChoice((await decisions.requestDecisions('test-only', 'test', '', [question])).answers.route, .8), undefined);
  assert.equal(decisions.acceptedChoice(answer(question, 'change', .7, .99), .8), undefined);
  assert.equal(decisions.acceptedChoice(answer(question, 'change', .99, .7), .8), undefined);
});
test('failures are not retried, trigger cooldown, and never log provider-echoed secrets', async t => {
  const logs = setup(t);
  let requests = 0;
  t.mock.method(global, 'fetch', async () => { requests++; return { ok: false, status: 401, text: async () => 'secret-provider-body' }; });
  for (let i = 0; i < 3; i++) assert.equal((await decisions.requestDecisions('test-only', 'test', '', [question])).status, 'error');
  assert.equal((await decisions.requestDecisions('test-only', 'test', '', [question])).status, 'cooldown');
  assert.equal(requests, 3);
  assert.doesNotMatch(JSON.stringify(logs), /secret-provider-body|test-key/);
});
test('total deadline aborts a response whose body never finishes', async t => {
  setup(t, { DECISION_TIMEOUT_MS: '100' });
  let signal;
  t.mock.method(global, 'fetch', async (_url, init) => { signal = init.signal; return { ok: true, json: () => new Promise(() => {}) }; });
  const result = await decisions.requestDecisions('test-only', 'test', '', [question]);
  assert.equal(result.status, 'error');
  assert.equal(signal.aborted, true);
});
function campaignFixture(t) {
  const c = { id: 'decisions-test-only', status: 'active', title: 'Test', players: [{ id: 'hero', name: 'Hero', inventory: [], abilities: [], stats: [{ name: 'HP', value: 20, maxValue: 20 }], locationId: 'room' }],
    campaignType: 'tabletop', difficulty: 'medium', storyCharacters: [{ id: 'guard', name: 'Guard', portraitUrl: '/guard.png', locationId: 'room', stats: [{ name: 'HP', value: 10, maxValue: 10 }] }],
    images: [], portraits: [], messages: [], displayEvents: [], effects: [], currentScene: '', overview: '', musicTheme: 'modern', ttsEnabled: false,
    playerActions: {}, partyActions: [], suggestedActions: [], focusedLocationId: 'room',
    locations: [{ id: 'room', name: 'Room', objects: [], exits: [], cover: [], turnState: { mode: 'exploration' } }] };
  t.mock.method(store, 'getCampaign', async () => c);
  for (const name of ['saveCampaign', 'logCampaignDebug']) t.mock.method(store, name, async () => {});
  t.mock.method(store, 'getCampaignLock', () => ({ acquire: async () => () => {} }));
  t.mock.method(store, 'startCampaignDraft', () => {});
  t.mock.method(store, 'finishCampaignDraft', () => {});
  t.mock.method(tools, 'queueMissingPlayerPortraits', () => {});
  t.mock.method(client, 'aquaConfig', () => ({ chatModel: 'test', fastModel: '', maxContextChars: 20000 }));
  t.mock.method(client, 'resolveChatTarget', () => ({ id: 'default', model: 'test', supportsTools: true }));
  return c;
}
function completion(name, args) { return { message: { tool_calls: [{ id: name, type: 'function', function: { name, arguments: JSON.stringify(args) } }] } }; }
const flush = () => new Promise(setImmediate);

test('explicit main-model direction needs no classifier and keeps combat independent', async t => {
  const logs = setup(t, { DECISION_STAGE_ENABLED: 'true' });
  const c = campaignFixture(t); let calls = 0;
  t.mock.method(client, 'aquaFetch', async () => {
    calls++;
    return completion('narrate_turn', { story: [{ speaker: 'NARRATOR', content: 'The guard threatens you but does not attack.' }],
      direction: { sceneDescription: 'A room with a guard.', music: { mood: 'dread', changeTrack: true }, combat: 'keep' } });
  });
  t.mock.method(global, 'fetch', async () => { throw new Error('No Decisions request allowed'); });
  await runDungeonMaster(c.id, 'Hero', 'I listen.', { hiddenUserMessage: true });
  assert.equal(calls, 1); assert.equal(global.fetch.mock.callCount(), 0);
  assert.equal(c.ambience.mood, 'dread'); assert.equal(c.locations[0].turnState.mode, 'exploration');
  assert.ok(c.musicCueId); assert.equal(c.sceneDescription, 'A room with a guard.');
  const phases = logs.filter(x => x[3] === 'Turn phase').map(x => x[4].phase);
  assert.ok(phases.includes('model') && phases.includes('stage') && phases.includes('ttsPreparation'));
});

test('main-model Nudge excludes the displayed reuse asset and honors a valid reuse', async t => {
  setup(t); const c = campaignFixture(t); c.currentScene = 'Room'; c.currentImageUrl = '/current.png';
  c.images = [{ id: 'current', url: '/current.png', prompt: 'Old room' }, { id: 'match', url: '/matching.png', prompt: 'Current room' }];
  t.mock.method(client, 'aquaFetch', async (_path, init, opts) => {
    const body = JSON.parse(init.body); assert.equal(body.model, 'test'); assert.equal(opts.retries, 1);
    assert.deepEqual(body.tools[0].function.parameters.properties.mode.enum, ['reuse', 'new']);
    assert.doesNotMatch(body.messages.at(-1).content, /"id":"current"/);
    return completion('set_backdrop', { mode: 'reuse', backgroundId: 'match' });
  });
  t.mock.method(global, 'fetch', async () => { throw new Error('No classifier or image generation allowed'); });
  await repaintBackdrop(c.id); assert.equal(c.currentImageUrl, '/matching.png');
  assert.equal(c.backdropScene, 'Room'); assert.equal(global.fetch.mock.callCount(), 0);
});

test('new backdrop uses shared pending generation and acknowledges only completed artwork', async t => {
  setup(t); const c = campaignFixture(t); c.currentScene = 'Forest'; c.currentImageUrl = '/old.png'; c.backdropScene = 'Old room';
  let finishImage; t.mock.method(images, 'generateImage', prompt => new Promise(resolve => { finishImage = () => resolve({ url: 'https://test.invalid/forest.png', prompt }); }));
  t.mock.method(client, 'aquaFetch', async () => completion('set_backdrop', { mode: 'new', prompt: 'Moonlight through a dense forest.' }));
  t.mock.method(store, 'downloadAndSaveImage', async () => '/forest.png');
  await repaintBackdrop(c.id, { force: false });
  assert.equal(c.currentImageUrl, '/old.png'); assert.equal(c.backdropScene, 'Old room'); assert.equal(c.backdropRequest.status, 'pending');
  finishImage(); await flush(); await flush();
  assert.equal(c.currentImageUrl, '/forest.png'); assert.equal(c.backdropRequest.status, 'ready'); assert.equal(c.backdropScene, 'Forest');
});

test('accepted keep records a review without relabelling unchanged artwork', async t => {
  setup(t); const c = campaignFixture(t); c.currentScene = 'New label'; c.currentImageUrl = '/old.png'; c.backdropScene = 'Painted room';
  t.mock.method(client, 'aquaFetch', async () => completion('set_backdrop', { mode: 'keep' }));
  await repaintBackdrop(c.id, { force: false });
  assert.equal(c.backdropScene, 'Painted room'); assert.equal(c.backdropReview.scene, 'New label'); assert.equal(c.currentImageUrl, '/old.png');
});

test('compound damage stays authoritative when final narration repeats HP changes', async t => {
  setup(t, { COMPOUND_ATTACKS_ENABLED: 'true' });
  const c = campaignFixture(t);
  const dice = require('../src/lib/tools/dice.ts');
  t.mock.method(dice, 'rollD20Mode', () => ({ notation: '1d20', rolls: [20], total: 20, modifier: 0 }));
  t.mock.method(dice, 'rollDice', () => ({ notation: '1d6', rolls: [6], total: 6, modifier: 0 }));
  let calls = 0;
  const tool = (name, args) => ({ id: `call-${calls}`, type: 'function', function: { name, arguments: JSON.stringify(args) } });
  t.mock.method(client, 'aquaFetch', async (_path, init) => {
    calls++;
    const request = JSON.parse(init.body);
    if (calls === 1) {
      assert.ok(request.tools.some(t => t.function.name === 'resolve_attack'));
      return { message: { tool_calls: [tool('resolve_attack', { strikeId: 'hit-guard', attackerId: 'hero', targetId: 'guard', dc: 10, damageDice: '1d6', partialDamage: 'none' })] } };
    }
    if (calls === 2) return { message: { tool_calls: [tool('narrate_turn', { story: [{ speaker: 'NARRATOR', content: 'Your declared strike lands.' }], npcUpdates: [{ id: 'guard', name: 'Guard', stats: [{ name: 'HP', value: 0 }] }] })] } };
    return { message: { tool_calls: [tool('direct_stage', { mood: 'keep', combat: 'keep' })] } };
  });
  await runDungeonMaster(c.id, 'Hero', 'I strike the guard.', { actionId: 'attack-action', hiddenUserMessage: true });
  assert.equal(c.storyCharacters[0].stats[0].value, 4);
  assert.equal(c.displayEvents.filter(e => e.type === 'dice').length, 2);
  assert.equal(c.attackReceipts.length, 1);
});

test('detached main-model backdrop review cannot overwrite a newer image in the same scene', async t => {
  setup(t); const c = campaignFixture(t); c.currentScene = 'Room'; c.currentImageUrl = '/current.png';
  c.images = [{ id: 'old', url: '/current.png', prompt: 'Old room' }, { id: 'match', url: '/matching.png', prompt: 'Current room' }];
  let finishReview;
  t.mock.method(client, 'aquaFetch', async (_path, init) => {
    const body = JSON.parse(init.body); const name = body.tools[0].function.name;
    if (name === 'set_backdrop') return new Promise(resolve => { finishReview = () => resolve(completion('set_backdrop', { mode: 'reuse', backgroundId: 'match' })); });
    if (name === 'direct_stage') return completion('direct_stage', { mood: 'keep', combat: 'keep' });
    return completion('narrate_turn', { story: [{ speaker: 'NARRATOR', content: 'You look around.' }] });
  });
  await runDungeonMaster(c.id, 'Hero', 'I look around.', { hiddenUserMessage: true });
  assert.equal(typeof finishReview, 'function'); c.currentImageUrl = '/newer.png';
  finishReview(); await flush(); await flush(); assert.equal(c.currentImageUrl, '/newer.png');
});


test('narrated descent explicitly queues a new backdrop without a specialist veto', async t => {
  setup(t); const c = campaignFixture(t); c.id = 'descent-direction-test'; c.currentScene = 'Foundry Terminus Platform'; c.backdropScene = c.currentScene; c.currentImageUrl = '/platform.png';
  c.images = [{ id: 'platform', url: '/platform.png', prompt: 'Abandoned terminus platform, cold tea and coats.' }];
  let finishImage;
  t.mock.method(images, 'generateImage', prompt => new Promise(resolve => { finishImage = () => resolve({ url: 'https://test.invalid/door.png', prompt }); }));
  t.mock.method(store, 'downloadAndSaveImage', async () => '/door.png');
  t.mock.method(global, 'fetch', async () => { throw new Error('No classifier inference'); });
  t.mock.method(client, 'aquaFetch', async () => completion('narrate_turn', { currentScene: 'Deep Works Threshold',
    story: [{ speaker: 'NARRATOR', content: 'You descend the shaft to a riveted door; a voice sings beyond it.' }],
    direction: { sceneDescription: 'Lower shaft ending at a riveted sealed door.', backdrop: { mode: 'new', prompt: 'Lower iron shaft with a riveted sealed door, close view.' }, music: { mood: 'dread' }, combat: 'keep' }
  }));
  await runDungeonMaster(c.id, 'Hero', 'I descend.', { hiddenUserMessage: true }); await flush();
  assert.equal(client.aquaFetch.mock.callCount(), 1); assert.equal(typeof finishImage, 'function');
  assert.equal(c.currentImageUrl, '/platform.png'); assert.equal(c.backdropScene, 'Foundry Terminus Platform');
  assert.equal(c.backdropRequest.scene, 'Deep Works Threshold'); assert.equal(c.backdropRequest.status, 'pending');
  finishImage(); await flush(); await flush();
  assert.equal(c.currentImageUrl, '/door.png'); assert.equal(c.backdropScene, 'Deep Works Threshold'); assert.equal(global.fetch.mock.callCount(), 0);
});

test('missing backdrop direction receives fresh scene evidence on the selected main model', async t => {
  setup(t); const c = campaignFixture(t); c.currentScene = 'Lower Gallery'; c.currentImageUrl = '/platform.png'; c.backdropScene = 'Terminus';
  c.images = [{ id: 'platform', url: '/platform.png', prompt: 'Terminus platform with coats.' }, { id: 'gallery', url: '/gallery.png', prompt: 'Lower gallery and shaft.' }];
  let reviewInput;
  t.mock.method(client, 'aquaFetch', async (_path, init, opts) => {
    const body = JSON.parse(init.body); const name = body.tools[0].function.name;
    if (name === 'set_backdrop') {
      reviewInput = body.messages.at(-1).content; assert.equal(body.model, 'test'); assert.equal(opts.retries, 1); assert.equal(opts.timeoutMs, 20000);
      return completion('set_backdrop', { mode: 'reuse', backgroundId: 'gallery' });
    }
    return completion('narrate_turn', { story: [{ speaker: 'NARRATOR', content: 'Below the platform, an iron gallery ends in a shaft.' }], direction: { music: { mood: 'dread' }, combat: 'keep' } });
  });
  await runDungeonMaster(c.id, 'Hero', 'I descend.', { hiddenUserMessage: true }); await flush(); await flush();
  assert.match(reviewInput, /Below the platform, an iron gallery ends in a shaft/); assert.match(reviewInput, /Terminus platform with coats/);
  assert.equal(c.currentImageUrl, '/gallery.png');
});

test('request persistence works with cloned campaign reads and stale images stay in the gallery', async t => {
  setup(t); const c = campaignFixture(t); c.id = 'clone-scene-jobs'; c.currentScene = 'Lower Gallery'; c.currentImageUrl = '/platform.png';
  let saved = structuredClone(c); t.mock.method(store, 'getCampaign', async () => structuredClone(saved));
  t.mock.method(store, 'saveCampaign', async value => { saved = structuredClone(value); });
  let finishImage; t.mock.method(images, 'generateImage', prompt => new Promise(resolve => { finishImage = () => resolve({ url: 'https://test.invalid/gallery.png', prompt }); }));
  t.mock.method(store, 'downloadAndSaveImage', async () => '/gallery.png');
  t.mock.method(client, 'aquaFetch', async () => completion('set_backdrop', { mode: 'new', prompt: 'An iron gallery over the deep shaft.' }));
  await repaintBackdrop(c.id, { force: false }); assert.equal(saved.backdropRequest.status, 'pending');
  saved.currentScene = 'Different chamber'; // Same old image URL: image-only guards would miss this.
  finishImage(); await flush(); await flush();
  assert.equal(saved.currentImageUrl, '/platform.png'); assert.equal(saved.images.length, 1); assert.equal(saved.backdropRequest.status, 'superseded');
});

test('a pending narrator image is deduplicated across different prompts in the same physical scene', async t => {
  setup(t); const c = campaignFixture(t); c.id = 'dedup-scene-jobs'; c.currentScene = 'Gallery';
  let finishImage; t.mock.method(images, 'generateImage', prompt => new Promise(resolve => { finishImage = () => resolve({ url: 'https://test.invalid/dedup.png', prompt }); }));
  t.mock.method(store, 'downloadAndSaveImage', async () => '/dedup.png');
  await tools.runTool(c.id, 'generate_image', { kind: 'scene', prompt: 'Iron gallery, first prompt.' });
  const id = c.backdropRequest.id;
  await tools.runTool(c.id, 'generate_image', { kind: 'scene', prompt: 'Iron gallery, alternate prompt.' });
  assert.equal(images.generateImage.mock.callCount(), 1); assert.equal(c.backdropRequest.id, id);
  finishImage(); await flush(); await flush(); assert.equal(c.backdropRequest.status, 'ready');
});

test('spoken Act delivery survives final turn processing and uses the player voice', async t => {
  setup(t); const c = campaignFixture(t); c.players[0].characterName = 'Rook';
  t.mock.method(client, 'aquaFetch', async () => completion('narrate_turn', {
    story: [{ speaker: 'Rook', content: 'Stop! That engine is drawing power.', delivery: 'spoken' }], direction: { music: { mood: 'tense' }, combat: 'keep' }
  }));
  await runDungeonMaster(c.id, 'Hero', 'I shout: Stop! That engine is drawing power.', { hiddenUserMessage: true });
  const event = c.displayEvents.find(e => e.content?.startsWith('Stop!')); assert.equal(event.speechParts[0].role, 'character');
  const previous = process.env.TTS_API_VOICES; process.env.TTS_API_VOICES = 'Harry,Emily';
  t.after(() => { if (previous === undefined) delete process.env.TTS_API_VOICES; else process.env.TTS_API_VOICES = previous; });
  c.ttsVoiceId = 'Harry'; c.ttsCharacterVoices = { hero: { voiceId: 'Emily', source: 'manual' } };
  const clips = require('../src/lib/tts/plan.ts').planSpeechClips(c, [event]); assert.equal(clips[0].voiceId, 'Emily');
});


test('a failed scene review stays unresolved and visible instead of acknowledging old artwork', async t => {
  setup(t); const c = campaignFixture(t); c.currentScene = 'Deep Works Door'; c.backdropScene = 'Terminus'; c.currentImageUrl = '/platform.png';
  t.mock.method(client, 'aquaFetch', async () => ({ message: { content: 'invalid response without the required tool' } }));
  await repaintBackdrop(c.id, { force: false });
  assert.equal(c.backdropScene, 'Terminus'); assert.equal(c.currentImageUrl, '/platform.png');
  assert.equal(c.backdropRequest.status, 'failed'); assert.equal(c.backdropRequest.scene, 'Deep Works Door');
});
