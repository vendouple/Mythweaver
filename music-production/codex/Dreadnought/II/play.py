from score import *
def play(k):
 ev=[]
 preset,ks=parts[k]
 if ks>=0:ev+=[Message('note_on',note=ks,velocity=120,time=.12),Message('note_off',note=ks,time=.25)]
 # each phrase carries its own dynamic arch
 contour=np.zeros(int(duration*24))
 last={}
 for t,end,p,vel in sorted(events[k]):
  if p in last and last[p].time>t-.019:last[p].time=t-.019
  last[p]=Message('note_off',note=p,velocity=0,time=end)
  ev.extend([Message('note_on',note=p,velocity=vel,time=t),last[p]])
  if ks<=0 and k!='Thunder':
   L=end-t
   a,b=round((t-.15)*24),round((end+.095)*24)
   voice=ks<0
   shape=np.interp(np.linspace(0,1,b-a),[0,.16,.41,.7,.87,1],[.68 if voice else .79,.88,1,.95,.89,.56] if L>.87 else [.82,.94,1,.97,.92,.78])
   contour[a:b]=np.maximum(contour[a:b],shape*(vel/116)**.69)
 if ks<=0 and k!='Thunder':
  M=np.maximum(.38,np.convolve(contour,[.09,.19,.44,.19,.09],'same'))
  old={}
  for j,x in enumerate(M):
   for cc,val in [(11,round(min(126,126*x**.84))),(1,round(min(126,122*x)))]:
    if old.get(cc)!=val:ev.append(Message('control_change',control=cc,value=val,time=j/24));old[cc]=val
 return sorted(ev,key=lambda m:m.time)
if __name__=='__main__':
 import sys,os
 from pathlib import Path
 from pedalboard.io import AudioFile
 if sys.argv[1]=='0':
  sys.path.insert(0,os.path.abspath('..'))
  os.chdir('..')
  from patches import load,v
  def patch(x):load(x)
  out=Path('II')
 else:
  from voices import voice,v
  def patch(x):voice('Choir' if x=='Choir' else "Micah's Choir",x,2)
  out=Path('.')
 import time
 for k in sys.argv[2:]:
  print(k,flush=True)
  assert events[k]
  patch(parts[k][0])
  time.sleep(.32)
  a=v(play(k),sample_rate=R,duration=duration,num_channels=2,reset=False,buffer_size=512)
  print(k,abs(a).max(),np.round(np.std(a[:,:R*180].reshape(2,12,-1),axis=(0,2)),4),flush=True)
  with AudioFile(str(out/(k+'.wav')),'w',R,2,bit_depth=24) as f:f.write(a)
