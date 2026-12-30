import numpy as np, json
from scipy.signal import butter,sosfilt,iirpeak,lfilter,oaconvolve
from scipy.io.wavfile import write
R=44100
rng=np.random.default_rng(18)
hits,choir=json.load(open('layers.json'))
def blank():return np.zeros((188*R,2),'f')
def noise(t,h):return sosfilt(butter(2,h,fs=R,output='sos'),rng.normal(size=len(t)))
def add(a,s,x,pan):
 i=int(s*R)
 for k,b in enumerate([1-pan,1+pan]):a[i:i+len(x),k]+=x[:len(a[i:i+len(x)])]*np.sqrt(b)
def room(a,rt,wet):
 for k in [0,1]:
  t=np.arange(int(rt*R))/R
  ir=noise(t,5200)*np.exp(-6*t/rt)*np.clip((t-.027)*26,0,1)
  ir/=np.linalg.norm(ir)
  a[:,k]+=wet*oaconvolve(a[:,k],ir.astype('f'))[:len(a)]
def save(a,name):
 print(name,abs(a).max(),np.std(a),flush=True)
 write(name+'.wav',R,a/abs(a).max()*.92)
a=blank();b=blank()
for beat,level,kind in hits:
 s=.6+beat*.6
 if kind==0:
  t=np.arange(R*2)/R
  f=49+rng.uniform(-2,2)
  x=np.sin(6.283*(f*t-1.62*np.exp(-38*t)))+ .45*np.sin(6.283*(1.55*f*t-.65*np.exp(-42*t)))+.25*np.sin(6.283*2.15*f*t)
  x=x*np.exp(-4.8*t)+noise(t,950)*2*np.exp(-15*t)+noise(t,5500)*.48*np.exp(-53*t)
  add(a,s,x*level**2,rng.uniform(-.16,.16))
 elif kind==1:
  t=np.arange(5*R)/R
  for side in [-1,1]:
   x=noise(t,14500)-noise(t,3200)
   x=sosfilt(butter(2,4100,'high',fs=R,output='sos'),x)
   add(b,s,x*(.28*np.exp(-1.6*t)+.14*np.exp(-6*t))*level,.62*side)
  x=np.sin(6.283*(33*t-1.1*np.exp(-24*t)))*np.exp(-2.2*t)
  add(a,s,x*level,0)
 else:
  t=np.arange(2*R)/R
  for side in [-1,1]:
   add(b,s-2,noise(t,8200)*(t/2)**4*.37,.74*side)
room(a,2.8,.54);room(b,3.9,.5);save(a,'Impact');save(b,'Swells')
a=blank()
for beat,p,d,e in choir:
 for j in range(5):
  t=np.arange(int((d*.6+1.12)*R))/R
  f=440*2**((p-69+rng.normal(0,.084))/12)
  phase=f*t+f*.00017*np.sin(6.283*rng.uniform(4.6,5.65)*t+rng.uniform(0,6.28))+f*.00048*np.sin(6.28*t*.67+j)+rng.random()
  wave=2*(phase%1)-1
  wave=sosfilt(butter(1,900,fs=R,output='sos'),wave)
  x=wave*.15
  for hz,amp in ([(790,.86),(1170,.57),(2620,.23),(3400,.10)] if e>.85 else [(470,.81),(970,.45),(2510,.14)]):
   x+=amp*lfilter(*iirpeak(hz*rng.uniform(.95,1.08),6,fs=R),wave)
  env=np.minimum(1,t/.36)**1.4*np.exp(-4.7*np.maximum(0,t-d*.6))*(1+.09*np.sin(t*7+j))
  add(a,.49+beat*.6+rng.uniform(-.08,.08),x*env*e**1.55,rng.uniform(-.89,.89))
room(a,4.9,.96);save(a,'Choir')
