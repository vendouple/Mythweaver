"""All electronic sound of the track, synthesised from scratch (Python 3.14 + kernel.dll).
usage: synth.py            all stems in parallel
       synth.py name name  only these"""
import sys, os, multiprocessing as mp
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [os.path.join(HERE, "..", "lib"), HERE]
import numpy as np
from dsp import *
from score import TR, CC, FX, T, LEN, B, BT, chord_at
W = os.environ["CC_WORK"]; N = int((LEN + 2.5) * SR)
def rng(s): return np.random.default_rng(abs(hash_(s)))
def hash_(s): import zlib; return zlib.crc32(str(s).encode())
def S(beat): return int(T(beat) * SR)
def auto(*pts):
    """automation curve in beats -> per-sample array"""
    return np.interp(np.arange(N) / SR, [float(T(b)) for b, _ in pts], [v for _, v in pts])
def put(buf, i, x, g=1.):
    if i < 0: x = x[..., -i:]; i = 0
    n = min(x.shape[-1], buf.shape[-1] - i)
    if n > 0: buf[..., i:i + n] += x[..., :n] * g
def jit(r, ms): return int(r.normal(0, ms / 1000) * SR)
def notes(tr): return sorted(TR.get(tr, []))
def stem(name): a = np.load(os.path.join(W, f"stem_{name}.npy")).astype(float); return np.pad(a, ((0, 0), (0, max(0, N - a.shape[1]))))[:, :N]
def pingpong(x, beats, fb=.45, wet=.3, lo=300, hi=5000, sp=.9):
    d = int(beats * .5 * SR); y = np.zeros_like(x); m = lp(hp(x, lo), hi).mean(0); s = m
    for k in range(1, 9):
        s = lp(np.pad(s, (d, 0))[:len(m)] * (fb if k > 1 else 1), hi * .9 ** k, 1); L = (k % 2 == 0); y[0] += s * (1 if L else 1 - sp); y[1] += s * (1 - sp if L else 1)
    return x + y * wet
# fundamental of kick / heart / impacts: the chord root where it lands between 38 and 55 Hz, otherwise its fifth
_KF = {5: 43.65, 4: 41.2, 6: 46.25, 7: 49., 8: 51.91, 9: 41.2, 10: 43.65, 11: 46.25, 0: 49., 1: 51.91, 2: 55., 3: 38.89}
def low_f(b):
    bar = b / 4 + 1
    if bar < 11 or 37 <= bar < 45 or bar >= 99: return 43.65
    return _KF[chord_at(b)[0]]
# ------------------------------------------------------------------ drums
def kick():
    o = np.zeros(N); r = rng("kick"); ks = notes("kick")
    for j, (b, d, p, v) in enumerate(ks):
        nxt = (T(ks[j + 1][0]) - T(b)) if j + 1 < len(ks) else 1; heavy = B(89) <= b < B(97) or b >= B(99); L = min(nxt * .92, .62 if heavy else .36); n = int(min(.8, max(L, .09)) * SR); t = np.arange(n) / SR; a = (v / 118) ** 1.2
        f = low_f(b) * (1 + 1.1 * np.exp(-t / .028) + 5.5 * np.exp(-t / .0065)); ph = np.cumsum(f) / SR; body = np.sin(2 * np.pi * ph) * np.exp(-t / (.30 if heavy else .19))
        ck = r.normal(0, 1, n) * np.exp(-t / .0022) * .5 + np.sin(2 * np.pi * 3100 * t) * np.exp(-t / .0016) * .35
        x = np.tanh((body * (2.6 + a) + bp(ck, 1200, 9000) * 1.2)) * .92; x *= np.clip((n - np.arange(n)) / (SR * .012), 0, 1); put(o, S(b) + jit(r, .4), x, a * .85)
    grit = bp(shape(o, 5, "tube", .25), 90, 5200) * .33
    return np.stack([o + grit] * 2)
def rumble():
    k = np.load(os.path.join(W, "syn_kick.npy")).astype(float); r = fdn(lp(k, 260), 1.5, 1.5, .5, 900, 8, .012); r = lp(r.mean(0), 105, 4); r = shape(r * 5, 1.6); r = hp(r, 30, 4)
    return np.stack([r, r]) * .5 * auto((0, 0), (B(5), .5), (B(13), .85), (B(29), .4), (B(37), 1), (B(52, 3), 1), (B(53), 0), (B(73), .8), (B(81), 1), (B(89), 1), (B(100), 1), (B(101), 0))
def snare():
    o = np.zeros((2, N)); r = rng("sn")
    for b, d, p, v in notes("snare"):
        big = B(89) <= b < B(97) or b in (B(99, 2),); a = (v / 110) ** 1.3; n = int((.5 if big else .28) * SR); t = np.arange(n) / SR; tone = (np.sin(2 * np.pi * np.cumsum(172 * (1 + .9 * np.exp(-t / .011))) / SR) * np.exp(-t / .085) + .5 * np.sin(2 * np.pi * np.cumsum(331 * (1 + .4 * np.exp(-t / .01))) / SR) * np.exp(-t / .05))
        nz = np.stack([r.normal(0, 1, n), r.normal(0, 1, n)]) * (.75 * np.exp(-t / (.16 if big else .075)) + .5 * np.exp(-t / .012)); nz = bp(nz, 900, 11000)
        x = np.tanh(1.8 * (tone * .95 + nz * .5)); put(o, S(b) + jit(r, 1.5), x, a * .6)
    g = fdn(o, .75, 1.1, .7, 4500, 5, .008); env = np.zeros(N)
    for b, d, p, v in notes("snare"): i = S(b); L = int((.42 if B(89) <= b < B(97) else .2) * SR); env[i:i + L] = np.maximum(env[i:i + L], np.minimum(1, (L - np.arange(L)) / (.05 * SR))[:max(0, min(L, N - i))])
    return o + g * env * 1.5
def clap():
    o = np.zeros((2, N)); r = rng("cl")
    for b, d, p, v in notes("clap"):
        n = int(.26 * SR); t = np.arange(n) / SR; e = sum(np.where(t >= q, np.exp(-(t - q) / .006), 0) for q in (0, .0105, .021)) * .7 + np.where(t >= .029, np.exp(-(t - .029) / .07), 0)
        x = svf(np.stack([r.normal(0, 1, n), r.normal(0, 1, n)]), 1500, 1.4, 1) + .4 * hp(np.stack([r.normal(0, 1, n)] * 2), 5000); put(o, S(b) - int(.012 * SR) + jit(r, 1.5), x * e, (v / 110) ** 1.3 * .30)
    return shape(o, 1.5)
def hats():
    o = np.zeros((2, N)); r = rng("ht"); F = np.array([2.0, 3.0, 4.16, 5.43, 6.79, 8.21]) * 1290
    for tr, dec, g in (("hat", .028, .22), ("ohat", .17, .20)):
        for i, (b, d, p, v) in enumerate(notes(tr)):
            n = int((dec * 5 + .01) * SR); t = np.arange(n) / SR; m = sum(np.sign(np.sin(2 * np.pi * f * (1 + r.normal(0, .003)) * t + r.random() * 6.28)) for f in F) / 6; x = hp(m * .6 + r.normal(0, 1, n) * .55, 7800, 4) * np.exp(-t / (dec * r.uniform(.8, 1.25) * (.6 + .5 * v / 88)))
            put(o, S(b) + jit(r, 2.2) + (int(.006 * SR) if i % 2 else 0), pan(x, .32 * np.sin(b * 1.7) if tr == "hat" else -.25), g * (v / 90) ** 1.5)
    return o
def _plate(r, n, base, m, inh, dec, bright=1.):
    k = np.arange(1, m + 1); f = base * (k ** inh) * (1 + r.normal(0, .035, m)); return modal(n, f, r.uniform(.4, 1, m) * np.exp(-k / (m * .45 * bright)), dec * (f / base) ** -.45 * r.uniform(.6, 1.2, m))
def metal():
    o = np.zeros((2, N)); r = rng("me"); bank = [_plate(rng(("a", i)), int(1.1 * SR), 410 * 2 ** (i * 2.2 / 12), 26, 1.32, .55) for i in range(6)]; bank = [b / np.abs(b).max() for b in bank]
    sh = [_plate(rng(("s", i)), int(2.2 * SR), 96 * 1.13 ** i, 60, 1.12, 1.4, 1.4) for i in range(3)]; sh = [b / np.abs(b).max() for b in sh]
    for i, (b, d, p, v) in enumerate(notes("anvil")):
        x = bank[(i * 5 + int(b)) % 6].copy(); t = np.arange(len(x)) / SR; x = x * np.exp(-t / .13) + bp(r.normal(0, 1, len(x)), 1200, 6500) * np.exp(-t / .006) * .28; put(o, S(b) + jit(r, 3), pan(shape(x, 2.2), (-.65, .55, -.35, .75)[i % 4]), (v / 100) ** 1.6 * .26)
    for i, (b, d, p, v) in enumerate(notes("sheet")):
        x = sh[i % 3]; t = np.arange(len(x)) / SR; put(o, S(b) + jit(r, 3), np.stack([shape(x, 3), shape(np.roll(x, 311) * .97, 3)]) * np.exp(-t / .5), (v / 100) ** 1.5 * .30)
    return o
def tom():
    o = np.zeros((2, N)); r = rng("to")
    for i, (b, d, p, v) in enumerate(notes("tom")):
        n = int(.6 * SR); t = np.arange(n) / SR; f = hz(p) * (1 + 1.4 * np.exp(-t / .035)); x = np.tanh(3 * np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / .17) + bp(r.normal(0, 1, n), 400, 5000) * np.exp(-t / .012)); put(o, S(b) + jit(r, 3), pan(x, (-.4, 0, .4)[i % 3]), (v / 118) ** 1.4 * .5)
    return o
def heart():
    o = np.zeros(N)
    for b, d, p, v in notes("heart"):
        n = int(.5 * SR); t = np.arange(n) / SR; put(o, S(b), np.tanh(2 * np.sin(2 * np.pi * np.cumsum(low_f(b) * (1 + 1.2 * np.exp(-t / .03))) / SR) * np.exp(-t / .15)) * (1 - np.exp(-t / .003)), (v / 100) ** 1.3 * .6)
    return np.stack([lp(o, 420)] * 2)
# ------------------------------------------------------------------ bass family
def _mono(tr, glide, vib=0., vr=5.3, rel=.03):
    """monophonic voice controls: frequency, gate envelope, velocity, time since onset"""
    ns = notes(tr); f = np.full(N, 40.); g = np.zeros(N); vel = np.zeros(N); age = np.full(N, 9.); last = None
    for j, (b, d, p, v) in enumerate(ns):
        i, e = S(b), min(S(b + d), N); nx = S(ns[j + 1][0]) if j + 1 < len(ns) else N; e = min(e, nx); q = min(nx, N); t = np.arange(q - i) / SR
        c = np.full(q - i, float(p));
        if last is not None and i - last[1] < .06 * SR: c += (last[0] - p) * np.exp(-t / glide)
        if vib: c += vib * np.clip((t - .28) / .5, 0, 1) * np.sin(2 * np.pi * vr * t)
        f[i:q] = hz(c); g[i:e] = 1; vel[i:q] = v; age[i:q] = t; last = (p, e)
    return f, g, vel, age
def _slew(g, a, r):
    import scipy.signal as ss; up = ss.lfilter([1 - np.exp(-1 / (a * SR))], [1, -np.exp(-1 / (a * SR))], g); dn = ss.lfilter([1 - np.exp(-1 / (r * SR))], [1, -np.exp(-1 / (r * SR))], g); return np.where(g > 0, up, np.minimum(1, dn))
def bass():
    f, g, v, age = _mono("bass", .018); amp = _slew(g, .0015, .012) * (.55 + .45 * (v / 118) ** 1.5)
    opn = auto((0, 0), (B(5), .10), (B(9), .28), (B(13), .45), (B(21), .6), (B(28, 3), .75), (B(37), .8), (B(41), 1), (B(45), .85), (B(52), 1.1), (B(81), .95), (B(88), 1.1), (B(89), 1.15), (B(97), 1.1), (B(101), 1.1))
    lfo = 1 + .25 * np.sin(2 * np.pi * BT(np.arange(N) / SR) / 13)
    x = .55 * saw(f, N) + .5 * saw(f * 1.0065, N, .3) + .45 * pulse(f * .9945, .38 + .1 * np.sin(np.arange(N) / SR * 1.3), N, .6) + .35 * saw(f * 2.003, N, .1)
    fm = np.sin(2 * np.pi * np.cumsum(f * 1.5) / SR + 2.2 * opn * np.exp(-age / .09) * np.sin(2 * np.pi * np.cumsum(f * 3.01) / SR)); x += .5 * fm * opn
    fc = 90 + (260 + 3400 * opn * (v / 118) ** 2 * lfo) * np.exp(-age / (.075 + .12 * opn)) + 520 * opn
    y = ladder(x, fc, np.clip(.38 + .18 * opn, 0, .62), 1.9) * amp; y = shape(y, 3.2, "tube", .15); y = eq(y, ("pk", 750, 3.5, .8), ("pk", 260, -3, .9), ("pk", 2300, 2.5, 1)); y2 = shape(bp(y, 180, 4200), 4.5, "fold") * .4 * opn
    m = lp(hp(y * .8 + y2, 62, 2), 9000); d1 = int(.0085 * SR); w = bp(m, 700, 7000); L = m + .28 * np.roll(w, d1); R = m - .28 * np.roll(w, d1)
    return np.stack([L, R]) * .55
def sub():
    f, g, v, age = _mono("bass", .015); a = _slew(g, .004, .02) * (.75 + .25 * v / 118); f = np.where(f > 72, f / 2, f); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * a * auto((0, 0), (B(5), .75), (B(13), 1), (B(89), 1.05), (BT(LEN), 1))
    for tr, lv in (("subs", .75), ("reese", .8)):
        for b, d, p, v in notes(tr):
            i, e = S(b), S(b + d); n = e - i + int(.5 * SR); t = np.arange(n) / SR; q = hz(p if p >= 28 else p + 12); en = np.clip(t / .06, 0, 1) * np.where(t < (e - i) / SR, 1, np.exp(-(t - (e - i) / SR) / .1)); mask = 1 if tr == "subs" or not any(b <= z[0] < b + d for z in TR["bass"]) else 0
            put(x, i, np.sin(2 * np.pi * q * t) * en, lv * v / 100 * mask)
    x = np.tanh(x * 1.25) / 1.25; return np.stack([lp(x, 130, 2)] * 2) * .62
def reese():
    o = np.zeros((2, N))
    for b, d, p, v in notes("reese"):
        i, e = S(b), S(b + d); n = e - i + int(.7 * SR); t = np.arange(n) / SR; en = np.clip(t / .05, 0, 1) * np.where(t < (e - i) / SR, 1, np.exp(-(t - (e - i) / SR) / .16)); q = hz(p if p >= 28 else p + 12); r = rng((b, "re"))
        ch = [sum(saw(q * 2 ** (c / 1200) * (1 + .0012 * np.sin(2 * np.pi * (.17 + .05 * k) * t + r.random() * 6)), n, r.random()) for k, c in enumerate(cs)) for cs in ((-14, 3, 11, 1203), (-9, -2, 15, 1197))]; x = np.stack(ch) * .3
        fc = 240 + 900 * (v / 100) ** 2 * (.5 - .5 * np.cos(2 * np.pi * t / max(1.5, (e - i) / SR))); put(o, i, ladder(x, fc, .35, 1.6) * en, (v / 100) ** 1.3)
    return hp(monolow(shape(o, 2.4), 200), 75, 2) * .42
def growl():
    """formant bass: FM source through three moving vowel resonances, then hard drive - the AI's mouth"""
    V_ = {"a": (730, 1090, 2440), "o": (420, 800, 2500), "i": (300, 2250, 3010), "e": (530, 1840, 2480), "u": (310, 870, 2240)}; paths = ("oai", "uae", "iao", "aou", "eoa"); o = np.zeros((2, N)); r = rng("gr")
    for j, (b, d, p, v) in enumerate(notes("growl")):
        i = S(b) + jit(r, 2); e = S(b + d); n = e - i + int(.08 * SR); t = np.arange(n) / SR; u = np.clip(t * SR / max(1, e - i), 0, 1); q = hz(p) * (1 - .06 * np.exp(-t / .03)); pt = paths[j % 5]
        car = saw(np.full(n, 1.) * q, n, r.random()) * .7 + np.sin(2 * np.pi * np.cumsum(q) / SR + (1.5 + 3 * np.sin(np.pi * u)) * np.sin(2 * np.pi * np.cumsum(q * 2) / SR)) * .8
        y = sum(svf(car, np.interp(u, (0, .5, 1), [V_[c][k] for c in pt]), (5., 7., 8.)[k], 1) * (1, .8, .5)[k] for k in range(3)); wob = .7 + .3 * np.sin(2 * np.pi * (8 if d > .6 else 4) * t + 1); y = shape(y * wob * 1.6 + .3 * car, 3.5, "tube", .1)
        y = y * np.clip(t / .004, 0, 1) * np.where(t < (e - i) / SR, 1, np.exp(-(t - (e - i) / SR) / .02)); s = int(.012 * SR); w = hp(y, 600); put(o, i, np.stack([y + .4 * np.roll(w, s), y - .4 * np.roll(w, s)]), .3 * (v / 105) ** 1.3)
    return hp(o, 110)
def atmos():
    """city air: rain hiss, transformer hum and distant data chatter, very wide and very quiet"""
    r = rng("at"); t = np.arange(N) / SR; w = r.normal(0, 1, (2, N)); x = np.stack([svf(w[c], 1500 + 900 * np.sin(2 * np.pi * (.043 + .011 * c) * t + c), .8, 1) for c in (0, 1)]) * .10 + hp(w, 7000) * .02
    drop = (r.random((2, N)) > 1 - 26 / SR) * r.uniform(.2, 1, (2, N)); x += svf(drop, 4200, 6, 1) * 1.6
    for _ in range(170):
        k = int(r.integers(0, N - SR)); q = r.choice([1396.9, 1661.2, 2093., 2217.5, 987.8, 2637.]); m = int(r.choice([3, 5, 8])); L = int(.0625 * SR)
        for z in range(m): tt = np.arange(L // 2) / SR; put(x, k + z * L, pan(np.sign(np.sin(2 * np.pi * q * (1 if r.random() < .6 else 1.5) * tt)) * np.exp(-tt / .012), r.uniform(-1, 1)), .035)
    return x * auto((0, .7), (B(5), 1), (B(13), .7), (B(29), 1), (B(37), .5), (B(53), .9), (B(73), .7), (B(81), .5), (B(101), 1), (BT(LEN), .8))
# ------------------------------------------------------------------ arps, bells, lead, pad
def _pluck(tr, seed, cut, res, dec, tone, g):
    o = np.zeros((2, N)); r = rng(seed)
    for j, (b, d, p, v) in enumerate(notes(tr)):
        i = S(b) + jit(r, 1.6); n = int((d * .5 + .22) * SR); t = np.arange(n) / SR; q = hz(p) * 2 ** (r.normal(0, 2.5) / 1200); a = (v / 85)
        x = tone(q, n, r); c = cut[min(max(i, 0), N - 1)]; y = ladder(x, q * .7 + c * a * np.exp(-t / dec) + c * .12, res, 1.5) * adsr(n, .0012, .16, .25, .09, d * .5)
        put(o, i, pan(y, .5 * np.sin(j * 2.399)), g * a ** 1.4)
    return o
def arp1():
    c = auto((0, 300), (B(7), 500), (B(13), 2600), (B(21), 4200), (B(28, 3), 5600), (B(29), 900), (B(36, 2), 6500), (B(37), 1500), (B(44, 3), 5200), (B(45), 4600), (B(52), 6500), (B(73), 900), (B(80), 7000), (B(81), 5200), (B(89), 6200), (B(100), 7500))
    x = _pluck("arp1", "a1", c, .42, .07, lambda q, n, r: .5 * saw(q, n, r.random()) + .5 * saw(q * 1.004, n, r.random()) + .35 * pulse(q * .5, .5, n), .2); return pingpong(hp(x, 170), .75, .42, .34)
def arp2():
    c = auto((0, 500), (B(17), 900), (B(29), 5000), (B(31), 900), (B(36), 6000), (B(41), 2500), (B(52), 5500), (B(73), 1200), (B(80), 7000), (B(81), 4800), (B(100), 7000))
    def tone(q, n, r): t = np.arange(n) / SR; return .7 * np.sin(2 * np.pi * q * t + 2.4 * np.exp(-t / .05) * np.sin(2 * np.pi * q * 3.003 * t)) + .35 * pulse(q, .22, n)
    return pingpong(width(hp(_pluck("arp2", "a2", c, .3, .05, tone, .16), 350), 1.35), .5, .4, .4, 500, 6500)
def bells():
    o = np.zeros((2, N)); r = rng("be")
    for tr, dec, g in (("bell", 1.6, .22), ("glass", 1.1, .10)):
        for j, (b, d, p, v) in enumerate(notes(tr)):
            n = int(4.2 * SR); t = np.arange(n) / SR; q = hz(p); a = v / 90; m = np.exp(-t / (dec * .4)) * a; c = np.sin(2 * np.pi * q * t + 1.6 * m * np.sin(2 * np.pi * q * 3.5 * t)) * np.exp(-t / dec) + .4 * np.sin(2 * np.pi * q * 2.004 * t + 1.1 * m * np.sin(2 * np.pi * q * 5.43 * t)) * np.exp(-t / dec / .6)
            put(o, S(b) + jit(r, 6 if tr == "glass" else 2), pan(c * (1 - np.exp(-t / .0015)), .7 * np.sin(j * 1.9)), g * a ** 1.3)
    return pingpong(crush(o, 11, 22050) * .5 + o * .5, .75, .5, .45, 400, 7000)
def lead():
    f, g, v, age = _mono("lead", .022, .22, 5.6); a = _slew(g, .004, .05) * (.6 + .4 * v / 105); t = np.arange(N) / SR
    x = .8 * syncsaw(f, 1.5 + 1.4 * np.exp(-age / .16) + .25 * np.sin(2 * np.pi * .31 * t), N) + .45 * saw(f * 1.005, N, .2) + .45 * saw(f * .995, N, .7) + .3 * pulse(f * .5, .5, N)
    y = ladder(x, np.clip(f * 2.2 + 2600 * np.exp(-age / .22) + 1500 * v / 105, 200, 11000), .25, 1.4) * a; y = shape(y, 2.6, "tube", .1); y = eq(hp(y, 260), ("pk", 1100, 2, .9), ("pk", 3400, -2.5, 1), ("hs", 8000, -3, .7)); d = [int(q * SR) for q in (.011, .017)]
    s = np.stack([y + .35 * np.roll(y, d[0]), y + .35 * np.roll(y, d[1])]); return pingpong(s * .30, .75, .38, .34, 500, 4200)
def spad():
    o = np.zeros((2, N)); r = rng("sp")
    for b, d, p, v in notes("spad"):
        i, e = S(b), S(b + d); n = e - i + int(1.2 * SR); t = np.arange(n) / SR; q = hz(p); en = (1 - np.exp(-t / .22)) * np.where(t < (e - i) / SR, 1, np.exp(-(t - (e - i) / SR) / .3)); c = [sum(saw(q * 2 ** ((x + 1.5 * np.sin(2 * np.pi * .23 * t + r.random() * 6)) / 1200), n, r.random()) for x in cs) for cs in ((-13, -4, 5, 12), (-11, -5, 3, 14))]; put(o, i, np.stack(c) * en, .06 * v / 80)
    c = auto((0, 700), (B(13), 1000), (B(28), 2400), (B(45), 2600), (B(52), 3600), (B(55), 800), (B(62), 1300), (B(68), 2600), (B(70), 1100), (B(81), 3000), (B(96), 4200), (B(100), 5000)); return hp(ladder(o * 2, c, .12, .8), 170) * .8
# ------------------------------------------------------------------ the cold digital choir: human vowels imposed on a machine carrier
def dchoir():
    m = stem("dch_v").mean(0); m = m / (np.abs(m).max() + 1e-9); c = np.zeros((2, N)); r = rng("dc")
    for b, d, p, v in notes("dchoir"):
        i, e = S(b), S(b + d); n = e - i + int(.12 * SR); t = np.arange(n) / SR; en = np.clip(t / .012, 0, 1) * np.where(t < (e - i) / SR, 1, np.exp(-(t - (e - i) / SR) / .035)); q = hz(p)
        x = [sum(saw(q * 2 ** (o / 12 + ct / 1200), n, r.random()) * w for o, ct, w in ((0, a_, 1), (0, b_, 1), (-12, 0, .9), (7, a_, .22), (12, b_, .35))) for a_, b_ in ((-7, 5), (-4, 9))]; put(c, i, np.stack(x) * en, (v / 100) ** 1.2)
    c += .10 * r.normal(0, 1, (2, N)) * (np.abs(c).max(0) > 1e-4); fr = np.geomspace(130, 9500, 27); o = np.zeros((2, N))
    for a, b in zip(fr[:-1], fr[1:]):
        e = lp(np.abs(bp(m, a, b)), 28, 2); g = (b / 1000) ** .35; h = int(.012 * SR); e = lp(e[(np.arange(N) // h) * h], 160, 1); o += bp(c, a, b) * np.clip(e, 0, None) * g   # stepped envelopes = digital grain
    o /= np.abs(o).max() + 1e-9; o = shape(o, 2.2); bt = BT(np.arange(N) / SR); gate = .72 + .28 * (np.sin(2 * np.pi * bt * 4) > -.2); gate = lp(gate, 90, 1); am = auto((0, .6), (B(9), .4), (B(28), .4), (B(37), 1), (B(52), 1), (B(71), 1), (B(100), .5), (B(108), .7)); o = o * (1 - am + am * gate)
    return eq(hp(o * .72 + crush(o, 7, 11025) * .2, 180), ("pk", 2800, 2, .8), ("hs", 9000, -3, .7)) * .5
# ------------------------------------------------------------------ transitions and one-shots
def fxs():
    o = np.zeros((2, N)); src = None
    for q, (k, b, a) in enumerate(FX):
        r = rng((k, b)); g = a.get("gain", 1.); i = S(b)
        if k == "impact":
            n = int(3.2 * SR); t = np.arange(n) / SR; lo = np.tanh(3 * np.sin(2 * np.pi * np.cumsum(low_f(b) * (1 + 2.6 * np.exp(-t / .045))) / SR) * np.exp(-t / .55)); nz = lp(r.normal(0, 1, (2, n)), 2600) * np.exp(-t / .22) + bp(r.normal(0, 1, (2, n)), 200, 900) * np.exp(-t / .6) * .8; pl = np.stack([_plate(rng((b, z)), n, 61 + z * 7, 45, 1.2, 2.2) for z in (0, 1)]); pl /= np.abs(pl).max(); put(o, i, shape(lo * .5 + nz * .35 + pl * .5, 1.4), .5 * g)
        elif k == "subdrop":
            n = int(a["dur"] * SR); t = np.arange(n) / SR; f = hz(a["f1"]) + (a["f0"] - hz(a["f1"])) * np.exp(-t / (a["dur"] * .22)); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.clip(t / .004, 0, 1) * np.exp(-t / (a["dur"] * .4)) * np.clip((a["dur"] - t) / .1, 0, 1); put(o, i, np.stack([x, x]), .42)
        elif k in ("riser", "sweepdown"):
            e = S(b + a["beats"]); n = e - i; u = np.linspace(0, 1, n); u = u if k == "riser" else 1 - u; w = r.normal(0, 1, (2, n)); x = svf(w, 250 * 2 ** (u * 5), 2.2, 1) * .5
            if k == "riser":
                tt = np.arange(n) / SR; fz = hz(41) * 2 ** (u ** 1.6 * 3); x += sum(np.stack([saw(fz * m, n, r.random()), saw(fz * m * 1.012, n, r.random())]) for m in (1, 1.5, 2.007)) * .10 * u; tr = .5 + .5 * np.sin(2 * np.pi * np.cumsum(2 + 14 * u ** 2) / SR); x = x * (1 - .55 * u * (1 - tr)); x = ladder(x, 300 * 2 ** (u * 5), .3, 1.)
            en = u ** 2.0 if k == "riser" else u ** 1.4; x = hp(x * en, 160); x *= np.minimum(1, np.minimum(np.arange(n), n - np.arange(n)) / (.004 * SR)); put(o, i, x, (.34 if k == "riser" else .16) * g)
        elif k in ("crash", "revcym"):
            n = int((3.4 if k == "crash" else 1.7) * SR); t = np.arange(n) / SR; x = hp(np.stack([_plate(rng((b, z, "c")), n, 320, 90, 1.02, 2.6, 2.) for z in (0, 1)]) * .02 + r.normal(0, 1, (2, n)) * .5, 3200 if k == "crash" else 2200) * (np.exp(-t / .8) + .8 * np.exp(-t / .06)); x = lp(x, 13000)
            if k == "revcym": x = (hp(np.stack([_plate(rng((b, z, "c")), n, 320, 90, 1.02, 2.6, 2.) for z in (0, 1)]) * .02 + r.normal(0, 1, (2, n)) * .4, 1800) * np.exp(-t / .42))[:, ::-1]; x[:, -200:] *= np.linspace(1, 0, 200); i -= n
            put(o, i, x, .15 * g if k == "crash" else .17 * g)
        elif k == "glitch":   # stutter-edit of the real choir and brass at this instant
            if src is None: src = stem("ahh") + .6 * stem("horn") + stem("souls") + .7 * stem("dch_v") + .5 * stem("tbn")
            n = S(b + a["beats"]) - i; st = int(.5 * SR / 8); gr = src[:, max(0, i - int(.35 * SR)):][:, :st * 4]; gr = gr / (np.abs(gr).max() + 1e-6); x = np.zeros((2, n + st)); pos = 0; j = 0
            while pos < n:
                L = int(st * r.choice([1, 1, .5, .5, .25])); s0 = int(r.choice([0, 0, st // 2, st])); z = gr[:, s0:s0 + L]
                if r.random() < .35: z = z[:, ::-1]
                if r.random() < .4: z = z[:, ::2]
                z = z * np.minimum(1, np.minimum(np.arange(z.shape[1]), z.shape[1] - np.arange(z.shape[1])) / 60); z = z * np.array([[1.], [.35]] if j % 2 else [[.35], [1.]]); x[:, pos:pos + z.shape[1]] += z[:, :x.shape[1] - pos]; pos += L; j += 1
            put(o, i, hp(crush(x, 6, 12000), 300), .16)
        elif k == "shard":
            n = int(1.6 * SR); x = np.zeros((2, n))
            for z in range(34): s0 = int(r.exponential(.10) * SR); m = _plate(rng((b, z, "sh")), int(.5 * SR), r.uniform(1400, 5200), 5, 1.6, .28); put(x, min(s0, n - 10), pan(m, r.uniform(-1, 1)), .16)
            put(o, i, hp(x, 900), .30 * g)
    return o
ALL = {f.__name__: f for f in (kick, snare, clap, hats, metal, tom, heart, bass, sub, reese, growl, atmos, arp1, arp2, bells, lead, spad, dchoir, fxs)}; LATE = {"rumble": rumble}
def run(n):
    x = {**ALL, **LATE}[n](); x = np.nan_to_num(x); np.save(os.path.join(W, f"syn_{n}.npy"), x.astype(np.float32)); return f"{n:8s} peak {20*np.log10(np.abs(x).max()+1e-9):6.1f} rms {20*np.log10(np.sqrt((x**2).mean())+1e-9):6.1f}"
if __name__ == "__main__":
    a = sys.argv[1:] or list(ALL) + list(LATE)
    with mp.Pool(8) as p:
        for r in p.imap(run, [x for x in a if x in ALL], 1): print(r, flush=True)
    for x in a:
        if x in LATE: print(run(x), flush=True)
