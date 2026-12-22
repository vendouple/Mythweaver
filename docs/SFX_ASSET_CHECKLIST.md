# Mythweaver SFX Asset Checklist

Use this file for every one-shot sound, including the D20, lobby, world transitions and endings. Tick each recording once, even if it serves several scenes.

| Collection | On disk | To find | Where to start |
| --- | ---: | ---: | --- |
| Registered story and UI sounds | 74 | 0 | [Story priorities](#story-priorities) |
| Planned cinematic sounds | 44 | 0 | [First 12 sounds](#first-12-sounds) |
| Optional cinematic details | 4 | 0 | [Extra details](#extra-details) |
| Additional die, cinematic and gameplay sounds | 20 | 0 | [Final additions](#final-additions) |
| Combat, genre, creature, magic and phone sounds | 84 | 0 | [Genre and gameplay coverage](#genre-and-gameplay-coverage) |
| **Total** | **226** | **0** | **226 unique filenames** |

**For the redesign, start with the 12 below.** They include 11 planned sounds and the registered `portal` cue. The full cinematic plan reuses 13 registered cues. All 48 planned and optional sounds need playback code before the game can use them. Checked boxes indicate files on disk.

Put one file per name directly in `public/music/SFX/`. Use the exact stem shown. MP3, WAV, OGG and M4A are accepted. Keep impacts short and dry, trim silent starts and avoid music or intelligible dialogue. Quoted phrases are search suggestions. Times are editing targets.

[First throw](#first-12-sounds) · [D20 and lobby](#d20-and-lobby) · [Endings](#endings-and-credits) · [Worlds](#world-accents) · [Extras](#extra-details) · [Final additions](#final-additions) · [Genre coverage](#genre-and-gameplay-coverage) · [Registered sounds](#already-added) · [File checks](#file-checks)

## First 12 sounds

### Physical throw · eight files

Prefer the same material, microphone distance and room. A single isolated contact per file gives the physics engine control over timing. A complete recording of a rolling die is useful as a reference, but difficult to synchronize with different throws.

- [x] `d20-strike-01.mp3` — 0.25–0.55 s. First corner strike, dense and low with a crisp leading edge. Search “heavy stone die single drop slate close dry”.
- [x] `d20-strike-02.mp3` — 0.20–0.45 s. Second hard contact from a different angle. Search “polished stone knock granite isolated”.
- [x] `d20-edge-01.mp3` — 0.06–0.16 s. Bright edge tick. Search “single hard resin dice tick tile”.
- [x] `d20-edge-02.mp3` — 0.06–0.16 s. Lower, rounder tick. Search “small pebble tap slate close”.
- [x] `d20-edge-03.mp3` — 0.06–0.16 s. Very light tipping contact. Search “ceramic game piece light tick”.
- [x] `d20-skid.mp3` — 0.35–0.75 s. Short gritty slide with a steady middle. Search “smooth stone scrape wet tile short”.
- [x] `d20-rock.mp3` — 0.10–0.25 s. The little weight shift before the last tip. Search “stone game piece rocking on table single clack”.
- [x] `d20-seat.mp3` — 0.15–0.35 s. Flat, dry final contact with a definite stop. Search “domino set down flat stone surface close”.

**Recording shortcut.** Use a stone or resin D20 and a spare slate tile on a folded towel. Record a few seconds of room tone, then separate drops, taps, slides and slow tips with a pause between takes. Capture one ordinary uninterrupted roll for timing reference. Try a chess piece on the same surface for the final contact. Save several takes and choose the ones that sound like the same object.

### The first world · four files

- [x] `d20-ripple.mp3` — 0.5–1.2 s. A tiny splash on the first strike, with a thin sheet of water spreading out. Search “water drop shallow tray close ripple”. Keep the attack separate from the stone hit.
- [x] `gold-trace.mp3` — 0.8–1.8 s. A delicate metallic thread as engraved lines light up. Search “bowed brass thin rising harmonic” or “glass rim short shimmer”. Avoid a melody.
- [x] `portal.mp3` — **Registered.** 1.2–2.5 s. Crossing the reflection or opening a magical passage. Search “underwater surface transition airy swell”. Favor a hollow middle that opens into air.
- [x] `keystone.mp3` — 0.45–1.1 s. The bridge locks together. Search “heavy stone block slides into place thud”. This should sound like the larger relative of `d20-seat`.

## D20 and lobby

- [x] `d20-lift.mp3` — 0.15–0.35 s. Grab and lift a wet die. Search “small stone lift water suction foley”.
- [x] `d20-release.mp3` — 0.1–0.3 s. Fast flick leaves the hand. Search “short soft air swish close”.
- [x] `d20-rim.mp3` — 0.2–0.6 s. Die clips the brass boundary. Search “small brass rim tap muted ring”.
- [x] `d20-pair-01.mp3` — 0.1–0.35 s. Two D20s collide hard. Search “two polished stones clack together”.
- [x] `d20-pair-02.mp3` — 0.08–0.2 s. Glancing collision during advantage. Search “two resin dice light contact”.
- [x] `d20-resonance.mp3` — 3–6 s. First impression of the giant die. Search “low bowed metal resonance single sustained note”.
- [x] `d20-fracture.mp3` — 0.4–1.2 s. Natural 1 or a fissure in the die. Search “thick ice stress crack close isolated”.
- [x] `d20-radiance.mp3` — 1.3–2.4 s. Natural 20. Search “glass harmonics opening bright brass bloom”.

### Creation and theme changes

- [x] `facet-pass.mp3` — 0.45–0.9 s. A facet or pillar crosses the lens. Search “smooth stone pass by low air movement”.
- [x] `seal-open.mp3` — 0.6–1.3 s. The selected face opens during generation. Search “engraved metal iris unlock rotate”.
- [x] `stone-rise.mp3` — 1.5–3 s. Terraces rise in groups. Search “stone blocks grinding low masonry movement”.
- [x] `eclipse.mp3` — 2–4 s. Menu roll 18, light disappears. Search “low pressure drop muffled wind drain”.
- [x] `meteor-pass.mp3` — 0.7–1.7 s. Menu roll 19, passing lights. Search “distant descending whistle soft fire trail”.

Also collect [lock-click](#traps-locks-and-items) and [intro-rise, bell and reveal](#additional-story-cues). Reuse the existing `join` and a short cut of `gold-trace` for a new player's window.

## Endings and credits

- [x] `arch-failure.mp3` — 2–4 s. “Stone bridge structural failure deep crack collapse”. One structural break with a heavy middle and space for a separate debris tail.
- [x] `world-fold.mp3` — 2.5–4.5 s. “Deep vacuum implosion reverse air pressure suction”. A broad sound that contracts to a point. Try reversing the portal and stone rise before buying this.
- [x] `last-ember.mp3` — 0.4–1 s. “Single candle wick extinguish soft hiss”. The last district goes dark.
- [x] `star-pin.mp3` — 0.6–1.4 s. “Single crystal ping delicate long decay”. One player star. Reuse with small pitch changes so the party sounds related.
- [x] `thread-release.mp3` — 1.2–2.4 s. “Harp harmonic release airy string shimmer”. The city takes over its own light.
- [x] `time-hold.mp3` — 1.2–2.2 s. “Frozen glass overtone tape stop soft”. Motion hangs in the air.
- [x] `rift-open.mp3` — 0.8–1.8 s. “Deep resonant stone door seal splitting”. An opening without a closing impact.

Also collect [debris](#combat-and-destruction), [darkness](#cinematic-stage-effects) and [quill-write and outro-resolve](#additional-story-cues). For the collapse, try reversing `gold-trace` and `keystone` to undo the opening before sourcing more effects.

## World accents

Start with the Confluence, Cathedral of Ash and Neon Grid. Aim for 1–3 seconds per visible action. Keep the natural tail on a distant whistle, bell or passing train.

- [x] `ferry-creak.mp3` — **The Confluence**. Search “wooden boat hull creak gentle”. Play as the ferry crosses the reflection.
- [x] `rail-flyby.mp3` — **Neon Grid**. Search “electric commuter train fast pass, no horn”. Play as the train crosses the window.
- [x] `glacier-song.mp3` — **Aurora Vale**. Search “distant lake ice singing”. Play as the aurora opens.
- [x] `root-split.mp3` — **The Hollow**. Search “wet timber slowly cracking”. Play as roots break through the chapel floor.
- [x] `wet-tires.mp3` — **Rain City**. Search “distant car passing wet pavement”. Play as headlamps sweep by.
- [x] `relay-bank.mp3` — **Night Ops**. Search “electrical relays switching in sequence”. Pan the clicks down the runway.
- [x] `steam-whistle.mp3` — **High Noon**. Search “distant steam locomotive whistle across canyon”.
- [x] `fleet-ignition.mp3` — **Starfall Armada**. Search “interior hull vibration engine startup”. Play as ships turn.
- [x] `iron-stairs.mp3` — **Ley City**. Search “folding wrought iron steps”. Play as the stairs unlock overhead.
- [x] `sail-fill.mp3` — **Black Tide**. Search “heavy canvas sail snapping full in wind”.
- [x] `paper-lantern.mp3` — **Lantern Court**. Search “thin paper flutter with warm flame”. Play as lanterns lift.
- [x] `vault-rotate.mp3` — **Lost Temple**. Search “ancient circular stone door rolling with grit”.
- [x] `oven-door.mp3` — **Hearthside**. Search “small cast iron oven latch and wooden handle”.

Five worlds share registered sounds. Use [bell](#additional-story-cues) for Cathedral of Ash, [airlock-open](#doors-and-entrances) for Hyperlane, [power-down and power-up](#technology-and-alerts) for Ashfall and Signal City, and [chain-rattle](#additional-story-cues) for Brass Foundry.

## Extra details

These four are optional. Try them after the main sequence works. Skip a layer if it masks a contact or a spoken line.

- [x] `gold-engrave.mp3` — 0.25–0.7 s. A dry scratch as a river cuts into the die, just before the pitched `gold-trace`. Search “engraver graver cutting copper plate close single stroke”.
- [x] `ferry-wake.mp3` — 1.5–3 s. Water parts at the bow and carries us from tabletop to canyon. Search “small rowboat bow wash close pass no motor”.
- [x] `rail-doors.mp3` — 0.6–1.3 s. A sliding pair of doors seals with a rubber thump, cutting off the cathedral bell in Neon Grid. Search “commuter train doors close isolated no beep”.
- [x] `arch-strain.mp3` — 0.5–1.5 s. A short gritty groan as the keystone shifts before the span fails. Search “stone under pressure grit stress creak no collapse”.

## Final additions

These 20 optional effects round out the D20 showcase and common gameplay moments. Generate them as isolated one-shots. Keep the magical sounds tonal and distinctive, with no musical bed.

### D20 and cinematic

- [x] `d20-spin.mp3` — 0.5–1.5 s. A polished stone die spins rapidly on one vertex, wavering before it stops. Search “stone die rapid spin tabletop slowing wobble”.
- [x] `d20-drag.mp3` — 0.3–0.8 s. A heavy faceted die scrapes across wet slate. Search “polished stone scrape wet slate close”.
- [x] `d20-shatter.mp3` — 1–2.5 s. Volcanic glass fractures into heavy pieces with a few bright chips. Search “thick obsidian glass shatter heavy shards”.
- [x] `gold-retract.mp3` — 1–2 s. A fine metallic shimmer drains backward through carved grooves. Search “reverse delicate metal shimmer granular retract”.
- [x] `world-awaken.mp3` — 2–4 s. A deep restrained stone resonance opens into a living world. Search “monumental stone resonance airy awakening no music”.
- [x] `constellation-link.mp3` — 0.3–0.8 s. Two delicate star tones join with a tiny bright connection. Search “two glass star chimes linked soft”.

### Gameplay and storytelling

- [x] `armor-movement.mp3` — 0.3–0.8 s. Quiet leather and armor shifting with one deliberate movement. Search “subtle leather armor pieces move close foley”.
- [x] `sword-draw.mp3` — 0.5–1 s. A blade clears its scabbard with a restrained metal ring. Search “sword draw scabbard short clean”.
- [x] `bow-draw.mp3` — 0.4–0.9 s. A bow bends under tension, string creaks, then holds. Search “wood bowstring draw tension release no arrow”.
- [x] `body-fall.mp3` — 0.6–1.2 s. A person falls onto packed earth with clothing movement. Search “person falling onto dirt body impact foley”.
- [x] `monster-growl.mp3` — 1–2.5 s. A low creature growl with rough breath and no words. Search “fantasy monster low threatening growl breath”.
- [x] `distant-scream.mp3` — 1–2 s. A distant human cry quickly softened by space. Search “distant frightened scream reverberant no words”.
- [x] `breathing-heavy.mp3` — 2–4 s. Tired, steady breathing after exertion without panic. Search “exhausted human breathing close short”.
- [x] `torch-ignite.mp3` — 0.3–0.8 s. Flint spark, wick catch and a gentle flame flutter. Search “torch flint ignition wick catches”.
- [x] `chest-open.mp3` — 0.7–1.5 s. A creaking wooden lid and a small latch settling. Search “old wooden treasure chest open hinge latch”.
- [x] `potion-drink.mp3` — 0.7–1.5 s. A brief cork pull, liquid sip and bottle tilt. Search “small potion bottle cork uncork sip foley”.
- [x] `magic-dark.mp3` — 0.8–1.8 s. A shadowy spell pulse with a low hollow tail. Search “dark magic pulse hollow low spectral”.
- [x] `magic-ice.mp3` — 0.8–1.8 s. Bright frost crystals spread with a crisp frozen crackle. Search “ice crystals forming crystalline frost crackle”.
- [x] `magic-lightning.mp3` — 0.5–1.2 s. A sharp electrical arc with a short sizzling tail. Search “fantasy lightning arc crackle short”.
- [x] `magic-fire.mp3` — 0.6–1.3 s. A compact flame rush with a clean ignition and soft crackle. Search “magical fire spell ignition burst”.

## Genre and gameplay coverage

These 84 optional one-shots fill the gaps left by the lists above: melee and brawls, themes other than fantasy and sci-fi, common creatures and exploration beats, magic schools, and phone feedback. Only the vault doors (`vault-open` and `vault-close` in light, middle and heavy weights), `sliding-door-heavy` and its close, `safe-dial` and `safe-dial-old` are registered so far. Each other name must be added to `SFX_CUES` in `src/lib/campaign/stageCatalog.ts`, or wired to a UI event, before the game can play it.

### Combat

- [x] `punch.mp3` — 0.2–0.5 s. A single fist landing on a body, for bar brawls and unarmed fights. Search “single body punch impact foley close”.
- [x] `blade-hit.mp3` — 0.3–0.7 s. A blade connecting with its target. `sword` covers the swing or a clash. Search “sword slash flesh hit short no scream”.
- [x] `miss-whoosh.mp3` — 0.2–0.5 s. A swing that finds only air. Search “fast weapon swing whoosh miss”.
- [x] `gun-cock.mp3` — 0.3–0.7 s. A hammer cocked or slide racked before a shot, for western, noir, modern, postapoc and pulp. Search “revolver hammer cock close single”.
- [x] `auto-fire.mp3` — 0.8–1.8 s. A short automatic burst, distinct from the single `gunshot`. Search “short automatic rifle burst no echo”.
- [x] `energy-shield-hit.mp3` — 0.4–1 s. A force field absorbing a hit with a humming deflection. `shield` is wood or metal. Search “sci-fi force field impact deflect hum”.
- [x] `cannon.mp3` — 1–2.5 s. A single cannon shot with a short rolling tail, for pirate, steampunk and boarding actions. Search “ship cannon single shot distant boom”.
- [x] `blunt-hit.mp3` — 0.3–0.7 s. A mace, hammer or club landing with a heavy thud. Search “heavy blunt weapon impact thud”.
- [x] `armor-hit.mp3` — 0.3–0.7 s. A blow glancing off plate. Search “sword strike on plate armor clang”.
- [x] `crossbow.mp3` — 0.4–0.9 s. A crossbow release with a hard mechanical snap, distinct from `arrow`. Search “crossbow trigger release bolt shot”.
- [x] `whip-crack.mp3` — 0.3–0.6 s. **Pulp, western.** Search “single bullwhip crack”.
- [x] `bomb-fuse.mp3` — 1–2.5 s. **Pulp, pirate.** A lit fuse hissing toward a blast. Search “burning fuse sizzle short”.
- [x] `energy-blade.mp3` — 0.5–1.2 s. **Space opera, cyberpunk.** A humming energy blade igniting and swinging. Search “sci-fi energy sword ignite swing hum”.

### Genre signatures

- [x] `steam-hiss.mp3` — **Steampunk.** 0.6–1.5 s. Search “steam pipe valve release hiss short”.
- [x] `vault-open.mp3` — **Modern, noir, cyberpunk, pulp heists. Registered.** 4–4.5 s. The middle weight: a bank vault, safe room or bunker door. A steel handle wheel spins, thick bolts retract and the heavy door swings open. Distinct from the Lost Temple's stone `vault-rotate`.
- [x] `vault-open-light.mp3` — **Registered.** 3–4 s. A smaller strongroom or vault door: a few turns of the handle, lighter bolts and a quicker swing.
- [x] `vault-open-heavy.mp3` — **Registered.** 5 s. A massive facility or high-security warehouse door: grinding gears, a long ratchet, huge bolts withdrawing and a giant door starting to move.
- [x] `sliding-door-heavy.mp3` — **Registered.** 5 s. A huge armored door unlocks and rolls sideways on rails, like a hangar or secure warehouse. Locking bars retract, a warning buzzer sounds, then a deep grinding rumble.
- [x] `sliding-door-heavy-close.mp3` — **Registered.** 5 s. The same armored door rolling shut: a long spinning ratchet, gears grinding, then huge locking bolts clanking into place.
- [x] `vault-close.mp3` — **Registered.** 5 s. The middle weight: the door swings shut with a slam, a motorized lock whirs and one deep clunk seals it.
- [x] `vault-close-light.mp3` — **Registered.** 5 s. A lighter vault door thuds shut, the wheel turns with ratcheting clicks and the bolts slide home.
- [x] `vault-close-heavy.mp3` — **Registered.** 5 s. A massive hinged facility vault door swings shut with a resonant boom, then the wheel ratchets, gears grind and huge bolts drive home. The reverse of `vault-open-heavy`.
- [x] `safe-dial.mp3` — **Safecracking. Registered.** 2.5–3 s. A combination dial turns through fine tumbler clicks, then one heavier click as the lock gives. Search “safe combination dial tumbler clicks unlock”.
- [x] `safe-dial-old.mp3` — **Registered.** 3 s. An old cast iron safe: the dial spun with ratcheting clicks, then the handle turns and the heavy door clunks open.
- [x] `gear-clank.mp3` — **Steampunk.** 0.5–1.2 s. Heavy gears engaging. Search “heavy clockwork gears engage clank”.
- [x] `floorboard-creak.mp3` — **Horror, gothic.** 0.4–1 s. One board giving under weight. Search “single old floorboard creak under weight”.
- [x] `door-slam.mp3` — **Horror.** 0.4–1 s. A hard slam, distinct from the latched `door-close`. Search “heavy door slam hard single”.
- [x] `light-flicker.mp3` — **Horror, cyberpunk.** 0.8–2 s. A failing light buzzing on and off. Search “fluorescent light flicker buzz electrical”.
- [x] `phone-ring.mp3` — **Noir, modern.** 2–4 s. Two rings, no answer. Search “vintage rotary phone ring two rings”.
- [x] `typewriter.mp3` — **Noir, pulp.** 1–2.5 s. A few keystrokes and a carriage bell. Search “typewriter few keystrokes and carriage bell”.
- [x] `hologram.mp3` — **Cyberpunk, sci-fi.** 0.5–1.2 s. A projection flickering on. Search “hologram projection activate digital shimmer”.
- [x] `ftl-jump.mp3` — **Sci-fi, space opera.** 1.5–3 s. A ship leaping to faster-than-light. Search “spaceship hyperspace jump whoosh boom”.
- [x] `geiger.mp3` — **Postapoc.** 1–2.5 s. Clicks rising as radiation climbs. Search “geiger counter clicking rising short”.
- [x] `gong.mp3` — **East Asian.** 3–6 s. One strike with its natural decay. Search “single large gong strike long decay”.
- [x] `flyby.mp3` — **Superhero.** 0.6–1.4 s. Someone passing at superhuman speed. Search “fast superhero flyby air whoosh”.
- [x] `super-landing.mp3` — **Superhero.** 0.8–1.8 s. A hero landing hard enough to crack the pavement. Search “heavy ground impact landing concrete crack”.
- [x] `saloon-doors.mp3` — **Western.** 0.6–1.4 s. Swinging doors flapping shut. Search “saloon swinging doors creak flap”.
- [x] `spurs.mp3` — **Western.** 1–2 s. A few slow steps with jingling spurs. Search “cowboy boots spurs jingle slow steps”.
- [x] `boulder-roll.mp3` — **Pulp.** 2–4 s. A huge stone ball rolling down a passage. Search “giant boulder rolling stone corridor rumble”.
- [x] `bat-swarm.mp3` — **Gothic, horror.** 1.5–3 s. A burst of wings from the rafters. Search “bats swarm flutter burst cave”.
- [x] `lighter-flick.mp3` — **Noir, modern.** 0.4–0.9 s. A metal lighter opening and catching. Search “zippo lighter open flick ignite”.
- [x] `engine-start.mp3` — **Modern, noir, pulp, postapoc.** 1.5–3 s. An engine turning over and catching. Search “car engine start rev short”.
- [x] `car-door.mp3` — **Modern, noir, urban fantasy.** 0.4–0.9 s. A car door closing with a solid thunk. Search “car door close solid single”.
- [x] `helicopter-pass.mp3` — **Modern.** 2–4 s. A helicopter passing overhead. Search “helicopter flyover pass overhead”.
- [x] `robot-servo.mp3` — **Sci-fi, cyberpunk.** 0.5–1.2 s. Servos whirring as a machine moves. Search “robot servo motor movement whir”.
- [x] `kettle-whistle.mp3` — **Cozy.** 1.5–3 s. A kettle coming to the boil. Search “tea kettle whistle rising short”.
- [x] `cat-purr.mp3` — **Cozy.** 1.5–3 s. A content cat close by. Search “cat purring close short”.
- [x] `bamboo-knock.mp3` — **East Asian.** 0.4–1 s. A garden water fountain tipping and knocking on stone. Search “shishi odoshi bamboo fountain knock”.

### Creatures and exploration

- [x] `wings-flap.mp3` — 1–2 s. Large leathery wings taking off, for dragons and gargoyles. Search “large leathery wings flapping takeoff”.
- [x] `hiss.mp3` — 0.6–1.5 s. A large serpent's warning. Search “large serpent hiss close”.
- [x] `wolf-howl.mp3` — 2–4 s. A single distant howl at night. Search “distant lone wolf howl night”.
- [x] `bones-rattle.mp3` — 0.6–1.5 s. Dry bones stirring, for undead and gothic scenes. Search “skeleton bones rattle dry”.
- [x] `water-drip.mp3` — 0.4–1.2 s. A single drip echoing in a cave. Search “single cave water drip echo”.
- [x] `lockpick.mp3` — 1–2 s. Pins clicking under a tension wrench. Search “lockpicking pins clicking tension”.
- [x] `map-unfold.mp3` — 0.6–1.4 s. An old map unrolled on a table. Search “old parchment map unrolled”.
- [x] `glass-clink.mp3` — 0.3–0.8 s. Two tankards meeting in a toast. Search “two tankards clink tavern toast no voices”.
- [x] `branch-snap.mp3` — 0.2–0.5 s. A twig breaking underfoot and giving someone away. Search “single dry twig snap underfoot”.
- [x] `bush-rustle.mp3` — 0.6–1.4 s. Something moving through undergrowth. Search “bush leaves rustle movement short”.
- [x] `portcullis.mp3` — 2–4 s. An iron gate grinding up or slamming down. Search “castle portcullis chain gate raise”.
- [x] `rope-bridge.mp3` — 1.5–3 s. Planks and rope creaking under weight. Search “rope bridge wood planks creak sway”.
- [x] `key-jingle.mp3` — 0.4–1 s. A ring of keys taken from a belt. Search “bunch of old keys jingle”.
- [x] `book-close.mp3` — 0.3–0.7 s. A heavy tome shut with a dusty thump. Search “heavy old book close thump”.
- [x] `bag-rummage.mp3` — 0.8–1.8 s. Digging through a pack for something. Search “rummaging through leather bag items”.
- [x] `ice-crack.mp3` — 0.5–1.5 s. Ice splitting underfoot. Search “frozen lake ice crack under weight”.
- [x] `tree-fall.mp3` — 2–4 s. A tree splintering and crashing down. Search “tree crack splinter fall crash”.
- [x] `rockslide.mp3` — 2–4 s. Rocks tumbling down a slope, larger than `debris`. Search “rockslide stones tumbling down slope”.
- [x] `lava-bubble.mp3` — 1–2.5 s. Thick molten rock bubbling and popping. Search “lava bubbling thick pop”.
- [x] `wagon-wheels.mp3` — 2–4 s. A cart rolling over a rough road, for western and fantasy travel. Search “wooden wagon wheels rolling dirt road”.
- [x] `crowd-cheer.mp3` — 1.5–3 s. A crowd roaring approval at an arena or coronation, with no words. Search “crowd cheer short no words”.

### Magic schools

- [x] `magic-holy.mp3` — 0.8–1.8 s. A warm radiant blessing or smite. Search “holy light spell radiant shimmer”.
- [x] `magic-poison.mp3` — 0.8–1.8 s. A bubbling, hissing toxic spell. Search “poison acid spell bubbling hiss”.
- [x] `magic-earth.mp3` — 0.8–1.8 s. Stone erupting from the ground. Search “earth magic stone burst rumble”.
- [x] `summon.mp3` — 1.5–3 s. A creature or ally called into being. Search “magic summoning swirl portal arrival”.
- [x] `barrier-up.mp3` — 0.6–1.4 s. A magical shield forming, the opposite of `shield-break`. Search “magic barrier shield activate hum”.
- [x] `invisibility.mp3` — 0.6–1.4 s. A figure fading from sight. Search “invisibility spell fade shimmer out”.

### Phone and lobby

These need UI hooks, like `join` in `HostLobby.tsx` and `tap` in `Controller.tsx`.

- [x] `player-leave.mp3` — 0.4–0.9 s. The counterpart to `join`: a soft descending two-note.
- [x] `your-turn.mp3` — 0.3–0.7 s. A gentle ping on a player's phone when it is their move.
- [x] `timer-warning.mp3` — 0.5–1.2 s. A countdown is nearly up. Urgent but not harsh.
- [x] `error.mp3` — 0.2–0.5 s. An invalid action or a lost connection. A soft buzz, gentler than `code-denied`.
- [x] `d20-shake.mp3` — 0.6–1.5 s. Dice rattled in cupped hands before a throw. Search “dice shaking in cupped hands close”.
- [x] `menu-open.mp3` — 0.15–0.4 s. A panel or sheet sliding open. Soft and airy.
- [x] `menu-close.mp3` — 0.15–0.4 s. The matching close, slightly lower.
- [x] `notification.mp3` — 0.3–0.7 s. A new message or prompt arriving on a phone.
- [x] `reconnect.mp3` — 0.4–0.9 s. A player's connection coming back, the counterpart to `error`.

## Story priorities

For general play, start with `impact`, `door-creak`, `magic`, `explosion`, `thunder`, `footsteps`, `sword`, [portal](#first-12-sounds), `creature-roar` and `item-pickup`. All cues below are registered.

## Already added

- [x] `beat.mp3` — Soft story-beat or page-turn transition.
- [x] `heartbeat.mp3` — Double heartbeat for fear and danger moments.
- [x] `rumble.mp3` — Deep impact or environmental shake.

## UI and lobby sounds

All four recordings are present. The game can synthesize them if a file is unavailable.

- [x] `tap.mp3` — Light, unobtrusive interface tap.
- [x] `confirm.mp3` — Warm two-note confirmation.
- [x] `send.mp3` — Quick magical or energetic dispatch whoosh.
- [x] `join.mp3` — Welcoming three-note flourish when a player joins.

## Cinematic stage effects

`flash` and `darkness` currently have synthesized fallbacks. The other missing
stage cues remain silent until a matching file is added.

- [x] `flash.mp3` — Bright magical burst, camera flash, or lightning snap.
- [x] `darkness.mp3` — Descending shadow swell or ominous low whoosh. 0.8–1.8 s. “Descending shadow swell low filtered breath”.

## Doors and entrances

- [x] `door-creak.mp3` — Slow wooden hinge creak.
- [x] `door-open.mp3` — General door latch and opening movement.
- [x] `door-close.mp3` — General door closing with a firm latch.
- [x] `knock.mp3` — Two or three clear knocks on wood.
- [x] `airlock-open.mp3` — Pneumatic seal release and mechanical slide. For Hyperlane, look for pneumatic pressure release as the dock unlocks.
- [x] `airlock-close.mp3` — Mechanical slide followed by a pressure seal.

## Technology and alerts

- [x] `code-beep.mp3` — Short keypad input tone.
- [x] `code-success.mp3` — Clean ascending access-granted chime.
- [x] `code-denied.mp3` — Harsh descending rejection buzz.
- [x] `alarm.mp3` — Short repeating warning alarm.
- [x] `alarm-ship.mp3` — Spaceship red alert: a low pulsing whoop cycling through metal corridors. Use `alarm` for buildings and facilities.
- [x] `siren.mp3` — Urgent emergency siren burst.
- [x] `radio-static.mp3` — Brief radio crackle or transmission breakup.
- [x] `power-up.mp3` — Rising electrical or reactor startup swell. For Signal City, look for transformer rising energy pulse through the skyline.
- [x] `power-down.mp3` — Falling shutdown tone with a fading hum. For Ashfall, look for transformer sputter shutdown when the grid fails.

## Combat and destruction

- [x] `explosion.mp3` — Cinematic blast with a short low-end tail.
- [x] `gunshot.mp3` — Punchy single gunshot without a long echo.
- [x] `shotgun.mp3` — A single shotgun blast with heavy low-end punch and a short rough tail.
- [x] `laser.mp3` — Fast sci-fi energy shot.
- [x] `impact.mp3` — General heavy hit for collisions and blows.
- [x] `debris.mp3` — Falling stones, rubble, or scattered wreckage. 1–2.5 s. “Loose masonry falling stones short tail”. Small fragments after the span gives way.
- [x] `glass-break.mp3` — Sharp window or bottle shatter.
- [x] `sword.mp3` — Fast blade swing or metal clash.
- [x] `arrow.mp3` — Bow release followed by a quick arrow pass.
- [x] `arrow-flyby.mp3` — An arrow whizzing close past the listener, for a near miss. Use `arrow` when someone fires.
- [x] `shield.mp3` — Solid metal or wooden shield block.

## Movement and creatures

- [x] `footsteps.mp3` — Short neutral sequence of approaching footsteps.
- [x] `horse.mp3` — Brief hoofbeats or a horse snort and step.
- [x] `creature-roar.mp3` — Genre-neutral monster roar with no recognizable animal call.
- [x] `whisper.mp3` — Indistinct supernatural whisper with no intelligible words.

## Weather and elements

- [x] `thunder.mp3` — Strong thunder crack with a compact rumble.
- [x] `fire-burst.mp3` — Sudden ignition or magical flame burst.
- [x] `splash.mp3` — Medium water impact.
- [x] `wind-gust.mp3` — Fast gust or air displacement whoosh.

## Magic and the supernatural

The shared `portal` cue is in [the first 12 sounds](#first-12-sounds).

- [x] `magic.mp3` — General magical shimmer or spell release.
- [x] `spell-fail.mp3` — Unstable magical sputter and collapse.
- [x] `heal.mp3` — Gentle restorative shimmer with a soft resolution.

## Traps, locks, and items

- [x] `trap.mp3` — Mechanical trigger followed by a quick snap.
- [x] `lock-click.mp3` — Precise lock, latch, or mechanism click. 0.08–0.25 s. Select a face or lock a world in place. Search “precision brass detent single click”.
- [x] `coin.mp3` — A few coins landing on a hard surface.
- [x] `item-pickup.mp3` — Small rewarding inventory pickup chime.

## Additional story cues

These names are wired into the model tools, beat effects, and the preview lab.
Missing cues stay silent until a recording is supplied. Use short, dry recordings without intelligible speech.

- [x] `reveal.mp3` — Soft dramatic reveal accent. 1–2 s. The full skyline first becomes visible. Search “gentle expansive reveal breath”.
- [x] `discovery.mp3` — Restrained clue or secret-found chime.
- [x] `spell-charge.mp3` — Compact gathering-energy swell.
- [x] `shield-break.mp3` — Barrier crack and collapse.
- [x] `teleport.mp3` — Quick displacement whoosh.
- [x] `glitch.mp3` — Short signal breakup.
- [x] `scan.mp3` — Electronic sweep.
- [x] `radio-call.mp3` — Radio squelch without words.
- [x] `reload.mp3` — Mechanical magazine or chamber movement.
- [x] `ricochet.mp3` — Single deflection whine.
- [x] `ricochet-metal.mp3` — A bullet glancing off steel with a bright ping. Use `ricochet` for stone and rock.
- [x] `footsteps-stone.mp3` — A few hard-floor steps.
- [x] `footsteps-water.mp3` — A few shallow-water steps.
- [x] `footsteps-snow.mp3` — A few packed-snow steps.
- [x] `chain-rattle.mp3` — Short loose-chain movement. For Brass Foundry, look for heavy chain taking tension on the first flywheel turn.
- [x] `page-turn.mp3` — A single paper page, distinct from the generic beat cue.
- [x] `quill-write.mp3` — Brief pen or quill scratch. 0.4–1 s. “Short fountain pen stroke on textured paper”. Optional single accent when the chronicle opens.
- [x] `bell.mp3` — Single bell strike. 4–8 s. Bell in the foreground and cathedral transition. Search “distant single cathedral bell long decay”.
- [x] `clock-tick.mp3` — A few restrained clock ticks.
- [x] `crowd-gasp.mp3` — Brief collective reaction without words.
- [x] `applause.mp3` — Short group applause.
- [x] `intro-rise.mp3` — Optional opening-preview swell. 2–4 s. Optional build toward the first wide shot. Search “cinematic airy swell no drums no hit”.
- [x] `outro-resolve.mp3` — Optional finale-preview resolution. 1.5–3 s. “Quiet warm resolution glass harmonic tail”. Keep it neutral enough to sit over a score.

## File checks

1. Prefer dry WAV masters at 48 kHz, 24-bit when available. Mono works well for objects that move on screen. Stereo suits atmospheric beds and wide transitions. Keep the original source if it arrives in another format.
2. Trim leading silence without cutting off the first click. Check on headphones and small speakers. Avoid clipped attacks, baked-in background music and excessive reverb.
3. Record the source URL, creator, usage terms and any credit line for each download. Keep licenses with the masters outside the public audio folders.
4. Refresh the browser and open `/?debug=1` → **Audio** to check registered files. The debug intro and outro buttons currently trigger `intro-rise` and `outro-resolve`. New cinematic names will need their own triggers before the scene can use them.

**Stop preview** stops active cues, environmental loops and scheduled repeats without changing mixer levels. The recorded, synthesized and missing labels describe file availability. Browser autoplay permission is separate.

| Filename | Creator or recording session | Source URL or original path | License and attribution | Auditioned |
| --- | --- | --- | --- | --- |
| | | | | ☐ |

See [cinematic audio direction](CINEMATIC_AUDIO_CHECKLIST.md) for timing and scene mixes. Continuous loops belong in `public/music/AMBIENCE/` and have their own [ambience inventory](AMBIENCE_ASSET_CHECKLIST.md).
