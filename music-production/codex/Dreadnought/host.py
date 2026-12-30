from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'shared'))
from instruments import *
from mido import Message
legacy_ids = {"0":"bbc","1":"vital","2":"splice","3":"valhalla"}
key = legacy_ids.get(sys.argv[1],sys.argv[1])
p = resolve(key)
v = plugin(key)
def info():
 a=v.preset_data
 print(len(a),a[:275],a[-55:],re.findall(b'<META [^>]+',a)[0][:180] if b'<META ' in a else '')
 # Inspect only. Do not overwrite a reference preset during diagnostics.
if __name__=='__main__': info()
