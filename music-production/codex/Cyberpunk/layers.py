from pathlib import Path
import sys,os,json
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent/'Dreadnought'/'II'))
os.chdir(here.parent/'Dreadnought')
sys.path.insert(0,str(Path.cwd()))
if sys.argv[1]=='0':
 from patches import *
else:
 os.chdir('II')
 from voices import *
from pedalboard.io import AudioFile
R=44100
for inst in (['brass','horn','piano'] if sys.argv[1]=='0' else ['choir']):
 if inst=='choir':voice("Micah's Choir",'Sustain Ahhs',2)
 else:load(dict(brass='Bass_Trombones_a2',horn='Horns_a4',piano='Piano')[inst])
 time.sleep(1)
 for job in sorted((here/'build').glob('*.json')):
  if len(sys.argv)>2 and (job.stem!='22' or inst not in ['brass','choir']):continue
  m=json.loads(job.read_text())
  notes=m['stems'].get(inst)
  if not notes:continue
  ev=[];last={}
  for s,p,d,vel in sorted(notes):
   s=s+.5-(.11 if inst!='piano' else .014)
   if p in last and last[p].time>s-.018:last[p].time=s-.018
   last[p]=Message('note_off',time=s+max(.09,d-.013),note=p)
   ev.extend([Message('note_on',note=p,velocity=vel,time=s),last[p]])
  for i in range(int(m['length']*4)):
   ev.append(Message('control_change',time=i/4,control=11,value=int(100+13*np.sin(i*.275)+7*np.sin(i*.48))))
  a=v(sorted(ev,key=lambda m:m.time),sample_rate=R,num_channels=2,duration=m['length']+1.5,reset=False,buffer_size=1024)
  a=a[:,R//2:R//2+round(R*m['length'])]
  print(job.stem,inst,float(abs(a).max()),len(notes),flush=True)
  with AudioFile(str(job.with_suffix('.'+inst+'.wav')),'w',R,2,bit_depth=24) as f:f.write(a)
