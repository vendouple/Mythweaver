from players import *
import json,mido
def export():
 m=mido.MidiFile(ticks_per_beat=480)
 tr=m.add_track('One Face, A Million Eyes')
 tr.append(mido.MetaMessage('set_tempo',tempo=500000))
 tr.append(mido.MetaMessage('key_signature',key='Fm'))
 for i,name in enumerate(['Broadcast','Patrol','The Face','Uprising','Human Memory','Overwrite','Lockout','Machinery','Appeal','Countdown','All Screens','Kill Switch']):
  tr.append(mido.MetaMessage('marker',text=name,time=0 if not i else 15360))
 for key in list(parts)+['arp','answer','drums']:
  tr=m.add_track(key)
  if key in ('arp','answer'):ev=json.loads(Path('build/add.json').read_text())[key]
  elif key=='drums':ev=[(t,d,int(n),v) for t,d,n,v in np.load('build/drummidi.npy')]
  else:ev=parts[key]+[(e[0],max(0,e[1]-.5)) for e in midi(key) if isinstance(e[0],bytes)]
  prev=0
  for raw,t in k.notes(ev):
   tick=round(t*960)
   tr.append(mido.Message.from_bytes(raw).copy(time=tick-prev,channel=9 if key=='drums' else 0));prev=tick
 m.save('One Face A Million Eyes.mid')
export()
p=k.plugin('valhalla')
for key,value in dict(mix=1,feedback=.56,density=.79,delaywarp=.42,moddepth=.22).items():p.parameters[key].raw_value=value
x=sum(np.load('build/'+key+'.npy')*v for key,v in [('glass',3),('lead',.031),('choir',.49),('sky',.36)])
a=p(x,44100,buffer_size=512)
print('verb',abs(a).max(),a.std())
np.save('build/verb',a)
