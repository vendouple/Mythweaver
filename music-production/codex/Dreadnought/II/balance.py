from scipy.io.wavfile import read,write
from scipy.signal import butter,sosfilt,oaconvolve
from scipy.ndimage import maximum_filter1d,gaussian_filter1d
import numpy as np, json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
d=json.load(open('timing.json'))
R=44100;D=d['duration']; N=R*D
B=d['bars']
def filt(a,f,typ='low'):
 return sosfilt(butter(2,f,typ,fs=R,output='sos').astype('f'),a,axis=0)
def curve(keys):
 t,v=zip(*keys)
 return np.interp(np.arange(N)/R,np.interp(t,np.arange(len(B)),B),v).astype('f')[:,None]
# level, high pass, pan, presence boost, hall
cfg={
'Vigil':(43,218,-.31,.59,.24),'Pursuit':(30,137,.12,.52,.2),'Engines':(38,79,.17,.4,.2),
'Under':(31,38,0,0,.25),'Trem':(16,310,.24,.26,.4),'Silk':(18,170,-.18,.1,.4),
'Sky':(39,255,-.15,.4,.43),'Loss':(46,140,.05,.25,.45),'Breath':(22,253,-.11,.18,.55),
'Signal':(59,118,-.1,.49,.4),'Crown':(28,242,.16,.16,.42),'Reply':(27,112,.25,.25,.31),
'Weight':(55,73,.1,.44,.4),'Abyss':(33,44,-.08,.32,.38),
'Dust':(23,208,-.39,.63,.48),'Gleam':(14,460,.37,.16,.5),
'Aria':(51,340,-.03,-.22,.86),'Ghost':(21,158,.07,.18,.6),'People':(33,158,.02,.02,.78),
'Storm':(31,40,-.04,.08,.36),'March':(19,105,.12,.06,.28),'Thunder':(30,65,.06,.13,.19),
'Fleet':(50,31,0,.05,.23),'Air':(19,200,0,.07,.18),'Reactor':(24,31,0,.12,.05)}
auto={
 'Vigil':[(0,1.04),(1.92,1.48),(2,.88),(3.8,1),(5.9,1.3),(6,.8),(9.4,.9),(10,.61),(13.75,1.05),(14,.86),(18,.76),(21.8,1.2),(22,1.1),(25.9,1.22),(26,.86),(33,1.12),(50,.75),(56,.91),(66,1.05),(69.7,1.18),(70,.8)],
 'Pursuit':[(0,1.19),(1.93,1.32),(2,.89),(8,1),(10,.62),(13.9,1.14),(14,.81),(23,1),(26,1.2),(31,1),(42,.67),(49,1.2),(50,.9)],
 'Engines':[(0,1.06),(2,1.14),(6,.81),(10,.68),(13.85,1.09),(14,.97),(19,.78),(22,1.12),(26,1.23),(31,1),(42,.5),(49,1.2),(50,.93)],
 'Signal':[(6,1.22),(7,1.18),(8,1.25),(9,1.04),(10,.96),(14,1.14),(17.6,1),(18,.72),(20,.86),(22,1),(32,.93),(42,.85),(49,1.08),(50,1.08),(54,.88),(58,1.02),(66,.9),(70,1.01)],
 'Sky':[(14,.73),(18,.67),(29,.92),(34,.76),(42,.76),(49,1.02),(50,1),(54,.73),(58,1),(62,.85),(70,1.02)],
 'Aria':[(9,1.18),(11,1.17),(14,1),(18,.98),(22,.85),(38,.85),(42,.74),(54,.99),(56,.94),(62,.85),(70,.76)],
 'Ghost':[(2,.76),(10,.92),(34,.69),(42,.9),(49,1),(56,.82),(66,1)],
 'Fleet':[(0,1.15),(2,1.15),(3,.95),(10,.8),(14,1.1),(15,.95),(20,.96),(26,1.17),(27,1),(34,1.1),(46,.88),(50,1.12),(51,1)],
 'Reactor':[(0,.88),(18,.82),(24,.95),(25.95,1.1),(26,1.45),(29.95,1.41),(30,.84),(66,1.25),(70,.82)]}
delay={'Signal':.035,'Aria':.013,'Under':.023,'Weight':.026,'Abyss':.03,'Sky':.028}
cfg['Counter']=(27,227,-.1,.03,.65)
cfg['Halo']=(26,235,.13,.01,.65)
for key,mult in dict(Vigil=.89,Under=1.26,Signal=1.04,Weight=.84,Reply=.88,Thunder=1.16,Storm=1.04,Fleet=1.24,Aria=.57,People=.84,Air=1.16,Reactor=1.31,March=1.13,Gleam=.83).items():
 cfg[key]=(cfg[key][0]*mult,*cfg[key][1:])
def track(k):
 lv,hp,pan,bright,wet=cfg[k]
 _,x=read(k+'.wav')
 x=x.astype('f')/(2147483648 if x.dtype==np.int32 else 1)
 x=filt(x,hp,'high')
 if bright:x+=bright*filt(x,2100,'high')
 if k=='Aria':x=filt(x,3950)
 if k in ('Storm','Weight','Abyss','Fleet','Air','March'):
  for i,val in [(2,1.08),(4,.46),(6,.87),(8,.36),(12,.52),(16,.26),(18,.69),(20,.4),(24,.29),(28,.53),(32,.6),(44,.48),(46,.69),(48,.32),(52,.32),(54,.72),(56,.4),(60,.27),(64,.39),(68,.25),(70,.68),(72,.41)]:
   if k=='March':continue
   if k=='Fleet':val=val**.54
   lo=round((B[i]-.22)*R);hi=round((B[i]+1.52)*R)
   x[lo:hi]*=np.interp(np.linspace(0,1,hi-lo),[0,.11,.78,1],[1,val,val,1])[:,None]
 if k=='Vigil':
  for i in (1,13,21,24,25,29,48,65,68,69,72):
   s=round((B[i]-.06)*R);e=round((B[i+1]+.12)*R)
   x[s:e]*=np.interp(np.linspace(0,1,e-s),[0,.17,.66,.92,1],[1,.93,.78,.58,1])[:,None]
 if k=='Signal':
  for i in [6,14,22,30,42,50,58,66,70]:
   s=round((B[i]-.22)*R);e=round((B[i+3]+1.1)*R)
   x[s:e]*=np.interp(np.linspace(0,1,e-s),[0,.05,.2,.36,.49,.66,.8,1],[.88,.95,1.19,1.05,.86,1.27,1.12,1])[:,None]
 if k=='Reactor':
  for i in (26,66):
   s=round(B[i]*R);e=round(B[i+4]*R)
   x[s:e]*=np.interp(np.linspace(0,1,e-s),[0,.16,.48,.94,1],[1,1.14,1.35,1.36,1])[:,None]
 # Rebalance by the loudest few seconds, keeping the full range of the performance
 rms=np.std(x.reshape(D*4,-1),axis=1)
 x*=lv*.001/np.mean(np.sort(rms)[-28:])
 x*=np.sqrt([1-pan,1+pan])
 if k in auto:x*=curve(auto[k])
 if k in delay:
  # Keep tonal entries soft with a little more bite on long accents
  for start,end,p,v in d['events']['Vow' if k=='Aria' else k]:
   if end-start<.56:continue
   s=round(start*R);e=round(end*R)
   a=np.linspace(0,1,e-s)
   x[s:e]*=np.interp(a,[0,.12,.37,.6,.88,1],[.84,1,1.13,1.02,.92,.8])[:,None]
 return k,x
def room(a,seed,rt,delay):
 rng=np.random.default_rng(seed)
 for j in range(2):
  t=np.arange(round(rt*R))/R
  ir=filt(rng.normal(size=len(t)).astype('f'),6500)
  ir*=np.exp(-6.2*t/rt)*np.clip((t-delay)*26,0,1)
  ir/=np.linalg.norm(ir)
  a[:,j]=oaconvolve(filt(a[:,j],210,'high'),ir)[:N]
 return a
def main():
 mix=np.zeros((N,2),'f');hall=np.zeros_like(mix);cathedral=np.zeros_like(mix)
 with ThreadPoolExecutor(4) as pool:
  for k,x in pool.map(track,cfg):
   mix+=x
   if k in ('Aria','Halo','Counter','Ghost','People','Dust','Breath'):cathedral+=x*cfg[k][-1]
   else:hall+=x*cfg[k][-1]
 mix+=room(hall,39,2.89,.023)+room(cathedral,27,4.36,.047)
 mix+=filt(mix,3550,'high')*.54
 # Parallel low shelf with compensated phase
 mix+=.27*filt(mix[::-1],178)[::-1]+.27*filt(mix,178)
 mix-=.10*filt(filt(mix,680,'high'),1800)
 mix-=filt(filt(mix,225,'high'),520)*.278
 mix*=curve([(0,.76),(1.8,1.05),(2,1.01),(5.8,1.04),(6,1),(9.8,.93),(10,.95),(13.8,1.12),(14,1),(18,.99),(22,1.06),(26,1),(30,.97),(33,1.08),(33.8,.72),(34,.78),(38,.86),(42,.77),(49,1.07),(50,.99),(58,1.04),(66,1.01),(70,1.04),(74,1.02),(76,1),(77,0)])
 # Glue with lookahead, gentle soft knee and no makeup on pauses
 lvl=np.std(mix.reshape(D*100,-1),axis=1)
 local=gaussian_filter1d(maximum_filter1d(lvl,17),9)
 gain=np.minimum(1.75,1.62*(np.maximum(.137,local)/.137)**-.57)
 mix*=np.interp(np.arange(N)/441,np.arange(len(gain)),gain)[:,None]
 mix=np.tanh(mix*1.05)
 print('Peak, RMS',abs(mix).max(),np.std(mix),np.round(np.std(mix.reshape(D//5,-1),axis=1),3))
 mix=mix[round(.774*R):round((B[74]+8.9)*R)]
 mix[:1200]*=np.linspace(0,1,1200)[:,None];mix[-R:]*=np.linspace(1,0,R)[:,None]
 write('Print.wav',R,mix)
if __name__=='__main__':main()
