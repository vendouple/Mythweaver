const assert = require('node:assert/strict');
const { test } = require('node:test');
const { normalizeDirection, reconcileBackdropRequest } = require('../src/lib/campaign/direction.ts');

test('direction validates asset identities, finite intensities and required new-image prompts', () => {
  const c = { images: [{ id: 'platform', url: '/platform.png' }], currentImageUrl: '/platform.png' };
  assert.deepEqual(normalizeDirection({ backdrop: { mode: 'reuse', backgroundId: 'invented' }, music: { mood: 'invented' } }, c), {});
  assert.equal(normalizeDirection({ backdrop: { mode: 'new', prompt: ' ' } }, c).backdrop, undefined);
  assert.deepEqual(normalizeDirection({ backdrop: { mode: 'reuse', backgroundId: 'platform' }, music: { mood: 'dread', intensity: Infinity } }, c), {
    backdrop: { mode: 'reuse', backgroundId: 'platform' }, music: { mood: 'dread', changeTrack: false }
  });
});

test('narrator image tools bind to the final scene, while later physical changes supersede the request', () => {
  const c = { currentScene: 'Lower gallery', sceneDescription: 'Iron shaft.', focusedLocationId: 'gallery',
    backdropRequest: { id: 'job', turnId: 'turn-one', scene: 'Platform', status: 'pending' } };
  reconcileBackdropRequest(c, 'turn-one'); assert.equal(c.backdropRequest.scene, 'Lower gallery'); assert.equal(c.backdropRequest.status, 'pending');
  assert.equal(c.backdropRequest.description, 'Iron shaft.');
  reconcileBackdropRequest(c, 'turn-two'); assert.equal(c.backdropRequest.status, 'pending');
  c.currentScene = 'Deep Works Threshold'; reconcileBackdropRequest(c, 'turn-three'); assert.equal(c.backdropRequest.status, 'superseded');
});
