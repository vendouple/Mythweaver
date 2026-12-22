const assert = require('node:assert/strict');
const { test } = require('node:test');
const { isSideNotification, notificationTitle } = require('../src/lib/campaign/notifications.ts');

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
