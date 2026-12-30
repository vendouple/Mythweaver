"""Run with py -3.11 -B music-production/shared/check.py"""
import sys, subprocess, concurrent.futures
import instruments as kit

def test(key):
    import numpy as np
    import time
    if key == "sfizz":
        p = kit.orchestra("Brass/all-brass-SEC-normal-DXF.sfz")
    elif key == "bbc":
        p = kit.load_xml(kit.BBC, kit.activate(kit.nks("Brass_Horns_a4"),0))
    elif key == "splice":
        p = kit.load_xml(kit.SPL,kit.splice_xml("Sustain Ahhs","1.0.2"))
    else:
        p = kit.plugin(key)
    time.sleep(2 if key in ("bbc","splice") else .2)
    if key=="decent":
        p = kit.sampler(kit.VPO / "libs/Iowa/samples/Bassoon-solo/Bassoon.ff.C4-PB.wav",60)
    if key=="surge":
        p = kit.surge("Basses/Attacky.fxp")
    # Surge XT accepts an audio input but we use it as a MIDI instrument.
    if key in ("surge_fx","valhalla"):
        impulse=np.zeros((2,44100),dtype=np.float32)
        impulse[:,0]=.25
        a=p(impulse,44100,buffer_size=256)
        assert not np.array_equal(a,impulse), "dry passthrough"
    else:
        kit.render(p,[],.25,False)
        a=kit.render(p,[(.05,.55,60,95)],1.25,False)
    peak=float(np.max(np.abs(a)))
    assert peak>1e-6 and np.isfinite(a).all(), f"bad audio {peak}"
    print("PASS",p.name,round(peak,6),flush=True)

def run(key):
    try:
        r=subprocess.run([sys.executable,"-B",__file__,key],capture_output=True,timeout=200)
        lines=r.stdout.decode(errors="replace").splitlines()
        print(key,r.returncode,[l for l in lines if l.startswith("PASS")],r.stderr.decode(errors="replace")[-280:] if r.returncode else "",flush=True)
        return r.returncode==0
    except subprocess.TimeoutExpired:
        print(key,"timed out")
        return False
if __name__=="__main__":
    if len(sys.argv)>1:
        test(sys.argv[1])
    else:
        with concurrent.futures.ThreadPoolExecutor(3) as pool:
            sys.exit(int(not all(list(pool.map(run,kit.PLUGINS)))))
