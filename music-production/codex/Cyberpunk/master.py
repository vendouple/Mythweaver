# Render stereo masters and audit decoded game assets.
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from scipy.io.wavfile import read
from scipy.signal import butter,sosfilt
import subprocess as sp
import sys,re,json
R=44100
def run(cmd):
 r=sp.run(['ffmpeg','-hide_banner','-nostats','-threads','1','-filter_threads','1']+list(map(str,cmd)),capture_output=True)
 if r.returncode:raise RuntimeError(r.stderr[-600:])
 return r.stderr.decode(errors='replace')
def meter(path):
 s=run(['-xerror','-i',path,'-af','ebur128=peak=true:framelog=verbose,silencedetect=n=-57dB:d=1.5','-f','null','-'])
 def num(f):return float(re.findall(f,s)[-1])
 return [num(r'I:\s+(-?[\d.]+) LUFS'),num(r'Peak:\s+(-?[\d.]+) dBFS'),num(r'LRA:\s+([\d.]+) LU'),re.findall('silence_start: ([0-9.]+)',s)]
def master(p):
 m=json.loads(p.read_text()); mood=m['mood']
 a=np.fromfile(p.with_suffix('.raw'),dtype='<f4').reshape(-1,2)
 assert np.isfinite(a).all() and abs(len(a)-m['length']*R)<4
 for inst in m['stems']:
  sr,x=read(p.with_suffix('.'+inst+'.wav'))
  assert sr==R and abs(len(x)-len(a))<4
  x=x.astype('f')/2147483648
  x=sosfilt(butter(2,85 if inst=='brass' else 155,'high',fs=R,output='sos').astype('f'),x,axis=0)
  sz=R//5
  lev=np.std(x[:len(x)//sz*sz].reshape(-1,sz*2),axis=1)
  ref=np.mean(np.sort(lev)[-16:])
  assert ref>.001
  gain={'brass':.126,'horn':.131,'choir':.09 if mood=='boss' else .045,'piano':.064}[inst]
  if p.stem=='32':gain=.059
  if inst=='choir' and p.stem=='22':
   # pump a sustained voice in sixteenths against the low line
   beat=np.arange(len(x),dtype='f')*(m['bpm']/60/R)
   x*=np.interp(beat%1,[0,.13,.36,.48,.58,.82,1],[.54,.69,1,.88,.67,1,.54])[:,None]
   gain=.086
  if inst=='choir' and p.stem=='23':gain=.063
  if inst=='brass' and p.stem=='22':gain=.14
  x*=gain/ref
  a[:len(x)]+=x[:len(a)]
  for j,sec in enumerate([.061,.139,.241,.376,.472,.69,.79]):
   n=int(sec*R)
   a[n:]+=x[:len(a)-n,::-1 if j%2 else 1]*(.104*.81**j)
 if mood=='boss':a*=np.interp(np.linspace(0,1,len(a)),[0,.19,.43,.5,.6,.83,1],[.94,1,1.03,.83,1.04,1.16,1.13]).astype('f')[:,None]
 if mood.startswith('outro'):
  tail=int(R*(2.65 if p.stem!='60' else 2.32))
  a[-tail:]*=np.linspace(1,0,tail,dtype='f')[:,None]
 # Keep quiet narratives quieter than the action playlists.
 target={'calm':-17.7,'dread':-17.2,'tense':-16.3,'mystery':-17,'wonder':-16.4,'somber':-17.7,'weaving':-16,'main':-16,'boss':-14.1,'adrenaline':-14.5,'battle':-14.4}.get(mood,-15.2)
 peak=abs(a).max()
 assert .01<peak<4
 a=np.tanh(a*.88)
 tmp=p.with_suffix('.master')
 a.tofile(tmp)
 src=['-f','f32le','-ar',R,'-ac',2,'-i',tmp]
 result=run(src+['-af','ebur128=framelog=verbose','-f','null','-'])
 loud=float(re.findall(r'I:\s+(-?[\d.]+) LUFS',result)[-1])
 gain=target-loud
 out=p.with_suffix('.mp3')
 for j in range(3):
  run(['-y']+src+['-af',f'volume={gain:.3f}dB,alimiter=limit=0.807:attack=5:release=115:level=0:latency=1','-metadata','title='+m['title'],'-metadata','album=Mythweaver — Cyberpunk','-metadata','track='+str(int(p.stem)),'-metadata','comment='+mood+' / '+m['key']+' / '+str(m['bpm'])+' BPM','-c:a','libmp3lame','-b:a','224k',out])
  l,tp,lra,sil=meter(out)
  if tp>-.9:gain-=tp+1.25
  elif abs(l-target)>.6:gain+=target-l
  else:break
 report=[p.stem,mood,m['title'],l,tp,lra,sil]
 print(report,flush=True)
 tmp.unlink()
 return report
if __name__=='__main__':
 jobs=sorted(Path('build').glob('??.json'))
 watch=['22','23','24','01','02','16','18','19','11','28','34','37','43','59']
 jobs.sort(key=lambda p:watch.index(p.stem) if p.stem in watch else 100)
 with ThreadPoolExecutor(5) as pool:
  results=list(pool.map(master,[j for j in jobs if len(sys.argv)==1 or j.stem in sys.argv]))
 if len(results)==60:Path('build/qc.txt').write_text(json.dumps(sorted(results),indent=1))
