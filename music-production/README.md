# Mythweaver music production

Start here for either composer. The game plays the MP3s in `public/music/BGM`. Both composers use the briefs in [SOUND_DESIGN.md](../docs/SOUND_DESIGN.md). Each has a separate score, mix, MIDI and listening page.

| Folder | Contents |
| --- | --- |
| [shared](shared/instruments.py) | MIDI, VST3 resolver, plugin cache, presets and offline rendering |
| [ElevenLabs player](codex/elevenlabs-cyberpunk/Listen.html) | 19 current cues, plus [three Boss tracks](codex/elevenlabs-boss-preview/) |
| [codex/Cyberpunk](codex/Cyberpunk/) and [claude/Cyberpunk](claude/Cyberpunk/) | Older composition sources and MIDI. Rendered audio was retired. |
| [codex/Dreadnought](codex/Dreadnought/) and [codex/Vesper](codex/Vesper/) | Earlier scores and audio projects |

For a blind comparison, share only tools, the brief and the installed libraries. Compose inside your own folder. Put revisions in a new version folder to preserve the comparison. Keep a new master local until it is selected for the game.

## Shared Windows host

From the repo root run these in PowerShell. The second command tests individual notes and impulses in separate processes. It leaves no audio files.

```powershell
./music-production/shared/run.ps1 -c "import instruments as i; print(i.PLUGINS)"
./music-production/shared/run.ps1 music-production/shared/check.py
```

Use the same launcher for scripts that need Mido, NumPy and Pedalboard in Python 3.11. For the original Claude build orchestrator and SciPy mastering, use the existing Python 3.14 environment. The thin host.py adapters in both projects import the same shared module. Existing BBC and Splice state files in Dreadnought are specific to the old project. Its frozen preset snapshots stay local.

The host resolves standalone binaries and Windows VST3 bundles. The portable library is at `D:\Dev\Song Development\Mythweaver` (override with MW_INSTRUMENTS). Other paths use its parent and the standard Windows VST3 directory. A DAW may require its own plugin scan. No system-wide installation is required for this Python host.

## Quick reference

```python
import instruments as i
p = i.orchestra("Brass/all-brass-SEC-normal-DXF.sfz")
events = [(bytes([176, 1, 90]), 0.0), (0.05, 0.55, 60, 95)]
stereo = i.render(p, events, 1.25, reset=False)
```

Note tuples use start seconds, duration seconds, MIDI pitch and velocity. Raw MIDI tuples use bytes and time in seconds. Output is a two-channel float32 array at 44100 Hz. Leave time for releases. The cache is per process, so use separate workers for independent parts. For expression, shape CC1 and CC11 by phrase where the patch supports them. Check the sound before a full bounce.

| Call | Use |
| --- | --- |
| `i.plugin("vital")` | Installed Vital synth |
| `i.plugin("valhalla")` or `i.plugin("surge_fx")` | Effects that take audio as input |
| `i.surge("Basses/Attacky.fxp")` | Surge XT 1.4.2. Use third_party=True for its separate third-party bank. Reuse the instance after startup |
| `i.orchestra(relative_sfz_path)` | sfizz 1.2.3 and Virtual Playing Orchestra. List maps with `i.VPO.rglob("*.sfz")`. Some are articulation or panning variants. |
| `i.sampler(wav_path, 60)` | Decent Sampler 1.49.0 with a local WAV rooted at MIDI note 60 |
| `i.load_xml(i.BBC, i.activate(i.nks("Brass_Horns_a4"), 0))` | BBC Symphony Orchestra Discover |
| `i.load_xml(i.SPL, i.splice_xml("Sustain Ahhs","1.0.2"))` | Installed Splice voice |

Keep sample libraries, activation data and plugin binaries outside the game. Render only licensed material. Preset formats can change with plugin versions. Run the diagnostic after an update. [Surge XT](https://github.com/surge-synthesizer/surge/releases/tag/v1.4.2) · [sfizz](https://sfz.tools/sfizz/downloads/) · [VPO](https://virtualplaying.com/virtual-playing-orchestra/) · [Decent Sampler](https://store.decentsamples.com/downloads/decent-sampler/versions)

## Disk use

The plugins and samples on D are needed for new renders. The game and listening pages only require the final audio. Claude uses its own build folder on D by default and honors CC_WORK. The Codex Cyberpunk build has retained WAV stems and track metadata. Keep these for remixes. Regenerate .notes with score.py and the local engine with bounce.py. The original audio checksums are in build/qc.txt. Use version control for source and maintain a separate backup of ignored audio and local presets.
