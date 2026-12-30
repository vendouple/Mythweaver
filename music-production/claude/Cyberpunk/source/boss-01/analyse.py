"""Numbers and pictures for judging a master without ears."""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [os.path.join(HERE, "..", "lib"), HERE]
import numpy as np
from scipy import signal
from dsp import *
from score import T, B, LEN, BT, TR
W = os.environ["CC_WORK"]; SEC = [(1, "boot"), (5, "grid"), (13, "themeA"), (21, "themeB"), (29, "scan"), (37, "assault"), (45, "chase"), (53, "human1"), (63, "human2"), (71, "wake"), (73, "build"), (81, "face"), (89, "crush"), (97, "resolve"), (101, "coda"), (105, "end"), (109, "")]
BANDS = [(25, 60), (60, 120), (120, 250), (250, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 8000), (8000, 16000)]
def main(y, png):
    I, st = lufs(y); print(f"integrated {I:.2f} LUFS   true peak {truepeak(y):.2f} dBTP   length {y.shape[1]/SR:.1f} s   short-term max {st.max():.1f}")
    print(f"{'section':9s} time   LUFS  crest corr  mono-loss | " + " ".join(f"{a:5d}" for a, _ in BANDS) + "  (dB rel. to section total)")
    for (a, n), (b, _) in zip(SEC[:-1], SEC[1:]):
        x = y[:, int(T(B(a)) * SR):int(T(B(b)) * SR)]; f, p = signal.welch(x, SR, nperseg=8192); p = p.sum(0); tot = p.sum(); r = [10 * np.log10(p[(f >= u) & (f < v)].sum() / tot + 1e-9) for u, v in BANDS]; rms = np.sqrt((x ** 2).mean()); t = T(B(a)); m = x.mean(0)
        print(f"{n:9s} {int(t//60)}:{t%60:04.1f} {lufs(x)[0]:5.1f} {20*np.log10(np.abs(x).max()/rms):5.1f} {np.corrcoef(x)[0,1]:5.2f} {10*np.log10((m**2).mean()/ (x**2).mean()):6.1f}     | " + " ".join(f"{q:5.1f}" for q in r))
    lo = lp(y, 110, 4); print("low-end (<110 Hz) correlation", round(np.corrcoef(lo)[0, 1], 3), "  last 10 s rms per second:", [round(20 * np.log10(np.sqrt((y[:, -(i + 1) * SR:(-i * SR or None)] ** 2).mean()) + 1e-9)) for i in range(9, -1, -1)])
    d = np.abs(np.diff(y, axis=1)).max(0); w = np.argsort(d)[-6:]; print("largest sample steps", [(round(i / SR, 2), round(d[i], 2)) for i in sorted(w)])
    import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
    fig, ax = plt.subplots(4, 1, figsize=(20, 15), gridspec_kw={"height_ratios": [1, 1.1, 3, 1]}); t = np.arange(0, y.shape[1], 441) / SR; ax[0].plot(t, y[0][::441], lw=.3); ax[0].set_xlim(0, LEN); ax[1].plot(np.arange(len(st)) * .5 + 1.5, st); ax[1].set_ylim(-35, -6); ax[1].grid(); ax[1].set_xlim(0, LEN); ax[1].set_ylabel("short-term LUFS")
    m = y.mean(0); f, tt, Z = signal.stft(m, SR, nperseg=8192, noverlap=4096); Z = 20 * np.log10(np.abs(Z) + 1e-7); fl = np.geomspace(30, 16000, 500); Z = np.stack([np.interp(fl, f, c) for c in Z.T]).T + 10 * np.log10(fl / 1000)[:, None] * 1.2; ax[2].pcolormesh(tt, fl, Z, vmin=-90, vmax=-25, cmap="magma", shading="auto"); ax[2].set_yscale("log"); ax[2].set_xlim(0, LEN)
    s = (y[0] - y[1]) / 2; q = SR // 2; r = lambda x: np.sqrt((x[:len(x) // q * q].reshape(-1, q) ** 2).mean(1)); ax[3].plot(np.arange(len(r(m))) * .5, r(s) / (r(m) + 1e-6)); ax[3].set_ylabel("side/mid"); ax[3].grid(); ax[3].set_xlim(0, LEN)
    for a_ in ax:
        for b, n in SEC[:-1]: a_.axvline(T(B(b)), color="c", lw=.6)
    for b, n in SEC[:-1]: ax[0].text(T(B(b)), 1.02, n)
    plt.tight_layout(); plt.savefig(png, dpi=60); plt.close()
if __name__ == "__main__":
    main(np.load(W + "/master.npy").astype(float), sys.argv[1] if len(sys.argv) > 1 else W + "/view.png")
