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
| `play.ts` | Behind a game in progress: the campaign's country, or the painting brought to life |
| `painting.ts` | A generated picture drawn as a scene: its own lamps and fires, depth, the camera's drift and the way from one picture to the next |
| `acts.ts` | The storyteller's effects: what each does to light, picture and air over time |
| `climate.ts` | What each mood does to light, sky, weather and camera, and how bursts of weather rise and pass |
| `weather.ts` | Rain, snow, ash, embers, each genre's own drift, lightning, light shafts and mist |
| `country.ts` | The finished country merged into two meshes, and the land beyond it |
| `still.ts` | One picture of a campaign's country, for screens that should not keep drawing |
| `util.ts` | Small helpers |

`FateScene.tsx` puts a scene on a page, `OutroTheater.tsx` runs the ending and `DiceTheater.tsx` runs a roll in play. `StageWorld.tsx` is the scenery behind a game. `StillCountry.tsx` is the backdrop for phones and waiting screens.

**Fair rolls.** The server decides the number. The throw is simulated without looking at it, then the die is turned by one of its own symmetries so that number is the one that lands up. `tests/dice.test.cjs` checks this for every die.

**Graphics.** WebGPU, falling back to WebGL 2 on its own. Resolution is capped near full HD and drops further if frames run slow. If no graphics are available, the page backdrop stays and rolls still show their number. With reduced motion every scene is a still picture of where things stand.

**Adding a genre.** Add an entry to `GENRES` in `genres.ts` with its light, ground, landmark, house and plants, and if it needs them a mountain top in `PEAKS` and a lake colour in `LAKES`. The country is made from those. The menu has one face per genre and three to spare, so an eighteenth takes over the sea's face. `tests/world.test.cjs` builds land for every genre.

## Trying it

Open **Debug** at `/?debug=1`. Choose a world theme and seed, then use **Hide** for a clear stage or **Stop preview** to return to the sample table. WebGL 2 and reduced motion apply inside the preview.

| Panel | What to try |
| --- | --- |
| Scenes | Run the intro or hold its progress at 50%. Compare the bare lobby with the party lobby. Simulate a slow storyteller finishing partway through the loading bar. |
| World | Choose pirate, boss and rain. Compare all moods or themes, then play weather over a painted backdrop. |
| Stage | Try a split party, a fight, effects or individual story beats. Open the Tome to inspect entries. |
| Dice | Try `2d6` with results `3, 5` or a d20 with advantage. Toggle NPC, compact layout or looping. |
| Audio | Audition scores, cues and environmental loops. |
| Finale | Play a sample ending or read a saved finale. Use the arrow keys to step, Home to replay and End to finish. |

Development builds also expose `__fateStep(seconds, { progress })`, `__loomTick(seconds)`, `__diceAt(seconds)` and `__stageStep(seconds)` when the matching preview is mounted.

## Behind a game

Generated pictures are the stage. The 3D country stands in until the first one arrives, or when pictures are switched off.

**The living painting.** The picture is drawn by the same renderer as everything else, so effects happen inside it. Its bright spots become lamps and fires that flicker, dim and die. Rain, snow and ash take its colours. The storyteller says whether a scene is indoors, outdoors, underground or underwater, so it does not rain in a room.

**Depth.** `src/lib/server/depth.ts` works out what is near and far, once per picture, on the computer that runs the game. It uses Depth Anything V2 Small through `onnxruntime-node`, and saves the result beside the picture. The 27 MB model is downloaded on first use and stays out of git. Both packages are optional: without them, or if the model cannot be fetched, the picture works without depth.

**Effects** start in one of three ways: from what happened (`campaign/cues.ts` turns hits, healing, natural 20s and falls into effects), from a mark the storyteller puts inside a sentence, or from its `trigger_effect` tool. `campaign/stageCatalog.ts` lists every effect with its limits. Flashes stay under three a second, and "Fewer flashes" in the sound panel softens them further.

**Phones and waiting screens** never keep a scene running. They show `public/art/table.webp`, and in the lobby one picture of the campaign's own country, painted once by `still.ts`.

**Decided**

- No die in play, and worlds never cycle.
- A calm scene has the genre's own light. Moods change the light, sky, weather and camera, never the land.
- Birds, ships and chimney smoke were taken out when the country became a stand-in. They are in the commit "Add a living country and weather for games in progress".

## Still on the old system

Nothing. `CosmosCanvas.tsx`, `StageAtmosphere.tsx`, `themeEnvironments.ts`, `themeLayers.ts` and `themeProps.ts` are gone, and `themeVisuals.ts` keeps only each genre's name, dice colours and words.

One tidy-up is left: `realm.ts` has its own copy of what `dress` and `surround` in `country.ts` do.

**Known faults**

- Pictures from `still.ts` keep the reflections of the genre's own light in every mood, because `createWorld` only refreshes them when it draws to the screen. The lobby only asks for a calm one.
- Once, on the first load after a compile, the country was drawn 1.5 times too large. It has not happened again, and the cause is not known.
