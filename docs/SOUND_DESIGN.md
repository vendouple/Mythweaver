# Mythweaver — Sound Design Guide

Everything the table hears, and the prompts to generate it again when the tools
get better.

| I want to… | Go to |
| --- | --- |
| Generate or regenerate music | [Generating music](#generating-music), then [The Prompt Book](#the-prompt-book) |
| Generate background places and weather | [Environmental ambience](#environmental-ambience--publicmusicambience) |
| Generate a sound effect | [Sound effects](#sound-effects--publicmusicsfx) |
| Know why a track played | [How music is picked](#how-music-is-picked) |

The table finds its own music. Drop files into the folders below and the
engine does the rest. No code changes or server restart are needed. Refresh
the browser after adding assets: `/api/music` reads the folders, but the client
caches its manifest for the page session.

## Stage preview lab

Open `/?debug=1` for an isolated local sandbox. It does not call models or save
campaign changes. The four tabs cover Scenes, Stage, Audio, and Dice; the theme
selector includes every supported genre.

- Scenes previews the real Worldforge intro with simulated progress and a final
  hold, the lobby, and all six real outro finales. Select again to replay.
- Stage previews beat text, particle effects, and the new shockwave, restorative
  glow, signal glitch, and spotlight accents. Paired presets use optional SFX.
- Audio searches all cues and shows recorded, synthesized, or missing status.
  Missing assets remain harmless. Acoustics apply to the selected environmental bed.
- Stop preview (or Escape) clears active cinematic/effect previews, scheduled
  repeats, SFX, BGM, and ambience. Reset all also restores theme/mood/backdrop.
  Hide leaves the preview running; Gallery reopens the panel.

New CSS accents and camera shake/pulse are suppressed under reduced motion.
The canonical cue list is `src/lib/campaign/stageCatalog.ts`; types, tool schemas,
save/load validation, and debug controls consume it. Stocking instructions are in
`SFX_ASSET_CHECKLIST.md` and `AMBIENCE_ASSET_CHECKLIST.md`.

## How music is picked

```
public/music/BGM/
  lobby/       ← the Gathering — the CALL TO ADVENTURE (join code on screen)
  weaving/     ← the loading interlude while the AI writes the world
  main/        ← general adventuring fallback for every mood
  calm/        ← DM mood: safety, camps, taverns, travel
  tense/       ← DM mood: stealth, standoffs, storm brewing
  adrenaline/  ← DM mood: chases, escapes, heists, races against time
  battle/      ← DM mood: ORDINARY combat — skirmish scale
  boss/        ← DM mood: climactic showdowns — the villain, the endgame
  mystery/     ← DM mood: investigation, ruins, arcane strangeness
  dread/       ← DM mood: horror, something is very wrong
  triumph/     ← DM mood: victory, celebration
  wonder/      ← DM mood: awe, vistas, magic revealed
  somber/      ← DM mood: loss, mourning, quiet aftermath
  outro/               ← generic end credits (fallback for any ending)
  outro-victory/       ← end credits: the party WON
  outro-defeat/        ← end credits: the party lost / died / failed
  outro-bittersweet/   ← end credits: mixed — gains paid for in losses
  outro-escape/        ← end credits: survived by fleeing, threat remains
  outro-draw/          ← end credits: stalemate, neither side prevailed
  outro-cliffhanger/   ← end credits: deliberately unresolved, "to be continued"
```

The AI Dungeon Master sets an ambience mood as the story shifts; the host
screen crossfades to a track from the matching shelf. Empty shelves fall
back gracefully, so you can start small and add moods over time. Loose
files directly in `BGM/` act as a final catch-all pool.

Key fallback chains: `boss → battle → dread → tense → main`,
`battle → adrenaline → tense → main`, `adrenaline → battle → tense → main`.

### The three combat lanes (read this before generating action music)

Action music drifts. A "battle" prompt happily comes back as a
world-ending boss theme one take and a jaunty chase the next — and a shelf
that mixes those moods whiplashes the table mid-fight. So the engine has
**three separate lanes**, and every prompt below is written to hold its lane:

| Shelf | What it scores | Scale | It must NOT feel like |
| --- | --- | --- | --- |
| `adrenaline/` | chases, escapes, heists, races against time | exhilarating | combat, doom, dread |
| `battle/` | ordinary combat encounters | dangerous but human-scale | a final boss, apocalyptic choirs |
| `boss/` | the villain, the endgame confrontation | colossal, overwhelming | a routine skirmish |

When you audition takes, sort by lane ruthlessly: a battle generation that
came out huge and doomy is a great **boss** track — move it, don't trash it.

## Mood cheat sheet

| Shelf | When it plays | The feel in one line |
| --- | --- | --- |
| `lobby` | join code on screen | the eve of an adventure — anticipation with a spark |
| `weaving` | world being generated | creation, expectancy, a swell that never resolves |
| `main` | default adventuring | hopeful wandering with shadows at the edges |
| `calm` | camps, taverns, safety | tender, unhurried, safe |
| `tense` | stealth, standoffs | coiled spring that never releases |
| `adrenaline` | chases, heists, escapes | breathless momentum with a grin |
| `battle` | ordinary combat | punchy, agile, dangerous — human-scale |
| `boss` | endgame showdowns | massive, dark, apocalyptic |
| `mystery` | investigation, ruins | curious and unsettling in equal measure |
| `dread` | horror | glacial creeping wrongness |
| `triumph` | victory | golden dawn after the storm |
| `wonder` | awe, revealed magic | weightless and luminous |
| `somber` | loss, mourning | private, dignified grief |
| `outro-*` | end credits | see the outro section |

## Genre theming (important — read before generating)

The same *mood* wants different *instruments* depending on the campaign. A
lute-and-dulcimer "calm" is perfect for D&D but wrong for a modern spy
thriller. So each mood shelf holds a **genre-neutral root** plus **themed
subfolders one level down**:

```
public/music/BGM/calm/            ← genre-neutral (plays for ANY campaign)
public/music/BGM/calm/fantasy/    ← the "calm-fantasy" shelf
```

**Each campaign picks one theme at start.** D&D is always `fantasy`; Story
Engine campaigns are classified from their premise (see
`src/lib/campaign/musicTheme.ts`). From then on the AI DM only ever sets
*moods*; the engine combines the fixed theme with the current mood:

- It looks for `BGM/<mood>/<theme>/` first.
- If that themed shelf is empty, it **falls back to the neutral
  `BGM/<mood>/` root** — never to another genre's music. A half-stocked
  theme is always safe.

Supported themes: **`fantasy`**, **`scifi`**, **`horror`**, **`noir`**,
**`modern`** (spy / thriller / heist / present-day), **`western`**,
**`postapoc`** (wasteland / after-the-fall), plus the extended set below:
**`cyberpunk`**, **`steampunk`**, **`gothic`**, **`urbanfantasy`**,
**`spaceopera`**, **`pirate`**, **`cozy`**, **`eastasian`**,
**`superhero`**, **`pulp`**. A campaign that matches none (e.g.
slice-of-life) stays themeless and plays the neutral roots.

> These are folder names under each mood: `BGM/<mood>/<theme>/`. Adding a
> new theme is only ever a matter of making folders — see
> `src/lib/campaign/musicTheme.ts` for the classifier keywords that decide
> which campaigns map to each theme.

The winning strategy:

1. Fill the **mood roots** with genre-neutral cinematic tracks — the safety
   net for every campaign and the fallback for every theme.
2. Add themed tracks into `<mood>/<theme>/` for the genres you actually run.

> Adding a new theme is just making folders — no code change. The classifier
> keyword lists in `musicTheme.ts` decide which campaigns map to it.

**Suggested fill order** for empty shelves (most-heard first):
`battle → boss → adrenaline → tense → mystery → triumph → somber → dread → wonder → outro`.

### Extended genres

The seven core themes above cover most campaigns. The ten below are popular
sub-genres that deserve their own shelf when you run them often. Each maps
to a folder name under any mood (`BGM/<mood>/<theme>/`); fill only the ones
you actually use — empty themed shelves always fall back to the neutral mood
root.

| Theme folder | Genre | Distinct audio identity |
| --- | --- | --- |
| `cyberpunk` | Cyberpunk / neon-noir | Darksynth, synthwave, industrial techno, gritty neon-noir electronic (*Cyberpunk RED, Netrunner*). Grittier and more electronic than `scifi`. |
| `steampunk` | Steampunk / gaslight | Clockwork percussion, Victorian orchestral, brass, dark cabaret, electro-swing (*Blades in the Dark, Iron Kingdoms*). |
| `gothic` | Gothic / dark fantasy | Harpsichord, pipe organ, eerie chamber strings, dark choir, slow dirges. `fantasy` is heroic/folk; `gothic` is melancholic and spooky without full modern `horror`. |
| `urbanfantasy` | Urban fantasy | Dark electronic, noir jazz, moody trip-hop (*Vampire: The Masquerade, Monster of the Week*). |
| `spaceopera` | Space opera | Grand, heroic, brass-heavy cinematic orchestral (*Star Wars, Traveller, Mass Effect*). Very different from gritty synth `scifi`. |
| `pirate` | Pirate / nautical | Accordion, sea shanties, acoustic fiddle, wooden percussion, marimba, naval fanfares (*7th Sea, Pirate Borg*). |
| `cozy` | Cozy / pastoral / whimsical | Soft piano, acoustic fingerpicking, wooden flutes, light bells, lo-fi chillhop (*Wanderhome, Ryuutama*). For downtime/campfire where epic `fantasy` is too intense. |
| `eastasian` | East Asian / wuxia / samurai | Guzheng, koto, erhu, shakuhachi, taiko ensembles (*Legend of the Five Rings, Avatar Legends*). |
| `superhero` | Superhero / modern heroic | Hollywood blockbuster brass, driving action strings, guitar/orchestral hybrid, optimistic fanfare (*Masks, Mutants & Masterminds*). Bolder than understated `modern`. |
| `pulp` | Pulp / 1930s expedition | Brassy serial adventure fanfare (Indiana-Jones style), exotic tomb/jungle percussion (*Pulp Cthulhu, Hollow Earth Expedition*). `noir` = dark detective; `pulp` = grand expedition. |

All ten are already wired into the classifier. To use one, add tracks to its
folder under the moods you want, such as `BGM/calm/cyberpunk/`.

## Format & looping

**Cyberpunk** has 22 ElevenLabs Music 2.5 tracks. Each of the 19 non-boss
contexts uses the first brief. Boss uses all three briefs. The pair-based
bulk generator skips this theme. Gameplay cues use the existing crossfade,
and credits have their own endings.

**Format:** mp3 (ogg/m4a/wav also work). For the remaining themes and neutral
folders, **six tracks per shelf** is the
target, and 2–3 already work — the engine shuffles within a shelf and crossfades between tracks.

**Looping is automatic.** Tracks do **not** need to loop cleanly on their
own: the bard begins crossfading into the next track (or back into the same
one) ~4.5 s before the current track ends. Because of this:

- **Don't write loop rules into prompts.** No "seamless loop feel", "no
  big intro or outro", "no fade to silence" — the crossfade already handles
  all of that, and those constraints flatten the music into background
  paste. Let each take breathe, build, and end however it wants.
- **Cull at audition time instead:** skip takes whose final ~10 s are dead
  silence (the gap plays before the crossfade catches it). Everything else
  — fade-outs, big endings, slow intros — loops fine.
- Everything must be **instrumental** — vocals fight the narrator
  (wordless vocalise or choir *used as an instrument* is fine).

## Generating music

The prompts describe the music and name no tool, so they should carry over as
the models improve. What a tool accepts will change. These were the limits in
late 2026 (from third-party guides; check them again before a big run):

| Tool | Prompt field | Negatives |
| --- | --- | --- |
| Suno v6 | Style, 1,000 characters | separate Exclude field, 1,000 characters |
| ElevenLabs Music | one free-text prompt | negative styles in a composition plan; in a plain prompt, end with "Avoid: …" |

### How a shelf is filled

Each automatically generated shelf has **three different prompts** for its six slots. Suno returns two
songs per request, so each prompt fills one pair:

| Prompt | Slots |
| --- | --- |
| 1 | 1–2 |
| 2 | 3–4 |
| 3 | 5–6 |

With a tool that returns one song at a time, run each prompt twice.

1. Paste the prompt as the **Style** and tick **Instrumental**.
2. Paste the **Exclude** list: the global one below, then the shelf's, then the
   genre's from the palette list.
3. Listen in the shelf's lane. A battle take that came out boss-sized belongs in
   `boss/`, so move it there.
4. If both takes miss, change one thing (lead instrument, tempo or scene) and
   run it again. Changing everything at once hides what helped.

`docs/SongBulkGeneration.py` does steps 1 and 2 for every empty pair and reads
the prompts and Exclude lists straight from this file. Its `MODEL` constant
still says `V5_5`; when your API offers a newer model, put that name there first.

### Regenerating with a better model

The bulk script only fills empty or damaged pairs, so existing music is safe.
To replace a shelf:

1. Generate one test pair and compare it with the old tracks at the same volume.
2. If it wins, move that shelf's old files out of `public/music/BGM/`.
3. Run `python docs/SongBulkGeneration.py --dry-run` and check that the plan
   lists only that shelf.
4. Run it without `--dry-run`. Keep the old files until you have listened.

### Writing or editing a prompt

Every prompt follows the same order, because early words weigh most:

> scene and genre, tempo and key, lead instruments, what they do, one image, energy and mix, instrumental

- **Name one tempo and one key.** A range gives an average song.
- **Say what you want.** "No choir" in a style prompt tends to summon a choir.
  Put unwanted things in Exclude.
- **Commit.** "Harp or dulcimer" is sent as written, and the model plays both.
- **Give each of the three a different lead, tempo and scene.** Same shelf, three
  different evenings.
- **Describe the sound, never an artist, film or song.** Tools reject names.
- **Keep the last phrase.** It holds the shelf's energy and leaves room for the
  narrator.
- **Never exclude something the prompt asks for.**
- Keep each prompt on one numbered line, or the bulk script cannot read it.

---

# The Prompt Book

One section per shelf: the neutral root first, then every genre. Prompts 1, 2
and 3 fill slots 1–2, 3–4 and 5–6.

**Exclude, always:** lyrics, spoken word, rapping

### Genre palettes

Reference for editing. Add the genre's Exclude list to the shelf's.

- **fantasy** — sweeping heroic folk-orchestral: harp, hammered dulcimer, lute, wooden flute, fiddle, war horns, frame drums, lush strings, choir for the big moments. Mythic and warm. Exclude: synthesizer, drum machine, electric guitar, saxophone, modern pop production.
- **scifi** — cinematic analog-synth score: warm pads, vintage arpeggiators, sub bass, glassy digital bells, electric piano, hybrid strings. Chrome and starlight, cool and clean. Exclude: accordion, banjo, medieval instruments, lo-fi hiss, gritty industrial noise.
- **horror** — modern horror scoring: detuned strings, prepared piano, bowed metal, breathy choir, music box, deep drones, analog pulse. Sparse and wrong. Exclude: comedy music, pop melody, dance beat, heroic fanfare.
- **noir** — smoky film-noir jazz: muted trumpet, clarinet, saxophone, brushed drums, upright bass, lounge piano, vibraphone, strings. A rain-slick 1940s city. Exclude: synthesizer, drum machine, distorted guitar, modern pop production.
- **modern** — sleek thriller hybrid: pulsing synth bass, taut strings, processed percussion, felt piano, muted electric guitar, cool jazz colours for capers. Exclude: medieval instruments, accordion, banjo, 8-bit sounds, superhero fanfare.
- **western** — widescreen frontier myth: twang and Spanish guitar, harmonica, whistle, fiddle, banjo, mariachi trumpet, mission bells, hoofbeat percussion. Dusty and vast. Exclude: synthesizer, EDM drums, saxophone, modern country pop.
- **postapoc** — gritty wasteland score: junkyard percussion, detuned and slide guitar, duduk, kalimba, tape-warped drones, raw bass. Rust, dust and stubborn hope. Exclude: polished pop production, harpsichord, sparkling synthwave, big-band swing.
- **cyberpunk** — darksynth, synthwave and industrial techno: heavy bass design, analog arpeggios, rain-slick pads, drum machines, glitch textures. Grimy neon electricity. Exclude: medieval instruments, acoustic folk, banjo, harpsichord, big-band swing.
- **steampunk** — Victorian clockwork orchestral: ratchet percussion, brass band, strings, accordion, clarinet, tuba, music box, a cabaret wink. Gears, steam and gaslight. Exclude: synthwave, drum machine, distorted guitar, trap hi-hats.
- **gothic** — dark romantic chamber music: pipe organ, harpsichord, eerie strings, dark choir, cimbalom, tolling bells, haunted waltzes. Velvet-dark grandeur. Exclude: synthesizer, drum machine, electric guitar, saxophone, tropical percussion.
- **urbanfantasy** — the city's hidden magic after midnight: trip-hop beats, upright bass, flugelhorn, clarinet, tremolo guitar, vibraphone, dark pads. Exclude: medieval fair music, banjo, bright pop EDM, country guitar.
- **spaceopera** — golden-age galactic film score: heroic brass, sweeping romantic strings, choir, celesta, harp, playful woodwinds, timpani. Exclude: drum machine, dubstep bass, lo-fi hiss, country guitar.
- **pirate** — swashbuckling nautical folk-orchestral: fiddle, accordion, concertina, tin whistle, bouzouki, deck-stomp percussion, naval brass. Salt-sprayed and rowdy. Exclude: synthesizer, drum machine, electric guitar, saxophone.
- **cozy** — hearth-light pastoral folk: felt piano, nylon guitar, ukulele, glockenspiel, wooden flute, clarinet, light bells, soft lo-fi beats, warm cello. Exclude: heavy distortion, epic trailer drums, horror textures, aggressive brass.
- **eastasian** — cinematic wuxia and samurai scoring: guzheng, koto, pipa, shamisen, erhu, shakuhachi, dizi, taiko, temple bells, silk strings with orchestra. Exclude: bagpipes, accordion, harpsichord, banjo, European medieval instruments.
- **superhero** — modern blockbuster: towering brass, driving string ostinatos, hybrid percussion, electric guitar, funk grooves for street level, anthem themes. Exclude: medieval instruments, accordion, banjo, lo-fi hiss.
- **pulp** — 1930s matinee serial: big-band brass, swashbuckling strings, jungle drums, xylophone, tomb-echo percussion, mysterious woodwinds. The grand expedition. Exclude: synthesizer, drum machine, electric guitar, EDM drums, modern pop production.

## `lobby/` — the Gathering (the call to adventure)

This shelf is the eve of a journey, playing while heroes join and the code is on
the TV. Warm, yes; sleepy, never.

**Exclude:** sad ballad, ambient drone, aggressive metal, EDM drop

**Neutral — `BGM/lobby/`**
1. Uplifting cinematic prelude for a party gathering before a journey, 96 bpm in D major, felt piano pulse under warm strings, a rising four-note horn motif passed to solo violin, brushed snare and soft toms joining halfway, maps unrolled and bags packed at dawn, building in layers to a bright open peak, wide cinematic mix, instrumental
2. Warm acoustic gathering theme, 90 bpm in G major, fingerpicked guitar and hand claps, solo cello singing the tune, clarinet and violin joining like friends arriving one by one, soft kick drum entering late, a long table filling up the night before departure, building in layers to a bright open peak, wide cinematic mix, instrumental
3. Bright hybrid prelude, 104 bpm in A Lydian, sparkling marimba ostinato, pulsing synth bass, French horns opening in wide fifths, strings lifting every eight bars, a compass needle settling and a door swinging open on morning, building in layers to a bright open peak, wide cinematic mix, instrumental

**Fantasy — `BGM/lobby/fantasy/`**
1. Heroic folk-orchestral overture, 100 bpm lilting 6/8 in D Mixolydian, hammered dulcimer and harp running over marching bodhran, low whistle stating a rising heroic tune that French horns take up, full strings opening on the last statement, banners snapping above a waking castle town, building in layers to a bright open peak, wide cinematic mix, instrumental
2. Tavern-eve folk dance, 112 bpm reel in G major, fiddle and wooden flute trading verses, bouzouki strum, bodhran and foot stamps, small horn section joining the last round, strangers becoming companions over a spilled map, building in layers to a bright open peak, wide cinematic mix, instrumental
3. Stately quest summons, 84 bpm in A Dorian, solo French horn call answered from a far hill, harp arpeggios, deep frame drums, men's humming choir under broad strings, riders arriving through morning mist at an old stone keep, building in layers to a bright open peak, wide cinematic mix, instrumental

**Scifi — `BGM/lobby/scifi/`**
1. Hopeful analog-synth prelude, 104 bpm in E major, a clean vintage arpeggiator climbing over warm polysynth pads and round sub bass, glassy bell melody doubled by soft violas, gated pulse tightening like a launch countdown, crew boarding a gleaming starship at first light, building in layers to a bright open peak, wide cinematic mix, instrumental
2. Docking-bay prelude, 98 bpm in C Mixolydian, bubbling modular sequence, warm electric piano, crisp electronic snaps, a gliding lead synth with a friendly tune, launch crews checking lights along a kilometre of hull, building in layers to a bright open peak, wide cinematic mix, instrumental
3. Slow orbital sunrise prelude, 84 bpm in D-flat major, wide evolving pads, solo cello through long reverb, pulses entering one register at a time, soft timpani-like synth hits, a planet's edge turning gold beneath the station, building in layers to a bright open peak, wide cinematic mix, instrumental

**Horror — `BGM/lobby/horror/`**
1. Uneasy horror overture, 72 bpm waltz in C minor, a detuned music box repeating a beckoning tune over prepared-piano thuds and a hollow bowed-bass drone, breathy string harmonics creeping closer each cycle, a slow forward tread, an invitation handed over at a dark front door, building in layers to an uneasy open peak, wide cinematic mix, instrumental
2. Sinister fairground overture, 88 bpm waltz in E minor, wheezing calliope and toy piano, plucked bass, a woodblock limp in the beat, strings leaning flat at each cadence, lanterns lighting themselves along an empty midway, building in layers to an uneasy open peak, wide cinematic mix, instrumental
3. Night-drive horror prelude, 80 bpm in B minor, a throbbing analog bass note, distant bell-like synth melody, tape hiss, bowed cymbal swells, headlights finding a road sign with the town's name scratched away, building in layers to an uneasy open peak, wide cinematic mix, instrumental

**Noir — `BGM/lobby/noir/`**
1. Slinky 1940s film-noir jazz prelude, 102 bpm swung in G minor, walking upright bass and brushed snare, muted trumpet carrying a confident hook answered by smoky clarinet, vibraphone chords and lounge piano fills, a fresh case file sliding across the desk while neon rain falls, building in layers to a bright open peak, wide cinematic mix, instrumental
2. Late-train noir prelude, 120 bpm in C minor, brushed train rhythm, tenor sax playing a restless tune, piano stabs, bowed bass slides, vibraphone glints, a stranger stepping off the last carriage with one suitcase, building in layers to a bright open peak, wide cinematic mix, instrumental
3. Big-band noir overture, 92 bpm slow swing in A minor, low trombones in close harmony, growling plunger trumpet, hi-hat shuffle, clarinet run at every turn, marquee bulbs warming up above a crowded nightclub, building in layers to a bright open peak, wide cinematic mix, instrumental

**Modern — `BGM/lobby/modern/`**
1. Sleek spy-thriller prelude, 108 bpm in F-sharp minor, a driving analog bass pulse, tight staccato violins and ticking hi-hat programming, felt piano planting a cool five-note motif that muted electric guitar develops, team gearing up in a glass tower as the skyline lights, building in layers to a bright open peak, wide cinematic mix, instrumental
2. Mediterranean caper prelude, 104 bpm in A minor, nylon guitar riff, bongos and shaker, plucked double bass, cool flute line, brushed electronic beat, five specialists taking separate tables at one harbour cafe, building in layers to a bright open peak, wide cinematic mix, instrumental
3. Slow-burn mission prelude, 88 bpm in D minor, granular pulse, deep tom hits, solo viola melody, distorted bass swells, bright piano octaves breaking through at the end, cargo ramp lowering onto a dark runway, building in layers to a bright open peak, wide cinematic mix, instrumental

**Western — `BGM/lobby/western/`**
1. Bright frontier prelude, 104 bpm train-beat in G major, ambling baritone guitar and brushed snare, harmonica and fiddle trading a hopeful tune, strings opening wide on the second pass, a mission bell far behind, saddling up at sunrise with dust hanging in the light, building in layers to a bright open peak, wide cinematic mix, instrumental
2. Campfire-start western prelude, 84 bpm in C major, banjo rolls and jaw harp, upright bass, harmonica tune picked up by men's humming, light boot stomps, coffee boiling before a long cattle trail, building in layers to a bright open peak, wide cinematic mix, instrumental
3. Widescreen iron-horse overture, 120 bpm in A major, snare like steam pistons, bold strings and horns, trumpet melody riding above twang guitar, tubular bell, the first train rolling into a half-built town, building in layers to a bright open peak, wide cinematic mix, instrumental

**Postapoc — `BGM/lobby/postapoc/`**
1. Gritty hopeful wasteland prelude, 94 bpm in A minor turning to C major, kalimba and dusty detuned guitar over a scrap-metal heartbeat, worn tape-saturated pads, a resolute cello line climbing out of the haze, survivors loading packs at the settlement gate with daylight behind them, building in layers to a bright open peak, wide cinematic mix, instrumental
2. Scavenger work-song prelude, 100 bpm in E Dorian, hand claps and pipe percussion, bottleneck guitar riff, low group humming, jaw harp, bass drum made from an oil barrel, a convoy being loaded from salvaged parts, building in layers to a bright open peak, wide cinematic mix, instrumental
3. Radio-at-dawn prelude, 82 bpm in G major, a warbling old transistor tone turning into a full string melody, soft piano, ticking metal, slow rock kit entering, the first clear broadcast in twenty years, building in layers to a bright open peak, wide cinematic mix, instrumental

**Cyberpunk — `BGM/lobby/cyberpunk/`**
1. Neon synthwave prelude, 110 bpm in B minor, pulsing sidechained darksynth bass, gated-reverb snare and crisp retro drum machine, glowing sixteenth-note arpeggios, a yearning saw lead rising through rain-slick pads, the crew meeting in a crowded neon bar before the big run, building in layers to a bright open peak, wide cinematic mix, instrumental
2. Backroom-deal prelude, 98 bpm in G minor, breakbeat with vinyl grit, fretless bass, icy bell synth hook, chopped pad stutters, long reverb snare, chrome fingers sliding a datachip across a noodle counter, building in layers to a bright open peak, wide cinematic mix, instrumental
3. Highway-to-the-core prelude, 124 bpm in E minor, rolling sixteenth bass, bright poly-synth chords, arpeggios rising by octave, tom fills, soaring lead held for the last chorus, night traffic pouring towards a glowing arcology, building in layers to a bright open peak, wide cinematic mix, instrumental

**Steampunk — `BGM/lobby/steampunk/`**
1. Gaslight clockwork overture, 106 bpm in E-flat major, ticking ratchets and anvil taps setting the beat, small brass band and pizzicato strings trading a jaunty upward tune, accordion and music box answering with a cabaret wink, airships straining at their moorings in dawn steam, building in layers to a bright open peak, wide cinematic mix, instrumental
2. Travelling-fair overture, 120 bpm polka in C major, tuba oompah, piccolo and clarinet chasing each other, glockenspiel and hand-cranked organ, cymbal hits like pistons, inventors unveiling impossible machines beneath striped canvas, building in layers to a bright open peak, wide cinematic mix, instrumental
3. Expedition-society prelude, 90 bpm march in G major, solo cornet over plucked strings, snare rudiments, celesta gears, noble cello countermelody, brass swelling, a brass-hulled submersible lowered into the harbour, building in layers to a bright open peak, wide cinematic mix, instrumental

**Gothic — `BGM/lobby/gothic/`**
1. Gothic chamber overture, 88 bpm in C-sharp minor, rolling harpsichord arpeggios over cellos and a deep pipe-organ pedal, solo viola singing an eager mournful theme, a distant tower bell marking each phrase, violins swirling higher, a black carriage waiting in the fog with its lamps lit, building in layers to a dark, grand open peak, wide cinematic mix, instrumental
2. Masked-ball overture, 126 bpm waltz in D minor, swirling violins, harpsichord continuo, sly bassoon, pizzicato cellos, horns darkening the middle strain, guests in black silk arriving at a house that rarely opens, building in layers to a dark, grand open peak, wide cinematic mix, instrumental
3. Pilgrim's-road overture, 72 bpm in G minor, low men's choir humming, cello drone, solo violin in wide mournful leaps, funeral bell softened by harp, organ entering for the close, a cathedral spire rising from moorland rain, building in layers to a dark, grand open peak, wide cinematic mix, instrumental

**Urbanfantasy — `BGM/lobby/urbanfantasy/`**
1. Midnight urban-fantasy prelude, 96 bpm trip-hop groove in E minor, dusty breakbeat and upright bass, tremolo guitar shimmer, muted flugelhorn calling a sly rising phrase over dark velvet pads, small glints of celesta like sparks, the city's hidden world waking under humming streetlights, building in layers to a bright open peak, wide cinematic mix, instrumental
2. Night-market prelude, 104 bpm in B Dorian, dubby bass, hand drums and finger cymbals, clarinet weaving a sly tune, warm analog chords, tram-bell glints, stalls of charms appearing beneath a railway arch, building in layers to a bright open peak, wide cinematic mix, instrumental
3. Rooftop-coven prelude, 84 bpm in G minor, sampled choir chords on a dusty beat, wah guitar, solo violin with street-busker grit, rising sub pulse, candle flames steady in high wind above the traffic, building in layers to a bright open peak, wide cinematic mix, instrumental

**Spaceopera — `BGM/lobby/spaceopera/`**
1. Grand space-opera overture, 104 bpm march in B-flat major, heroic trumpets and horns announcing a leaping fanfare, sweeping romantic violins carrying the second theme, rolling timpani, harp flourishes and bright glockenspiel, a fleet assembling against a field of stars, building in layers to a bright open peak, wide cinematic mix, instrumental
2. Farewell-to-homeworld overture, 78 bpm in D major, solo horn over tremolo strings, oboe answering, harp and soft choir widening the sky, brass arriving nobly at the peak, one small ship lifting from a moonlit farm, building in layers to a bright open peak, wide cinematic mix, instrumental
3. Starfighter-squadron overture, 126 bpm in C major, crisp snare, trumpets in quick triplets, violin runs, low-brass counter-tune, piccolo sparkle, pilots sprinting across a hangar towards open cockpits, building in layers to a bright open peak, wide cinematic mix, instrumental

**Pirate — `BGM/lobby/pirate/`**
1. Swashbuckling nautical overture, 108 bpm 6/8 jig in D Dorian, rollicking fiddle and accordion, stamping deck-board percussion and tambourine, tin whistle tossing a cheeky tune to warm low brass, a full-crew sway on the final round, cargo swinging aboard at first light, building in layers to a bright open peak, wide cinematic mix, instrumental
2. Portside-tavern overture, 126 bpm reel in A Mixolydian, concertina, fiddle, spoons and barrel thumps, bouzouki strum, group whistles, a brass flourish at the end, a captain signing a crew by candlelight, building in layers to a bright open peak, wide cinematic mix, instrumental
3. Dawn-tide overture, 80 bpm in F major, low strings swelling like surf, solo tin whistle, slow capstan drum, horns opening the harbour mouth, fiddle rising as the mainsail drops and catches, building in layers to a bright open peak, wide cinematic mix, instrumental

**Cozy — `BGM/lobby/cozy/`**
1. Warm pastoral folk prelude, 92 bpm in F major, fingerpicked nylon guitar and felt piano, soft shaker and mellow lo-fi kick, glockenspiel doubling a tender rising melody on wooden flute, hummed cello underneath, bread and blankets packed for a small adventure, building in layers to a bright open peak, wide cinematic mix, instrumental
2. Market-morning prelude, 104 bpm in D major, ukulele strum, whistling, upright bass and brushed snare, toy piano answering clarinet, light hand claps, neighbours setting out baskets beneath bright awnings, building in layers to a bright open peak, wide cinematic mix, instrumental
3. Rainy-day-plan prelude, 80 bpm in E-flat major, lo-fi drums with soft swing, warm electric piano, nylon guitar tune, tiny music-box echoes, cello joining, friends drawing a treasure map at a kitchen table, building in layers to a bright open peak, wide cinematic mix, instrumental

**Eastasian — `BGM/lobby/eastasian/`**
1. East-Asian cinematic prelude, 94 bpm in D pentatonic, bright guzheng rolls and plucked koto figures, light taiko and woodblock pulse, a hopeful dizi melody joined by erhu in octaves, silk-soft strings swelling beneath, lanterns lit at a mountain village gate as travellers gather, building in layers to a bright open peak, wide cinematic mix, instrumental
2. Festival-road prelude, 112 bpm in G pentatonic, bright shamisen riff, small hand drums and bamboo clappers, bamboo flute tune, group taiko swelling behind, paper kites and travelling players filling the road, building in layers to a bright open peak, wide cinematic mix, instrumental
3. Master-and-student prelude, 72 bpm in A minor pentatonic, solo guqin, breathy xiao flute, slow frame drum, strings opening in parallel lines, one bright temple bell, a sword wrapped in cloth handed across a doorway, building in layers to a bright open peak, wide cinematic mix, instrumental

**Superhero — `BGM/lobby/superhero/`**
1. Modern blockbuster prelude, 112 bpm in D major, driving spiccato strings and hybrid toms, bold low brass stating three notes of an anthem that grows longer with every pass, palm-muted electric guitar pulse, bright trumpets at the crest, a team suiting up as sunrise hits the tower, building in layers to a bright open peak, wide cinematic mix, instrumental
2. Newsroom-rush superhero prelude, 124 bpm in E major, bustling pizzicato, snare brushes, bright trumpet riffs, funky electric bass, strings leaping upward, a red signal lighting while an ordinary commuter loosens a tie, building in layers to a bright open peak, wide cinematic mix, instrumental
3. Brooding rooftop superhero prelude, 86 bpm in F minor, deep cello pulse, distant brass calls, electronic heartbeat, piano in low octaves, a major-key horn breaking through at the crest, a watcher standing above rain-bright streets, building in layers to a bright open peak, wide cinematic mix, instrumental

**Pulp — `BGM/lobby/pulp/`**
1. 1930s adventure-serial overture, 116 bpm in E-flat major, brassy big-band fanfare and galloping snare, swashbuckling string runs, jungle drums under a globe-trotting trumpet tune, clarinet and xylophone mischief between phrases, a silver seaplane warming its engines at the dock, building in layers to a bright open peak, wide cinematic mix, instrumental
2. Museum-basement pulp prelude, 92 bpm in A minor, sly bass clarinet, pizzicato strings, soft timpani, muted trumpets unfolding a mysterious tune, harp shimmer, a crate marked with a forbidden seal pried open at midnight, building in layers to a bright open peak, wide cinematic mix, instrumental
3. Airfield-dash pulp overture, 138 bpm in F major, racing snare and woodblock, trumpet section in tight harmony, swooping violins, trombone slides, cymbal crescendo, a daredevil crew running for a biplane already rolling, building in layers to a bright open peak, wide cinematic mix, instrumental

## `weaving/` — the loading interlude

A world being written into existence: gathering threads and a swell that never
resolves.

**Exclude:** heavy drum kit, pop structure, final cadence

**Neutral — `BGM/weaving/`**
1. Arcane creation soundscape, slow free time around 60 bpm in D Lydian, a deep cello drone with evolving synth pads, celesta notes appearing one at a time and slowly linking into a pattern, reversed swells and wordless choir hum gathering, a world being written line by line, a gradual swell that stays open at the end, spacious mix, instrumental
2. Star-map piece, 72 bpm in A major, interlocking marimba and harp patterns, one new voice each cycle, breathing string harmonics, soft low pulse, points of light joined by lines until a shape appears, a gradual swell that stays open at the end, spacious mix, instrumental
3. Deep-earth creation piece, 54 bpm in C minor, bowed bass and frame drum far below, clay-pot percussion, viola tones braiding upward, glass harmonica light at the top, mountains rising out of still water, a gradual swell that stays open at the end, spacious mix, instrumental

**Fantasy — `BGM/weaving/fantasy/`**
1. Arcane loom-song for orchestra, slow 6/8 near 60 bpm in E Dorian, harp and celesta threads interlacing over a cello drone, wordless choir entering in soft layers, a low whistle fragment returning longer each time, distant horns glinting, a world spun thread by thread on a great loom, a gradual swell that stays open at the end, spacious mix, instrumental
2. Dwarven-forge creation piece, 66 bpm in D minor, soft anvil pings in slow pattern, low men's humming, cello and bass clarinet, harp sparks, horns glowing warmer each cycle, a land hammered out of raw gold, a gradual swell that stays open at the end, spacious mix, instrumental
3. Storyteller's prologue, 74 bpm in F Lydian, plucked lute repeating a gentle figure, wooden flute adding ornaments, viola countermelody, hand drum entering like a page turned, pictures coming alive in the margins of an old book, a gradual swell that stays open at the end, spacious mix, instrumental

**Scifi — `BGM/weaving/scifi/`**
1. Sci-fi genesis soundscape, 70 bpm in A Lydian, a single sine tone multiplying into slow interlocking arpeggios, glassy digital bells, granular shimmer and warm evolving pads over sub bass, soft strings dawning late, a universe compiling itself star by star, a gradual swell that stays open at the end, spacious mix, instrumental
2. Deep-signal piece, 64 bpm in C-sharp minor, sonar-like tones answering each other across the stereo field, slow choir-like synth, rising harmonic series, low pulse doubling in rate, a dormant array waking dish by dish, a gradual swell that stays open at the end, spacious mix, instrumental
3. Terraforming piece, 86 bpm in G Lydian, plucked modular sequence with small random changes, warm analog brass, water-like granular texture, strings opening upward, green spreading across a grey world in accelerated time, a gradual swell that stays open at the end, spacious mix, instrumental

**Horror — `BGM/weaving/horror/`**
1. Horror creation soundscape, glacial free time around atonal string clusters, bowed metal and breathy choir gathering above sub-bass swells, a music-box fragment surfacing and sinking, low piano strings scraped by hand, something vast taking shape beneath the floorboards, a gradual swell that stays open at the end, spacious mix, instrumental
2. Ritual-gathering piece, 50 bpm in D-sharp minor, slow skin drum, low humming choir in half-steps, reed-organ breath, bowed saw rising by quarter-tones, candles appearing one after another in a flooded chapel, a gradual swell that stays open at the end, spacious mix, instrumental
3. Dream-forming piece, free time, warped tape loop of an old waltz, detuned celesta, sub-bass swelling beneath, reversed piano notes blooming into sour chords, a familiar hallway growing one extra door, a gradual swell that stays open at the end, spacious mix, instrumental

**Noir — `BGM/weaving/noir/`**
1. Noir scene-setting piece, slow rubato near 64 bpm in B-flat minor, low clarinet and vibraphone laying out a melody in scattered pieces, brushed cymbal like rain on glass, bowed upright bass, muted trumpet finishing one more phrase each time around, a case assembling itself clue by clue, a gradual swell that stays open at the end, spacious mix, instrumental
2. Darkroom-photograph piece, 72 bpm in D minor, slow bossa pulse on brushes, flute and vibraphone in unison, smoky low strings, piano chords developing like an image, a face appearing gradually in red light, a gradual swell that stays open at the end, spacious mix, instrumental
3. Skyline-at-dusk piece, 58 bpm in A-flat minor, solo alto sax over sustained strings, harp glissando like lift cables, distant trombone swells, soft bass footsteps, city windows switching on floor by floor, a gradual swell that stays open at the end, spacious mix, instrumental

**Modern — `BGM/weaving/modern/`**
1. Modern briefing soundscape, 84 bpm in C minor, a quiet synth pulse gaining one layer at a time, felt piano notes landing like pins on a board, ticking processed percussion, string harmonics tightening to a low brass bloom, scattered intelligence resolving into a single plan, a gradual swell that stays open at the end, spacious mix, instrumental
2. Data-assembly piece, 110 bpm in A minor, dry electronic clicks, rolling marimba-like synth pattern, violins in short overlapping loops, sub bass rising underneath, satellite tiles snapping together into one image, a gradual swell that stays open at the end, spacious mix, instrumental
3. Quiet-recruitment piece, 68 bpm in E minor, lone piano ostinato, warm bass drone, solo cello telling a longer story each pass, distant drum swells, dossiers opened one at a time in lamplight, a gradual swell that stays open at the end, spacious mix, instrumental

**Western — `BGM/weaving/western/`**
1. Frontier legend-telling soundscape, slow 60 bpm in E minor, long reverb guitar notes over tremolo strings, a lonesome human whistle calling from far off, harmonica breath and mission-bell glints, low drum like distant hooves gathering, a tall tale carried across the plains by wind, a gradual swell that stays open at the end, spacious mix, instrumental
2. Railway-survey piece, 88 bpm in D Mixolydian, hammered-dulcimer pattern, soft anvil on the offbeat, fiddle drones widening into strings, low brass sunrise, iron track reaching across an empty map, a gradual swell that stays open at the end, spacious mix, instrumental
3. Desert-spirits piece, 52 bpm in A minor, cedar flute, rattles and a deep frame drum, bowed guitar shimmer, strings moving like heat, stars wheeling over red stone before anyone gave the place a name, a gradual swell that stays open at the end, spacious mix, instrumental

**Postapoc — `BGM/weaving/postapoc/`**
1. Wasteland genesis soundscape, 62 bpm in F minor, dusty tape drones and resonating scrap metal, a fragile kalimba melody missing notes and slowly regaining them, duduk breathing above, a deep heartbeat drum entering halfway, the old world remembered while a new one is built from its pieces, a gradual swell that stays open at the end, spacious mix, instrumental
2. Seed-vault piece, 70 bpm in D major, hesitant thumb-piano pattern, warm bowed vibraphone, plucked bass, soft violin harmonics turning towards a tune, drips becoming rhythm, first leaves opening under a cracked dome, a gradual swell that stays open at the end, spacious mix, instrumental
3. Machine-revival piece, 90 bpm in E minor, sputtering generator rhythm steadying itself, bass guitar growl, struck pipes, organ-like drones, rising slide guitar, lamps flickering on across a buried city, a gradual swell that stays open at the end, spacious mix, instrumental

**Cyberpunk — `BGM/weaving/cyberpunk/`**
1. Cyberpunk boot-sequence soundscape, 80 bpm in D minor, a distorted sub drone waking under stuttering data glitches, arpeggios flickering on one by one like windows in a tower, neon-washed pads widening, a filtered kick rising from underneath, a megacity compiling itself out of digital rain, a gradual swell that stays open at the end, spacious mix, instrumental
2. Identity-upload piece, 68 bpm in G minor, chopped choral pad, slow digital heartbeat, glassy FM bells, bass swelling in long arcs, stuttered fragments aligning into one melody, a mind opening its eyes inside the net, a gradual swell that stays open at the end, spacious mix, instrumental
3. Factory-floor genesis piece, 116 bpm in A minor, techno kick heard through walls, metallic polyrhythms joining one by one, acid line slowly opening, robotic arms building a street section by section, a gradual swell that stays open at the end, spacious mix, instrumental

**Steampunk — `BGM/weaving/steampunk/`**
1. Steampunk invention piece, 76 bpm accelerating gently in G minor, single ratchets and cogs locking together into an intricate clockwork rhythm, pizzicato strings winding tighter, music box and soft brass handing a phrase upward, steam pressure hissing, a great engine being born in a dark workshop, a gradual swell that stays open at the end, spacious mix, instrumental
2. Orrery piece, 60 bpm 3/4 in A-flat major, music-box planets turning at different speeds, celesta, string harmonics, low bassoon orbit, brass chorale growing at the centre, a mechanical cosmos wound by a single key, a gradual swell that stays open at the end, spacious mix, instrumental
3. Telegraph piece, 104 bpm in D minor, tapping code rhythms passed between woodblocks and strings, urgent clarinet, piano hammering lightly, horns joining the message, news racing along wires to a waiting empire, a gradual swell that stays open at the end, spacious mix, instrumental

**Gothic — `BGM/weaving/gothic/`**
1. Gothic conjuration piece, slow 58 bpm in F minor, low pipe-organ drone and murmuring violas, a fragile harpsichord figure repeating with one new note each time, distant boys' choir hum swelling, a quill-like flutter of high violins, destiny written into a grimoire by candlelight, a gradual swell that stays open at the end, spacious mix, instrumental
2. Portrait-gallery piece, 66 bpm 3/4 in A minor, solo harpsichord in slow variations, each repeat adding a string voice, breathy flute, low bell, painted eyes warming to life along a corridor, a gradual swell that stays open at the end, spacious mix, instrumental
3. Rising-cathedral piece, 50 bpm in D minor, plainchant-like humming choir, organ fifths, cellos in long canons, violins stacked higher each entry, stone by stone a nave climbing into stormlight, a gradual swell that stays open at the end, spacious mix, instrumental

**Urbanfantasy — `BGM/weaving/urbanfantasy/`**
1. Urban-fantasy conjuring piece, 74 bpm in C-sharp minor, vinyl-dusted half-time beat fading up from nothing, tremolo guitar shimmer and dark electronic pads, a lonely muted horn phrase echoing back changed, small bell tones tracing a circle, hidden magic surfacing through a midnight city, a gradual swell that stays open at the end, spacious mix, instrumental
2. Subway-spirits piece, 82 bpm in F minor, rhythm built from train clatter, sub bass, murmuring clarinet, reverse guitar, choir pad like tunnel wind, mosaic tiles rearranging into a secret map, a gradual swell that stays open at the end, spacious mix, instrumental
3. Moonrise-ritual piece, 66 bpm in B minor, solo violin loops layered live, hand drum, soft analog bass, vibraphone halo, chords widening with each loop, glyphs lighting window by window up a tower block, a gradual swell that stays open at the end, spacious mix, instrumental

**Spaceopera — `BGM/weaving/spaceopera/`**
1. Space-opera genesis piece, slow 62 bpm in E major, a deep cosmic string pedal, celesta and harp scattering starlight, solo horn offering a noble theme one phrase at a time, wordless choir dawning, violins rising in long suspended chords, a galaxy written into the dark, a gradual swell that stays open at the end, spacious mix, instrumental
2. Ancient-archive piece, 70 bpm in C minor lifting to C major, low woodwinds, harp in slow chords, cello theme like an old oath, brass chorale entering quietly, a thousand years of star history unfolding in light, a gradual swell that stays open at the end, spacious mix, instrumental
3. Shipyard piece, 92 bpm in G major, steady string motor, timpani and tubular bells, trumpets adding rivets of melody, violins climbing the frame, a flagship assembled plate by plate above a blue world, a gradual swell that stays open at the end, spacious mix, instrumental

**Pirate — `BGM/weaving/pirate/`**
1. Sea-legend soundscape, slow 6/8 near 56 bpm in A Dorian, creaking timbers and a rope-pull drum, accordion breathing long chords like a tide, a solo fiddle recalling a shanty in broken lines, tin whistle drifting like gulls, low horns gathering under the hull, a tall tale taking shape, a gradual swell that stays open at the end, spacious mix, instrumental
2. Chart-maker's piece, 78 bpm in E Dorian, nylon guitar pattern like pen strokes, concertina sighs, light shaker, viola tracing a coastline, whistle adding islands, candle smoke curling across fresh ink, a gradual swell that stays open at the end, spacious mix, instrumental
3. Deep-water myth piece, 50 bpm in D minor, very low strings like swell, whale-like bowed bass, slow bell-buoy, women's humming choir, horns rising from below, an older sea remembering ships, a gradual swell that stays open at the end, spacious mix, instrumental

**Cozy — `BGM/weaving/cozy/`**
1. Cozy hearth-making piece, 78 bpm in G major, a soft loom-like lo-fi pulse, felt piano finding its melody a few notes at a time, fingerpicked guitar and glockenspiel filling the gaps, warm cello hum arriving like firelight, a small world knitted together stitch by stitch, a gradual swell that stays open at the end, spacious mix, instrumental
2. Garden-waking piece, 88 bpm in A major, kalimba and pizzicato drops, clarinet stretching awake, soft shaker, recorder echoing birds, strings opening like petals, a small plot turning green one row at a time, a gradual swell that stays open at the end, spacious mix, instrumental
3. Storybook piece, 70 bpm 3/4 in B-flat major, toy piano and celesta, warm bassoon, brushed snare, violin countermelody, each phrase a new page, a pop-up village unfolding house by house, a gradual swell that stays open at the end, spacious mix, instrumental

**Eastasian — `BGM/weaving/eastasian/`**
1. Ink-painting soundscape, spacious free time near 60 bpm in A pentatonic, single guzheng notes blooming into slow glissandi, shakuhachi breath, a very soft taiko heartbeat, erhu drawing one long line over silk strings, temple chime at each new stroke, a scroll painted one patient mark at a time, a gradual swell that stays open at the end, spacious mix, instrumental
2. Sword-forging piece, 76 bpm in D minor pentatonic, measured hammer strikes, deep taiko, shakuhachi over glowing drones, biwa accents, strings heating slowly, steel folded a thousand times before dawn, a gradual swell that stays open at the end, spacious mix, instrumental
3. River-of-heaven piece, 58 bpm in F pentatonic, cascading guzheng and harp, sheng chords like light, women's humming choir, soft gong, erhu soaring late, constellations poured across a night sky, a gradual swell that stays open at the end, spacious mix, instrumental

**Superhero — `BGM/weaving/superhero/`**
1. Superhero origin piece, 80 bpm in C minor lifting to E-flat major, a lone piano motif over a low hybrid pulse, spiccato cellos gathering beneath, electric-guitar swells, brass adding one note of an anthem with every pass, a legend forging itself before anyone knows its name, a gradual swell that stays open at the end, spacious mix, instrumental
2. Laboratory-accident piece, 98 bpm in D minor, crackling electronic pulse, quick string loops, low brass surges, piano repeating one insistent note, choir pad rising, ordinary cells learning something impossible, a gradual swell that stays open at the end, spacious mix, instrumental
3. City-remembering-heroes piece, 66 bpm in A-flat major, solo trumpet far away, tolling piano, warm strings unfolding, snare whisper, horns gathering behind, statues in a park catching the first sun, a gradual swell that stays open at the end, spacious mix, instrumental

**Pulp — `BGM/weaving/pulp/`**
1. Expedition-planning piece, 82 bpm in D minor, soft hand drums and tomb-echo percussion, a sinuous bassoon theme answered by muted trumpets, strings unrolling in rising sequences, xylophone footsteps, gong shimmer marking each discovery, a map to a lost world opening inch by inch, a gradual swell that stays open at the end, spacious mix, instrumental
2. Radio-serial recap piece, 100 bpm in C minor, theatrical organ chords, quick xylophone, bassoon sneaking, strings in rising sequences, tam-tam swells, last week's perils rewound and rethreaded on a flickering reel, a gradual swell that stays open at the end, spacious mix, instrumental
3. Jungle-temple-emerging piece, 60 bpm in F-sharp minor, wooden flutes, rain-stick, slow log drums, low trombone chant, strings lifting like mist, gold glimpsed stone by stone through hanging vines, a gradual swell that stays open at the end, spacious mix, instrumental

## `main/` — general adventuring (the workhorse shelf)

The most-used fallback, so it stays in the middle: interesting for ten minutes,
never demanding attention.

**Exclude:** epic trailer hits, EDM drop, sleepy lullaby

**Neutral — `BGM/main/`**
1. Hybrid-orchestral travelling score, 88 bpm in D Dorian, warm strings and light hand percussion keeping an easy stride, a wandering clarinet and piano motif that comes and goes, distant horns answering from ahead, soft synth shimmer at the edges, open road under changing weather, steady medium intensity, clear space for a narrator, natural open mix, instrumental
2. Folk-tinged travelling score, 100 bpm in A Mixolydian, acoustic guitar and mandolin strum, soft bodhran-like drum, cello and violin singing in thirds, a sunlit second half, walking fast with good company, steady medium intensity, clear space for a narrator, natural open mix, instrumental
3. Reflective travelling score, 72 bpm in E minor, solo piano over a low string pulse, oboe carrying the melody, light rain-like percussion, one broad swell in the centre, a long road with evening coming on, steady medium intensity, clear space for a narrator, natural open mix, instrumental

**Fantasy — `BGM/main/fantasy/`**
1. Fantasy exploration score, 92 bpm walking 4/4 in G Mixolydian, wooden flute carrying a wandering tune over harp and light frame drum, fiddle taking the second verse, low strings darkening briefly before horns recall old kingdoms, green valleys with ruins along the ridge, steady medium intensity, clear space for a narrator, natural open mix, instrumental
2. Mountain-pass fantasy score, 80 bpm in B minor, solo nyckelharpa and low drone, hand drums like hooves, horns calling across peaks, wide string melody blooming at the summit, snow light on distant towers, steady medium intensity, clear space for a narrator, natural open mix, instrumental
3. Bustling-realm fantasy score, 108 bpm in C major, lute and recorder playing a cheerful counterpoint, tambourine, pizzicato strings, bassoon humour, brass salute midway, market squares and guild banners on a clear day, steady medium intensity, clear space for a narrator, natural open mix, instrumental

**Scifi — `BGM/main/scifi/`**
1. Sci-fi exploration score, 90 bpm in F Lydian, a gentle arpeggio pulsing like navigation lights, warm evolving pads and soft electronic percussion, a curious glass-toned lead drifting between long string chords, one colder minor passage midway, uncharted systems sliding past the window, steady medium intensity, clear space for a narrator, natural open mix, instrumental
2. Surface-survey sci-fi score, 104 bpm in B Dorian, crisp electronic groove, plucked synth pattern, slide-guitar-like lead, airy pads, low analog bass, boots and a rover crossing violet sand, steady medium intensity, clear space for a narrator, natural open mix, instrumental
3. Deep-space-routine sci-fi score, 72 bpm in G minor, slow bass pulse like life support, electric piano, solo violin drifting in long reverb, tiny telemetry blips in rhythm, long silence between stars, steady medium intensity, clear space for a narrator, natural open mix, instrumental

**Horror — `BGM/main/horror/`**
1. Creeping horror exploration score, 66 bpm in E Phrygian, plucked double bass like careful footsteps, prepared piano dropping isolated notes, hollow drone and faint bowed cymbal, a two-note cello figure that follows at a distance, wary searching through rooms that watch back, steady medium intensity, clear space for a narrator, natural open mix, instrumental
2. Abandoned-town horror score, 74 bpm in C-sharp minor, slack-tuned guitar picking, tape-worn organ, brushed heartbeat drum, wind-like bowed textures, a radio melody half audible, playground swings moving on a still afternoon, steady medium intensity, clear space for a narrator, natural open mix, instrumental
3. Old-woods horror score, 60 bpm in A Phrygian, nyckelharpa drone, bone-like percussion, low flute flutter, cello slides, one crooked folk tune surfacing, footprints that begin in the middle of a clearing, steady medium intensity, clear space for a narrator, natural open mix, instrumental

**Noir — `BGM/main/noir/`**
1. Film-noir legwork score, 84 bpm swung in D minor, walking upright bass and brushes, mellow lounge piano comping, muted trumpet and vibraphone trading wry world-weary phrases, a tenor sax aside in the middle section, wet pavements and half-truths after midnight, steady medium intensity, clear space for a narrator, natural open mix, instrumental
2. Harbour-district noir score, 96 bpm in F minor, latin-tinged brushes and congas, baritone sax riff, piano octaves, muted trombone replies, foghorn-low bass notes, crates and secrets changing hands at pier nine, steady medium intensity, clear space for a narrator, natural open mix, instrumental
3. Sleepless-city noir score, 70 bpm in B minor, solo piano with late-night hesitation, bowed bass, clarinet wandering, soft string pads, a slow cymbal roll like passing headlights, one lit window on the ninth floor, steady medium intensity, clear space for a narrator, natural open mix, instrumental

**Modern — `BGM/main/modern/`**
1. Modern thriller travelling score, 96 bpm in E minor, light processed percussion and round synth bass, a quiet piano ostinato with harmonics on electric guitar, violas sustaining a cool melody, alert purposeful momentum, boots on foreign ground with one eye on the exits, steady medium intensity, clear space for a narrator, natural open mix, instrumental
2. Desert-operation score, 88 bpm in D Phrygian, frame drum and deep electronic kick, oud-like plucked line, low strings, breathy flute texture, steady engine pulse, a convoy crossing heat shimmer towards a border, steady medium intensity, clear space for a narrator, natural open mix, instrumental
3. European-city spy score, 112 bpm in B minor, light breakbeat, upright bass riff, cimbalom sparkle, violins gliding in unison, muted trumpet sting, trams, umbrellas and a briefcase switched in plain sight, steady medium intensity, clear space for a narrator, natural open mix, instrumental

**Western — `BGM/main/western/`**
1. Widescreen western travelling score, 88 bpm loping hoof rhythm in D major, fingerpicked twang guitar, brushed percussion, harmonica and fiddle drifting like heat haze, broad strings rising where the land opens, a lone whistle at the close, mesa country rolling past the saddle, steady medium intensity, clear space for a narrator, natural open mix, instrumental
2. High-country western score, 76 bpm in E major, dobro and mandolin, soft brushed waltz, cello melody, fiddle harmonics like cold air, horns on the skyline, snow-capped timberland beyond the last homestead, steady medium intensity, clear space for a narrator, natural open mix, instrumental
3. Border-town western score, 104 bpm in A minor, spanish guitar rasgueado, castanets and cajon, trumpet in close thirds, accordion shading, dusty plaza, church shadow and a stranger tying up a horse, steady medium intensity, clear space for a narrator, natural open mix, instrumental

**Postapoc — `BGM/main/postapoc/`**
1. Wasteland travelling score, 80 bpm in B minor, sparse junk percussion like boots on gravel, dusty slide guitar over wind-worn drones, duduk singing a lonely resilient tune, low cello warmth arriving in the second half, cracked highways beneath an enormous sky, steady medium intensity, clear space for a narrator, natural open mix, instrumental
2. Overgrown-city score, 90 bpm in D Dorian, thumb piano and plucked cello loop, soft bottle percussion, airy flute, electric bass warmth, slow string bloom, deer walking through a flooded shopping street, steady medium intensity, clear space for a narrator, natural open mix, instrumental
3. Rust-belt drifter score, 96 bpm in E minor, gritty blues guitar riff, stomp box and chain rattle, harmonica through a broken amp, low organ, a patched-up truck following a line of dead pylons, steady medium intensity, clear space for a narrator, natural open mix, instrumental

**Cyberpunk — `BGM/main/cyberpunk/`**
1. Cyberpunk street-level exploration score, 92 bpm half-time in F minor, slow pulsing darksynth bass and crisp retro drum machine, smeared rain-lit pads, a gritty detuned lead threading through, vocoder-like textures and distant arpeggios, chrome canyons glowing with holograms, steady medium intensity, clear space for a narrator, natural open mix, instrumental
2. Market-level cyberpunk score, 100 bpm in C minor, dub-influenced bass, clattering hand percussion mixed with drum machine, plucked synth resembling koto, steam-soft pads, vendors, drones and a hundred languages of neon, steady medium intensity, clear space for a narrator, natural open mix, instrumental
3. Upper-tier corporate cyberpunk score, 112 bpm in E-flat minor, precise minimal techno, glass marimba pattern, cold string synth, sleek bass, slow filter movement, mirrored lobbies and smiling security scanners, steady medium intensity, clear space for a narrator, natural open mix, instrumental

**Steampunk — `BGM/main/steampunk/`**
1. Steampunk exploration score, 94 bpm in A minor, ambling clockwork ticks and pizzicato strings, a curious bassoon and cornet tune over accordion chords, sudden bright piano flourishes, soft pump-organ breath, gears turning beneath the cobbles of a gaslit quarter, steady medium intensity, clear space for a narrator, natural open mix, instrumental
2. Rooftop-engineer steampunk score, 116 bpm in D major, quick mandolin and spoons, clarinet theme, piston-like snare, tuba bounce, violin flourishes, goggles down and a wrench in hand above the chimneys, steady medium intensity, clear space for a narrator, natural open mix, instrumental
3. Undercity steampunk score, 74 bpm in C minor, low bassoon and bowed bass, dripping metallic percussion, distant pump rhythm, smoky viola tune, muted horns, lanterns moving through tunnels beneath the great engines, steady medium intensity, clear space for a narrator, natural open mix, instrumental

**Gothic — `BGM/main/gothic/`**
1. Gothic exploration score, 76 bpm in B minor, slow harpsichord figures walking under solo viola, low organ breath and muted cellos, a mournful theme circling through related keys, one candle-bright passage for high violins, fog pressing against leaded windows, steady medium intensity, clear space for a narrator, natural open mix, instrumental
2. Village-below-the-castle gothic score, 90 bpm in E minor, cimbalom and folk violin, soft drum, wary clarinet, low strings pausing at each cadence, garlic at the windows and shutters closing early, steady medium intensity, clear space for a narrator, natural open mix, instrumental
3. Moorland gothic score, 66 bpm in F-sharp minor, solo cor anglais, harp in dark arpeggios, tremolo violas like heather, slow swelling strings, one horn far across the hills, a rider overtaken by dusk, steady medium intensity, clear space for a narrator, natural open mix, instrumental

**Urbanfantasy — `BGM/main/urbanfantasy/`**
1. Urban-fantasy exploration score, 88 bpm trip-hop pulse in A minor, dusty drums and deep upright bass, tremolo guitar tracing slow patterns, Rhodes chords, a curious flugelhorn tune shadowed by faint glass bells, walking the city's second skin after midnight, steady medium intensity, clear space for a narrator, natural open mix, instrumental
2. Daylight-disguise urban-fantasy score, 102 bpm in D Dorian, funky drum loop, warm upright bass, pizzicato violin riff, clavinet, playful clarinet, magic hiding in coffee steam and crossing signals, steady medium intensity, clear space for a narrator, natural open mix, instrumental
3. River-district urban-fantasy score, 76 bpm in G minor, slow dub groove, bowed vibraphone, smoky alto sax, water-like delay guitar, low hum beneath, old bridges with older things sleeping under them, steady medium intensity, clear space for a narrator, natural open mix, instrumental

**Spaceopera — `BGM/main/spaceopera/`**
1. Space-opera travelling score, 96 bpm in F major, steady string ostinato and soft snare, a broad hopeful horn melody developed by violins, harp and celesta glittering between phrases, woodwinds in playful counterpoint, new worlds turning slowly beneath the ship, steady medium intensity, clear space for a narrator, natural open mix, instrumental
2. Alien-bazaar space-opera score, 110 bpm in D Mixolydian, exotic reed melody, hand drums, pizzicato basses, muted horns, sparkling mallets, strings swaggering in unison, a crowded spaceport under two moons, steady medium intensity, clear space for a narrator, natural open mix, instrumental
3. Lonely-frontier space-opera score, 74 bpm in A minor, solo trumpet, slow harp, low string bed, flute answering like an echo, a warm horn chorale near the end, one outpost light on a desert world, steady medium intensity, clear space for a narrator, natural open mix, instrumental

**Pirate — `BGM/main/pirate/`**
1. Nautical travelling score, 6/8 at 72 bpm in G Mixolydian, accordion and guitar rocking like a hull, soft deck percussion, a sunny fiddle tune with tin-whistle replies, cellos swelling as the sails fill, far horizons and a steady wind, steady medium intensity, clear space for a narrator, natural open mix, instrumental
2. Tropical-shore nautical score, 98 bpm in C major, marimba and nylon guitar, shaker, tin whistle, plucked bass, warm trombone, easy syncopation, green islands and a longboat dragged onto white sand, steady medium intensity, clear space for a narrator, natural open mix, instrumental
3. Grey-water nautical score, 64 bpm in D minor, low fiddle over cello drone, slow bell, concertina murmurs, a rolling bass drum, harp like spray, charting northern seas under heavy cloud, steady medium intensity, clear space for a narrator, natural open mix, instrumental

**Cozy — `BGM/main/cozy/`**
1. Pastoral wandering score, 86 bpm in C major, fingerpicked guitar, soft shaker and mellow lo-fi beat, wooden flute humming a friendly tune over felt piano, clarinet harmonising the second verse, glockenspiel like garden light, meadow paths and chimney smoke over small rooftops, steady medium intensity, clear space for a narrator, natural open mix, instrumental
2. Cycling-lane pastoral score, 110 bpm in G major, bright ukulele and hand claps, bouncing bassoon, whistled melody, brushed snare, violin pizzicato, baskets, bells and a downhill road past orchards, steady medium intensity, clear space for a narrator, natural open mix, instrumental
3. Autumn-afternoon pastoral score, 74 bpm in D major, warm electric piano, slow lo-fi beat, oboe tune, guitar harmonics like falling leaves, soft cello, wool scarves and a bakery with fogged windows, steady medium intensity, clear space for a narrator, natural open mix, instrumental

**Eastasian — `BGM/main/eastasian/`**
1. Wuxia travelling score, 84 bpm in E pentatonic minor, flowing guzheng patterns over soft taiko and shakers, a wandering dizi tune answered by erhu, silk strings rising like mist, pipa accents marking each turn of the path, bamboo seas and cloud-wrapped peaks, steady medium intensity, clear space for a narrator, natural open mix, instrumental
2. Courtly-capital score, 92 bpm in B-flat pentatonic, pipa and yangqin sparkling, small gongs, poised string melody, xiao flute, measured drum, silk banners and quiet intrigue along vermilion corridors, steady medium intensity, clear space for a narrator, natural open mix, instrumental
3. Ronin-road score, 68 bpm in E minor pentatonic, lone shakuhachi, dry shamisen strokes, low taiko, autumn wind in tremolo strings, one broad koto passage, straw sandals on a leaf-covered path, steady medium intensity, clear space for a narrator, natural open mix, instrumental

**Superhero — `BGM/main/superhero/`**
1. City-patrol superhero score, 100 bpm in G major, confident spiccato strings over an easy hybrid groove, warm horns sketching a heroic theme at half voice, clean electric-guitar delays, piano adding a human aside in the middle, a guardian watching over a busy skyline, steady medium intensity, clear space for a narrator, natural open mix, instrumental
2. Street-swinging superhero score, 122 bpm in B-flat major, funky bass and live drums, trumpet riffs, string slides, wah guitar, a quick tune full of leaps, laundry lines and water towers rushing past, steady medium intensity, clear space for a narrator, natural open mix, instrumental
3. Secret-headquarters superhero score, 88 bpm in C Dorian, cool electronic pulse, low piano riff, cello melody, soft choir pad, horn accents, monitors, blueprints and a hero studying the city's quiet warnings, steady medium intensity, clear space for a narrator, natural open mix, instrumental

**Pulp — `BGM/main/pulp/`**
1. Expedition travelling score, 98 bpm in G minor, hand drums and shaker at a caravan stride, a globe-trotting trumpet tune with oboe asides, strings sweeping over each new horizon, muted trombones hinting at trouble, dusty maps and temple thresholds, steady medium intensity, clear space for a narrator, natural open mix, instrumental
2. River-expedition pulp score, 86 bpm in C Dorian, paddling drum pattern, wooden flute, clarinet in low register, marimba, slow brass sunrise, strings like green water, a steamboat pushing past the last mapped bend, steady medium intensity, clear space for a narrator, natural open mix, instrumental
3. Desert-dig pulp score, 104 bpm in D Phrygian, darbuka and finger cymbals, oboe in winding ornaments, bold low-brass replies, sweeping violins, camel-pace bass, tents spread around a half-buried doorway, steady medium intensity, clear space for a narrator, natural open mix, instrumental

## `calm/` — safety, camps, taverns

Rest and conversation. It plays under a lot of narration, so keep takes with
space in them.

**Exclude:** loud drums, brass fanfare, dramatic swells, harsh dissonance

**Neutral — `BGM/calm/`**
1. Peaceful chamber piece, 66 bpm in F major, felt piano and nylon guitar sharing a simple lullaby-like melody, warm strings breathing slow chords beneath, long spaces between phrases, a single flute line late on, a safe haven at dusk with the fire already lit, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
2. Gentle dawn piece, 60 bpm in A major, slow harp pattern, solo clarinet, soft string harmonics turning into full chords, warm double bass, first light across a quiet room, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
3. Quiet conversation piece, 72 bpm in G Dorian, two acoustic guitars weaving lightly, bowed vibraphone glow, soft brushed drum, low cello melody, friends resting on a porch after a long day, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental

**Fantasy — `BGM/calm/fantasy/`**
1. Fantasy campfire piece, 68 bpm 3/4 in D major, solo lute playing a folk lullaby, tender harp answering, hammered dulcimer touched very softly, low strings held like dusk, wooden flute joining for the last verse, a sleepy village under early stars, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
2. Elven-glade fantasy piece, 56 bpm in E Lydian, harp harmonics, wooden flute in slow curves, wordless alto humming, glassy bells, violas like leaf shade, clear water moving over white stones, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
3. Tavern-after-closing fantasy piece, 76 bpm in G major, quiet concertina, plucked cittern, soft fiddle double-stops, slow foot tap, a lullaby version of a drinking song, embers and empty mugs, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental

**Scifi — `BGM/calm/scifi/`**
1. Weightless starship-at-rest piece, 60 bpm in A-flat major, slow warm analog pads rising and falling like breath, a sparse electric-piano melody with long tape echo, soft sub bass and faint glass harmonics, crew asleep between the stars, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
2. Hydroponic-garden sci-fi piece, 72 bpm in C major, soft plucked synth like droplets, warm bass, flute-like lead, gentle tape wobble, slow chords opening like leaves, green light in a quiet ring station, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
3. Letter-home sci-fi piece, 64 bpm in F major, solo cello over slow synth organ, tiny delayed piano notes, breath-like noise, a late warm harmony, a recorded message travelling across years of dark, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental

**Horror — `BGM/calm/horror/`**
1. False-calm horror piece, 58 bpm in A minor, a simple piano nursery tune played on slightly sour strings, hollow sustained drone far below, one held violin harmonic that lingers too long, wide empty gaps, a warm kitchen in a house with one locked room, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
2. Safe-room horror piece, 66 bpm in F minor, looping electric-piano chords with worn tape flutter, soft bass, melancholy bowed melody, quiet rain-like static, one lamp, one chair and a door barred from inside, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
3. Winter-cabin horror piece, 54 bpm in D minor, soft guitar harmonics, reed organ breathing, distant low string, a lullaby hummed slightly behind the beat, snow against the glass and the woods listening, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental

**Noir — `BGM/calm/noir/`**
1. After-hours lounge ballad, 62 bpm swung in E-flat major, brushed snare and soft walking bass, mellow piano musing over rich ninth chords, breathy tenor sax taking one slow chorus, vibraphone shimmer, rain easing off beyond the neon sign, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
2. Diner-at-four-a.m. noir piece, 74 bpm in B-flat major, gentle guitar with archtop warmth, brushed snare, muted trumpet close and quiet, bass in two, coffee steam and an unopened newspaper, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
3. Riverside-walk noir piece, 58 bpm in C minor, solo tenor sax, sparse piano, slow strings answering, harp ripple like water light, a coat collar turned up and nowhere urgent to be, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental

**Modern — `BGM/calm/modern/`**
1. Safehouse downtime piece, 70 bpm in D-flat major, soft felt piano over warm synth pads, clean electric-guitar swells, brushed electronic percussion barely present, a guarded cello line that slowly relaxes, the city glittering quietly far below, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
2. Morning-abroad piece, 84 bpm in G major, nylon guitar, soft hand percussion, warm bass, airy flute, light string pad, shutters opened above a small square before the city wakes, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
3. Long-flight piece, 62 bpm in B-flat major, slow evolving synth chords, muted piano, brushed noise like engines, distant electric guitar, cabin lights low and an ocean of cloud beneath, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental

**Western — `BGM/calm/western/`**
1. Dusk-on-the-prairie piece, 64 bpm in G major, gentle fingerpicked acoustic guitar, pedal steel sighing long notes, a far harmonica answering, low strings settling like sundown, tired boots by a small fire and horses at rest, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
2. Sunday-porch western piece, 76 bpm in F major, dobro and mandolin in gentle waltz, soft fiddle harmony, upright bass, quiet whistling, a rocking chair and wheat moving in evening wind, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
3. Starlit-trail western piece, 54 bpm in A minor, nylon guitar with long rests, low cello, distant coyote-like steel guitar slides, soft shaker, a sleeping herd beneath the whole sky, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental

**Postapoc — `BGM/calm/postapoc/`**
1. Wasteland refuge piece, 62 bpm in C major, soft detuned guitar and kalimba in a slow round, warm crackling tape pads, a worn upright piano adding a few careful notes, cello humming low, one small fire inside strong settlement walls, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
2. Rooftop-garden wasteland piece, 74 bpm in G major, ukulele with old strings, bottle marimba, soft bass, warm harmonica, faint radio crackle, tomatoes growing in tyres above a silent avenue, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
3. Long-winter wasteland piece, 56 bpm in E minor, bowed psaltery, slow piano, blanket-soft drones, single low drum like a heartbeat, a child asleep between packs while snow covers the wreckage, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental

**Cyberpunk — `BGM/calm/cyberpunk/`**
1. Late-night megacity downtime piece, 72 bpm in A minor, slow warm synthwave chords, a soft rimshot and sparse drum machine, mellow glide lead tracing long curves, Rhodes warmth and faint vinyl haze, rain running down an apartment window high above the traffic, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
2. Noodle-bar cyberpunk piece, 84 bpm in D minor, lo-fi beat, warm Juno-style chords, soft bass, clean guitar licks, steam-soft pads, a paper cup, a quiet cook and rain on plastic awnings, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
3. Offline cyberpunk piece, 60 bpm in F major, bare electric piano, slow sub notes, tape-stretched pad, delicate plucked synth, long echo tails, implants powered down and the skyline breathing in haze, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental

**Steampunk — `BGM/calm/steampunk/`**
1. Gaslight parlour piece, 72 bpm waltz in B-flat major, music box and soft accordion, a slow mantel-clock tick keeping time, tender solo violin over warm viola chords, pump organ breathing beneath, tea steam and lamplight on polished brass, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
2. Night-airship steampunk piece, 60 bpm in E-flat major, slow propeller pulse on low strings, celesta, solo French horn, accordion pads, quiet woodwind chords, clouds below and stars reflected in brass rails, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
3. Workshop-lullaby steampunk piece, 80 bpm in D major, tiny gears clicking in rhythm, pizzicato violin, clarinet melody, toy piano, soft tuba, an automaton learning to pour tea at midnight, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental

**Gothic — `BGM/calm/gothic/`**
1. Candlelit manor nocturne, 60 bpm in D-flat major shaded with minor, soft harpsichord broken chords, solo cello singing a fragile theme, quiet organ breath, muted violins closing each phrase like a curtain, safety indoors while fog walks the grounds, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
2. Rose-garden gothic piece, 66 bpm 3/4 in B minor, solo flute, harp, muted strings like damp air, gentle harpsichord replies, a slow bassoon line, moonlit statues and roses that bloom late, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
3. Chapel-rest gothic piece, 52 bpm in F major, soft organ chorale, distant women's humming, warm violas, one small bell, viola da gamba singing alone at the end, candle wax and cold stone, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental

**Urbanfantasy — `BGM/calm/urbanfantasy/`**
1. Warded-safehouse nocturne, 70 bpm in F-sharp minor, slow brushed trip-hop pulse, late-night piano with deep upright bass, muted horn in long soft notes, dark velvet pads and one repeating glass-bell charm, the city humming harmlessly below, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
2. Bookshop urban-fantasy piece, 82 bpm in E-flat major, lo-fi drums, warm Rhodes, clarinet and upright bass, tiny chimes, vinyl softness, a cat asleep on a grimoire while buses pass outside, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
3. Dawn-truce urban-fantasy piece, 62 bpm in A major, solo electric guitar with slow tremolo, quiet string pad, low piano, soft flugelhorn, streetlights switching off as old spirits go home, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental

**Spaceopera — `BGM/calm/spaceopera/`**
1. Observation-deck adagio, 58 bpm in E-flat major, warm string chorale and soft horns, a tender solo piano theme taken up by oboe, harp like slow starlight, one gentle orchestral swell at the heart, a nebula drifting past tall windows, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
2. Royal-garden space-opera piece, 70 bpm in G major, flute and harp duet, muted horns, strings in graceful curves, soft celesta, floating blossoms beneath a glass dome and two pale moons, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
3. Crew-mess space-opera piece, 80 bpm in C major, warm clarinet tune, light pizzicato, friendly bassoon, soft snare brushes, cellos humming, card games and stories between the stars, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental

**Pirate — `BGM/calm/pirate/`**
1. Quiet-harbour piece, slow 3/4 at 66 bpm in D major, nylon guitar and soft concertina swaying together, a drowsy fiddle tune played near the fingerboard, low wooden knocks like a moored hull, lantern light on still water and the crew half asleep, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
2. Hammock-afternoon nautical piece, 78 bpm in F major, ukulele and marimba, lazy concertina, soft shaker, whistle barely above a breath, green shade and a ship drying its sails, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
3. Night-watch nautical piece, 56 bpm in A minor, solo fiddle, slow low-string swell, harp like moon on water, quiet bell at the half hour, one sailor alone with the wheel, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental

**Cozy — `BGM/calm/cozy/`**
1. Hearthside piece, 68 bpm in C major, felt piano lullaby with fingerpicked guitar, wooden flute and soft clarinet in close harmony, tiny bells, a faint lo-fi heartbeat, humming cello, quilts and kettle steam while snow falls outside, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
2. Rainy-window piece, 72 bpm in A-flat major, mellow lo-fi beat, warm electric piano, soft double bass, clarinet melody, small guitar fills, a cat, a blanket and soup on the stove, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
3. Orchard-evening piece, 62 bpm in G major, solo acoustic guitar, recorder in harmony, gentle harmonium, quiet strings, slow glockenspiel stars, ladders put away and baskets full, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental

**Eastasian — `BGM/calm/eastasian/`**
1. Evening-courtyard piece, 56 bpm in G pentatonic, solo guzheng with long ringing notes, shakuhachi breathing between phrases, soft wind chimes, a single low string pad, erhu joining quietly near the end, lantern light resting on still water, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
2. Tea-ceremony piece, 50 bpm in D pentatonic, sparse koto, soft wooden block, xiao flute with audible breath, distant bamboo knock, warm low zither notes, steam rising in a paper-screened room, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
3. Lotus-lake piece, 66 bpm in C pentatonic, guzheng ripples, sheng and dizi in gentle harmony, pipa like raindrops, slow strings, a small boat drifting between broad leaves, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental

**Superhero — `BGM/calm/superhero/`**
1. Day-off superhero piece, 74 bpm in A major, warm felt piano hinting at a famous anthem in slow motion, soft string pads, clean guitar harmonics, one gentle horn phrase, a small human moment with the suit hung up and the city safe till morning, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
2. Rooftop-at-sunset superhero piece, 64 bpm in E major, solo electric guitar with long delay, warm strings, soft cymbal swells, low horn, legs hanging over the ledge above evening traffic, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
3. Family-dinner superhero piece, 88 bpm in F major, light acoustic guitar, upright piano, brushed drums, gentle clarinet, strings in the last verse, laughter around a table that knows the secret, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental

**Pulp — `BGM/calm/pulp/`**
1. Expedition-camp nocturne, 68 bpm in F major, nylon guitar and soft hand drum, mellow muted trombone humming a travelling tune, clarinet answering, quiet strings like cooling desert air, lantern light on canvas, journals open under strange stars, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
2. Steamer-deck pulp piece, 76 bpm in B-flat major, soft foxtrot brushes, clarinet and muted trumpet duet, warm string section, vibraphone, deck chairs and a moon path across the ocean, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental
3. Oasis-morning pulp piece, 62 bpm in G Mixolydian, oboe over harp, light finger cymbals, low flute, slow cello, palms, cool water and camels kneeling after a night march, hushed dynamics, close intimate recording, clear space for a speaking voice, instrumental

## `tense/` — stealth, standoffs, storm brewing

A coiled spring that never releases. Cull any take that pays off.

**Exclude:** melodic resolution, heroic fanfare, loud drums, jump scare

**Neutral — `BGM/tense/`**
1. Suspense underscore, 76 bpm in C minor, a muted cello ostinato in uneven groups, low piano pulse, high violins sustaining a narrow dissonance that slowly widens, ticking woodblock, low brass swelling and receding before it arrives, a held breath in a silent corridor, restrained volume, sparse middle register, tension held to the last bar, instrumental
2. Creeping-pulse suspense underscore, 96 bpm in E minor, dry synth bass eighth notes at low level, brushed cymbal ticks, solo viola circling three notes, low piano clusters, steps matching yours exactly, restrained volume, sparse middle register, tension held to the last bar, instrumental
3. Pressure suspense underscore, 60 bpm in B-flat minor, bowed bass drone, slow timpani rolls, clarinet in its lowest range, string glissandi sinking, storm light gathering over a silent field, restrained volume, sparse middle register, tension held to the last bar, instrumental

**Fantasy — `BGM/tense/fantasy/`**
1. Fantasy stealth underscore, 72 bpm in D Phrygian, plucked low strings creeping in step, soft frame-drum heartbeat, a wary bass-flute phrase, tremolo violas flickering like torchlight, distant horn warnings, one careful hand on a door that should stay shut, restrained volume, sparse middle register, tension held to the last bar, instrumental
2. Goblin-tunnel fantasy underscore, 88 bpm in G minor, skittering woodblocks and bone rattles, bassoon sneaking, pizzicato basses, harp strings damped, small eyes blinking out one pair at a time, restrained volume, sparse middle register, tension held to the last bar, instrumental
3. Poisoned-court fantasy underscore, 66 bpm in A minor, quiet harpsichord-like psaltery, viola da gamba, slow frame drum, muted horns, women's low humming, a smiling banquet where one cup is wrong, restrained volume, sparse middle register, tension held to the last bar, instrumental

**Scifi — `BGM/tense/scifi/`**
1. Cold sci-fi suspense, 84 bpm in B-flat minor, a low filtered synth ostinato, dry metallic ticks panning across the field, glass pads bending slightly out of tune, slow pressure-gauge risers that stop short, a silent airlock with something on the other side, restrained volume, sparse middle register, tension held to the last bar, instrumental
2. Failing-oxygen sci-fi suspense, 68 bpm in D minor, breath-like filtered noise, slow heartbeat kick, descending synth tones, cello harmonics, long gaps of humming silence, a gauge sinking through amber, restrained volume, sparse middle register, tension held to the last bar, instrumental
3. Android-interrogation sci-fi suspense, 100 bpm in F-sharp minor, dry clicking sequence, cold marimba synth, sudden pitch bends, thin string synth, bass notes landing off the beat, a question repeated in the same voice, restrained volume, sparse middle register, tension held to the last bar, instrumental

**Horror — `BGM/tense/horror/`**
1. Horror stalking underscore, irregular pulse near 60 bpm, bowed metal scraping in short breaths, sub-bass throbs, string clusters swelling to the edge and vanishing, prepared-piano ticks moving from left to right, something pacing just beyond the lamp, restrained volume, sparse middle register, tension held to the last bar, instrumental
2. Hide-and-seek horror underscore, slow pulse at 50 bpm, muted music-box notes, brushed piano strings, a breathy low flute, wooden creaks in rhythm, violins sliding upward by hair-widths, counting heard from upstairs, restrained volume, sparse middle register, tension held to the last bar, instrumental
3. Basement-machine horror underscore, 70 bpm in C minor, a dull mechanical thump, bowed cymbal, contrabass growl, wet percussive clicks, detuned organ cluster rising beneath, a furnace door warm to the touch, restrained volume, sparse middle register, tension held to the last bar, instrumental

**Noir — `BGM/tense/noir/`**
1. Noir tailing-a-suspect underscore, 80 bpm in F minor, dry pizzicato bass and ticking ride cymbal, low clarinet sliding between shadows, vibraphone tritones, short muted-trumpet jabs, tremolo strings under a flickering streetlamp in a wet alley, restrained volume, sparse middle register, tension held to the last bar, instrumental
2. Locked-room noir underscore, 66 bpm in C-sharp minor, clock tick, single piano notes, bass clarinet, tremolo violas, a soft cymbal scrape at every pause, four suspects and one cold cigarette, restrained volume, sparse middle register, tension held to the last bar, instrumental
3. Dockside-exchange noir underscore, 92 bpm in G minor, hand-muted bass riff, bongos, low trombone smears, vibraphone shimmer, clarinet flutter, headlights cutting twice across the fog, restrained volume, sparse middle register, tension held to the last bar, instrumental

**Modern — `BGM/tense/modern/`**
1. Surveillance-thriller underscore, 92 bpm in G minor, clock-like percussion and a dark pulsing synth bass, col legno strings tapping in counter-rhythm, a two-note piano signal, filtered static swells, low brass leaning in, a countdown nobody else can hear, restrained volume, sparse middle register, tension held to the last bar, instrumental
2. Bomb-disposal thriller underscore, 60 bpm steady tick in A minor, held high violin, tiny electronic pulses, low cello scrapes, piano notes dropping like sweat, three wires in one steady hand, restrained volume, sparse middle register, tension held to the last bar, instrumental
3. Embassy-party thriller underscore, 104 bpm in D minor, hushed bossa percussion, plucked bass, glassy synth, violins in tense unison, small guitar stabs, earpiece whispers behind polite smiles, restrained volume, sparse middle register, tension held to the last bar, instrumental

**Western — `BGM/tense/western/`**
1. Western standoff underscore, very slow 54 bpm in E minor, single twanging guitar notes left to ring, pocket-watch ticks, low tremolo strings, one dry whip-like percussion crack, a lonely whistle that trails off, hands hovering above holsters at noon, restrained volume, sparse middle register, tension held to the last bar, instrumental
2. Ambush-canyon western underscore, 72 bpm in D minor, rattlesnake-like shaker, bass harmonica, muted banjo picking, cellos sliding, low drum echo off rock, sunlight flashing on a rifle barrel, restrained volume, sparse middle register, tension held to the last bar, instrumental
3. Poker-table western underscore, 84 bpm in B minor, slack upright piano in low register, brushed snare, fiddle harmonics, soft bass thumps, a chair creak on the offbeat, five aces in one deck, restrained volume, sparse middle register, tension held to the last bar, instrumental

**Postapoc — `BGM/tense/postapoc/`**
1. Wasteland ambush underscore, 74 bpm in A Phrygian, a loose scrap-metal tick over detuned bass drone, controlled guitar feedback swelling and dying, bowed saw, tight low strings, a dull oil-drum pulse coming nearer, raiders counting campfires from the ridge, restrained volume, sparse middle register, tension held to the last bar, instrumental
2. Radiation-zone underscore, 64 bpm in C-sharp minor, crackling irregular clicks, humming transformer drone, bowed metal sheet, distant slide guitar, slow sub pulses, dust falling upward near the old reactor, restrained volume, sparse middle register, tension held to the last bar, instrumental
3. Water-negotiation underscore, 80 bpm in G minor, muted hand drum, dry plucked cello, low harmonica, scraping chain, tight drones, two armed groups and a single working well, restrained volume, sparse middle register, tension held to the last bar, instrumental

**Cyberpunk — `BGM/tense/cyberpunk/`**
1. Cyberpunk infiltration underscore, 96 bpm half-time in C-sharp minor, a low distorted synth pulse ducking in and out, brittle industrial ticks, glitching data chirps, icy detuned pads, a slow filter opening that closes again, a trace creeping up the line mid-hack, restrained volume, sparse middle register, tension held to the last bar, instrumental
2. Corporate-elevator cyberpunk underscore, 72 bpm in E minor, soft muzak-like chords decaying into dissonance, low bass throb, digital ticks, cold choir pad, floor numbers climbing past the last listed level, restrained volume, sparse middle register, tension held to the last bar, instrumental
3. Drone-search cyberpunk underscore, 108 bpm in B-flat minor, sweeping filtered noise, stuttered kick, sharp plucked arpeggio, bass slides, red light scanning across wet concrete, restrained volume, sparse middle register, tension held to the last bar, instrumental

**Steampunk — `BGM/tense/steampunk/`**
1. Steampunk vault-heist underscore, 88 bpm in F-sharp minor, interlocking clockwork ticks that skip a beat now and then, pizzicato double bass, bass clarinet prowling, hissing valve accents, muted cornet stabs, a boiler needle trembling at the red line, restrained volume, sparse middle register, tension held to the last bar, instrumental
2. Saboteur steampunk underscore, 100 bpm in C minor, rapid pocket-watch ticks, scurrying clarinet, stopped piano strings, tuba in short steps, cymbal scrapes, a wrong gear hidden inside the governor, restrained volume, sparse middle register, tension held to the last bar, instrumental
3. Fog-dock steampunk underscore, 62 bpm in A minor, foghorn-low brass, slow chain percussion, harmonium cluster, violin harmonics, a distant pump losing its rhythm, airship ropes cut one by one, restrained volume, sparse middle register, tension held to the last bar, instrumental

**Gothic — `BGM/tense/gothic/`**
1. Gothic suspense underscore, 60 bpm in E-flat minor, isolated harpsichord notes over a very low organ pedal, solo violin harmonics, cellos creeping by half-steps, one far bell each minute, heavy stillness behind a candlelit door, restrained volume, sparse middle register, tension held to the last bar, instrumental
2. Dinner-with-the-count gothic underscore, 72 bpm slow waltz in G minor, poised harpsichord, pizzicato cello, violins swelling late on each bar, bassoon murmur, a guest missing from the mirror, restrained volume, sparse middle register, tension held to the last bar, instrumental
3. Bell-tower gothic underscore, 54 bpm in B-flat minor, rope-creak percussion, deep organ breath, choir humming one semitone, viola tremolo, wind-like flute tones, stairs climbing behind you, restrained volume, sparse middle register, tension held to the last bar, instrumental

**Urbanfantasy — `BGM/tense/urbanfantasy/`**
1. Occult stakeout underscore, 78 bpm in D minor, a stripped trip-hop kick and rimshot, bowed upright bass, tremolo guitar shivers, breathy saxophone overtones, a low electronic growl that comes and goes, warding chalk glowing faintly under an overpass, restrained volume, sparse middle register, tension held to the last bar, instrumental
2. Last-train urban-fantasy underscore, 90 bpm in C minor, rail-joint rhythm, throbbing bass, flickering electric hum, muted trumpet half-tones, bowed vibraphone, passengers boarding between stations, restrained volume, sparse middle register, tension held to the last bar, instrumental
3. Fae-bargain urban-fantasy underscore, 68 bpm in E minor, delicate toy piano, warm sub bass, violin in sly slides, finger snaps, glass harmonics, polite words in a nightclub booth with a hidden clause, restrained volume, sparse middle register, tension held to the last bar, instrumental

**Spaceopera — `BGM/tense/spaceopera/`**
1. Space-opera standoff underscore, 80 bpm in C minor, a taut string ostinato passed from cellos to violas, restrained timpani, high violins thinning to a single thread, low brass chords rising by step, snare whispering beneath, two fleets facing each other with weapons charged, restrained volume, sparse middle register, tension held to the last bar, instrumental
2. Minefield space-opera underscore, 66 bpm in F minor, sparse celesta pings, low string swells, muffled timpani, oboe holding one note, horns fading in and out, a ship drifting silently between dark shapes, restrained volume, sparse middle register, tension held to the last bar, instrumental
3. Imperial-court space-opera underscore, 76 bpm in D minor, solemn low brass, side drum in cold precision, violas in close harmony, harp accents, choir murmur, a traitor somewhere among the salutes, restrained volume, sparse middle register, tension held to the last bar, instrumental

**Pirate — `BGM/tense/pirate/`**
1. Becalmed-ship underscore, slow 60 bpm in E Phrygian, sparse hull knocks and slack-rope creaks, a droning low fiddle, one long accordion note swelling, muted deck drum far below, bowed double bass sliding, enemy sails growing in the mist, restrained volume, sparse middle register, tension held to the last bar, instrumental
2. Smuggler's-cove nautical underscore, 76 bpm in B minor, soft hand drum, plucked bouzouki, low whistle, dripping wood percussion, cello stealth, a lantern signal answered from the wrong headland, restrained volume, sparse middle register, tension held to the last bar, instrumental
3. Mutiny-brewing nautical underscore, 84 bpm in A minor, boots tapping below deck, grinding low concertina, fiddle bowed near the bridge, bass drum in uneven pairs, whispers behind a cabin door, restrained volume, sparse middle register, tension held to the last bar, instrumental

**Cozy — `BGM/tense/cozy/`**
1. Small-town-worry underscore, 84 bpm in A minor, tiptoeing pizzicato strings and soft woodblock ticks, a questioning bassoon answered by wooden flute, felt piano pausing mid-phrase, light brushed pulse, an empty pie shelf and a garden gate left ajar, restrained volume, sparse middle register, tension held to the last bar, instrumental
2. Surprise-party-secrets underscore, 100 bpm in F major leaning minor, giggling pizzicato, clarinet tiptoe, snare brushes, celesta winks, sudden rests, everyone hiding badly behind the bakery counter, restrained volume, sparse middle register, tension held to the last bar, instrumental
3. Storm-coming-to-the-farm underscore, 70 bpm in D minor, low felt piano, soft harmonium, brushed cymbal wind, oboe worry, slow bass, laundry rushed in and animals counted twice, restrained volume, sparse middle register, tension held to the last bar, instrumental

**Eastasian — `BGM/tense/eastasian/`**
1. Duel-before-dawn underscore, near-still 50 bpm in D minor pentatonic, single guzheng plucks bent and left to decay, very low taiko touched with fingertips, shakuhachi overblown breath, thin silk-string tremolo, long measured silences, two blades still sheathed in the mist, restrained volume, sparse middle register, tension held to the last bar, instrumental
2. Palace-assassin underscore, 84 bpm in A minor pentatonic, muted pipa plucks, padded footfall drums, bamboo clicks, low erhu slides, silk-string shimmer, a shadow crossing painted screens, restrained volume, sparse middle register, tension held to the last bar, instrumental
3. Haunted-shrine underscore, 56 bpm in insen scale, sparse koto, wind through a bamboo flute, slow wooden fish drum, small bell shivers, low gong bloom, fox lanterns moving between cedars, restrained volume, sparse middle register, tension held to the last bar, instrumental

**Superhero — `BGM/tense/superhero/`**
1. Superhero standoff underscore, 90 bpm in B minor, tight spiccato strings held at a whisper, ticking hybrid percussion, a half-remembered fragment of heroic brass in minor, low electric-guitar swells, rising string glissandi that hang in the air, the second before everything moves, restrained volume, sparse middle register, tension held to the last bar, instrumental
2. Hostage-clock superhero underscore, 104 bpm in F-sharp minor, digital pulse, cello ostinato, snare rim ticks, brass clusters pressed low, piano countdown, a hero on the ceiling waiting for one opening, restrained volume, sparse middle register, tension held to the last bar, instrumental
3. Mask-slipping superhero underscore, 70 bpm in E-flat minor, quiet piano, solo viola, sub-bass swells, faint reversed brass, electric-guitar harmonics, an enemy across the dinner table who may already know, restrained volume, sparse middle register, tension held to the last bar, instrumental

**Pulp — `BGM/tense/pulp/`**
1. Booby-trapped-tomb underscore, 72 bpm in C Phrygian, scattered hand drums echoing off stone, low muted trombones, contrabassoon stepping carefully, a stopped-harp tick, violins shivering at each pause, torchlight on a pressure plate one breath from the idol, restrained volume, sparse middle register, tension held to the last bar, instrumental
2. Zeppelin-stowaway pulp underscore, 88 bpm in B-flat minor, propeller-like string tremor, bass clarinet, snare whisper, muted trumpet signals, xylophone ticks, boots passing inches above a hiding place, restrained volume, sparse middle register, tension held to the last bar, instrumental
3. Quicksand-jungle pulp underscore, 64 bpm in D minor, slow log drum, sinking trombone glissandi, bird-like flute flutters, shaker, cello pulling downward, a vine just out of reach, restrained volume, sparse middle register, tension held to the last bar, instrumental

## `adrenaline/` — chases, escapes, heists

Excitement that is **not** combat. If a take comes out martial or menacing, move
it to `battle/`.

**Exclude:** doom choir, funeral tempo, ambient intro, slow ballad

**Neutral — `BGM/adrenaline/`**
1. Bright cinematic chase, 142 bpm in E minor, galloping toms and hand claps, running string ostinato, quick brass flashes, a daring tune tossed between violins and trumpet, stop-start breaks, feet barely touching the ground, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
2. Groove-driven escape music, 128 bpm in A Dorian, live funk drums, slap of electric bass, plucked strings, clavinet riffs, rising key change at the last chorus, sliding under a closing gate, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
3. Six-eight sprint, 150 bpm in D major, rolling frame drums, cello riffs, marimba runs, horns whooping upward, a breathless half-bar silence before the final dash, wind roaring past, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental

**Fantasy — `BGM/adrenaline/fantasy/`**
1. Marketplace fantasy chase, 146 bpm reel in D Mixolydian, bodhran and tambourine, racing fiddle and wooden flute, plucked cittern, bright horn calls, stalls tipping over with the guard a step behind, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
2. Horseback fantasy chase, 138 bpm gallop in E minor, thundering frame drums, low string riff, bold horns, soaring violin melody, a leap over the ravine in the final section, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
3. Griffin-flight fantasy rush, 132 bpm in G Lydian, sweeping strings in wide arcs, harp runs, rolling timpani, flutes spiralling, trumpets breaking through cloud, wings folding into a dive, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental

**Scifi — `BGM/adrenaline/scifi/`**
1. Asteroid-field sci-fi pursuit, 140 bpm in B minor, clean four-on-the-floor pulse, sprinting arpeggiator, gliding lead synth, sub-bass thrust, quick filter sweeps, engines at full burn, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
2. Hoverbike sci-fi race, 128 bpm in F-sharp minor, breakbeat, rubbery analog bass, bright chord stabs, pitch-diving leads, hand-played drum fills, canyon walls blurring, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
3. Station-evacuation sci-fi rush, 150 bpm in C minor, drum-and-bass groove, urgent string synth, bell-like alarm motif turned into melody, modulating upward, last shuttle doors closing, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental

**Horror — `BGM/adrenaline/horror/`**
1. Corridor-flight horror rush, 156 bpm in uneven 7/8, pounding low toms, sawing violins, gasping breath textures, piano hammering in the bass, doors slamming in rhythm, immediate start, breathless panic, relentless forward motion, harsh close mix, instrumental
2. Cornfield horror pursuit, 138 bpm in C minor, tight kick pulse, bowed-metal shrieks, throbbing synth bass, detuned guitar slashes, sudden hush, then full speed again beneath a white moon, immediate start, breathless panic, relentless forward motion, harsh close mix, instrumental
3. Collapsing-asylum horror rush, 144 bpm in F minor, clattering metal percussion, frantic string glissandi, low brass blasts, organ stabs, floors dropping away one after another, immediate start, breathless panic, relentless forward motion, harsh close mix, instrumental

**Noir — `BGM/adrenaline/noir/`**
1. Alleyway bebop chase, 168 bpm swing in F minor, sprinting upright bass, hot brushes, frantic piano runs, shouting trumpet, tenor sax tumbling after, hats flying over wet fences, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
2. Getaway-car noir chase, 144 bpm in G minor, driving snare shuffle, bongo fills, baritone sax riff, brass section punches, tremolo guitar, tyres squealing across the river bridge, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
3. Rooftop mambo chase, 132 bpm in D minor, timbales and congas, piano montuno, trombones sliding, trumpet high notes, vibraphone breaks, laundry lines and fire escapes flashing by, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental

**Modern — `BGM/adrenaline/modern/`**
1. Vault-timer heist rush, 126 bpm in A minor, crisp breakbeat, plucked bass riff, muted guitar scratches, string stabs, vibraphone cool, tumblers clicking into place with seconds to spare, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
2. Motorway-pursuit thriller rush, 140 bpm in E minor, hybrid drums, sidechained synth bass, racing violins, distorted guitar accents, tempo lifting near the end, sirens shrinking in the mirror, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
3. Parkour thriller rush, 134 bpm in C minor, big-beat drums, handclaps, acid bassline, staccato brass, chopped percussion breaks, tiled roofs, ladders and one impossible jump, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental

**Western — `BGM/adrenaline/western/`**
1. Stagecoach western chase, 144 bpm in A major, hoofbeat snare, slapping upright bass, frantic fiddle, banjo rolls, trumpet flourishes, wheels bouncing at the canyon edge, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
2. Train-top western chase, 152 bpm in E minor, locomotive snare rhythm, twang-guitar gallop, harmonica bursts, strings surging, tom fills like couplings, tunnel coming fast, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
3. River-crossing western escape, 132 bpm in D Mixolydian, bass drum and rattles, slide guitar riff, whooping horns, mandolin tremolo, water spraying gold in low sun, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental

**Postapoc — `BGM/adrenaline/postapoc/`**
1. War-rig wasteland chase, 146 bpm in E minor, oil-drum battery, growling bass guitar, distorted riffs, raw synth swells, engines singing at redline through a wall of dust, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
2. Scavenger-sprint wasteland rush, 132 bpm in B Dorian, bottles and pipes in fast polyrhythm, plucked banjo riff, jaw harp, stomping kick, loot rattling in a stolen pushcart, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
3. Dust-storm wasteland escape, 138 bpm in A minor, rolling floor toms, slide guitar howls, cello ostinato, harmonica cries, a bright major turn as shelter comes into view, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental

**Cyberpunk — `BGM/adrenaline/cyberpunk/`**
1. Rooftop cyberpunk chase, 142 bpm in F minor, hard techno kick, distorted rolling bass, blazing saw leads, glitch fills, wide neon chords on the leap between towers, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
2. Motorbike cyberpunk chase, 128 bpm in D minor, outrun synthwave drums, octave bass, chorus-soaked guitar solo, sparkling arpeggios, wet tarmac streaked with pink light, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
3. Net-dive cyberpunk rush, 170 bpm drum-and-bass in A minor, chopped breaks, liquid pads, stuttering lead, bass drops like trapdoors, firewalls shattering into falling light, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental

**Steampunk — `BGM/adrenaline/steampunk/`**
1. Runaway-locomotive steampunk chase, 148 bpm in G minor, piston snare, racing brass triplets, accordion runs, whistle-like piccolo shrieks, strings whipping, brakes glowing red, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
2. Rooftop-gadget steampunk chase, 138 bpm polka in D major, tuba bounce, xylophone, clarinet spirals, clanking percussion, cartoonish pauses, spring-heeled boots over chimney pots, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
3. Airship-dogfight steampunk rush, 130 bpm in C minor, galloping low strings, heroic cornets, snare rolls, violin dives, bell strikes, propellers cutting through thunderclouds, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental

**Gothic — `BGM/adrenaline/gothic/`**
1. Carriage-flight gothic rush, 140 bpm in D minor, harpsichord sixteenths, sawing cellos, bold violin theme, timpani hooves, organ surges, lamps swinging along a forest road, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
2. Masquerade-escape gothic rush, 176 bpm presto waltz in B minor, whirling strings, castanets, woodwind flurries, brass closing in, gowns and masks torn away on the staircase, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
3. Bat-winged gothic rush, 134 bpm in F-sharp minor, tremolo violins in flocks, low organ pulses, harp torrents, bell accents, shutters bursting open one after another, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental

**Urbanfantasy — `BGM/adrenaline/urbanfantasy/`**
1. Midnight-street urban-fantasy chase, 138 bpm in E minor, live breakbeats, growling bass, muted trumpet riffs, tremolo guitar sparks, violin runs, claws scraping brick behind, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
2. Subway-tunnel urban-fantasy chase, 128 bpm in C minor, half-step bass wobble, train-rhythm percussion, saxophone screams, strobing synth chords, rails lighting with blue fire, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
3. Broom-courier urban-fantasy rush, 146 bpm swing in G minor, hot fiddle, upright bass, hip-hop drums, clarinet licks, playful breaks, rooftops and power lines at arm's length, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental

**Spaceopera — `BGM/adrenaline/spaceopera/`**
1. Canyon-run space-opera chase, 144 bpm in G minor, racing horns, snare gallop, violin sixteenths, piccolo sparks, a heroic lift into major as the ship clears the ridge, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
2. Prison-break space-opera rush, 132 bpm in D minor, pizzicato mischief, bassoon riffs, bright trumpets, timpani jumps, full-orchestra sprint for the hangar lift, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
3. Smuggler-ship space-opera escape, 152 bpm in B-flat major, swaggering low brass, bongos, string swoops, xylophone dashes, engines coughing and then catching, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental

**Pirate — `BGM/adrenaline/pirate/`**
1. Deck-to-deck pirate chase, 144 bpm jig in E minor, stamping boards, blazing fiddle, accordion runs, tin-whistle trills, brass surging with the wind, ropes swinging over open water, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
2. Harbour-rooftop pirate escape, 136 bpm in A Mixolydian, nylon guitar strums, castanets, hand drums, trumpet laughter, bouzouki breaks, stolen crown slipping over one eye, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
3. Storm-race pirate rush, 126 bpm rolling 12/8 in D minor, crashing cymbals like waves, cello riffs, low whistle, horns heaving, two ships racing for the same narrow strait, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental

**Cozy — `BGM/adrenaline/cozy/`**
1. Runaway-cart cozy scramble, 132 bpm in C major, tumbling pizzicato, wooden flute giggles, brushed snare, upright piano ragtime, melons bouncing through a village market, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
2. Duckling-roundup cozy scramble, 124 bpm in F major, ukulele strum, clarinet and bassoon in pursuit, woodblocks, toy piano, happy key change, everyone helping and everyone in the way, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
3. Bake-off cozy scramble, 138 bpm in G major, spoons and shaker, quick accordion, violin hoedown, glockenspiel timer, stop-time breaks, flour everywhere with one minute left, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental

**Eastasian — `BGM/adrenaline/eastasian/`**
1. Lantern-rooftop wuxia chase, 144 bpm in A minor pentatonic, racing pipa, light taiko, dizi trills, silk strings leaping, robes snapping between tiled ridges, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
2. Bamboo-canopy wuxia chase, 126 bpm in E minor pentatonic, guzheng cascades, bamboo clappers, erhu soaring, deep drum on each landing, stems bending beneath two sprinting figures, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
3. Shinobi-escape rush, 138 bpm in D minor, shamisen tremolo attack, rapid shime-daiko, shakuhachi bursts, low string riff, smoke, water and a castle wall scaled in one breath, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental

**Superhero — `BGM/adrenaline/superhero/`**
1. Skyline superhero rescue race, 146 bpm in E minor, driving spiccato, blockbuster toms, electric-guitar chugs, trumpets climbing into major, glass and sunlight streaking past, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
2. Speedster superhero rush, 164 bpm in B minor, rapid synth arpeggio, drum-and-bass kit, violin blur, half-time slow-motion break, the whole city frozen mid-step, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
3. Runaway-train superhero rush, 132 bpm in C minor, iron percussion, low brass heaves, string ostinato, horn theme straining upward, heels carving through concrete, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental

**Pulp — `BGM/adrenaline/pulp/`**
1. Rolling-boulder pulp chase, 152 bpm in C minor, frantic snare, big-band trombones, swooping strings, xylophone runs, gong crash, daylight shrinking at the tunnel mouth, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
2. Biplane pulp dogfight, 144 bpm in F major, trumpets in tight triplets, propeller-like snare, violin loops, trombone dives, scarf snapping and engine sputtering, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental
3. Mine-cart pulp chase, 138 bpm in G minor, clattering rail percussion, jungle toms, clarinet squeals, brass hits at every bend, two tracks and a missing bridge, immediate start, relentless forward motion, exhilarating and daring, punchy clear mix, instrumental

## `battle/` — ordinary combat (skirmish scale)

The everyday fight: punchy, agile, dangerous and **human-scale**. If a take still
comes out enormous, move it to `boss/`.

**Exclude:** massive choir, doom bells, epic trailer braams, funeral tempo, ambient intro

**Neutral — `BGM/battle/`**
1. Mid-stakes skirmish music, 136 bpm in D minor, punchy live drums, aggressive low-string ostinato, clipped brass answers, lean four-bar theme on violas, sudden breaks like exchanged blows, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
2. Close-quarters fight music, 124 bpm in 7/8 E Phrygian, dry frame drums and rattles, growling bass, slashing violins, short piano hits, footwork, feints and hard breaths, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
3. Rallying skirmish music, 144 bpm in G minor, galloping snare, French horn call to arms, busy cello riff, hybrid synth pulse, a determined major turn as the line holds, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental

**Fantasy — `BGM/battle/fantasy/`**
1. Roadside-ambush fantasy combat, 138 bpm in D minor, frame drums and light taiko, galloping strings, sharp horn hits, fiddle flourishes, steel ringing on shields among overturned wagons, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
2. Shield-wall fantasy combat, 118 bpm in E Dorian, stamping drum pattern, low nyckelharpa riff, war horn calls, chugging cellos, a stubborn folk theme in unison, mud, spears and shoulder to shoulder, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
3. Duelling-blades fantasy combat, 152 bpm 6/8 in B minor, quick hand drums, virtuoso violin, plucked lute riffs, trumpet accents, playful feints between bursts along a castle stair, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental

**Scifi — `BGM/battle/scifi/`**
1. Service-corridor sci-fi firefight, 140 bpm in F minor, tight electronic drums, distorted arpeggio, synth-brass stabs, gliding bass, clipped breaks like cover fire, sparks off a bulkhead, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
2. Boarding-party sci-fi combat, 126 bpm in C minor, heavy half-metal kick pattern, pulsing low synth, string stabs, sirenlike lead bends, magnetic boots clanging in step, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
3. Drone-swarm sci-fi combat, 150 bpm in A minor, rapid granular percussion, buzzing detuned leads, quick arpeggio volleys, bright chord counters, bass dropping out before each strike, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental

**Horror — `BGM/battle/horror/`**
1. Barricaded-door horror fight, 134 bpm in E-flat minor, broken drum-kit panic, screeching violins, distorted bass throbs, piano forearm clusters, splintering wood and swinging lamplight, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
2. Creature-in-the-cellar horror fight, 112 bpm in C-sharp minor, lurching low toms in 5/4, contrabass growl, bowed cymbal, wet percussive snaps, sudden close silence, an iron bar gripped in both hands, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
3. Last-shells horror fight, 146 bpm in A minor, relentless kick, detuned guitar scrape, frantic string tremolo, synth howl, a stumbling rhythm that keeps getting up again, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental

**Noir — `BGM/battle/noir/`**
1. Dockside noir shootout, 144 bpm swing in G minor, snare cracks, sprinting bass, brass stabs, jagged piano, screaming clarinet, muzzle flash behind stacked crates, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
2. Nightclub-brawl noir combat, 160 bpm in C minor, big-band drums, growling trombones, honking tenor sax, tom breaks, chair-smash cymbals, the band playing faster as the fists fly, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
3. Stairwell noir fistfight, 120 bpm in E-flat minor, tight bongos, baritone-sax riff, muted trumpet jabs, piano bass octaves, vibraphone daze, shadows trading punches on peeling wallpaper, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental

**Modern — `BGM/battle/modern/`**
1. Car-park thriller firefight, 138 bpm in E minor, hybrid drums, distorted synth bass, staccato strings, clipped brass, metallic hits, short radio-silence breaks between bursts, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
2. Hand-to-hand thriller combat, 122 bpm in B minor, dry punchy percussion, muted guitar riff, plucked cello, taiko accents, bass drops with each throw, a kitchen full of improvised weapons, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
3. Convoy-ambush thriller combat, 130 bpm in D Phrygian, frame drums with electronic kick, buzzing low oud riff, string slides, brass surges, dust, engines and crossfire, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental

**Western — `BGM/battle/western/`**
1. Saloon western gunfight, 142 bpm in A minor, galloping snare, twang-guitar stabs, frantic fiddle, slapped bass, trumpet edge, honky-tonk piano in splinters, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
2. Ridge-line western gunfight, 126 bpm in E minor, hoof-like toms, baritone guitar riff, whip-crack accents, horns echoing across rock, harmonica cry between volleys, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
3. Bandit-raid western combat, 134 bpm in D minor, spanish guitar strums, cajon, trumpets in thirds, string gallop, hand claps, torches circling an adobe mission, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental

**Postapoc — `BGM/battle/postapoc/`**
1. Gate-defence wasteland combat, 140 bpm in E minor, scrap-metal battery, growling bass, raw guitar riff, synth buzz, crowd-like stomps, sparks along a welded barricade, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
2. Fuel-raid wasteland combat, 126 bpm in F-sharp minor, industrial groove, slide guitar screams, chain hits, distorted harmonica, tyre-skid slides, two trucks grinding side by side, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
3. Feral-pack wasteland combat, 148 bpm in C minor, fast tribal toms, bone rattles, bowed bass snarls, duduk cry, cello stabs, backs together around a dying flare, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental

**Cyberpunk — `BGM/battle/cyberpunk/`**
1. Club-floor cyberpunk fight, 142 bpm in F minor, industrial techno kick, distorted bassline, glitch fills, synthwave stabs, strobe-like gates, smoke and chrome knuckles, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
2. Security-floor cyberpunk fight, 110 bpm half-time in B minor, heavy electro groove, saw-bass growls, icy arpeggio, metal guitar chugs, glass walls bursting in slow sheets, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
3. Gang-turf cyberpunk fight, 98 bpm in D minor, hard hip-hop drums, dirty sub bass, scratched samples, koto-like pluck riff, siren synth bends, bikes ringed around a rain-flooded court, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental

**Steampunk — `BGM/battle/steampunk/`**
1. Gearworks steampunk skirmish, 136 bpm in D minor, clanking percussion, driving strings, brass punches, woodwind runs, boiler hiss accents, sabres sparking on iron walkways, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
2. Automaton-guard steampunk skirmish, 116 bpm in 5/4 G minor, stomping piston rhythm, tuba and contrabassoon riff, xylophone rattles, cornet defiance, heavy brass fists swinging on schedule, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
3. Airship-boarding steampunk skirmish, 148 bpm in B-flat minor, snare gallop, racing violins, accordion stabs, cymbal gusts, cannon-like bass drum, grapples biting into the rail, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental

**Gothic — `BGM/battle/gothic/`**
1. Candlelit-hall gothic skirmish, 134 bpm in C minor, chamber-string ostinato, hard harpsichord chords, organ accents, urgent timpani, duelling violins, tall shadows and silver blades, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
2. Graveyard gothic skirmish, 122 bpm in F minor, spade-like percussion, low strings digging, bassoon snarls, tolling accents turned into rhythm, wild viola solo, hands breaking through wet soil, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
3. Vampire-hunt gothic skirmish, 146 bpm in G minor, tarantella tambourine, cimbalom runs, violin fury, horn signals, plucked bass, crossbow bolts across a moonlit nave, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental

**Urbanfantasy — `BGM/battle/urbanfantasy/`**
1. Neon-alley urban-fantasy fight, 140 bpm in D minor, heavy breakbeat, growling bass, brass stabs, tremolo guitar, violin slashes, iron pipe against claws, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
2. Warehouse-coven urban-fantasy fight, 124 bpm in F-sharp minor, stomping electronic kick, distorted cello riff, hand drums, detuned synth chops, salt circles scattering across concrete, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
3. Bridge-troll urban-fantasy fight, 104 bpm in A minor, slow-swinging heavy drums, fuzz bass, baritone sax roar, wah guitar, steel-cable percussion, headlights swerving around a giant, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental

**Spaceopera — `BGM/battle/spaceopera/`**
1. Hangar-bay space-opera skirmish, 138 bpm in C minor, crisp snare, heroic brass hits, string ostinato, timpani volleys, darting woodwinds, troopers pouring down a boarding ramp, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
2. Energy-duel space-opera skirmish, 128 bpm in E minor, sweeping string figures, trumpet cries, low-brass threats, harp streaks, poised silences, two old rivals on a narrow gantry, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
3. Dogfight space-opera skirmish, 156 bpm in D minor, triplet horns, racing violins, piccolo flares, rolling toms, bright rally theme, wingmen calling through debris, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental

**Pirate — `BGM/battle/pirate/`**
1. Boarding-action pirate skirmish, 140 bpm 6/8 in D minor, stamping deck percussion, savage fiddle, accordion chords, low-string heaves, brass hits, cutlasses through gun smoke, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
2. Tavern-brawl pirate skirmish, 158 bpm reel in G Mixolydian, spoons, barrels and boots, whistle and fiddle in unison, concertina squeeze, bottles as cymbals, laughter in the rhythm, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
3. Fort-assault pirate skirmish, 120 bpm march in E minor, field drums, trumpets, bouzouki riff, cello surge, cannon-like bass drum, ladders thrown against sea-wet stone, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental

**Cozy — `BGM/battle/cozy/`**
1. Scarecrow-uprising cozy scrap, 128 bpm in A minor, bouncy pizzicato, brushed snare, bassoon grumbles, wooden flute heroics, broom-swish percussion, straw flying across the square, immediate start, playful and quick, light-footed ensemble, clear warm mix, instrumental
2. Pillow-fort cozy scrap, 136 bpm in C major, snare march for toy soldiers, recorder fanfare, ukulele strum, tuba thumps, celesta sparkles, a very serious war before bedtime, immediate start, playful and quick, light-footed ensemble, clear warm mix, instrumental
3. Goose-versus-baker cozy scrap, 144 bpm in G major, clarinet honks, xylophone, quick upright piano, woodblock footwork, violin outrage, rolling pin held like a sword, immediate start, playful and quick, light-footed ensemble, clear warm mix, instrumental

**Eastasian — `BGM/battle/eastasian/`**
1. Courtyard-duel wuxia combat, 136 bpm in E minor pentatonic, driving taiko, aggressive guzheng ostinato, shakuhachi cries, pipa strikes, sudden stillness, blades circling under plum blossom, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
2. Teahouse-brawl wuxia combat, 148 bpm in A pentatonic, woodblocks and small gongs, nimble yangqin, dizi flurries, plucked bass, comic pauses, stools and chopsticks as weapons, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
3. Samurai-field combat, 116 bpm in D minor, deep taiko in broad strokes, shamisen attack, low string surge, conch-like horns, erhu cry, banners and spears in driving rain, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental

**Superhero — `BGM/battle/superhero/`**
1. Street-level superhero fight, 144 bpm in D minor, hybrid drums, string ostinato, brass hits, electric-guitar chugs, quick heroic motif between punches, henchmen scattering down the block, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
2. Bank-heist superhero fight, 118 bpm in G minor, funk-rock kit, fuzz bass, horn-section riffs, wah guitar, turntable accents, masks, marble floors and a cheeky grin, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
3. Team-up superhero fight, 132 bpm in E minor, interlocking percussion, each four bars led by a new instrument, violins, trumpet, guitar, synth, all combining for the final chorus, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental

**Pulp — `BGM/battle/pulp/`**
1. Dig-site pulp brawl, 142 bpm in D minor, jungle percussion, racing trumpets, string slashes, trombone smears, whip-like cracks, fists swinging between tent poles, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
2. River-raft pulp skirmish, 128 bpm in A minor, log drums, low flute flurries, brass jabs, marimba runs, churning cellos, darts hissing from the bank, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental
3. Moving-truck pulp brawl, 150 bpm in F minor, galloping snare, big-band shouts, swooping violins, xylophone knuckles, timpani tumbles, two fighters on a desert convoy at full speed, immediate start, tight human-scale ensemble, hard-hitting and agile, punchy clear mix, instrumental

## `boss/` — climactic showdowns

The fight everything led to. Massive choirs and doom brass belong here, exactly
what `battle/` excludes.

**Exclude:** light comedy, pop groove, background ambience, small ensemble

**Neutral — `BGM/boss/`**
1. Colossal final confrontation, 100 bpm in C minor, vast low choir and doom brass, half-time drums under racing strings, deep bell strikes, three mounting sections, a sky split open above the last battlefield, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
2. Titanic waltz of ruin, 150 bpm heavy 3/4 in E-flat minor, pounding taiko, brass clusters, choir shouting in rhythm, organ pedal, violins spiralling, something enormous turning to look, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
3. Industrial-orchestral showdown, 118 bpm in D minor, distorted bass and colossal drums, brass swells, solo contralto-like cello lament in the centre, then choir and full orchestra returning at double force, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental

**Fantasy — `BGM/boss/fantasy/`**
1. Dragon-on-its-hoard fantasy finale, 104 bpm in D minor, thundering taiko, war horns, full dark choir, furious string ostinato, wing-beat rhythm, a desperate folk theme rising against the brass, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
2. Lich-king fantasy finale, 88 bpm in F Phrygian, funeral drums, chanting low choir, tolling iron, icy high strings, contrabass brass, double-time assault in the last third, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
3. Giant-of-the-mountain fantasy finale, 76 bpm in B minor, earth-shaking slow drums, throat-singing drone, massed horns, hammer strikes, galloping strings circling an enemy too large to see whole, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental

**Scifi — `BGM/boss/scifi/`**
1. God-machine sci-fi finale, 112 bpm in C minor, crushing synth bass, industrial drums, orchestral brass blasts, mechanical choir, arpeggios multiplying section by section, a mind the size of a moon waking, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
2. Hive-queen sci-fi finale, 126 bpm in F-sharp minor, chittering percussion, slithering bass, shrieking strings, choir clusters, half-time crush in the middle, walls that breathe, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
3. Singularity sci-fi finale, 80 bpm in E minor, colossal slow beat, endlessly rising tones, pipe-organ synth, wide choir, time-stretched brass, a ship fighting at the edge of a black star, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental

**Horror — `BGM/boss/horror/`**
1. Source-of-nightmares horror finale, 92 bpm in B minor, ritual drums, shrieking string clusters, full dissonant choir, abyssal brass, a child's music-box tune crushed beneath the orchestra, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
2. Cult-summoning horror finale, 108 bpm in 5/4 E-flat minor, chanting whisper-choir, pounding skins, detuned organ, bowed metal howls, tempo dragging upward as the seal breaks, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
3. Drowned-god horror finale, 66 bpm in C minor, immense sub-bass tides, choir sliding between notes, contrabass brass groans, slow bell, strings swarming, black water filling the sky, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental

**Noir — `BGM/boss/noir/`**
1. Kingpin-penthouse noir finale, 96 bpm in F minor, heavy brass, urgent full strings, jagged piano, wailing trumpet, pounding toms, thunder over the terrace and one bullet left, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
2. Burning-theatre noir finale, 120 bpm in G minor, dark tango rhythm, bandoneon, slashing strings, trombone growls, timpani rolls, old lovers aiming at each other across the stage, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
3. Clock-tower noir finale, 84 bpm in C-sharp minor, massive bell and gear percussion, bass clarinet menace, brass pyramids, frantic violins, choir hum, the whole city below the slipping hands, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental

**Modern — `BGM/boss/modern/`**
1. Mastermind thriller finale, 110 bpm in D minor, hybrid orchestra, deep brass blasts, relentless processed drums, racing strings, dark choir pad, launch clock running beneath everything, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
2. Betrayal thriller finale, 92 bpm in B-flat minor, solo cello against pounding percussion, distorted bass, piano octaves, brass walls, choir swelling late, a mentor's voice on the wrong side, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
3. Sinking-tanker thriller finale, 128 bpm in C minor, steel-hull percussion, siren-like horns, driving bass, string cascades, huge half-time drops, water climbing deck by deck, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental

**Western — `BGM/boss/western/`**
1. High-noon western finale, 72 bpm in D minor, mariachi trumpet in doom, funeral drum, mission bell, vast strings, twang guitar strikes, choir rising behind a living legend, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
2. Burning-railhead western finale, 116 bpm in A minor, locomotive percussion, massed horns, spanish guitar fury, choir shouts, fiddle frenzy, an iron baron on the last armoured train, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
3. Ghost-posse western finale, 98 bpm in E minor, spectral whistling, thunder hooves, baritone guitar, men's choir, electric storm strings, riders of smoke crossing the graveyard, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental

**Postapoc — `BGM/boss/postapoc/`**
1. Warlord wasteland finale, 112 bpm in E minor, crushing scrap percussion, walls of distorted guitar, chanting drone-choir, engine-like bass, war horns, an arena of iron and firelight, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
2. Buried-weapon wasteland finale, 86 bpm in C minor, klaxon motif in low brass, colossal slow drums, tape-warped choir, bowed steel, duduk lament before the last countdown, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
3. Mutant-colossus wasteland finale, 100 bpm in F-sharp minor, seismic toms, bass-guitar roar, shrieking slide, string swarms, group stomps, hooks and harpoons thrown at a walking mountain, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental

**Cyberpunk — `BGM/boss/cyberpunk/`**
1. Megacorp-AI cyberpunk finale, 120 bpm in F minor, crushing industrial techno, distorted bass, racing arpeggios, cold digital choir, orchestral brass, a face forming across every screen, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
2. Cyborg-assassin cyberpunk finale, 138 bpm in D minor, metal-guitar chugs, brutal electro drums, screaming lead synth, choir stabs, sudden silent blade-draw, rooftop lightning, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
3. Orbital-elevator cyberpunk finale, 94 bpm in B-flat minor, giant half-time drums, widening bass drones, synth organ, choir climbing, arps racing overhead, the city shrinking to embers, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental

**Steampunk — `BGM/boss/steampunk/`**
1. Engine-god steampunk finale, 104 bpm in C minor, thundering pistons, massive Victorian brass, pipe organ, furious strings, steam blasts, choir, a colossus rising through the factory roof, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
2. Mad-inventor steampunk finale, 132 bpm in G minor, manic organ toccata, xylophone frenzy, snare volleys, brass laughter, electrical crackle percussion, choir bursts between lightning bolts, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
3. Dreadnought-airship steampunk finale, 90 bpm in E-flat minor, slow war march, low brass wall, cannon drums, violins in storm, solemn choir, a flying fortress eclipsing the sun, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental

**Gothic — `BGM/boss/gothic/`**
1. Shattered-nave gothic finale, 108 bpm in D minor, enormous pipe organ, full choir, thundering timpani, furious violins, great bells, an ancient curse unfolding wings of glass, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
2. Vampire-lord gothic finale, 168 bpm dark waltz in B-flat minor, sweeping strings, harpsichord torrents, brass, choir in seductive then savage phrases, a ballroom floor cracking open, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
3. Family-crypt gothic finale, 72 bpm in F minor, slow requiem drums, choir in Latin-like syllables, solo viola grief, organ avalanches, generations rising to claim the last heir, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental

**Urbanfantasy — `BGM/boss/urbanfantasy/`**
1. Unveiled-city-god urban-fantasy finale, 100 bpm in E minor, massive electronic bass, heavy live drums, urgent brass, full strings, choir through static, skyscrapers bending inward, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
2. Fae-queen urban-fantasy finale, 124 bpm in C-sharp minor, icy bells, breakbeat, distorted fiddle, choir laughter-like runs, brass blows, winter falling on a midnight motorway, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
3. Demon-landlord urban-fantasy finale, 88 bpm in A minor, swaggering doom groove, baritone sax, fuzz bass, organ, gospel-dark choir, trombones, a tower whose floors only go down, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental

**Spaceopera — `BGM/boss/spaceopera/`**
1. Dreadnought space-opera finale, 100 bpm in C minor, vast low brass, full choir, timpani thunder, racing strings, defiant horn theme, a hull blotting out the stars, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
2. Fallen-knight space-opera finale, 126 bpm in F minor, choir in rapid chant, violin fury, trumpet cries, tragic theme on cellos at the centre, two blades above a river of fire, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
3. Emperor's-throne space-opera finale, 70 bpm in E-flat minor, slow ceremonial drum, contrabass choir, cold celesta, brass monoliths, late heroic surge in major, power crackling from an empty smile, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental

**Pirate — `BGM/boss/pirate/`**
1. Kraken pirate finale, 108 bpm 6/8 in D minor, thundering decks, massive low brass, furious fiddle, men's choir, rope-snap percussion, tentacles against lightning, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
2. Ghost-fleet pirate finale, 84 bpm in B minor, slow oar drum, choir of drowned sailors, detuned accordion, organ, strings in gale, lanterns glowing green under torn sails, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
3. Admiral's-flagship pirate finale, 132 bpm in G minor, broadside drums, naval brass at full power, racing strings, choir cheers, shanty theme transformed into a battle hymn, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental

**Cozy — `BGM/boss/cozy/`**
1. Great-storm cozy finale, 112 bpm in D minor lifting to D major, warm orchestral drums, bold piano, wooden flute, sweeping strings, the whole village holding one rope together, dramatic for a small world, warm and big-hearted, rich storybook mix, instrumental
2. Grumpy-giant cozy finale, 92 bpm in G minor, big friendly timpani, tuba footsteps, brave clarinet, children's-choir-like glockenspiel, strings swelling, a snack offered at the crucial moment, dramatic for a small world, warm and big-hearted, rich storybook mix, instrumental
3. Harvest-spirit cozy finale, 126 bpm in A minor, folk fiddle, stamping drum circle, accordion, soft horns, rising key changes, lanterns raised against the longest night, dramatic for a small world, warm and big-hearted, rich storybook mix, instrumental

**Eastasian — `BGM/boss/eastasian/`**
1. Demon-lord shrine finale, 112 bpm in D minor, massed taiko, dark choir, furious guzheng, piercing shakuhachi, low brass, burning torii and an unmasked face, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
2. Celestial-dragon finale, 96 bpm in A minor pentatonic, storm drums, soaring erhu, choir in wide intervals, gongs, silk strings in torrents, a river standing upright in the sky, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
3. Last-shogun finale, 78 bpm in E minor, monumental slow taiko, biwa strikes, chant-like men's choir, brass, one naked shamisen solo, snow and two armies falling silent, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental

**Superhero — `BGM/boss/superhero/`**
1. Archvillain superhero finale, 116 bpm in C minor, blockbuster brass, relentless drums, dark choir, string ostinato, heroic theme broken and rebuilt, a skyline coming apart, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
2. Mirror-self superhero finale, 130 bpm in B minor, distorted guitar, inverted hero motif in low brass, frantic strings, electronic ruptures, choir hits, two identical capes in the rain, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
3. World-eater superhero finale, 82 bpm in E-flat minor, cosmic organ, titanic slow drums, wide choir, brass monoliths, one trumpet refusing to yield, sunlight going out over the harbour, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental

**Pulp — `BGM/boss/pulp/`**
1. Temple-god pulp finale, 108 bpm in C minor, thundering jungle drums, gongs, serial brass, chanting choir, frenzied strings, stone eyes opening above a pit of fire, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
2. Doomsday-zeppelin pulp finale, 134 bpm in F minor, marching snare, roaring trombones, organ villainy, violin peril, choir hits, a countdown over the lights of the city, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental
3. Lost-world-tyrant pulp finale, 94 bpm in D minor, huge footfall drums, bellowing low brass, shrieking woodwinds, log-drum frenzy, choir, volcano glow behind prehistoric teeth, overwhelming scale, long dramatic arc with a crushing final section, huge deep mix, instrumental

## `mystery/` — investigation, ruins, strangeness

Curious and unsettling in equal measure.

**Exclude:** heavy drums, heroic fanfare, jump scare, happy ending

**Neutral — `BGM/mystery/`**
1. Puzzle-solving mystery piece, 76 bpm in A minor, muted marimba pattern with one missing note, solo viola questions, low held synth, glass taps, a clue turned over under a lamp, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
2. Wide-open mystery piece, 56 bpm in E Phrygian, bowed vibraphone, distant piano notes, slow bass clarinet, wind-chime shimmer, an open door in the middle of a field, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
3. Restless-curiosity mystery piece, 98 bpm in C minor, pizzicato cello, soft hand percussion, clarinet and celesta in canon, string swells that ask and withdraw, footsteps hurrying after a pattern, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental

**Fantasy — `BGM/mystery/fantasy/`**
1. Rune-lit fantasy mystery, 60 bpm in D Dorian, glass harmonica, harp harmonics, slow viola, soft drum like a stone door, women's humming, letters glowing beneath moss, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
2. Wizard's-library fantasy mystery, 88 bpm in G minor, celesta scampering, bassoon thinking aloud, pizzicato strings, small bells, swirling flutes, books that rearrange when unwatched, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
3. Sunken-ruin fantasy mystery, 52 bpm in B minor, low whistle with long echo, dripping dulcimer, drone strings, distant horn, a mosaic floor under clear green water, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental

**Scifi — `BGM/mystery/scifi/`**
1. Silent-signal sci-fi mystery, 64 bpm in F minor, repeating five-note tone, glassy pads, detuned electric piano, faint static, bass swells, a transmission older than its star, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
2. Xeno-artefact sci-fi mystery, 78 bpm in 7/4 C Lydian, bell-like FM tones in shifting order, breathy synth, soft sub pulse, string harmonics, geometry folding in a gloved hand, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
3. Missing-crew sci-fi mystery, 58 bpm in A minor, slow electronic drip, warm organ gone cold, solo violin, distant hull resonance, half-finished meals beneath steady lights, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental

**Horror — `BGM/mystery/horror/`**
1. Attic-discovery horror mystery, 54 bpm in C-sharp minor, lone music box, prepared piano, minor viola phrases, whispering breath textures, dust lifting from a covered mirror, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
2. Case-file horror mystery, 72 bpm in D minor, muted electric piano, slow tape loop, bowed bass, clicking projector rhythm, the same face in every photograph, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
3. Fog-village horror mystery, 60 bpm in F Phrygian, distant harmonium hymn, low hand bell, plucked zither, cold string pad, every resident turning to look, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental

**Noir — `BGM/mystery/noir/`**
1. Desk-lamp noir mystery, 66 bpm in G minor, vibraphone, sparse piano, muted trumpet sigh, clock tick, soft bowed bass, names connected by red string, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
2. Mansion-interview noir mystery, 80 bpm in B-flat minor, quiet beguine rhythm, flute in low register, harp, clarinet doubts, plucked strings, a widow answering too quickly, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
3. Harbour-fog noir mystery, 58 bpm in E minor, baritone sax murmurs, foghorn-like trombone, brushed cymbal, tremolo guitar, water slapping an empty boat, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental

**Modern — `BGM/mystery/modern/`**
1. Paper-trail modern mystery, 90 bpm in A minor, ticking electronic loop, felt piano, warm bass pulse, violin harmonics, chords shifting one note at a time, an account number that repeats, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
2. Cold-case modern mystery, 62 bpm in E minor, solo piano, slow synth haze, distant electric guitar, cello slide, soft reversed notes, rain on an evidence-room window, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
3. Remote-island modern mystery, 70 bpm in C Dorian, bowed guitar, airy choir pad, frame drum, folk fiddle fragment, sea-like noise, a lighthouse keeping someone else's schedule, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental

**Western — `BGM/mystery/western/`**
1. Ghost-town western mystery, 58 bpm in E minor, muted guitar harmonics, lonesome whistle, low tremolo strings, creak-like bow scrapes, a set table under years of dust, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
2. Medicine-show western mystery, 84 bpm in A minor, odd little waltz for pump organ, banjo plucks, clarinet, soft snare, bottles that glow after dark, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
3. Sacred-canyon western mystery, 52 bpm in D minor, cedar flute, deep slow drum, rattles, glassy strings, echo returning one note different, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental

**Postapoc — `BGM/mystery/postapoc/`**
1. Strange-lights wasteland mystery, 60 bpm in B minor, detuned piano, kalimba, humming drones, soft irregular ticks, slide guitar moan, blue glow beyond the ruins, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
2. Old-world-archive wasteland mystery, 72 bpm in G Dorian, tape loops of forgotten melodies, bowed glass, plucked bass, warm organ, a slideshow still running in the dark, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
3. Buried-signal wasteland mystery, 80 bpm in D minor, morse-like synth blips, bottle percussion, duduk, cello drones, coordinates scratched into a bunker door, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental

**Cyberpunk — `BGM/mystery/cyberpunk/`**
1. Encrypted-memory cyberpunk mystery, 74 bpm in F-sharp minor, half-speed beat, glassy pings, darksynth pad, fragmented piano sample, slow bass, somebody else's childhood on a chip, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
2. Missing-android cyberpunk mystery, 62 bpm in C minor, smoky synth sax, wide analog brass, rain-soft noise, sub drone, small music-box tones, an eye reflecting a second city, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
3. Data-haven cyberpunk mystery, 94 bpm in B-flat minor, muted techno pulse, data chirps in pattern, bowed synth, dub echoes, one server answering in poetry, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental

**Steampunk — `BGM/mystery/steampunk/`**
1. Impossible-blueprint steampunk mystery, 78 bpm in E minor, clock ticks in odd groupings, music box, pizzicato, curious cornet, harmonium chords, a machine drawn before it was invented, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
2. Vanished-inventor steampunk mystery, 64 bpm in C minor, slow winding-key percussion, bass clarinet, solo violin, glass bells, warm tea beside an empty coat, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
3. Submersible steampunk mystery, 56 bpm in G minor, sonar-like celesta, low tuba breath, bubbling harp, soft valve hiss, lamp light catching a brass city on the seabed, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental

**Gothic — `BGM/mystery/gothic/`**
1. Locked-library gothic mystery, 62 bpm in A minor, sparse harpsichord, chamber strings, quiet organ, tiny bell, a missing page and fresh ink, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
2. Portrait-double gothic mystery, 84 bpm waltz in D-flat minor, cello and flute in mirrored phrases, harp, muted violins, slow ritard at each cadence, a face painted a century too early, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
3. Marsh-lantern gothic mystery, 54 bpm in F minor, low clarinet, soft choir hum, viola harmonics, cimbalom drops, pale lights leading off the causeway, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental

**Urbanfantasy — `BGM/mystery/urbanfantasy/`**
1. Warm-sigil urban-fantasy mystery, 80 bpm in C minor, trip-hop ticks, sparse jazz piano, dark pads, bowed bass, chalk marks beneath an overpass still glowing, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
2. Pawnshop-relic urban-fantasy mystery, 92 bpm in E-flat minor, sly upright bass, finger snaps, clarinet, toy piano, vibraphone, a ring that prices its owner, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
3. Night-hospital urban-fantasy mystery, 60 bpm in B minor, electric piano with tremolo, low hum, distant violin, soft pulse tones, a patient whose shadow is missing, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental

**Spaceopera — `BGM/mystery/spaceopera/`**
1. Star-chart space-opera mystery, 58 bpm in D minor, celesta, harp glints, low brass drone, oboe, hushed strings, a temple older than the first starship, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
2. Masked-envoy space-opera mystery, 76 bpm in F Phrygian, plucked exotic zither, muted horns, light hand drum, sinuous flute, silk robes and a borrowed name, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
3. Derelict-cruiser space-opera mystery, 52 bpm in A minor, solo bassoon, sparse timpani, string harmonics, far choir breath, a flag from a war nobody recorded, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental

**Pirate — `BGM/mystery/pirate/`**
1. Phantom-island pirate mystery, 60 bpm in E minor, fiddle harmonics, accordion sighs, slow wood percussion, harp fog, compass turning a full circle, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
2. Treasure-riddle pirate mystery, 90 bpm in A Dorian, plucked bouzouki, bassoon, soft shaker, whistle answering itself, cello pizzicato, skull carvings and counted steps, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
3. Sunken-bell pirate mystery, 50 bpm in D minor, muffled bell, low whale-like strings, concertina, women's humming, light moving beneath a calm bay, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental

**Cozy — `BGM/mystery/cozy/`**
1. Missing-pie cozy mystery, 92 bpm in G minor, tiptoe pizzicato, clarinet, felt piano, woodblock, celesta giggles, footprints in spilled flour, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
2. Attic-treasure cozy mystery, 70 bpm in F major, music box, warm guitar, wooden flute, brushed pulse, gentle strings, letters tied with blue ribbon, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
3. Midnight-visitor cozy mystery, 78 bpm in D Dorian, soft lo-fi ticks, bassoon, vibraphone, plucked bass, someone kindly repairing shoes while the village sleeps, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental

**Eastasian — `BGM/mystery/eastasian/`**
1. Brushstroke-riddle mystery, 54 bpm in D minor pentatonic, sparse guzheng, shakuhachi, low drone, far temple bell, wet ink forming a warning, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
2. Fox-spirit mystery, 82 bpm in G pentatonic minor, pipa in teasing phrases, small bells, dizi, soft hand drum, erhu laughter, a guest whose shadow has a tail, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
3. Imperial-tomb mystery, 58 bpm in A minor, bronze-bell chimes, low guqin, slow drum, string mist, clay soldiers facing the wrong way, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental

**Superhero — `BGM/mystery/superhero/`**
1. Evidence-wall superhero mystery, 86 bpm in C minor, piano ostinato, soft electronic pulse, cello theme, brass shadow, one clue from the pattern, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
2. Alien-technology superhero mystery, 68 bpm in E minor, glass-like synths, low strings, solo horn, granular shimmer, a shard humming in the laboratory drawer, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
3. Secret-identity superhero mystery, 94 bpm in A minor, sly jazz bass, brushed kit, vibraphone, clarinet, muted trumpet hint, two people always seen apart, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental

**Pulp — `BGM/mystery/pulp/`**
1. Hieroglyph pulp mystery, 62 bpm in C Phrygian, tomb-echo drum, winding oboe, muted brass, harp, sand trickling from a hidden seam, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
2. Night-express pulp mystery, 96 bpm in F minor, train-rhythm strings, clarinet intrigue, piano, brushed snare, cimbalom, six passports and one passenger, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental
3. Crystal-skull pulp mystery, 56 bpm in B minor, glass harmonica, low flute, slow log drum, violin shimmer, tam-tam breath, jungle birds falling silent together, sparse arrangement, curious and slightly unsettled, long reverb, clear space for a speaking voice, instrumental

## `dread/` — horror, something is very wrong

Texture more than tune. Wrongness builds slowly and nothing jumps out.

**Exclude:** catchy hook, upbeat rhythm, heroic brass, jump scare

**Neutral — `BGM/dread/`**
1. Dark ambient dread piece, 48 bpm, sub-bass swells, bowed metal, detuned strings, slow heartbeat, breath-like textures, light thinning at the edge of a room, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
2. Slow-descent dread piece, free time in B-flat minor, cello cluster sliding downward over minutes, distant piano thuds, air-pressure rumble, a staircase with one step too many, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
3. Cold-stillness dread piece, 40 bpm, thin violin harmonics, glass rubbed slowly, very low drum at long intervals, hollow wind tone, a crowd standing motionless in the dark, very sparse, glacial pacing, heavy low end, empty middle register, instrumental

**Fantasy — `BGM/dread/fantasy/`**
1. Silent-forest fantasy dread, 46 bpm in D minor, bowed psaltery, dissonant choir breaths, deep skin drum, low horn groan, darkness too thick between the trees, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
2. Plague-village fantasy dread, 52 bpm in E Phrygian, drone fiddle, cracked hand bell, dragging footfall drum, bass recorder, crows waiting on every roof, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
3. Sealed-throne fantasy dread, free time in C minor, contrabass choir, iron groans, slow harp strings struck low, faint war drum below the stone, a crown that whispers, very sparse, glacial pacing, heavy low end, empty middle register, instrumental

**Scifi — `BGM/dread/scifi/`**
1. Dead-deck sci-fi dread, 50 bpm, groaning hull bass, bowed metal, detuned synth, muffled alarm pulse, slow filter breath, a crew count one higher than it should be, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
2. Black-ocean-moon sci-fi dread, free time in F-sharp minor, pressure drones, sonar with a second reply, glassy tones bending, sub swells, ice creaking above the submarine, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
3. Cloning-bay sci-fi dread, 60 bpm in A minor, machine respirator rhythm, sterile sine tones, slow string smear, low electronic growl, the same hand against every tank, very sparse, glacial pacing, heavy low end, empty middle register, instrumental

**Horror — `BGM/dread/horror/`**
1. Behind-the-light horror dread, 44 bpm, deep sub swells, bowed cymbal, detuned viola pair, breathy choir, irregular heartbeat, a figure at the edge of the lamp, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
2. Under-the-ice horror dread, free time in E-flat minor, scraping glass, contrabass harmonics, distant knocks in threes, frozen piano resonance, a pale shape moving below, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
3. Family-tape horror dread, 56 bpm, warped cassette lullaby, low hum, flickering static, organ cluster fading in, a birthday recording with an extra voice, very sparse, glacial pacing, heavy low end, empty middle register, instrumental

**Noir — `BGM/dread/noir/`**
1. Body-in-the-alley noir dread, 50 bpm in C minor, bowed bass, dissonant muted brass, far clarinet wail, slow brush scrape, rain washing chalk away, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
2. Empty-dancehall noir dread, 58 bpm in F minor, ballad piano decaying note by note, tremolo strings, trombone breath, a mirror ball turning above dark stains, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
3. River-dredging noir dread, 46 bpm in B minor, chain-like percussion, baritone sax multiphonics, low organ, cold vibraphone, lanterns leaning over black water, very sparse, glacial pacing, heavy low end, empty middle register, instrumental

**Modern — `BGM/dread/modern/`**
1. Operation-gone-wrong modern dread, 52 bpm, deep synth swells, dissonant strings, far alarm, radio breath, one steady dot blinking on an empty map, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
2. Quarantine modern dread, 60 bpm in G minor, ventilator-like pulse, high thin synth, slow piano, sub drop at long intervals, plastic curtains moving in still air, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
3. Missing-hours modern dread, free time, reversed traffic-like textures, cello slides, electric hum, broken phone-tone melody, a hotel corridor that loops, very sparse, glacial pacing, heavy low end, empty middle register, instrumental

**Western — `BGM/dread/western/`**
1. Buzzard-canyon western dread, 48 bpm in E minor, bowed bass, slack detuned guitar, scraping wind tones, bone rattle, something waiting past the switchback, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
2. Dry-well western dread, 54 bpm in A Phrygian, low harmonica cluster, single bass drum, fiddle harmonics, rope-creak bowing, a voice-like whistle from below, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
3. Snowbound-pass western dread, 42 bpm in C minor, hollow flute, frozen banjo plucks, wide cold strings, distant slow drum, wagons half buried and too much meat, very sparse, glacial pacing, heavy low end, empty middle register, instrumental

**Postapoc — `BGM/dread/postapoc/`**
1. Crater wasteland dread, 46 bpm, irradiated sub swells, groaning metal, detuned strings, siren lost in wind, footprints that go in only, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
2. Subway-shelter wasteland dread, 56 bpm in D minor, drip-like percussion, low chant-like hum, scraped pipe, tape hiss swells, candles going out along the platform, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
3. Smiling-settlement wasteland dread, 64 bpm in F major soured, cheerful old song at half speed, kalimba out of tune, bass drone rising, fresh paint over the bullet holes, very sparse, glacial pacing, heavy low end, empty middle register, instrumental

**Cyberpunk — `BGM/dread/cyberpunk/`**
1. Impossible-feed cyberpunk dread, 54 bpm, distorted sub swells, glitching bowed metal, submerged alarm, stuttering choir pad, a camera showing a room that was demolished, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
2. Flatline cyberpunk dread, 60 bpm in C-sharp minor, steady thin tone, slow kick far away, decaying synth chord, digital breath, rows of sleepers dreaming one dream, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
3. Organ-market cyberpunk dread, 72 bpm in E-flat minor, sluggish industrial beat, wet mechanical clicks, detuned pads, bass growl, refrigerator light through hanging plastic, very sparse, glacial pacing, heavy low end, empty middle register, instrumental

**Steampunk — `BGM/dread/steampunk/`**
1. Dreaming-machine steampunk dread, 50 bpm, boiler drone, gears slipping out of time, detuned violins, steam sighs, bass drum thud, a factory working with nobody inside, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
2. Clockwork-child steampunk dread, 58 bpm in A minor, broken music box, ticking that speeds and stops, low harmonium, viola scrape, porcelain eyes following, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
3. Black-fog steampunk dread, 44 bpm in C minor, low foghorn brass, distant iron groans, choir breath, slow chain, street lamps swallowed one at a time, very sparse, glacial pacing, heavy low end, empty middle register, instrumental

**Gothic — `BGM/dread/gothic/`**
1. Crypt-door gothic dread, 46 bpm in F-sharp minor, organ pedal, chamber-string clusters, stone-deep heartbeat, faint harpsichord, candle flames leaning the same way, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
2. Bride's-room gothic dread, 60 bpm slow waltz in E minor, cracked piano, glass bells, cello sigh, violin harmonics, a wedding table laid for the dead, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
3. Flooded-abbey gothic dread, free time in D minor, submerged choir, low bell under water, bowed psaltery, dripping harp, prayers rising from beneath the floor, very sparse, glacial pacing, heavy low end, empty middle register, instrumental

**Urbanfantasy — `BGM/dread/urbanfantasy/`**
1. Wrong-siren urban-fantasy dread, 52 bpm in G minor, electronic drone, horn half-tones, siren-like glide, subterranean kick, every pigeon in the square facing east, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
2. Thirteenth-floor urban-fantasy dread, 64 bpm in B-flat minor, lift-motor hum, muted piano, slow dub echo, bowed bass, a button that appears after midnight, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
3. Hollow-king urban-fantasy dread, 48 bpm in C minor, antler-knock percussion, low choir hum, tunnel wind, detuned fiddle, bus shelters filling with dead leaves, very sparse, glacial pacing, heavy low end, empty middle register, instrumental

**Spaceopera — `BGM/dread/spaceopera/`**
1. Silent-fleet space-opera dread, 46 bpm in C minor, orchestral sub swells, low brass, single timpani, distant choir, a hundred ships gone quiet, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
2. Dark-prophecy space-opera dread, 54 bpm in F minor, contrabassoon, whispering strings, slow gong, bass choir hum, an old enemy's symbol freshly carved, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
3. Dying-sun space-opera dread, free time in A-flat minor, vast falling strings, cold celesta, horn far away, deep organ, red light crossing an abandoned palace, very sparse, glacial pacing, heavy low end, empty middle register, instrumental

**Pirate — `BGM/dread/pirate/`**
1. Black-water pirate dread, 44 bpm in D minor, creaking low wood, detuned fiddle, wind tones, slow deep drum, pale wake-lights circling the keel, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
2. Cursed-gold pirate dread, 58 bpm in B minor, coin-like high percussion, low concertina, dragging chain, whisper-like flute, a dead crew's laughter in the bilge, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
3. Dead-calm pirate dread, free time in E minor, glassy sustained strings, single bell, bowed bass sigh, faint humming, a mirror sea and something standing on it, very sparse, glacial pacing, heavy low end, empty middle register, instrumental

**Cozy — `BGM/dread/cozy/`**
1. Half-step-wrong cozy unease, 60 bpm in A minor, felt piano, hollow flute sighs, soft low drone, slow clock, the cat refusing one corner of the kitchen, gently worried, very sparse, slow pacing, soft low end, instrumental
2. Dark-wood-edge cozy unease, 66 bpm in D Dorian, soft bass clarinet, plucked harp, breathy recorder, muted drum, lantern light ending exactly at the fence, gently worried, very sparse, slow pacing, soft low end, instrumental
3. Quiet-market cozy unease, 56 bpm in F minor, music box slowing down, low strings, single glockenspiel, distant wind tone, every stall open and nobody home, gently worried, very sparse, slow pacing, soft low end, instrumental

**Eastasian — `BGM/dread/eastasian/`**
1. Open-shrine-gate dread, 44 bpm in insen scale, shakuhachi drone, detuned guzheng, far taiko, bell shiver, paper charms peeling in still air, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
2. Drowned-bride dread, 52 bpm in A minor, erhu sliding between notes, water-drop koto, low gong, breath textures, wet footprints crossing dry tatami, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
3. Hundred-candles dread, free time in D minor, low biwa strikes, monks' hum, wooden block, high reed tone, one flame dying after each story, very sparse, glacial pacing, heavy low end, empty middle register, instrumental

**Superhero — `BGM/dread/superhero/`**
1. Wrong-sky superhero dread, 50 bpm in C minor, hybrid drones, string clusters, slow alarm-like horn, deep impacts, a violet stain spreading over downtown, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
2. Fallen-hero superhero dread, 58 bpm in E-flat minor, heroic theme slowed to a crawl, low piano, distorted bass swell, choir breath, a symbol burning on the courthouse, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
3. Mind-control superhero dread, 66 bpm in F minor, too-perfect electronic pulse, smiling glockenspiel, detuned strings, low growl, a whole street waving in unison, very sparse, glacial pacing, heavy low end, empty middle register, instrumental

**Pulp — `BGM/dread/pulp/`**
1. Watching-idol pulp dread, 48 bpm in C minor, tomb drone, sparse detuned brass, slow drum, dry shaker, lantern light sliding along golden eyes, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
2. Antarctic-dig pulp dread, 54 bpm in F-sharp minor, icy string glissandi, bass clarinet, deep gong, wind machine tone, shapes in the ice older than fish, very sparse, glacial pacing, heavy low end, empty middle register, instrumental
3. Mummy's-breath pulp dread, 60 bpm in D Phrygian, low oboe, sand-like percussion, harp in bass register, trombone sighs, a sealed coffin warm to the touch, very sparse, glacial pacing, heavy low end, empty middle register, instrumental

## `triumph/` — victory, celebration

The storm has passed and the joy was earned.

**Exclude:** jump scares, funeral tempo, cheesy synth brass, sitcom music

**Neutral — `BGM/triumph/`**
1. Golden victory theme, 96 bpm in D major, noble horns, soaring strings, timpani rolls, choir lifting the final phrase, dawn breaking after the storm, earned joy, full warm climax, bright open mix, instrumental
2. Joyful homecoming theme, 118 bpm in G major, hand claps, acoustic guitars, fiddle-like violin tune, brass joining the last chorus, strangers embracing in the street, earned joy, full warm climax, bright open mix, instrumental
3. Quiet-to-glorious victory theme, 72 bpm in B-flat major, solo piano, strings gathering, French horn melody, full orchestra in the last third, survivors looking up at open sky, earned joy, full warm climax, bright open mix, instrumental

**Fantasy — `BGM/triumph/fantasy/`**
1. Banner-raising fantasy fanfare, 92 bpm in D major, French horns, harp flourishes, cymbal swells, choir, broad string melody, sunrise over a held field, earned joy, full warm climax, bright open mix, instrumental
2. Feast-hall fantasy celebration, 126 bpm jig in G major, fiddle, pipes-like reed, bodhran, stamping boots, brass toast at the end, cups raised to the heroes, earned joy, full warm climax, bright open mix, instrumental
3. Coronation fantasy theme, 80 bpm in B-flat major, trumpets, organ-warm strings, processional drums, treble choir, bells, petals falling along a white road, earned joy, full warm climax, bright open mix, instrumental

**Scifi — `BGM/triumph/scifi/`**
1. Atmosphere-break sci-fi anthem, 110 bpm in E major, soaring synth lead, bright analog pads, rising arpeggios, hybrid strings, a ship climbing into sunrise, earned joy, full warm climax, bright open mix, instrumental
2. First-contact-success sci-fi theme, 88 bpm in A Lydian, glass bells, warm electric piano, slow choir synth, french horn, two languages finding the same chord, earned joy, full warm climax, bright open mix, instrumental
3. Mission-control sci-fi celebration, 124 bpm in C major, crisp electronic drums, bouncing bass, joyful plucked synth, string lifts, headsets thrown into the air, earned joy, full warm climax, bright open mix, instrumental

**Horror — `BGM/triumph/horror/`**
1. Gray-morning horror reprieve, 66 bpm in A major, fragile piano, warm strings pushing through dissonance, music box finally in tune, survivors on wet grass, hard-won relief, gentle warm climax, soft open mix, instrumental
2. Seal-restored horror victory, 80 bpm in D minor to D major, slow drums, women's choir, organ brightening, cello song, the lamp burning steadily again, hard-won relief, gentle warm climax, soft open mix, instrumental
3. Daylight-highway horror victory, 104 bpm in G major, worn electric guitar, steady kit, warm synth, hopeful violin, the town shrinking in the mirror, hard-won relief, gentle warm climax, soft open mix, instrumental

**Noir — `BGM/triumph/noir/`**
1. Case-closed noir resolve, 84 bpm swing in F major, confident muted trumpet, brushes, warm strings, lounge piano smile, dawn striping the office blinds, earned joy, full warm climax, bright open mix, instrumental
2. Newspaper-headline noir victory, 144 bpm in B-flat major, big band in full swing, clarinet solo, trombone cheers, snare snap, presses rolling at five in the morning, earned joy, full warm climax, bright open mix, instrumental
3. Last-ferry noir victory, 66 bpm in E-flat major, tenor sax, slow strings, vibraphone, soft bass, two honest people on deck with the city behind them, earned joy, full warm climax, bright open mix, instrumental

**Modern — `BGM/triumph/modern/`**
1. Mission-accomplished modern anthem, 112 bpm in D major, hybrid pulse, soaring strings, bright brass, piano striking home, sunlight filling a glass skyline, earned joy, full warm climax, bright open mix, instrumental
2. Clean-getaway modern victory, 104 bpm in G major, funky bass, brushed breakbeat, flute, muted guitar, brass smirk, champagne opened on a slow train, earned joy, full warm climax, bright open mix, instrumental
3. Reunion modern victory, 76 bpm in C major, solo piano, warm electric guitar swells, strings, gentle kick entering, airport doors sliding apart, earned joy, full warm climax, bright open mix, instrumental

**Western — `BGM/triumph/western/`**
1. Hats-in-the-air western victory, 116 bpm in D major, fiddle, mariachi trumpet, full strings, church bells, hoofbeats easing to a walk, a town alive again, earned joy, full warm climax, bright open mix, instrumental
2. Barn-dance western victory, 132 bpm in G major, banjo, fiddle, mandolin, upright bass, boot stomps, accordion swells, lanterns strung from the rafters, earned joy, full warm climax, bright open mix, instrumental
3. Open-range western victory, 84 bpm in A major, solo harmonica, twang guitar, broad horns, slow bass drum, a rider cresting the last hill towards home, earned joy, full warm climax, bright open mix, instrumental

**Postapoc — `BGM/triumph/postapoc/`**
1. Standing-walls wasteland victory, 92 bpm in G major, junk percussion turned festive, soaring slide guitar, strings, trumpet, sun burning through the haze, earned joy, full warm climax, bright open mix, instrumental
2. Water-flowing wasteland victory, 78 bpm in D major, kalimba, hand drums, group humming, cello bloom, bright guitar, children running under a mended pump, earned joy, full warm climax, bright open mix, instrumental
3. Radio-tower wasteland victory, 120 bpm in E major, rough rock drums, overdriven guitar, organ, tambourine, every settlement answering on the same frequency, earned joy, full warm climax, bright open mix, instrumental

**Cyberpunk — `BGM/triumph/cyberpunk/`**
1. Paid-in-full cyberpunk triumph, 118 bpm in A major, driving retro drums, soaring synthwave lead, bright pads, glassy bells, rain breaking over the skyline, earned joy, full warm climax, bright open mix, instrumental
2. Signal-freed cyberpunk triumph, 128 bpm in F major, warm house groove, piano chords, rising arpeggios, vocal-like synth chops, every billboard showing the truth, earned joy, full warm climax, bright open mix, instrumental
3. Sunrise-over-sprawl cyberpunk triumph, 84 bpm in C major, half-time beat, wide analog brass, tender lead, soft guitar delays, first orange light on wet chrome, earned joy, full warm climax, bright open mix, instrumental

**Steampunk — `BGM/triumph/steampunk/`**
1. Pennant-streaming steampunk triumph, 108 bpm march in E-flat major, Victorian brass, bright strings, bells, accordion, piston percussion, airships rising into morning, earned joy, full warm climax, bright open mix, instrumental
2. Grand-exhibition steampunk triumph, 138 bpm polka in C major, clarinet, tuba, glockenspiel, snare, hand organ, medals pinned to oil-stained coats, earned joy, full warm climax, bright open mix, instrumental
3. Great-engine-restored steampunk triumph, 76 bpm in A-flat major, slow gears finding rhythm, solo cornet, swelling strings, choir hum, city lamps returning street by street, earned joy, full warm climax, bright open mix, instrumental

**Gothic — `BGM/triumph/gothic/`**
1. Curse-lifted gothic triumph, 80 bpm in D major, chamber strings, noble organ, clear bells, harpsichord sparkle, candlelight returning room by room, earned joy, full warm climax, bright open mix, instrumental
2. Wedding-at-last gothic triumph, 120 bpm waltz in G major, violins, harp, oboe, warm horns, tambourine, black drapes pulled down from tall windows, earned joy, full warm climax, bright open mix, instrumental
3. Dawn-stakes gothic triumph, 92 bpm in B minor to B major, urgent cellos relaxing, solo violin soaring, choir, bronze bells, sunlight reaching the crypt steps, earned joy, full warm climax, bright open mix, instrumental

**Urbanfantasy — `BGM/triumph/urbanfantasy/`**
1. Daybreak urban-fantasy triumph, 94 bpm in A major, hopeful trip-hop beat, flugelhorn, piano, swelling pads, dawn rinsing neon from the sky, earned joy, full warm climax, bright open mix, instrumental
2. Street-party urban-fantasy triumph, 112 bpm in F major, brass-band groove, funky drums, clarinet, organ, hand claps, spirits dancing unnoticed between the crowds, earned joy, full warm climax, bright open mix, instrumental
3. Ward-restored urban-fantasy triumph, 74 bpm in D major, violin loops, warm sub, glass bells, soft choir, light running along tram lines across the city, earned joy, full warm climax, bright open mix, instrumental

**Spaceopera — `BGM/triumph/spaceopera/`**
1. Fleet-in-sunlight space-opera triumph, 104 bpm in C major, blazing trumpets, romantic strings, timpani, choir, harp cascades, ships breaking formation above a saved world, earned joy, full warm climax, bright open mix, instrumental
2. Medal-ceremony space-opera triumph, 112 bpm march in B-flat major, crisp snare, noble horns, strings in broad melody, bells, a long hall of cheering allies, earned joy, full warm climax, bright open mix, instrumental
3. Liberated-planet space-opera triumph, 128 bpm in G major, festive hand drums, flutes, joyful violins, brass swells, fireworks above treetop villages, earned joy, full warm climax, bright open mix, instrumental

**Pirate — `BGM/triumph/pirate/`**
1. Holds-full pirate triumph, 126 bpm reel in D major, fiddle, accordion, deck stomps, naval brass, whistles, a shanty turned victory march, earned joy, full warm climax, bright open mix, instrumental
2. Free-port pirate triumph, 104 bpm in F major, marimba, trumpet, nylon guitar, hand drums, trombone, coins, oranges and dancing on the quay, earned joy, full warm climax, bright open mix, instrumental
3. Storm-survived pirate triumph, 78 bpm in G major, solo concertina, warm strings, horns, slow drum swell, gold light under the last cloud, earned joy, full warm climax, bright open mix, instrumental

**Cozy — `BGM/triumph/cozy/`**
1. Festival-square cozy triumph, 116 bpm in C major, ukulele, felt piano, flute, glockenspiel, hand claps, strings joining the round, bunting and lemon cake, earned joy, full warm climax, bright open mix, instrumental
2. First-prize cozy triumph, 128 bpm in G major, clarinet, tuba, brushed snare, recorder, triangle, the smallest pumpkin wearing the biggest ribbon, earned joy, full warm climax, bright open mix, instrumental
3. All-home-safe cozy triumph, 74 bpm in F major, acoustic guitar, cello, soft bells, warm piano, humming strings, every window in the lane lit, earned joy, full warm climax, bright open mix, instrumental

**Eastasian — `BGM/triumph/eastasian/`**
1. Valley-bells triumph, 96 bpm in D pentatonic, soaring erhu, dizi, bright guzheng, rolling taiko, temple bells, sunrise pouring between peaks, earned joy, full warm climax, bright open mix, instrumental
2. Dragon-dance triumph, 132 bpm in G pentatonic, festival drums, cymbals, suona-like reed, pipa, joyful strings, red silk twisting through a crowded street, earned joy, full warm climax, bright open mix, instrumental
3. Honor-restored triumph, 70 bpm in A major pentatonic, solo koto, warm strings, shakuhachi, slow deep drum, horn, a family crest raised again in snowlight, earned joy, full warm climax, bright open mix, instrumental

**Superhero — `BGM/triumph/superhero/`**
1. Full-anthem superhero triumph, 116 bpm in D major, blockbuster brass, driving strings, ringing electric guitar, live drums, a city cheering from its rooftops, earned joy, full warm climax, bright open mix, instrumental
2. Handshake superhero triumph, 84 bpm in A major, piano, strings, solo trumpet, gentle drums growing broad, rescued people lifting the rubble together, earned joy, full warm climax, bright open mix, instrumental
3. Parade-day superhero triumph, 126 bpm in F major, funky brass, tambourine, bass groove, violin riffs, confetti swirling around an embarrassed hero, earned joy, full warm climax, bright open mix, instrumental

**Pulp — `BGM/triumph/pulp/`**
1. Treasure-aboard pulp triumph, 124 bpm in E-flat major, serial-fanfare trumpets, swooping strings, snare, xylophone, a seaplane banking over turquoise water, earned joy, full warm climax, bright open mix, instrumental
2. Lost-city-saved pulp triumph, 92 bpm in G major, jungle drums, wooden flutes, broad horns, violins, golden light filling an open temple, earned joy, full warm climax, bright open mix, instrumental
3. University-gala pulp triumph, 138 bpm in B-flat major, foxtrot rhythm, clarinet, muted brass, piano, strings, a muddy fedora on a marble bust, earned joy, full warm climax, bright open mix, instrumental

## `wonder/` — awe, vistas, revealed magic

Weightless and luminous.

**Exclude:** heavy drums, aggressive bass, dissonant stabs, dance beat

**Neutral — `BGM/wonder/`**
1. Starlit wonder theme, 60 bpm in E Lydian, celesta, glass bells, lush string pads, wordless soprano used as an instrument, harp glissandi, first snowfall, weightless and luminous, slow bloom, deep airy mix, instrumental
2. Vast-horizon wonder theme, 72 bpm in D major, slow piano arpeggios, cellos opening wide, horn far away, shimmering cymbal, clouds parting under your feet, weightless and luminous, slow bloom, deep airy mix, instrumental
3. Small-miracle wonder theme, 66 bpm in A major, music box, solo viola, warm synth haze, breathy flute, a tiny light landing in an open palm, weightless and luminous, slow bloom, deep airy mix, instrumental

**Fantasy — `BGM/wonder/fantasy/`**
1. Ancient-stones fantasy wonder, 58 bpm in F Lydian, celesta, floating soprano, harp, soft horns, strings like falling snow, runes waking under starlight, weightless and luminous, slow bloom, deep airy mix, instrumental
2. Spirit-stag fantasy wonder, 64 bpm in D Dorian, wooden flute, cello harmonics, small bells, treble choir, dew-bright strings, antlers full of blossom, weightless and luminous, slow bloom, deep airy mix, instrumental
3. Floating-castle fantasy wonder, 80 bpm in B-flat major, rolling harp, trumpets in the distance, sweeping violins, timpani swell, towers rising above a sea of cloud, weightless and luminous, slow bloom, deep airy mix, instrumental

**Scifi — `BGM/wonder/scifi/`**
1. Nebula-window sci-fi wonder, 62 bpm in C Lydian, glassy digital bells, lush analog pads, drifting vocalise, slow arpeggio, color unfolding in silence, weightless and luminous, slow bloom, deep airy mix, instrumental
2. Living-planet sci-fi wonder, 74 bpm in G major, organic plucks, breathing bass synth, flute-like lead, strings, forests glowing in answer to footsteps, weightless and luminous, slow bloom, deep airy mix, instrumental
3. Archive-of-worlds sci-fi wonder, 54 bpm in A-flat major, organ-like synth, solo cello, crystalline tones, slow choir pad, a million histories turning like snow, weightless and luminous, slow bloom, deep airy mix, instrumental

**Horror — `BGM/wonder/horror/`**
1. Beautiful-and-wrong horror wonder, 52 bpm in C-sharp minor, glass bells, cold pads, ghostly vocalise, music-box glints in black water, weightless and luminous, slow bloom, deep airy mix, instrumental
2. Cosmic-revelation horror wonder, 46 bpm in B minor, slow organ, stacked string harmonics, deep choir, bending tones, stars blinking as one eye, weightless and luminous, slow bloom, deep airy mix, instrumental
3. Moth-cathedral horror wonder, 60 bpm in F minor, fluttering violins, celesta, breathy flute, soft sub pulse, pale wings covering every wall, weightless and luminous, slow bloom, deep airy mix, instrumental

**Noir — `BGM/wonder/noir/`**
1. Rain-mirror noir wonder, 60 bpm in D-flat major, vibraphone, soft strings, drifting clarinet, brushes, neon blooming in still puddles, weightless and luminous, slow bloom, deep airy mix, instrumental
2. Rooftop-snow noir wonder, 56 bpm in G major, solo trumpet, harp, celesta, warm bass, the whole city hushed under first snow, weightless and luminous, slow bloom, deep airy mix, instrumental
3. Planetarium noir wonder, 68 bpm 3/4 in B-flat major, piano, tenor sax, string shimmer, bell tones, two suspects forgetting to lie, weightless and luminous, slow bloom, deep airy mix, instrumental

**Modern — `BGM/wonder/modern/`**
1. City-grid modern wonder, 66 bpm in E major, synth bells, warm pads, slow piano, airy vocalise, lights glittering from a silent rooftop, weightless and luminous, slow bloom, deep airy mix, instrumental
2. Glacier-flight modern wonder, 80 bpm in A major, clean guitar delays, strings, deep soft drums, piano, blue ice passing beneath the wing, weightless and luminous, slow bloom, deep airy mix, instrumental
3. Hidden-vault modern wonder, 58 bpm in F-sharp minor, felt piano, bowed vibraphone, cello, glass synth, lost paintings lit one by one, weightless and luminous, slow bloom, deep airy mix, instrumental

**Western — `BGM/wonder/western/`**
1. Mesa-sunset western wonder, 58 bpm in G major, reverb guitar, luminous whistle, swelling strings, pedal steel, rock turning to fire and gold, weightless and luminous, slow bloom, deep airy mix, instrumental
2. Wild-horses western wonder, 88 bpm in D major, soft hoof drums, soaring horns, fiddle, broad strings, a hundred manes in morning dust, weightless and luminous, slow bloom, deep airy mix, instrumental
3. Meteor-night western wonder, 54 bpm in A Lydian, harmonica, celesta-like bells, low strings, slide guitar, silver lines crossing the prairie sky, weightless and luminous, slow bloom, deep airy mix, instrumental

**Postapoc — `BGM/wonder/postapoc/`**
1. Green-shoots wasteland wonder, 62 bpm in C major, kalimba, bells, dusty pads, soft vocalise, strings, leaves opening through cracked concrete, weightless and luminous, slow bloom, deep airy mix, instrumental
2. Aurora-over-ruins wasteland wonder, 56 bpm in E minor to E major, bowed saw, glowing synth, cello, piano, colour moving behind dead towers, weightless and luminous, slow bloom, deep airy mix, instrumental
3. Whale-return wasteland wonder, 50 bpm in D major, deep bowed bass song, harp, slow drums, choir pad, life surfacing in a poisoned bay, weightless and luminous, slow bloom, deep airy mix, instrumental

**Cyberpunk — `BGM/wonder/cyberpunk/`**
1. Hologram-bloom cyberpunk wonder, 70 bpm in F major, glassy synth bells, lush darksynth pads, vocalise in haze, slow bass, flowers of light above the rain, weightless and luminous, slow bloom, deep airy mix, instrumental
2. First-sky cyberpunk wonder, 60 bpm in A major, clean electric piano, wide analog strings, solo guitar, the smog opening to real stars, weightless and luminous, slow bloom, deep airy mix, instrumental
3. Digital-garden cyberpunk wonder, 86 bpm in D Lydian, rippling arpeggios, warm sub, chime tones, soft glitch rhythm, code growing into trees, weightless and luminous, slow bloom, deep airy mix, instrumental

**Steampunk — `BGM/wonder/steampunk/`**
1. Cloud-break steampunk wonder, 72 bpm in D major, music box, glass bells, strings, floating French horn, an airship rising into painted sky, weightless and luminous, slow bloom, deep airy mix, instrumental
2. Clockwork-garden steampunk wonder, 84 bpm 3/4 in A major, tiny gears, celesta, pizzicato, flute, brass petals opening at noon, weightless and luminous, slow bloom, deep airy mix, instrumental
3. Aether-lamp steampunk wonder, 56 bpm in E-flat major, glass harmonica, soft pump organ, violin, harp, blue light held inside a sphere, weightless and luminous, slow bloom, deep airy mix, instrumental

**Gothic — `BGM/wonder/gothic/`**
1. Rose-window gothic wonder, 54 bpm in B major, chamber strings, soft organ, fragile vocalise, bells, moonlight pouring in colours across stone, weightless and luminous, slow bloom, deep airy mix, instrumental
2. Snow-ballroom gothic wonder, 96 bpm waltz in F-sharp minor, celesta, violins, harp, breathy flute, gentle ghosts dancing, weightless and luminous, slow bloom, deep airy mix, instrumental
3. Night-blooming-garden gothic wonder, 60 bpm in D-flat major, harpsichord, cello, small bells, muted horns, white flowers turning towards the moon, weightless and luminous, slow bloom, deep airy mix, instrumental

**Urbanfantasy — `BGM/wonder/urbanfantasy/`**
1. Hidden-skyline urban-fantasy wonder, 72 bpm in E major, vibraphone, dark electronic bloom, soft vocalise, flugelhorn, a second city shining above the first, weightless and luminous, slow bloom, deep airy mix, instrumental
2. River-of-lights urban-fantasy wonder, 64 bpm in A Dorian, violin loops, warm bass, glass bells, slow beat, lost wishes floating under the bridge, weightless and luminous, slow bloom, deep airy mix, instrumental
3. Library-between-trains urban-fantasy wonder, 80 bpm in C major, piano, clarinet, soft breakbeat, celesta, shelves stretching where the platform ended, weightless and luminous, slow bloom, deep airy mix, instrumental

**Spaceopera — `BGM/wonder/spaceopera/`**
1. Twin-suns space-opera wonder, 60 bpm in D major, celesta, romantic strings, soft brass, choir, harp cascades, double dawn over an unnamed world, weightless and luminous, slow bloom, deep airy mix, instrumental
2. Star-whale space-opera wonder, 52 bpm in G Lydian, horn calls, deep strings, treble choir, harp, slow timpani, giants swimming between moons, weightless and luminous, slow bloom, deep airy mix, instrumental
3. Crystal-city space-opera wonder, 78 bpm in E major, glockenspiel, flutes, shimmering violins, trumpets afar, towers singing in the wind, weightless and luminous, slow bloom, deep airy mix, instrumental

**Pirate — `BGM/wonder/pirate/`**
1. Mist-island pirate wonder, 60 bpm in D major, bells, soft accordion, floating fiddle, strings, green cliffs lifting out of dawn, weightless and luminous, slow bloom, deep airy mix, instrumental
2. Glowing-sea pirate wonder, 54 bpm in A Lydian, harp, celesta, low whistle, warm cello, women's humming, oars stirring blue fire, weightless and luminous, slow bloom, deep airy mix, instrumental
3. Edge-of-the-map pirate wonder, 76 bpm in F major, horns, rolling strings, concertina, cymbal spray, an ocean falling into stars, weightless and luminous, slow bloom, deep airy mix, instrumental

**Cozy — `BGM/wonder/cozy/`**
1. Firefly-meadow cozy wonder, 66 bpm in G major, light bells, felt piano, guitar, airy vocalise, slow lo-fi pulse, sparks rising at dusk, weightless and luminous, slow bloom, deep airy mix, instrumental
2. First-snow cozy wonder, 72 bpm in E-flat major, celesta, clarinet, pizzicato, warm strings, noses pressed against a frosted window, weightless and luminous, slow bloom, deep airy mix, instrumental
3. Tiny-door cozy wonder, 84 bpm in C Lydian, toy piano, harp, wooden flute, triangle, a lamplit village inside an old tree, weightless and luminous, slow bloom, deep airy mix, instrumental

**Eastasian — `BGM/wonder/eastasian/`**
1. Sacred-peak wonder, 54 bpm in E pentatonic, guzheng harmonics, shakuhachi, silk strings, floating erhu, mist parting at first light, weightless and luminous, slow bloom, deep airy mix, instrumental
2. Thousand-lanterns wonder, 66 bpm in G pentatonic, celesta-like bells, dizi, harp, warm strings, soft drum, wishes climbing into the night, weightless and luminous, slow bloom, deep airy mix, instrumental
3. Moon-palace wonder, 58 bpm in B pentatonic, sheng chords, pipa like falling pearls, women's humming, slow gong bloom, a bridge made of pale light, weightless and luminous, slow bloom, deep airy mix, instrumental

**Superhero — `BGM/wonder/superhero/`**
1. First-flight superhero wonder, 88 bpm in D major, piano arpeggios, strings lifting, warm brass, guitar shimmer, the city small and golden below, weightless and luminous, slow bloom, deep airy mix, instrumental
2. Above-the-atmosphere superhero wonder, 56 bpm in A-flat major, glass bells, slow pads, solo horn, soft vocalise, one quiet breath beside the stars, weightless and luminous, slow bloom, deep airy mix, instrumental
3. Hall-of-legends superhero wonder, 70 bpm in C major, noble strings, celesta, distant trumpets, low choir, old capes glowing in lamplight, weightless and luminous, slow bloom, deep airy mix, instrumental

**Pulp — `BGM/wonder/pulp/`**
1. Lost-city-light pulp wonder, 62 bpm in E Lydian, bells, soft brass, adventure strings, floating oboe, first sun in a thousand years, weightless and luminous, slow bloom, deep airy mix, instrumental
2. Undersea-dome pulp wonder, 58 bpm in A-flat major, harp, bass clarinet, glass harmonica, muted horns, bright fish circling a drowned palace, weightless and luminous, slow bloom, deep airy mix, instrumental
3. Hollow-earth pulp wonder, 80 bpm in D major, wooden flutes, marimba, horns, broad violins, great wings crossing a sky of stone, weightless and luminous, slow bloom, deep airy mix, instrumental

## `somber/` — loss, mourning, quiet aftermath

Private, dignified grief: one voice in a small room. The *end-credits* version of
grief lives in `outro-defeat/`, which is bigger and darker.

**Exclude:** loud drums, upbeat rhythm, epic climax, happy melody

**Neutral — `BGM/somber/`**
1. Solo cello elegy, 50 bpm in D minor, sparse felt piano, slow string air, long silence between phrases, grey light through a window, restrained and dignified, close recording, long silences, instrumental
2. Hymn-like farewell, 58 bpm in F major, quiet string quartet, one clarinet, warm low chords, hands held around a small table, restrained and dignified, close recording, long silences, instrumental
3. Piano-alone mourning piece, 54 bpm in B minor, close soft hammers, a melody that stops short, single violin at the end, a room kept as it was, restrained and dignified, close recording, long silences, instrumental

**Fantasy — `BGM/somber/fantasy/`**
1. Barrow-field fantasy elegy, 50 bpm in E minor, solo cello, far horn, slow strings, soft drum, rain falling on a hero's shield, restrained and dignified, close recording, long silences, instrumental
2. Bard's-lament fantasy elegy, 60 bpm in A Dorian, lute, low whistle, quiet humming, viola, a song whose last verse has changed, restrained and dignified, close recording, long silences, instrumental
3. Elven-farewell fantasy elegy, 46 bpm in C-sharp minor, harp, wordless alto, glassy strings, pale boats drifting west at dusk, restrained and dignified, close recording, long silences, instrumental

**Scifi — `BGM/somber/scifi/`**
1. Unanswered-signal sci-fi elegy, 48 bpm in G minor, lone analog pad, felt piano, one soft repeating tone, cold starlight at the viewport, restrained and dignified, close recording, long silences, instrumental
2. Memory-file sci-fi elegy, 62 bpm in E-flat major, electric piano, worn tape flutter, cello, a smile paused on a small screen, restrained and dignified, close recording, long silences, instrumental
3. Drift-burial sci-fi elegy, 44 bpm in B-flat minor, organ-like synth, solo violin, deep slow swells, a capsule fading into sunlight, restrained and dignified, close recording, long silences, instrumental

**Horror — `BGM/somber/horror/`**
1. Watched-funeral horror elegy, 48 bpm in C minor, lone cello, hollow drone, detuned piano, breath-thin strings, mourners avoiding the tree line, restrained and dignified, close recording, long silences, instrumental
2. Empty-crib horror elegy, 56 bpm in F-sharp minor, music box with missing teeth, viola, low organ, dust in moonlight, restrained and dignified, close recording, long silences, instrumental
3. Last-survivor horror elegy, 52 bpm in A minor, distant piano, slow guitar, wind-like bowing, names carved into a cabin wall, restrained and dignified, close recording, long silences, instrumental

**Noir — `BGM/somber/noir/`**
1. Crossed-out-name noir elegy, 52 bpm in F minor, lone muted trumpet, lounge piano, brushed cymbal hush, rain streaking office glass, restrained and dignified, close recording, long silences, instrumental
2. Empty-stool noir elegy, 58 bpm in B-flat minor, tenor sax, soft bass, vibraphone, a glass poured for somebody absent, restrained and dignified, close recording, long silences, instrumental
3. Harbour-farewell noir elegy, 48 bpm in E minor, slow strings, clarinet, low piano, foghorn-like trombone, a hat floating on dark water, restrained and dignified, close recording, long silences, instrumental

**Modern — `BGM/somber/modern/`**
1. Folded-flag modern elegy, 54 bpm in D-flat major, felt piano, sustained pad, slow strings, one distant bugle-like horn, white stones in rows, restrained and dignified, close recording, long silences, instrumental
2. Voicemail modern elegy, 60 bpm in A minor, electric guitar swells, soft piano, quiet hum, cello, a message replayed in a parked car, restrained and dignified, close recording, long silences, instrumental
3. Hospital-dawn modern elegy, 50 bpm in E major, solo violin, warm synth, sparse piano, blinds opening on an empty bed, restrained and dignified, close recording, long silences, instrumental

**Western — `BGM/somber/western/`**
1. Hilltop-grave western elegy, 50 bpm in G minor, reverb guitar, far harmonica, low strings, a hat held against the chest, restrained and dignified, close recording, long silences, instrumental
2. Riderless-horse western elegy, 56 bpm in D major, solo fiddle, pump organ, slow soft drum, a saddle turned backwards, restrained and dignified, close recording, long silences, instrumental
3. Homestead-ashes western elegy, 46 bpm in A minor, dobro, cello, quiet whistling, smoke thinning over a burned doorway, restrained and dignified, close recording, long silences, instrumental

**Postapoc — `BGM/somber/postapoc/`**
1. Scrap-marker wasteland elegy, 52 bpm in C-sharp minor, detuned guitar, cello, dusty drone, piano, a name welded in uneven letters, restrained and dignified, close recording, long silences, instrumental
2. Photograph wasteland elegy, 58 bpm in G major, broken upright piano, warm tape hum, violin, faces from before the fall, restrained and dignified, close recording, long silences, instrumental
3. Long-walk-on wasteland elegy, 48 bpm in E minor, duduk, hand drum, low strings, one fewer set of footprints, restrained and dignified, close recording, long silences, instrumental

**Cyberpunk — `BGM/somber/cyberpunk/`**
1. Empty-chair cyberpunk elegy, 58 bpm in B minor, glassy synth lead, felt piano, soft drone, rain on the apartment window, restrained and dignified, close recording, long silences, instrumental
2. Deleted-voice cyberpunk elegy, 50 bpm in F minor, fading vocoder-like pad, electric piano, sub notes, a contact greyed out forever, restrained and dignified, close recording, long silences, instrumental
3. Neon-shrine cyberpunk elegy, 64 bpm in D minor, muted sax, slow beat, warm analog chords, candles beside a cracked helmet, restrained and dignified, close recording, long silences, instrumental

**Steampunk — `BGM/somber/steampunk/`**
1. Goggles-on-the-bench steampunk elegy, 52 bpm in A minor, solo accordion, sparse piano, slowing clock, a workshop gone quiet, restrained and dignified, close recording, long silences, instrumental
2. Captain's-lantern steampunk elegy, 48 bpm in E-flat minor, French horn, low strings, harmonium, a brass bell rung once, restrained and dignified, close recording, long silences, instrumental
3. Unwound-automaton steampunk elegy, 60 bpm in F major, music box losing speed, violin, soft clarinet, tiny hands folded in a glass case, restrained and dignified, close recording, long silences, instrumental

**Gothic — `BGM/somber/gothic/`**
1. New-name-on-stone gothic elegy, 48 bpm in C minor, solo cello, sparse harpsichord, low organ, candles in a chapel, restrained and dignified, close recording, long silences, instrumental
2. Black-veil gothic elegy, 54 bpm 3/4 in G-sharp minor, viola da gamba, quiet women's humming, harp, frost on carriage glass, restrained and dignified, close recording, long silences, instrumental
3. Last-letter gothic elegy, 50 bpm in D minor, soft piano, violin, muted strings, wax sealing words nobody will read, restrained and dignified, close recording, long silences, instrumental

**Urbanfantasy — `BGM/somber/urbanfantasy/`**
1. Unclaimed-coat urban-fantasy elegy, 56 bpm in E minor, muted flugelhorn, piano, soft electronic pad, a safehouse after midnight, restrained and dignified, close recording, long silences, instrumental
2. Street-memorial urban-fantasy elegy, 60 bpm in A-flat major, nylon guitar, vinyl warmth, violin, flowers beneath a flickering sign, restrained and dignified, close recording, long silences, instrumental
3. Fading-ghost urban-fantasy elegy, 46 bpm in C-sharp minor, bowed vibraphone, breathy vocalise, low bass, a friend becoming morning light, restrained and dignified, close recording, long silences, instrumental

**Spaceopera — `BGM/somber/spaceopera/`**
1. Given-to-the-stars space-opera elegy, 48 bpm in C minor, solo horn, string pads, faint choir, a crew at silent attention, restrained and dignified, close recording, long silences, instrumental
2. Ruined-homeworld space-opera elegy, 54 bpm in G minor, oboe, harp, cellos, slow brass chorale, ash settling over old gardens, restrained and dignified, close recording, long silences, instrumental
3. Empty-cockpit space-opera elegy, 58 bpm in E-flat major, solo trumpet, piano, soft snare far away, one helmet left on a wing, restrained and dignified, close recording, long silences, instrumental

**Pirate — `BGM/somber/pirate/`**
1. Burial-at-sea pirate elegy, 50 bpm in D minor, solo fiddle, slow strings, soft water-like drum, hats off along the rail, restrained and dignified, close recording, long silences, instrumental
2. Widow's-harbour pirate elegy, 56 bpm in F major, concertina, quiet humming, harp, a lamp still lit on the headland, restrained and dignified, close recording, long silences, instrumental
3. Broken-mast pirate elegy, 46 bpm in B minor, low whistle, cello, creaking wood percussion, planks drifting across a calm dawn, restrained and dignified, close recording, long silences, instrumental

**Cozy — `BGM/somber/cozy/`**
1. Cold-tea cozy elegy, 56 bpm in G major, lone felt piano, wooden flute, acoustic guitar, an empty chair beside the hearth, restrained and dignified, close recording, long silences, instrumental
2. Old-dog cozy elegy, 62 bpm in C major, soft clarinet, ukulele, cello, brushed quiet pulse, a worn lead hanging by the door, restrained and dignified, close recording, long silences, instrumental
3. Closed-shop cozy elegy, 52 bpm in E-flat major, music box, warm strings, gentle guitar, a sign turned for the last time, restrained and dignified, close recording, long silences, instrumental

**Eastasian — `BGM/somber/eastasian/`**
1. Incense-smoke elegy, 46 bpm in D minor pentatonic, lone erhu, sparse guzheng, low bell, smoke rising straight in still air, restrained and dignified, close recording, long silences, instrumental
2. Broken-sword elegy, 50 bpm in A minor, shakuhachi, soft koto, slow deep drum, snow covering a quiet courtyard, restrained and dignified, close recording, long silences, instrumental
3. Autumn-letter elegy, 56 bpm in G pentatonic, guqin, xiao, silk strings, maple leaves gathering on an unopened scroll, restrained and dignified, close recording, long silences, instrumental

**Superhero — `BGM/somber/superhero/`**
1. Cowl-on-the-desk superhero elegy, 54 bpm in B-flat minor, solo piano, soft strings, distant horn, the price of victory counted in silence, restrained and dignified, close recording, long silences, instrumental
2. Candlelight-vigil superhero elegy, 58 bpm in D major, solo violin, warm pads, gentle choir, a city square full of small flames, restrained and dignified, close recording, long silences, instrumental
3. Mentor's-chair superhero elegy, 50 bpm in F minor, cello, electric-guitar swells, sparse piano, old gloves too large to fill, restrained and dignified, close recording, long silences, instrumental

**Pulp — `BGM/somber/pulp/`**
1. Compass-grave pulp elegy, 52 bpm in E minor, muted trumpet, nylon guitar, hand drum, a marker of stones at the edge of camp, restrained and dignified, close recording, long silences, instrumental
2. Telegram-home pulp elegy, 56 bpm in A-flat major, clarinet, piano, soft strings, ship's horn afar, words chosen carefully, restrained and dignified, close recording, long silences, instrumental
3. Unfinished-journal pulp elegy, 48 bpm in G minor, oboe, harp, low brass breath, a pencil line ending halfway down the page, restrained and dignified, close recording, long silences, instrumental

## `outro/` — generic end credits (any ending)

Plays when the AI calls `end_campaign` and the specific `outro-<state>/` shelf is
empty, so it has to suit a win and a loss alike.

**Exclude:** aggressive drums, EDM drop, comedy stings, ambient drone

**Neutral — `BGM/outro/`**
1. Reflective end-credits theme, 76 bpm in D major, piano, warm strings, noble horn recalling the journey, slow steady pulse, gratitude and farewell in equal measure, complete end-credits arc, grand but tender, warm wide mix, instrumental
2. Walking-away end-credits theme, 92 bpm in G Dorian, acoustic guitar, soft drums, cello melody, wide string chorus, long road and changing light, complete end-credits arc, grand but tender, warm wide mix, instrumental
3. Suite-like end-credits theme, 66 to 108 bpm in B-flat major, quiet clarinet opening, adventurous middle section, tender string ending, chapters turning past one last time, complete end-credits arc, grand but tender, warm wide mix, instrumental

**Fantasy — `BGM/outro/fantasy/`**
1. Last-campfire fantasy end-credits, 72 bpm in G major, harp, strings, horn, wooden flute, low drum, names toasted while the embers fade, complete end-credits arc, grand but tender, warm wide mix, instrumental
2. Bard-tells-it fantasy end-credits, 100 bpm in D Dorian, lute, fiddle, bodhran, choir in the final chorus, deeds already becoming legend, complete end-credits arc, grand but tender, warm wide mix, instrumental
3. Turning-seasons fantasy end-credits, 64 bpm in E-flat major, solo violin, warm brass chorale, celesta, grass growing over the old battlefield, complete end-credits arc, grand but tender, warm wide mix, instrumental

**Scifi — `BGM/outro/scifi/`**
1. Farewell-transmission sci-fi end-credits, 78 bpm in A major, warm analog pads, slow soaring lead, receding arpeggio, starlight on the edge of the map, complete end-credits arc, grand but tender, warm wide mix, instrumental
2. Ship's-log sci-fi end-credits, 96 bpm in E Dorian, steady electronic drums, electric piano, plucked synth, cello, coordinates scrolling into dark, complete end-credits arc, grand but tender, warm wide mix, instrumental
3. Cold-sleep sci-fi end-credits, 58 bpm in C major, glass bells, slow choir pad, solo horn, sub warmth, eyes closing beneath frost, complete end-credits arc, grand but tender, warm wide mix, instrumental

**Horror — `BGM/outro/horror/`**
1. Receding-dread horror end-credits, 60 bpm in A minor, fragile piano, dark drones, distant music box, mournful strings, one light left on, complete end-credits arc, grand but tender, warm wide mix, instrumental
2. Case-archived horror end-credits, 84 bpm in D minor, pulsing analog bass, cold bell melody, brushed drums, a file returned to its drawer, complete end-credits arc, grand but tender, warm wide mix, instrumental
3. Hymn-for-the-house horror end-credits, 52 bpm in E minor, reed organ, women's humming, cello, wind in an empty hallway, complete end-credits arc, grand but tender, warm wide mix, instrumental

**Noir — `BGM/outro/noir/`**
1. Walk-into-rain noir end-credits, 68 bpm in C minor, muted trumpet, brushes, lounge piano, strings like streetlight through blinds, complete end-credits arc, grand but tender, warm wide mix, instrumental
2. Closing-time noir end-credits, 104 bpm swing in F major, piano trio, tenor sax, trombone warmth, chairs upturned on tables, complete end-credits arc, grand but tender, warm wide mix, instrumental
3. Same-old-city noir end-credits, 58 bpm in A-flat minor, vibraphone, clarinet, slow harp, skyline smoke, another phone starting to ring, complete end-credits arc, grand but tender, warm wide mix, instrumental

**Modern — `BGM/outro/modern/`**
1. Lights-out modern end-credits, 88 bpm in E minor, hybrid pads, piano, steady pulse, strings rising with quiet resolve, offices going dark floor by floor, complete end-credits arc, grand but tender, warm wide mix, instrumental
2. New-passports modern end-credits, 108 bpm in A Dorian, cool breakbeat, upright bass, flute, muted guitar, four people leaving by four exits, complete end-credits arc, grand but tender, warm wide mix, instrumental
3. Debrief modern end-credits, 64 bpm in B-flat major, solo cello, warm synth, soft piano, one signature at the bottom of the page, complete end-credits arc, grand but tender, warm wide mix, instrumental

**Western — `BGM/outro/western/`**
1. Into-the-dusk western end-credits, 72 bpm in D major, reverb guitar, fiddle, slow strings, farewell whistle, a silhouette on the horizon, complete end-credits arc, grand but tender, warm wide mix, instrumental
2. Ballad-of-the-trail western end-credits, 96 bpm in G major, strummed guitar, harmonica, brushed train beat, broad horns, stories told at the next saloon, complete end-credits arc, grand but tender, warm wide mix, instrumental
3. Wind-over-graves western end-credits, 56 bpm in E minor, pump organ, dobro, cello, mission bell, grass moving where the town once stood, complete end-credits arc, grand but tender, warm wide mix, instrumental

**Postapoc — `BGM/outro/postapoc/`**
1. Everything-we-carried wasteland end-credits, 80 bpm in G major, dusty guitar, strings, steady drum, weathered lead, walking towards the sunrise, complete end-credits arc, grand but tender, warm wide mix, instrumental
2. Last-tape wasteland end-credits, 68 bpm in C minor, warped piano loop, kalimba, warm hum, violin, a voice-like melody wearing thin, complete end-credits arc, grand but tender, warm wide mix, instrumental
3. Convoy-song wasteland end-credits, 104 bpm in E Mixolydian, stomp percussion, slide guitar, harmonica, group humming, headlights strung across the flats, complete end-credits arc, grand but tender, warm wide mix, instrumental

**Cyberpunk — `BGM/outro/cyberpunk/`**
1. Dimming-neon cyberpunk end-credits, 84 bpm in D minor, warm darksynth pads, reflective lead, slow retro drums, rain thinning over the skyline, complete end-credits arc, grand but tender, warm wide mix, instrumental
2. Night-drive cyberpunk end-credits, 108 bpm in A minor, steady synthwave groove, octave bass, chorus guitar, wide chords, signs sliding across the windscreen, complete end-credits arc, grand but tender, warm wide mix, instrumental
3. Logout cyberpunk end-credits, 60 bpm in F major, bare electric piano, tape haze, glass bells, slow sub, a cursor blinking and then still, complete end-credits arc, grand but tender, warm wide mix, instrumental

**Steampunk — `BGM/outro/steampunk/`**
1. Lanterns-at-dusk steampunk end-credits, 76 bpm in A-flat major, strings, soft brass, gentle clockwork, accordion, airships drifting home, complete end-credits arc, grand but tender, warm wide mix, instrumental
2. Curtain-call steampunk end-credits, 120 bpm in C major, cabaret piano, clarinet, tuba, snare, music-box coda, inventors taking a bow, complete end-credits arc, grand but tender, warm wide mix, instrumental
3. Winding-down steampunk end-credits, 60 bpm in D minor, harmonium, viola, celesta, slowing gears, a key resting beside a silent machine, complete end-credits arc, grand but tender, warm wide mix, instrumental

**Gothic — `BGM/outro/gothic/`**
1. Last-candles gothic end-credits, 62 bpm in B minor, chamber strings, organ pad, harpsichord, tender cello theme, velvet dark closing gently, complete end-credits arc, grand but tender, warm wide mix, instrumental
2. House-remembers gothic end-credits, 108 bpm waltz in D minor, violins, harp, bassoon, choir breath, dust sheets drawn over the ballroom, complete end-credits arc, grand but tender, warm wide mix, instrumental
3. Road-from-the-manor gothic end-credits, 80 bpm in G minor, solo violin, cellos in motion, distant bell, horn, gates shrinking behind the carriage, complete end-credits arc, grand but tender, warm wide mix, instrumental

**Urbanfantasy — `BGM/outro/urbanfantasy/`**
1. One-last-walk urban-fantasy end-credits, 82 bpm in C minor, trip-hop pulse, flugelhorn, piano, velvet pads, the hidden world settling for the night, complete end-credits arc, grand but tender, warm wide mix, instrumental
2. Morning-commute urban-fantasy end-credits, 100 bpm in G major, light breakbeat, upright bass, clarinet, vibraphone, magic yawning on the first bus, complete end-credits arc, grand but tender, warm wide mix, instrumental
3. City-keeps-secrets urban-fantasy end-credits, 64 bpm in F-sharp minor, violin loops, dark bass, glass bells, chalk washing away in drizzle, complete end-credits arc, grand but tender, warm wide mix, instrumental

**Spaceopera — `BGM/outro/spaceopera/`**
1. Farewells-under-stars space-opera end-credits, 76 bpm in D major, romantic strings, noble horns, choir glow, harp, ships parting in silence, complete end-credits arc, grand but tender, warm wide mix, instrumental
2. Grand-suite space-opera end-credits, 116 bpm in C major, brass fanfare, sweeping second theme, playful woodwinds, full reprise, names against a starfield, complete end-credits arc, grand but tender, warm wide mix, instrumental
3. Quiet-throne space-opera end-credits, 58 bpm in A minor, solo oboe, low strings, slow brass chorale, celesta, banners hanging still, complete end-credits arc, grand but tender, warm wide mix, instrumental

**Pirate — `BGM/outro/pirate/`**
1. Fading-coastline pirate end-credits, 72 bpm in G major, accordion, fiddle, slow strings, soft deck drum, a shanty slowed to farewell, complete end-credits arc, grand but tender, warm wide mix, instrumental
2. One-more-verse pirate end-credits, 116 bpm in D Mixolydian, concertina, bouzouki, stomps, whistle, brass, the whole crew leaning into the chorus, complete end-credits arc, grand but tender, warm wide mix, instrumental
3. Log-book pirate end-credits, 56 bpm in E minor, solo nylon guitar, cello, bell, low whistle, ink drying as the lamp swings, complete end-credits arc, grand but tender, warm wide mix, instrumental

**Cozy — `BGM/outro/cozy/`**
1. Empty-mugs cozy end-credits, 74 bpm in F major, felt piano, guitar, light bells, gentle lo-fi pulse, a warm goodbye at the door, complete end-credits arc, grand but tender, warm wide mix, instrumental
2. Postcards cozy end-credits, 104 bpm in C major, ukulele, whistling, clarinet, brushed snare, strings, little pictures of everyone's next chapter, complete end-credits arc, grand but tender, warm wide mix, instrumental
3. Goodnight-village cozy end-credits, 60 bpm in D major, music box, cello, recorder, soft harp, windows going dark one by one, complete end-credits arc, grand but tender, warm wide mix, instrumental

**Eastasian — `BGM/outro/eastasian/`**
1. Farewell-bow end-credits, 62 bpm in D pentatonic, guzheng, shakuhachi, silk strings, gentle taiko, lanterns glowing through mist, complete end-credits arc, grand but tender, warm wide mix, instrumental
2. Scroll-complete end-credits, 84 bpm in A minor pentatonic, erhu, pipa, light drums, warm strings, a red seal pressed beside the final line, complete end-credits arc, grand but tender, warm wide mix, instrumental
3. Four-seasons end-credits, 54 bpm in G pentatonic, koto, xiao, soft bells, cello, blossom, rain, maple and snow over one bridge, complete end-credits arc, grand but tender, warm wide mix, instrumental

**Superhero — `BGM/outro/superhero/`**
1. Guardians-go-home superhero end-credits, 80 bpm in D major, reflective brass, strings, piano, soft drums, dusk settling over the skyline, complete end-credits arc, grand but tender, warm wide mix, instrumental
2. Roll-the-credits superhero end-credits, 124 bpm in E minor to E major, rock kit, electric guitar, string riffs, full brass anthem, bold panels flashing past, complete end-credits arc, grand but tender, warm wide mix, instrumental
3. Ordinary-monday superhero end-credits, 92 bpm in G major, acoustic guitar, light groove, clarinet, warm horns, a cape folded into a backpack, complete end-credits arc, grand but tender, warm wide mix, instrumental

**Pulp — `BGM/outro/pulp/`**
1. Finished-map pulp end-credits, 78 bpm in F major, warm brass, adventure strings, soft hand drums, oboe, a steamer pulling away, complete end-credits arc, grand but tender, warm wide mix, instrumental
2. Matinee pulp end-credits, 128 bpm in B-flat major, big-band fanfare, violins, xylophone, snare, house lights rising on a happy crowd, complete end-credits arc, grand but tender, warm wide mix, instrumental
3. Museum-after-hours pulp end-credits, 60 bpm in D minor, bass clarinet, harp, muted trumpet, celesta, one display case humming faintly, complete end-credits arc, grand but tender, warm wide mix, instrumental

## `outro-<state>/` — end credits tailored to the ending

The **kind** of ending picks the shelf, so a triumphant win and a
total-party-wipe never share a cue. The host resolves
`outro-<kind>` → generic `outro` → the nearest existing mood, so every
folder is optional. Fill the ones you care about first.

Fallbacks per ending (most-specific first):

| Shelf | Falls back to |
| --- | --- |
| `outro-victory` | `outro → triumph → wonder → main` |
| `outro-defeat` | `outro → somber → dread → main` |
| `outro-bittersweet` | `outro → somber → calm → triumph → main` |
| `outro-escape` | `outro → adrenaline → tense → triumph → main` |
| `outro-draw` | `outro → somber → calm → main` |
| `outro-cliffhanger` | `outro → mystery → dread → tense → main` |

Each state shelf takes genre subfolders exactly like the moods
(`outro-victory/fantasy/`, `outro-defeat/cyberpunk/`, …).

### `outro-victory/` — the party won

**Exclude:** funeral tempo, jump scares, EDM drop, sad ballad

**Neutral — `BGM/outro-victory/`**
1. Jubilant end-credits theme, 104 bpm in D major, soaring strings, bright brass, harp runs, choir swells, a long golden evening after the win, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
2. Celebration end-credits theme, 120 bpm in G major, folk-orchestra groove, hand claps, violin tune, trumpets, tambourine, whole streets dancing, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
3. Proud-and-tender end-credits theme, 78 bpm in B-flat major, piano, cello, horns growing broad, warm final chorale, medals set down beside family photographs, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental

**Fantasy — `BGM/outro-victory/fantasy/`**
1. Realm-saved fantasy end-credits, 96 bpm in C major, noble horns, strings, dulcimer, harp, choir, a golden procession through open gates, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
2. Heroes'-round fantasy end-credits, 132 bpm in A Mixolydian, fiddle, wooden flute, bodhran, stomps, brass, every verse naming another friend, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
3. Peace-after-war fantasy end-credits, 68 bpm in F major, solo lute, treble choir, warm strings, swords hung above a hearth, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental

**Scifi — `BGM/outro-victory/scifi/`**
1. Mission-done sci-fi end-credits, 112 bpm in E major, soaring synth lead, rising arpeggios, bright pads, hybrid strings, orbit breaking into dawn, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
2. New-colony sci-fi end-credits, 90 bpm in G Lydian, warm electronic groove, electric piano, flute-like lead, strings, first lights on a new world, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
3. Heroes'-transmission sci-fi end-credits, 126 bpm in A major, pulsing bass, ringing chords, crisp drums, choir pad, cheering across every channel, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental

**Horror — `BGM/outro-victory/horror/`**
1. Hard-won-dawn horror end-credits, 68 bpm in C major, fragile piano, warm strings, distant drone dissolving, survivors wrapped in blankets, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
2. Evil-buried horror end-credits, 92 bpm in E minor to E major, driving analog bass, bright bell theme, live drums, earth packed firm, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
3. House-at-peace horror end-credits, 60 bpm in F major, music box in tune, cello, soft organ, curtains opened after forty years, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental

**Noir — `BGM/outro-victory/noir/`**
1. Fee-paid noir end-credits, 116 bpm swing in B-flat major, confident trumpet, brushes, walking bass, strings, breakfast with the case closed, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
2. Honest-city noir end-credits, 72 bpm in E-flat major, tenor sax, lush strings, vibraphone, piano, the mayor's car driven away in handcuffs, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
3. Front-page noir end-credits, 152 bpm in F major, big band, clarinet solo, trombone shouts, tom breaks, flashbulbs popping, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental

**Modern — `BGM/outro-victory/modern/`**
1. Sunrise-safehouse modern end-credits, 108 bpm in A major, hybrid pulse, strings, bright brass, piano, coffee and quiet laughter, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
2. Perfect-score modern end-credits, 118 bpm in C Dorian to C major, funk bass, breakbeat, muted trumpet, guitar, vault contents spread across a yacht table, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
3. World-unaware modern end-credits, 80 bpm in D major, solo violin, warm synth, piano, soft drums, ordinary people walking to work, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental

**Western — `BGM/outro-victory/western/`**
1. Street-alive western end-credits, 112 bpm in G major, fiddle, mariachi trumpet, strings, church bells, the saloon doors swinging again, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
2. New-sheriff western end-credits, 88 bpm in D major, twang guitar, harmonica, horns, easy hoof rhythm, a badge catching the light, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
3. Harvest-dance western end-credits, 134 bpm in A major, banjo, mandolin, accordion, boot stomps, lanterns above long tables, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental

**Postapoc — `BGM/outro-victory/postapoc/`**
1. Clean-water wasteland end-credits, 94 bpm in C major, soaring guitar, strings, bright junk percussion, kalimba, a queue of smiling faces, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
2. Rebuilt-town wasteland end-credits, 116 bpm in A major, stomp beat, harmonica, organ, hand claps, new roofs flashing in the sun, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
3. First-harvest wasteland end-credits, 74 bpm in G major, slide guitar, cello, soft drums, humming, bread shared at one long table, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental

**Cyberpunk — `BGM/outro-victory/cyberpunk/`**
1. Megacorp-bleeding cyberpunk end-credits, 122 bpm in E minor to E major, soaring synth lead, driving drums, octave bass, skyline clearing after rain, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
2. Crew-retired cyberpunk end-credits, 92 bpm in F major, chill beat, electric piano, guitar licks, warm pads, real sand under chrome feet, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
3. Open-network cyberpunk end-credits, 130 bpm in C major, bright techno-house, piano stabs, arpeggios, wide strings, locks opening across the city, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental

**Steampunk — `BGM/outro-victory/steampunk/`**
1. Flags-out steampunk end-credits, 114 bpm in E-flat major, Victorian brass, strings, bells, accordion, airships in formation at sunrise, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
2. Patent-granted steampunk end-credits, 136 bpm in G major, ragtime piano, clarinet, tuba, xylophone, gears dancing on their own, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
3. City-of-light steampunk end-credits, 80 bpm in D major, music box, soaring violin, cornets, choir hum, a thousand lamps lit at once, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental

**Gothic — `BGM/outro-victory/gothic/`**
1. Curse-broken gothic end-credits, 86 bpm in G major, chamber strings, noble organ, true bells, bright harpsichord, windows thrown open, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
2. Spring-returns gothic end-credits, 116 bpm waltz in D major, violins, flute, harp, horns, roses climbing the ruined tower, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
3. Hunters-ride-home gothic end-credits, 126 bpm in A minor to A major, galloping cellos, trumpet, cimbalom, tambourine, silver blades at rest, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental

**Urbanfantasy — `BGM/outro-victory/urbanfantasy/`**
1. Monsters-gone urban-fantasy end-credits, 96 bpm in E major, trip-hop groove, warm horns, piano, pads, dawn over quiet rooftops, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
2. Secret-heroes urban-fantasy end-credits, 110 bpm in G Dorian, funky bass, clarinet, organ, breakbeat, charms jingling on a corner-shop door, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
3. New-guardian urban-fantasy end-credits, 76 bpm in A major, violin loops, vibraphone, soft beat, flugelhorn, bridge lights blinking in greeting, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental

**Spaceopera — `BGM/outro-victory/spaceopera/`**
1. Fleet-home space-opera end-credits, 108 bpm in B-flat major, blazing brass, romantic strings, timpani, choir, dawn over a saved world, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
2. Republic-reborn space-opera end-credits, 120 bpm in D major, trumpet fanfares, snare, bright woodwinds, bells, crowds beneath new banners, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
3. Pilot's-rest space-opera end-credits, 72 bpm in G major, solo horn, harp, warm strings, playful bassoon, boots on a table beside the stars, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental

**Pirate — `BGM/outro-victory/pirate/`**
1. Holds-of-gold pirate end-credits, 130 bpm in D major, fiddle, accordion, rolling drums, naval brass, a shanty turned victory reel, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
2. Free-islands pirate end-credits, 108 bpm in C major, marimba, trumpet, guitar, shakers, bonfires all along the beach, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
3. Safe-berth pirate end-credits, 76 bpm in A major, concertina, cello, tin whistle, soft horns, anchor chain settling into clear water, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental

**Cozy — `BGM/outro-victory/cozy/`**
1. Festival-in-full-swing cozy end-credits, 118 bpm in G major, piano, guitar, flute, bells, hand claps, lanterns and laughter, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
2. Recipe-shared cozy end-credits, 98 bpm in C major, ukulele, clarinet, soft beat, glockenspiel, every kitchen smelling of cinnamon, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
3. Summer-forever cozy end-credits, 76 bpm in E-flat major, warm electric piano, recorder, strings, hammocks, kites and long shadows, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental

**Eastasian — `BGM/outro-victory/eastasian/`**
1. Peaks-at-sunrise end-credits, 92 bpm in G pentatonic, soaring erhu, dizi, guzheng, taiko, bells across the valley, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
2. Grand-festival end-credits, 128 bpm in D pentatonic, shamisen, festival drums, bamboo flute, strings, fireworks reflected in the moat, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
3. Teacher's-smile end-credits, 66 bpm in F pentatonic, koto, warm cello, shakuhachi, soft chimes, a new student at the old gate, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental

**Superhero — `BGM/outro-victory/superhero/`**
1. Anthem-wide-open superhero end-credits, 120 bpm in D major, full brass, strings, ringing guitar, live drums, cheering at dawn, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
2. Statue-unveiled superhero end-credits, 84 bpm in F major, noble horns, piano, choir, snare, a child wearing a towel as a cape, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
3. Team-photo superhero end-credits, 132 bpm in A major, pop-rock groove, handclaps, trumpet riffs, bass, everybody blinking at once, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental

**Pulp — `BGM/outro-victory/pulp/`**
1. Villain-foiled pulp end-credits, 130 bpm in E-flat major, serial fanfare, adventure strings, jungle drums, xylophone, a toast at thirty thousand feet, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
2. Ticker-tape pulp end-credits, 140 bpm in F major, big-band march, trombones, clarinet, snare, streets white with paper, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental
3. Treasure-returned pulp end-credits, 80 bpm in D major, wooden flutes, horns, warm violins, hand drums, a temple door closing peacefully, heartfelt celebration, complete end-credits arc with a full final chorus, instrumental

### `outro-defeat/` — the party lost, died, or failed

A full dark requiem with weight and finality.

**Exclude:** happy melody, upbeat rhythm, victory fanfare, dance beat

**Neutral — `BGM/outro-defeat/`**
1. Dark requiem end-credits, 54 bpm in C minor, low brass, mourning choir, slow bell, processional strings, a vast hall with its lights going out, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
2. Hollow-aftermath end-credits, 48 bpm in E-flat minor, deep drone, solo cello, distant drum, cold piano, smoke rising in total stillness, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
3. Defiant-ruin end-credits, 72 bpm in D minor, heavy drums, strings in broken anthem, brass collapsing by half-steps, one last raised flag, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental

**Fantasy — `BGM/outro-defeat/fantasy/`**
1. Fallen-realm fantasy end-credits, 52 bpm in D minor, war drums at half-mast, full choir, low horns, a funeral for the world that might have been, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
2. Burned-library fantasy end-credits, 58 bpm in F minor, solo viola, harp, bass choir, slow strings, pages drifting over an empty throne, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
3. Dark-lord-crowned fantasy end-credits, 66 bpm in C-sharp minor, iron percussion, contrabass brass, chant-like choir, organ, black banners along the walls, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental

**Scifi — `BGM/outro-defeat/scifi/`**
1. Dead-ship sci-fi end-credits, 50 bpm in B minor, sub drones, cold pads, slow tolling synth, running lights failing one by one, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
2. Machines-inherit sci-fi end-credits, 80 bpm in F-sharp minor, indifferent electronic pulse, distorted brass, glass tones, cities running on empty, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
3. Last-message sci-fi end-credits, 46 bpm in G minor, solo violin, fading organ synth, static swells, words arriving after everyone is gone, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental

**Horror — `BGM/outro-defeat/horror/`**
1. Nightmare-won horror end-credits, 48 bpm in C minor, dark choir, bowed metal, abyssal drone, deep bell, night settling in to stay, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
2. New-host horror end-credits, 70 bpm in E minor, slow analog pulse, sour music box, string clusters, a familiar smile in the back seat, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
3. Town-erased horror end-credits, 56 bpm in A-flat minor, reed organ, distant humming, collapsing strings, an empty exit on the motorway, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental

**Noir — `BGM/outro-defeat/noir/`**
1. Cold-case noir end-credits, 54 bpm in F minor, heavy muted brass, sparse piano, dragging strings, a lamp switched off for good, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
2. Fall-guy noir end-credits, 62 bpm in C-sharp minor, baritone sax, bowed bass, slow brushes, prison gate percussion, rain on a grey suit, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
3. River-keeps-him noir end-credits, 46 bpm in B-flat minor, solo trumpet, trombone chorale, vibraphone, bridge lights shaking on black water, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental

**Modern — `BGM/outro-defeat/modern/`**
1. Names-redacted modern end-credits, 58 bpm in D minor, hybrid orchestra, choir pad, slow drum, sub swells, paper feeding into a shredder, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
2. Burned-asset modern end-credits, 66 bpm in G-sharp minor, solo piano, distorted bass, cold strings, a phone ringing in an empty flat, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
3. City-in-blackout modern end-credits, 50 bpm in E minor, deep electronic toll, cello, far brass, whole districts falling dark, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental

**Western — `BGM/outro-defeat/western/`**
1. Fresh-graves western end-credits, 56 bpm in E minor, doomed trumpet, funeral drum, cracked bell, low strings, silence along the main street, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
2. Gallows-dawn western end-credits, 50 bpm in A minor, solo harmonica, rope-creak bowing, slow guitar, men's humming, a long shadow on the boards, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
3. Swallowed-by-desert western end-credits, 60 bpm in C minor, bass drum, wind-like strings, broken fiddle, bones beside an empty canteen, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental

**Postapoc — `BGM/outro-defeat/postapoc/`**
1. Fires-out wasteland end-credits, 52 bpm in F minor, industrial drones, mourning strings, scrap bell, wind taking what remains, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
2. Raiders'-throne wasteland end-credits, 74 bpm in D minor, brutal slow drums, bass-guitar growl, chant drone, slide guitar grief, chains on familiar faces, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
3. Last-human wasteland end-credits, 46 bpm in B minor, cracked piano, duduk, tape decay, snow falling through an open roof, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental

**Cyberpunk — `BGM/outro-defeat/cyberpunk/`**
1. Megacorp-won cyberpunk end-credits, 60 bpm in E-flat minor, crushing darksynth, slow industrial kick, distorted bass, dead neon on a flooded street, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
2. Mind-wiped cyberpunk end-credits, 54 bpm in A minor, fading electric piano, glitching pads, hollow sub, a stranger wearing your friend's face, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
3. Product-launch cyberpunk end-credits, 88 bpm in C minor, sleek cold beat, choir synth, falling strings, your rebellion sold as a logo, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental

**Steampunk — `BGM/outro-defeat/steampunk/`**
1. Broken-engine steampunk end-credits, 54 bpm in G minor, Victorian brass, low organ, gears grinding slower, steam bleeding into cold air, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
2. Falling-airship steampunk end-credits, 62 bpm in C minor, descending strings, cornet lament, heavy drum, flames drifting through cloud, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
3. Empire-of-iron steampunk end-credits, 78 bpm in F minor, merciless march, tuba, snare, men's choir, chimneys blotting out the last blue sky, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental

**Gothic — `BGM/outro-defeat/gothic/`**
1. Curse-complete gothic end-credits, 50 bpm in D minor, pipe organ, dark choir, tolling bell, slow strings, each candle snuffed in turn, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
2. Eternal-ball gothic end-credits, 90 bpm waltz in C-sharp minor, harpsichord, ghostly choir, violins, cello groans, the heroes now among the dancers, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
3. Snow-over-graves gothic end-credits, 46 bpm in G minor, solo viola, quiet organ, low bell, family names ending on one stone, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental

**Urbanfantasy — `BGM/outro-defeat/urbanfantasy/`**
1. Closed-door urban-fantasy end-credits, 60 bpm in B minor, dark drones, mourning horn, trip-hop dirge, magic draining from the pavement, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
2. New-lord-of-the-city urban-fantasy end-credits, 76 bpm in E-flat minor, slow swagger, baritone sax, organ, distorted bass, crowned antlers on the evening news, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
3. Forgotten-friends urban-fantasy end-credits, 52 bpm in A minor, piano, vibraphone, tape haze, faces vanishing from every photograph, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental

**Spaceopera — `BGM/outro-defeat/spaceopera/`**
1. Scattered-fleet space-opera end-credits, 56 bpm in F minor, vast low brass, mourning choir, slow drum, strings falling like burning ships, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
2. Empire-triumphant space-opera end-credits, 84 bpm march in C minor, cold trumpets, snare, contrabass choir, organ, endless ranks beneath grey light, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
3. Hidden-ember space-opera end-credits, 48 bpm in B-flat minor, solo cello, harp, faint horn, deep strings, an exile walking into red sand, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental

**Pirate — `BGM/outro-defeat/pirate/`**
1. All-hands-lost pirate end-credits, 52 bpm in D minor, low strings, mourning accordion, naval drum, wreckage turning in slow foam, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
2. Gibbet-point pirate end-credits, 64 bpm in E minor, field drum, fiddle lament, men's humming, chain percussion, gulls above the harbour wall, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
3. Drowned-crew pirate end-credits, 46 bpm in B minor, submerged choir, low whistle, deep bell, lanterns sinking past the reef, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental

**Cozy — `BGM/outro-defeat/cozy/`**
1. Cold-hearth cozy end-credits, 54 bpm in A minor, felt piano, hollow flute, soft cello, snow on the unswept step, tender heartbreak, quiet end-credits arc, small close mix, instrumental
2. Moving-away cozy end-credits, 66 bpm in D minor, acoustic guitar, clarinet, slow pulse, boxes in a cart and one last look, tender heartbreak, quiet end-credits arc, small close mix, instrumental
3. Quiet-orchard cozy end-credits, 50 bpm in E minor, music box, viola, distant harmonium, branches bare where the swing hung, tender heartbreak, quiet end-credits arc, small close mix, instrumental

**Eastasian — `BGM/outro-defeat/eastasian/`**
1. Fallen-house end-credits, 48 bpm in D minor, mourning erhu, low shakuhachi, slow taiko, burned banners in the mist, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
2. Last-petal end-credits, 54 bpm in A minor pentatonic, sparse koto, cello, wooden block, blossom covering an abandoned blade, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
3. Conquered-capital end-credits, 68 bpm in E minor, heavy drums, brass, biwa strikes, men's choir, foreign flags over vermilion roofs, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental

**Superhero — `BGM/outro-defeat/superhero/`**
1. Unanswered-signal superhero end-credits, 56 bpm in C minor, funeral brass, choir, slow drum, a searchlight pointing at empty cloud, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
2. Villain-in-office superhero end-credits, 80 bpm in F minor, cold hybrid pulse, twisted brass anthem, strings, organ, applause made mandatory, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
3. Torn-cape superhero end-credits, 50 bpm in B-flat minor, solo piano, cello, distant siren-like horn, red cloth caught on broken steel, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental

**Pulp — `BGM/outro-defeat/pulp/`**
1. Lost-expedition pulp end-credits, 54 bpm in E minor, muted brass, adventure strings in mourning, tomb drum, an idol smiling in the dark, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
2. Sealed-inside pulp end-credits, 60 bpm in C Phrygian, slow gong, bass clarinet, low choir, torch-crackle percussion, the last lamp burning blue, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental
3. Doomsday-delivered pulp end-credits, 76 bpm in G minor, grim march, organ, trombones, violins falling, headlines nobody is left to print, heavy finality, slow dark end-credits arc, vast shadowed mix, instrumental

### `outro-bittersweet/` — gains paid for in losses

**Exclude:** aggressive drums, jump scares, EDM drop, comedy stings

**Neutral — `BGM/outro-bittersweet/`**
1. Bittersweet end-credits theme, 68 bpm in F major with minor turns, piano, warm strings, wistful solo oboe, gratitude and grief sharing one melody, tender and resolved, aching warmth, complete end-credits arc, instrumental
2. Folk-ballad bittersweet end-credits, 84 bpm in C major, acoustic guitar, violin, soft drums, cello, smiling through the names, tender and resolved, aching warmth, complete end-credits arc, instrumental
3. Rising-then-resting bittersweet end-credits, 58 bpm in A minor to A major, solo horn, string chorale, celesta, a sunrise watched by fewer people, tender and resolved, aching warmth, complete end-credits arc, instrumental

**Fantasy — `BGM/outro-bittersweet/fantasy/`**
1. Empty-feast-chair fantasy end-credits, 70 bpm in D major, strings, harp, horn, low whistle, a toast drunk in silence, tender and resolved, aching warmth, complete end-credits arc, instrumental
2. Magic-leaving fantasy end-credits, 60 bpm in E-flat major, celesta, treble choir, viola, warm brass, last lights rising from the forest, tender and resolved, aching warmth, complete end-credits arc, instrumental
3. Lonely-king fantasy end-credits, 78 bpm in G minor to G major, slow procession drum, cello, trumpets muted, lute, a crown worn heavily, tender and resolved, aching warmth, complete end-credits arc, instrumental

**Scifi — `BGM/outro-bittersweet/scifi/`**
1. Bunk-left-made sci-fi end-credits, 72 bpm in A major, analog pads, reflective synth lead, slow pulse, stars receding behind the wake, tender and resolved, aching warmth, complete end-credits arc, instrumental
2. Centuries-late sci-fi end-credits, 58 bpm in D-flat major, electric piano, solo cello, glass bells, home green again and full of strangers, tender and resolved, aching warmth, complete end-credits arc, instrumental
3. Sacrificed-ship sci-fi end-credits, 88 bpm in F minor to A-flat major, soft electronic drums, strings, bright arpeggio, a new star seen by day, tender and resolved, aching warmth, complete end-credits arc, instrumental

**Horror — `BGM/outro-bittersweet/horror/`**
1. Lighter-by-someone horror end-credits, 60 bpm in A minor, fragile piano, dark drones, thin major violin, an unused seat in the car, tender and resolved, aching warmth, complete end-credits arc, instrumental
2. Mark-that-stays horror end-credits, 74 bpm in D minor, analog bass, soft bells, guitar, morning coffee and a hand that still shakes, tender and resolved, aching warmth, complete end-credits arc, instrumental
3. Peaceful-ghost horror end-credits, 52 bpm in F major, music box, cello, women's humming, a child waving from the window, tender and resolved, aching warmth, complete end-credits arc, instrumental

**Noir — `BGM/outro-bittersweet/noir/`**
1. Untouched-drink noir end-credits, 62 bpm in C minor, muted trumpet, brushes, strings, a glass left full across the table, tender and resolved, aching warmth, complete end-credits arc, instrumental
2. Wrong-woman-right-case noir end-credits, 70 bpm in E-flat major, tenor sax, piano, harp, a train window sliding away, tender and resolved, aching warmth, complete end-credits arc, instrumental
3. Badge-in-the-harbour noir end-credits, 88 bpm swing in G minor, clarinet, bass, vibraphone, trombones, justice done outside the law, tender and resolved, aching warmth, complete end-credits arc, instrumental

**Modern — `BGM/outro-bittersweet/modern/`**
1. Chair-at-debrief modern end-credits, 72 bpm in D major, piano, strings, slow pulse, guitar swells, a star carved on a wall, tender and resolved, aching warmth, complete end-credits arc, instrumental
2. New-name-old-life modern end-credits, 90 bpm in B minor to D major, soft breakbeat, violin, warm synth, watching a family from across the road, tender and resolved, aching warmth, complete end-credits arc, instrumental
3. Truth-published modern end-credits, 64 bpm in F major, solo cello, piano, brass afar, papers lifting in the wind outside court, tender and resolved, aching warmth, complete end-credits arc, instrumental

**Western — `BGM/outro-bittersweet/western/`**
1. Rider-on-horizon western end-credits, 66 bpm in G major, reverb guitar, lonesome whistle, strings, a town saved and a stranger gone, tender and resolved, aching warmth, complete end-credits arc, instrumental
2. Two-graves western end-credits, 58 bpm in D major, fiddle, pump organ, harmonica, wildflowers in a coffee tin, tender and resolved, aching warmth, complete end-credits arc, instrumental
3. Railway-comes western end-credits, 84 bpm in A minor to C major, banjo, horns, brushed snare, open country growing smaller, tender and resolved, aching warmth, complete end-credits arc, instrumental

**Postapoc — `BGM/outro-bittersweet/postapoc/`**
1. Markers-by-the-gate wasteland end-credits, 70 bpm in G major, dusty guitar, strings, slow drum, children learning the names, tender and resolved, aching warmth, complete end-credits arc, instrumental
2. Garden-over-graves wasteland end-credits, 62 bpm in E-flat major, kalimba, cello, soft vocal-like synth, sunflowers rising from old craters, tender and resolved, aching warmth, complete end-credits arc, instrumental
3. Stayed-behind wasteland end-credits, 86 bpm in B minor to D major, stomp beat, slide guitar, organ, one figure waving from the wall, tender and resolved, aching warmth, complete end-credits arc, instrumental

**Cyberpunk — `BGM/outro-bittersweet/cyberpunk/`**
1. Offline-deck cyberpunk end-credits, 80 bpm in A minor, warm pads, wistful lead, retro drums, a username dark for good, tender and resolved, aching warmth, complete end-credits arc, instrumental
2. Bought-freedom cyberpunk end-credits, 64 bpm in F major, electric piano, sax, slow bass, a one-way ticket and an empty second seat, tender and resolved, aching warmth, complete end-credits arc, instrumental
3. Copy-of-you cyberpunk end-credits, 72 bpm in C-sharp minor, glass bells, tape haze, strings, a familiar laugh from a speaker, tender and resolved, aching warmth, complete end-credits arc, instrumental

**Steampunk — `BGM/outro-bittersweet/steampunk/`**
1. Tidy-workbench steampunk end-credits, 70 bpm in E-flat major, strings, accordion, music box, gentle clockwork, tools arranged one last time, tender and resolved, aching warmth, complete end-credits arc, instrumental
2. Grounded-captain steampunk end-credits, 60 bpm in B-flat major, French horn, harmonium, violin, sky seen from a garden chair, tender and resolved, aching warmth, complete end-credits arc, instrumental
3. Heart-of-the-engine steampunk end-credits, 82 bpm in D minor to D major, steady pistons, cornet, warm strings, a friend's rhythm still running below, tender and resolved, aching warmth, complete end-credits arc, instrumental

**Gothic — `BGM/outro-bittersweet/gothic/`**
1. Price-carried gothic end-credits, 62 bpm in G minor to G major, chamber strings, soft organ, harpsichord, grey hair on young heads, tender and resolved, aching warmth, complete end-credits arc, instrumental
2. Mortal-again gothic end-credits, 104 bpm waltz in F major, violin, harp, cello, winter sun on a face unused to warmth, tender and resolved, aching warmth, complete end-credits arc, instrumental
3. Released-spirits gothic end-credits, 54 bpm in D major, quiet choir, viola, bells, a ballroom emptying into light, tender and resolved, aching warmth, complete end-credits arc, instrumental

**Urbanfantasy — `BGM/outro-bittersweet/urbanfantasy/`**
1. Price-nobody-saw urban-fantasy end-credits, 76 bpm in E minor, trip-hop pulse, warm horn, piano, morning crowds passing the place it happened, tender and resolved, aching warmth, complete end-credits arc, instrumental
2. Last-spell urban-fantasy end-credits, 64 bpm in A-flat major, vibraphone, violin, soft bass, ordinary hands holding ordinary coffee, tender and resolved, aching warmth, complete end-credits arc, instrumental
3. Bridge-keeper urban-fantasy end-credits, 88 bpm in D Dorian, light beat, clarinet, strings, a friend becoming part of the city, tender and resolved, aching warmth, complete end-credits arc, instrumental

**Spaceopera — `BGM/outro-bittersweet/spaceopera/`**
1. Friends-among-stars space-opera end-credits, 66 bpm in E-flat major, strings, soft brass, wistful horn, choir, new constellations, tender and resolved, aching warmth, complete end-credits arc, instrumental
2. Masterless-pupil space-opera end-credits, 58 bpm in D minor to F major, oboe, harp, cellos, noble chorale, an old blade in new hands, tender and resolved, aching warmth, complete end-credits arc, instrumental
3. Peace-treaty space-opera end-credits, 84 bpm in C major, steady strings, muted trumpets, flute, solemn drum, empty places in the long hall, tender and resolved, aching warmth, complete end-credits arc, instrumental

**Pirate — `BGM/outro-bittersweet/pirate/`**
1. Empty-berths pirate end-credits, 72 bpm in D major, accordion, fiddle, strings, slow deck drum, home harbour with fewer voices, tender and resolved, aching warmth, complete end-credits arc, instrumental
2. Sold-the-ship pirate end-credits, 64 bpm in G major, concertina, guitar, cello, a tavern sign painted with her old name, tender and resolved, aching warmth, complete end-credits arc, instrumental
3. Traded-to-the-sea pirate end-credits, 56 bpm in A minor to C major, harp, low whistle, women's humming, a friend diving beneath bright water, tender and resolved, aching warmth, complete end-credits arc, instrumental

**Cozy — `BGM/outro-bittersweet/cozy/`**
1. Something-gentle-gone cozy end-credits, 68 bpm in C major, felt piano, guitar, light bells, a village safe and a little quieter, tender and resolved, aching warmth, complete end-credits arc, instrumental
2. Grown-up-now cozy end-credits, 86 bpm in F major, ukulele, clarinet, brushed drums, strings, toys boxed for the next child, tender and resolved, aching warmth, complete end-credits arc, instrumental
3. Letters-from-afar cozy end-credits, 60 bpm in A major, music box, cello, recorder, a lamp kept burning in case, tender and resolved, aching warmth, complete end-credits arc, instrumental

**Eastasian — `BGM/outro-bittersweet/eastasian/`**
1. Incense-for-the-fallen end-credits, 56 bpm in D pentatonic, guzheng, wistful erhu, silk strings, morning bell over quiet stones, tender and resolved, aching warmth, complete end-credits arc, instrumental
2. Sword-laid-down end-credits, 64 bpm in G minor pentatonic, shakuhachi, koto, soft drum, warm cello, hands learning to plant rice, tender and resolved, aching warmth, complete end-credits arc, instrumental
3. River-crossing-farewell end-credits, 74 bpm in A pentatonic, pipa, xiao, strings, light percussion, two boats taking different currents, tender and resolved, aching warmth, complete end-credits arc, instrumental

**Superhero — `BGM/outro-bittersweet/superhero/`**
1. Cost-of-the-cape superhero end-credits, 74 bpm in D major, soft brass, piano, strings, a city saved by a stranger, tender and resolved, aching warmth, complete end-credits arc, instrumental
2. Powers-gone superhero end-credits, 82 bpm in G major, acoustic guitar, cello, gentle drums, horn, walking to work and smiling upward, tender and resolved, aching warmth, complete end-credits arc, instrumental
3. New-mask superhero end-credits, 96 bpm in B minor to D major, soft pulse, trumpet, strings rising, a sidekick alone on the ledge, tender and resolved, aching warmth, complete end-credits arc, instrumental

**Pulp — `BGM/outro-bittersweet/pulp/`**
1. Companion-below pulp end-credits, 66 bpm in F major, warm brass, strings, hand drum, a second hat hung beside the door, tender and resolved, aching warmth, complete end-credits arc, instrumental
2. Museum-plaque pulp end-credits, 58 bpm in B-flat major, clarinet, piano, harp, soft trumpet, one name missing from the brass plate, tender and resolved, aching warmth, complete end-credits arc, instrumental
3. Buried-again pulp end-credits, 78 bpm in D minor to F major, wooden flute, horns, violins, the greatest find left under sand, tender and resolved, aching warmth, complete end-credits arc, instrumental

### `outro-escape/` — survived by fleeing, threat remains

**Exclude:** victory fanfare, sleepy lullaby, funeral march, EDM drop

**Neutral — `BGM/outro-escape/`**
1. Breathless-relief end-credits theme, 96 bpm in E minor, steady wary pulse, strings settling, cautious horn melody glancing back, safe for tonight, energy easing but alert, restless resolve, end-credits arc, instrumental
2. Still-moving end-credits theme, 112 bpm in B Dorian, driving acoustic guitar, brushed kit, viola, low synth, miles growing behind, energy easing but alert, restless resolve, end-credits arc, instrumental
3. Counting-heads end-credits theme, 74 bpm in G minor, heartbeat drum easing, piano, cello, thin violins, hands shaking around warm cups, energy easing but alert, restless resolve, end-credits arc, instrumental

**Fantasy — `BGM/outro-escape/fantasy/`**
1. Treeline fantasy end-credits, 92 bpm in D minor, galloping strings easing, horn and low whistle, soft drums, dark woods still hungry behind, energy easing but alert, restless resolve, end-credits arc, instrumental
2. Refugee-road fantasy end-credits, 76 bpm in A Dorian, frame drum, fiddle, cello drone, distant war horn, torches winding through a mountain pass, energy easing but alert, restless resolve, end-credits arc, instrumental
3. Closing-portal fantasy end-credits, 104 bpm in F minor, racing harp, violas, choir breath, brass receding, one glowing eye before the gate shuts, energy easing but alert, restless resolve, end-credits arc, instrumental

**Scifi — `BGM/outro-escape/scifi/`**
1. Jump-complete sci-fi end-credits, 108 bpm in C minor, arpeggios cooling, watchful pads, cautious lead, a hunter's trace on the scope, energy easing but alert, restless resolve, end-credits arc, instrumental
2. Escape-pod sci-fi end-credits, 66 bpm in F-sharp minor, small electronic pulse, solo violin, breathing synth, wreckage glittering in planet light, energy easing but alert, restless resolve, end-credits arc, instrumental
3. Stolen-ship sci-fi end-credits, 122 bpm in D Mixolydian, propulsive bass, live drums, electric piano, grinning lead, warrants on every channel, energy easing but alert, restless resolve, end-credits arc, instrumental

**Horror — `BGM/outro-escape/horror/`**
1. Door-left-open horror end-credits, 72 bpm in A minor, strings settling over a held drone, fragile piano, porch light swinging behind, energy easing but alert, restless resolve, end-credits arc, instrumental
2. Petrol-station-dawn horror end-credits, 88 bpm in E minor, analog pulse, guitar delay, cold bells, a muddy handprint inside the window, energy easing but alert, restless resolve, end-credits arc, instrumental
3. Boat-from-the-island horror end-credits, 60 bpm in C-sharp minor, slow oar rhythm, cello, organ tone, someone still standing on the pier, energy easing but alert, restless resolve, end-credits arc, instrumental

**Noir — `BGM/outro-escape/noir/`**
1. Checking-mirrors noir end-credits, 104 bpm in G minor, brushed drums, wary bass, muted trumpet, vibraphone, town limits in the rain, energy easing but alert, restless resolve, end-credits arc, instrumental
2. Midnight-bus noir end-credits, 76 bpm in D minor, clarinet, piano, low strings, road-hum bass, a false name and a cheap suitcase, energy easing but alert, restless resolve, end-credits arc, instrumental
3. Southbound noir end-credits, 116 bpm in A minor, bongos, tenor sax, guitar, trombones, palm trees and old debts, energy easing but alert, restless resolve, end-credits arc, instrumental

**Modern — `BGM/outro-escape/modern/`**
1. Op-blown modern end-credits, 98 bpm in E minor, taut pulse settling, cautious piano, strings, five phones dropped into one river, energy easing but alert, restless resolve, end-credits arc, instrumental
2. Border-crossing modern end-credits, 82 bpm in B-flat minor, frame drum, cello, warm synth, a stamp hitting the wrong passport, energy easing but alert, restless resolve, end-credits arc, instrumental
3. Off-grid modern end-credits, 70 bpm in G major shaded minor, nylon guitar, soft beat, violin, drone-like bass, a cabin with two exits, energy easing but alert, restless resolve, end-credits arc, instrumental

**Western — `BGM/outro-escape/western/`**
1. Posse-dust western end-credits, 100 bpm in E minor, guitar gallop easing, whistle, fiddle, low drum, riders still raising dust, energy easing but alert, restless resolve, end-credits arc, instrumental
2. Night-ford western end-credits, 72 bpm in A minor, dobro, bass harmonica, strings, cold water covering every track, energy easing but alert, restless resolve, end-credits arc, instrumental
3. Over-the-border western end-credits, 118 bpm in D minor to F major, spanish guitar, trumpet, cajon, laughter with one eye on the ridge, energy easing but alert, restless resolve, end-credits arc, instrumental

**Postapoc — `BGM/outro-escape/postapoc/`**
1. Outran-them wasteland end-credits, 102 bpm in F-sharp minor, junk percussion settling, slide guitar, cello, empty fuel gauge at sunrise, energy easing but alert, restless resolve, end-credits arc, instrumental
2. Tunnel-out wasteland end-credits, 68 bpm in D minor, dripping percussion, duduk, low drones, warm piano, daylight at the end of concrete, energy easing but alert, restless resolve, end-credits arc, instrumental
3. Moving-camp wasteland end-credits, 88 bpm in G Dorian, bottle rhythm, thumb piano, harmonica, bass, a cold camp under stars, energy easing but alert, restless resolve, end-credits arc, instrumental

**Cyberpunk — `BGM/outro-escape/cyberpunk/`**
1. Still-sweeping cyberpunk end-credits, 112 bpm in C minor, techno cooling to a low pulse, synth lead through static, searchlights combing the blocks, energy easing but alert, restless resolve, end-credits arc, instrumental
2. Freight-train cyberpunk end-credits, 90 bpm in A minor, rail-rhythm beat, warm bass, chorus guitar, the city shrinking to a pink smear, energy easing but alert, restless resolve, end-credits arc, instrumental
3. Burned-identity cyberpunk end-credits, 76 bpm in E-flat minor, electric piano, glitch rhythm, deep pads, a new face in a cracked mirror, energy easing but alert, restless resolve, end-credits arc, instrumental

**Steampunk — `BGM/outro-escape/steampunk/`**
1. Spotters-still-up steampunk end-credits, 104 bpm in D minor, chase gears easing, brass pulse, accordion, violin, patched balloon in thin cloud, energy easing but alert, restless resolve, end-credits arc, instrumental
2. Canal-barge steampunk end-credits, 74 bpm in G minor, slow pump rhythm, bass clarinet, cimbalom, muted cornet, crates that hide passengers, energy easing but alert, restless resolve, end-credits arc, instrumental
3. Borrowed-engine steampunk end-credits, 120 bpm in B-flat major, piston snare, clarinet, tuba, strings, an entire railway in pursuit, energy easing but alert, restless resolve, end-credits arc, instrumental

**Gothic — `BGM/outro-escape/gothic/`**
1. Curse-at-walking-pace gothic end-credits, 94 bpm in F-sharp minor, chamber strings settling, organ pulse, harpsichord, footprints appearing behind, energy easing but alert, restless resolve, end-credits arc, instrumental
2. Dawn-carriage gothic end-credits, 80 bpm in C minor, cello motion, solo violin, soft bell, sunrise with the curtains still drawn, energy easing but alert, restless resolve, end-credits arc, instrumental
3. Sea-crossing gothic end-credits, 62 bpm in A minor, low strings like swell, oboe, choir breath, one long box in the ship's hold, energy easing but alert, restless resolve, end-credits arc, instrumental

**Urbanfantasy — `BGM/outro-escape/urbanfantasy/`**
1. Still-hunting urban-fantasy end-credits, 92 bpm in F minor, cooling breakbeat, muted horn, bass, tremolo guitar, salt poured across the doorway, energy easing but alert, restless resolve, end-credits arc, instrumental
2. All-night-diner urban-fantasy end-credits, 78 bpm in B minor, soft drums, electric piano, violin, iron cutlery kept close, energy easing but alert, restless resolve, end-credits arc, instrumental
3. Different-city urban-fantasy end-credits, 106 bpm in E Dorian, train groove, clarinet, organ, vibraphone, the same shadow on a new platform, energy easing but alert, restless resolve, end-credits arc, instrumental

**Spaceopera — `BGM/outro-escape/spaceopera/`**
1. Jumped-clear space-opera end-credits, 100 bpm in G minor, racing brass settling, watchful strings, horn theme, empire plotting pursuit, energy easing but alert, restless resolve, end-credits arc, instrumental
2. Hidden-base space-opera end-credits, 82 bpm in D minor, quiet snare, cellos, flute, muted trumpets, a handful of ships beneath the ice, energy easing but alert, restless resolve, end-credits arc, instrumental
3. Limping-freighter space-opera end-credits, 116 bpm in F major, bumpy pizzicato, bassoon, brass grins, strings, sparks and nervous laughter, energy easing but alert, restless resolve, end-credits arc, instrumental

**Pirate — `BGM/outro-escape/pirate/`**
1. Slipped-the-noose pirate end-credits, 108 bpm in A minor, racing fiddle easing, wary drum, accordion, navy sails on the skyline, energy easing but alert, restless resolve, end-credits arc, instrumental
2. Fog-bank pirate end-credits, 64 bpm in E minor, muffled bell, low strings, concertina, whistle, cannon searching blindly behind, energy easing but alert, restless resolve, end-credits arc, instrumental
3. Rowboat-crew pirate end-credits, 90 bpm in D Dorian, oar rhythm, bouzouki, cello, soft humming, one chest, five pairs of blistered hands, energy easing but alert, restless resolve, end-credits arc, instrumental

**Cozy — `BGM/outro-escape/cozy/`**
1. Over-the-fence cozy end-credits, 104 bpm in G major, lo-fi scramble settling, flute, piano, pizzicato, peeking back between the slats, energy easing but alert, restless resolve, end-credits arc, instrumental
2. Hiding-in-the-hayloft cozy end-credits, 80 bpm in D minor to F major, clarinet, soft beat, guitar, giggles held in with both hands, energy easing but alert, restless resolve, end-credits arc, instrumental
3. Umbrella-home cozy end-credits, 70 bpm in C major, warm electric piano, cello, brushed rain rhythm, thunder grumbling a street away, energy easing but alert, restless resolve, end-credits arc, instrumental

**Eastasian — `BGM/outro-escape/eastasian/`**
1. Banners-behind end-credits, 98 bpm in E minor pentatonic, taiko settling, shakuhachi, erhu, strings, torches still climbing the pass, energy easing but alert, restless resolve, end-credits arc, instrumental
2. Reed-boat end-credits, 60 bpm in A minor, quiet guzheng, xiao, low drum, patrol lanterns moving along the far bank, energy easing but alert, restless resolve, end-credits arc, instrumental
3. Disguised-players end-credits, 110 bpm in G pentatonic, shamisen, hand drums, flute, sly strings, fugitives bowing to the magistrate, energy easing but alert, restless resolve, end-credits arc, instrumental

**Superhero — `BGM/outro-escape/superhero/`**
1. Villain-in-the-smoke superhero end-credits, 96 bpm in C minor, racing strings settling, ticking drums, cautious brass, civilians safe across the bridge, energy easing but alert, restless resolve, end-credits arc, instrumental
2. Safehouse superhero end-credits, 74 bpm in F minor, piano, low synth, cello, cracked helmet, a map with too many red pins, energy easing but alert, restless resolve, end-credits arc, instrumental
3. Fugitive-heroes superhero end-credits, 114 bpm in A Dorian, driving bass, guitar, live drums, trumpet, wanted posters with their own faces, energy easing but alert, restless resolve, end-credits arc, instrumental

**Pulp — `BGM/outro-escape/pulp/`**
1. Torches-on-the-ridge pulp end-credits, 106 bpm in D minor, brass cooling, wary hand drums, strings, engine coughing over the jungle, energy easing but alert, restless resolve, end-credits arc, instrumental
2. Raft-downstream pulp end-credits, 78 bpm in G minor, log drum, oboe, muted trombone, harp, eyes along both riverbanks, energy easing but alert, restless resolve, end-credits arc, instrumental
3. Wrong-crate pulp end-credits, 124 bpm in F major, bouncing bassoon, snare, trumpets, xylophone, the idol ticking softly in the luggage, energy easing but alert, restless resolve, end-credits arc, instrumental

### `outro-draw/` — stalemate, neither side prevailed

Restless and unresolved, never peaceful.

**Exclude:** final resolving chord, victory fanfare, EDM drop, sleepy lullaby

**Neutral — `BGM/outro-draw/`**
1. Unresolved end-credits theme, 72 bpm between D minor and D major, circling string motif, quiet pulse, piano, embers of a fight nobody won, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
2. Two-voices end-credits theme, 80 bpm in 5/4 E Dorian, cello and clarinet arguing gently, soft percussion, both melodies ending mid-phrase, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
3. Long-truce end-credits theme, 60 bpm in B minor, slow brass chords leaning towards home and turning aside, soft snare, watchful horizon, harmony left unresolved, weary vigilance, end-credits pacing, instrumental

**Fantasy — `BGM/outro-draw/fantasy/`**
1. Both-banners fantasy end-credits, 74 bpm in A minor, circling horn, strings, frame drum, harp, two armies wintering in sight of each other, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
2. Sleeping-dragon fantasy end-credits, 58 bpm in E Phrygian, low choir breath, viola, slow drum, lute, gold rising and falling with each breath, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
3. Broken-treaty-stone fantasy end-credits, 86 bpm in G Dorian, fiddle and reed in turn, cello, tambourine, a border drawn through a village, harmony left unresolved, weary vigilance, end-credits pacing, instrumental

**Scifi — `BGM/outro-draw/scifi/`**
1. Void-stalemate sci-fi end-credits, 78 bpm in C minor, circling synth motif, quiet pulse, suspended pads, two fleets holding range, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
2. Neutral-zone sci-fi end-credits, 64 bpm in F-sharp minor, slow sonar rhythm, electric piano, cello, beacons blinking on both sides, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
3. Shared-computer sci-fi end-credits, 98 bpm in 7/8 A minor, interlocking arpeggios, dry drums, glass tones, two minds with one switch, harmony left unresolved, weary vigilance, end-credits pacing, instrumental

**Horror — `BGM/outro-draw/horror/`**
1. Dark-waiting horror end-credits, 56 bpm in F minor, circling music box, piano, hollow drone, a chalk line refreshed every evening, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
2. Locked-together horror end-credits, 68 bpm in B-flat minor, analog pulse, viola, organ tone, keeper and thing listening through one door, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
3. Every-seven-years horror end-credits, 50 bpm in D minor, slow bell, humming, detuned strings, a date circled on the calendar, harmony left unresolved, weary vigilance, end-credits pacing, instrumental

**Noir — `BGM/outro-draw/noir/`**
1. Open-file noir end-credits, 70 bpm in G minor, circling muted trumpet, brushes, bass, piano, a photograph pinned back on the wall, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
2. Same-bar noir end-credits, 92 bpm swing in E-flat minor, tenor sax and trombone trading, vibraphone, cop and crook sharing a lighter, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
3. Hung-jury noir end-credits, 60 bpm in C minor, clarinet, strings, soft timpani, courthouse steps in slow rain, harmony left unresolved, weary vigilance, end-credits pacing, instrumental

**Modern — `BGM/outro-draw/modern/`**
1. Even-score modern end-credits, 86 bpm in A minor, circling piano, hybrid pulse, strings leaning and withdrawing, two cars waiting opposite an embassy, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
2. Prisoner-swap modern end-credits, 66 bpm in E minor, cello, low synth, slow drum, footsteps passing on a foggy bridge, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
3. Mutual-blackmail modern end-credits, 102 bpm in D Dorian, cool bass, marimba synth, violin, two identical envelopes in two safes, harmony left unresolved, weary vigilance, end-credits pacing, instrumental

**Western — `BGM/outro-draw/western/`**
1. Both-still-standing western end-credits, 68 bpm in E minor, circling guitar, whistle, tremolo strings, two shadows on one street, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
2. Range-line western end-credits, 82 bpm in D Mixolydian, fiddle, banjo, low drum, horns, barbed wire humming in the wind, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
3. Unfired-bullet western end-credits, 56 bpm in A minor, harmonica, dobro, slow bass, a revolver laid on the bar between glasses, harmony left unresolved, weary vigilance, end-credits pacing, instrumental

**Postapoc — `BGM/outro-draw/postapoc/`**
1. Contested-well wasteland end-credits, 72 bpm in B minor, circling guitar, scrap pulse, cello, buckets carried under two flags, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
2. Burned-out-war wasteland end-credits, 60 bpm in G minor, duduk, tape haze, kalimba, both camps too tired to cheer, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
3. Two-frequencies wasteland end-credits, 90 bpm in E Dorian, bass guitar, bottles, slide, static-like shimmer, rival broadcasts playing the same song, harmony left unresolved, weary vigilance, end-credits pacing, instrumental

**Cyberpunk — `BGM/outro-draw/cyberpunk/`**
1. Both-sides-rebuilding cyberpunk end-credits, 88 bpm in F minor, circling synth motif, retro pulse, pads, rain that keeps returning, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
2. Dead-man's-switch cyberpunk end-credits, 74 bpm in C-sharp minor, slow bass, glass pings, muted sax, a countdown paused at one second, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
3. Rival-runners cyberpunk end-credits, 110 bpm in D minor, two lead synths trading, crisp drums, bass, equal bounties on facing billboards, harmony left unresolved, weary vigilance, end-credits pacing, instrumental

**Steampunk — `BGM/outro-draw/steampunk/`**
1. Gears-mid-turn steampunk end-credits, 76 bpm in C minor, circling music box, brass, held clockwork, a great wheel waiting, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
2. Chess-automaton steampunk end-credits, 92 bpm in 5/4 G minor, pizzicato, clarinet, ticks, harpsichord-like piano, one move left unplayed, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
3. Rival-inventors steampunk end-credits, 112 bpm in F major shaded minor, dueling clarinet and cornet, tuba, snare, two half-working wonders, harmony left unresolved, weary vigilance, end-credits pacing, instrumental

**Gothic — `BGM/outro-draw/gothic/`**
1. Guarded-candles gothic end-credits, 62 bpm in E minor, circling harpsichord, organ breath, viola, a watch kept until morning, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
2. Shared-manor gothic end-credits, 88 bpm waltz in B minor, violin, cello, harp, the living upstairs and the dead below, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
3. Seven-year-sleep gothic end-credits, 52 bpm in F minor, low choir, bell, slow strings, a coffin chained from the outside, harmony left unresolved, weary vigilance, end-credits pacing, instrumental

**Urbanfantasy — `BGM/outro-draw/urbanfantasy/`**
1. Wards-left-up urban-fantasy end-credits, 78 bpm in D minor, circling horn, trip-hop pulse, vibraphone, chalk lines on every threshold, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
2. Night-shift-truce urban-fantasy end-credits, 94 bpm in A Dorian, upright bass, organ, clarinet, beat, hunters and hunted buying the same coffee, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
3. Divided-river urban-fantasy end-credits, 66 bpm in G-sharp minor, violin loops, low bass, glass bells, one court on each bank, harmony left unresolved, weary vigilance, end-credits pacing, instrumental

**Spaceopera — `BGM/outro-draw/spaceopera/`**
1. Beyond-sensor-range space-opera end-credits, 80 bpm in D minor, circling brass, quiet strings, timpani, stars between two silent fleets, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
2. Cold-peace space-opera end-credits, 92 bpm in C minor, side drum, violas, oboe, muted trumpets, two ambassadors declining to blink, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
3. Rivals'-salute space-opera end-credits, 68 bpm in B-flat major shaded minor, solo horn answered by cello, harp, two captains turning away together, harmony left unresolved, weary vigilance, end-credits pacing, instrumental

**Pirate — `BGM/outro-draw/pirate/`**
1. Both-still-float pirate end-credits, 74 bpm 6/8 in E minor, circling fiddle, accordion, swell-like drum, torn sails on parallel courses, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
2. Split-map pirate end-credits, 88 bpm in A Dorian, bouzouki, whistle, cello, soft shaker, each captain holding half, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
3. Tide-decides pirate end-credits, 58 bpm in D minor, slow strings, bell, concertina, a chest resting where neither can dive, harmony left unresolved, weary vigilance, end-credits pacing, instrumental

**Cozy — `BGM/outro-draw/cozy/`**
1. Crooked-fence cozy end-credits, 82 bpm in G major shaded minor, circling piano, lo-fi pulse, clarinet, two neighbours waving stiffly, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
2. Shared-ribbon cozy end-credits, 100 bpm in D major, ukulele, bassoon, recorder, brushed snare, two halves of one first prize, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
3. Cat-has-two-homes cozy end-credits, 72 bpm in A minor to C major, guitar, vibraphone, soft bass, a bowl on each doorstep, harmony left unresolved, weary vigilance, end-credits pacing, instrumental

**Eastasian — `BGM/outro-draw/eastasian/`**
1. Paused-duel end-credits, 60 bpm in D minor pentatonic, circling guzheng, erhu, low taiko, two blades lowered in the mist, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
2. Unfinished-go-game end-credits, 70 bpm in G pentatonic, koto, wooden clicks, shakuhachi, soft strings, black and white stones in balance, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
3. Two-clans end-credits, 84 bpm in E minor, shamisen and pipa answering, drum, warm cello, one wedding and many hidden daggers, harmony left unresolved, weary vigilance, end-credits pacing, instrumental

**Superhero — `BGM/outro-draw/superhero/`**
1. Dust-settles superhero end-credits, 82 bpm in C minor, circling brass, ticking pulse, strings, hero and villain both standing, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
2. Glass-prison superhero end-credits, 64 bpm in F-sharp minor, piano, cello, electronic hum, a chessboard on each side of the wall, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
3. Divided-team superhero end-credits, 100 bpm in B minor, two themes overlapping, guitar, trumpet, drums, half the lockers empty, harmony left unresolved, weary vigilance, end-credits pacing, instrumental

**Pulp — `BGM/outro-draw/pulp/`**
1. Withdrawn-expedition pulp end-credits, 76 bpm in G minor, circling brass, soft hand drums, oboe, cult and crew licking their wounds, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
2. Half-the-idol pulp end-credits, 90 bpm in C minor, bass clarinet, trumpets, strings, xylophone, two museums each claiming the original, harmony left unresolved, weary vigilance, end-credits pacing, instrumental
3. Until-next-time pulp end-credits, 118 bpm in F minor, snare, sly trombones, violins, piano, rivals tipping hats on passing trains, harmony left unresolved, weary vigilance, end-credits pacing, instrumental

### `outro-cliffhanger/` — deliberately unresolved, "to be continued"

**Exclude:** final resolving chord, victory fanfare, happy ending, sleepy lullaby

**Neutral — `BGM/outro-cliffhanger/`**
1. Unanswered-question end-credits theme, 88 bpm in C minor, curious piano motif, pulsing low synth, ticking percussion, strings rising to a held chord, unresolved final bar, tension promising more, end-credits pacing, instrumental
2. Something-followed-us end-credits theme, 72 bpm in E minor, warm closing melody slowly darkening, bass clarinet, sub pulse, sudden final breath, unresolved final bar, tension promising more, end-credits pacing, instrumental
3. Next-chapter end-credits theme, 116 bpm in D Dorian, urgent string ostinato, horns gathering, drums building to an abrupt stop, unresolved final bar, tension promising more, end-credits pacing, instrumental

**Fantasy — `BGM/outro-cliffhanger/fantasy/`**
1. Map's-blank-corner fantasy end-credits, 84 bpm in D minor, curious horn motif, harp glints, ticking frame drum, ink moving by itself, unresolved final bar, tension promising more, end-credits pacing, instrumental
2. Second-dragon fantasy end-credits, 68 bpm in B minor, tender whistle, low choir, contrabass drum, an egg cracking in warm ash, unresolved final bar, tension promising more, end-credits pacing, instrumental
3. Rider-with-news fantasy end-credits, 124 bpm in A minor, galloping drums, violas, horn calls, torches lit from hill to hill, unresolved final bar, tension promising more, end-credits pacing, instrumental

**Scifi — `BGM/outro-cliffhanger/scifi/`**
1. Dead-channel-signal sci-fi end-credits, 80 bpm in F minor, unresolved synth motif, pulsing pad, dry ticks, a voiceprint matching nobody alive, unresolved final bar, tension promising more, end-credits pacing, instrumental
2. Second-moon sci-fi end-credits, 62 bpm in C-sharp minor, glass tones, slow bass, cello, an extra shadow crossing the planet, unresolved final bar, tension promising more, end-credits pacing, instrumental
3. Awake-too-early sci-fi end-credits, 104 bpm in G minor, quick arpeggio, electronic heartbeat, strings, one sleep pod already open, unresolved final bar, tension promising more, end-credits pacing, instrumental

**Horror — `BGM/outro-cliffhanger/horror/`**
1. Ajar-door horror end-credits, 60 bpm in A minor, music-box motif, low drone, tick, wet footprints leading towards the camera, unresolved final bar, tension promising more, end-credits pacing, instrumental
2. Extra-photograph horror end-credits, 76 bpm in D minor, analog bass, cold bells, bowed cymbal, someone standing behind the survivors, unresolved final bar, tension promising more, end-credits pacing, instrumental
3. Phone-still-connected horror end-credits, 54 bpm in E-flat minor, breath textures, cello, sub pulse, a voice answering from the burned house, unresolved final bar, tension promising more, end-credits pacing, instrumental

**Noir — `BGM/outro-cliffhanger/noir/`**
1. Sealed-envelope noir end-credits, 82 bpm in C minor, muted trumpet motif, brushed ticks, bass, vibraphone, familiar perfume on the paper, unresolved final bar, tension promising more, end-credits pacing, instrumental
2. Dead-man-calls noir end-credits, 66 bpm in F-sharp minor, clarinet, low strings, piano, telephone-like tremolo, a voice from last week's funeral, unresolved final bar, tension promising more, end-credits pacing, instrumental
3. Second-key noir end-credits, 108 bpm in B-flat minor, bongos, baritone sax, trombones, a locker number written inside the matchbook, unresolved final bar, tension promising more, end-credits pacing, instrumental

**Modern — `BGM/outro-cliffhanger/modern/`**
1. Monitor-still-scrolling modern end-credits, 96 bpm in E minor, piano motif, hybrid ticks, synth pulse, a second launch code appearing, unresolved final bar, tension promising more, end-credits pacing, instrumental
2. Mole-revealed modern end-credits, 74 bpm in C-sharp minor, cello, deep bass, cold piano, one friend turning off a hidden phone, unresolved final bar, tension promising more, end-credits pacing, instrumental
3. New-target modern end-credits, 120 bpm in A minor, breakbeat, string stabs, guitar, a dossier opening on your own photograph, unresolved final bar, tension promising more, end-credits pacing, instrumental

**Western — `BGM/outro-cliffhanger/western/`**
1. Dust-on-horizon western end-credits, 78 bpm in E minor, whistle and guitar motif, ticking pulse, low strings, far too many riders, unresolved final bar, tension promising more, end-credits pacing, instrumental
2. Empty-coffin western end-credits, 62 bpm in A minor, pump organ, slide guitar, slow drum, lid open and bootprints leading out, unresolved final bar, tension promising more, end-credits pacing, instrumental
3. Gold-in-the-river western end-credits, 104 bpm in D minor, banjo, cajon, trumpet, strings, a hundred wagons already turning west, unresolved final bar, tension promising more, end-credits pacing, instrumental

**Postapoc — `BGM/outro-cliffhanger/postapoc/`**
1. Smoke-on-ridge wasteland end-credits, 76 bpm in B minor, guitar motif, scrap ticks, bowed metal, a camp where none should be, unresolved final bar, tension promising more, end-credits pacing, instrumental
2. Second-vault wasteland end-credits, 64 bpm in F minor, kalimba, humming drone, soft alarm-like synth, a door opening from inside, unresolved final bar, tension promising more, end-credits pacing, instrumental
3. Aircraft-overhead wasteland end-credits, 100 bpm in D minor, engine-like bass, toms, slide guitar, the first plane in thirty years, unresolved final bar, tension promising more, end-credits pacing, instrumental

**Cyberpunk — `BGM/outro-cliffhanger/cyberpunk/`**
1. Unopened-file cyberpunk end-credits, 90 bpm in C minor, synth motif, retro tick, bass swell, sender listed as yourself, unresolved final bar, tension promising more, end-credits pacing, instrumental
2. Eye-still-recording cyberpunk end-credits, 72 bpm in F-sharp minor, electric piano, glitch pulse, dark pad, a red point in a friend's iris, unresolved final bar, tension promising more, end-credits pacing, instrumental
3. Next-job cyberpunk end-credits, 124 bpm in A minor, rolling bass, crisp drums, arpeggios, cut-off lead, coordinates far outside the city, unresolved final bar, tension promising more, end-credits pacing, instrumental

**Steampunk — `BGM/outro-cliffhanger/steampunk/`**
1. Sealed-airship-post steampunk end-credits, 86 bpm in G minor, music-box motif, clockwork, brass, a letter dated tomorrow, unresolved final bar, tension promising more, end-credits pacing, instrumental
2. Blinking-automaton steampunk end-credits, 66 bpm in D minor, broken gears restarting, bassoon, celesta, viola, one glass eye opening, unresolved final bar, tension promising more, end-credits pacing, instrumental
3. Machine-below steampunk end-credits, 108 bpm in C minor, distant pistons growing, low brass, snare, strings, the streets beginning to tremble, unresolved final bar, tension promising more, end-credits pacing, instrumental

**Gothic — `BGM/outro-cliffhanger/gothic/`**
1. Locked-room gothic end-credits, 72 bpm in F minor, harpsichord motif, organ pulse, far bell, a key turning from within, unresolved final bar, tension promising more, end-credits pacing, instrumental
2. Heir-in-the-mirror gothic end-credits, 96 bpm waltz in E minor, violin, choir breath, cello, a smile arriving one beat late, unresolved final bar, tension promising more, end-credits pacing, instrumental
3. Letter-with-the-crest gothic end-credits, 60 bpm in B-flat minor, viola, harp, bass clarinet, black wax still soft, unresolved final bar, tension promising more, end-credits pacing, instrumental

**Urbanfantasy — `BGM/outro-cliffhanger/urbanfantasy/`**
1. Fresh-sigil urban-fantasy end-credits, 84 bpm in D minor, muted horn motif, trip-hop tick, bass, paint drying on the underpass wall, unresolved final bar, tension promising more, end-credits pacing, instrumental
2. Wrong-reflection urban-fantasy end-credits, 68 bpm in A minor, vibraphone, violin, low drone, a shop window showing another city, unresolved final bar, tension promising more, end-credits pacing, instrumental
3. Missed-call urban-fantasy end-credits, 106 bpm in E minor, breakbeat, organ, clarinet, strings, a number disconnected since 1974, unresolved final bar, tension promising more, end-credits pacing, instrumental

**Spaceopera — `BGM/outro-cliffhanger/spaceopera/`**
1. Impossible-distress-call space-opera end-credits, 88 bpm in C minor, brass motif, pulsing strings, timpani tick, a system missing from every chart, unresolved final bar, tension promising more, end-credits pacing, instrumental
2. Hooded-survivor space-opera end-credits, 64 bpm in G minor, low woodwinds, harp, bass choir, a gloved hand closing in rubble, unresolved final bar, tension promising more, end-credits pacing, instrumental
3. Second-fleet space-opera end-credits, 118 bpm in D minor, racing violins, snare, horns, stars going out in a perfect line, unresolved final bar, tension promising more, end-credits pacing, instrumental

**Pirate — `BGM/outro-cliffhanger/pirate/`**
1. Half-burned-map pirate end-credits, 82 bpm in A minor, fiddle motif, wooden ticks, cello, whistle, the missing corner in a stranger's hand, unresolved final bar, tension promising more, end-credits pacing, instrumental
2. Knock-from-below pirate end-credits, 62 bpm in D minor, hull thuds, concertina, low strings, bell, three slow taps under the keel, unresolved final bar, tension promising more, end-credits pacing, instrumental
3. Black-sail-at-dawn pirate end-credits, 112 bpm in E minor, drums gathering, bouzouki, horns, a ship that sank last spring, unresolved final bar, tension promising more, end-credits pacing, instrumental

**Cozy — `BGM/outro-cliffhanger/cozy/`**
1. Letter-on-the-table cozy end-credits, 88 bpm in G major, felt-piano motif, lo-fi tick, clarinet, kettle boiling and an unfamiliar stamp, unresolved final bar, tension promising more, end-credits pacing, instrumental
2. New-neighbour cozy end-credits, 104 bpm in C Lydian, pizzicato, recorder, celesta, soft beat, a van with a telescope on the roof, unresolved final bar, tension promising more, end-credits pacing, instrumental
3. Glowing-seed cozy end-credits, 70 bpm in E-flat major, music box, harp, cello, one sprout pushing up in midwinter, unresolved final bar, tension promising more, end-credits pacing, instrumental

**Eastasian — `BGM/outro-cliffhanger/eastasian/`**
1. Hidden-path end-credits, 74 bpm in D minor pentatonic, guzheng and shakuhachi motif, quiet taiko tick, mist closing over fresh footprints, unresolved final bar, tension promising more, end-credits pacing, instrumental
2. Second-seal end-credits, 60 bpm in insen scale, low gong, erhu, wooden block, paper charm splitting down the middle, unresolved final bar, tension promising more, end-credits pacing, instrumental
3. Masked-messenger end-credits, 110 bpm in A minor, shamisen, hand drums, dizi, strings, a scroll bearing the dead emperor's hand, unresolved final bar, tension promising more, end-credits pacing, instrumental

**Superhero — `BGM/outro-cliffhanger/superhero/`**
1. New-silhouette superhero end-credits, 92 bpm in C minor, brass motif, pulsing strings, hybrid tick, a shape on the skyline in borrowed colours, unresolved final bar, tension promising more, end-credits pacing, instrumental
2. Cell-door-open superhero end-credits, 70 bpm in F minor, cold piano, sub pulse, cello, laughter-like woodwinds, guards asleep at their desks, unresolved final bar, tension promising more, end-credits pacing, instrumental
3. Portal-on-fifth superhero end-credits, 122 bpm in E minor, urgent strings, drums, guitar, trumpets, traffic lights bending towards blue light, unresolved final bar, tension promising more, end-credits pacing, instrumental

**Pulp — `BGM/outro-cliffhanger/pulp/`**
1. Circled-tomb pulp end-credits, 90 bpm in D minor, brass motif, ticking hand drums, oboe, a stranger folding his newspaper, unresolved final bar, tension promising more, end-credits pacing, instrumental
2. Idol's-twin pulp end-credits, 66 bpm in C Phrygian, gong, bass clarinet, harp, low strings, two pairs of golden eyes, unresolved final bar, tension promising more, end-credits pacing, instrumental
3. Next-week's-peril pulp end-credits, 136 bpm in G minor, galloping snare, trombones, violins, sudden stop, one hand slipping from the ledge, unresolved final bar, tension promising more, end-credits pacing, instrumental

---

## Sound effects — `public/music/SFX/`

One file per cue, named exactly as below. MP3, OGG, M4A and WAV are supported.
UI cues and the original stage cues have synthesized fallbacks. Every other cue
does nothing when its file is absent and never substitutes an unrelated sound.
Dice keep their own synthesized tumble, impact and critical chimes, and the
recorded D20 and cinematic one-shots have their descriptions in
`docs/SFX_ASSET_CHECKLIST.md`.

`trigger_effect` is the single AI-facing cinematic tool. It can fire up to four
cues at once, repeat the group with a delay, and pair the sound with one
optional visual (`shake`, `flash`, `embers`, `fog`, `rain`, `snow`, `darkness`,
or `heartbeat`). For example, `explosion` plus `debris` with `shake`, or
`heartbeat` repeated at 320 ms for panic and 850 ms for dread.

**Generating one**

- Paste the prompt, set the duration to the seconds shown, loop off. If the
  tool's shortest clip is longer, trim afterwards.
- Make four takes and keep the one that reads instantly with music playing.
- The sound must begin at once. Trim any silence at the front.
- One event per file, dry, with a tail that ends before the next line of
  narration.
- Loudness is corrected in `src/lib/client/sfxLevels.ts`. **When you replace a
  file, remeasure or delete its row**, or the new sound gets the old
  recording's correction and skip.

**Table and interface**

| Cue | Seconds | Prompt |
| --- | ---: | --- |
| `tap` | 0.5 | single soft wooden tick, felt-damped, very small and close |
| `confirm` | 1.2 | two warm rising chime notes, small brass and wood, short clean tail |
| `send` | 0.8 | quick parchment whoosh with a tiny bright spark at the end |
| `join` | 1.5 | gentle three-note rising bell arpeggio, warm and welcoming |
| `your-turn` | 1 | soft two-note glass chime, friendly nudge |
| `timer-warning` | 1 | two quick muted wooden ticks with a low pulse, urgent but quiet |
| `beat` | 0.8 | very quiet single page turn, soft thick paper |
| `reveal` | 1.5 | airy upward shimmer opening into one soft low bloom |
| `discovery` | 1.5 | small sparkling rise ending on one clear bell tone |
| `intro-rise` | 4 | slow cinematic rise, deep air and warm strings swelling to an open stop |
| `outro-resolve` | 4 | warm low chord settling gently, soft bell on top, long calm tail |

**Screen effects**

| Cue | Seconds | Prompt |
| --- | ---: | --- |
| `heartbeat` | 1.2 | one deep double heartbeat, close and muffled |
| `rumble` | 3 | deep earth rumble starting immediately, sub-heavy, shaking loose stones |
| `flash` | 1 | bright sharp impact crack with a burst of air |
| `darkness` | 2.5 | descending low drone as air is pulled from a room |
| `glitch` | 1 | digital stutter, broken data bursts and a short dropout |
| `time-hold` | 2 | time slowing to a stop, stretched low whoosh into suspended ringing stillness |
| `light-flicker` | 1.5 | old electric light buzzing and flickering, small relay clicks |

**Doors, locks and vaults**

| Cue | Seconds | Prompt |
| --- | ---: | --- |
| `door-creak` | 2 | old wooden door creaking open slowly on rusty hinges |
| `door-open` | 1.5 | heavy wooden door unlatched and pulled open |
| `door-close` | 1.2 | solid wooden door closing with a firm latch |
| `door-slam` | 1 | heavy wooden door slammed hard, short room echo |
| `knock` | 1.5 | three firm knuckle knocks on a thick wooden door |
| `lock-click` | 0.6 | single precise metal lock click |
| `lockpick` | 2 | thin metal picks working inside a lock, tiny scrapes, final click |
| `key-jingle` | 1 | small ring of old iron keys shaken once |
| `chest-open` | 2 | old wooden chest lid opening, iron hinges and latch |
| `portcullis` | 3 | iron portcullis raised by chains, heavy grinding and a final clank |
| `vault-open` | 3 | steel vault door unlocking and swinging open, bolts withdrawing |
| `vault-open-light` | 2 | small safe door unlatching and opening smoothly |
| `vault-open-heavy` | 4 | massive bank vault door, huge bolts sliding, slow heavy swing |
| `vault-close` | 2.5 | steel vault door shutting, bolts driving home |
| `vault-close-light` | 1.5 | small safe door closing with a neat metal click |
| `vault-close-heavy` | 3.5 | massive vault door booming shut, bolts locking in sequence |
| `safe-dial` | 2 | modern safe dial turning with fine even clicks |
| `safe-dial-old` | 2.5 | antique safe dial turning slowly, worn heavy clicks |
| `sliding-door-heavy` | 2.5 | heavy metal sliding door rolling open along a track |
| `sliding-door-heavy-close` | 2.5 | heavy metal sliding door rolling shut into a hard stop |

**Technology**

| Cue | Seconds | Prompt |
| --- | ---: | --- |
| `airlock-open` | 2.5 | spaceship airlock opening, pressure hiss then heavy seal release |
| `airlock-close` | 2.5 | spaceship airlock closing, motor slide, seal and pressure hiss |
| `code-beep` | 0.5 | single short keypad beep, clean and dry |
| `code-success` | 1 | two rising electronic confirmation tones |
| `code-denied` | 1 | low double buzz refusing access |
| `alarm` | 3 | building alarm bell pulsing evenly, medium distance |
| `alarm-ship` | 3 | starship red-alert horn pulsing, deep electronic tone |
| `siren` | 3 | emergency siren rising and falling once, distant street |
| `radio-static` | 1.5 | burst of radio static with drifting tuning noise |
| `radio-call` | 1.2 | two-way radio squelch click with a short burst of blurred transmission |
| `power-up` | 2.5 | large machine powering up, rising electrical hum and relays |
| `power-down` | 2.5 | large machine powering down, hum falling into silence |
| `scan` | 1.5 | smooth electronic scanning sweep passing once |
| `teleport` | 1.2 | fast shimmering energy surge collapsing into a soft pop |

**Combat**

| Cue | Seconds | Prompt |
| --- | ---: | --- |
| `explosion` | 3 | large explosion, sharp blast, deep body, debris tail |
| `gunshot` | 1 | single pistol shot, sharp crack, short outdoor tail |
| `shotgun` | 1.2 | single shotgun blast, heavy and close |
| `laser` | 0.8 | single science-fiction laser shot, bright and punchy |
| `reload` | 1 | magazine inserted and slide racked, crisp metal |
| `ricochet` | 0.8 | bullet ricochet whining off stone |
| `ricochet-metal` | 0.8 | bullet striking a metal plate and ringing away |
| `arrow` | 1.2 | bowstring release and arrow striking wood |
| `arrow-flyby` | 0.8 | single arrow whipping past the listener |
| `sword` | 1 | single sword clash, bright steel ring |
| `sword-draw` | 1 | sword drawn from a leather scabbard, clean steel slide |
| `blade-hit` | 0.7 | blade striking leather and cloth, short dull impact |
| `blunt-hit` | 0.7 | heavy club impact on a padded body |
| `armor-hit` | 0.8 | weapon striking plate armour, dented metal impact |
| `punch` | 0.5 | single solid fist punch, tight and dry |
| `miss-whoosh` | 0.6 | fast weapon swing cutting only air |
| `shield` | 0.8 | wooden shield with iron rim blocking a hard blow |
| `shield-break` | 1.5 | shield splitting apart, cracking wood and bent metal |
| `body-fall` | 1 | armoured body dropping onto hard ground |
| `whip-crack` | 0.7 | single sharp whip crack outdoors |
| `impact` | 1 | huge heavy impact on stone, short and deep |
| `debris` | 2 | broken stone and wood falling and settling |
| `glass-break` | 1.5 | large glass pane shattering onto stone |

**Movement and objects**

| Cue | Seconds | Prompt |
| --- | ---: | --- |
| `footsteps` | 2.5 | four calm boot steps on packed earth |
| `footsteps-stone` | 2.5 | four boot steps on stone floor, light echo |
| `footsteps-water` | 2.5 | four boot steps through shallow water |
| `footsteps-snow` | 2.5 | four boot steps crunching through deep snow |
| `horse` | 2.5 | horse snorting then trotting a few steps on dirt |
| `chain-rattle` | 1.5 | heavy iron chain dragged and shaken once |
| `rope-bridge` | 2.5 | rope bridge swaying, taut ropes and wooden planks creaking |
| `gear-clank` | 1.2 | large iron gear turning one notch with a heavy clank |
| `trap` | 1 | hidden mechanical trap snapping shut, spring and metal |
| `coin` | 0.8 | a few gold coins dropped onto a wooden table |
| `item-pickup` | 0.8 | small object lifted, cloth rustle and soft bright glint |
| `page-turn` | 0.8 | single old parchment page turned slowly |
| `quill-write` | 2 | quill pen scratching a short line on parchment |
| `potion-drink` | 1.5 | cork pulled, two quick gulps, glass set down |
| `bell` | 3 | single large church bell strike, natural decay |
| `gong` | 4 | single deep bronze gong strike, slow bloom |
| `clock-tick` | 3 | antique clock ticking evenly, close |
| `crowd-gasp` | 1.5 | theatre audience gasping together once |
| `applause` | 4 | warm theatre applause rising and easing |

**Weather, fire and earth**

| Cue | Seconds | Prompt |
| --- | ---: | --- |
| `thunder` | 4 | single thunderclap, sharp opening, long rolling tail |
| `wind-gust` | 2 | one strong gust of wind passing |
| `splash` | 1.2 | heavy object falling into deep water |
| `water-drip` | 1.5 | two water drips in a stone cave |
| `fire-burst` | 1.5 | sudden burst of flame, roaring whoosh |
| `torch-ignite` | 1.2 | torch catching fire, soft whump then crackle |
| `ice-crack` | 1.5 | thick lake ice cracking sharply, crack racing away |
| `lava-bubble` | 2 | thick lava bubbling and popping slowly |
| `steam-hiss` | 1.5 | pressurised steam venting hard from a valve |
| `rockslide` | 3 | rocks tumbling down a slope, starting immediately |
| `boulder-roll` | 3 | huge boulder rolling over stone, heavy grinding |
| `tree-fall` | 3 | tall tree cracking, falling and hitting the ground |
| `branch-snap` | 0.6 | dry branch snapping underfoot |
| `bush-rustle` | 1.2 | something moving quickly through a bush |

**Creatures**

| Cue | Seconds | Prompt |
| --- | ---: | --- |
| `creature-roar` | 2.5 | huge fantasy beast roaring, deep chest and ragged throat |
| `monster-growl` | 2 | large unseen predator growling low and close |
| `wolf-howl` | 3 | single wolf howling across a cold valley |
| `bat-swarm` | 2 | swarm of bats bursting past, leathery wings and squeaks |
| `wings-flap` | 1.5 | three heavy beats of enormous leathery wings |
| `hiss` | 1.2 | large snake hissing in warning |
| `bones-rattle` | 1.5 | dry bones rattling and clicking together |
| `whisper` | 2 | breathy ghostly whispering texture, words blurred |
| `distant-scream` | 2 | single frightened scream far away down stone halls |
| `breathing-heavy` | 3 | frightened heavy breathing, close and shaky |

**Magic**

| Cue | Seconds | Prompt |
| --- | ---: | --- |
| `magic` | 1.5 | quick sparkling magical cast, airy whoosh and glassy glints |
| `spell-charge` | 2 | magical energy gathering, rising hum and tightening shimmer |
| `spell-fail` | 1.5 | spell fizzling out, sputter, dull pop and falling sparkle |
| `magic-fire` | 1.5 | fire spell launched, ignition and roaring streak |
| `magic-ice` | 1.5 | ice spell, fast freezing crackle and crystalline snap |
| `magic-lightning` | 1.2 | lightning spell, violent electric zap and crackle |
| `magic-poison` | 1.5 | poison spell, wet bubbling hiss and sour gas |
| `magic-holy` | 2 | holy spell, warm radiant swell with clear bell overtones |
| `magic-dark` | 2 | dark spell, reversed whoosh into a hollow low pulse |
| `magic-earth` | 2 | earth spell, stone grinding upward and locking into place |
| `heal` | 2 | gentle healing magic, soft rising chimes and warm breath |
| `summon` | 2.5 | creature summoned, swirling low vortex ending in a heavy arrival |
| `portal` | 2.5 | magical portal opening, tearing air and deep swirling hum |
| `invisibility` | 1.2 | soft shimmer folding inward and vanishing |
| `barrier-up` | 1.5 | energy barrier snapping into place, rising hum and glassy lock |

---

## Environmental ambience — `public/music/AMBIENCE/`

Beds play under the music and are independent of BGM and SFX. Put **one flat
file per bed** directly in the folder. The basename is the name the engine
looks up, and numbered variants such as `rain2.mp3` are ignored:

```text
public/music/AMBIENCE/
  rain.mp3
  forest.mp3
  tavern.mp3
```

MP3 is preferred (ogg / m4a / wav also work). The DM picks up to two beds, or
`none` for deliberate silence. If it names none, the TV works them out from the
scene text with the rules in `src/lib/client/ambience.ts`.

**Stand-ins.** Some beds below name a stand-in. When the DM asks for a bed that
has no file yet, its stand-in plays. Once you add the file, it takes over.
A missing bed without a stand-in is skipped.

`docs/AMBIENCE_ASSET_CHECKLIST.md` tracks what is recorded.

### Making a bed with AI

Sound-effect models make short clips. ElevenLabs Sound Effects, for example,
allowed 30 seconds and 450 characters per clip in late 2026. A single 30-second
loop becomes obvious within minutes, so join several takes into one long file.

1. Generate **12 takes of 30 seconds**. Use the bed's prompt for about half.
   For the rest, replace one detail with a phrase from its **Swap in** line.
2. Listen on speakers and throw out any take that breaks the rules below.
   Generate replacements.
3. Put the takes in an empty folder as `01.mp3`, `02.mp3` and so on, and run the
   script below. It levels every take, crossfades them and hides the loop point.
4. Copy the result to `public/music/AMBIENCE/<name>.mp3`.
5. **Delete the bed's row in `AMBIENCE_LEVELS`** in
   `src/lib/client/sfxLevels.ts`, if it has one. Those numbers correct the old
   recording, and would make the new one far too loud or quiet.
6. Refresh the browser and listen in the Audio tab of `/?debug=1`. Tick the bed
   off in the checklist.

Twelve takes give about 5:24. That matters: the engine starts files longer than
five minutes at a random point, so a place sounds different on each visit.
For a quick draft, one 30-second take made with the tool's loop setting works.

```powershell
# Set these two, then run the whole block.
$takes = "C:\audio\rain-takes"
$out   = "C:\audio\rain.mp3"

$files  = @(Get-ChildItem $takes -File | Where-Object Extension -in ".mp3", ".wav", ".ogg", ".m4a" | Sort-Object Name)
$inputs = @(); $f = ""; $culture = [Globalization.CultureInfo]::InvariantCulture
for ($i = 0; $i -lt $files.Count; $i++) {
  $log  = (& ffmpeg -hide_banner -nostats -i $files[$i].FullName -af ebur128 -f null - 2>&1 | Out-String)
  $lufs = [double]::Parse(@([regex]::Matches($log, "I:\s+(-?[\d.]+) LUFS"))[-1].Groups[1].Value, $culture)
  $gain = (-19 - $lufs).ToString("0.0", $culture)
  $inputs += "-i", $files[$i].FullName
  $f += "[$i`:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${gain}dB[a$i];"
}
$last = "a0"
for ($i = 1; $i -lt $files.Count; $i++) { $f += "[$last][a$i]acrossfade=d=3:c1=qsin:c2=qsin[x$i];"; $last = "x$i" }
$f += "[$last]asplit[p][q];[p]atrim=start=3,asetpts=PTS-STARTPTS[body];[q]atrim=end=3[head];"
$f += "[body][head]acrossfade=d=3:c1=qsin:c2=qsin,alimiter=limit=0.8:level=false[out]"
& ffmpeg -hide_banner -loglevel error -y @inputs -filter_complex $f -map "[out]" -c:a libmp3lame -q:a 2 $out
```

### What makes a keepable take

- One place, one steady level, from the first second to the last
- Small events spread out and different in every take. A loud owl at the same
  second of every loop is worse than no owl
- Voices blurred into a murmur, with no words you can pick out
- No music, melody, hum that sounds like a chord, or chanting
- No story events: gunfights, screams, close explosions, sirens
- No fade-in, fade-out, silence or sudden cut
- Recorded **dry and open**. The engine adds the muffling and the room, so a
  bed that already echoes turns to mush

### Pairing beds

Two beds play at most. Choose one **place** and one **weather or detail**, and
avoid two that fill the same space: `rain` + `ocean` becomes plain hiss, and
`swamp` + `insects` becomes a wall of bugs because most swamps carry insects.

| Genre | Home | Danger | Rest | Travel |
| --- | --- | --- | --- | --- |
| fantasy | `village` + `birds` | `dungeon` | `tavern` + `fire` | `forest` + `wind` |
| scifi | `spaceship` | `alien-world` + `wind` | `laboratory` + `ventilation` | `spaceship` + `machinery` |
| horror | `mansion` + `wind` | `graveyard` + `supernatural` | `rain-indoors` | `car` + `rain` |
| noir | `office` + `rain-indoors` | `harbor` + `rain` | `cafe` | `car` + `rain` |
| modern | `city` + `traffic` | `command-center` | `cafe` | `aircraft` |
| western | `western-town` | `mine` | `camp` + `insects` | `desert` + `wind` |
| postapoc | `bunker` | `wasteland` + `wind` | `camp` | `wasteland` |
| cyberpunk | `neon-street` | `server-room` + `electrical` | `rain-indoors` | `train` + `electrical` |
| steampunk | `clockwork` | `industrial` + `machinery` | `cafe` | `airship` |
| gothic | `mansion` | `graveyard` + `wind` | `library` + `fire` | `train` + `storm` |
| urbanfantasy | `city` + `rain` | `sewer` + `supernatural` | `cafe` | `rooftop` |
| spaceopera | `spaceship` | `derelict` | `market` | `spaceship` |
| pirate | `harbor` | `ship-deck` + `storm` | `tavern` | `ship-deck` + `wind` |
| cozy | `kitchen` | `forest` + `rain` | `farm` + `birds` | `meadow` |
| eastasian | `garden` + `birds` | `temple` + `wind` | `garden` | `mountain` |
| superhero | `city` | `rooftop` + `wind` | `command-center` | `aircraft` |
| pulp | `market` | `ruins` + `supernatural` | `camp` + `jungle` | `aircraft` + `wind` |

### Acoustic modifiers (not separate files)

Acoustic modifiers change the same files at playback, so a "distant" or
"muffled" copy is unnecessary. `muffled`, `distant` and `underwater` apply
low-pass filtering; `indoors`, `small-room`, `large-hall` and `cave` add larger
and larger rooms. `outdoors` leaves the source dry.

`rain-indoors` is still its own bed: drumming on a roof is a different sound
from muffled rain.

### Suggested recording order

1. Known to the game with neither a file nor a stand-in: `insects`, `birds`,
   `crowd`, `traffic`, `train`, `harbor`, `temple`, `library`, `cafe`,
   `ventilation`, `electrical`, `office`, `hospital`
2. New places that come up often: `night`, `camp`, `market`, `rain-indoors`,
   `ruins`, `ship-deck`, `mansion`, `graveyard`, `mountain`, `neon-street`
3. The remaining new places
4. Better versions of the beds you already have, weakest first

## The ambience prompts

Each prompt is complete: paste it as it is. All of them fit in 450 characters.
**Swap in** lists details to trade for one in the prompt on later takes. Sound-effect
tools have no Exclude field, so "no music, no speech" stays in the text.

### Weather and sky

**`AMBIENCE/storm.mp3`**

> Heavy thunderstorm heard from open ground, dense rain, strong wind surging slowly, deep thunder rolling far away every fifteen seconds or so. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: thunder rolling left to right; a heavier rain surge; wind dropping for a moment.

**`AMBIENCE/rain.mp3`**

> Steady medium rain on leaves, earth and stone, fine droplets close by, a soft wash further off, constant intensity. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: water trickling from a gutter; rain on broad leaves; a slightly finer drizzle.

**`AMBIENCE/rain-indoors.mp3`** — stand-in: `rain`

> Rain heard from inside a quiet room, soft drumming on roof tiles, droplets running down window glass, muted wind outside. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a slow drip from the eaves; a gust pressing the window; rain easing slightly.

**`AMBIENCE/wind.mp3`**

> Open-country wind, low steady breath with slow gentle gusts, faint dry grass moving nearby, airy and natural. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a longer gust; a hollow lull; light rustling of dry leaves.

**`AMBIENCE/snow.mp3`**

> Muted winter landscape, soft cold wind over deep snow, faint grains of ice blowing across the surface, hushed and wide. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a branch shedding snow far off; a finer icy hiss; near stillness.

**`AMBIENCE/night.mp3`** — stand-in: `forest`

> Calm rural night, soft crickets at a distance, light breeze in grass, one owl very far away, spacious dark air. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a fox far off; crickets thinning; breeze through a hedge.

### Water

**`AMBIENCE/ocean.mp3`**

> Medium waves rolling onto a sandy beach, slow regular wash and retreat, fizzing foam, deep surf further out. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a larger set of waves; pebbles dragging back; distant surf only.

**`AMBIENCE/water.mp3`**

> Clear river flowing over stones, bright close trickle, fuller current in the middle distance, steady movement. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: water curling round a log; a small side stream; a deeper pool.

**`AMBIENCE/underwater.mp3`**

> Submerged deep-water ambience, low pressure rumble, slow muffled currents, small bubble streams rising now and then. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: hull-like groan far away; a denser bubble trail; a slow current sweep.

**`AMBIENCE/harbor.mp3`**

> Sheltered harbour, small waves slapping wooden pilings, ropes creaking, rigging tapping masts, a few distant gulls. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a chain shifting; a distant bell buoy; cargo rolled along a far quay.

**`AMBIENCE/ship-deck.mp3`** — stand-in: `ocean`

> Wooden sailing ship under way, hull timbers creaking slowly, bow cutting through swell, canvas and rigging working in steady wind. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a block knocking the mast; spray over the rail; a longer timber groan.

**`AMBIENCE/sewer.mp3`** — stand-in: `water`

> Large brick storm drain, shallow water flowing, drips echoing at different distances, low rumble from the street above. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a rat splash; a pipe gurgle; heavier drips.

### Wild places

**`AMBIENCE/forest.mp3`**

> Temperate woodland by day, leaves moving in light wind, scattered small birds far off, occasional twig and insect detail. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a woodpecker far away; a stronger leaf gust; small animal in dry leaves.

**`AMBIENCE/jungle.mp3`** — stand-in: `forest`

> Dense tropical rainforest, layered insects, exotic birds calling at varied distances, dripping broad leaves, humid close air. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: monkeys far off; a short leaf-drip shower; a different bird chorus.

**`AMBIENCE/meadow.mp3`** — stand-in: `forest`

> Sunny open meadow, soft breeze through long grass, skylarks high above, bees passing gently, distant sheep. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a bumblebee close by; breeze in a lone tree; a far cowbell.

**`AMBIENCE/mountain.mp3`** — stand-in: `wind`

> High mountain pass, thin cold wind across bare rock, loose gravel shifting faintly, huge empty valley air. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: an eagle very far away; a gust through a gap; small stones trickling.

**`AMBIENCE/swamp.mp3`**

> Wet marsh at dusk, still water with slow bubbles, scattered frogs, reeds brushing together, sparse light insects. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a heavy frog close by; something sliding into water; mud popping.

**`AMBIENCE/desert.mp3`**

> Vast dry desert, low warm wind, fine sand hissing over dunes, dry brush ticking, long open spaces. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a finer sand hiss; wind deepening; a dry seed pod rattling.

**`AMBIENCE/insects.mp3`**

> Warm night insects, even cricket chorus with soft cicada shimmer, gentle and spacious, breeze behind. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: the chorus thinning; one nearer cricket; katydids in slow rhythm.

**`AMBIENCE/birds.mp3`**

> Light morning birdsong, several small species at mixed distances, soft leafy air, relaxed spacing between calls. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a wood pigeon; a wren phrase; wings through a hedge.

**`AMBIENCE/glacier.mp3`** — stand-in: `snow`

> Ancient glacier, slow deep ice groans, small cracks travelling far, thin meltwater beneath, cold wind above. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a longer ice moan; pebbles of ice falling; meltwater trickle.

**`AMBIENCE/volcano.mp3`** — stand-in: `fire`

> Active volcanic field, thick lava bubbling slowly, gas vents hissing, deep earth rumble, small rocks clinking as they cool. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a heavier lava belch; a steam vent rising; gravel sliding.

**`AMBIENCE/fire.mp3`**

> Steady wood fire at close range, warm low flame flutter, regular soft crackle, small embers settling. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a log shifting; a brighter burst of sparks; resin sizzling.

**`AMBIENCE/camp.mp3`** — stand-in: `fire`

> Night camp in the open, small crackling fire, canvas stirring in light breeze, crickets beyond the firelight, a horse shifting its weight. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a kettle beginning to simmer; an owl far off; a tent rope creaking.

### Underground, ruined and haunted

**`AMBIENCE/cave.mp3`**

> Large natural cave, scattered water drips with real echo, slow underground air, deep quiet stone resonance. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a cluster of drips; pebbles falling far away; a low air moan.

**`AMBIENCE/mine.mp3`** — stand-in: `cave`

> Old timbered mine tunnel, support beams creaking, grit falling, distant drips, a faint draught along the rails. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a cart wheel settling; a far pick tap; dust trickling.

**`AMBIENCE/dungeon.mp3`**

> Damp stone dungeon corridor, slow drips, a torch fluttering, iron chain moving faintly, heavy door resonance far away. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a rat along the wall; a distant latch; chain links settling.

**`AMBIENCE/ruins.mp3`** — stand-in: `wind`

> Empty stone ruins, wind passing through broken arches, dry leaves scraping flagstones, small fragments falling, wide lonely air. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a loose shutter; crows far off; sand along a wall.

**`AMBIENCE/graveyard.mp3`** — stand-in: `wind`

> Old graveyard at night, low wind through bare trees, an iron gate creaking, dry leaves over stone, one crow far away. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a rope tapping a flagpole; an owl; ivy brushing a tomb.

**`AMBIENCE/supernatural.mp3`**

> Haunted air, low unstable room rumble, soft breath-like swells, faint reversed textures, cold hollow drafts moving around the listener. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a whispering texture without words; a sudden still patch; glassy friction.

**`AMBIENCE/fey.mp3`** — stand-in: `forest`

> Enchanted glade, soft leaf movement, tiny wing flutters, delicate glassy glints at random intervals, clear water nearby. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: petals falling like paper; a burst of wings; the air seeming to inhale.

### Historical and fantasy places

**`AMBIENCE/tavern.mp3`**

> Busy medieval tavern, low murmur of many patrons with words blurred, wooden mugs, benches scraping, hearth crackling behind. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a burst of far laughter; a barrel rolled; plates stacked.

**`AMBIENCE/village.mp3`**

> Small old village by day, distant livestock, a cart on packed earth, light hammering, hens, soft outdoor voices without words. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a well bucket; a dog far off; wood being chopped.

**`AMBIENCE/market.mp3`** — stand-in: `village`

> Crowded open-air market, blurred bargaining voices, baskets and crates moved, cloth awnings flapping, coins, animals behind. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a cart squeezing through; pottery stacked; a hen flapping.

**`AMBIENCE/castle.mp3`**

> Great stone hall, broad room air, banners stirring, far footsteps, a heavy door closing somewhere, low hearth. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: armour shifting; a servant crossing far off; wind in a tall window.

**`AMBIENCE/mansion.mp3`** — stand-in: `castle`

> Large old wooden house at night, timbers settling, a mantel clock ticking softly in another room, wind in the chimney. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a stair creaking alone; a pipe knock; a curtain moving.

**`AMBIENCE/library.mp3`**

> Old library, warm quiet room tone, pages turning occasionally, a chair shifting far away, wooden shelves creaking softly. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a book returned to a shelf; a pencil writing; a trolley rolling slowly.

**`AMBIENCE/temple.mp3`**

> Vast stone temple, airy stillness, soft distant footsteps, cloth moving, candle flames fluttering, long natural resonance. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a wooden door far away; sandals crossing; a faint bronze resonance.

**`AMBIENCE/forge.mp3`** — stand-in: `fire`

> Blacksmith workshop, bellows breathing, coal fire roaring softly, regular hammer on hot iron at middle distance, tools moved. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: quenching steam; a file on metal; chain hoist moving.

**`AMBIENCE/farm.mp3`** — stand-in: `village`

> Peaceful farmyard, hens, a cow far off, straw moved underfoot, a wooden gate, light wind across fields. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: pigs grunting; a bucket set down; swallows in a barn.

**`AMBIENCE/kitchen.mp3`** — stand-in: `fire`

> Warm country kitchen, pot simmering gently, wood stove crackling, soft knife on board, a clock, quiet garden outside. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a kettle warming; dough kneaded; a drawer closed.

**`AMBIENCE/garden.mp3`** — stand-in: `water`

> Walled Japanese garden, thin stream into a stone basin, bamboo leaves in light wind, a bamboo spout knocking now and then. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a koi turning; raked gravel; a small bird bathing.

**`AMBIENCE/arena.mp3`** — stand-in: `battlefield`

> Large open arena between bouts, thousands of excited voices blurred into one mass, feet stamping on timber, flags snapping. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a wave of cheers; a rumble of stamping; the crowd hushing slightly.

**`AMBIENCE/battlefield.mp3`**

> Large battle heard from behind the lines, blurred distant shouting, impacts, deep explosions far away, wind carrying smoke and debris. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a far volley; earth falling; a horn very far off.

**`AMBIENCE/western-town.mp3`**

> Dusty frontier street, dry wind, a horse shifting at a rail, spurs and boardwalk steps far away, a sign swinging. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a wagon passing; saloon doors far off; a windmill creaking.

### Modern places

**`AMBIENCE/city.mp3`**

> General city street, soft distant traffic wash, passing footsteps, building hum, faraway horn, open daytime air. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a bus pulling away; a shop shutter; a distant siren.

**`AMBIENCE/rooftop.mp3`** — stand-in: `city`

> High rooftop at night, steady wind, city traffic far below as a soft roar, air-conditioning unit humming, cable tapping. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a helicopter far away; a siren below; a loose vent cover.

**`AMBIENCE/traffic.mp3`**

> Wide city road, continuous flow of cars passing, tyres on asphalt, engines rising and fading, steady density. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a motorbike; a heavy lorry; wet tyres.

**`AMBIENCE/crowd.mp3`**

> Large indoor public crowd, dense friendly murmur with words blurred, shuffling feet, coats and bags, even level. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a ripple of laughter; a chair moved; more footsteps.

**`AMBIENCE/office.mp3`**

> Quiet open-plan office, soft ventilation, light keyboard typing, a printer far away, chairs and low blurred voices. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a phone buzzing far off; a drawer; a coffee machine.

**`AMBIENCE/cafe.mp3`**

> Small cafe, cups and saucers, espresso machine steaming at a distance, soft blurred conversation, a door opening now and then. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: milk steaming; cutlery sorted; a chair pulled out.

**`AMBIENCE/train.mp3`**

> Inside a moving passenger carriage, steady rail rhythm, wheel rumble, light interior rattle, air rushing past windows. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a tunnel passage; a set of points; a luggage rack squeak.

**`AMBIENCE/car.mp3`** — stand-in: `city`

> Inside a car on a long night drive, low engine note, tyre hum on asphalt, light wind around the windows. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a lorry passing; wipers for a while; a rougher surface.

**`AMBIENCE/aircraft.mp3`** — stand-in: `machinery`

> Inside a propeller aircraft in level flight, twin engines droning, airframe vibrating, wind along the fuselage, loose buckles ticking. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: light turbulence; a cargo strap creaking; engines easing.

**`AMBIENCE/hospital.mp3`**

> Hospital corridor at night, soft ventilation, a monitor beeping quietly two rooms away, rubber soles, a trolley far off. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a lift arriving; curtains drawn; a distant door.

**`AMBIENCE/bunker.mp3`** — stand-in: `industrial`

> Concrete underground bunker, heavy air circulation, transformer hum, slow drip, thick door resonance, distant generator. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: lights buzzing; a pipe ticking; dust shaken loose.

**`AMBIENCE/command-center.mp3`** — stand-in: `laboratory`

> Quiet operations room, many screens and machines humming, light keyboard work, soft system chirps, blurred radio voices at low level. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a printer starting; a headset set down; a softer alert chirp.

### Industry and machines

**`AMBIENCE/industrial.mp3`**

> Large factory floor, broad mechanical activity, conveyor rumble, pneumatic hisses, metal handled far away, big reverberant room. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a pallet dropped far off; a press cycling; a forklift passing.

**`AMBIENCE/machinery.mp3`**

> Heavy machine at close range, steady motor, gears turning in rhythm, hydraulic movement, oil and metal texture. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a pump engaging; a belt slapping; a slower gear phase.

**`AMBIENCE/clockwork.mp3`** — stand-in: `machinery`

> Huge clock mechanism, many brass gears ticking at different speeds, a slow pendulum, springs tightening, wooden housing resonance. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a ratchet run; a weight descending; one large cog catching.

**`AMBIENCE/electrical.mp3`**

> Electrical substation, stable transformer hum, soft high buzz, light static crackle, occasional relay click. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a stronger buzz; a relay bank switching; hum shifting slightly.

**`AMBIENCE/server-room.mp3`** — stand-in: `laboratory`

> Server room, dense rows of cooling fans, hard drives chattering softly, power supplies humming, tiny status beeps far apart. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a drive spinning up; a cabinet door; fans stepping up.

**`AMBIENCE/ventilation.mp3`**

> Large air-duct system, smooth constant airflow, slight metal resonance, distant fan motor, even and neutral. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a duct tick; airflow softening; a damper moving.

**`AMBIENCE/laboratory.mp3`**

> Clean research laboratory, soft equipment hum, small pump cycling, liquid bubbling lightly, restrained instrument tones. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a centrifuge slowing; glassware placed; a fridge compressor.

**`AMBIENCE/airship.mp3`** — stand-in: `wind`

> Aboard an airship gondola, slow propellers thrumming, high wind across canvas, brass fittings and wooden deck creaking. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a steam valve venting; a rope tightening; the engine note easing.

### Futures and other worlds

**`AMBIENCE/spaceship.mp3`**

> Inside a working starship, deep smooth engine hum, air recycling, soft console activity, light hull vibration. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a door sliding far off; a coolant pump; a brief thruster rumble.

**`AMBIENCE/derelict.mp3`** — stand-in: `spaceship`

> Abandoned starship, failing power hum, metal hull groaning slowly, loose panel tapping, thin air leak, sparks far away. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a distant bulkhead shift; lights stuttering; something rolling once.

**`AMBIENCE/alien-world.mp3`** — stand-in: `desert`

> Strange alien wilderness, soft unfamiliar creature chirrs, warm shifting wind, bubbling plants, deep slow calls beyond the horizon. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a flock passing high up; spores popping; ground humming.

**`AMBIENCE/neon-street.mp3`** — stand-in: `city`

> Futuristic rainy megacity street, light rain, electric vehicles whirring past, neon buzz, blurred crowd, drones overhead. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a holographic sign glitching; steam from a vent; an elevated train.

**`AMBIENCE/wasteland.mp3`**

> Post-apocalyptic plain, exposed dry wind, loose sheet metal banging softly, far ruined machinery groaning, dust against wreckage. Continuous field recording, even level, wide stereo, no music, no speech.

Swap in: a chain on a post; a tarp flapping; a distant collapse.
