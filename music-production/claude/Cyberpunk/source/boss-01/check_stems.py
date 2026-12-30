"""Objective checks on each stem: level per section, and whether every written pitch is really present and in tune."""
import sys, os, glob
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [os.path.join(HERE, "..", "lib"), HERE]
import numpy as np
from dsp import SR, hz
from score import TR, T, B, LEN
W = os.environ["CC_WORK"]; SEC = [1, 5, 13, 21, 29, 37, 45, 53, 63, 73, 81, 89, 97, 101, 105, 109]
if __name__ == "__main__":
    print("rms dB by section starting at bar", SEC[:-1])
    for f in sorted(glob.glob(W + "/s*_*.npy")):
        a = np.load(f, mmap_mode="r"); r = [10 * np.log10(np.mean(np.square(a[:, int(T(B(x)) * SR):int(T(B(y)) * SR)], dtype=float)) + 1e-12) for x, y in zip(SEC[:-1], SEC[1:])]
        print(f"{os.path.basename(f)[:-4]:14s}", " ".join(f"{x:5.0f}" if x > -90 else "    ." for x in r))
    print("\npitch check: share of long notes whose fundamental/2nd harmonic peak lies within 35 cents of the score, median cents error")
    for st, tr in {"stem_horn": "horn", "stem_tbn": "tbn", "stem_btbn": "btbn", "stem_tuba": "tuba", "stem_tpt": "tpt", "stem_vln1": "vln1", "stem_vln2": "vln2", "stem_vcsolo": "vcsolo", "stem_cb": "cb", "stem_ahh": "ahh", "stem_choir": "ahh", "stem_uhh": "uhh", "stem_ooh": "ooh", "stem_vln1t": "vln1t", "stem_vlat": "vlat", "stem_souls": "souls", "stem_timp": "timp", "stem_tub": "tub", "syn_lead": "lead", "syn_dchoir": "dchoir", "syn_bass": "bass", "syn_sub": "bass", "syn_reese": "reese", "syn_spad": "spad", "syn_bells": "bell"}.items():
        a = np.load(f"{W}/{st}.npy", mmap_mode="r"); ok = 0; tot = 0; err = []; bad = []
        for b, d, p, v in TR[tr]:
            i0, i1 = T(b), T(b + d)
            if i1 - i0 < .24: continue
            i0 += .4 * min(.5, i1 - i0); i1 = min(i1, i0 + 1.0); x = np.asarray(a[:, int(i0 * SR):int(i1 * SR)], float).mean(0)
            if len(x) < 3000: continue
            n = 1 << 18; s = np.abs(np.fft.rfft(x * np.hanning(len(x)), n)); f = np.arange(len(s)) * SR / n; best = None
            for h in (1, 2, 3):
                q = hz(p) * h; w = (f > q * 2 ** (-.9 / 12)) & (f < q * 2 ** (.9 / 12)); k = np.argmax(s[w]); c = 1200 * np.log2(f[w][k] / q); lv = s[w][k] / (s[(f > 25)].max() + 1e-12)
                if lv > .02 and (best is None or abs(c) < abs(best)): best = c
            tot += 1
            if best is not None and abs(best) < 35: ok += 1; err.append(best)
            else: bad.append((round(b / 4 + 1, 1), p))
        print(f"{st:12s} {ok:3d}/{tot:3d}  median {np.median(err) if err else 99:+5.1f} c   misses {bad[:6]}")
