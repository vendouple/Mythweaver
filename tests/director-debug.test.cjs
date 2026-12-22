const assert = require('node:assert/strict');
const { test } = require('node:test');
const activity = require('../src/lib/aqua/directorActivity.ts');
const { dmProgress } = require('../src/lib/aqua/progress.ts');
const store = require('../src/lib/campaign/store.ts');
const { GET } = require('../src/app/api/director-debug/route.ts');

 test('live activity isolates campaigns, unsubscribes, and cannot break a model turn', () => {
  const first = [], second = [];
  const stopFirst = activity.subscribeDirectorActivity('one', value => first.push(value));
  const stopSecond = activity.subscribeDirectorActivity('two', value => second.push(value));
  const stopBroken = activity.subscribeDirectorActivity('one', () => { throw new Error('viewer disconnected'); });
  activity.publishDirectorActivity('one', 'TOOLS', 'Done');
  assert.equal(first.length, 1); assert.equal(second.length, 0);
  assert.equal(first[0].message, 'Done'); assert.ok(Number.isFinite(first[0].at));
  stopFirst(); activity.publishDirectorActivity('one', 'TOOLS', 'Not delivered');
  assert.equal(first.length, 1);
  stopFirst(); stopSecond(); stopBroken();
});

test('live progress redacts credentials and works when console progress is disabled', t => {
  const previous = process.env.DM_PROGRESS_LOGS; process.env.DM_PROGRESS_LOGS = 'false';
  t.after(() => { previous === undefined ? delete process.env.DM_PROGRESS_LOGS : process.env.DM_PROGRESS_LOGS = previous; });
  const entries = []; const stop = activity.subscribeDirectorActivity('redaction', value => entries.push(value)); t.after(stop);
  dmProgress('redaction', 'TOOLS', 'Bearer abcdefghijklmnop https://example.test/path?api_key=abcdefghijk\n' + 'x'.repeat(600));
  assert.equal(entries.length, 1);
  assert.doesNotMatch(entries[0].message, /abcdefghijklmnop|abcdefghijk|api_key|[\r\n]/);
  assert.ok(entries[0].message.length < 400);
});

test('debug stream rejects non-hosts before reading campaign state', async t => {
  let reads = 0;
  t.mock.method(store, 'isHostSessionToken', () => false);
  t.mock.method(store, 'getCampaign', async () => { reads++; return {}; });
  assert.equal((await GET(new Request('http://localhost/api/director-debug?campaignId=one'))).status, 403);
  assert.equal((await GET(new Request('http://localhost/api/director-debug?campaignId=one&hostToken=bad'))).status, 403);
  assert.equal(reads, 0);
});

test('host SSE delivers live tool progress without taking the turn lock and stops on abort', async t => {
  t.mock.method(store, 'isHostSessionToken', (_id, token) => token === 'host');
  t.mock.method(store, 'getCampaign', async () => ({ dmStatus: 'Waiting for model.' }));
  t.mock.method(store, 'getCampaignLock', () => { throw new Error('Must not wait on active turn'); });
  const controller = new AbortController(); t.after(() => controller.abort());
  const response = await GET(new Request('http://localhost/api/director-debug?campaignId=stream&hostToken=host', { signal: controller.signal }));
  assert.equal(response.status, 200); assert.equal(response.headers.get('Content-Type'), 'text/event-stream');
  assert.match(response.headers.get('Cache-Control'), /no-store/);
  const reader = response.body.getReader();
  const first = new TextDecoder().decode((await reader.read()).value);
  assert.match(first, /event: activity/); assert.match(first, /Waiting for model/);
  activity.publishDirectorActivity('other-campaign', 'TOOLS', 'Must not leak');
  dmProgress('stream', 'TOOL RESULT', 'roll_dice: completed in 0.01s.');
  const next = new TextDecoder().decode((await reader.read()).value);
  assert.match(next, /roll_dice/); assert.doesNotMatch(next, /Must not leak/);
  controller.abort(); assert.equal((await reader.read()).done, true);
  activity.publishDirectorActivity('stream', 'TOOLS', 'No remaining viewer');
});

test('closing the debug viewer cancels its stream cleanly', async t => {
  t.mock.method(store, 'isHostSessionToken', () => true);
  t.mock.method(store, 'getCampaign', async () => ({}));
  const response = await GET(new Request('http://localhost/api/director-debug?campaignId=cancel&hostToken=host'));
  const reader = response.body.getReader(); await reader.read(); await reader.cancel();
  assert.equal((await reader.read()).done, true);
  assert.doesNotThrow(() => activity.publishDirectorActivity('cancel', 'TOOLS', 'Done'));
});
