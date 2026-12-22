const assert = require("node:assert/strict");
const { test } = require("node:test");
const { FACES, GENRES, genreOfFace } = require("../src/components/three/forge/genres.ts");
const { TILE } = require("../src/components/three/forge/studio.ts");
const { outskirts, survey } = require("../src/components/three/forge/terrain.ts");
const { hashString } = require("../src/components/three/forge/util.ts");

const THEMES = [...FACES, "none"];
const seedOf = (theme, code) => hashString(theme + code);
/** Bounds of a mesh, after checking that every number in it is real. */
const bounds = (geometry, name) => {
  assert.ok(geometry.attributes.position.count > 0, name + " is empty");
  assert.ok(geometry.attributes.position.array.every(Number.isFinite), name + " has a broken point");
  geometry.computeBoundingBox();
  return geometry.boundingBox;
};

test("every genre has a face on the menu's die, and 20 belongs to all of them", () => {
  assert.ok(FACES.length < 20);
  assert.deepEqual(FACES.map((_, i) => genreOfFace(i + 1)), Object.keys(GENRES));
  assert.equal(genreOfFace(20), "none");
});

test("the die builds 37 plots, row by row towards the viewer", () => {
  for (const theme of THEMES) {
    const { plots } = survey(theme, seedOf(theme, "TEST42"));
    assert.equal(plots.length, 37, theme);
    assert.equal(new Set(plots.map((p) => p.x.toFixed(2) + p.z.toFixed(2))).size, 37, theme);
    // Each plot touches the last one or starts the next row.
    for (let i = 1; i < plots.length; i++) {
      assert.ok(plots[i].z >= plots[i - 1].z - 1e-6, theme);
      assert.ok(Math.hypot(plots[i].x - plots[i - 1].x, plots[i].z - plots[i - 1].z) < TILE * 1.01, theme);
    }
  }
});

test("every genre has sound land, a landmark and something beyond the hills", () => {
  for (const theme of THEMES) {
    const seed = seedOf(theme, "QX7K2M"), country = survey(theme, seed), kinds = new Map(country.plots.map((p) => [p.kind, p]));
    for (const [kind, plot] of kinds) {
      const box = bounds(country.land(plot), theme + " " + kind);
      assert.ok(Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z) < TILE * 1.2, theme + " " + kind + " spills over its neighbours");
      assert.ok(box.max.y < 2.6, theme + " " + kind + " is too tall");
      assert.ok(Number.isFinite(country.floor(plot)));
    }
    const top = bounds(country.landmark(), theme + " landmark").max.y;
    assert.ok(top > 0.3 && top < 3, theme + " landmark stands " + top);
    for (const grove of outskirts(theme, seed)) bounds(grove, theme + " outskirts");
  }
});

test("a join code always makes the same country, and another code a different one", () => {
  const shape = (code) => {
    const country = survey("fantasy", seedOf("fantasy", code));
    return Array.from(country.land(country.plots[0]).attributes.position.array);
  };
  const first = shape("TEST42");
  assert.deepEqual(shape("TEST42"), first);
  assert.notDeepEqual(shape("AB12CD"), first);
});
