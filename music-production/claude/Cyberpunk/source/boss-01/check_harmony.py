"""List every sustained note (>= 1 beat) that is outside its chord on a strong beat, and long semitone/tritone-ninth rubs between melodies."""
from score import *
NM = "C Db D Eb E F Gb G Ab A Bb B".split()
for tr in ("horn", "tbn", "btbn", "tuba", "tpt", "vln1", "vln2", "vcsolo", "vla", "cb", "ahh", "ooh", "uhh", "lead", "dchoir", "spad", "reese", "subs", "bass", "vln1t", "vln2t", "vlat", "vct", "timp", "piano", "souls", "fract", "lament", "bell"):
    o = []
    for b, d, p, v in TR.get(tr, []):
        if d < .95: continue
        k = b
        while k < b + d - .3:
            tones = chord_at(k + .01)[1]
            if p % 12 not in tones and (k > b or b % 1 < .05): o.append(f"{k/4+1:.2f}:{NM[p%12]}/{'-'.join(NM[t] for t in tones)}"); break
            k = (int(k / 4) + 1) * 4
    print(f"{tr:7s}", " ".join(o))
print("\nrubs: semitones held together >= 1 beat between lines")
L = ("horn", "tbn", "tpt", "vln1", "vln2", "lead", "vcsolo", "ahh", "dchoir", "btbn", "tuba", "cb")
seen = set()
for i, x in enumerate(L):
    for y in L[i:]:
        for a in TR[x]:
            for c in TR[y]:
                ov = min(a[0] + a[1], c[0] + c[1]) - max(a[0], c[0]); iv = abs(a[2] - c[2])
                if ov >= 1 and iv % 12 in (1, 11) and iv < 26:
                    key = (round(max(a[0], c[0]) / 4 + 1, 2), x, y)
                    if key not in seen: seen.add(key); print(f"  bar {key[0]:6.2f} {x}:{NM[a[2]%12]}{a[2]//12-1} {y}:{NM[c[2]%12]}{c[2]//12-1} for {ov:.1f} beats", end=";")
