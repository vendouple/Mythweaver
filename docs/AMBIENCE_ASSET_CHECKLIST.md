# Mythweaver Ambience Asset Checklist

Add ambience beds directly to `public/music/AMBIENCE/`. Do not create a
folder for each sound. The filename identifies the category used by the app:

```text
public/music/AMBIENCE/
  rain.mp3
  forest.mp3
  tavern.mp3
```

MP3 is recommended, although OGG, M4A, and WAV are also indexed. Each file is
looped continuously and may be layered with one other ambience file.

**New beds are generated with AI.** Every bed below has a finished prompt in
[Sound design](SOUND_DESIGN.md#the-ambience-prompts), and
[Making a bed with AI](SOUND_DESIGN.md#making-a-bed-with-ai) covers joining the
takes, the loudness and what to throw away. The descriptions here only say what
each bed is for.

A ticked bed exists as `public/music/AMBIENCE/<name>.mp3`, checked on disk on
2026-12-24. The ticked ones came from existing recordings and can be replaced
the same way. Tick a bed only once its file is there.

## Weather and nature

- [x] `storm.mp3` - Continuous distant thunder, heavy weather, and wind; avoid frequent close lightning cracks.
- [x] `rain.mp3` - Steady rainfall with a consistent intensity.
- [x] `wind.mp3` - Sustained natural wind with gentle gust variation.
- [x] `snow.mp3` - Muted winter wind and soft frozen-environment texture.
- [x] `ocean.mp3` - Repeating shore waves or open-sea movement.
- [x] `water.mp3` - Flowing river, stream, sewer, or waterfall bed.
- [x] `forest.mp3` - Leaves, distant wildlife, and woodland air.
- [x] `swamp.mp3` - Wet marsh movement, frogs, and low insect texture. *(from HoMM3 Fortress)*
  - **Mixing note:** This recording is insect-heavy. Do **not** layer `swamp` + `insects` unless the
    scene wants a thick bug chorus — the swamp bed usually already has insects.
    Prefer `swamp` alone (or with `water` / `rain`) for a quieter marsh.
- [x] `desert.mp3` - Dry wind, shifting sand, and sparse open-space texture. *(from HoMM3 Stronghold)*
- [ ] `insects.mp3` - Crickets, cicadas, or night insects without prominent birds.
- [ ] `birds.mp3` - General birdsong suitable for forests, villages, and outdoor scenes.
- [x] `fire.mp3` - Steady campfire, hearth, or burning wood crackle. *(from Burning Field — fire-forward bed)*
- [x] `underwater.mp3` - Submerged / deep-water bed for underwater scenes. *(from Sea Beasts; wired in code)*

## Fantasy and historical places

- [x] `cave.mp3` - Water drips, distant air, and resonant underground space. *(from Volcanic Cavern)*
- [x] `dungeon.mp3` - Damp stone room tone, chains, drips, and distant structural creaks. *(from Undead Crypt)*
- [x] `tavern.mp3` - Low indistinct patrons, mugs, chairs, and hearth texture; no intelligible speech. *(from Dwarven Mead Hall full file)*
- [x] `village.mp3` - Distant market activity, carts, livestock, and light outdoor work. *(from Goblin Market)*
- [x] `castle.mp3` - Large stone interior, distant footsteps, banners, and subtle hall movement. *(from HoMM3 Castle)*

## Modern places

- [x] `city.mp3` - General urban street bed with distant vehicles and building noise. *(from Harbour Protest)*
- [ ] `traffic.mp3` - Continuous roadway movement without horns dominating the loop.
- [ ] `crowd.mp3` - Indistinct public crowd murmur with no intelligible words.
- [ ] `office.mp3` - Quiet workplace HVAC, keyboards, printers, and distant movement.
- [x] `industrial.mp3` - Factory or warehouse room tone with broad mechanical activity. *(from Steampunk Factory)*
- [x] `machinery.mp3` - Repeating engines, gears, hydraulics, or generator operation. *(from Robot Factory)*
- [ ] `electrical.mp3` - Transformer hum, server electronics, and occasional subtle relay texture.
- [ ] `ventilation.mp3` - Stable fan, air duct, or HVAC noise.
- [x] `laboratory.mp3` - Clean-room hum, monitors, pumps, and restrained equipment tones. *(from Arctic Research Station)*

## Science fiction and genre settings

- [x] `spaceship.mp3` - Starship engine hum, ventilation, and subtle console activity. *(from Space Port / Station)*
- [x] `western-town.mp3` - Dusty street wind, hitching posts, distant horses, and saloon bleed. *(from Wild West Saloon)*
- [x] `wasteland.mp3` - Exposed wind, loose metal, and distant ruined machinery. *(from Frostpunk Freezing City)*
- [x] `battlefield.mp3` - Distant combat, artillery, and debris; keep foreground shots sparse enough to loop. *(from WWI Trenches)*
- [x] `supernatural.mp3` - Low spectral drone, faint whispers, or occult resonance without a melody. *(from HoMM3 Necropolis)*

## Additional supported places

The game already knows these. They stay silent until a file is added.

- [ ] `library.mp3` - Quiet room tone, paper, and distant restrained movement.
- [ ] `cafe.mp3` - Cups and indistinct low conversation, without music.
- [ ] `train.mp3` - Steady rail movement and carriage rattle.
- [ ] `harbor.mp3` - Water against pilings, rigging, and distant dock work.
- [ ] `temple.mp3` - Spacious stillness and subtle distant movement, no score.
- [ ] `hospital.mp3` - Restrained ventilation and distant equipment activity.

## New places

Until one of these has its own file, the DM can still ask for it and its
stand-in plays.

| Done | File | For | Stand-in |
| --- | --- | --- | --- |
| [ ] | `rain-indoors.mp3` | Rain on a roof and windows, heard from inside. | `rain` |
| [ ] | `night.mp3` | Quiet rural night. | `forest` |
| [ ] | `ship-deck.mp3` | Wooden ship under sail. | `ocean` |
| [ ] | `sewer.mp3` | Storm drain or city sewer. | `water` |
| [ ] | `jungle.mp3` | Tropical rainforest. | `forest` |
| [ ] | `meadow.mp3` | Open grassland by day. | `forest` |
| [ ] | `mountain.mp3` | High pass or summit. | `wind` |
| [ ] | `glacier.mp3` | Ice field, ice cave. | `snow` |
| [ ] | `volcano.mp3` | Lava and hot vents. | `fire` |
| [ ] | `camp.mp3` | Campsite at night. | `fire` |
| [ ] | `mine.mp3` | Timbered tunnel. | `cave` |
| [ ] | `ruins.mp3` | Empty broken stonework. | `wind` |
| [ ] | `graveyard.mp3` | Night cemetery. | `wind` |
| [ ] | `fey.mp3` | Enchanted glade. | `forest` |
| [ ] | `market.mp3` | Crowded open-air market. | `village` |
| [ ] | `mansion.mp3` | Large old house at night. | `castle` |
| [ ] | `forge.mp3` | Blacksmith at work. | `fire` |
| [ ] | `farm.mp3` | Farmyard. | `village` |
| [ ] | `kitchen.mp3` | Warm kitchen with a pot on. | `fire` |
| [ ] | `garden.mp3` | Walled garden with a thin stream. | `water` |
| [ ] | `arena.mp3` | Crowd between bouts. | `battlefield` |
| [ ] | `rooftop.mp3` | High above a city at night. | `city` |
| [ ] | `car.mp3` | Inside a car at night. | `city` |
| [ ] | `aircraft.mp3` | Propeller aircraft in flight. | `machinery` |
| [ ] | `bunker.mp3` | Concrete shelter. | `industrial` |
| [ ] | `command-center.mp3` | Control or operations room. | `laboratory` |
| [ ] | `clockwork.mp3` | Inside a huge clock. | `machinery` |
| [ ] | `server-room.mp3` | Racks, fans and drives. Replaces the old `computer-hums` and `computer-beeping` ideas. | `laboratory` |
| [ ] | `airship.mp3` | Gondola in flight. | `wind` |
| [ ] | `derelict.mp3` | Dead starship. | `spaceship` |
| [ ] | `alien-world.mp3` | Alien wilderness. | `desert` |
| [ ] | `neon-street.mp3` | Rainy megacity street. | `city` |

The order to record them in is in
[Sound design](SOUND_DESIGN.md#suggested-recording-order). Refresh the browser
after adding files to reload the cached manifest.
