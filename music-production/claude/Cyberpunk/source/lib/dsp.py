"""DSP toolbox: ctypes wrapper round kernel.cpp plus numpy/scipy effects. Signals are float64, mono (n,) or stereo (2,n)."""
import ctypes, os, sys, numpy as np
from scipy import signal
SR = 44100
HERE = os.path.dirname(os.path.abspath(__file__))
_K = ctypes.CDLL(os.environ.get("CC_KERNEL", os.path.join(HERE, "kernel.dll")))
_d = np.ctypeslib.ndpointer(np.float64, flags="C"); D = ctypes.c_double; I = ctypes.c_int
for n, a in {"saw": [_d, I, D, D, _d], "pulse": [_d, _d, I, D, D, _d], "syncsaw": [_d, _d, I, D, D, _d], "ladder": [_d, I, _d, _d, D, I, D, _d],
             "svf": [_d, I, _d, _d, I, D, _d], "comp": [_d, I, D, D, D, D, D, D, _d], "limgain": [_d, I, D, I, D, D, D, _d],
             "fdn": [_d, _d, I, D, D, D, D, D, D, _d, _d], "modal": [I, I, _d, _d, _d, D, _d]}.items():
    getattr(_K, n).argtypes = a; getattr(_K, n).restype = None
def _v(x, n): return np.ascontiguousarray(np.broadcast_to(np.asarray(x, float), (n,)), dtype=np.float64).copy() if np.ndim(x) == 0 else np.ascontiguousarray(x, dtype=np.float64)
def db(x): return 10 ** (np.asarray(x, float) / 20)
def hz(p): return 440 * 2 ** ((np.asarray(p, float) - 69) / 12)
def saw(f, n, ph=0): o = np.empty(n); _K.saw(_v(f, n), n, ph % 1, SR, o); return o
def pulse(f, pw, n, ph=0): o = np.empty(n); _K.pulse(_v(f, n), _v(pw, n), n, ph % 1, SR, o); return o
def syncsaw(f, r, n, ph=0): o = np.empty(n); _K.syncsaw(_v(f, n), _v(r, n), n, ph % 1, SR, o); return o
def sine(f, n, ph=0): return np.sin(2 * np.pi * (np.cumsum(_v(f, n)) / SR + ph))
def _ch(fn, x): return fn(x) if x.ndim == 1 else np.stack([fn(np.ascontiguousarray(c)) for c in x])
def ladder(x, fc, res=.2, drive=1., mode=0):
    def f(c): o = np.empty(len(c)); _K.ladder(_v(c, len(c)), len(c), _v(fc, len(c)), _v(res, len(c)), drive, mode, SR, o); return o
    return _ch(f, x)
def svf(x, fc, q=.7, mode=0):
    def f(c): o = np.empty(len(c)); _K.svf(_v(c, len(c)), len(c), _v(fc, len(c)), _v(q, len(c)), mode, SR, o); return o
    return _ch(f, x)
def hp(x, f, order=2): return signal.sosfilt(signal.butter(order, f, "hp", fs=SR, output="sos"), x)
def lp(x, f, order=2): return signal.sosfilt(signal.butter(order, min(f, SR * .47), "lp", fs=SR, output="sos"), x)
def bp(x, a, b, order=2): return signal.sosfilt(signal.butter(order, [a, b], "bp", fs=SR, output="sos"), x)
def eq(x, *bands):
    """bands: (type,f,gain_db,q) with type pk|ls|hs"""
    sos = []
    for ty, f, g, q in bands:
        A = 10 ** (g / 40); w = 2 * np.pi * f / SR; c = np.cos(w); al = np.sin(w) / (2 * q); s = 2 * np.sqrt(A) * al
        if ty == "pk": b = [1 + al * A, -2 * c, 1 - al * A]; a = [1 + al / A, -2 * c, 1 - al / A]
        elif ty == "ls": b = [A * ((A + 1) - (A - 1) * c + s), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - s)]; a = [(A + 1) + (A - 1) * c + s, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - s]
        else: b = [A * ((A + 1) + (A - 1) * c + s), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - s)]; a = [(A + 1) - (A - 1) * c + s, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - s]
        sos.append(np.r_[b, a] / a[0])
    return signal.sosfilt(np.array(sos), x)
def shape(x, drive, kind="tanh", bias=0., os_=4):
    """oversampled waveshaper"""
    u = signal.resample_poly(x, os_, 1, axis=-1) * drive + bias
    if kind == "tanh": y = np.tanh(u)
    elif kind == "fold": y = np.sin(u * np.pi / 2)
    elif kind == "clip": y = np.clip(u, -1, 1)
    elif kind == "tube": y = np.where(u > 0, 1 - np.exp(-u), -(1 - np.exp(1.6 * u)) / 1.6)
    y = signal.resample_poly(y, 1, os_, axis=-1)[..., :x.shape[-1]]
    return hp(y, 12, 1) if bias else y
def crush(x, bits=8, rate=11025):
    k = max(1, int(SR / rate)); n = x.shape[-1]; i = (np.arange(n) // k) * k
    return np.round(x[..., i] * 2 ** (bits - 1)) / 2 ** (bits - 1)
def compress(x, thr=-18, ratio=3, att=.01, rel=.15, knee=6, key=None, makeup=0, mix=1.):
    k = x if key is None else key; k = np.abs(k).max(0) if k.ndim == 2 else np.abs(k)
    k = np.sqrt(signal.lfilter([1 - np.exp(-1 / (.004 * SR))], [1, -np.exp(-1 / (.004 * SR))], k ** 2) + 1e-20) * 1.3
    g = np.empty(len(k)); _K.comp(np.ascontiguousarray(k), len(k), thr, ratio, att, rel, knee, SR, g)
    return x * (g * db(makeup) * mix + (1 - mix)), g
def limiter(x, ceil_db=-1.2, look=.004, relf=.06, rels=.4):
    u = np.abs(signal.resample_poly(x, 4, 1, axis=-1)).max(0); n = x.shape[-1]
    pk = np.zeros(n); m = u[:n * 4].reshape(-1, 4).max(1); pk[:len(m)] = m
    pk = np.maximum(pk, np.maximum(np.r_[pk[1:], 0], np.r_[0, pk[:-1]]))
    g = np.empty(n); _K.limgain(np.ascontiguousarray(pk), n, float(db(ceil_db)), int(look * SR), relf, rels, SR, g)
    return x * g, g
def fdn(x, size=1., lo=2.5, hi=1.2, fx=3500, mod=6, pre=.02):
    if x.ndim == 1: x = np.stack([x, x])
    p = int(pre * SR); x = np.pad(x, ((0, 0), (p, 0)))[:, :x.shape[1]]
    x = np.ascontiguousarray(x)
    # allpass diffusion ahead of the tank
    for dl, g in ((142, .7), (107, .7), (379, .6), (277, .6)):
        b = np.zeros(dl + 1); b[0] = -g; b[dl] = 1; a = np.zeros(dl + 1); a[0] = 1; a[dl] = -g; x = signal.lfilter(b, a, x)
    x = np.ascontiguousarray(x); l = np.empty(x.shape[1]); r = np.empty(x.shape[1]); _K.fdn(x[0].copy(), x[1].copy(), x.shape[1], size, lo, hi, fx, mod, SR, l, r)
    return np.stack([l, r])
def modal(n, f, a, t):
    o = np.empty(n); f, a, t = [np.ascontiguousarray(v, dtype=float) for v in (f, a, t)]; _K.modal(n, len(f), f, a, t, SR, o); return o
def width(x, w): m = (x[0] + x[1]) / 2; s = (x[0] - x[1]) / 2 * w; return np.stack([m + s, m - s])
def pan(x, p):
    a = (p + 1) * np.pi / 4; g = np.array([[np.cos(a)], [np.sin(a)]]) * np.sqrt(2)
    return (np.stack([x, x]) if x.ndim == 1 else x) * g / (1 if x.ndim == 1 else 1)
def monolow(x, f=120):
    s = (x[0] - x[1]) / 2; m = (x[0] + x[1]) / 2; s = hp(s, f, 2); return np.stack([m + s, m - s])
def adsr(n, a, d, s, r, gate, curve=4.):
    """gate, a, d, r in seconds; total length n samples"""
    t = np.arange(n) / SR; e = np.where(t < a, t / max(a, 1e-5), s + (1 - s) * np.exp(-(t - a) * curve / max(d, 1e-4)))
    i = min(n - 1, int(gate * SR)); lv = e[i]; rel = t > gate; e[rel] = lv * np.exp(-(t[rel] - gate) * 5 / max(r, 1e-4)); return e
def lufs(x):
    """BS.1770 integrated, plus short-term curve"""
    k = signal.sosfilt([[1.53512485958697, -2.69169618940638, 1.19839281085285, 1, -1.69065929318241, .73248077421585], [1, -2, 1, 1, -1.99004745483398, .99007225036621]], signal.resample_poly(x, 160, 147, axis=-1))
    p = np.cumsum(np.pad((k ** 2).sum(0), (1, 0))); sr = 48000
    def win(w, h): i = np.arange(0, k.shape[1] - int(w * sr), int(h * sr)); return (p[i + int(w * sr)] - p[i]) / (w * sr)
    z = win(.4, .1); L = -.691 + 10 * np.log10(z + 1e-12); g = z[L > -70]; r = -.691 + 10 * np.log10(g.mean()) - 10; g = z[(L > -70) & (L > r)]
    return -.691 + 10 * np.log10(g.mean()), -.691 + 10 * np.log10(win(3, .5) + 1e-12)
def truepeak(x): return 20 * np.log10(np.abs(signal.resample_poly(x, 8, 1, axis=-1)).max())
