"""Rebuild a track end to end and refresh the catalogue, player, playlist and README.
    python build.py boss-01            full rebuild (about 10 minutes)
    python build.py boss-01 --export   skip rendering; export the master already in the work folder
    python build.py --index            only rewrite Listen.html / Cyberpunk.m3u8 from catalog.json
Work files (several GB) go to %CC_WORK% (default: this project’s build folder), never into the deliverables."""
import sys, os, json, subprocess
SRC = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(SRC); os.environ.setdefault("PYTHONDONTWRITEBYTECODE", "1"); os.environ.setdefault("OMP_NUM_THREADS", "1")
WORK = os.environ.setdefault("CC_WORK", os.path.join(ROOT, "build")); os.makedirs(WORK, exist_ok=True)
KERNEL = os.environ.setdefault("CC_KERNEL", os.path.join(WORK, "kernel.dll")); GPP = os.environ.get("CC_GPP", r"D:\Dev\msys64\ucrt64\bin\g++.exe")
PY311 = os.environ.get("CC_PY311", r"C:\Users\James\AppData\Local\Programs\Python\Python311\python.exe"); PY = sys.executable; RATE = 44100
def sh(*a, **k): print(">", " ".join(map(str, a))[:150], flush=True); subprocess.run(list(map(str, a)), check=True, **k)
def encode(npy, out, *args, bits=24):
    import numpy as np; x = np.load(npy).T.astype("<f4"); p = subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(RATE), "-ac", "2", "-i", "-", *args, out], input=x.tobytes()); assert p.returncode == 0, out
def compile_kernel():
    env = dict(os.environ); env["PATH"] = os.path.dirname(GPP) + os.pathsep + env["PATH"]
    sh(GPP, "-O3", "-march=native", "-ffast-math", "-shared", "-static", "-o", KERNEL, os.path.join(SRC, "lib", "kernel.cpp"), env=env)
def render(tid):
    d = os.path.join(SRC, tid)
    sh(PY311, os.path.join(d, "orch.py"), "--all"); sh(PY, os.path.join(d, "synth.py")); sh(PY, os.path.join(d, "mix.py"))
def export(tid):
    info = json.load(open(os.path.join(SRC, tid, "track.json"), encoding="utf8")); ctx, slug = info["context"], info["file"]; sys.path.insert(0, os.path.join(SRC, "lib")); import numpy as np, dsp
    mp3 = f"audio/{ctx}/{slug}.mp3"; flac = f"audio/masters/{ctx}/{slug}.flac"; stems = f"audio/stems/{ctx}/{slug}"; mid = f"midi/{ctx}-{slug}.mid"
    for p in (mp3, flac, mid, stems + "/x"): os.makedirs(os.path.dirname(os.path.join(ROOT, p)), exist_ok=True)
    tags = sum((["-metadata", f"{k}={v}"] for k, v in (("title", info["title"]), ("artist", "Claude"), ("album", "Mythweaver: Cyberpunk (Claude)"), ("genre", "Cyberpunk"), ("track", info["number"]), ("TBPM", info["bpm"]), ("comment", info["prompt"][:200]))), [])
    m = os.path.join(WORK, "master.npy"); encode(m, os.path.join(ROOT, flac), "-c:a", "flac", "-sample_fmt", "s32", "-bits_per_raw_sample", "24", *tags); encode(m, os.path.join(ROOT, mp3), "-c:a", "libmp3lame", "-b:a", "320k", "-id3v2_version", "3", *tags)
    for b in ("kick", "low", "bass", "drums", "brass", "strings", "choir", "synth", "fx", "space"): encode(f"{WORK}/bus_{b}.npy", os.path.join(ROOT, stems, b + ".flac"), "-af", "volume=-9dB", "-c:a", "flac", "-sample_fmt", "s32", "-bits_per_raw_sample", "24")
    sh(PY311, os.path.join(SRC, tid, "export_midi.py"), os.path.join(ROOT, mid))
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", os.path.join(ROOT, mp3), "-f", "f32le", "-"], capture_output=True).stdout; x = np.frombuffer(raw, "<f4").reshape(-1, 2).T.astype(float)   # measure the file people will hear
    info.update(id=tid, mp3=mp3, master=flac, stems=stems, midi=mid, source=f"source/{tid}", duration=round(x.shape[1] / RATE, 2), bitrate_kbps=320, sample_rate=RATE, lufs=round(float(dsp.lufs(x)[0]), 2), true_peak_dbtp=round(float(dsp.truepeak(x)), 2))
    cp = os.path.join(ROOT, "catalog.json"); cat = json.load(open(cp, encoding="utf8")) if os.path.exists(cp) else {"title": "Mythweaver: Cyberpunk", "composer": "Claude", "planned_tracks": 60, "tracks": []}
    cat["tracks"] = sorted([t for t in cat["tracks"] if t["id"] != tid] + [info], key=lambda t: (t["context_order"], t["number"])); json.dump(cat, open(cp, "w", encoding="utf8"), indent=2, ensure_ascii=False); print({k: info[k] for k in ("duration", "lufs", "true_peak_dbtp")})
def index():
    cat = json.load(open(os.path.join(ROOT, "catalog.json"), encoding="utf8")); page = open(os.path.join(SRC, "lib", "listen.template.html"), encoding="utf8").read().replace("/*CATALOG*/null", json.dumps(cat, ensure_ascii=False).replace("</", "<\\/")); open(os.path.join(ROOT, "Listen.html"), "w", encoding="utf8").write(page)
    open(os.path.join(ROOT, "Cyberpunk.m3u8"), "w", encoding="utf8", newline="\n").write("#EXTM3U\n#PLAYLIST:Mythweaver: Cyberpunk (Claude)\n" + "".join(f"#EXTINF:{round(t['duration'])},{t['title']}\n{t['mp3']}\n" for t in cat["tracks"]))
if __name__ == "__main__":
    a = sys.argv[1:]
    if a and a[0] != "--index":
        if not os.path.exists(KERNEL) or "--export" not in a: compile_kernel()
        if "--export" not in a: render(a[0])
        export(a[0])
    index()
