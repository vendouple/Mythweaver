# Mythweaver: Cyberpunk (Claude)

> Archived production notes. The old audio and listening pages have been retired. The game uses the 22 ElevenLabs tracks.

Use the [shared instrument guide](../../README.md) for the loader, diagnostic and installed library locations.

An alternative Cyberpunk soundtrack for A/B comparison. It is written from scratch from `docs/SOUND_DESIGN.md`. One of 60 planned tracks is finished: **Boss 1, "The Name It Gave Itself"**.

Open `Listen.html` in a browser, or `Cyberpunk.m3u8` in a music player.

## What is here

| Path | Contents |
| --- | --- |
| `audio/<context>/NN-name.mp3` | The finished track, 320 kbps stereo |
| `audio/masters/<context>/` | 24-bit FLAC master |
| `audio/stems/<context>/<track>/` | Ten mix groups as 24-bit FLAC, taken before mastering and lowered by 9 dB. Played together they give the unmastered mix |
| `midi/` | The score with tempo map, section markers and dynamics (CC1). Import it into any DAW |
| `source/lib/` | Plug-in host, DSP kernel (C++), effects, player template |
| `source/<track>/` | `score.py` (the composition), `orch.py` (sampled parts), `synth.py` (electronics), `mix.py` (mix and master), check scripts, `track.json` |
| `catalog.json` | Every finished track with its measurements. The player and playlist are generated from it |

## Boss 1

120 bpm, F minor. The brief is a megacorp AI whose face forms across every screen.

- **The name:** F, A-flat, G, then C, D-flat, B natural. It stops on the tritone. The brass, digital choir, lead synth and bass riff all carry it.
- **The harmony:** F minor slides to E major and back. The two chords share one note, and everything else sinks a semitone.
- **The human theme:** cellos in D-flat major. Its last note, A-flat, becomes the G-sharp of the machine's E major chord.
- **The ending:** at bar 97 the name finally goes from B to C. The coda takes that back.

## Rebuild

    python source/build.py boss-01            # render, mix, master, export
    python source/build.py boss-01 --export   # export only
    python source/build.py --index            # rewrite the player and playlist

This needs the BBC Symphony Orchestra Discover and Splice INSTRUMENT plug-ins with the LABS packs named in `track.json`, Python 3.14 with NumPy and SciPy, Python 3.11 with Pedalboard and Mido, FFmpeg and g++. The paths are at the top of `source/build.py` and `../../shared/instruments.py`. Set `CC_WORK` to choose the folder for several GB of work files.

To add a track, make `source/<id>/` with the same files and a `track.json`, then run the build.
