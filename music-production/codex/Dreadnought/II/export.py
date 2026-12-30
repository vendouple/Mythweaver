from play import *
mf=MidiFile(ticks_per_beat=960)
head=MidiTrack()
mf.tracks.append(head)
head.append(MetaMessage('track_name',name='Dreadnought II - The Last Signal'))
for i,tempo in enumerate(dt):
 head.append(MetaMessage('set_tempo',tempo=int(tempo),time=480 if i else 1920))
def tick(t):
 return round(1920+960*np.interp(t-.85,tgrid,np.arange(len(tgrid))*.5)) if t>=.85 else round(1920+(t-.85)*1e6/dt[0]*960)
for k,(name,ks) in parts.items():
 tr=MidiTrack()
 mf.tracks.append(tr)
 tr.append(MetaMessage('track_name',name=k+' - '+name))
 last=0
 for m in play(k):
  pos=tick(m.time)
  tr.append(m.copy(time=pos-last))
  last=pos
mf.save('The Last Signal.mid')
json.dump(dict(events=events,impacts=impacts,swells=swells,bars=[T(i*4) for i in range(78)],beats=[T(i*.5) for i in range(77*8)],roots=[chords[ch][0] for ch in progression],duration=duration),open('timing.json','w'))
