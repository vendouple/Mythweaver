"""Render every sampled instrument of score.py through the installed plug-ins (Python 3.11 + pedalboard).
usage: orch.py            render all parts in parallel processes
       orch.py part part  render only these (in this process)"""
import sys, os, subprocess, time, random
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [os.path.join(HERE, "..", "lib"), HERE]
W = os.environ["CC_WORK"]
# part: (kind, preset, articulation, latency s, timing sd s, transpose, source track, options)
P = {
 "horn": ("bbc", "Brass_Horns_a4", 0, .165, .008, 0, "horn", {}), "horn_sh": ("bbc", "Brass_Horns_a4", 1, .03, .008, 0, "horn", {"short": .8}), "horns": ("bbc", "Brass_Horns_a4", 1, .042, .006, 0, "horns", {}),
 "tbn": ("bbc", "Brass_Tenor_Trombones_a3", 0, .10, .008, 0, "tbn", {}), "tbn_sh": ("bbc", "Brass_Tenor_Trombones_a3", 1, .055, .008, 0, "tbn", {"short": .85}), "tbns": ("bbc", "Brass_Tenor_Trombones_a3", 1, .055, .006, 0, "tbns", {}),
 "btbn": ("bbc", "Brass_Bass_Trombones_a2", 0, .14, .008, 0, "btbn", {}), "btbn_sh": ("bbc", "Brass_Bass_Trombones_a2", 1, .06, .008, 0, "btbn", {"short": .9}), "btbns": ("bbc", "Brass_Bass_Trombones_a2", 1, .10, .006, 0, "btbns", {}),
 "tuba": ("bbc", "Brass_Tuba", 0, .075, .008, 0, "tuba", {}), "tpt": ("bbc", "Brass_Trumpets_a3", 0, .165, .007, 0, "tpt", {}), "tpt_sh": ("bbc", "Brass_Trumpets_a3", 1, .03, .007, 0, "tpt", {"short": .8}), "tpts": ("bbc", "Brass_Trumpets_a3", 1, .03, .006, 0, "tpts", {}),
 "vln1": ("bbc", "Strings_Violins_1", 0, .27, .010, 0, "vln1", {}), "vln1_sh": ("bbc", "Strings_Violins_1", 1, .06, .010, 0, "vln1", {"short": .75}), "vln2": ("bbc", "Strings_Violins_2", 0, .27, .010, 0, "vln2", {}), "vln2_sh": ("bbc", "Strings_Violins_2", 1, .06, .010, 0, "vln2", {"short": .75}),
 "vln1t": ("bbc", "Strings_Violins_1", 3, .12, .010, 0, "vln1t", {}), "vln2t": ("bbc", "Strings_Violins_2", 3, .12, .010, 0, "vln2t", {}), "vlat": ("bbc", "Strings_Violas", 3, .12, .010, 0, "vlat", {}), "vct": ("bbc", "Strings_Celli", 3, .09, .010, 0, "vct", {}),
 "vln2s": ("bbc", "Strings_Violins_2", 1, .06, .007, 0, "vln2s", {}), "vlas": ("bbc", "Strings_Violas", 1, .07, .007, 0, "vlas", {}), "vcs": ("bbc", "Strings_Celli", 1, .075, .007, 0, "vcs", {}),
 "vla": ("bbc", "Strings_Violas", 0, .28, .010, 0, "vla", {}), "vc": ("bbc", "Strings_Celli", 0, .16, .010, 0, "vc", {}), "vcsolo": ("bbc", "Strings_Celli", 0, .31, .014, 0, "vcsolo", {}), "cb": ("bbc", "Strings_Basses", 0, .26, .009, 0, "cb", {}),
 "timp": ("bbc", "Percussion_Percussion", 0, .018, .006, 12, "timp", {}), "perc": ("bbc", "Percussion_Percussion", 1, .004, .0, 0, "perc", {}), "tub": ("bbc", "Percussion_Tuned_Percussion", 0, .045, .004, 0, "tub", {}), "piano": ("bbc", "Piano", 0, .022, .005, 0, "piano", {}),
 "ahh": ("spl", "Sustain Ahhs Looped", 0, .055, .012, 0, "ahh", {}), "choir": ("spl", "Choir", 0, .06, .012, 0, "ahh", {}), "ooh": ("spl", "Sustain Oohs Looped", 0, .06, .012, 0, "ooh", {}), "uhh": ("spl", "Sustain Uhs Looped", 0, .08, .012, 0, "uhh", {}), "stabch": ("spl", "Sustain Ahhs Looped", 0, .045, .006, 0, "stabch", {}),
 "dch_v": ("spl", "Sustain Ahhs Looped", 0, .07, .004, 0, "dchoir", {"wrap": 76}), "souls": ("spl", "Warp Souls", 0, .3, .01, 0, "souls", {}), "fract": ("spl", "Warp Fracture", 0, .3, .01, 0, "fract", {}), "lament": ("spl", "Warp Laments", 0, .08, .01, 0, "lament", {}),
 "kit75": ("spl", "Vintage Drums 1975 Kit", 0, .003, .003, 0, "kit75", {}), "kitan": ("spl", "Vintage Drums Animal Kit", 0, .003, .003, 0, "kitan", {}),
}
def derive(TR, FX, B):
    """sample triggers for the hybrid drums and cinematic percussion"""
    if "kit75" in TR: return
    k75 = TR.setdefault("kit75", []); kan = TR.setdefault("kitan", []); pc = TR.setdefault("perc", [])
    for a, d, p, v in TR["snare"]: k75.append((a, .3, 38, v)); kan.append((a, .3, 38, v * .9))
    for a, d, p, v in TR["clap"]: kan.append((a, .3, 39 if v > 95 else 37, v * .6))
    for a, d, p, v in TR["tom"]: kan.append((a, .5, {41: 41, 43: 41, 45: 43}[p], v)); k75.append((a, .5, {41: 41, 43: 43, 45: 45}[p], v * .9))
    for a, d, p, v in TR["hat"]: k75.append((a, .15, 42, v * .8))
    for a, d, p, v in TR["ohat"]: k75.append((a, .3, 46, v * .8))
    for a, d, p, v in TR["ride"]: kan.append((a, .4, 51, v * .8))
    for a, d, p, v in TR["anvil"]: pc.append((a, .4, 57 if v > 80 else 60, v))
    for a, d, p, v in TR["sheet"]: pc.append((a, .5, 67, v))
    for k, b, o in FX:
        if k == "impact": pc.append((b, 2, 48, min(127, 95 * o.get("gain", 1)))); pc.append((b, 4, 59, min(127, 90 * o.get("gain", 1))))
        if k == "crash": pc.append((b, 3, 71, min(127, 105 * o.get("gain", 1))))
def part(name):
    import host, numpy as np; from score import TR, CC, T, LEN, FX, B
    derive(TR, FX, B); kind, preset, art, lat, sd, tp, src, o = P[name]; rnd = random.Random(name); PRE = 1.0
    ns = sorted(TR[src]); ev = []; walk = 0
    onset = {}
    for a, d, p, v in ns:
        walk = .85 * walk + rnd.gauss(0, sd * .45); q = p + tp
        if o.get("wrap"):
            while q > o["wrap"]: q -= 12
        t = T(a) + walk + rnd.gauss(0, sd * .7); e = T(a + d) + rnd.gauss(0, sd)
        if o.get("short"): v = v * o["short"]; e = t + min(.25, T(a + d) - T(a))
        ev.append([PRE + t - lat, max(PRE + t - lat + .05, PRE + e - lat * .5), q, v + rnd.gauss(0, 2.5)])
    byp = {}
    for e in sorted(ev): byp.setdefault(e[2], []).append(e)
    out = []
    for q, l in byp.items():
        for i, e in enumerate(l):
            if i + 1 < len(l) and e[1] > l[i + 1][0] - .012: e[1] = max(e[0] + .02, l[i + 1][0] - .012)
            out.append((e[0], e[1] - e[0], q, e[3]))
    pts = sorted(CC.get(src, [])); mean = float(np.mean([n[3] for n in ns]))
    if o.get("short") or not pts: curve = [(0., mean)]
    else:
        g = np.arange(0, LEN, .04); val = np.interp(g, [T(a) for a, _ in pts], [v for _, v in pts]); k = np.exp(-np.arange(-4, 5) ** 2 / 6); val = np.convolve(np.pad(val, 4, "edge"), k / k.sum(), "valid"); curve = [(float(a), float(b)) for a, b in zip(g, val)]
    last = None
    for t, v in curve:
        v = int(np.clip(v, 1, 127))
        if v != last:
            out.append((bytes([0xB0, 1, v]), max(0, PRE + t - lat))); out.append((bytes([0xB0, 11, int(72 + 55 * v / 127)]), max(0, PRE + t - lat))); last = v
    p = host.load_xml(host.BBC, host.activate(host.nks(preset), art)) if kind == "bbc" else host.load_xml(host.SPL, host.splice_xml(preset))
    time.sleep(5); host.render(p, [], .3); first = min(e[0] for e in out if not isinstance(e[0], bytes))
    a = host.render(p, out, LEN + PRE + 2.5, False)[:, int(PRE * host.SR):]
    pk = float(np.abs(a).max()); np.save(os.path.join(W, "stem_" + name + ".npy"), a); print(f"{name:8s} notes {len(ns):4d} peak {20*np.log10(pk+1e-9):6.1f} dB rms {20*np.log10(np.sqrt((a**2).mean())+1e-9):6.1f}", flush=True)
if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] != "--all":
        for n in sys.argv[1:]: part(n)
    else:
        names = list(P); J = 7; groups = [names[i::J] for i in range(J)]
        ps = [subprocess.Popen([sys.executable, __file__] + g) for g in groups]; sys.exit(max(p.wait() for p in ps))
