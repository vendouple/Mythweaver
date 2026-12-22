# Mythweaver cinematics

> **Superseded, December 2026.** The scene described here was removed. See [The die builds the world](WORLDFORGE_REPLAN.md) for what is in the app now.

The menu, lobby, campaign build and credits use the same Three.js stage. It requests WebGPU and falls back to WebGL 2. All scenery, skies and die markings are generated in code. Inspect the scene container’s `data-backend` attribute to see which renderer is running. Use `/?webgl=1` to exercise the compatibility backend or `/?legacy=1` to compare the previous stage.

## Preview locally

| Route | What to try |
| --- | --- |
| `/` | Roll the die, use the world arrows, pick a world by name or start the automatic reel. Open setup and come back during a change. |
| `/weavetest?gather=1&theme=pirate` | Check the join panel and example seats around the moving scene. |
| `/weavetest?theme=fantasy` | Watch the entire weave. Add `&p=.45` to hold the build progress. |
| `/outrotest?theme=gothic&kind=defeat&clean=1` | Watch the sample story. Right and left seek by passage. End skips to the hold and Home replays. |

## Timeline

| Element | Role | Starts | Duration | Motion | Relationship |
| --- | --- | --- | --- | --- | --- |
| Menu actions | Static | First paint | Until selection | None | Available immediately |
| Die | Lead | First frame | Continuous | Turns toward the viewer | Drives the world |
| Engraving and particles | Support | First impact | Through assembly | Trace a path to the bridge | Follow the die and construction |
| Terrain and buildings | Support | World generation | Through 100% | Assemble from the die | Follow campaign progress |
| Title and QR code | Static | During generation | Until ready | Progress line fills | Stable for scanning |
| Last roll | Lead | Strike | Through verdict | World returns and the die rolls | Hands off to the verdict |
| Chronicle and cast | Lead | After title | By text length | Dissolve between passages | Die moves aside and each player lights a star |
| World and die | Lead | Final passage | Through closing line | Resolve the world according to the verdict | Names remain at rest |

Menu actions stay in place for repeated input. The title and QR code need stable viewing positions. Reduced motion uses composed stills and timed text changes.

## How the transitions work

`castStone.ts` makes a single numbered D20 mesh and simulates the throw at 120 Hz in Rapier. A free menu throw reads the upward face. Faces 1–17 select the ordered worlds in `engravedCity.ts`, 18 dims the sky, 19 adds streaks and 20 returns to the Confluence. Authored and server rolls apply a fixed rotational symmetry to the complete trajectory before playback. Gameplay uses the existing WebGL dice overlay and keeps the server total separate from the natural face.

`engravedCity.ts` builds the banks, bridge courses, illuminated windows and landmarks in batches. `atlasStage.ts` controls the camera, contact cues, weather and the water reflection using Three.js shading language. A switch retains the outgoing render in a texture while the next district comes into view. The stage releases the old geometry during the handoff. The main menu sound switch controls the score and cinematic cues.

The ending uses the same geometry and a separate clock. Victory transfers the light to the surviving city. Defeat draws the world back into the die. Bittersweet keeps one shore, escape recedes into the distance, a draw freezes the scene, and a cliffhanger splits it. The D20 face signals the verdict and does not replace a roll in the campaign record.

`end_campaign` can supply a party-wide `legacy` and a `deed` for each cast member alongside the existing fate, title and stats. Use established public events. The credit sequence skips missing passages and can draw on the last public action or player roll when an older campaign lacks personal details.

## Feel check

Scrub the last tenth of the weave and the second half of the defeat finale. Check the direction of the pieces against the die and whether the last line gets enough quiet space. Try Back, Skip, Replay and rapid changes of world during the roll.
