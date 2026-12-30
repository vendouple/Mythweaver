import json,numpy as np
from scipy.io.wavfile import write
from scipy.signal import butter,sosfilt,oaconvolve
d=json.load(open('timing.json'))
R=44100;D=d['duration']
rng=np.random.default_rng(9648)
def add(a,s,x,p=0):
 i=round(s*R)
 a[i:i+len(x)]+=x[:,None]*np.sqrt([1-p,1+p])
def noise(t,f):
 x=sosfilt(butter(2,f,btype='band',fs=R,output='sos'),rng.normal(size=len(t)))
 return x/np.std(x)
def save(a,name):write(name+'.wav',R,a*(.87/np.max(abs(a))))
def blank():return np.zeros((D*R,2),'f')
kick,air,drive=blank(),blank(),blank()
for s,lv,k in d['impacts']:
 t=np.arange(int(R*[3.4,1.2,.78][k]))/R
 pitch=[44,65,105][k]*rng.uniform(.94,1.03)
 for i in range([5,3,2][k]):
  f=pitch*[1,1.59,2.04,2.62,.76][i]
  phase=(f*t-(.98+rng.uniform(-.26,.26))*np.exp(-t*41))*2*np.pi
  x=(np.sin(phase)+.24*np.sin(phase*1.99+.71))*np.exp(-t*[3.6,7,9][k]*(1+i*.21))
  x+=noise(t,[80,550])*.35*np.exp(-t*15)
  x+=noise(t,[1150,6500])*.22*np.exp(-t*70)
  x*=np.clip(t*850,0,1)*lv/(1+.46*i)*[1.15,.66,.67][k]
  add(kick,s+i*.004,x,0 if not i else rng.uniform(-.51,.51))
 if not k:
  for p in (-.76,.76):
   y=noise(t,[140,1450])*.85*np.exp(-t*2.4)+noise(t,[1000,9500])*.46*np.exp(-t*4)
   add(air,s+.02,y*lv*np.clip(t*28,0,1),p)
  add(kick,s,np.sin(6.283*(38*t-2.9*np.exp(-t*9)))*np.exp(-1.88*t)*.85*lv*np.clip(t*90,0,1))
for s,l,v in d['swells']:
 t=np.arange(int(l*R))/R
 for p in [-.8,.8]:
  y=.34*noise(t,[310,1700])+.2*noise(t,[1500,7200])
  y*=np.clip(t/l,0,1)**3
  y+=.15*noise(t,[90,310])*(t/l)**2
  add(air,s-l-.02,y*v*np.clip((l-t)*18,0,1),p)
for i,r in enumerate(d['roots'][:74]):
 if i in [1,2,3,4,5,6,7,8,9,14,15,16,17,22,23,24,25,26,27,28,29,30,31,32,44,45,46,47,48,50,51,52,53,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72]:
  f=440*2**((r-69)/12)
  if f>=60:f/=2
  for j in range(8):
   s=d['beats'][8*i+j]
   t=np.arange(round(.38*R))/R
   fast=26<=i<30 or 66<=i<70
   x=np.sin(6.283*f*t)+.5*np.sin(12.566*f*t)+.31*np.sin(18.849*f*t)
   if fast:
    x+=sum((np.sin(6.283*f*n*t)+np.sin(6.304*f*n*t))*.82/n for n in range(4,22))
    x=np.tanh(2.4*x)+.4*x
   x*=np.exp(-t*(11 if fast else 8))*np.minimum(1,t*145)*np.clip((.38-t)*23,0,1)
   add(drive,s,x*(.91 if j%3==0 else .62)*(1.05 if fast else .55))
save(kick,'Fleet');save(air,'Air');save(drive,'Reactor')
