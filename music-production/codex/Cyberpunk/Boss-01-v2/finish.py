from export import stem
from pathlib import Path
import numpy as np
import subprocess as sp
import sys,hashlib,json
from verify import meter
results={}
for ext in ('.flac','.mp3'):
 p=Path(stem+ext)
 result=meter(p)
 x=np.frombuffer(sp.check_output(['ffmpeg','-v','error','-xerror','-i',str(p),'-f','f32le','-']),'<f4').reshape(-1,2)
 assert x.shape==(8533350,2) and np.isfinite(x).all()
 assert -14.7<=result[0]<=-13.5 and result[1]<=-1.0 and not result[3],result
 results[ext]={'sha256':hashlib.sha256(p.read_bytes()).hexdigest(),'seconds':len(x)/44100,'integrated_lufs':result[0],'true_peak_db':result[1],'loudness_range_lu':result[2],'stereo_correlation':round(float(np.corrcoef(x.T)[0,1]),3)}
 print(results[ext])
wave=np.sqrt(np.mean(x.reshape(150,-1)**2,axis=1))
wave=(np.clip(wave/max(wave),.01,1)**.9*35).astype(int).tolist()
page=Path('player.tpl').read_text(encoding='utf-8-sig').replace('/*WAVE*/[]',json.dumps(wave)).replace('#played{fill:#78ffe5}','#played{fill:#78ffe5}').replace('<use id="played" href="#wave"','<path id="played"').replace('for(const [i,label]',"""document.querySelector('#played').setAttribute('d',document.querySelector('#wave').getAttribute('d'));
for(const [i,label]""")
Path('Listen.html').write_text(page,encoding='utf8')
Path('checks.json').write_text(json.dumps(results,indent=2))
