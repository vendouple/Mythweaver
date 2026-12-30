"""Mix and master.  stems -> buses -> master.  Every stem is first normalised to the same active loudness, so the numbers below are the balance."""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [os.path.join(HERE, "..", "lib"), HERE]
import numpy as np
from scipy import signal
from dsp import *
from score import T, B, LEN, BT, TR
W = os.environ["CC_WORK"]; N = int(LEN * SR)
def auto(*pts): return np.interp(np.arange(N) / SR, [float(T(b)) for b, _ in pts], [v for _, v in pts])
def load(n):
    a = np.load(f"{W}/{n}.npy").astype(np.float64); return np.pad(a, ((0, 0), (0, max(0, N - a.shape[1]))))[:, :N] + np.random.default_rng(1).normal(0, 1e-8, (2, N))   # noise floor keeps filters out of denormals
def active(x):
    """loudness of the busiest quarter of a stem (LUFS, 400 ms windows)"""
    k = signal.lfilter(*signal.butter(2, 45, "hp", fs=SR), x) ; k = eq(k, ("hs", 1700, 4, .7)); p = np.cumsum(np.pad((k ** 2).sum(0), (1, 0))); w = int(.4 * SR); i = np.arange(0, N - w, w // 2); L = -.691 + 10 * np.log10((p[i + w] - p[i]) / w + 1e-12); g = L[L > L.max() - 30]; return np.percentile(g, 75)
# stem: (bus, level LUFS-active, pan, width, hp, eq bands, hall send dB, plate send dB, tilt automation)
M = {
 "syn_kick": ("kick", -15.2, 0, 1, 26, [("pk", 48, -1.0, 1.1), ("pk", 92, 2.5, .9), ("pk", 260, -3, 1.0), ("pk", 3600, 2.0, .9)], None, None),
 "syn_rumble": ("low", -29, 0, 1, 34, [], None, None), "syn_sub": ("low", -21.2, 0, 1, 27, [], None, None),
 "syn_bass": ("bass", -16.6, 0, 1, 58, [("pk", 330, -2, 1.)], None, -30), "syn_reese": ("bass", -22.5, 0, 1, 70, [("pk", 300, -2.5, .8)], None, None),
 "syn_growl": ("bass", -20.5, 0, 1.2, 120, [("pk", 2600, 1, .8)], -24, -18), "syn_atmos": ("fx", -32, 0, 1.6, 300, [], None, None),
 "syn_snare": ("drums", -19.5, 0, .9, 110, [("pk", 210, 1.5, 1), ("pk", 480, -3, 1)], -22, -14), "syn_clap": ("drums", -25, 0, 1.2, 500, [], None, -14), "syn_hats": ("drums", -29.5, 0, 1.1, 5000, [("hs", 11000, -2, .7)], None, -26), "syn_metal": ("drums", -25, 0, 1.1, 250, [("pk", 2800, -2, 1), ("hs", 5500, -5, .7)], -16, -14), "syn_tom": ("drums", -20.5, 0, 1, 60, [("pk", 350, -4, .8)], -18, -16), "syn_heart": ("drums", -23, 0, 1, 30, [], -22, None),
 "stem_kit75": ("drums", -23.5, 0, 1.1, 90, [("hs", 7000, 2, .7)], -20, -16), "stem_kitan": ("drums", -25.5, 0, 1.2, 90, [], -18, -16), "stem_perc": ("drums", -25, 0, 1.2, 32, [], -12, None), "stem_timp": ("drums", -21.5, .12, 1, 45, [("pk", 140, -2, .8), ("pk", 2500, 2.5, .8)], -12, None),
 "stem_horn": ("brass", -18.3, -.22, 1, 90, [("pk", 320, -2.5, .8), ("pk", 1500, 2.5, .8), ("hs", 5000, 2, .7)], -13, None), "stem_horn_sh": ("brass", -26, -.22, 1, 120, [], -14, None), "stem_horns": ("brass", -22, -.25, 1, 90, [("pk", 1600, 3, .8)], -12, None),
 "stem_tbn": ("brass", -19.3, .16, 1, 80, [("pk", 260, -2.5, .8), ("pk", 1900, 3, .8), ("hs", 6000, 2.5, .7)], -14, None), "stem_tbn_sh": ("brass", -25, .16, 1, 110, [("pk", 2200, 2, .8)], -14, None), "stem_tbns": ("brass", -21, .2, 1, 80, [("pk", 2000, 3, .8)], -12, None),
 "stem_btbn": ("brass", -23, .28, 1, 55, [("pk", 180, -2.5, .8), ("pk", 1400, 3, .8)], -15, None), "stem_btbn_sh": ("brass", -26, .28, 1, 60, [("pk", 1700, 2, .8)], -15, None), "stem_btbns": ("brass", -22, .25, 1, 55, [("pk", 1700, 3, .8)], -13, None), "stem_tuba": ("brass", -26, .1, .9, 45, [("pk", 120, -2, .8)], -16, None),
 "stem_tpt": ("brass", -20.8, .3, 1, 180, [("pk", 900, -1.5, .9), ("pk", 2800, 1.5, .8)], -13, None), "stem_tpt_sh": ("brass", -26.5, .3, 1, 200, [], -13, None), "stem_tpts": ("brass", -24, .3, 1, 180, [], -12, None),
 "stem_vln1": ("strings", -20.8, -.4, 1, 200, [("pk", 3000, 1.5, .8), ("hs", 9000, 1.5, .7)], -12, None), "stem_vln1_sh": ("strings", -27, -.4, 1, 250, [], -13, None), "stem_vln2": ("strings", -22.8, -.12, 1, 180, [("pk", 2600, 1.5, .8)], -12, None), "stem_vln2_sh": ("strings", -29, -.12, 1, 250, [], -13, None), "stem_vln2s": ("strings", -30, -.15, 1, 250, [], -14, None),
 "stem_vln1t": ("strings", -24, -.4, 1.1, 220, [("pk", 3500, -1.5, .8)], -12, None), "stem_vln2t": ("strings", -25, -.15, 1.1, 220, [], -12, None), "stem_vlat": ("strings", -25.5, .2, 1.1, 180, [], -12, None), "stem_vct": ("strings", -25.5, .4, 1.1, 110, [], -13, None),
 "stem_vlas": ("strings", -25.5, .22, 1.1, 170, [("pk", 2400, 3, .8)], -16, None), "stem_vcs": ("strings", -24.5, .4, 1.1, 100, [("pk", 1900, 3.5, .8), ("pk", 240, -2, .9)], -17, None), "stem_vla": ("strings", -27, .2, 1.1, 150, [], -12, None), "stem_vc": ("strings", -26, .3, 1, 60, [], -13, None), "stem_vcsolo": ("strings", -20.2, .1, 1, 90, [("pk", 260, -1.5, .9), ("pk", 1300, 1.5, .8), ("pk", 3000, 1.5, .8)], -10, None), "stem_cb": ("strings", -27, .3, .8, 42, [("pk", 110, -3, .8), ("pk", 900, 3, .8)], -18, None),
 "stem_ahh": ("choir", -20.8, 0, 1.3, 180, [("pk", 420, -2, .8), ("pk", 2600, 2, .8)], -11, None), "stem_choir": ("choir", -23.2, 0, 1.5, 200, [("pk", 3200, 2, .7)], -10, None), "stem_ooh": ("choir", -26, 0, 1.4, 180, [], -10, None), "stem_uhh": ("choir", -25, 0, 1.3, 110, [("pk", 300, -2, .8)], -12, None), "stem_stabch": ("choir", -22.5, 0, 1.4, 200, [], -9, None),
 "stem_souls": ("choir", -25, 0, 1.4, 130, [], -7, None), "stem_fract": ("choir", -29, 0, 1.4, 160, [], -8, None), "stem_lament": ("choir", -27, 0, 1.3, 120, [], -8, None),
 "syn_dchoir": ("synth", -20, 0, 1.25, 180, [("pk", 500, -1.5, .8)], -15, -16), "syn_lead": ("synth", -20.8, 0, 1.15, 260, [], -18, -15), "syn_arp1": ("synth", -23.4, 0, 1.3, 170, [("pk", 420, -2, .8)], None, -16), "syn_arp2": ("synth", -26.3, 0, 1.4, 350, [], None, -15), "syn_bells": ("synth", -26, 0, 1.3, 300, [], -10, -14), "syn_spad": ("synth", -27, 0, 1.4, 170, [("pk", 380, -2.5, .8)], -16, None),
 "stem_piano": ("drums", -24, 0, 1.1, 35, [], -12, None), "stem_tub": ("synth", -27, -.1, 1.3, 200, [], -8, None), "syn_fxs": ("fx", -19.5, 0, 1.15, 28, [], -18, None)}
# performance automation: (beat, dB) added per stem / per bus
AU = {"syn_dchoir": [(0, 0), (B(9), 2), (B(13), 0), (B(71), 1.5), (B(73), 0), (B(81), -2), (B(89), -1.5), (B(97), -2.5), (B(101), 2.5)], "syn_arp1": [(0, 3), (B(12), 2), (B(13), 0), (B(29), 3), (B(36), 3), (B(37), -1), (B(73), 1.5), (B(80), 2.5), (B(81), -1.5), (B(108), -1.5)], "syn_arp2": [(0, 0), (B(31), 2), (B(36), 2), (B(37), 0), (B(73), 2), (B(81), -.5), (B(108), 0)],
      "syn_bells": [(0, 1), (B(5), 0), (B(55), -3), (B(68), -3), (B(101), -2.5)], "syn_spad": [(0, 0), (B(5), 6), (B(12), 4), (B(13), 0)], "stem_perc": [(0, 0), (B(108), 0)], "syn_lead": [(0, 0), (B(45), 0), (B(52), .5), (B(81), -1), (B(97), 0)], "stem_vcsolo": [(0, 0), (B(62), 1), (B(63), -5), (B(72), -5)], "stem_horn": [(0, 0), (B(62), 0), (B(63), -1), (B(70), -1), (B(73), 0)]}
BUS = {"brass": [(0, 0), (B(5), -1.6), (B(80), -1.4), (B(108), -1.2)], "drums": [(0, 0), (B(108), 0)], "strings": [(0, 0), (B(63), 1.5), (B(70), 1.5), (B(73), 0), (B(108), 0)], "choir": [(0, 0), (B(81), .8), (B(100), .8), (B(101), 0)], "synth": [(0, 0)], "bass": [(0, 0)], "low": [(0, 0)], "kick": [(0, 0)], "fx": [(0, 0)]}
SECT = [(0, -1.2), (B(4, 3.9), -1.2), (B(5), -2.8), (B(12), -2.2), (B(13), -2.2), (B(20), -2), (B(21), -1.5), (B(28), -1), (B(29), -2.6), (B(36), -.8), (B(37), -.8), (B(45), -1), (B(52), -.7), (B(53), -.8), (B(55), -3), (B(62), -3), (B(66), -2), (B(70), -1.5), (B(73), -2.4), (B(80), -.6), (B(81), .5), (B(88), .6), (B(89), .9), (B(92, 3.9), .7), (B(93), -.6), (B(93, 1), -3.6), (B(94), -3.8), (B(94, 3.9), -.8), (B(95), 1), (B(100), 1.1), (B(101), .8), (BT(LEN), .5)]
def channel(n):
    b, lv, pn, wd, hpf, bands, sh, sp = M[n]; x = load(n); g = lv - active(x); x = hp(x, hpf, 2) * db(g)
    if bands: x = eq(x, *bands)
    if wd != 1: x = width(x, wd)
    if pn: x = pan(x, pn)
    if n in AU: x = x * db(auto(*AU[n]))
    np.save(f"{W}/ch_{n}.npy", x.astype(np.float32)); return n, g
def main():
    import multiprocessing as mp
    bus = {b: np.zeros((2, N)) for b in ("kick", "low", "bass", "drums", "brass", "strings", "choir", "synth", "fx")}; hall = np.zeros((2, N)); plate = np.zeros((2, N)); rep = {}
    with mp.Pool(10) as pool: rep = dict(pool.imap_unordered(channel, M))
    for n, (b, lv, pn, wd, hpf, bands, sh, sp) in M.items():
        x = np.load(f"{W}/ch_{n}.npy"); bus[b] += x
        if sh is not None: hall += x * db(sh)
        if sp is not None: plate += x * db(sp)
    k = np.abs(bus["kick"][0]); kenv = np.maximum.accumulate(k[::-1])[::-1] * 0 + k
    a = np.exp(-1 / (.055 * SR)); e = signal.lfilter([1], [1, -a], np.maximum(0, np.diff(np.r_[0, signal.lfilter([1 - np.exp(-1 / (.002 * SR))], [1, -np.exp(-1 / (.002 * SR))], k)]))); e = np.clip(e / np.percentile(e[e > e.max() * .2], 60), 0, 1.15)
    duck = lambda d: db(-d * e)
    # character processing per bus
    bus["drums"] = compress(bus["drums"], -20, 3, .012, .11, 6, makeup=1.5, mix=.6)[0]; crushd = shape(bp(bus["drums"], 120, 9000), 5) * db(-19); bus["drums"] = bus["drums"] + crushd
    br = bus["brass"]; edge = shape(hp(br, 500), 5, "tube", .15) * db(-15); bus["brass"] = compress(br + edge, -18, 2.2, .025, .2, 8, makeup=1.)[0]
    ch = bus["choir"]; bus["choir"] = compress(ch + hp(shape(ch, 3), 2500) * db(-14), -20, 2, .02, .25, 8, makeup=.8)[0]
    bus["strings"] = compress(bus["strings"], -21, 1.8, .03, .25, 8, makeup=.8)[0]
    bus["bass"] = compress(bus["bass"], -17, 3, .006, .09, 5, makeup=1)[0]
    # room is ducked by the kick too, so size never blurs the grid
    big = auto((0, 1), (B(5), .75), (B(29), .9), (B(37), .7), (B(53), 1.35), (B(72), 1.3), (B(73), .8), (B(81), .85), (B(100), .9), (B(101), 1.4), (BT(LEN), 1.4))
    hl = fdn(hp(hall * big, 170), 1.55, 3.3, 1.5, 3800, 9, .034); hl = eq(hp(hl, 190), ("pk", 420, -2.5, .8), ("hs", 7500, -3, .7)); pl = eq(hp(fdn(plate, .8, 1.5, .9, 5200, 5, .012), 260), ("pk", 500, -2, .8))
    # carve: the melody pushes the wallpaper back between 500 Hz and 3 kHz
    key = bus["brass"] + .7 * bus["strings"] + .5 * bus["choir"]; _, cg = compress(bus["synth"], -27, 1.7, .03, .3, 10, key=bp(key, 450, 3200)); mid = bp(bus["synth"], 420, 3400, 1); bus["synth"] = bus["synth"] - mid * (1 - cg) * .6
    out = {"kick": bus["kick"], "low": bus["low"] * duck(11), "bass": bus["bass"] * duck(6.5), "drums": bus["drums"], "brass": bus["brass"] * duck(1.6), "strings": bus["strings"] * duck(2.), "choir": bus["choir"] * duck(2.6), "synth": bus["synth"] * duck(3.8), "fx": bus["fx"] * duck(2.), "space": (hl + pl) * duck(3.5)}
    sec = db(auto(*SECT)); mix = np.zeros((2, N))
    for b in out:
        out[b] = out[b] * sec * (db(auto(*BUS[b])) if b in BUS else 1); mix += out[b]
    # ---- master
    TGT = float(os.environ.get("CC_LUFS", -12.6)); mix = hp(mix, 24, 2); mix = monolow(mix, 125)
    mix = eq(mix, *MEQ); pre = lufs(mix)[0]; mix *= db(-16 - pre); mix, cg = compress(mix, -15, 1.7, .03, .18, 8);
    warm = shape(mix, 1.15) / 1.15; mix = .5 * mix + .5 * warm; g = 0
    fade = np.ones(N); f = int(.9 * SR); fade[-f:] = np.cos(np.linspace(0, np.pi / 2, f)) ** 1.2
    for _ in range(4):
        y, lg = limiter(mix * db(g), -1.35); L = lufs(y)[0]; g += (TGT - L) * .95
    y = y * fade; y[:, :44] *= np.linspace(0, 1, 44)
    print(f"pre {pre:.1f}  drive {g:.1f} dB  LUFS {lufs(y)[0]:.2f}  TP {truepeak(y):.2f}  limiter max {20*np.log10(lg.min()):.1f} dB  >1dB for {np.mean(lg<db(-1))*100:.1f}%  >3dB {np.mean(lg<db(-3))*100:.1f}%  glue max {20*np.log10(cg.min()):.1f}")
    np.save(f"{W}/master.npy", y.astype(np.float32))
    for b in out: np.save(f"{W}/bus_{b}.npy", (out[b]).astype(np.float32))
MEQ = [("ls", 60, 0, .7), ("pk", 260, -1.2, .8), ("pk", 3200, .6, .7), ("hs", 9000, 2.4, .7)]
if __name__ == "__main__": main()
