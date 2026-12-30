"""Click hunt per bus, and how early/late each sampled part really speaks against the written beat."""
import sys, os, glob
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [os.path.join(HERE, "..", "lib"), HERE]
import numpy as np
from dsp import *
from score import TR, T, B, BT
W = os.environ["CC_WORK"]
for b in ("kick", "low", "bass", "drums", "brass", "strings", "choir", "synth", "fx", "space"):
    x = np.load(f"{W}/bus_{b}.npy").astype(float); d = np.abs(np.diff(x, axis=1)).max(0); i = np.argsort(d)[-300:]; top = []
    for k in i[::-1]:
        if all(abs(k - q) > SR * .05 for q in top): top.append(k)
        if len(top) == 4: break
    print(f"{b:8s} peak {np.abs(x).max():.2f}  steps " + "  ".join(f"{d[k]:.2f}@{k/SR:.2f}s(b{BT(k/SR)/4+1:.2f})" for k in top))
print("onset error in ms (time where the note reaches half of its first-250ms peak, minus the written time): median, spread")
for st, tr in (("horns", "horns"), ("tbns", "tbns"), ("btbns", "btbns"), ("tpts", "tpts"), ("horn", "horn"), ("horn_sh", "horn"), ("tbn", "tbn"), ("tpt", "tpt"), ("vln1", "vln1"), ("vln1_sh", "vln1"), ("vlas", "vlas"), ("vcs", "vcs"), ("vcsolo", "vcsolo"), ("ahh", "ahh"), ("stabch", "stabch"), ("timp", "timp"), ("tub", "tub"), ("piano", "piano"), ("cb", "cb"), ("btbn", "btbn")):
    a = np.load(f"{W}/stem_{st}.npy", mmap_mode="r"); er = []; ns = TR[tr]
    for k, (b, d, p, v) in enumerate(ns):
        t = T(b); i = int((t - .12) * SR)
        if i < 0 or (T(b + d) - t) < .1: continue
        x = np.asarray(a[:, i:i + int(.45 * SR)], float).mean(0); q = hz(p); y = bp(x, q * .94, q * 1.06, 2) + bp(x, q * 1.88, q * 2.12, 2); e = np.sqrt(np.convolve(y ** 2, np.ones(441) / 441, "same")); base = e[:int(.05 * SR)].max(); pk = e.max()
        if pk < 3 * base or pk < 1e-4: continue
        er.append((np.argmax(e > base + .5 * (pk - base)) / SR - .12) * 1000)
    print(f"{st:9s} n={len(er):3d}  {np.median(er) if er else 0:+5.0f}  ({np.percentile(er,20) if er else 0:+4.0f} .. {np.percentile(er,80) if er else 0:+4.0f})")
