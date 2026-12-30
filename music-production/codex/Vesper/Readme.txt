VESPER / Mythweaver / Gothic Boss 01
F minor, 6/8, quarter note = 138 BPM, 64 bars plus reverb tail.

Open Vesper.rpp with the nine FLAC files in the same folder. These are stereo
synthesized stems with ambience printed. Vesper.mp3 adds master saturation
and loudness processing. No third-party samples are included.

For editable notes, import Vesper.mid at the start of a new REAPER project.
Allow tempo and time signature import and expand to separate tracks.
For layering in the supplied project, mute the corresponding audio tracks.
Load your own instruments and set them to receive all MIDI channels.

Suggested replacements
Bells         Splice Bell Swarm for texture, keep the tuned attacks
Low strings   BBC Discover cellos and basses
Spiccato      BBC Discover short strings
Horns         BBC Discover French horns
Choir         LABS Choir or Micah's Choir
Violins       BBC Discover violins, sustained
Organ         Keep the rendered organ or load an organ patch
War drums     Map MIDI notes 36, 41, 45, 47 to bass drum and toms
Cymbals       Map 42, 46, 49 to closed hat, swell and crash

To rebuild the audio, run node score.cjs in a working copy with FFmpeg
on PATH. This rewrites the project, MIDI and stems and generates mix.raw.
Encode the preview with
ffmpeg -f f32le -ar 44100 -ac 2 -i mix.raw -af "loudnorm=I=-15:TP=-1.5:LRA=10" -ar 44100 -b:a 256k Vesper.mp3
