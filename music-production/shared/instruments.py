"""Shared MIDI and VST3 host for Windows, CPython 3.11."""
from pathlib import Path
import re, struct, os, sys, time, glob

ROOT = Path(os.environ.get("MW_INSTRUMENTS", "D:/Dev/Song Development/Mythweaver"))
VPO = ROOT / "Virtual-Playing-Orchestra3"
sys.path.insert(0, os.environ.get("CC_PEDALBOARD", str(ROOT / "python311")))
import numpy as np
from pedalboard import load_plugin
# ---- JUCE base64 (LSB first) used inside VST3 state blobs
T=".ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"; I={c:i for i,c in enumerate(T)}
def b64d(s):
    n,d=s.split(".",1); n=int(n); bits=0;nb=0;out=bytearray()
    for c in d:
        bits|=I[c]<<nb; nb+=6
        while nb>=8: out.append(bits&255); bits>>=8; nb-=8
    return bytes(out[:n]).ljust(n,b"\0")
def b64e(b):
    bits=0;nb=0;o=[]
    for x in b:
        bits|=x<<nb; nb+=8
        while nb>=6: o.append(T[bits&63]); bits>>=6; nb-=6
    if nb: o.append(T[bits&63])
    return f"{len(b)}."+"".join(o)
SR=44100
COMMON = Path(os.environ.get("CommonProgramFiles", "C:/Program Files/Common Files")) / "VST3"
BBC = str(COMMON / "BBC Symphony Orchestra (64 Bit).vst3")
SPL = str(ROOT.parent / "Splice/Splice INSTRUMENT.vst3")
VITAL = str(COMMON / "Vital.vst3")
NKS = str(ROOT.parent / "SpitFire/Spitfire Audio - BBC Symphony Orchestra/NKS")
PLUGINS = {
    "bbc": BBC, "vital": VITAL, "splice": SPL,
    "valhalla": ROOT.parent / "ValhalaSupermassive/ValhallaSupermassive.vst3",
    "surge": ROOT / "Surge Synth Team/Surge XT.vst3",
    "surge_fx": ROOT / "Surge Synth Team/Surge XT Effects.vst3",
    "sfizz": ROOT / "sfizz.vst3",
    "decent": ROOT / "DecentSampler/64-bit/VST3/DecentSampler.vst3",
}

def resolve(name):
    path = Path(PLUGINS.get(name, name))
    if path.is_dir():
        path = path / "Contents/x86_64-win" / path.name
    if not path.is_file():
        raise FileNotFoundError(f"Missing VST3 binary for {name}: {path}")
    return str(path.resolve())

_c = {}
def _prime_surge(p):
    # Warm up at 48 kHz using MIDI, discard it, reset voices at project rate.
    p(notes([(.1,.6,60,100)]),sample_rate=48000,duration=1,num_channels=2,
      buffer_size=512,reset=True)
    p([],sample_rate=SR,duration=.5,num_channels=2,buffer_size=512,reset=True)

def plugin(path):
    binary = resolve(path)
    if binary not in _c:
        options = {}
        if Path(binary).name.lower() == "sfizz.vst3":
            options.update(plugin_name="sfizz", initialization_timeout=0)
        if Path(binary).name.lower() in ("surge xt.vst3", "decentsampler.vst3"):
            options.update(initialization_timeout=0)
        _c[binary] = load_plugin(binary, **options)
        time.sleep(.3)
        if Path(binary).name.lower() == "surge xt.vst3":
            # Initialize its DSP before switching to the project rate.
            _prime_surge(_c[binary])
    return _c[binary]

def orchestra(patch):
    """Load a VPO map by filename using the sfizz 1.2.3 state format."""
    path = (VPO / patch).resolve(strict=True)
    if path.suffix.lower() != ".sfz" or not path.is_relative_to(VPO.resolve()):
        raise ValueError("Choose an SFZ file inside VPO")
    synth = plugin("sfizz")
    state = synth.preset_data
    # SfizzVstState.cpp writes a uint64 version, then a length-prefixed UTF-8 path.
    if (state[:4] != b"VST3" or state[48:56] != struct.pack("<Q", 5)
            or state[-48:-36] != b"List\x02\0\0\0Comp" or state[-20:-16] != b"Cont"):
        raise ValueError("Unexpected sfizz state version or chunk layout")
    n, = struct.unpack_from("<I", state, 56)
    filename = path.as_posix().encode("utf8") + b"\0"
    data = bytearray(state[:56] + struct.pack("<I",len(filename)) + filename + state[60+n:])
    end = len(data)-48
    for pos, val in [(40,end), (end+20,end-48), (end+32,end)]:
        struct.pack_into("<Q",data,pos,val)
    synth.preset_data = bytes(data)
    time.sleep(.35)
    if filename not in synth.preset_data:
        raise RuntimeError(f"sfizz did not recall {path}")
    return synth

def split_state(raw):
    """raw_state -> (outer xml pieces, component blob, inner xml, tail)"""
    x=raw[8:].decode('latin1').rstrip('\0'); m=re.search(r"<IComponent>([^<]+)</IComponent>",x)
    b=b64d(m.group(1)); i=b.find(b"VC2!"); n=struct.unpack("<I",b[i+4:i+8])[0]
    return x,m,b,i,b[i+8:i+8+n].rstrip(b"\0").decode('utf8'),b[i+8+n+1:]
def join_state(raw,inner):
    x,m,b,i,_,tail=split_state(raw)
    e=inner.encode('utf8'); chunk=b"VC2!"+struct.pack("<I",len(e))+e+b"\0"+tail
    h=bytearray(b[:i])
    h[i-4:i]=struct.pack(">I",len(chunk)); h[20:24]=struct.pack(">I",i-24+len(chunk)) if h[16:20]==b"CcnK" else h[20:24]
    nb=b64e(bytes(h)+chunk)
    y=(x[:m.start(1)]+nb+x[m.end(1):]).encode('latin1')
    return b"VC2!"+struct.pack("<I",len(y))+y+b"\0"
def nks(name):
    d=open(os.path.join(NKS,f"BBCSO_Discover_{name}.nksf"),"rb").read()
    i=d.find(b"PCHK"); n=struct.unpack("<I",d[i+4:i+8])[0]; c=d[i+12:i+8+n]; k=struct.unpack("<I",c[4:8])[0]
    return c[8:8+k].rstrip(b"\0").decode('utf8')
def activate(xml,idx):
    arts=list(re.finditer(r'(id="a_active" value=")\d(")',xml)); out=xml
    for j in range(len(arts)-1,-1,-1):
        a=arts[j]; out=out[:a.start()]+a.group(1)+("2" if j==idx else "0")+a.group(2)+out[a.end():]
    return re.sub(r'(id="p_lastSelectedPrimaryArtic" value=")\d+',lambda m:m.group(1)+str(idx),out)
_base={}
def load_xml(path,xml):
    p=plugin(path)
    if path not in _base: _base[path]=p.raw_state
    p.raw_state=join_state(_base[path],xml); return p
def base_xml(path):
    p=plugin(path)
    if path not in _base: _base[path]=p.raw_state
    return split_state(_base[path])[4]
def notes(evs):
    """[(t,dur,pitch,vel)] or raw (bytes,t) -> midi list"""
    out=[]
    for e in evs:
        if isinstance(e[0],(bytes,bytearray,list)): out.append((bytes(e[0]),e[1])); continue
        t,d,p,v=e; out.append((bytes([0x90,p,max(1,min(127,int(v)))]),t)); out.append((bytes([0x80,p,0]),t+d))
    return sorted(out,key=lambda q:(q[1],q[0][0]!=0x80))
def render(p,evs,dur,reset=True):
    return p(notes(evs),duration=dur,sample_rate=SR,num_channels=2,buffer_size=256,reset=reset).astype(np.float32)

def splice_xml(name, ver="1.0.0"):
    x=base_xml(SPL); v=[int(q) for q in ver.split(".")]; av=(v[0]<<24)|(v[1]<<16)|v[2]
    x=re.sub(r'<META[^>]*>',f'<META family="X" name="{name}" displayName="{name}" productMode="0" version="{ver}" tags="" modified="0"/>',x)
    x=re.sub(r'(id="a_name" value=")[^"]*',lambda m:m.group(1)+name,x); return re.sub(r'(id="a_version" value=")[^"]*',lambda m:m.group(1)+str(av),x)

def _component(p, data):
    """Replace the single component in a template with an empty controller."""
    old = p.preset_data
    if (old[:4] != b'VST3' or old[-48:-36] != b'List\x02\0\0\0Comp'
            or old[-20:-16] != b'Cont' or old[-8:] != bytes(8)):
        raise ValueError('Unexpected VST3 component layout')
    end = 48 + len(data)
    # Use the VST property directly to avoid enumerating all synth parameters on every change.
    payload = (old[:40] + struct.pack('<Q',end) + data +
                     struct.pack('<4sI4sQQ4sQQ',b'List',2,b'Comp',48,len(data),b'Cont',end,0))
    type(p).preset_data.__set__(p,payload)

def surge(patch, *, third_party=False):
    """Load an FXP from Surge XT factory patches via its native sub3 chunk."""
    bank = ROOT/'Surge Synth Team/SurgeXTData'/('patches_3rdparty' if third_party else 'patches_factory')
    path = (bank/patch).resolve(strict=True)
    if not path.is_relative_to(bank.resolve()):
        raise ValueError('Expected a Surge XT factory patch')
    fxp = path.read_bytes()
    if (fxp[:4]!=b'CcnK' or fxp[8:12]!=b'FPCh' or fxp[60:64]!=b'sub3'
            or struct.unpack_from('>I',fxp,56)[0]!=len(fxp)-60):
        raise ValueError('Unexpected FXP format')
    p=plugin('surge')
    _component(p,fxp[60:])
    time.sleep(.3)
    _prime_surge(p)
    return p

def sampler(wav, root_note):
    """Map a local WAV to the keyboard in Decent Sampler."""
    from xml.sax.saxutils import quoteattr
    wav=Path(wav).resolve(strict=True)
    if wav.suffix.lower()!='.wav' or not 0<=root_note<=127:
        raise ValueError('Expected WAV file and MIDI root pitch')
    p=plugin('decent')
    data=p.preset_data[48:-48]
    if data[:4]!=b'VC2!':
        raise ValueError('Unexpected Decent Sampler preset format')
    size,=struct.unpack_from('<I',data,4)
    xml=data[8:8+size].decode('utf8')
    group=f'<groups><group><sample path={quoteattr(str(wav))} rootNote="{root_note}" loNote="0" hiNote="127"/></group></groups>'
    xml=re.sub(r'<groups\s*/>|<groups\b.*?</groups>',lambda _: group,xml,flags=re.S).encode('utf8')
    _component(p,b'VC2!'+struct.pack('<I',len(xml))+xml+data[8+size:])
    time.sleep(.5)
    return p
