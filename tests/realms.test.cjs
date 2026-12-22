const assert = require("node:assert/strict");
const { test } = require("node:test");
const { Vector2 } = require("three");
const { buildRealm } = require("../src/components/three/realmGeometry.ts");
const { realmStage } = require("../src/components/three/realmStage.ts");
const { createTracker } = require("../src/components/three/sceneKit.ts");
const { THEME_KEYS } = require("../src/components/three/themeVisuals.ts");

test("each world builds finite, instanced geometry and releases its GPU resources", () => {
  for (const key of THEME_KEYS) {
    const island = buildRealm(key);
    const meshes = island.group.children;
    assert.ok(meshes.length > 0);
    let released = 0;
    for (const mesh of meshes) {
      assert.ok(mesh.isInstancedMesh, key);
      assert.equal(mesh.geometry.attributes.motion.count, mesh.count, key);
      assert.ok(mesh.instanceMatrix.array.every(Number.isFinite), key);
      assert.ok(mesh.geometry.attributes.motion.array.every(Number.isFinite), key);
      mesh.addEventListener("dispose", () => released++);
    }
    island.dispose();
    assert.equal(released, meshes.length);
  }
});

function stageHarness(reduced, intro) {
  let land, target, t = 0;
  const tracker = createTracker();
  const renderer = {
    setRenderTarget(next) { target = next; },
    clear() {},
    clearDepth() {},
    render(scene) {
      if (scene.children[0]?.isGroup && !target) land = scene;
    }
  };
  const stage = realmStage(renderer, tracker, "none", reduced, intro);
  stage.resize(1440, 810);
  function frames(world, count = 1, frame = {}) {
    for (let i = 0; i < count; i++) {
      stage.draw(t += .05, reduced ? 0 : .05, { world, forge: 1, ...frame }, .7, .25, new Vector2());
    }
    assert.equal(target, null);
    assert.equal(land.scale.y, 1);
    assert.equal(land.position.y, 0);
    return [...land.children];
  }
  return { frames, dispose() { stage.dispose(); tracker.dispose(); } };
}

test("a rapid reversal keeps the original island and retires the interrupted worlds", () => {
  const { frames, dispose } = stageHarness(false, true);
  const [home] = frames("none", 60);
  const born = home.children[0].material.uniforms.born;
  assert.equal(born.value, 1);
  const [, next] = frames("gothic", 10);
  assert.ok(born.value < 1 && born.value > 0);
  assert.ok(next.visible);
  let released = false;
  next.children[0].addEventListener("dispose", () => { released = true; });
  frames("pirate", 2);
  const after = frames("none", 60);
  assert.equal(after.length, 1);
  assert.equal(after[0], home);
  assert.equal(born.value, 1);
  assert.ok(released);
  dispose();
});

test("reduced motion changes immediately and a rewind restores the lost world", () => {
  const { frames, dispose } = stageHarness(true, true);
  frames("none");
  const next = frames("fantasy");
  assert.equal(next.length, 1);
  assert.equal(next[0].children[0].material.uniforms.born.value, 1);
  assert.equal(frames("fantasy", 1, { fall: 1 })[0].visible, false);
  assert.equal(frames("fantasy", 1, { fall: 1, divided: true })[0].visible, true);
  assert.equal(frames("fantasy", 1, { forge: 0 })[0].visible, false);
  assert.equal(frames("fantasy")[0].visible, true);
  dispose();
});
