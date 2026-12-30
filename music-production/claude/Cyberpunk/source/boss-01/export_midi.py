"""Write score.py as an editable type-1 MIDI file (tempo map, section markers, one named track per part, CC1 dynamics). Python 3.11 + mido."""
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, "..", "lib")]; import host, mido
from score import TR, CC, TEMPO, B, FX
PPQ = 480; GM = {"horn": 60, "horns": 60, "tpt": 56, "tpts": 56, "tbn": 57, "tbns": 57, "btbn": 57, "btbns": 57, "tuba": 58, "vln1": 48, "vln2": 48, "vln1t": 44, "vln2t": 44, "vlat": 44, "vct": 44, "vln2s": 45, "vlas": 45, "vcs": 45, "vla": 48, "vc": 48, "vcsolo": 42, "cb": 43, "timp": 47, "tub": 14, "piano": 0, "ahh": 52, "ooh": 53, "uhh": 53, "stabch": 52, "souls": 91, "fract": 91, "lament": 91, "dchoir": 54, "bass": 38, "growl": 39, "reese": 38, "subs": 39, "arp1": 81, "arp2": 80, "lead": 81, "spad": 90, "bell": 14, "glass": 92}
DR = {"kick": 36, "snare": 38, "clap": 39, "hat": 42, "ohat": 46, "ride": 51, "anvil": 56, "sheet": 55, "heart": 35}
SECT = [(1, "Boot - the NAME"), (5, "The grid wakes"), (13, "It speaks its name"), (21, "It speaks its name, full"), (29, "The scan"), (37, "Assault"), (45, "Chase theme"), (53, "The human signal"), (63, "Human theme, violins"), (69, "Absorbed: Ab becomes G#"), (73, "The face assembles"), (81, "Both names at once"), (89, "Crush"), (93, "The gaze"), (97, "B resolves to C"), (101, "It is still watching"), (105, "Shutdown")]
def write(path):
    m = mido.MidiFile(ticks_per_beat=PPQ); tk = lambda b: int(round(b * PPQ))
    def track(name, evs):
        t = mido.MidiTrack(); m.tracks.append(t); t.append(mido.MetaMessage("track_name", name=name, time=0)); last = 0
        for k, o, msg in sorted(evs, key=lambda e: (e[0], e[1])): t.append(msg.copy(time=max(0, k - last))); last = max(last, k)
    ev = [(0, 0, mido.MetaMessage("time_signature", numerator=4, denominator=4)), (0, 0, mido.MetaMessage("key_signature", key="Fm"))] + [(tk(B(b)), 1, mido.MetaMessage("marker", text=n)) for b, n in SECT]
    for (b0, v0), (b1, v1) in zip(TEMPO[:-1], TEMPO[1:]):
        n = 1 if v0 == v1 else max(1, int(b1 - b0)); ev += [(tk(b0 + (b1 - b0) * i / n), 0, mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(v0 + (v1 - v0) * i / n))) for i in range(n)]
    ev = [e for e in ev if e[0] < tk(432)]
    ev += [(tk(b), 2, mido.MetaMessage("cue_marker", text="FX " + k)) for k, b, a in FX]; track("The Name It Gave Itself", ev); ch = 0
    for name in sorted(k for k in TR if k not in ("kit75", "kitan", "perc")):
        dr = name in DR or name == "tom"; c = 9 if dr else ch; ch = ch if dr else (ch + 1) % 16
        if not dr and ch == 9: ch = 10
        ev = [] if dr else [(0, 0, mido.Message("program_change", channel=c, program=GM.get(name, 0)))]
        for b, d, p, v in TR[name]:
            p = DR.get(name, p) if dr else p; v = int(round(v)); ev += [(tk(b), 3, mido.Message("note_on", channel=c, note=p, velocity=max(1, v))), (tk(b + d), 2, mido.Message("note_off", channel=c, note=p, velocity=0))]
        ev += [(tk(b), 1, mido.Message("control_change", channel=c, control=1, value=int(min(127, v)))) for b, v in CC.get(name, [])]; track(name, ev)
    m.save(path); print(path, len(m.tracks), "tracks", round(m.length, 1), "s")
if __name__ == "__main__": write(sys.argv[1])
