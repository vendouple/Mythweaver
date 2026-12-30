"""Is the melody still the most prominent pitch in the finished master?  And who masks it?"""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [os.path.join(HERE, "..", "lib"), HERE]
import numpy as np
from dsp import SR, hz
from score import TR, T, B
W = os.environ["CC_WORK"]; BUS = ["bass", "drums", "brass", "strings", "choir", "synth", "fx", "space"]
C = {b: np.load(f"{W}/bus_{b}.npy", mmap_mode="r") for b in BUS}; m = np.load(W + "/master.npy", mmap_mode="r")
def spec(a, i, j): x = np.asarray(a[:, i:j], float); s = np.abs(np.fft.rfft(x * np.hanning(j - i), 1 << 17)) ** 2; return s.sum(0)
f = np.fft.rfftfreq(1 << 17, 1 / SR)
for name, tr, a, b in (("motto", "horn", 1, 3), ("theme 1", "horn", 13, 21), ("theme 2", "tpt", 21, 29), ("scan cells", "horn", 29, 33), ("chase", "lead", 45, 53), ("human 1", "vcsolo", 55, 63), ("human 2", "vln1", 63, 71), ("face theme", "horn", 81, 89), ("face descant", "vln1", 81, 89), ("crush theme", "horn", 89, 97), ("crush descant", "vln1", 89, 97), ("resolve", "tpt", 97, 100), ("coda", "dchoir", 102, 105)):
    pr = []; rk = []; tot = {q: 0 for q in BUS}
    for bt, d, p, v in TR[tr]:
        if not B(a) <= bt < B(b): continue
        i, j = int((T(bt) + .06) * SR), int(min(T(bt + d), T(bt) + 1.2) * SR)
        if j - i < 3000: continue
        s = spec(m, i, j); q = hz(p); on = near = 0
        for h in (1, 2, 3, 4):
            w = (f > q * h * 2 ** (-.4 / 12)) & (f < q * h * 2 ** (.4 / 12)); r = ((f > q * h * 2 ** (-3 / 12)) & (f < q * h * 2 ** (3 / 12))); pk = s[w].max(); on += pk; near += np.median(s[r])
        pr.append(10 * np.log10(on / near)); ch = []
        for c in range(12):  # strongest pitch class, melody octave and the one above, 2 partials
            z = 0
            for o in (0, 12):
                u = hz(p - p % 12 + c + o); u = u if abs(12 * np.log2(u / hz(p + o))) <= 6 else (u * 2 if u < hz(p + o) else u / 2)
                for h in (1, 2): w = (f > u * h * 2 ** (-.4 / 12)) & (f < u * h * 2 ** (.4 / 12)); z += s[w].max() / h
            ch.append(z)
        rk.append(int(np.argsort(np.argsort(-np.array(ch)))[p % 12]) + 1); band = (f > 300) & (f < 4000)
        for x in BUS: tot[x] += spec(C[x], i, j)[band].sum()
    s = sum(tot.values()); print(f"{name:14s} prominence {np.median(pr):5.1f} dB (min {min(pr):4.1f})  pitch-class rank median {np.median(rk):.0f}, top-2 in {np.mean(np.array(rk)<=2)*100:3.0f}%   300-4k share: " + " ".join(f"{k}{100*v/s:.0f}" for k, v in tot.items()))
