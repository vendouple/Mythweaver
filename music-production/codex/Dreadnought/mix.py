import numpy as np
from scipy.io.wavfile import read,write
from scipy.signal import butter,sosfilt,oaconvolve
R=44100
mix=np.zeros((188*R,2),'f')
def filt(a,f,typ):return sosfilt(butter(2,f,typ,fs=R,output='sos'),a,axis=0).astype('f')
names='Horns_a4-final Violins_1-final Violins_2 Celli Basses Bass_Trombones_a2 Tuba Trumpets_a3 Violas Percussion_Percussion Flutes_a3 Choir Harp_and_Celeste Tenor_Trombones_a3 Impact Swells'.split()
levels=[46,36,26,29,31,32,22,25,20,33,15,31,19,24,47,14]
hp=[105,176,182,95,38,75,43,165,130,46,240,145,170,110,30,900]
pan=[-.10,-.23,.18,.24,.06,.14,.03,.19,-.09,-.09,-.17,0,-.33,.14,0,0]
for name,lv,f,p in zip(names,levels,hp,pan):
 r,a=read(name+'.wav')
 a=a.astype('f')/(2**31 if a.dtype==np.int32 else 1)
 a=filt(a,f,'high')
 a*=np.array([1-p,1+p])
 rms=np.std(a.reshape(94,-1),axis=1)
 a*=lv*.001/np.mean(sorted(rms)[-7:])
 print(name,round(abs(a).max(),3))
 if name.startswith('Horns') or name.startswith('Violins_1'):
  a+=.28*filt(a,1550,'high')
 mix+=a
rng=np.random.default_rng(811)
for j in [0,1]:
 t=np.arange(3*R)/R
 ir=filt(rng.normal(size=len(t)),5500,'low')*np.exp(-2.65*t)*np.clip((t-.033)*40,0,1)
 ir=ir/np.linalg.norm(ir)
 mix[:,j]+=.27*oaconvolve(filt(mix[:,j],230,'high'),ir.astype('f'))[:len(mix)]
mix+=.27*filt(mix,3100,'high')
mix-=.14*filt(filt(mix,170,'high'),500,'low')
mix*=np.interp(np.arange(len(mix))/R,[0,18,39,58,76,78,93,114,135,153,172,178,183,185],[.76,.79,.94,.94,.94,.88,.91,.94,.94,1,1.03,.9,.6,0])[:,None]
mix=np.tanh(mix*1.85)
mix=mix[int(.53*R):185*R]
print('peak',abs(mix).max(),'rms',np.std(mix),np.round(np.std(mix[:180*R].reshape(18,-1),axis=1),3))
write('Master.wav',R,mix)
