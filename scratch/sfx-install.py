"""Copy the picked effects from scratch/sfx-generated into public/music/SFX,
setting each file's peak to a target level so cues sit together in the mix.

  python scratch/sfx-install.py          # dry run: show the gain per file
  python scratch/sfx-install.py apply    # write the files

Existing files in public/music/SFX are never overwritten.
"""
import json
import os
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "scratch", "sfx-generated")
DST = os.path.join(ROOT, "public", "music", "SFX")

UI = {"player-leave", "your-turn", "timer-warning", "error", "menu-open", "menu-close",
      "notification", "reconnect", "code-beep", "code-success", "code-denied",
      "item-pickup", "discovery"}
SOFT = {"whisper", "wet-tires", "last-ember", "page-turn", "breathing-heavy", "bush-rustle",
        "clock-tick", "quill-write", "paper-lantern", "cat-purr", "water-drip", "d20-edge-03",
        "glacier-song", "star-pin", "constellation-link", "gold-trace", "gold-retract"}
TARGET = {"ui": -10.0, "soft": -6.0, "full": -1.0}
MAX_BOOST = 15.0


def peak(path):
    out = subprocess.run(["ffmpeg", "-hide_banner", "-i", path, "-af", "volumedetect", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    return float(out.split("max_volume:")[1].split("dB")[0])


def main():
    apply = len(sys.argv) > 1 and sys.argv[1] == "apply"
    items = json.load(open(os.path.join(SRC, "prompts.json"), encoding="utf-8"))
    report = []
    for it in items:
        name = it["name"]
        src = os.path.join(SRC, name + ".mp3")
        dst = os.path.join(DST, name + ".mp3")
        if os.path.exists(dst):
            report.append((name, "exists, skipped", 0, 0))
            continue
        group = "ui" if name in UI else "soft" if name in SOFT else "full"
        p = peak(src)
        gain = min(TARGET[group] - p, MAX_BOOST)
        report.append((name, group, round(p, 1), round(gain, 1)))
        if apply:
            subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", src,
                            "-af", f"volume={gain:.2f}dB", "-map_metadata", "-1",
                            "-c:a", "libmp3lame", "-q:a", "2", dst], check=True)
    for r in report:
        print(*r)
    capped = [r[0] for r in report if r[3] == MAX_BOOST]
    print(f"{len(report)} files, {'written' if apply else 'dry run'}; boost capped at +{MAX_BOOST} dB for: {capped or 'none'}")


if __name__ == "__main__":
    main()
