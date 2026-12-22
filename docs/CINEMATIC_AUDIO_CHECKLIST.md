# Mythweaver · Cinematic audio direction

**Collect every one-shot in the [SFX Asset Checklist](SFX_ASSET_CHECKLIST.md#first-12-sounds).** It has the first 12 sounds, all search terms, filenames and the recording log. This guide covers playback for the [D20 and WebGPU art plan](WEBGPU_ART_DIRECTION.md), plus the optional ambience loops.

**The sound to aim for** is a small, hard object close to your ear that seems to contain a cathedral. Let the first impact sound physical and intimate. Only after it settles should we hear the immense space inside it. In the ending, bring the sound back down to the scale of a single stone.

## Opening and physical throw

| Opening target | Sound direction |
| --- | --- |
| 0–0.55 s | Quiet wind and the lift or release. Leave headroom for the first hit. |
| 0.55–1.65 s | Strike and ripple at the actual contact point. Pick softer edge samples as the impacts weaken. Fade the skid with sliding speed. |
| 1.65–2.35 s | Rock, final seat, then a short gap. Let the body settle before revealing the result. |
| 2.35–3.25 s | Gold trace spreads from the numeral. Muffle the world as the camera crosses the reflection, then open into the canyon. |
| 3.25–5.8 s | Stone rise, one distant bell and a single keystone hit. Let the ferry and wind replace the close tabletop sound. |
| Rest | Keep the score and one or two ambience beds low. No repeated dice ticks or opening flourish. |

The times guide the edit. Contact events drive playback. Merge adjacent contacts from the same impact, vary takes, and reserve the seat sound for a stable landing. Keep critical flourishes tied to the natural die result. A menu preview must never announce a gameplay critical.

For live play, honor mute, SFX volume and music settings. Leave space for narration. Skip and rewind should cancel queued sounds. If audio is locked when the menu opens, begin with the current scene after the first user gesture and discard missed impacts.

**First listening test.** Play a strike, two decreasing edge ticks, a rock and the final seat. Leave about 250 ms of quiet. Bring in the gold trace, the portal and the keystone. If the throw already feels heavy with music muted and no extra bass, the first batch is working.

For a close-up, try a dry engraving stroke just before the gold sings. As the ferry crosses the numeral, carry its wake through the reflection. Save the small ripple for the first hard water contact. Let lighter contacts stay dry.

## Lobby and world transitions

Use the existing `join` for a player taking a seat. Reuse a short gold trace for the line to their window. Reuse the softest edge tick for the chosen die in a pair. For the meteor shower, vary pitch and position across a few passes. Leave ordinary mouse movement, idle rotation and most loading progress silent.

For Cathedral of Ash → Neon Grid, start the bell in the nave. Let the passing train briefly cover it. Keep a faint metallic tail in the carriage until the sliding doors meet, then cut the bell on the seal. If the player changes direction, cancel the door cue and let the bell return with the window.

## Endings and credits

| Ending | Sequence | Music already present |
| --- | --- | --- |
| Victory | Seat → radiance → thread release. Let city ambience continue after the die goes quiet. | `outro-victory` |
| Defeat | Rock → seat → silence → fracture → arch strain → arch failure → debris → world fold. Leave room for the names, then one star tone. | `outro-defeat` |
| Bittersweet | One fracture on the lost side, one distant bell on the surviving side. Preserve the quieter location sound. | `outro-bittersweet` |
| Escape | Rolling ticks pan away. Carry the sound of the escape route into open wind. Leave the final landing unheard. | `outro-escape` |
| Draw | Cut the edge tick short, stretch the resonance into time hold, then drop the moving ambience. | `outro-draw` |
| Cliffhanger | One bounce → rift opening → sudden cut before the next contact. | `outro-cliffhanger` |

If the optional arch strain masks the crack, leave it out. Let the first cast star answer the lobby’s join sound. Give the final line room to breathe before the score resolves.

For the ferry example, let the boat creak once after the city disappears. Only use that detail when the story establishes the ferry made it. For a total loss, leave the same space quiet. Never play applause or a generic victory sound over a defeat.

## World mixes

Use one or two existing ambience beds and time a single accent to the visible event. Each accent below refers to a cue in the [SFX checklist](SFX_ASSET_CHECKLIST.md#world-accents). Avoid repeating it on every idle loop.

| World | Existing beds | Accent |
| --- | --- | --- |
| The Confluence | water + wind | `ferry-creak` |
| Cathedral of Ash | castle + wind | `bell` |
| Neon Grid | city + rain | `rail-flyby` |
| Aurora Vale | snow + wind | `glacier-song` |
| Hyperlane | spaceship + machinery | `airlock-open` |
| The Hollow | swamp + forest | `root-split` |
| Rain City | rain + city | `wet-tires` |
| Night Ops | wind + industrial | `relay-bank` |
| High Noon | desert + western-town | `steam-whistle` |
| Ashfall | wasteland + wind | `power-down` |
| Starfall Armada | spaceship | `fleet-ignition` |
| Ley City | city + supernatural | `iron-stairs` |
| Brass Foundry | industrial + machinery | `chain-rattle` |
| Black Tide | ocean + wind | `sail-fill` |
| Lantern Court | forest + water | `paper-lantern` |
| Signal City | city + wind | `power-up` |
| Lost Temple | forest + cave | `vault-rotate` |
| Hearthside | fire + village | `oven-door` |

## Optional ambience gaps

These loops belong in `public/music/AMBIENCE/`. They are in the active catalogue and lack a recording. Look for 45–120 seconds of steady stereo sound, with no obvious music, intelligible speech, abrupt events or fades at the seam.

**Most useful for this redesign**

- [ ] `harbor.mp3` — gentle water against pilings, rigging, distant dock work.
- [ ] `temple.mp3` — spacious stone interior, distant air movement, no chanting.
- [ ] `train.mp3` — steady rolling rail and carriage vibration, no announcements.
- [ ] `electrical.mp3` — steady transformer hum, little variation.
- [ ] `traffic.mp3` — wet city road wash, sparse distant engines.
- [ ] `birds.mp3` — restrained outdoor birdsong, no dominant solo call.

**For the wider game**

- [ ] `crowd.mp3` — distant indistinct public square.
- [ ] `insects.mp3` — night insects, light crickets.
- [ ] `ventilation.mp3` — air ducts and steady fan noise.
- [ ] `office.mp3` — quiet workspace, keyboards far away.
- [ ] `library.mp3` — soft room tone and distant paper movement.
- [ ] `cafe.mp3` — cups and gentle murmur, no music.
- [ ] `hospital.mp3` — clinical room tone and distant equipment.

## What you already have

Inventory checked against project files and the cue catalogue when this plan was written. This is a presence check. Audition the recordings for sound quality and loop seams.

| Group | On disk | What to reuse |
| --- | --- | --- |
| Short effects | 8 MP3s | `tap`, `confirm`, `send`, `join`, `beat`, `flash`, `heartbeat`, `rumble` |
| Ambience | 25 MP3s | battlefield, castle, cave, city, desert, dungeon, fire, forest, industrial, laboratory, machinery, ocean, rain, snow, spaceship, storm, supernatural, swamp, tavern, underwater, village, wasteland, water, western-town, wind |
| Music | 2,160 tracks across 20 folders | Menu uses `wonder`. Keep `lobby`, `weaving`, `outro` and the six ending folders. Audition those before sourcing more music. |
| Gameplay roll | Synthesized in `DiceTheater.tsx` | Keep as a fallback while the recorded D20 contacts are being integrated. Avoid doubling the old roll and the new contacts. |

The [ambience checklist](AMBIENCE_ASSET_CHECKLIST.md) includes two additional computer sounds outside the current catalogue. See [Sound design](SOUND_DESIGN.md) for theme folders and preview controls.
