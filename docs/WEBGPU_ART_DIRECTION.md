# Mythweaver · The World Between Faces

> **Superseded, December 2026.** The scene described here was removed. See [The die builds the world](WORLDFORGE_REPLAN.md) for what is in the app now.

Art direction and production plan. Proposed work only. The first review is a playable sequence in the browser, with the existing version available for comparison.

**Audio sourcing** — Start with the [first 12 sounds in the SFX Asset Checklist](SFX_ASSET_CHECKLIST.md#first-12-sounds). See [cinematic audio direction](CINEMATIC_AUDIO_CHECKLIST.md) for contact timing, transitions and all six endings.

## The image to build toward

Imagine a vast city built into both walls of a flooded canyon. We stand on a broken aqueduct, close enough to see rain in the chisel marks of the stone. A brass bell hangs in silhouette just above us. Far below, a ferry threads its way between the piers. A procession of tiny lights climbs a switchback road toward a cathedral cut into the opposite cliff.

Above the cathedral hangs a black, twenty-sided die. Its lower point disappears into the clouds. On the face turned toward us, the river and its bridges are engraved in gold. A new line appears on the die. Seconds later, the missing span of the aqueduct grows out over the abyss, stone by stone. The very last stone locks into place under our feet.

**The signature is a line engraved on the die becoming a place you can enter.** Keep the line continuous across the die, the landscape, the title ornament and the party’s final constellation. A viewer should recognize Mythweaver from an unlabelled frame.

## Visual rules

| Element | Direction | Test in the viewport |
| --- | --- | --- |
| Surface | Treat the scene as a moving copperplate engraving lit by a real sky. Use deep blue ink in shade, mineral pigments in light and narrow strokes of beaten gold at moments of change. | In still air the lines stay locked to stone, fabric and wood during a camera move. Fade strokes below pixel size to prevent shimmer. |
| Scale | Compose from a human vantage point with foreground occlusion, a traversable middle distance and a far skyline softened by air. Use doors, steps, figures, smoke and the ferry as consistent scale references. | Hide the die, particles and interface. The city still feels inhabited and immense. |
| Architecture | Build around weight and purpose. Arches land on piers. Buttresses follow the vaults. Roofs drain to gutters. Worn roads join doors to docks. Vary repairs, age, setbacks and occupancy across districts. | The nearest bridge survives a close pass. Distant towers read as a silhouette at thumbnail size. |
| Light | Start with cool skylight, one low raking sun and darkness under the bridge. The die casts a moving wedge of warm light into fog, across wet stone and into the water. | The sweep reads with bloom disabled. A parapet blocks the light. The die disappears partially behind the bell. |
| Materials | Wet slate catches thin highlights. Limestone gathers dark grime below ledges. Brass wears bright where touched. Use actual relief for silhouette edges and procedural roughness, normals and wear for fine grain. | The same patch of light gives four different responses on stone, wood, water and metal. |
| Composition | Keep a broad quiet shadow behind the menu on the left. Hold the horizon and die in the right two thirds. On portrait screens recompose vertically with the arch framing the die above the controls. | Title, buttons, join code and QR stay sharp and readable through the brightest frame. |

Use live Three.js geometry, procedural materials and hand-authored shapes. No generated pictures, scenery cards, prerendered movies or photographic backdrops. Preserve crisp focus across the view. Avoid a tilt-shift look, broad blur, constant confetti and uniformly glowing windows.

## The D20 · A world engraved in stone

The signature shot starts at table height. A black die rolls across a rain-wet slab. Each edge leaves a fine gold impression. In its reflection, the marks are already rivers carrying tiny boats. On the last rock, the camera passes through the reflection. We are standing on the aqueduct and the same die fills the sky. The cut keeps the numeral, scratches and direction of light aligned. No visible change of scale during physical contact.

### The object

* Cut all 20 faces from smoky volcanic glass over a dark mineral core. Build narrow, curved bevels and softened vertices into the mesh. A thin reflected highlight should travel from edge to edge with every turn. Keep the broad faces flat enough to land.
* Carve deep, serif numerals with dark recesses and irregular, burnished gold floors. Mark 6 and 9 unambiguously. Use geometry for the close shot and a procedural distance field for distant detail. Preserve one numbering scheme, face orientation and opposite pairs summing to 21 across every screen.
* Run one fine cartographic engraving across adjacent faces. Rivers cross edges at shared points. On the 20, the river passes beneath a complete arch. On the opposite 1, the arch is broken. A small chip beside the arch identifies this particular die in every shot. Wear affects shading only.
* Give the die a dark side. Reflect the actual horizon, bell and firelight. Light one seam at contact and let it cool. Hold back the inner glow until the body comes to rest. Retire the continuously spinning decorative rings. One brass circle inlaid in the slab doubles as the map boundary.
* Frame the landed die from above at a readable oblique angle. Track the physical top face, even when the number ends up sideways. The camera can orbit gently to read it. Use a separate text readout for fast gameplay and accessibility.

### Opening shot

The controls respond on first paint. Times are targets for a first visit. Trigger events from physical contacts. Returning from setup, joining or the archive resumes the same running view. Reduced motion goes straight to the composed resting shot.

| Time | Camera and action |
| --- | --- |
| 0–0.55 s | Start close enough to see a hairline scratch. The die tips from the brass lip of the slab. Focus stays on the object. The menu occupies the quiet left side. |
| 0.55–1.65 s | A heavy corner strike sends a shallow wave across the film of water. The die skips, tumbles from edge to edge and skids slightly. Camera trails the motion. A second lighter impact draws the river. |
| 1.65–2.35 s | The die rocks once over a ridge and drops onto a face. Let the last small click and a brief silence land before the gold wakes. Show the 20 on this authored opening. |
| 2.35–3.25 s | A ferry crosses the reflection. Follow it down through the surface. The reflected engraving becomes a navigable river in a real 3D canyon. The physical die has its monumental counterpart above the clouds. |
| 3.25–5.8 s | The first two impact marks become bridge foundations. Light climbs the terraces. Two arches meet under the camera, and the final keystone settles with an echo of the die's click. |
| Rest | The die hangs almost still with clouds moving in front of its lower point. The ferry leaves a wake. A breeze travels through banners. The world keeps moving without the camera continually circling. |

### How players roll it

| Context | Motion and meaning |
| --- | --- |
| Click, tap or keyboard activation of the sky die | Follow the die back to the slab through its reflection. Give it a fresh impulse and let the physical top face choose a preview. A repeat face is possible. This never changes campaign state. |
| Drag and release | A short pull tips the die. A fast flick sends it skidding and tumbling. Use release velocity for direction and speed, and the distance from the center of the grabbed face for torque. Bound both. Capture the pointer only on the die and handle cancellation cleanly. |
| Pick a named theme or use the arrows | Honor the selected destination. Use a short pre-simulated tip or roll toward the corresponding face while the scenery handoff begins. Keep the 2.4–3.2 s switch target. The full opening plays once. |
| New lobby seat | A short pulse in the seat color crosses an engraving and lights the seat's window. The die keeps its world face. Show party size in the UI. |
| Campaign creation | The settled face opens like a seal. Construction follows actual loading milestones. Keep it still enough to read the title and scan the code. |
| Gameplay | A compact throw on the same stone, framed tightly. Support two colliding D20s for advantage and disadvantage. Keep the natural faces visible, then illuminate the chosen one. Preserve existing HUD timing and narration handoff. |
| Ending | Replay the opening angle. A receding line, a broken span or a last impossible suspension tells us what happened. This is a cinematic verdict, never an extra game roll. |

**Proposed menu face map.** Preserve the current 1–17 theme assignments in an explicit table independent of array ordering. Reserve 20 for the Confluence. Use 18 for an eclipse and 19 for a meteor shower over the current world. These are rare lighting variations accessible by rolling. Keep the 18 named menu choices intact. The same numeral can mean something different during the finale, where the campaign outcome determines the scene.

### Physics and result integrity

Use Three.js for rendering and prototype [Rapier 3D rigid bodies](https://rapier.rs/docs/user_guides/javascript/rigid_bodies/) for contact dynamics on the CPU. The same simulation should drive WebGPU and WebGL 2. The lockfile contains a transitive Rapier package. Verify its version, add a direct pinned dependency if selected and load it asynchronously. A handful of dice does not justify a separate GPU physics implementation.

1. **One body definition.** Build a symmetric [convex collider](https://rapier.rs/docs/user_guides/javascript/colliders/) from the lightly beveled icosahedron. Match the visible support planes and rolling radius. Keep gold, engraving and chips out of its mass distribution. Model the slab and its low brass rim. Simulate in real units, starting around 24 mm point to point under Earth gravity. Make it feel monumental through framing, sound and the reflection reveal.
2. **Throw and settle.** Start with a fixed 120 Hz step, interpolated rendering and continuous collision detection for fast launches. Tune friction, restitution, mass and spin against reference throws. Bound catch-up after a suspended tab. Detect rest using low linear and angular speed, a stable support contact and an unambiguous upward face over several steps. For a cocked free throw, show a light physical nudge or return it to the lip and cast again.
3. **Contacts drive the effects.** Use impulse magnitude and contact location for audio, chips of light, tiny surface ripples and a restrained camera response. Merge rapid contacts to avoid chatter. The first strike sounds dense and low, rolling edges give progressively shorter ticks, and final contact has a distinct dry click. Honor mute, reduced motion and the player's volume. Use a single water accent on the first hard strike. Keep subsequent ripples visual only.
4. **Free preview roll.** Read the face whose transformed outward normal has the greatest dot product with world up after the body settles. Do not steer a live throw toward a preferred result. Maintain one visible face layout throughout the interaction.
5. **Server rolls and authored shots.** The server already supplies natural values in `rolls[]`. Simulate an unnumbered symmetric body ahead of playback and record its transform and contacts. Find the upward face. Choose a proper rotational symmetry of the icosahedron that puts the requested numbered face there. Apply that same local rotation to the entire recorded motion before the first visible frame. The die keeps one fixed marking layout for the whole throw. Apply this only when the die enters from offscreen or an occluded transition. For an already visible die, start from its actual pose and choose a validated matching launch, or use the reflection transition.
6. **Keep it honest.** A natural 17 with +3 lands on 17 and displays 20 as the total. A modified 20 never generates a natural-20 flourish. Use the recorded outcome for critical effects. Preserve both dice, ties, who rolled, modifiers and existing multi-die summaries. No new roll requests, narration delays or changes to combat logic.
7. **Predictable delivery.** Cache a small library of validated, fully settled trajectories, including paired throws with shared contact times. Reject cocked, clipped and unreadable takes in preparation. Use a cached take or a still showing the exact result if initialization misses the presentation deadline. Playback samples recorded poses and impact timestamps so skip, rewind and replay work without rerunning physics or replaying old sounds on seek.

### Closing the loop

* **Victory** — the 20 lands. Its gold drains into the city. The now ordinary stone remains on the table while the city keeps shining.
* **Defeat** — the die tips over its last ridge onto 1. The broken engraving pulls the bridge apart in reverse order. The party’s stars stay outside the stone.
* **Bittersweet** — 11 settles. One branch of the river goes dark. The other carries the surviving lights past the broken arch.
* **Escape** — the die rolls out of frame. Follow the party through its fading reflection. Leave the upper face unseen.
* **Stalemate** — suspend time just before the die falls off an edge. Make the supernatural pause explicit with frozen droplets.
* **Cliffhanger** — a seam opens on the next bounce. Cut before the die lands.

The Confluence contains every genre through its openings and reflections. Keep one dominant place and at most two glimpses visible. A ring station can span the canyon like an impossible second bridge, while a lantern procession crosses its reflection. Other worlds take turns appearing in those same openings. No automatic full scene change unless the player starts the reel.

## Switching worlds

**First transition to prove** — Cathedral of Ash to Neon Grid. A cathedral window and a station clock have the same circular opening. As the die turns, stained glass takes on the reflection of passing trains. A nearby stone pier crosses the camera, and we emerge onto a rain-soaked platform beneath the same clock. The last cathedral bell is reflected in the train windows until the doors close.

* Aim for 2.4–3.2 seconds per deliberate change. Start the die’s response within 100 ms. Until the destination is ready, keep the current world alive and the camera in a natural anticipatory move.
* Match an outgoing landmark to an incoming one by screen position, size and direction of travel. Use a nearby real surface, fog bank or shadow to cover the handoff. Reserve full disintegration for a consequential ending.
* Author a common entrance and exit pose for each world relative to the die. Ship one bespoke match for the first pair. Route arbitrary pairs through the same die facet, with the existing world visible through the closing aperture and the new one through the opening. This avoids authoring hundreds of combinations.
* Preserve position and velocity when the player changes their mind. Reverse a nearby move or redirect through the next visible facet. Keep only the current and incoming worlds resident, cancel obsolete loading and retire unreferenced buffers. The latest selection wins.
* In the party lobby, a joining player lights a window or lantern in their seat color. The closest gold line runs from that light to their seal. Keep the center open and the join panel stationary.
* During campaign generation, map real progress to construction milestones. Let water, weather and inhabitants continue between milestones. A quick load shortens camera travel. A stalled load never loops a collapse or pretends to finish.

## One visual language, eighteen compositions

Each row describes the resting shot and the event the die initiates. Reuse materials, simulation and construction tools. Give every world its own terrain, horizon, scale and motion.

| World | Distinct setting and first movement |
| --- | --- |
| The Confluence | A canyon aqueduct frames worlds in its arches. The last span closes beneath us. |
| Cathedral of Ash | Inside a roofless nave, a rose window casts moving bands of crimson through incense. The reflected city rises into the glass. |
| Neon Grid | An elevated railway winds through a vertical market. A gold line energizes the overhead cables just ahead of a train. |
| Aurora Vale | A glacial valley opens under an aurora. A moving shadow reveals a city carved into the ice shelf. |
| Hyperlane | From inside an orbital dry dock, gantries retract one after another and a star ignites beyond the hull. |
| The Hollow | Roots split the floor of a drowned chapel. The water reflection turns toward the die before the trees do. |
| Rain City | From a high station concourse, headlamps sweep through rain, across a clock and onto an empty platform. |
| Night Ops | A dark ridge overlooks an airfield. Runway lights sequence outward as a searchlight finds the die in low cloud. |
| High Noon | A windblown rail cutting opens onto a red desert. The die’s moving shadow races a steam train over a trestle. |
| Ashfall | A buried freeway emerges from a dust front. A failing power line briefly relights the flooded lower city. |
| Starfall Armada | A capital ship eclipses a planet. The die signals, and hundreds of engine lights turn away in formation. |
| Ley City | A narrow apartment courtyard unfolds vertically. A fire escape extends into a staircase among the constellations. |
| Brass Foundry | A furnace door opens beneath a suspended works. A flywheel takes up the slack in successive belts and chains. |
| Black Tide | From a rolling deck, rigging tightens and canvas fills before the bowsprit clears a breaking wave. |
| Lantern Court | A mountain stair passes under cedar branches. Lanterns lift through successive gates, revealing the roofline above the clouds. |
| Signal City | A rooftop antenna catches a pulse. Light moves down rain-streaked glass into the traffic far below. |
| Lost Temple | From a jungle sinkhole, roots pull free of a rotating stone vault. Sunlight finally reaches a subterranean river. |
| Hearthside | An inn window fills the frame. Flour drifts in firelight as the reflection reveals a village waking under snow. |

## The ending pays off the opening

Return to the same architectural landmark, seed, light direction and camera position. The last verdict is a visual symbol. Never record it as a gameplay roll.

| Outcome | Last movement |
| --- | --- |
| Victory | The die lifts away. Light continues travelling through the city on its own. The world has become independent. |
| Defeat | The gold line runs backward. Weight leaves the keystone, the span fails, distant lights go out district by district, and the world folds into one dark face. The players’ stars remain outside it. |
| Bittersweet | The bridge breaks in the middle. A lantern procession continues on the surviving bank. Choose the surviving detail from established events. |
| Escape | Follow the departing party’s path beyond the edge of the map. The world dwindles inside the facet behind them. |
| Stalemate | The die balances on a vertex. Rain hangs in the air. A final camera move reveals suspended drops before everything stops. |
| Cliffhanger | One engraved door opens inward. Its light falls across the viewer’s side of the scene. Cut before the source appears. |

Let the action play unobstructed before the closing line. Match lobby seals to individual cast stars. Use the existing public record, `cast[].deed`, `fate`, `worldFate`, `legacy` and `epitaph`. If a consequence is unknown, leave it open. The ferry in the sample defeat earns a surviving lantern only because the record establishes that passengers reached shore. A total loss can end with a last choice and silence.

Keep AI input to bounded text and established campaign facts. Select visuals from authored motifs with a neutral fallback. Preserve old saves, individual passage timing, rewind, skip, replay and the final hold.

## Three.js implementation strategy

1. **Baseline and isolate.** Keep the existing stage selectable for comparisons. Record the same seed, camera, resolution, cold start, warm switch and rapid reversals. Preserve the single mounted stage in `src/app/page.tsx`, the `FateFrame` contract and the credits clock in `OutroTheater.tsx`. Prototype a shared die mesh, face map and throw player in isolation. Integrate the D20 presentation in `DiceTheater.tsx` only after the menu proof works. Leave other dice, controller behavior, server randomness and game rules alone.
2. **Prove the backend.** Use the installed Three.js r184 `three/webgpu` entry point and `three/tsl` in a client-only stage. Await initialization, handle unmount during startup, and report the backend actually chosen. Test native WebGPU and forced WebGL 2. Keep the menu usable on initialization failure or device loss. Avoid shipping both renderers in the first bundle.
3. **Unify the shot.** Replace the separate die camera and depth clear in `FateScene.tsx` and `realmStage.ts` with a shared world camera and depth buffer. Project the die’s real position for the interaction target. Make reflections include the die, the architecture and their movement. Keep text and QR outside post-processing.
4. **Build the materials.** Port the custom GLSL used by the stage in `forgeWorld.ts`, `sceneKit.ts`, `realmGeometry.ts`, `realmSky.ts` and `realmThreads.ts` to node materials and TSL. Isolate shared legacy helpers used by other screens. Work in linear color, tone map once, and reserve bloom for the brightest sources. Test line stability, shadows, fog and water separately.
5. **Replace the geometry pipeline.** Split `realmLandmarks.ts` into reusable construction tools and authored world layouts. Generate curved profiles, stone courses, vaulted openings, tracery and beveled silhouettes. Batch repeated pieces by material and distance. Preserve the seeded final transforms and give each assembly a pivot, support order and reversible timing. Use lower detail only where the projected difference is small.
6. **Add selective GPU work.** First match the art on both backends. Profile before adding compute for wind, debris or dense particles. On WebGL 2 use smaller instanced populations and analytic motion. Reduce reflection resolution, fog samples and distant detail before compromising sharpness of the die, hero building or text.
7. **Direct the motion.** Animate the camera along authored curves with continuous speed and tangent through the handoff. Drive structural events from a reversible timeline and run secondary motion on a separate clock. Precompile frequently used materials and prepare the next scene incrementally. Keep one expensive atmosphere pass during overlap where possible.

Three.js documents the [WebGPU renderer, fallback and shader migration](https://threejs.org/manual/pages/webgpurenderer). [WebGPU requires a secure context](https://developer.mozilla.org/en-US/docs/Web/API/WebGPU_API). Localhost qualifies, but a TV opening a plain HTTP LAN address generally needs the fallback. Test that route explicitly. If native WebGPU on the TV is required, use a trusted HTTPS origin and retest QR links from phones. [MDN explains secure origins](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts).

## Review milestones

| Milestone | What to inspect before expanding scope |
| --- | --- |
| 0 · The throw | A playable die on wet stone and a silent, uncut close-up at normal speed and quarter speed. Test the throw with gold, particles, sound and camera motion disabled first. The last few millimeters should sell the weight. |
| 1 · The bridge | One full-resolution Confluence shot on both backends. Compare against the current menu, then disable all glow, particles and UI. Check human scale, weight, texture, silhouettes and depth. |
| 2 · The roll | A playable opening, the cathedral-to-railway match, a mid-turn reversal and a return to the menu from setup. Capture an uninterrupted real-time take with frame timing. |
| 3 · The loss | Play the bridge opening and defeat back to back. Verify the same anchor, the unobstructed collapse and a legacy supported by the sample save. Test a bare save and a long five-seat cast. |
| 4 · The collection | Expand the remaining worlds in groups by environment. Review a silhouette sheet without names or color and one entrance per theme. Verify all six finales and the live party flow. |

For the die, check all 20 faces, opposite pairs, the 6/9 marks, positive and negative modifiers, both dual-roll modes, ties, edge rests, repeated input and contact shadows. Compare recorded impacts and settled faces at 30, 60 and 120 fps. Verify one completion callback for normal, skipped and reduced-motion playback, no stale callbacks after unmount and no result written by a preview. Review a transition interrupted mid-throw and a full opening-to-defeat comparison using the same landmark.

Target 60 fps on the reference desktop at 1080p and a stable 30 fps on the fallback device. Record hardware and actual backend. Inspect 95th-percentile frame times against 16.7 ms and 33.3 ms respectively, plus the worst hitch during a switch. Measure cold start separately. Exercise 30 switches, interrupted transitions and repeated replays. Check that GPU resource counts settle after cleanup.

Check small portrait screens, 720p TVs, wide desktop displays, reduced motion, keyboard navigation, slow generation and loss of graphics support. Run the existing realm and credit tests, add timeline and disposal coverage, and run type checking, lint, tests and a production build. A software-rendered preview can verify composition and behavior. Performance claims require real hardware measurements.
