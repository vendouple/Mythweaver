const assert = require('node:assert/strict');
const { test } = require('node:test');
const { speechRequest, playSpeechAudio } = require('../src/lib/client/speechPlayback.ts');

class FakeAudio extends EventTarget {
  static instances = [];
  currentTime = 0;
  paused = true;
  src = '';
  volume = 0;
  plays = 0;
  constructor() { super(); FakeAudio.instances.push(this); }
  play() { this.paused = false; this.plays++; return Promise.resolve(); }
  pause() { this.paused = true; }
  removeAttribute() { this.src = ''; }
  load() {}
}

test('clip fetch and unfinished response bodies have a total deadline', async t => {
  let signal;
  t.mock.method(global, 'fetch', async (_url, init) => { signal = init.signal; return { ok: true, headers: new Headers(), blob: () => new Promise(() => {}) }; });
  await assert.rejects(speechRequest('/clip', new AbortController().signal, 15), /cancelled/);
  assert.equal(signal.aborted, true);
});

test('skip cancels a pending clip request immediately, even if the provider ignores abort', async t => {
  const stop = new AbortController();
  t.mock.method(global, 'fetch', () => new Promise(() => {}));
  const pending = speechRequest('/clip', stop.signal, 5000);
  stop.abort(); await assert.rejects(pending, /cancelled/);
});

test('speech completion resolves normally and skip settles an audio wait with no ended event', async () => {
  const stop = new AbortController(), audio = new FakeAudio();
  let playing = false;
  const normal = playSpeechAudio(audio, stop.signal, () => { playing = true; });
  await Promise.resolve(); assert.equal(playing, true);
  audio.dispatchEvent(new Event('ended')); await normal; assert.equal(audio.paused, true);
  const second = new FakeAudio(); const pending = playSpeechAudio(second, stop.signal, () => {});
  stop.abort(); await assert.rejects(pending, /cancelled/); assert.equal(second.paused, true);
});

test('stalled playback and a play promise that never settles cannot freeze subtitles', async () => {
  const audio = new FakeAudio(); audio.play = () => new Promise(() => {});
  await assert.rejects(playSpeechAudio(audio, new AbortController().signal, () => {}, { stallMs: 15, maxMs: 100 }), /stalled/);
  assert.equal(audio.paused, true);
});

test('playback errors and autoplay denial resolve to the speech fallback path', async () => {
  const audio = new FakeAudio(); audio.play = () => Promise.reject(new Error('autoplay denied'));
  await assert.rejects(playSpeechAudio(audio, new AbortController().signal, () => {}), /failed/);
});

test('a same-mood music cue advances once, avoids the current song, and retains its theme', async t => {
  const saved = global.Audio; global.Audio = FakeAudio;
  t.after(() => { if (saved === undefined) delete global.Audio; else global.Audio = saved; });
  t.mock.method(global, 'fetch', async () => ({ json: async () => ({ tracks: ['/a.mp3', '/b.mp3'], byContext: { 'dread-steampunk': ['/a.mp3', '/b.mp3'] } }) }));
  const music = require('../src/lib/client/audio.ts'); let state;
  const unsubscribe = music.subscribeBgm(value => { state = { ...value }; });
  t.after(() => { music.bgmStop(); unsubscribe(); });
  const flush = () => new Promise(setImmediate);
  music.bgmSetTheme('steampunk'); music.bgmSetContext('dread'); await flush();
  const first = state.track; assert.equal(state.shelf, 'dread-steampunk');
  music.bgmSetContext('dread', 'scene-one'); await flush();
  const second = state.track; assert.notEqual(first, second); assert.equal(state.context, 'dread');
  const count = FakeAudio.instances.reduce((sum, deck) => sum + deck.plays, 0);
  music.bgmSetContext('dread', 'scene-one'); await flush();
  assert.equal(state.track, second); assert.equal(FakeAudio.instances.reduce((sum, deck) => sum + deck.plays, 0), count);
});
