# The die builds the world

What was built in December 2026, how the pieces fit, and what is left. It replaces the canyon, bridge and world-reel scenes described in [WEBGPU_ART_DIRECTION.md](WEBGPU_ART_DIRECTION.md) and [MYTHWEAVER_CINEMATICS.md](MYTHWEAVER_CINEMATICS.md).

## The idea

A D20 lives on a table of bare stone tiles, and everything in a story is made by it. On the main menu it carries all the worlds at once. For a campaign it goes to work: it strikes the stone, land wells up under the blow, and houses, trees and towers fly out of the die and settle into place.

| Screen | What happens |
| --- | --- |
| Main menu | One die carries all 17 genres at once, plus the sea on 18, fire on 19 and a golden crown on 20. Nothing cycles. Clicking the die throws it again and names the face that lands up. |
| Lobby | The die waits over the table. For each hero who joins it strikes once, a plot of land rises and their pawn drops onto it. |
| Creation | The die falls out of the dark onto bare stone and leaps from tile to tile, building a country of 37 plots as the real progress climbs. The genre's landmark comes last, and daylight with it. |
| Ending | The same country meets the outcome: see below. |
| Dice in play | D4 to D20 and percentile dice use the same bodies and physics on a small tray of the same tiles. |

Every campaign has a country of its own. Its join code shapes the mountains, the river and the villages, so the lobby, creation and ending all show the same place.

If the story is ready early, one great blow makes all the land that is left. The game waits for the landmark before it moves on to the stage, for ten seconds at most.

| Ending | What happens to the country |
| --- | --- |
| Victory | A golden dawn, and life runs out over the bare stone to the horizon |
| Defeat | It dies from the edges in, the tiles give way and it falls into the fire. The die goes last |
| Bittersweet | One half is lost to the pit, the other sees the dawn |
| Escape | It burns out and breaks up while the die flies off past the viewer |
| Draw | Snow and ice stop it under the stars, with the windows still lit |
| Cliffhanger | It is torn loose and left hanging over the light below |

## Where things are

Everything is in `src/components/three/forge/`.

| File | Job |
| --- | --- |
| `menu.ts` | The main menu: a die with a world on each face |
| `realm.ts` | Lobby, creation and endings: the die's work, the outcomes, light and camera |
| `terrain.ts` | The country: 37 plots cut from one landscape, its landmark, and what grows beyond it |
| `studio.ts` | What the big scenes share: renderer, sky, lights, stone table, sparks, quality control |
| `genres.ts` | The light, land and buildings for each genre |
| `kit.ts` | Building blocks the genres are made from |
| `surfaces.ts` | Materials, sky, haze, sparks and the hex table |
| `solids.ts`, `dieBody.ts` | Dice shapes, numbering, numerals and meshes |
| `throw.ts` | Physics. A throw is simulated in advance, then played back |
| `hand.ts`, `tray.ts` | Which dice to throw for a roll, and the tray they land on |
| `play.ts` | Behind a game in progress: the campaign's country, or only weather and light over a painting |
| `climate.ts` | What each mood does to light, sky, weather and camera, and how bursts of weather rise and pass |
| `weather.ts` | Rain, snow, ash, embers, each genre's own drift, lightning, light shafts and mist |
| `country.ts` | The finished country merged into two meshes, and the land beyond it |
| `still.ts` | One picture of a campaign's country, for screens that should not keep drawing |
| `util.ts` | Small helpers |

`FateScene.tsx` puts a scene on a page, `OutroTheater.tsx` runs the ending and `DiceTheater.tsx` runs a roll in play. `StageWorld.tsx` is for the scenery behind a game, but only `/envtest` uses it so far.

**Fair rolls.** The server decides the number. The throw is simulated without looking at it, then the die is turned by one of its own symmetries so that number is the one that lands up. `tests/dice.test.cjs` checks this for every die.

**Graphics.** WebGPU, falling back to WebGL 2 on its own. Resolution is capped near full HD and drops further if frames run slow. If no graphics are available, the page backdrop stays and rolls still show their number. With reduced motion every scene is a still picture of where things stand.

**Adding a genre.** Add an entry to `GENRES` in `genres.ts` with its light, ground, landmark, house and plants, and if it needs them a mountain top in `PEAKS` and a lake colour in `LAKES`. The country is made from those. The menu has one face per genre and three to spare, so an eighteenth takes over the sea's face. `tests/world.test.cjs` builds land for every genre.

## Trying it

| Address | Shows |
| --- | --- |
| `/` | The menu. `/?webgl=1` forces WebGL 2 on any of these pages |
| `/weavetest?theme=fantasy&p=.5` | Creation, held at half way. `code=` shows another campaign's country |
| `/weavetest?gather=1&theme=pirate` | The lobby with two heroes |
| `/weavetest?dice=2d6&rolls=3,5` | A roll. Also `mode=advantage`, `npc=1`, `compact=1`, `theme=` |
| `/outrotest?theme=gothic&kind=defeat&clean=1` | An ending. Right and left step through, End skips to the last scene |
| `/envtest?theme=pirate&mood=boss&weather=rain` | The new scenery behind a game. `sheet=moods` or `sheet=genres` shows them all side by side, and `painted=1` plays weather over a painting |

Add `rm=1` to a `/weavetest` address for reduced motion. In development the console also has `__fateStep(seconds, { progress })`, `__loomTick(seconds)` for endings, `__diceAt(seconds)`, and `__stageStep(seconds)` for `/envtest`, which hold a scene at one moment.

## In progress: the scenery behind a game

The game still uses the old scenes here: `CosmosCanvas.tsx`, `StageAtmosphere.tsx`, `themeEnvironments.ts`, `themeLayers.ts` and `themeProps.ts`. They are the last part made by the older model. Their replacement is written and can be seen on `/envtest`, but nothing in the game uses it yet.

**Decided**

- Generated pictures take the world's place on the stage, so the 3D country is only a stand-in for when there is no picture. Weather and light over the picture matter more, and the art and the text have to stay readable.
- No die in play, and worlds never cycle. Nothing is borrowed from the look of the old scenes.
- A calm scene has the genre's own light. Moods change the light, sky, weather and camera, never the land.
- Birds, ships and chimney smoke were taken out when the country became a stand-in. They are in the commit "Add a living country and weather for games in progress".

**Left to do**

1. Look at the weather over a painting (`painted=1`) and tune it. It is written but has never been looked at.
2. Give phones, loading screens and the takeover prompt a backdrop that costs almost nothing to draw. The campaign's current picture would do, or a gradient when there is none. They use `CosmosCanvas` now.
3. Put `StageWorld` in `HostStage.tsx` in place of `StageAtmosphere`, with `painted` set once there is a picture and the join code as `seed`. It has the same `burst` and `clear`. Every effect the storyteller can call today has to keep working. The "Cosmos" button in the stage preview panel needs replacing too.
4. Delete the five old files, their `.cosmos-canvas` and `.atmosphere-canvas` rules in `globals.css`, and whatever then goes unused in `themeVisuals.ts`.
5. Let `realm.ts` use `dress` and `surround` from `country.ts` instead of its own copy.
6. Check genres and moods on WebGPU and with `?webgl=1`, at TV and phone size and with reduced motion. A frame should cost no more than the finished creation scene, which takes about 15 ms at 1932×1086 on Intel integrated graphics.

**Known faults**

- Pictures from `still.ts` keep the reflections of the genre's own light in every mood, because `createWorld` only refreshes them when it draws to the screen.
- Once, on the first load after a compile, the country was drawn 1.5 times too large. It has not happened again, and the cause is not known.
