# Root Access

> Archived production notes. The old audio and listening pages have been retired. The game uses the 22 ElevenLabs tracks.

Mythweaver Cyberpunk Boss 1, independent Codex revision 3. F minor at 120 BPM. 80 bars. The original game master and the earlier orchestral cut remain separate.

The riff and percussive stabs are in grid.py. machine.py generates the drums, phase-distortion bass, sequencer and alarm hook. override.py writes the bending second lead and percussion fills. mix.py chops the Splice voice, shapes the trombone and Surge XT bass, and performs resampling, stutters and mastering. The MIDI file is a sketch of the playable rhythmic and melodic parts. The audio uses additional DSP and plugin layers.

To rebuild locally, run these commands from this folder. The scripts replace this version’s local masters and create temporary arrays under build.

~~~powershell
../../../shared/run.ps1 grid.py
py -3.14 -B machine.py
py -3.14 -B override.py
../../../shared/run.ps1 midi.py
py -3.14 -B mix.py
~~~
