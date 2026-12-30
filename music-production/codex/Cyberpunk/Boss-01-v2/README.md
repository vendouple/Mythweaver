# One Face, a Million Eyes

> Archived production notes. The old audio and listening pages have been retired. The game uses the 22 ElevenLabs tracks.

Independent Codex alternate for Mythweaver, Cyberpunk Boss 01. Written in F minor at 120 BPM, 96 bars with a 1.5-second release. The game still uses the earlier master. Open [Listen.html](Listen.html) beside the MP3 to jump between sections.

The minor-sixth colour in the upper voice and the half-step above the tonic are the AI calling back. A low brass entrance turns into a horn melody. At 1:04 the cello answers with a slower inversion over piano. The industrial bass takes the foreground at 1:36. At 2:40 the theme returns with strings and trumpets. The last three bars leave room for the host crossfade.

## Rebuild locally

Run in this folder on the production machine. See the [shared setup](../../../README.md). These commands overwrite only this version's exports. Keep a copy before rebuilding if comparing performances, as plugin sample choices and oscillator phases can vary. The MIDI is an editing sketch with the sampled parts, accents, electronic themes and controller data. The audio includes additional synthesized drums, bass, sound design and mix automation.

~~~powershell
../../../shared/run.ps1 players.py
py -3.14 -B electronics.py
py -3.14 -B synth.py
py -3.14 -B drive.py
../../../shared/run.ps1 space.py
py -3.14 -B mix.py
py -3.14 -B export.py 2.2
py -3.14 -B finish.py
~~~

The build folder holds temporary arrays only. The shared host runs BBC Symphony Orchestra Discover, Splice INSTRUMENT, sfizz with Virtual Playing Orchestra, Surge XT and Valhalla Supermassive. The master is 44.1 kHz stereo and includes a 24-bit FLAC and a 320 kbps MP3. The validation pass decodes both in full and saves measurements and checksums.
