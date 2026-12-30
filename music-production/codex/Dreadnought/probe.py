from patches import *
for inst in ['Percussion_Percussion','Violins_1']:
 load(inst)
 for ks in [0,1]:
  notes=list(range(24,85)) if inst.startswith('P') else [72]*4
  ev=[Message('note_on',note=ks,velocity=95,time=.1),Message('note_off',note=ks,time=.2)]
  for i,n in enumerate(notes):
   t=1+i*.5
   ev.extend([Message('note_on',note=n,velocity=112,time=t),Message('note_off',note=n,time=t+.4)])
  a=v(ev,sample_rate=44100,duration=t+1,reset=False)
  print(ks,[(n,round(float(abs(a[:,int(44100*(1+i*.5)):int(44100*(1.18+i*.5))]).max()),3)) for i,n in enumerate(notes)])
  print(np.round(np.max(abs(a[:,:44100*3].reshape(2,30,-1)),axis=(0,2)),3))
