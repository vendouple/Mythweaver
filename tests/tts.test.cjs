const assert = require('node:assert/strict');
const { test } = require('node:test');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const casting = require('../src/lib/tts/casting.ts');
const runtime = require('../src/lib/tts/runtime.ts');
const { NarrationSettings } = require('../src/components/NarrationSettings.tsx');
const { planSpeechClips } = require('../src/lib/tts/plan.ts');
const { validatedSpeechParts } = require('../src/lib/campaign/speechParts.ts');
const { combineSpeechAudio } = require('../src/lib/tts/mix.ts');

function setup(t) {
  const values = { TTS_API_BASE_URL: 'https://speech.test/v1', TTS_API_KEY: 'test-speech-key', TTS_API_MODEL: 'test-speech',
    TTS_API_VOICES: 'en-GB-Harry,en-GB-Emily,en-US-Grant', TTS_API_DEFAULT_VOICE: 'en-GB-Harry' };
  const saved = new Map(Object.keys(values).map(k => [k, process.env[k]]));
  Object.assign(process.env, values);
  t.after(() => { for (const [k, v] of saved) v === undefined ? delete process.env[k] : process.env[k] = v; });
}
function fixture() {
  return { id: 'speech-test-only', title: 'Test', players: [], ttsEnabled: true, storyCharacters: [
    { id: 'mage', name: 'The Mage', description: 'She speaks softly.' },
    { id: 'guard', name: 'The Guard', description: 'He has a deep voice.' },
    { id: 'future', name: 'Unrevealed Villain', status: 'Future NPC' }
  ] };
}
test('narrator and characters get stable distinct API voices; manual overrides survive AI suggestions', t => {
  setup(t); const c = fixture();
  casting.applyAutomaticVoices(c, [{ speaker: 'NARRATOR', voiceId: 'en-GB-Harry' }, { speaker: 'The Mage', voiceId: 'en-GB-Emily' }, { speaker: 'The Guard', voiceId: 'en-US-Grant' }]);
  assert.equal(casting.narratorVoice(c), 'en-GB-Harry');
  assert.equal(casting.characterVoice(c, 'mage'), 'en-GB-Emily');
  assert.equal(casting.characterVoice(c, 'guard'), 'en-US-Grant');
  c.ttsCharacterVoices.mage = { voiceId: 'en-US-Grant', source: 'manual' };
  casting.applyAutomaticVoices(c, [{ speaker: 'The Mage', voiceId: 'en-GB-Emily' }]);
  assert.equal(c.ttsCharacterVoices.mage.voiceId, 'en-US-Grant');
  assert.equal(c.ttsCharacterVoices.mage.source, 'manual');
  assert.equal(casting.findSpeaker(c, 'Unrevealed Villain'), undefined);
});
test('uncast, invalid and unavailable voices stay silent without arbitrary replacement', t => {
  setup(t); const c = fixture();
  assert.equal(casting.characterVoice(c, 'mage'), null);
  assert.equal(casting.characterVoice(c, 'mage', 'invented'), null);
  assert.deepEqual(c.ttsCharacterVoices.mage, { voiceId: 'none', source: 'auto' });
  assert.equal(casting.characterVoice(c, 'mage', 'en-GB-Emily'), null);
  c.ttsCharacterVoices.mage = { voiceId: 'removed-provider-voice', source: 'manual' };
  assert.equal(casting.characterVoice(c, 'mage', 'en-GB-Emily'), null);
  assert.equal(c.ttsCharacterVoices.mage.voiceId, 'removed-provider-voice');
  delete c.ttsCharacterVoices.mage;
  assert.equal(casting.characterVoice(c, 'mage', 'en-GB-Emily'), 'en-GB-Emily');
  assert.deepEqual(casting.normalizeCharacterVoices({ mage: { voiceId: 'none', source: 'auto', delivery: 'robotic' }, bad: { voiceId: 42, source: 'manual' } }), { mage: { voiceId: 'none', source: 'auto', delivery: 'robotic' } });
});
test('narration panel does not render character names until explicitly revealed', t => {
  setup(t);
  const html = renderToStaticMarkup(React.createElement(NarrationSettings, { campaign: fixture(), onChange: async () => {} }));
  assert.match(html, /Show voice cast/);
  assert.match(html, /aria-expanded="false"/);
  assert.doesNotMatch(html, /The Mage|The Guard|Unrevealed Villain/);
  assert.doesNotMatch(html, /server host|server port|5123|sidecar/i);
});
test('API speech batches switch voices clip by clip in order and retain audio metadata', async t => {
  setup(t); const requests = [];
  t.mock.method(global, 'fetch', async (url, init) => {
    assert.equal(url, 'https://speech.test/v1/audio/speech');
    assert.equal(init.headers.Authorization, 'Bearer test-speech-key');
    requests.push(JSON.parse(init.body));
    return new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'audio/mpeg' } });
  });
  const batch = runtime.createBatch('speech-test-only', [
    { id: 'narrator', text: 'The door opens.', voiceId: 'en-GB-Harry' },
    { id: 'mage', text: 'Welcome.', voiceId: 'en-GB-Emily' },
    { id: 'narrator-again', text: 'The room falls quiet.', voiceId: 'en-GB-Harry' }
  ]);
  t.after(() => runtime.releaseCampaign('speech-test-only'));
  for (let i = 0; i < 20 && runtime.getBatch('speech-test-only', batch.batchId).status !== 'ready'; i++) await new Promise(setImmediate);
  assert.deepEqual(requests.map(r => r.voice), ['en-GB-Harry', 'en-GB-Emily', 'en-GB-Harry']);
  assert.equal(runtime.getBatch('speech-test-only', batch.batchId).status, 'ready');
  assert.equal(runtime.readClip('speech-test-only', batch.batchId, 'mage').byteLength, 3);
});
test('failed speech clips do not stop later dialogue and never expose raw provider errors', async t => {
  setup(t); let calls = 0;
  t.mock.method(global, 'fetch', async () => ++calls === 1
    ? new Response('Bearer sensitive-provider-key', { status: 401 })
    : new Response(new Uint8Array([1]), { headers: { 'content-type': 'audio/mpeg' } }));
  const batch = runtime.createBatch('failed-speech-test-only', [{ id: 'one', text: 'One', voiceId: 'en-GB-Harry' }, { id: 'two', text: 'Two', voiceId: 'en-GB-Emily' }]);
  t.after(() => runtime.releaseCampaign('failed-speech-test-only'));
  for (let i = 0; i < 20 && runtime.getClip('failed-speech-test-only', batch.batchId, 'two').status === 'pending'; i++) await new Promise(setImmediate);
  const result = runtime.getBatch('failed-speech-test-only', batch.batchId);
  assert.equal(result.clips[0].status, 'failed'); assert.equal(result.clips[1].status, 'ready');
  assert.doesNotMatch(JSON.stringify(result), /sensitive-provider-key/);
});
test('releasing a batch aborts the current speech request and never starts the next one', async t => {
  setup(t); let calls = 0; let aborted = false;
  t.mock.method(global, 'fetch', (_url, init) => {
    calls++;
    return new Promise((_, reject) => init.signal.addEventListener('abort', () => { aborted = true; reject(new Error('cancelled')); }));
  });
  const batch = runtime.createBatch('cancel-speech-test-only', [{ id: 'one', text: 'One', voiceId: 'en-GB-Harry' }, { id: 'two', text: 'Two', voiceId: 'en-GB-Emily' }]);
  assert.equal(runtime.releaseBatch('cancel-speech-test-only', batch.batchId), true);
  await new Promise(setImmediate);
  assert.equal(aborted, true); assert.equal(calls, 1);
  assert.equal(runtime.getBatch('cancel-speech-test-only', batch.batchId), undefined);
});
test('host voice settings validate the catalog, preserve manual casting, and can reset to automatic', async t => {
  setup(t); const c = fixture(); c.partyLeaderId = 'leader'; c.players = [{ id: 'leader', name: 'Leader' }];
  const store = require('../src/lib/campaign/store.ts');
  const { POST } = require('../src/app/api/party/route.ts');
  t.mock.method(store, 'getCampaign', async () => c);
  t.mock.method(store, 'getCampaignLock', () => ({ acquire: async () => () => {} }));
  t.mock.method(store, 'saveCampaign', async () => {});
  t.mock.method(store, 'logCampaignEvent', async () => {});
  const update = value => POST(new Request('http://localhost/api/party', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ campaignId: c.id, action: 'updateSettings', playerId: 'leader', ttsCharacterVoice: value }) }));
  assert.equal((await update({ characterId: 'mage', voiceId: 'en-GB-Emily' })).status, 200);
  assert.deepEqual(c.ttsCharacterVoices.mage, { voiceId: 'en-GB-Emily', source: 'manual' });
  assert.equal((await update({ characterId: 'future', voiceId: 'en-US-Grant' })).status, 400);
  assert.equal((await update({ characterId: 'mage', voiceId: 'invented' })).status, 400);
  assert.equal(c.ttsCharacterVoices.mage.voiceId, 'en-GB-Emily');
  assert.equal((await update({ characterId: 'mage', voiceId: '' })).status, 200);
  assert.equal(c.ttsCharacterVoices.mage, undefined);
  assert.equal((await update({ characterId: 'mage', voiceId: 'en-GB-Emily', delivery: 'robotic' })).status, 200);
  assert.equal(c.ttsCharacterVoices.mage.delivery, 'robotic');
  assert.equal((await update({ characterId: 'mage', voiceId: 'en-US-Grant' })).status, 200);
  assert.equal(c.ttsCharacterVoices.mage.delivery, 'robotic');
  assert.equal((await update({ characterId: 'mage', voiceId: 'en-GB-Emily', delivery: 'invented' })).status, 400);
  assert.equal((await update({ characterId: 'mage', voiceId: 'none' })).status, 200);
  assert.equal(casting.characterVoice(c, 'mage'), null);
});

function event(content, extra = {}) { return { id: 'mixed-beat', createdAt: '2026-10-25', type: 'dialogue', speaker: 'The Mage', content, ...extra }; }
test('Act speech labels use the character voice, with narrator actions and no spoken heading', t => {
  setup(t); const c = voicedFixture();
  const action = event('The Mage: Down. It all goes down. The engine is being *siphoned*.', { type: 'playerAction' });
  const clip = planSpeechClips(c, [action])[0];
  assert.equal(clip.voiceId, 'en-GB-Emily');
  assert.equal(clip.text, 'Down. It all goes down. The engine is being siphoned.');
  const mixed = planSpeechClips(c, [event('The Mage: *She descends into the dark.* I fear he was not speaking of coal.', { type: 'playerAction' })]);
  assert.deepEqual(mixed.map(s => s.voiceId), ['en-GB-Harry', 'en-GB-Emily']);
  assert.equal(mixed[0].text, 'She descends into the dark.');
  assert.equal(mixed[1].text, 'I fear he was not speaking of coal.');
  const { expandDisplayEvent } = require('../src/lib/campaign/beats.ts');
  const prepared = expandDisplayEvent(action)[0];
  assert.equal(planSpeechClips(c, [prepared])[0].voiceId, 'en-GB-Emily');
});
test('repeated NPC label is omitted and incorrectly character-tagged actions are narrated', t => {
  setup(t); const c = voicedFixture();
  const text = 'The Mage: *She descends into the dark.* I fear he was not speaking of coal.';
  const clips = planSpeechClips(c, [event(text, { speechParts: [{ role: 'character', text: text.replaceAll('*', '') }] })]);
  assert.deepEqual(clips.map(s => s.voiceId), ['en-GB-Harry', 'en-GB-Emily']);
  assert.doesNotMatch(clips.map(s => s.text).join(' '), /The Mage:/);
  const quoted = planSpeechClips(c, [event('She stops. "Come back." She leaves.', { type: 'playerAction' })]);
  assert.deepEqual(quoted.map(s => s.voiceId), ['en-GB-Harry', 'en-GB-Emily', 'en-GB-Harry']);
  const addressed = planSpeechClips(c, [event('I spoke to The Mage: she knows the way.')])[0];
  assert.match(addressed.text, /The Mage:/);
});
test('mixed action/dialogue follows narrator -> character and plain Act stays with narrator', t => {
  setup(t); const c = voicedFixture();
  const clips = planSpeechClips(c, [event('*Her hand stills on the false watch.* You heard it too. Tell me what your gauges say.')]);
  assert.equal(clips.length, 2);
  assert.deepEqual(clips.map(p => p.voiceId), ['en-GB-Harry', 'en-GB-Emily']);
  assert.equal(clips[0].text, 'Her hand stills on the false watch.');
  assert.match(clips[1].text, /^You heard it too/);
  const action = planSpeechClips(c, [event('She opens the gate and steps inside.', { type: 'playerAction' })]);
  assert.equal(action[0].voiceId, 'en-GB-Harry');
  const emphasis = planSpeechClips(c, [event('It is *very* late.')]);
  assert.equal(emphasis[0].voiceId, 'en-GB-Emily'); assert.equal(emphasis[0].text, 'It is very late.');
});
test('explicit speech boundaries are honored only when all visible text is preserved', t => {
  setup(t); const c = voicedFixture();
  const speechParts = [{ role: 'narrator', text: 'Her voice cracks.' }, { role: 'character', text: 'I know.' }];
  const clips = planSpeechClips(c, [event('Her voice cracks. I know.', { speechParts })]);
  assert.deepEqual(clips.map(p => p.voiceId), ['en-GB-Harry', 'en-GB-Emily']);
  assert.equal(validatedSpeechParts([{ role: 'character', text: 'Invented extra dialogue.' }], 'I know.'), undefined);
  assert.equal(validatedSpeechParts([{ role: 'invented', text: 'I know.' }], 'I know.'), undefined);
});
test('subtitle expansion projects roles without replaying the beginning of a long beat', t => {
  setup(t); const c = voicedFixture();
  const content = '*She taps the watch.* ' + Array.from({ length: 25 }, (_, i) => `Clue ${i} is another piece of the mystery.`).join(' ');
  const clips = planSpeechClips(c, [event(content)]);
  assert.ok(clips.length > 1);
  const spoken = clips.flatMap(clip => clip.segments || [{ text: clip.text, voiceId: clip.voiceId }]);
  assert.equal(spoken.filter(p => p.text.includes('She taps the watch.')).length, 1);
  assert.equal(spoken.map(p => p.text).join(' ').replace(/\s/g, ''), content.replace(/\*/g, '').replace(/\s/g, ''));
  assert.ok(clips.slice(1).every(clip => clip.voiceId === 'en-GB-Emily'));
});
test('None mutes only dialogue, never narrator actions, and survives automatic casting', t => {
  setup(t); const c = voicedFixture(); c.ttsCharacterVoices = { mage: { voiceId: 'none', source: 'manual' } };
  casting.applyAutomaticVoices(c, [{ speaker: 'The Mage', voiceId: 'en-GB-Emily' }]);
  const clips = planSpeechClips(c, [event('*She waves.* Hello.')]);
  assert.equal(clips.length, 1); assert.equal(clips[0].text, 'She waves.');
  assert.equal(clips[0].voiceId, 'en-GB-Harry'); assert.equal(clips[0].textOnlyHold, false); // Muted dialogue has its own subtitle-only playback beat.
  assert.deepEqual(planSpeechClips(c, [event('Hello.')]), []);
  assert.equal(c.ttsCharacterVoices.mage.voiceId, 'none');
});
test('every seated player can override only their own voice, including None', async t => {
  setup(t); const c = voicedFixture(); c.partyLeaderId = 'leader'; c.players = [{ id: 'leader', name: 'Leader' }, { id: 'member', name: 'Member' }];
  const store = require('../src/lib/campaign/store.ts'); const { POST } = require('../src/app/api/party/route.ts');
  t.mock.method(store, 'getCampaign', async () => c);
  t.mock.method(store, 'getCampaignLock', () => ({ acquire: async () => () => {} }));
  t.mock.method(store, 'saveCampaign', async () => {}); t.mock.method(store, 'logCampaignEvent', async () => {});
  const update = (characterId, voiceId, action = 'setCharacterVoice') => POST(new Request('http://localhost/api/party', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ campaignId: c.id, action, playerId: 'member', characterId, voiceId, ttsEnabled: false }) }));
  assert.equal((await update('member', 'none')).status, 200);
  assert.equal(c.ttsCharacterVoices.member.voiceId, 'none'); assert.equal(c.ttsEnabled, true);
  assert.equal((await update('leader', 'en-US-Grant')).status, 403);
  assert.equal((await update('member', 'invented')).status, 400);
  assert.equal((await update('member', 'en-US-Grant')).status, 200);
  assert.equal((await update('member', '', 'updateSettings')).status, 403);
  assert.equal((await update('member', '')).status, 200);
  assert.equal(c.ttsCharacterVoices.member, undefined);
});

function wave(value, frames = 2400) {
  const data = Buffer.alloc(44 + frames * 2);
  data.write('RIFF', 0); data.writeUInt32LE(data.length - 8, 4); data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22);
  data.writeUInt32LE(24000, 24); data.writeUInt32LE(48000, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34);
  data.write('data', 36); data.writeUInt32LE(frames * 2, 40);
  for (let i = 44; i < data.length; i += 2) data.writeInt16LE(value, i);
  return data;
}
function pcm(audio) {
  assert.equal(audio.toString('ascii', 0, 4), 'RIFF');
  for (let pos = 12; pos + 8 <= audio.length;) {
    const size = audio.readUInt32LE(pos + 4);
    if (audio.toString('ascii', pos, pos + 4) === 'data') return audio.subarray(pos + 8, pos + 8 + size);
    pos += 8 + size + (size % 2);
  }
  throw new Error('No audio data');
}
test('voice segments become one valid audio file in the original order', async () => {
  const audio = await combineSpeechAudio([wave(1000), wave(-1000)]);
  const samples = pcm(audio);
  assert.equal(samples.length, 9600); assert.equal(samples.readInt16LE(0), 1000); assert.equal(samples.readInt16LE(4800), -1000);
});
test('mixed runtime synthesis uses each selected voice and serves a single combined clip', async t => {
  setup(t); const voices = [];
  t.mock.method(global, 'fetch', async (_url, init) => {
    const request = JSON.parse(init.body); voices.push(request.voice);
    if (request.voice === 'en-GB-Harry') await new Promise(r => setTimeout(r, 20));
    return new Response(wave(request.voice === 'en-GB-Harry' ? 1000 : -1000), { headers: { 'content-type': 'audio/wav' } });
  });
  const batch = runtime.createBatch('mixed-runtime-test', [{ id: 'beat', text: 'She waves. Hello.', voiceId: 'en-GB-Harry', segments: [
    { text: 'She waves.', voiceId: 'en-GB-Harry' }, { text: 'Hello.', voiceId: 'en-GB-Emily' }
  ] }]);
  t.after(() => runtime.releaseCampaign('mixed-runtime-test'));
  for (let i = 0; i < 200 && runtime.getClip('mixed-runtime-test', batch.batchId, 'beat').status === 'pending'; i++) await new Promise(r => setTimeout(r, 10));
  const clip = runtime.readClip('mixed-runtime-test', batch.batchId, 'beat');
  assert.ok(clip); assert.equal(clip.contentType, 'audio/wav'); assert.equal(pcm(clip.buffer).length, 9600);
  assert.equal(pcm(clip.buffer).readInt16LE(0), 1000);
  assert.deepEqual(voices, ['en-GB-Harry', 'en-GB-Emily']);
});


test('acting dialogue and two named characters share exact audio/subtitle identities', t => {
  setup(t); const c = voicedFixture(); c.players = [{ id: 'hero', name: 'James', characterName: 'Rook' }]; c.ttsCharacterVoices.hero = { voiceId: 'en-GB-Emily', source: 'manual' };
  c.ttsCharacterVoices = { hero: { voiceId: 'en-US-Grant', source: 'manual' }, mage: { voiceId: 'en-GB-Emily', source: 'manual' } };
  const raw = event('She raises a hand. Stop! I heard you.', { type: 'playerAction', speaker: 'Rook', playerId: 'hero', speechParts: [
    { role: 'narrator', text: 'She raises a hand.' }, { role: 'character', speaker: 'hero', text: 'Stop!' }, { role: 'character', speaker: 'mage', text: 'I heard you.' }
  ] });
  const { expandPlaybackEvent } = require('../src/lib/campaign/beats.ts');
  const beats = expandPlaybackEvent(raw, c), clips = planSpeechClips(c, [raw]);
  assert.deepEqual(beats.map(b => b.speaker), ['NARRATOR', 'Rook', 'The Mage']);
  assert.deepEqual(clips.map(c => c.voiceId), ['en-GB-Harry', 'en-US-Grant', 'en-GB-Emily']);
  assert.deepEqual(clips.map(c => c.id), beats.map(b => b.id));
  assert.equal(clips.map(c => c.text).join(' '), raw.content);
});

test('Vane-style italic introductions are narration even with incorrect saved role metadata', t => {
  setup(t); const c = voicedFixture();
  const raw = event("*From the landing above, the mage's voice, very carefully steady:* A recording? *The monocle clicks twice.* Then we have evidence.", { speechParts: [
    { role: 'character', text: "From the landing above, the mage's voice, very carefully steady: A recording?" },
    { role: 'narrator', text: 'The monocle clicks twice.' }, { role: 'character', text: 'Then we have evidence.' }
  ] });
  const clips = planSpeechClips(c, [raw]);
  assert.deepEqual(clips.map(c => c.voiceId), ['en-GB-Harry', 'en-GB-Emily', 'en-GB-Harry', 'en-GB-Emily']);
  assert.equal(clips.map(c => c.text).join(' '), raw.content.replaceAll('*', ''));
});

test('single-quoted acting words use the actor voice while physical prose stays narrated', t => {
  setup(t); const c = voicedFixture(); c.players = [{ id: 'hero', name: 'James', characterName: 'Rook' }]; c.ttsCharacterVoices.hero = { voiceId: 'en-GB-Emily', source: 'manual' };
  const clips = planSpeechClips(c, [event("She stops. 'Come back.' She leaves.", { type: 'playerAction', speaker: 'Rook', playerId: 'hero' })]);
  assert.deepEqual(clips.map(c => c.voiceId), ['en-GB-Harry', 'en-GB-Emily', 'en-GB-Harry']);
});

test('unintroduced voices explicitly fall back to narration and cannot borrow another character voice', t => {
  setup(t); const c = fixture();
  const raw = event('Pell. Still here.', { speaker: 'NARRATOR', type: 'narration', speechParts: [{ role: 'character', speaker: 'Pell', text: 'Pell. Still here.' }] });
  const beats = require('../src/lib/campaign/beats.ts').expandPlaybackEvent(raw, c);
  assert.equal(beats[0].speaker, 'NARRATOR'); assert.equal(planSpeechClips(c, [raw])[0].voiceId, 'en-GB-Harry');
  assert.equal(c.ttsCharacterVoices, undefined);
});

test('explicit suitable voices may be shared instead of forcing an arbitrary replacement', t => {
  setup(t); const c = fixture();
  casting.applyAutomaticVoices(c, [{ speaker: 'The Mage', voiceId: 'en-GB-Emily' }, { speaker: 'The Guard', voiceId: 'en-GB-Emily' }]);
  assert.equal(c.ttsCharacterVoices.mage.voiceId, c.ttsCharacterVoices.guard.voiceId);
});

test('synthesis body deadline releases a stalled clip and allows later dialogue to complete', async t => {
  setup(t); const previous = process.env.TTS_API_TIMEOUT_MS; process.env.TTS_API_TIMEOUT_MS = '20';
  t.after(() => { if (previous === undefined) delete process.env.TTS_API_TIMEOUT_MS; else process.env.TTS_API_TIMEOUT_MS = previous; runtime.releaseCampaign('stalled-body'); });
  let calls = 0;
  t.mock.method(global, 'fetch', async () => ++calls === 1 ? { ok: true, arrayBuffer: () => new Promise(() => {}) } : new Response(wave(1000), { headers: { 'content-type': 'audio/wav' } }));
  const batch = runtime.createBatch('stalled-body', [{ id: 'stalled', text: 'First.', voiceId: 'en-GB-Harry' }, { id: 'next', text: 'Next.', voiceId: 'en-GB-Emily' }]);
  for (let i = 0; i < 100 && runtime.getClip('stalled-body', batch.batchId, 'next').status === 'pending'; i++) await new Promise(r => setTimeout(r, 5));
  assert.equal(runtime.getClip('stalled-body', batch.batchId, 'stalled').status, 'failed');
  assert.equal(runtime.getClip('stalled-body', batch.batchId, 'next').status, 'ready');
});


test('unlabelled mixed Act lines speak their dialogue and emphasized sentences remain speech', t => {
  setup(t); const c = voicedFixture(); c.players = [{ id: 'hero', name: 'James', characterName: 'Rook' }]; c.ttsCharacterVoices.hero = { voiceId: 'en-GB-Emily', source: 'manual' };
  const mixed = planSpeechClips(c, [event('*She raises a hand.* Stop! That is enough.', { type: 'playerAction', speaker: 'Rook', playerId: 'hero' })]);
  assert.deepEqual(mixed.map(c => c.voiceId), ['en-GB-Harry', 'en-GB-Emily']);
  const dialogue = planSpeechClips(c, [event('*You* heard it. *I know.* The engine is *very* loud.')]);
  assert.equal(dialogue.length, 1); assert.equal(dialogue[0].voiceId, casting.characterVoice(c, 'mage'));
  assert.notEqual(dialogue[0].voiceId, casting.narratorVoice(c));
});

function voicedFixture() {
  const c = fixture();
  casting.applyAutomaticVoices(c, [{ speaker: 'The Mage', voiceId: 'en-GB-Emily' }, { speaker: 'The Guard', voiceId: 'en-US-Grant' }]);
  return c;
}

test('automatic None keeps subtitle identity and narrator actions across save/load and suggestions', t => {
  setup(t); const c = fixture();
  casting.applyAutomaticVoices(c, [{ speaker: 'The Mage', voiceId: 'none' }]);
  c.ttsCharacterVoices = casting.normalizeCharacterVoices(JSON.parse(JSON.stringify(c.ttsCharacterVoices)));
  casting.applyAutomaticVoices(c, [{ speaker: 'The Mage', voiceId: 'en-GB-Emily' }]);
  const raw = event('*She pulls up a chair.* You came back.');
  const beats = require('../src/lib/campaign/beats.ts').expandPlaybackEvent(raw, c);
  const clips = planSpeechClips(c, [raw]);
  assert.equal(beats.length, 2);
  assert.equal(beats[1].content, 'You came back.');
  assert.equal(clips.length, 1);
  assert.equal(clips[0].id, beats[0].id);
  assert.equal(clips[0].text, 'She pulls up a chair.');
  assert.equal(clips[0].delivery, 'narrator');
  assert.ok(!clips.some(clip => clip.id === beats[1].id)); // TV uses its existing reading hold for missing audio.
});

test('delivery follows the speaking character while actions retain natural narration', t => {
  setup(t); const c = fixture();
  casting.applyAutomaticVoices(c, [{ speaker: 'The Mage', voiceId: 'en-GB-Emily', voiceDelivery: 'robotic' }]);
  const clips = planSpeechClips(c, [event('*She turns.* Authorization required.')]);
  assert.deepEqual(clips.map(clip => clip.delivery), ['narrator', 'robotic']);
  assert.equal(c.ttsCharacterVoices.mage.delivery, 'robotic');
  c.ttsCharacterVoices.mage = { voiceId: 'en-GB-Emily', source: 'manual', delivery: 'natural' };
  casting.applyAutomaticVoices(c, [{ speaker: 'The Mage', voiceId: 'none', voiceDelivery: 'robotic' }]);
  assert.equal(planSpeechClips(c, [event('Hello.')])[0].delivery, 'natural');
});

test('synthesis sends role-specific instructions only to providers supporting them', async t => {
  setup(t); const requests = [];
  const previousModel = process.env.TTS_API_MODEL;
  process.env.TTS_API_MODEL = 'elevenlabs/example-future-model';
  t.after(() => { process.env.TTS_API_MODEL = previousModel; });
  const previous = process.env.TTS_API_SUPPORTS_INSTRUCTIONS;
  process.env.TTS_API_SUPPORTS_INSTRUCTIONS = 'true';
  t.after(() => { previous === undefined ? delete process.env.TTS_API_SUPPORTS_INSTRUCTIONS : process.env.TTS_API_SUPPORTS_INSTRUCTIONS = previous; runtime.releaseCampaign('delivery-test'); });
  t.mock.method(global, 'fetch', async (_url, init) => {
    requests.push(JSON.parse(init.body)); return new Response(Buffer.from([1, 2, 3]), { headers: { 'Content-Type': 'audio/mpeg' } });
  });
  async function generate(id, delivery) {
    const batch = runtime.createBatch('delivery-test', [{ id, text: 'Hello.', voiceId: 'en-GB-Emily', delivery }]);
    for (let i = 0; i < 30 && runtime.getBatch('delivery-test', batch.batchId).status !== 'ready'; i++) await new Promise(setImmediate);
    assert.equal(runtime.getBatch('delivery-test', batch.batchId).status, 'ready');
  }
  await generate('robot', 'robotic');
  await generate('narrator', 'narrator');
  await generate('person', 'natural');
  assert.match(requests[0].instructions, /mechanical diction/);
  assert.match(requests[1].instructions, /people at a table/);
  assert.match(requests[2].instructions, /person addressing someone/);
  process.env.TTS_API_SUPPORTS_INSTRUCTIONS = 'false';
  await generate('unsupported', 'robotic');
  assert.equal(requests[3].instructions, undefined);
  assert.ok(requests.every(request => request.input === 'Hello.' && request.model === 'elevenlabs/example-future-model' && request.voice === 'en-GB-Emily'));
});

test('host theme override persists independently of the AI selection and can be cleared', async t => {
  setup(t); const c = fixture(); c.musicTheme = 'spaceopera'; c.partyLeaderId = 'leader'; c.players = [{ id: 'leader', name: 'Leader' }, { id: 'member', name: 'Member' }];
  const store = require('../src/lib/campaign/store.ts'); const { POST } = require('../src/app/api/party/route.ts');
  t.mock.method(store, 'getCampaign', async () => c);
  t.mock.method(store, 'getCampaignLock', () => ({ acquire: async () => () => {} }));
  t.mock.method(store, 'saveCampaign', async () => {}); t.mock.method(store, 'logCampaignEvent', async () => {});
  const update = (theme, playerId = 'leader') => POST(new Request('http://localhost/api/party', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ campaignId: c.id, action: 'setMusicTheme', playerId, theme }) }));
  assert.equal((await update('scifi', 'member')).status, 403);
  assert.equal((await update('scifi')).status, 200);
  assert.equal(c.musicThemeOverride, 'scifi'); assert.equal(c.musicTheme, 'spaceopera');
  assert.equal((await update('invented')).status, 400); assert.equal(c.musicThemeOverride, 'scifi');
  const { CampaignThemeSettings } = require('../src/components/CampaignThemeSettings.tsx');
  const html = renderToStaticMarkup(React.createElement(CampaignThemeSettings, { campaign: c, onChange: async () => {} }));
  assert.match(html, /value="scifi" selected=""/); assert.match(html, /Automatic · spaceopera/);
  assert.equal((await update('')).status, 200); assert.equal(c.musicThemeOverride, undefined); assert.equal(c.musicTheme, 'spaceopera');
});
