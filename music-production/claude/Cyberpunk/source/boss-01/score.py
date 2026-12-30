"""THE NAME IT GAVE ITSELF - Cyberpunk Boss 1. F minor, 120 bpm.
The complete composition: every note, dynamic curve and drum hit is written here.

Ideas
  NAME      F-Ab-G / C-Db-B(natural).  The machine's name.  It ends on the tritone and refuses to resolve.
  SLIDE     F minor <-> E major (they share Ab/G#; every other voice sinks a semitone). The machine's harmony.
  HUMAN     a lyrical cello theme in Db major that is absorbed when its last note (Ab) turns into G# over E major.
  RESOLVE   once, at bar 99, the NAME goes B -> C.  Then the coda takes it back.
"""
import numpy as np, random, re
BARS = 108; BEATS = BARS * 4
def B(bar, beat=0.): return (bar - 1) * 4 + beat
# ---------------------------------------------------------------- tempo map
TEMPO = [(0, 120), (B(53), 120), (B(55), 113), (B(67), 114), (B(69), 107), (B(71), 110), (B(73), 120), (B(99), 120), (B(100, 2), 103), (B(101), 112), (BEATS + 16, 110)]
_g = np.arange(0, BEATS + 16, 1 / 64); _bpm = np.interp(_g, [a for a, _ in TEMPO], [b for _, b in TEMPO])
_t = np.r_[0, np.cumsum(60 / _bpm[:-1] / 64)]
def T(beat): return np.interp(beat, _g, _t)           # beat -> seconds
def BT(sec): return np.interp(sec, _t, _g)            # seconds -> beat
LEN = float(T(BEATS))
# ---------------------------------------------------------------- pitch / harmony
_pc = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
def P(s):
    m = re.match(r"([A-G])([#b]?)(-?\d)$", s); return _pc[m[1]] + {"#": 1, "b": -1, "": 0}[m[2]] + 12 * (int(m[3]) + 1)
CH = {"Fm": (5, [5, 8, 0]), "Fm/Ab": (8, [5, 8, 0]), "Fm5": (5, [5, 0]), "E": (4, [4, 8, 11]), "E/G#": (8, [4, 8, 11]), "E/F": (5, [4, 8, 11]), "Db": (1, [1, 5, 8]), "Dbmaj7": (1, [1, 5, 8, 0]), "Db/F": (5, [1, 5, 8]),
      "Bbm": (10, [10, 1, 5]), "Bbm7": (10, [10, 1, 5, 8]), "Csus": (0, [0, 5, 7]), "C": (0, [0, 4, 7]), "C7b9": (0, [0, 4, 10, 1]), "Gb": (6, [6, 10, 1]), "Gbmaj7": (6, [6, 10, 1, 5]), "Ab/C": (0, [8, 0, 3]), "Ab": (8, [8, 0, 3]),
      "Eb": (3, [3, 7, 10]), "Abm": (8, [8, 11, 3]), "Bm": (11, [11, 2, 6]), "Dm": (2, [2, 5, 9]), "F#m": (6, [6, 9, 1]), "F": (5, [5, 9, 0]), "Gm": (7, [7, 10, 2]), "G7": (7, [7, 11, 2, 5]), "G/B": (11, [7, 11, 2]), "Dbadd9": (1, [1, 5, 8, 3]), "Dbm": (1, [1, 4, 8]), "A": (9, [9, 1, 4])}
_h = {}
def H(bar, *ch): _h[bar] = ch
for b, c in {1: "Fm5", 2: "Fm5", 3: "E/F", 4: "C7b9", 5: "Fm", 6: "Fm", 7: "Fm", 8: "Fm", 9: "Fm", 10: "Db/F", 11: "E", 12: "E/G#",
             13: "Fm", 14: "Fm/Ab", 15: "E", 16: "E/G#", 17: "Db", 18: "Bbm", 19: "Csus", 20: "C",
             21: "Fm", 22: "Db/F", 23: "E", 24: "Dbm", 25: "Db", 26: "Gb", 27: "Csus", 28: "C7b9",
             29: "Fm", 30: "Fm", 31: "Abm", 32: "Abm", 33: "Bm", 34: "Bm", 35: "Dm", 36: "E",
             37: "Fm", 38: "Fm", 39: "Fm", 40: "Fm", 41: "Fm", 42: "Fm", 43: "Fm", 44: "Fm",
             45: "Db", 46: "Eb", 47: "Fm", 48: "E", 49: "Db", 50: "Eb", 51: "Gb", 52: "C",
             53: "Fm", 54: "Fm", 55: "Dbadd9", 56: "Ab/C", 57: "Bbm7", 58: "Fm", 59: "Gbmaj7", 60: "Db/F", 61: "Csus", 62: "C",
             63: "Dbadd9", 64: "Ab/C", 65: "Bbm7", 66: "Fm/Ab", 67: "Gbmaj7", 68: "Db/F", 69: "E", 70: "E", 71: "Fm", 72: "E",
             73: "Fm", 74: "E", 75: "F#m", 76: "F", 79: "C", 80: "C7b9",
             81: "Fm", 82: "Fm/Ab", 83: "E", 84: "E/G#", 85: "Db", 86: "Bbm", 87: "Csus", 88: "C",
             89: "Fm", 90: "Db", 91: "Ab/C", 92: "Fm", 93: "E", 94: "G/B", 95: "Csus", 96: "C7b9",
             97: "Db", 98: "Eb", 99: "Fm", 100: "Fm", 101: "Fm5", 102: "Fm5", 103: "E/F", 104: "E/F", 105: "Fm5", 106: "Fm5", 107: "Fm5", 108: "Fm5"}.items(): H(b, (0, c))
H(77, (0, "Gm"), (2, "Gb")); H(78, (0, "Abm"), (2, "G7")); H(92, (0, "Fm"), (2, "Db/F")); H(98, (0, "Eb"), (3, "E"))   # Eb - E - Fm: the SLIDE finally climbs instead of sinking
def chord_at(beat):
    bar = min(BARS, int(beat // 4) + 1); o = beat - (bar - 1) * 4 + 1e-6; c = [n for a, n in _h[bar] if a <= o][-1]; return CH[c]
def near(pc, around):  # pitch of class pc closest to 'around'
    return min((p for p in range(12, 110) if p % 12 == pc), key=lambda p: (abs(p - around), p))
def voicings(b0, b1, n, lo, hi, start):
    """voice-led n-part pads: each change moves every voice as little as it can. yields (beat,dur,[pitches])"""
    ev = []; prev = start
    for bar in range(b0, b1 + 1):
        cs = _h[bar]
        for i, (o, c) in enumerate(cs):
            end = cs[i + 1][0] if i + 1 < len(cs) else 4; root, tones = CH[c]; tones = list(tones); best = None
            pool = [p for p in range(lo, hi + 1) if p % 12 in tones]
            import itertools
            for v in itertools.combinations(pool, n):
                if any(v[k + 1] - v[k] > 12 or v[k + 1] - v[k] < 2 for k in range(n - 1)): continue
                miss = len(set(tones) - {x % 12 for x in v})
                s = sum(abs(a - b) for a, b in zip(v, prev)) + 6 * miss + .4 * abs(np.mean(v) - np.mean(start))
                if best is None or s < best[0]: best = (s, v)
            prev = best[1]; k = B(bar, o)
            if ev and ev[-1][2] == list(prev): ev[-1][1] += end - o
            else: ev.append([k, end - o, list(prev)])
    return ev
# ---------------------------------------------------------------- track store
TR = {}; CC = {}; FX = []
def add(tr, beat, dur, pitch, vel): TR.setdefault(tr, []).append((float(beat), float(dur), int(P(pitch) if isinstance(pitch, str) else pitch), float(np.clip(vel, 1, 127))))
def cc(tr, *pts): CC.setdefault(tr, []).extend((float(a), float(v)) for a, v in pts)
def fx(kind, beat, **k): FX.append((kind, float(beat), k))
R = random.Random(2077)
def line(tr, b0, notes, vel=96, tp=0, leg=1.04, dyn=None, gap=None):
    """a phrased melody. every long note breathes; the arc peaks where the line peaks"""
    ps = [P(n) if isinstance(n, str) else n for _, _, n in notes]; lo, hi = min(ps), max(ps)
    for (o, d, _), p in zip(notes, ps):
        k = .82 + .18 * (p - lo) / max(1, hi - lo); v = vel * k * (1.05 if d >= 2 else .93)
        add(tr, b0 + o, d * leg if gap is None else d - gap, p + tp, v)
        lvl = (dyn if dyn is not None else vel) * k
        if d >= 2: cc(tr, (b0 + o, lvl * .84), (b0 + o + .35, lvl * .72), (b0 + o + d * .72, lvl * 1.08), (b0 + o + d - .05, lvl * .92))
        else: cc(tr, (b0 + o, lvl * .95))
def pad(tr, ev, vel=80, tp=0, swell=None, leg=1.02):
    for k, d, v in ev:
        for i, p in enumerate(v): add(tr, k, d * leg, p + tp, vel * (1 + .05 * (i == len(v) - 1)))
    if swell: cc(tr, *swell)
# ---------------------------------------------------------------- themes
MOTTO = [(0, 2, "F4"), (2, .5, "Ab4"), (2.5, 1.5, "G4"), (4, 2, "C5"), (6, .5, "Db5"), (6.5, 1.5, "B4")]
A1 = [(0, 3, "F4"), (3, .5, "Ab4"), (3.5, .5, "G4"), (4, 3, "C5"), (7, .5, "Db5"), (7.5, .5, "C5"), (8, 4.9, "B4"), (13, 1, "G#4"), (14, 1, "B4"), (15, 1, "E5")]
A2 = [(16, 3, "F5"), (19, .5, "Gb5"), (19.5, .5, "F5"), (20, 3, "Db5"), (23, .5, "C5"), (23.5, .5, "Bb4"), (24, 2, "C5"), (26, 2, "F5"), (28, 3.6, "E5")]
THEME = A1 + A2
A2v = [(16, 3, "F5"), (19, .5, "Gb5"), (19.5, .5, "F5"), (20, 2, "Db5"), (22, 1, "Bb4"), (23, .5, "Db5"), (23.5, .5, "F5"), (24, 1.5, "G5"), (25.5, .5, "F5"), (26, 2, "F5"), (28, 2, "E5"), (30, 1.7, "C5")]
HUMAN = [(0, 3, "Ab3"), (3, 1, "C4"), (4, 1.5, "Eb4"), (5.5, .5, "Db4"), (6, 2, "C4"), (8, 3, "Db4"), (11, 1, "F4"), (12, 1.5, "Ab4"), (13.5, .5, "G4"), (14, 2, "F4"),
         (16, 2, "F4"), (18, 2, "Bb4"), (20, 2.5, "Ab4"), (22.5, .5, "Gb4"), (23, 1, "Db4"), (24, 2.5, "F4"), (26.5, 1.5, "G4"), (28, 2, "E4"), (30, 1, "G4"), (31, 1, "Bb4")]
HUMAN2 = [(0, 2, "C5"), (2, 1, "Ab4"), (3, 1, "C5"), (4, 1.5, "Eb5"), (5.5, .5, "Db5"), (6, 1.5, "C5"), (7.5, .5, "Eb5"), (8, 2.5, "F5"), (10.5, .5, "Eb5"), (11, 1, "Db5"), (12, 1.5, "Ab5"), (13.5, .5, "G5"), (14, 2, "F5"),
          (16, 1.5, "F5"), (17.5, .5, "Gb5"), (18, 2, "Bb5"), (20, 2, "Db6"), (22, 1, "C6"), (23, 1, "Bb5"), (24, 9.5, "Ab5")]
DESCANT = [(0, 3, "Ab5"), (3, 1, "C6"), (4, 1.5, "Eb6"), (5.5, .5, "Db6"), (6, 2, "C6"), (8, 3, "B5"), (11, 1, "E6"), (12, 1.5, "G#6"), (13.5, .5, "F#6"), (14, 2, "E6"),
           (16, 2, "F6"), (18, 2, "Ab5"), (20, 3, "Db6"), (23, .5, "C6"), (23.5, .5, "Bb5"), (24, 2, "C6"), (26, 2, "F6"), (28, 3.5, "E6")]
CHASE = [(0, 1.5, "F5"), (1.5, .5, "Eb5"), (2, 1, "Db5"), (3, 1, "Ab4"), (4, 1.5, "G5"), (5.5, .5, "F5"), (6, 2, "Eb5"), (8, 1.5, "Ab5"), (9.5, .5, "G5"), (10, 1, "F5"), (11, 1, "C5"), (12, 1.5, "B5"), (13.5, .5, "G#5"), (14, 2, "E5"),
         (16, 2.5, "Ab5"), (18.5, .5, "Bb5"), (19, 1, "F5"), (20, 2.5, "Bb5"), (22.5, .5, "Ab5"), (23, 1, "G5"), (24, 2, "Db6"), (26, 1, "Bb5"), (27, 1, "Gb5"), (28, 2, "C6"), (30, .75, "E5")]

# ================================================================ 1  BOOT  bars 1-4
for t_, p, v in [("tuba", "F1", 118), ("btbn", "F1", 118), ("btbn", "C2", 105), ("cb", "F1", 110), ("vc", "F2", 105), ("tbn", "C3", 112)]: add(t_, B(1), 6.2 if p[0] == "C" else 7.6, p, v)   # the C lets go so the tritone lands bare
for t_ in ("tuba", "btbn", "tbn"): cc(t_, (0, 122), (1.5, 74), (6, 96), (8, 60), (12, 50), (15.8, 112))
cc("cb", (0, 115), (3, 70), (8, 80), (15.8, 110)); cc("vc", (0, 115), (3, 70), (8, 80), (15.8, 110))
line("horn", 0, MOTTO, 112, 0, dyn=116); line("tbn", 0, MOTTO, 104, -12, dyn=104)
line("bell", 0, MOTTO, 84, 12); line("dchoir", 0, MOTTO, 74, 0)
for k, d, v in [(8, 4, ["E3", "B3", "E4", "G#4"]), (12, 4, ["E3", "Bb3", "Db4", "G4"])]:
    for p in v: add("tbn", k, d, p, 84); add("ahh", k, d, P(p) + 12, 90)
for p in ("G#5", "B5"): add("vln1t", 8, 4, p, 84); add("vln2t", 8, 4, P(p) - 5 if p == "B5" else P("E5"), 80)
add("vln1t", 12, 3.8, "Bb5", 92); add("vln2t", 12, 3.8, "Db5", 92); add("vlat", 8, 4, "B4", 80); add("vlat", 12, 3.8, "E4", 92)
for t_ in ("vln1t", "vln2t", "vlat"): cc(t_, (8, 40), (15.8, 118))
cc("ahh", (8, 60), (12, 74), (15.7, 118))
add("btbn", 8, 7.6, "F1", 100); add("tuba", 8, 7.6, "F1", 100); add("cb", 8, 4, "F1", 90); add("cb", 12, 3.8, "C2", 96); add("vc", 8, 4, "E3", 90); add("vc", 12, 3.8, "C2", 96)
for k, p in ((0, "F2"), (0, "C2"), (4, "F2"), (6.5, "B2"), (8, "F2")): add("timp", k, 1, p, 122 if k == 0 else 92)
for i in range(16): add("timp", 12 + i * .25, .3, "C3", 40 + i * 5)
for p in ("F1", "C2", "F2", "C3"): add("piano", 0, 8, p, 120)
fx("impact", 0, gain=1.); fx("subdrop", 0, f0=88, f1=29, dur=3.); fx("riser", 8, beats=8, gain=.9); fx("revcym", 16, gain=.8); fx("glitch", 7, beats=1); fx("glitch", 15, beats=1)
# ================================================================ drums helper
def pat(tr, bar, s, vel=100, p=0, acc=None, dur=.2):
    """16-step string: 1-9 = level, . = rest"""
    st = 4 / len(s)
    for i, c in enumerate(s):
        if c != ".": add(tr, B(bar, i * st), dur, p, vel * (int(c) / 9) ** .8)
def four(b0, b1, ghosts=None):
    for b in range(b0, b1 + 1):
        g = (ghosts or {}).get(b)
        pat("kick", b, g or "9...9...9...9...", 118)
# ================================================================ bass riffs (the NAME is hidden in the groove)
def riff(bar, var=0, vel=104, tr="bass", tp=0):
    F, Ab, G, C, Db, Bn, Gb = (P(x) for x in ("F1", "Ab1", "G1", "C2", "Db2", "B1", "Gb1"))
    odd = {0: [(0, 1.6, F, 9), (3, .8, F, 6), (4, 1, F + 12, 4), (6, 1.7, F, 8), (8, .8, F, 5), (10, 1, F + 12, 7), (11, .8, F, 6), (13, .9, Ab, 8), (14.02, 1.9, G, 9)],
           1: [(0, 1.6, F, 9), (3, .8, F, 7), (5, .8, F, 5), (6, 1.7, F, 8), (9, .8, F + 12, 6), (10, .8, F, 6), (12, .9, Ab, 8), (13, .9, Bn, 7), (14, 1.8, G, 9)],
           2: [(0, .9, F, 9), (1, .8, F, 5), (3, .9, F, 7), (4, .9, F, 5), (6, .9, F, 8), (7, .8, F, 5), (9, .9, F, 7), (10, .9, F + 12, 6), (12, .9, Ab, 9), (13, .8, G, 7), (14, .9, Ab, 8), (15, .8, G, 7)]}[var]
    even = {0: [(0, 1.6, C, 9), (3, .8, C, 6), (6, 1.7, C, 8), (8, .8, F, 5), (9, .8, F, 6), (11, .9, Db, 8), (12, 3.6, Bn, 9)],
            1: [(0, 1.6, C, 9), (2, .8, F, 5), (3, .8, C, 7), (6, 1.2, Db, 9), (8, 1.6, Bn, 8), (11, .8, F, 6), (12, .9, Gb, 9), (14, 1.8, Gb, 8)],
            2: [(0, .9, C, 9), (1, .8, C, 5), (3, .9, C, 7), (5, .9, Db, 8), (6, .9, C, 6), (8, 1.8, Bn, 9), (11, .8, Bn, 6), (12, .9, F, 8), (13, .8, Ab, 7), (14, .9, G, 8), (15, .8, Gb, 9)]}[var]
    for s, d, p, v in (odd if bar % 2 else even): add(tr, B(bar, s / 4), d / 4, p + tp, vel * (v / 9) ** .6)
def drive(bar, style=0, vel=102):
    """root-driven sixteenths under the themes; accents move so the bar never mirrors the last one"""
    steps = {0: "9.67.6.95.7.8.6.", 1: "9.76.8.67.9.6.75", 2: "97.68.769.678.76", 3: "9..6..8..7..9.6."}[style]
    for i, c in enumerate(steps):
        if c == ".": continue
        root = chord_at(B(bar, i / 4))[0]; r = near(root, 31); r = r if r >= 28 else r + 12; up = (i in (5, 10, 13) and style != 3) or (i == 15 and bar % 4 == 0)
        add("bass", B(bar, i / 4), .23 if style else .27, r + (12 if up else 0), vel * (int(c) / 9) ** .7)
def arp(tr, b0, b1, shape, vel=80, lo=60, div=.25, span=2, gate=.8, f=None):
    """racing figure: 'shape' indexes chord tones, its length is chosen to fall across the bar line"""
    n = int((b1 - b0) / div)
    for i in range(n):
        k = b0 + i * div; root, tones = chord_at(k); pool = sorted(p for p in range(lo, lo + 12 * span + 5) if p % 12 in tones); s = shape[i % len(shape)]
        if s is None: continue
        a = 1. if i % len(shape) == 0 else .72 + .16 * (i % 4 == 0); add(tr, k, div * gate, pool[s % len(pool)] + 12 * (s // len(pool)), vel * a * (f(k) if f else 1))
def ost(tr, b0, b1, pattern, reg, vel, f=None, dur=.22):
    """string/spiccato ostinato from (tone index | None) with metric accents"""
    n = int((b1 - b0) * 4)
    for i in range(n):
        k = b0 + i / 4; s = pattern[i % len(pattern)]
        if s is None: continue
        root, tones = chord_at(k); q = sorted(near(t, reg) for t in tones); q = q + [x + 12 for x in q]
        a = 1.12 if i % 8 in (0, 3, 6) else .8; add(tr, k, dur, q[s % len(q)], vel * a * (f(k) if f else 1))
ramp = lambda a, b, x, y: (lambda k: x + (y - x) * np.clip((k - a) / (b - a), 0, 1))
# ================================================================ 2  THE GRID WAKES  bars 5-12
four(5, 12, {8: "9...9...9...9.6.", 12: "9...9...9..69.69"})
for b in range(5, 13): riff(b, [0, 0, 0, 0, 1, 1, 0, 0][b - 5], 88 + (b - 5) * 2, tp=-1 if b >= 11 else 0)   # bars 11-12: the whole riff sinks a semitone = SLIDE
hats = ["..5...5...5...5.", "..5...5...5..45.", "..7..45...7...53", "..7.4.5...7.4.54", "4.7.4.6.4.7.4.64", "4.7.4.6.4.7.3454", "4.7.4.6.4.7.4.64", "4.7.446.4.734454"]
for b in range(5, 13): pat("hat", b, hats[b - 5], 84)
for b in (7, 8, 9, 10, 11): pat("ohat", b, "..6...6...6...6." if b > 8 else "......6.......6.", 74)
for b in range(5, 13): pat("anvil", b, ["......7.........", "......7....5....", "...4..8.........", "......7..3...6..", "......8....5....", "..4...7.......5.", "......8....5....", "...5..8..4..6.7."][b - 5], 92)
for b in range(9, 13): pat("clap", b, "....8.......8...", 92)
arp("arp1", B(7), B(13), [0, 2, 4, 1, 3, 5, 2], 66, 53, f=ramp(B(7), B(13), .55, 1))
pad("spad", voicings(5, 12, 3, 48, 68, (48, 53, 60)), 64)
line("dchoir", B(9), A1[:7], 92, 0); line("ahh", B(9), A1[:7], 84, 0, dyn=80); line("uhh", B(9), A1[:7], 88, -12, dyn=84)
ost("vlas", B(9), B(13), [0, None, 1, 0, None, 2, 0, 1], 55, 66, ramp(B(9), B(13), .7, 1.1)); ost("vcs", B(9), B(13), [0, None, 0, 0, None, 0, 0, None], 43, 72, ramp(B(9), B(13), .7, 1.1))
for p in ("E3", "B3", "E4"): add("horn", B(12), 3.9, p, 92)
for p in ("E2", "B2"): add("btbn", B(12), 3.9, p, 92)
cc("horn", (B(12), 40), (B(12, 3.8), 118)); cc("btbn", (B(12), 40), (B(12, 3.8), 118)); add("cb", B(11), 7.9, "E1", 80); cc("cb", (B(11), 50), (B(12, 3.8), 100))
add("timp", B(9), 1, "F2", 88); add("timp", B(11), 1, "E2", 92)
for i, v in enumerate([60, 70, 82, 96, 110, 118]): add("timp", B(12, 2.5 + i * .25), .3, "B2", v)
fx("impact", B(5), gain=.55); fx("riser", B(11), beats=8, gain=.7); fx("revcym", B(13), gain=.7); fx("sweepdown", B(5), beats=6, gain=.5)
# ================================================================ 3  IT SPEAKS ITS NAME  bars 13-28
four(13, 28, {16: "9...9...9...9..6", 20: "9...9..69...9.77", 24: "9...9...9..69...", 28: "9...9...8.8.8888"})
for b in range(13, 29): drive(b, [0, 0, 1, 0, 1, 0, 1, 2][(b - 13) % 8], 98 if b < 21 else 104)
for b in range(13, 29):
    pat("hat", b, ["4.6.4.6.4.6.4.64", "4.6.4.634.6.4.6.", "4.6.4.6.4.6.4454", "4.634.6.4.6.4.64"][(b * 3) % 4] if b < 21 else ["4364436443644364", "4364436443644465", "4364436543644364", "4364436443654565"][(b * 3) % 4], 82)
    pat("ohat", b, "..7...7...7...7.", 78); pat("clap", b, "....9.......9..." if b % 4 else "....9.......9.35", 104)
    pat("anvil", b, ["......7....5....", "...4......7.....", "......7.......5.", "...5..7..4..6..."][(b - 13) % 4], 88)
    if b >= 21: pat("ride", b, "7...6...7...6...", 74)
line("horn", B(13), THEME, 108, 0, dyn=104); line("tbn", B(13), THEME, 104, -12, dyn=100)
arp("arp1", B(13), B(21), [0, 2, 4, 1, 3, 5, 2], 78, 53); arp("arp2", B(17), B(29), [5, 4, 2, 3, 1], 60, 65, f=ramp(B(17), B(21), .5, 1)); arp("arp1", B(21), B(29), [0, 3, 1, 4, 2, 5, 3, 6, 4, 2, 1], 84, 53)
V = voicings(13, 20, 4, 48, 72, (48, 53, 60, 68)); pad("ooh", V, 76, swell=[(B(13), 58), (B(16), 74), (B(18), 84), (B(20, 3.8), 100)])
pad("spad", V, 70)
V = voicings(21, 28, 4, 53, 76, (53, 60, 65, 72)); pad("ahh", V, 92, swell=[(B(21), 92), (B(22), 78), (B(24), 100), (B(26), 92), (B(28, 3.5), 120)]); pad("spad", V, 78)
pad("uhh", voicings(21, 28, 2, 38, 58, (41, 53)), 88, swell=[(B(21), 90), (B(28, 3.5), 112)])
ost("vlas", B(13), B(21), [0, 1, 2, 0, 1, 2, 0, 2], 55, 78); ost("vcs", B(13), B(29), [0, 0, None, 0, 0, None, 0, 0], 43, 84); ost("vln2s", B(17), B(29), [0, 1, 3, 2, 1, 3, 1, 2], 66, 78, ramp(B(17), B(21), .7, 1)); ost("vlas", B(21), B(29), [0, 1, 2, 0, 1, 2, 3, 1], 57, 88)
A_v2 = A1 + A2v
line("tpt", B(21), A_v2, 106, 0, dyn=106); line("horn", B(21), A_v2, 106, -12, dyn=108)
for bar, vs in {21: ("F3", "C4"), 22: ("F3", "Db4"), 23: ("E3", "B3"), 24: ("E3", "G#3"), 25: ("F3", "Db4"), 26: ("Gb3", "Db4"), 27: ("F3", "C4"), 28: ("E3", "Bb3")}.items():
    for p in vs: add("tbn", B(bar), 3.9, p, 100)
for bar in range(13, 29):
    r = near(chord_at(B(bar))[0], 31); r = r if r >= 28 else r + 12; add("cb", B(bar), 3.95, r, 86)
    if bar >= 21: add("btbn", B(bar), 3.7, r + 12 if r < 29 else r, 104); add("tuba", B(bar), 3.7, max(r, 28), 100)
for b in range(21, 29): cc("tbn", (B(b), 112), (B(b, .6), 80), (B(b, 3.7), 104)); cc("btbn", (B(b), 114), (B(b, .6), 82), (B(b, 3.6), 106)); cc("tuba", (B(b), 110), (B(b, .6), 82), (B(b, 3.6), 104))
cc("cb", (B(13), 80), (B(20), 96), (B(28, 3.8), 112))
line("vln1", B(25), [(0, 3, "Ab5"), (3, 1, "F5"), (4, 3, "Bb5"), (7, 1, "Db6"), (8, 2, "C6"), (10, 2, "Bb5"), (12, 3.5, "G5")], 98, dyn=104)
line("vln2", B(25), [(0, 3, "Ab4"), (3, 1, "F4"), (4, 3, "Bb4"), (7, 1, "Db5"), (8, 2, "C5"), (10, 2, "Bb4"), (12, 3.5, "G4")], 94, dyn=100)
for k, p, v in ((B(13), "F2", 118), (B(15), "E2", 104), (B(17), "Db3", 100), (B(19), "C3", 100), (B(21), "F2", 122), (B(23), "E2", 112), (B(25), "Db3", 110), (B(27), "C3", 112)): add("timp", k, 1, p, v)
for bar in (16, 20, 24): pat("timp", bar, "............5678" if bar != 20 else "........4.5.6789", 108, P("C3") if bar == 20 else P("E3"))
for i in range(12): add("timp", B(28, 1 + i * .25), .3, "C3", 56 + 5.5 * i)
pat("tom", 20, "..........7.5.79", 108, 43); pat("tom", 28, "....7..5..7.7979", 112, 43); pat("tom", 24, ".............779", 100, 45)
for k, g in ((B(13), .9), (B(21), 1.)): fx("impact", k, gain=g); fx("crash", k, gain=g)
fx("crash", B(17), gain=.6); fx("crash", B(25), gain=.7); fx("revcym", B(21), gain=.8); fx("riser", B(27), beats=8, gain=.8); fx("glitch", B(16, 3), beats=1); fx("glitch", B(24, 3.5), beats=.5); fx("sweepdown", B(21), beats=6, gain=.5)
add("bell", B(15), 3, "B5", 78); add("bell", B(16), 3, "E6", 66); add("bell", B(23), 3, "B5", 84)
# ================================================================ 4  THE SCAN  bars 29-36   (the NAME cell chained upward in minor thirds)
CELL = lambda a, b_, c: [(0, 1.5, a), (1.5, .5, b_), (2, 5.8, c)]
for bar, cell, tr in ((29, ("F4", "Ab4", "G4"), "horn"), (31, ("Ab4", "B4", "Bb4"), "horn"), (33, ("B4", "D5", "C#5"), "tpt")):
    line(tr, B(bar), CELL(*cell), 92, dyn=86 + (bar - 29) * 4); line("dchoir", B(bar, 4), [(0, 1, cell[0]), (1, .5, cell[1]), (1.5, 2.4, cell[2])], 84 + (bar - 29) * 3, 12 if bar < 33 else 0)
    line("fract", B(bar), [(0, 7.8, cell[0])], 84, 0, dyn=90)
line("tpt", B(35), [(0, 1, "D5"), (1, .5, "F5"), (1.5, 2.4, "E5"), (4, 2.6, "G#5")], 108, dyn=112); line("horn", B(35), [(0, 1, "D4"), (1, .5, "F4"), (1.5, 2.4, "E4"), (4, 2.6, "G#4")], 108, dyn=112)
for bar, r, th, ps in ((29, "F1", 8, ("F5", "Ab5")), (31, "Ab1", 8, ("Ab5", "B5")), (33, "B1", 8, ("B5", "D6")), (35, "D2", 4, ("D6", "F6")), (36, "E1", 2.6, ("E6", "G#6"))):
    add("reese", B(bar), th, r, 90 + bar - 29); add("cb", B(bar), th, r if P(r) >= 28 else P(r) + 12, 84)
    for p, t_ in zip(ps, ("vln2t", "vln1t")): add(t_, B(bar), th * 1.01, p, 84)
    add("vlat", B(bar), th * 1.01, P(ps[0]) - 12, 80); add("vct", B(bar), th * 1.01, P(ps[1]) - 24, 84)
for t_ in ("vln1t", "vln2t", "vlat", "vct"): cc(t_, (B(29), 34), (B(33), 66), (B(36, 2.5), 124))
cc("cb", (B(29), 60), (B(36, 2.5), 118))
for b in range(29, 37): pat("hat", b, ["3...2...4...2..3", "3...2..34...2.3.", "3.3.2.3.4.3.2.33", "3.3.2.334.3.2333"][min(3, (b - 29) // 2)] if b < 36 else "555577779.......", 84)
for b, s in ((29, "9.........7....."), (30, "9.....6........."), (31, "9.........7....."), (32, "9.....6...7....."), (33, "9.......7.7....."), (34, "9.....6...7...6."), (35, "9...9...9...9..."), (36, "9.9.9999..9.....")): pat("kick", b, s, 112)
for b, s in ((30, "............8..."), (32, "............8..."), (34, "............8.57"), (35, "....7.......7..."), (36, "4.5.6789..9.....")): pat("snare", b, s, 110)
for b in range(29, 36): pat("anvil", b, ["....6......4....", "..5.......6.....", "....6...3......5", ".......5....6..."][b % 4], 80)
arp("arp1", B(29), B(36, 2.5), [0, 1, 2, 3, 4, 5, 4, 3, 2], 80, 53, f=ramp(B(29), B(36), .55, 1.1)); arp("arp2", B(31), B(36, 2.5), [0, None, 3, 1, None, 4, 2], 70, 65, f=ramp(B(31), B(36), .5, 1.1))
for i in range(10): add("timp", B(36, i * .25), .3, "E3", 66 + 6 * i)
fx("impact", B(29), gain=.5); fx("subdrop", B(29), f0=70, f1=29, dur=2.2); fx("riser", B(33), beats=14.5, gain=1.); fx("shard", B(36, 2.5), gain=1.)
# ================================================================ 5  ASSAULT  bars 37-52
four(37, 52, {40: "9...9...9..69.6.", 42: "9...9..69...9...", 44: "9...9...9.6.9696", 48: "9...9...9...9..7", 50: "9..69...9..69...", 52: "9...9...9.......", 38: "9...9...9...9..6"})
for b in range(37, 45): riff(b, [0, 0, 1, 1, 0, 0, 2, 2][b - 37], 118)
for b in range(45, 53):
    if b < 52: drive(b, [1, 0, 2, 1, 1, 0, 2][b - 45], 112)
for i, (p, v) in enumerate([("C1", 9), ("C2", 6), ("C1", 8), ("E1", 8), ("G1", 7), ("C2", 9)]): add("bass", B(52, [0, .75, 1, 1.5, 1.75, 2][i]), .24 if i < 5 else .6, P(p) + (12 if P(p) < 28 and i != 0 else 0), 112 * v / 9)
for b in range(37, 53):
    if b < 52: pat("hat", b, ["5364536453645364", "5364536453655365", "5364546453645374", "5364536454645567"][(b * 5 + b // 4) % 4], 88); pat("ohat", b, "..8...8...8...8.", 86)
    else: pat("hat", b, "53645364........", 88)
    pat("clap", b, "....9.......9..." if b % 2 else "....9..4....9...", 112) if b != 52 else pat("clap", b, "....9...........", 112)
    pat("snare", b, "....9.......9..." if b != 52 else "....9.6799......", 104)
    pat("anvil", b, ["...7..8....6..7.", "......8...7...5.", "...7..8..6....7.", "..6...8....7.68."][(b - 37) % 4] if b < 52 else "...7..8.........", 98)
    pat("sheet", b, "..........8....." if b % 4 == 2 else ("....5..........." if b % 4 == 0 else "................"), 92)
    if b >= 45 and b != 52: pat("ride", b, "8.5.7.5.8.5.7.5.", 78)
STAB = {37: [(0, "Fm"), (1.5, "Fm")], 38: [(0, "Csus"), (2.75, "Db"), (3, "B5")], 39: [(0, "Fm"), (3, "Gb")], 40: [(1.5, "Db"), (2, "B5")], 41: [(0, "Fm"), (1.5, "Fm"), (3.25, "Ab"), (3.5, "Gm")], 42: [(0, "Csus"), (2.75, "Db"), (3, "B5")], 43: [(0, "Fm"), (.75, "Fm"), (1.5, "Fm"), (3, "Ab"), (3.5, "Ab")], 44: [(0, "Csus"), (1.25, "Db"), (2, "B5"), (3, "Fm"), (3.5, "Gb"), (3.75, "Gb")]}
VO = {"Fm": ("F2", "C3", "F3", "Ab3", "C4", "F4"), "Csus": ("C2", "C3", "F3", "G3", "C4", "F4"), "Db": ("Db2", "Db3", "F3", "Ab3", "Db4", "F4"), "B5": ("B1", "B2", "E3", "G#3", "B3", "E4"), "Gb": ("Gb2", "Db3", "Gb3", "Bb3", "Db4", "Gb4"), "Ab": ("Ab2", "Eb3", "Ab3", "B3", "Eb4", "Ab4"), "Gm": ("G2", "D3", "G3", "Bb3", "D4", "G4")}
for bar, l in STAB.items():
    for o, c in l:
        v = VO[c]; w = 122 if o in (0, 3, 2) else 108
        add("btbns", B(bar, o), .3, v[0], w); add("btbns", B(bar, o), .3, v[1], w - 6)
        for p in v[2:4]: add("tbns", B(bar, o), .3, p, w)
        for p in v[4:]: add("horns", B(bar, o), .3, p, w)
        add("tpts", B(bar, o), .28, P(v[5]) + 12 if P(v[5]) + 12 <= 80 else v[5], w - 4)
        if o in (0, 3, 2): add("tuba", B(bar, o), .7, max(28, P(v[0])), w); add("timp", B(bar, o), .5, near(P(v[0]) % 12, 41), w - 8); [add("stabch", B(bar, o), .55, P(p) + 12, w) for p in v[2:]]
cc("tuba", (B(37), 118), (B(44), 118))
DIM = lambda k, tr, tp, v: [add(tr, k + o, d, P(p) + tp, v * a) for o, d, p, a in ((0, .5, "F5", 1), (.5, .25, "Ab5", .8), (.75, .7, "G5", .92), (1.5, .5, "C6", 1.05), (2, .25, "Db6", .85), (2.25, 1.6, "B5", 1.1))]
DIM(B(37, 2), "lead", 0, 100); DIM(B(39, 1), "lead", 0, 104); DIM(B(41, 2), "lead", 0, 106); DIM(B(41, 2), "dchoir", -12, 100); DIM(B(43, .5), "lead", 0, 110); DIM(B(43, .5), "dchoir", -12, 104)
for k, ps in ((B(43, 3), ("Ab5", "G5", "F5", "G5")), (B(44, 0), ("C6", "Db6", "C6", "B5", "G5", "Ab5", "B5", "C6", "Db6", "C6", "Db6", "E6", "F6", "E6", "Db6", "C6"))):
    for i, p in enumerate(ps): add("lead", k + i * .25, .24, p, 88 + 1.2 * i)
arp("arp1", B(37), B(45), [0, 2, 4, 1, 5, 3, 4], 72, 53, f=lambda k: .6 + .4 * ((k - B(37)) % 16) / 16); arp("arp2", B(41), B(52, 2), [5, 3, 4, 1, 2], 66, 65); arp("arp1", B(45), B(52, 2), [0, 3, 1, 4, 2, 5, 3, 6, 4, 2, 1], 82, 53)
ost("vlas", B(41), B(45), [0, 0, 1, 0, 0, 2, 0, 1], 55, 92); ost("vcs", B(37), B(45), [0, None, None, 0, None, None, 0, None], 41, 96)
ost("vcs", B(45), B(52, 2), [0, 0, 1, 0, 0, 2, 0, 1], 45, 96); ost("vlas", B(45), B(52, 2), [0, 1, 2, 0, 1, 2, 3, 1], 57, 94)
line("lead", B(45), CHASE, 104, 0); line("vln1", B(45), CHASE, 108, 0, dyn=112); line("vln2", B(45), CHASE, 104, -12, dyn=108); line("tpt", B(49), [(o - 16, d, n) for o, d, n in CHASE if o >= 16], 106, -12 if False else 0, dyn=108)
line("horn", B(45), [(o, d, P(n) - 12) for o, d, n in CHASE], 108, 0, dyn=110)
V = voicings(45, 52, 4, 53, 76, (56, 61, 65, 73)); pad("ahh", [e for e in V], 98, swell=[(B(45), 96), (B(48), 110), (B(51), 122), (B(52, 2), 122)]); pad("spad", V, 80); pad("uhh", voicings(45, 52, 2, 38, 58, (44, 53)), 92, swell=[(B(45), 96), (B(51), 116)])
for bar in range(45, 53):
    r = near(chord_at(B(bar))[0], 31); r = r if r >= 28 else r + 12; L_ = 3.8 if bar < 52 else 2.3
    add("btbn", B(bar), L_, r + 12 if r < 31 else r, 110); add("tuba", B(bar), L_, r, 106); add("cb", B(bar), L_, r, 100)
    for p in (near(chord_at(B(bar))[1][0], 52), near(chord_at(B(bar))[1][2], 57)): add("tbn", B(bar), L_, p, 104)
    for t_ in ("tbn", "btbn", "tuba"): cc(t_, (B(bar), 118), (B(bar, .6), 86), (B(bar, L_ - .1), 110))
    add("timp", B(bar), 1, near(chord_at(B(bar))[0], 41), 112)
cc("cb", (B(45), 100), (B(52), 116))
pat("tom", 40, "..........7.6.79", 112, 43); pat("tom", 44, "....7..7..7.8989", 116, 43); pat("tom", 48, "..........667789", 112, 45); pat("tom", 51, "............7789", 112, 43); pat("tom", 52, "....7.779.......", 118, 41)
for k, g in ((B(37), 1.25), (B(45), 1.)): fx("impact", k, gain=g); fx("crash", k, gain=g)
fx("crash", B(41), gain=.7); fx("crash", B(49), gain=.8); fx("subdrop", B(37), f0=95, f1=29, dur=1.6); fx("glitch", B(38, 3), beats=1); fx("glitch", B(42, 3), beats=1); fx("glitch", B(40, 2.5), beats=1.5); fx("revcym", B(45), gain=.8); fx("sweepdown", B(37), beats=8, gain=.6); fx("revcym", B(53), gain=.9); fx("riser", B(51), beats=6.5, gain=.7)
# the machine's mouth: a vowel-shaped growl that answers in the gaps
def growl(k, seq, v=108):
    for o, d, p in seq: add("growl", k + o, d, p, v)
growl(B(38), [(.5, .7, "F2"), (1.5, .5, "Ab2"), (2, .6, "G2")]); growl(B(39, 2), [(0, .45, "F2"), (.5, .45, "F2")], 98); growl(B(40), [(0, .9, "C3"), (2.5, 1.4, "B2")]); growl(B(42), [(.5, .45, "F2"), (1, .45, "F2"), (1.5, 1.1, "Ab2")]); growl(B(44), [(.25, .45, "C3"), (.75, .45, "Db3"), (2.25, .7, "B2")], 116)
for b in range(46, 52, 2): growl(B(b, 2.5), [(0, .45, chord_at(B(b))[0] + 36), (.5, .9, chord_at(B(b))[0] + 36)], 92)
for b in (82, 84, 86, 88): growl(B(b, 2.5), [(0, .45, chord_at(B(b))[0] + 36), (.5, .9, chord_at(B(b))[0] + 36)], 98)
for b in (89, 90, 91, 92, 95, 96): r_ = near(chord_at(B(b))[0], 41); growl(B(b, 1), [(0, .9, r_), (2.25, .6, r_), (2.9, .45, r_ + 12)], 112)
growl(B(93, .5), [(0, 3.3, "E2")], 104); growl(B(104), [(2, 1.8, "B1")], 70)
# ================================================================ 6  THE HUMAN SIGNAL  bars 53-72
fx("impact", B(53), gain=1.1); fx("subdrop", B(53), f0=80, f1=29, dur=4.); fx("crash", B(53), gain=.8)
for p in ("F1", "C2", "F2"): add("piano", B(53), 8, p, 108)
add("reese", B(53), 7.5, "F1", 70); line("souls", B(53), [(0, 8.3, "C4"), (0, 8.3, "F3")], 86, dyn=84); add("tub", B(53), 4, "F4", 100); add("tub", B(54), 4, "C4", 80)
for b in range(53, 71):  # heartbeat
    if b >= 54: pat("heart", b, "9..5............" if b % 2 == 0 else "8..4......3.....", 88 if b < 63 else 100)
line("vcsolo", B(55), HUMAN, 92, 0, 1.06, dyn=88)
for tr, vs, v in (("spad", voicings(55, 62, 4, 53, 74, (53, 56, 61, 68)), 62), ("ooh", voicings(55, 62, 3, 48, 68, (53, 56, 61)), 60)): pad(tr, vs, v)
cc("ooh", (B(55), 34), (B(59), 58), (B(60), 50), (B(62, 3.5), 66))
for bar in range(55, 71):
    r = near(chord_at(B(bar))[0], 31); r = r if r >= 28 else r + 12; add("cb", B(bar), 4, r, 70); add("subs", B(bar), 3.9, r, 78)
cc("cb", (B(55), 44), (B(62), 60), (B(68), 88), (B(69), 100), (B(70, 3), 50))
arp("glass", B(55), B(69), [0, 3, 5, 2, 4, 6, 3], 50, 65, .5, 2, 1.6, f=lambda k: .8 + .35 * np.sin((k - B(55)) / 14 * np.pi))
for k, p, v in ((B(57), "Bb3", 62), (B(59), "Gb3", 66), (B(61), "C4", 60), (B(63), "Db3", 72), (B(65), "Bb2", 72), (B(67), "Gb2", 78)): add("piano", k, 6, p, v); add("piano", k + .02, 6, P(p) + 12, v - 10); add("piano", k + 2, 4, near(chord_at(k)[1][2], 72), v - 14)
line("vln1", B(63), HUMAN2, 98, 0, 1.06, dyn=98); line("vln2", B(63), [(o, d, P(n) - 12) for o, d, n in HUMAN2[:-1]] + [(24, 9.4, "B4")], 92, 0, 1.05, dyn=92)
line("horn", B(63), [(0, 4, "F4"), (4, 2, "Eb4"), (6, 2, "Ab4"), (8, 2, "Ab4"), (10, 2, "F4"), (12, 2, "C4"), (14, 2, "F4"), (16, 2, "Db4"), (18, 2, "Gb4"), (20, 2, "F4"), (22, 2, "Ab4"), (24, 7.5, "G#4")], 88, 0, 1.03, dyn=80)
line("vcsolo", B(63), [(0, 2, "F3"), (2, 2, "Ab3"), (4, 4, "C4"), (8, 2, "Db4"), (10, 2, "Bb3"), (12, 2, "C4"), (14, 2, "Ab3"), (16, 2, "Bb3"), (18, 2, "Db4"), (20, 2, "Ab3"), (22, 2, "F3"), (24, 7, "E3")], 86, 0, 1.05, dyn=84)
V = voicings(63, 70, 4, 48, 70, (53, 56, 61, 68)); pad("vla", [[k, d, v[:2]] for k, d, v in V], 80); pad("ahh", V, 74, 0, swell=[(B(63), 44), (B(66), 66), (B(68), 88), (B(69), 104), (B(70, 3.8), 60)]); pad("spad", V, 70)
cc("vla", (B(63), 60), (B(68), 96), (B(70, 3.5), 60))
for p in ("E2", "B2", "E3"): add("btbn" if P(p) < 50 else "tbn", B(69), 7.4, p, 100)
cc("btbn", (B(69), 40), (B(70), 112), (B(70, 3.4), 70)); cc("tbn", (B(69), 40), (B(70), 108), (B(70, 3.4), 70)); add("reese", B(69), 8, "E1", 84); add("timp", B(69), 2, "E2", 96); fx("impact", B(69), gain=.6); fx("revcym", B(69), gain=.6)
line("dchoir", B(71), [(0, 1, "F4"), (1, .5, "Ab4"), (1.5, 1.5, "G4"), (3, 1, "C5"), (4, .5, "Db5"), (4.5, 3.4, "B4")], 100, 0); line("lament", B(71), [(0, 4, "F3"), (4, 4, "E3")], 90, 0, dyn=96); line("fract", B(71), [(0, 4, "C5"), (4, 4, "B4")], 90, 0, dyn=96)
add("reese", B(71), 4, "F1", 92); add("reese", B(72), 3.9, "E1", 100); fx("glitch", B(70, 3), beats=1); fx("glitch", B(72, 2), beats=2); fx("riser", B(71), beats=8, gain=.5)
for b, s in ((71, "9.......9......."), (72, "9...9...9.9.9999")): pat("kick", b, s, 96);
pat("hat", 72, "3.3.3.3.33334444", 80)
# ================================================================ 7  THE FACE ASSEMBLES  bars 73-80  (SLIDE pairs climbing by semitone)
def pitch_top(b): return chord_at(b)[1]
for b in range(73, 79):
    pat("kick", b, "9...9...9...9...", 112); pat("hat", b, "4364436443644365" if b < 77 else "5555555555666677", 84); pat("anvil", b, ["......8.........", "...6..8.......7."][b % 2], 92)
    pat("snare", b, ["............7...", "....6.......7...", "....6.......7...", "....7.......7.7.", "....7...7...7...", "..7...7...7...7."][b - 73], 100)
pat("kick", 79, "9.9.9.9.9.9.9.9.", 112); pat("kick", 80, "9999999999..9...", 112); pat("snare", 79, "6.6.7.7.7.7.8.8.", 104); pat("snare", 80, "777788889999....", 112); pat("hat", 79, "6666666677777777", 86); pat("tom", 80, "....7.7.8.889...", 116, 43); pat("tom", 78, "..........7.7.89", 110, 45)
arp("arp1", B(73), B(80, 3), [0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2], 82, 53, f=ramp(B(73), B(80), .7, 1.15)); arp("arp2", B(73), B(80, 3), [6, 4, 5, 2, 3], 74, 65, f=ramp(B(73), B(80), .5, 1.15))
for k0 in (B(73), B(74), B(75), B(76), B(77), B(77, 2), B(78), B(78, 2)):
    d = 4 if k0 < B(77) else 2; root, tones = chord_at(k0); b1 = near(tones[0], 60); r = near(root, 31); r = r if r >= 28 else r + 12
    for i, q in enumerate(sorted([near(tones[0], 53), near(tones[1], 57), near(tones[2], 60)])): add("tbn" if i < 2 else "horn", k0, d * .97, q, 104)
    add("horn", k0, d * .97, near(tones[2], 72), 104); add("ahh", k0, d * 1.01, near(tones[1], 68), 98); add("ahh", k0, d * 1.01, near(tones[2], 72), 98); add("ahh", k0, d * 1.01, near(tones[0], 65), 98); add("uhh", k0, d * 1.01, near(tones[0], 53), 98)
    add("btbn", k0, d * .97, r + 12 if r < 31 else r, 106); add("tuba", k0, d * .97, r, 102); add("cb", k0, d, r, 98); add("reese", k0, d, r, 100)
    for t_, c_ in (("vln1t", 84), ("vln2t", 77), ("vlat", 65), ("vct", 53)): add(t_, k0, d * 1.02, near(tones[1 if c_ in (84, 65) else 0], c_), 96)
    for t_ in ("tbn", "horn", "btbn", "tuba"): cc(t_, (k0, 70 + (k0 - B(73)) * 1.3), (k0 + d * .9, min(127, 100 + (k0 - B(73)) * 1.2)))
    c0 = near(tones[2], 72); [add("dchoir", k0 + o * d / 4, q * d / 4, p, 100) for o, q, p in ((0, 2, near(tones[0], 65)), (2, .5, near(tones[1], 68)), (2.5, 1.5, c0))]
for t_ in ("vln1t", "vln2t", "vlat", "vct"): cc(t_, (B(73), 60), (B(78, 3.9), 116), (B(80, 2.9), 127))
cc("ahh", (B(73), 70), (B(78), 108), (B(80, 2.9), 124)); cc("uhh", (B(73), 70), (B(80, 2.9), 124)); cc("cb", (B(73), 80), (B(80), 122))
for k, d, ps in ((B(79), 4, ("C2", "G3", "C4", "E4", "C5")), (B(80), 2.9, ("C2", "Bb3", "Db4", "E4", "C5"))):
    add("btbn", k, d, ps[0], 114); add("tuba", k, d, ps[0], 110); add("cb", k, d, "C2", 108); add("reese", k, d, "C1", 104); add("tbn", k, d, ps[1], 112); add("tbn", k, d, ps[2], 112); add("horn", k, d, ps[3], 112); add("horn", k, d, ps[4], 112)
    for t_, p in (("vln1t", "C6"), ("vln2t", "E5"), ("vlat", "Bb4" if k == B(80) else "G4"), ("vct", "C4"), ("ahh", ps[3]), ("ahh", ps[4]), ("ahh", "G4" if k == B(79) else "Bb4"), ("uhh", ps[1])): add(t_, k, d, p, 108)
for t_ in ("tbn", "horn", "btbn", "tuba"): cc(t_, (B(79), 104), (B(80, 2.8), 127))
for i, p in enumerate(["F5", "Ab5", "G5", "C6", "Db6", "B5"] * 2): add("lead", B(79) + i / 3 if i < 6 else B(79, 2) + (i - 6) / 3, .3, p, 94 + i)
for i, p in enumerate(["C6", "Db6", "B5"] * 4): add("lead", B(80) + i * .25, .24, P(p) + (0 if i < 6 else 0), 100 + i)
for i in range(28): add("timp", B(79) + i * .25, .3, "C3", 58 + 2.4 * i)
fx("riser", B(73), beats=31, gain=1.15); fx("glitch", B(76, 3), beats=1); fx("glitch", B(78, 3), beats=1); fx("shard", B(80, 3), gain=1.1); fx("impact", B(73), gain=.7); fx("crash", B(73), gain=.6); fx("crash", B(77), gain=.6)
# ================================================================ 8  THE NAME IT GAVE ITSELF  bars 81-100
four(81, 88, {84: "9...9...9..69.69", 88: "9...9...9.9.9999", 86: "9...9..69...9..."})
for b in range(81, 89):
    drive(b, [2, 1, 2, 1, 2, 1, 2, 2][b - 81], 118); pat("hat", b, ["5364536453645365", "5364536454645567"][b % 2], 88); pat("ohat", b, "..8...8...8...8.", 86); pat("clap", b, "....9.......9...", 112); pat("snare", b, "....9.......9..." if b != 88 else "....9...6.7.8999", 112)
    pat("anvil", b, ["...7..8....6..7.", "..6...8...7..68."][b % 2], 96); pat("ride", b, "8.5.7.5.8.5.7.5.", 80); pat("sheet", b, "..........8....." if b % 2 == 0 else "................", 90)
line("horn", B(81), THEME, 120, 0, dyn=122); line("tbn", B(81), THEME, 118, -12, dyn=120); line("tpt", B(81), THEME, 116, 0, dyn=116); line("dchoir", B(81), THEME, 108, 0)
line("vln1", B(81), DESCANT, 114, 0, dyn=118); line("vln2", B(81), DESCANT, 110, -12, dyn=114); line("lead", B(81), DESCANT, 100, 0)
V = voicings(81, 88, 4, 53, 76, (56, 60, 65, 72)); pad("ahh", V, 110, swell=[(B(81), 122), (B(82), 104), (B(84), 118), (B(86), 112), (B(88, 3.8), 125)]); pad("spad", V, 84); pad("uhh", voicings(81, 88, 2, 38, 58, (41, 53)), 104, swell=[(B(81), 118), (B(88), 124)])
ost("vlas", B(81), B(89), [0, 1, 2, 0, 1, 2, 3, 1], 57, 104); ost("vcs", B(81), B(89), [0, 0, 1, 0, 0, 2, 0, 1], 43, 106)
for a_, z_ in ((B(81), B(93)), (B(94, 2), B(97))): arp("arp1", a_, z_, [0, 3, 1, 4, 2, 5, 3, 6, 4, 2, 1], 86, 53); arp("arp2", a_, z_, [5, 3, 4, 1, 2], 72, 65)
for bar in range(81, 89):
    r = near(chord_at(B(bar))[0], 31); r = r if r >= 28 else r + 12
    add("btbn", B(bar), 3.8, r + 12 if r < 31 else r, 118); add("tuba", B(bar), 3.8, r, 114); add("cb", B(bar), 3.9, r, 108); add("timp", B(bar), 1, near(chord_at(B(bar))[0], 41), 120)
    for t_ in ("btbn", "tuba"): cc(t_, (B(bar), 124), (B(bar, .6), 96), (B(bar, 3.7), 118))
    if bar % 2 == 0: pat("timp", bar, "............6789", 112, near(chord_at(B(bar, 3))[1][-1], 47))
cc("cb", (B(81), 116), (B(88), 122)); pat("tom", 84, "..........7.6.79", 114, 43); pat("tom", 88, "....7..7.8.88999", 118, 43)
# 8b: the crushing half-time.  The NAME at half speed in the brass, everything else still racing
KH = ["9.....7...8.....", "9..7......9...7.", "9.....7...8..7..", "9..7..8...9...77"]
for b in range(89, 97):
    gaze = b in (93, 94)   # the face looks straight at you: the machine stops, only the chord remains
    pat("kick", b, "9..............." if b == 93 else "9.......7...7.77" if b == 94 else KH[(b - 89) % 4], 122); pat("snare", b, "................" if b == 93 else "............5678" if b == 94 else "........9......." if b % 4 else "........9..6.789", 120)
    if not gaze: pat("clap", b, "........9.......", 112); pat("hat", b, "5364536453645365", 82)
    pat("sheet", b, "9..............." if b % 2 else "............7...", 104); pat("ride", b, "8...7...8...7..." if not gaze else "8.......", 82)
    pat("anvil", b, ["....7.....6...8.", "......8......7.."][b % 2] if not gaze else "................", 96)
    root = near(chord_at(B(b))[0], 31); root = root if root >= 28 else root + 12
    for s, d, up, v in ((0, 15.5, 0, 9),) if b == 93 else (((0, 5.4, 0, 9), (6, 2.8, 0, 8), (10, 3, 0, 9), (13, .9, 12, 6), (14, 1.8, 0, 8)) if b % 2 else ((0, 14, 0, 9),) if b == 94 else ((0, 2.7, 0, 9), (3, 2.8, 0, 8), (7, .9, 12, 6), (10, 3.6, 0, 9), (14, .9, 0, 8), (15, .8, 12, 7))):
        rr = near(chord_at(B(b, s / 4))[0], 31); rr = rr if rr >= 28 else rr + 12; add("bass", B(b, s / 4), d / 4, rr + up, 120 * (v / 9) ** .6)
    add("reese", B(b), 4, root, 104); add("cb", B(b), 3.9, root, 112); add("tuba", B(b), 3.8, root, 120); add("timp", B(b), 1, near(root % 12, 41), 124); add("timp", B(b, 2.5), 1, near(root % 12, 41), 108)
    for t_ in ("tuba",): cc(t_, (B(b), 126), (B(b, .7), 98), (B(b, 3.7), 122))
AUG = [(0, 6, "F4"), (6, 1, "Ab4"), (7, 1, "G4"), (8, 6, "C5"), (14, 1, "Db5"), (15, 1, "C5"), (16, 8, "B4"), (24, 4, "C5"), (28, 3.8, "E5")]
line("horn", B(89), AUG, 122, 0, dyn=125); line("tbn", B(89), AUG, 122, -12, dyn=125); line("btbn", B(89), AUG, 120, -24, dyn=122); line("dchoir", B(89), AUG, 112, 0); line("uhh", B(89), AUG, 112, -12, dyn=122)
D2 = [(0, 2, "C6"), (2, 1, "Ab5"), (3, 1, "C6"), (4, 2.5, "Db6"), (6.5, .5, "C6"), (7, 1, "Bb5"), (8, 1.5, "Eb6"), (9.5, .5, "Db6"), (10, 2, "C6"), (12, 2, "F6"), (14, 1, "Db6"), (15, 1, "F6"), (16, 2.5, "E6"), (18.5, .5, "F#6"), (19, 1, "G#6"), (20, 2.5, "G6"), (22.5, .5, "F6"), (23, 1, "D6"), (24, 2, "F6"), (26, 1, "G6"), (27, 1, "F6"), (28, 2, "E6"), (30, 1, "G6"), (31, .9, "Bb6")]
line("vln1", B(89), D2, 118, 0, dyn=122); line("vln2", B(89), D2, 114, -12, dyn=118); line("lead", B(89), D2, 104, 0)
line("tpt", B(89), [(o, d, P(n) - 12) for o, d, n in D2 if o < 30] + [(30, 1.8, "G5")], 112, 0, dyn=116)
V = voicings(89, 96, 4, 53, 76, (56, 60, 65, 72)); pad("ahh", V, 114, swell=[(B(89), 126), (B(90), 110), (B(93), 126), (B(94), 112), (B(96, 3.8), 127)]); pad("spad", V, 86)
for a_, z_ in ((B(89), B(93)), (B(94, 2), B(97))): ost("vlas", a_, z_, [0, 1, 2, 0, 1, 2, 3, 1], 57, 106); ost("vcs", a_, z_, [0, 1, 2, 1, 0, 1, 2, 3], 48, 108)
pat("tom", 92, "............8899", 118, 43); pat("tom", 96, "....8.8.8.8.9999", 120, 41)
for i in range(16): add("timp", B(96) + i * .25, .3, "C3", 74 + 3.3 * i)
# 8c: B -> C.  the only time the NAME resolves
four(97, 98); pat("kick", 99, "9.......9.....7.", 122); pat("kick", 100, "9...9.9.9999....", 118)
for b in (97, 98): drive(b, 2, 118); pat("snare", b, "....9.......9...", 116); pat("clap", b, "....9.......9...", 112); pat("hat", b, "5364536453645365", 88); pat("ohat", b, "..8...8...8...8.", 84); pat("ride", b, "8.5.7.5.8.5.7.5.", 80); pat("anvil", b, "...7..8....6..7.", 94)
pat("snare", 99, "........9.......", 120); pat("snare", 100, "....8...88889999", 118); pat("tom", 100, "....8.8.88899...", 118, 41)
FIN = [(0, 3, "F5"), (3, .5, "Ab5"), (3.5, .5, "G5"), (4, 2.5, "C6"), (6.5, .5, "Db6"), (7, 1, "B5"), (8, 6.4, "C6")]
line("tpt", B(97), FIN, 120, 0, dyn=124); line("horn", B(97), FIN, 122, -12, dyn=126); line("tbn", B(97), FIN, 120, -24, dyn=124); line("lead", B(97), FIN, 108, 0); line("dchoir", B(97), FIN, 112, -12)
line("vln1", B(97), [(0, 2, "Ab6"), (2, 1, "F6"), (3, 1, "Ab6"), (4, 2, "Bb6"), (6, 1, "G6"), (7, 1, "B6"), (8, 3, "C7"), (11, 1, "Ab6"), (12, 2.4, "F6")], 118, 0, dyn=122); line("vln2", B(97), [(0, 3, "F5"), (3, 1, "Ab5"), (4, 3, "G5"), (7, 1, "B5"), (8, 6.4, "Ab5")], 114, 0, dyn=118)
for bar, r in ((97, "Db2"), (98, "Eb2"), (98.75, "E2"), (99, "F1")):
    d = {97: 3.9, 98: 2.95, 98.75: .98, 99: 6.4}[bar]; add("btbn", B(bar), d, r, 122); add("tuba", B(bar), d, r, 120); add("cb", B(bar), d, r, 114); add("reese", B(bar), d, P(r) - (12 if bar < 98 else 0) if P(r) - 12 >= 24 else r, 106); add("timp", B(bar), 1, near(P(r) % 12, 41), 124)
for t_ in ("btbn", "tuba"): cc(t_, (B(97), 122), (B(99), 126), (B(99, 1), 104), (B(100, 2.2), 124))
V = voicings(97, 99, 4, 55, 76, (56, 61, 65, 73)); V[-1][1] = 6.4; pad("ahh", V, 118, swell=[(B(97), 118), (B(99), 127), (B(99, 1.5), 108), (B(100, 2.3), 127)]); pad("spad", V, 88)
add("bass", B(99), 1.3, "F1", 122); [add("bass", B(99, o), d, p, 116) for o, d, p in ((2, .45, "F1"), (2.5, .22, "F2"), (3, .45, "Ab1"), (3.5, .45, "G1"), (4, .9, "F1"), (5, .45, "C2"), (5.5, .45, "Db2"), (6, .45, "B1"))]
arp("arp1", B(97), B(100, 2), [0, 3, 1, 4, 2, 5, 3, 6, 4, 2, 1], 88, 53); arp("arp2", B(97), B(100, 2), [5, 3, 4, 1, 2], 74, 65); ost("vlas", B(97), B(99), [0, 1, 2, 0, 1, 2, 3, 1], 57, 106); ost("vcs", B(97), B(99), [0, 1, 2, 1, 0, 1, 2, 3], 48, 108)
for i in range(18): add("timp", B(99, 2) + i * .25, .3, "F2" if i < 8 else "C3", 78 + 2.7 * i)
for k, g in ((B(81), 1.4), (B(89), 1.5), (B(97), 1.1)): fx("impact", k, gain=g); fx("crash", k, gain=min(g, 1.2))
fx("subdrop", B(81), f0=100, f1=29, dur=1.6); fx("subdrop", B(89), f0=110, f1=29, dur=2.2); fx("crash", B(85), gain=.8); fx("crash", B(93), gain=.9); fx("crash", B(99), gain=1.); fx("impact", B(93), gain=.9); fx("impact", B(99), gain=1.); fx("revcym", B(89), gain=.9); fx("revcym", B(97), gain=.8); fx("riser", B(87), beats=8, gain=.7); fx("riser", B(95), beats=8, gain=.8); fx("glitch", B(88, 3), beats=1); fx("glitch", B(92, 3), beats=1); fx("sweepdown", B(81), beats=8, gain=.6); fx("sweepdown", B(89), beats=8, gain=.7); fx("riser", B(99), beats=7, gain=.7)
# ================================================================ 9  IT IS STILL WATCHING  bars 101-108
fx("impact", B(101), gain=1.5); fx("subdrop", B(101), f0=100, f1=29, dur=4.5); fx("crash", B(101), gain=1.)
for t_, ps in (("btbn", ("F1", "C2")), ("tbn", ("F3", "C4")), ("horn", ("F3", "C4", "F4")), ("tuba", ("F1",)), ("cb", ("F1",)), ("vc", ("F2", "C3"))):
    for p in ps: add(t_, B(101), 5, p, 122)
    cc(t_, (B(101), 127), (B(101, 1.5), 88), (B(102, .9), 40), (B(104), 40))
for p in ("F1", "C2", "F2", "C3"): add("piano", B(101), 10, p, 122)
add("timp", B(101), 2, "F2", 127); add("tub", B(101), 5, "F4", 112); add("reese", B(101), 16, "F1", 84); add("subs", B(101), 15.5, "F1", 84)
line("dchoir", B(102, 2), [(0, 2, "F4"), (2, .5, "Ab4"), (2.5, 1.5, "G4"), (4, 2, "C5"), (6, .5, "Db5"), (6.5, 3.3, "B4")], 96, 0); line("bell", B(102, 2), [(0, 2, "F5"), (2, .5, "Ab5"), (2.5, 1.5, "G5"), (4, 2, "C6"), (6, .5, "Db6"), (6.5, 5, "B5")], 80, 0)
line("souls", B(103), [(0, 8, "E4"), (0, 8, "G#3")], 84, dyn=84); line("lament", B(102, 2), [(0, 5.5, "F3"), (6, 5, "E3")], 80, dyn=80); arp("glass", B(101, 2), B(105), [0, 3, 5, 2, 4, 6, 3], 54, 65, .5, 2, 1.6)
for b, s in ((102, "9..5............"), (103, "8..4............"), (104, "9..5............")): pat("heart", b, s, 96)
fx("glitch", B(104, 2), beats=2); fx("riser", B(103), beats=8, gain=.45); fx("revcym", B(105), gain=.9)
fx("impact", B(105), gain=1.35); fx("subdrop", B(105), f0=90, f1=29, dur=5.); fx("crash", B(105), gain=.7)
for t_, ps in (("btbn", ("F1", "C2")), ("tbn", ("F3", "C4")), ("horn", ("F3", "F4")), ("tuba", ("F1",)), ("cb", ("F1",)), ("vc", ("F2",))):
    for p in ps: add(t_, B(105), 6.5, p, 120)
    cc(t_, (B(105), 126), (B(105, 1.5), 84), (B(106, 2), 40))
for p in ("F1", "C2", "F2", "C3"): add("piano", B(105), 14, p, 118)
add("timp", B(105), 2, "F2", 122); add("tub", B(105), 5, "F4", 96); add("reese", B(105), 13.5, "F1", 78); add("subs", B(105), 13.5, "F1", 78); line("souls", B(105), [(0, 13, "C4"), (0, 13, "F3")], 80, dyn=78); add("tub", B(107), 5, "B4", 58)
for t_ in TR: TR[t_].sort()
# playability: horns top out at F5, the LABS choirs at E5, tubular bells start at C#4
_h2 = []
for n in TR["horn"]:
    if n[2] > 77:
        if _h2: _h2[-1] = (_h2[-1][0], n[0] + n[1] - _h2[-1][0]) + _h2[-1][2:]
    else: _h2.append(n)
TR["horn"] = _h2
for t_ in ("ahh", "stabch", "ooh"): TR[t_] = [(a, d, p - 12 if p > 76 else p, v) for a, d, p, v in TR[t_]]
TR["tub"] = [(a, d, p + 12 if p < 61 else p, v) for a, d, p, v in TR["tub"]]
for t_ in CC: CC[t_].sort(key=lambda x: x[0])
if __name__ == "__main__":
    print("length", LEN, "notes", sum(map(len, TR.values())))
    for t_ in sorted(TR): print(f"{t_:8s} {len(TR[t_]):5d}  pitch {min(n[2] for n in TR[t_])}-{max(n[2] for n in TR[t_])}  last {max(n[0]+n[1] for n in TR[t_]):.1f}")
