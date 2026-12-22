# Worldforge replan

22 December 2026. This is a plan; no app code has changed. It replaces the build plan in [WEBGPU_ART_DIRECTION.md](WEBGPU_ART_DIRECTION.md) and keeps its best idea, that the die makes the world.

## What changes

1. **The die is the maker.** Worlds appear only because the die struck, rolled or drew them. The ending uses the same world and the same die.
2. **The main menu becomes one mashup world.** All 17 genres are built into a single place. The arrows, dropdown and auto-play reel go away.
3. **The dice get new physics**, shared by the menu, the ending and gameplay rolls.
4. **The scenery is rebuilt** with modelled kits, real materials and real lighting, all on WebGPU.
5. **Old scenes are deprecated first and deleted later**, once their replacement is accepted.

## What is there today

Checked in the code and in the running app.

### Rendering

| Screen | Renderer | File |
| --- | --- | --- |
| Menu, lobby, weave, ending | WebGPU | `atlasStage.ts`, `engravedCity.ts` |
| Gameplay dice | WebGL | `DiceTheater.tsx` |
| Weather over gameplay | WebGL | `StageAtmosphere.tsx` |
| Phones, loading and takeover screens | WebGL | `CosmosCanvas.tsx` |
| Fallback if WebGPU setup fails, and `?legacy=1` | WebGL | `legacyStage` in `FateScene.tsx` |

So WebGPU covers the cinematic screens only. A normal game still runs on the older renderer.

### Why the scenery looks old

- All world geometry shares **one basic material with one 256 px texture**.
- There are **no shadows, reflections from the sky, normal maps, tone mapping or post-processing** in the WebGPU scene.
- Buildings and rocks are stretched boxes, cones, cylinders and 12-sided lumps.
- **Every genre uses the same shot**: two banks, a bridge and a die in the middle, recoloured. Western and Cyberpunk have the same layout.
- Worlds are seeded by genre name. Two fantasy campaigns get an identical world.

WebGPU is not the limit here. The scene barely uses it.

### Why the dice feel wrong

I ran 400 throws through the current code.

| Measured | Today (median) |
| --- | --- |
| Total rotation per throw | 0.78 of a turn |
| Rotation after first touching the table | 0.32 of a turn |
| Bounce height | 0.24 of the die's radius |
| Playback speed against the simulation | 0.71×, ranging from 0.44× to 1.32× |

The causes:

- **Heavy drag.** Damping of 0.72 and 1.65 makes the die move as if through syrup.
- **Wrong scale.** Gravity is 34 for a die of radius 1. That matches a real die about 58 cm wide, so it floats.
- **Stretched playback.** Every throw is resampled to 2.0 s (2.1 s in gameplay), so gravity looks different on each roll.
- **Sharp collision shape.** The visible die has bevelled edges and the physics die does not.
- **No tray.** Nothing stops or redirects the die, so throws are kept weak.
- **Sounds follow the bounce count** more than the force of the hit.
- **d4, d8, d10 and d12 are drawn as cubes**, and every die except the d20 uses a scripted bounce with no physics.

The good part stays: a server result is matched by rotating the die's symmetry before playback, so the number is always honest.

## The story: one die, one world, three acts

**Rule for every scene:** nothing appears, moves or falls unless the die caused it.

### Act 1. Main menu: the Confluence

One continuous place where every genre has grown into its neighbour. The genres are paired into **hybrid landmarks**, so it reads as one impossible city instead of 17 tiles.

| Depth | Hybrid | Genres |
| --- | --- | --- |
| Near | A galleon moored at a lantern pier under a pagoda roof | Pirate, East Asian |
| Near | A wet back street with a detective's office, a glowing bakery window and a fire escape that climbs into runes | Noir, cozy, urban fantasy |
| Middle | A ruined cathedral with neon and cables climbing its buttresses | Gothic, cyberpunk |
| Middle | A frontier steam train crossing a brass foundry viaduct | Western, steampunk |
| Middle | A jungle ziggurat with a crystal castle grown from its summit | Pulp, fantasy |
| Far | A dead forest swallowing a collapsed motorway | Horror, post-apocalypse |
| Far | A modern skyline with a signal beam on the clouds | Modern, superhero |
| Sky | An orbital ring with a capital ship passing behind it | Sci-fi, space opera |

```text
                 orbital ring + capital ship
      skyline + signal beam          dead forest + motorway
              ziggurat + crystal castle
   [ menu text ]      cathedral + neon     ( D20 )
   [ quiet,    ]    brass viaduct ===== train =====>
   [ dark side ]       wet street + bakery
                          lantern pier + galleon
   ~~~~~~~~~~~~~~~~~~~~~ dark water ~~~~~~~~~~~~~~~~~~~~~
```

What keeps it from becoming a mess:

- One sun, one sky, one fog and one water surface. Genres differ by shape, material and small local lights.
- Three landmarks dominate: cathedral, viaduct, ziggurat. The rest support them.
- The left third stays dark and calm behind the menu.
- It must still read as one place in a black-and-white thumbnail.

**Rolling on the menu** no longer changes the scene. The number picks who answers:

- **1–17:** that genre's part of the city wakes. The train leaves, the galleon fires, the bell rings.
- **18:** eclipse. **19:** meteor shower. These exist today.
- **20:** the whole city answers at once.

This keeps the current number-to-genre table. Picking a genre still happens where it matters, in campaign setup.

### Act 2. Creating a campaign: the die builds the world

The die throws onto bare dark stone. Each real impact becomes a building event.

| Progress | The die | The world |
| --- | --- | --- |
| Lobby | Rests on the stone and ticks when a player joins | One foundation light per player, in their seat colour |
| 0–20% | Hard strikes | Stone cracks, land rises along the cracks |
| 20–55% | Rolls and draws a line of light | Structures assemble along the line |
| 55–85% | Lifts into the sky | Windows, water, weather and people arrive |
| 85–100% | Turns to its final face | The last landmark locks into place |

It runs on the existing `useWeaveProgress` value. A slow load holds on living detail and never fakes completion. The world is seeded by **campaign ID**, so each campaign gets its own.

### Act 3. The ending: the outcome decides the world's fate

Same world, seed and camera as the creation scene. The existing `ending.kind` picks the version. It is never random.

| Outcome | The die | The world |
| --- | --- | --- |
| Victory | Lands on 20, rises and becomes the sun | Lights spread outward and it no longer needs the die |
| Defeat | Lands on 1 and cracks | **The world goes down.** The original cracks reopen, districts sink in reverse build order and the water closes over |
| Bittersweet | Lands on 11 and splits | One half sinks, the other stays lit |
| Escape | Rolls out of frame | It shrinks behind the party until it fits inside one face |
| Stalemate | Balances on a corner | It stops halfway through falling |
| Cliffhanger | Still spinning | The ground starts to open, then cut to black |

The player's name, deed and epitaph passages stay as they are.

## Dice physics

I tested settings in a throwaway simulation, 600 throws each.

| | Current settings | Proposed starting point |
| --- | --- | --- |
| Gravity (radius 1) | 34 | 140 |
| Drag, linear / spin | 0.72 / 1.65 | 0 / 0.15 |
| Launch speed / spin | about 2 / 9 | about 14 / 26 |
| Bounce / friction | 0.31 / 0.74 | 0.55 / 0.35 |
| Collision shape | Sharp | Rounded, matching the visible bevel |
| Tray walls | None | Yes |
| Step rate | 120 Hz | 240 Hz |
| **Total rotation** | 0.72 turns | **1.85 turns** |
| **Rotation after first contact** | 0.28 turns | **1.27 turns** |
| **Bounce height** | 0.22 | **0.68** |
| **Travel** | 1.6 | **9.0** |
| Tilted landings to re-throw | 0.3% | 0.7% |

A proposed throw lasts about 1.1 s in the simulation. These are starting values to tune by eye.

Build rules:

1. **Play in real time.** No stretching. Gameplay waits for the throw to finish, with a time cap.
2. **Choose good throws.** Simulate a batch in a worker, about 2 ms each here. Pick one with a clear tumble and a late wobble that stays in frame. The picker never sees the number, so it cannot bias a result.
3. **Real contacts drive everything.** Rapier's contact force events set sound volume, sparks, dust, camera shake and which part of the world reacts.
4. **You can hold it.** Drag lifts the die, it swings with your hand, and release speed sets the throw.
5. **Same throw on every screen.** The roll ID seeds the throw, so the TV and phones match. Rapier ships a deterministic build for this.
6. **Correct dice.** Real d4, d6, d8, d10 and d12 shapes, all on the same physics.
7. **Same honesty.** Server numbers, advantage and critical rules do not change.

The look changes too: bevelled volcanic glass, numbers cut into the surface, gold inlay that catches light, a real shadow and a real reflection. Gameplay rolls move to a lower camera, because today's near top-down view flattens the die.

## Scenery

### How it gets built

**Recommended: model kits in Blender, assemble them in code.** Code-only shapes are the main reason the current scenes look dated.

- Each genre gets one hero landmark, 6–10 building parts, one ground set and a few props.
- Materials use CC0 textures from Poly Haven, which allows commercial use.
- Export as compressed glTF. Code handles layout, seeding, weather and animation.
- Each part stores its **build order, pivot and support**. One GPU shader plays creation forward and collapse backward from the same data.

The old plan banned outside textures and models. This plan drops that rule.

### What each scene must have

- Physical materials lit by the actual sky, with sun shadows
- Contact shading, height fog and light shafts from the die
- Water that reflects the real scene
- Filmic tone mapping, with bloom only on true light sources
- Its own layout, camera height and horizon for every genre
- Signs of life: people, smoke, birds, traffic, boats

### Quality tiers

| Tier | For | Differences |
| --- | --- | --- |
| High | WebGPU on a strong GPU | Everything, with half-resolution light shafts |
| Medium | WebGPU on integrated graphics, such as this PC's Intel Arc B390 | Lower-resolution effects, fewer props |
| Low | WebGL 2 fallback, phones, TVs | Baked shading, simple fog, no GPU-only effects |

Budgets to start from, per world: 25 MB download, 1.5 million triangles and 250 draw calls. Target 60 fps at 1080p on this PC and a steady 30 fps on Low. I have not measured a trustworthy baseline yet, so phase 0 does that.

**A TV on `http://192.168…` cannot use WebGPU.** Browsers only allow it on HTTPS or localhost. That screen gets the Low tier unless it opens the game through an HTTPS address, such as your Cloudflare tunnel.

## Code structure

```text
src/components/three/forge/
  stage.ts        renderer, quality tier, camera, effects, cleanup
  die/            mesh, faces, physics worker, throw player
  world/          kit loader, layouts, build and collapse shader
  air/            sky, fog, weather, water
  acts/           menu, lobby, weave, ending
```

- Keep the `FateFrame` interface and the credits clock, so screens can switch over one at a time.
- `DiceTheater` uses the same die module as the menu and ending.
- **Upgrade three.js from r184 to r188 before building scenes.** r185–r188 change ambient occlusion, reflections, transparency and ambient light, so building on r184 means tuning everything twice. r188 came out on 21 December, so pin the exact version and use r187 if it misbehaves.
- Upgrade Rapier from 0.12 separately. Everything proposed here except the deterministic build already works in 0.12.

## Cleanup and deprecation

> **Commit first.** Nine of the current 3D files, including the whole WebGPU stage and the new dice, have never been committed. Deleting them now would be permanent.

About 11,000 lines can go in total.

| Wave | When | Files | Lines |
| --- | --- | --- | --- |
| A. Dead now | Phase 0 | `worldSignature.ts` (nothing imports it). `WorldForge.tsx`, `landmarks.ts`, `worldBackdrop.ts` and the island parts of `forgeWorld.ts` (only the debug "Original island" button uses them). `lib/client/tts.ts` | ~3,500 |
| B. Replaced by the new stage | After phase 4 | `legacyStage`, the rest of `forgeWorld.ts`, all five `realm*.ts` files, `engravedCity.ts`, `atlasStage.ts`, `?legacy=1` | ~2,900 |
| C. Still live in games | After phase 5 | `themeEnvironments.ts`, `themeProps.ts`, `CosmosCanvas.tsx`, `StageAtmosphere.tsx`, `themeLayers.ts` | ~4,600 |

Also:

- Mark waves B and C `@deprecated` in phase 0, so nothing new gets built on them.
- `tests/realms.test.cjs` only tests wave B code. Replace it with tests for the new stage.
- `lib/aqua/decisions.ts` is unused by the app but `tests/decisions.test.cjs` still loads it. Split that test before removing it.
- Eight unused CSS classes can go: `chip-row`, `loot-chip`, `npc-fields`, `lobby-tools`, `beta-tag`, `portal-voice-fields`, `portal-card`, `brand-title`.
- When the legacy fallback goes, a still image takes its place if graphics setup fails completely.

**The 17 genre names stay.** Saved campaigns, music and UI skins use them. Only their old 3D scenes are deprecated.

## Phases

Each phase ends with something you can open and judge.

| Phase | Work | Done when |
| --- | --- | --- |
| 0. Safe ground | Commit, delete wave A, mark B and C deprecated, upgrade three.js, record frame times | Tests pass and the app looks the same |
| 1. The die | New mesh, physics, tray, drag-to-throw, contact sounds. Use it in gameplay rolls too | You throw it 20 times and it feels heavy every time. All 20 faces and advantage rolls are correct |
| 2. One corner of the menu | Cathedral and neon hybrid, water, sky and full lighting at final quality | It looks right with glow and particles turned off, and holds frame rate. **Go or no-go on the art style** |
| 3. The full mashup menu | The other seven hybrids, roll reactions, remove arrows, dropdown and reel | All genres can be spotted and it still reads as one place |
| 4. Creation and endings | Build and collapse shader, two campaign genres first, all six endings | Building a world and then losing it plays as one story |
| 5. All genres and gameplay | The remaining 15 genres, new weather layer, phone backgrounds | No screen uses the old renderer |
| 6. Final cleanup | Delete waves B and C | One 3D stack is left and tests pass |

Phase 2 is the important gate. If one corner does not look far better than today, the art approach changes before seven more hybrids and 17 worlds get built on it.

## Risks

- **Size.** Seventeen genre kits is the biggest cost. Kits made for the menu hybrids are reused in campaign worlds.
- **Mashup clutter.** Handled by three dominant landmarks and one shared light. Judged in phase 3 with a thumbnail test.
- **Integrated graphics.** Light shafts, contact shading and reflections add up. Each effect gets measured alone before it is kept.
- **Load time.** The menu shows a sharp first view, then streams far detail.

## Sources

- [three.js migration guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide), r184 to r188 changes
- [three.js WebGPURenderer manual](https://threejs.org/manual/pages/webgpurenderer.html), WebGL 2 fallback and what must be ported
- [Rapier JavaScript changelog](https://github.com/dimforge/rapier.js/blob/master/CHANGELOG.md), stability work and deterministic builds
- [MDN: Navigator.gpu](https://developer.mozilla.org/docs/Web/API/Navigator/gpu), secure context requirement
- [Poly Haven license](https://polyhaven.com/license), CC0 and commercial use
- [dice-box-threejs](https://github.com/3d-dice/dice-box-threejs), prior example of throws that land on a set number
