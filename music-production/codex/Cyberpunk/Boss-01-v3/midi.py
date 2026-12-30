import mido,json
from grid import *
m=mido.MidiFile(ticks_per_beat=480)
t=m.add_track('Root Access')
t.append(mido.MetaMessage('set_tempo',tempo=500000))
t.append(mido.MetaMessage('key_signature',key='Fm'))
for name,seq in json.loads(Path('build/events.json').read_text()).items():
 tr=m.add_track(name)
 prev=0
 events=[(round((s+d*i)*960),i,n,v) for s,d,n,v in seq for i in (0,1)]
 for tick,i,n,v in sorted(events,key=lambda e:(e[0],-e[1])):
  tr.append(mido.Message('note_off' if i else 'note_on',channel=9 if name in ('kick','snare') else 0,time=tick-prev,note=n,velocity=v));prev=tick
m.save('Root-Access.mid')
