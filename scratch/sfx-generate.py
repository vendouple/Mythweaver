"""Generate every unchecked one-shot in docs/SFX_ASSET_CHECKLIST.md through
Pollinations (elevenlabs/eleven-text-to-sound-v3).

Usage:
  POLLINATIONS_KEY=sk_... python scratch/sfx-generate.py plan      # write prompts.json, no API calls
  POLLINATIONS_KEY=sk_... python scratch/sfx-generate.py run [N]   # generate missing files, N workers
Output: scratch/sfx-generated/<name>.mp3 plus prompts.json and results.json.
Re-running skips files that already exist; delete a file to regenerate it.
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHECKLIST = os.path.join(ROOT, "docs", "SFX_ASSET_CHECKLIST.md")
OUT = os.path.join(ROOT, "scratch", "sfx-generated")
MODEL = "elevenlabs/eleven-text-to-sound-v3"
URL = "https://gen.pollinations.ai/v1/audio/speech"
MIN_SECONDS = 0.5

# Lengths for registered cues whose checklist line gives none.
DEFAULT_SECONDS = {
    "door-creak": 2, "door-open": 1.5, "door-close": 1.2, "knock": 1.5,
    "airlock-open": 2, "airlock-close": 2, "code-beep": 0.5, "code-success": 1,
    "code-denied": 1, "alarm": 3, "siren": 3, "radio-static": 1.5,
    "power-up": 2.5, "power-down": 2.5, "explosion": 3, "gunshot": 1,
    "laser": 0.8, "impact": 1, "glass-break": 1.5, "sword": 1, "arrow": 1.2,
    "shield": 0.8, "footsteps": 3, "horse": 2.5, "creature-roar": 2.5,
    "whisper": 3, "thunder": 4, "fire-burst": 1.5, "splash": 1.2,
    "wind-gust": 1.5, "magic": 1.5, "spell-fail": 1.5, "heal": 2, "trap": 1,
    "coin": 1, "item-pickup": 0.8, "discovery": 1.5, "quest-complete": 2,
    "level-up": 2, "spell-charge": 2, "shield-break": 1.5, "teleport": 1,
    "glitch": 1, "scan": 1.5, "radio-call": 1.2, "reload": 1, "ricochet": 0.8,
    "footsteps-stone": 2.5, "footsteps-water": 2.5, "footsteps-snow": 2.5,
    "chain-rattle": 1.5, "page-turn": 0.8, "clock-tick": 3, "crowd-gasp": 1.5,
    "applause": 4,
}
NO_VOICE = {"whisper", "crowd-gasp", "applause", "crowd-cheer", "distant-scream",
            "breathing-heavy", "creature-roar", "monster-growl", "radio-call", "radio-static"}
UI = {"player-leave", "your-turn", "timer-warning", "error", "menu-open",
      "menu-close", "notification", "reconnect", "code-beep", "code-success",
      "code-denied", "item-pickup", "level-up", "quest-complete", "discovery"}

LINE = re.compile(r"^- \[ \] `([a-z0-9-]+)\.mp3`(.*)$")
RANGE = re.compile(r"(\d+(?:\.\d+)?)\s*[–-]\s*(\d+(?:\.\d+)?)\s*s\b")
QUOTE = re.compile(r"“([^”]+)”")


def parse():
    items, section = [], ""
    for raw in open(CHECKLIST, encoding="utf-8"):
        line = raw.rstrip("\n")
        if line.startswith("#"):
            section = line.lstrip("# ").strip()
            continue
        m = LINE.match(line)
        if not m:
            continue
        name, rest = m.group(1), m.group(2)
        rng = RANGE.search(rest)
        if rng:
            seconds = float(rng.group(2))
        else:
            seconds = DEFAULT_SECONDS.get(name, 1.5)
        seconds = round(max(MIN_SECONDS, seconds), 2)
        quotes = QUOTE.findall(rest)
        # Description: the text after the dash, minus the length, search hints, bold tags and file references.
        desc = re.sub(r"^\s*—\s*", "", rest)
        desc = re.sub(r"\*\*[^*]+\*\*\.?", "", desc)
        desc = RANGE.sub("", desc)
        desc = re.sub(r"Search\s*“[^”]+”(\s*or\s*“[^”]+”)?\.?", "", desc)
        desc = QUOTE.sub("", desc)
        desc = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", desc)
        desc = desc.replace("`", "")
        desc = re.sub(r"\s+\.", ".", desc)
        desc = re.sub(r"^[\s.]+|\s+$", "", desc)
        desc = re.sub(r"\s{2,}", " ", desc)
        parts = []
        if quotes:
            parts.append(quotes[0])
        if desc:
            parts.append(desc)
        if not parts:
            parts.append(name.replace("-", " "))
        text = ". ".join(p.strip().rstrip(".") for p in parts)
        text = re.sub(r"\.{2,}", ".", text)
        wet = re.search(r"decay|distant|shimmer|swell|harmonic|resonan|echo|reverb|across canyon", text, re.I)
        if name in UI:
            style = "short clean game UI sound, subtle, no music"
        elif wet:
            style = "isolated sound effect with its natural tail, no music"
        else:
            style = "isolated sound effect, dry, no music"
        if name in NO_VOICE:
            style += ", no speech, no intelligible words"
        prompt = text + ". " + style
        items.append({"name": name, "section": section, "seconds": seconds, "prompt": prompt})
    return items


def generate(item, key):
    path = os.path.join(OUT, item["name"] + ".mp3")
    if os.path.exists(path) and os.path.getsize(path) > 1000:
        return {**item, "status": "skipped"}
    body = json.dumps({"model": MODEL, "input": item["prompt"], "duration": item["seconds"],
                       "response_format": "mp3"}).encode()
    last = ""
    for attempt in range(4):
        req = urllib.request.Request(URL, data=body, method="POST", headers={
            "Authorization": "Bearer " + key, "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                data = r.read()
                ctype = r.headers.get("Content-Type", "")
            if not ctype.startswith("audio") or len(data) < 1000:
                last = f"bad response {ctype} {data[:200]!r}"
            else:
                tmp = path + ".part"
                with open(tmp, "wb") as f:
                    f.write(data)
                os.replace(tmp, path)
                return {**item, "status": "ok", "bytes": len(data)}
        except urllib.error.HTTPError as e:
            last = f"HTTP {e.code} {e.read()[:300]!r}"
            if e.code in (400, 401, 402, 403):
                break
        except Exception as e:  # network hiccup
            last = repr(e)
        time.sleep(3 * (attempt + 1))
    return {**item, "status": "failed", "error": last}


def run_spec(spec_file, workers):
    """Generate hand-written candidates, e.g. redo.json, into subfolders of OUT."""
    items = json.load(open(os.path.join(OUT, spec_file), encoding="utf-8"))
    for it in items:
        os.makedirs(os.path.dirname(os.path.join(OUT, it["name"])), exist_ok=True)
    key = os.environ["POLLINATIONS_KEY"]
    with ThreadPoolExecutor(workers) as pool:
        results = list(pool.map(lambda i: generate(i, key), items))
    for r in results:
        print(r["name"], r["status"], r.get("error", ""))
    print("failed:", [r["name"] for r in results if r["status"] == "failed"] or "none")


def main():
    os.makedirs(OUT, exist_ok=True)
    if len(sys.argv) > 2 and sys.argv[1] == "spec":
        return run_spec(sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 4)
    items = parse()
    with open(os.path.join(OUT, "prompts.json"), "w", encoding="utf-8") as f:
        json.dump(items, f, indent=1, ensure_ascii=False)
    total = sum(i["seconds"] for i in items)
    print(f"{len(items)} effects, {total:.1f} s of audio, about ${total * 0.002:.2f}")
    if len(sys.argv) < 2 or sys.argv[1] != "run":
        return
    key = os.environ["POLLINATIONS_KEY"]
    workers = int(sys.argv[2]) if len(sys.argv) > 2 else 4
    results = []
    with ThreadPoolExecutor(workers) as pool:
        for n, res in enumerate(pool.map(lambda i: generate(i, key), items), 1):
            results.append(res)
            print(f"[{n}/{len(items)}] {res['name']}: {res['status']} {res.get('error', '')}", flush=True)
    with open(os.path.join(OUT, "results.json"), "w", encoding="utf-8") as f:
        json.dump(results, f, indent=1, ensure_ascii=False)
    failed = [r["name"] for r in results if r["status"] == "failed"]
    print("failed:", failed or "none")


if __name__ == "__main__":
    main()
