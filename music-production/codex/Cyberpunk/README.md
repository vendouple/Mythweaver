# Mythweaver • Cyberpunk

> Archived production notes. The old audio and listening pages have been retired. The game uses the 22 ElevenLabs tracks.

Use the [shared instrument guide](../../README.md) for the loader, diagnostic and installed library locations.

Open [Listen.html](Listen.html) from this folder or open [Cyberpunk.m3u8](Cyberpunk.m3u8) in a local player. Both point to the game files. The page uses the current filter for next, previous and automatic advance.

## Music

The 60 stereo masters live in `public/music/BGM/<context>/cyberpunk/`. The filename prefix identifies the corresponding brief in [SOUND_DESIGN.md](../../docs/SOUND_DESIGN.md). Gallery order follows the guide. The host shuffles three tracks per context and handles crossfades. Refresh a running host to load the updated manifest.

[book.txt](book.txt) contains the individual lead phrases, harmonic choices, instrumentation and rhythm patterns. Each row supplies one cue. The theme notation uses scale degrees 1–7, xyz for the three steps below 1, capital letters above 7, dots for rests and dashes for holds. The two phrases develop across the arrangements in `score.py`. Room Minus One uses D minor as its tonal center. Corporate Sunset moves from E minor into E major. Canopy Protocol uses D Lydian.

The [MIDI sketches](midi/) contain the main note parts for editing. They omit the mix, synthesis, sound effects and separately rendered sample layers. Guitar, sax, koto and similar parts are synth interpretations. Selected parts use BBC Symphony Orchestra Discover and Micah’s Choir through Splice INSTRUMENT.

## Local production files

The finished MP3s play without production dependencies. On the original Windows workstation the offline build uses g++, FFmpeg, Python with NumPy, SciPy and Mido, plus Python 3.11 with Pedalboard and Mido for VST3 rendering. The sample pass depends on the local Dreadnought host scripts, saved plugin settings and installed libraries. The local build folder is disposable.

1. From this folder, create `build` and `midi` if absent. The bounce script compiles `city.cpp` automatically when necessary.
2. Run `score.py` to write the event lists, catalog and MIDI, then `bounce.py` to synthesize stereo parts.
3. Run `layers.py 0` for the BBC sections and `layers.py 2` for the choir using the VST environment.
4. Run `master.py` for the stereo mixes in `build`. Use the catalog order to match render numbers 01–60 to game filenames. This step leaves the live files untouched.
5. After updating the game files, run `audit.py` and `listen.py` to verify the MP3s and refresh the listening page and playlist.
