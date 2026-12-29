const assert = require('node:assert/strict');
const { test } = require('node:test');
const { isSideNotification, notificationTitle, supersedesNotice } = require('../src/lib/campaign/notifications.ts');

test('group returns supersede stale disconnect notices only for the affected players', () => {
  const before = { type: 'system', speaker: 'SYSTEM', content: 'A, B disconnected from the table.', about: ['a', 'b'] };
  const after = { ...before, content: 'A, B reconnected to the table.' };
  assert.equal(notificationTitle(before), 'Players away');
  assert.equal(notificationTitle(after), 'Players returned');
  assert.ok(supersedesNotice(after, before));
  assert.ok(!supersedesNotice(after, { ...before, about: ['c'] }));
  assert.ok(!supersedesNotice(after, { ...before, speaker: 'DM Error' }));
});

test('presence and backdrop events stay out of story playback while narrative scenes remain', () => {
  for (const content of ['Rook slips from the weave — disconnected.', 'Rook returns to the table.', 'The host reset a stalled turn — the table is unstuck.']) {
    assert.equal(isSideNotification({ type: 'system', speaker: 'SYSTEM', content }), true);
  }
  assert.equal(notificationTitle({ type: 'system', content: 'Rook returns to the table.' }), 'Player returned');
  assert.equal(isSideNotification({ type: 'scene', speaker: 'Scene', content: 'The TV scene background shifts.' }), true);
  assert.equal(isSideNotification({ type: 'scene', speaker: 'Narrator', content: 'The harbor at midnight.' }), false);
  assert.equal(isSideNotification({ type: 'system', speaker: 'Host', content: 'A quiet chamber.' }), false);
  assert.equal(isSideNotification({ type: 'dialogue', speaker: 'Rook', content: 'I disconnected the wire.' }), false);
});
