from grid import *
import json
from scipy.signal import butter,sosfilt
rng=np.random.default_rng(33)
def bp(x,l,h):return sosfilt(butter(2,[l,h],fs=R,btype='bandpass',output='sos'),x)
def S(x):return np.sin(np.pi*2*x)
def hz(n):return 440*2**((n-69)/12)
a=np.zeros((2,N),'f')
events=[]
def solo(b,phrase,gain):
 prev=None
 for start,n,d in phrase:
  i=int((b*2+start*.125)*R)
  t=np.arange(int(R*d*.125))/R
  e=np.clip(t/.012,0,1)*np.clip((t[-1]-t)/.047,0,1)
  f=hz(n)
  for c in [0,1]:
   x=(f*t+((hz(prev)-f) if prev else -f*.29)*.047*(1-np.exp(-t/.047)))
   x+=.045*S(5.8*t+c*.13)*np.minimum(t*4,1)
   x*=1+.003*(2*c-1)
   y=sum(S(x*j+.046*S(1.94*t)*j)/j**.93 for j in range(1,16))
   y+=.38*S(x*.5)+.29*S(x*1.5+.35*S(x*2))
   y=bp(np.tanh(1.48*y),263,4900)
   a[c,i:i+len(t)]+=gain*y*e*(.76+.24*np.exp(-t/.145))
  events.append((i/R,d*.125,n,102));prev=n
u=[(0,65,5.8),(6,72,3.2),(10,73,1.5),(12,72,5.5),(19,68,2.5),(22,67,3.3),(26,65,4.2)]
v=[(0,60,2.7),(3,65,7.3),(11,66,2.1),(14,68,5.1),(20,66,2.5),(23,65,3.1),(27,60,2.35)]
w=[(0,77,8.5),(9,75,2.4),(12,72,5.9),(18,68,2.4),(21,72,3.8),(25,77,4.6)]
for b,ph in [(20,u),(22,v),(48,u),(50,v),(60,v),(64,u),(66,v),(68,w),(70,[(0,75,4),(5,72,6),(12,68,3),(16,67,5),(22,64,4)]),(76,u),(78,[(0,66,3),(3,70,3),(6,73,5),(12,72,6),(19,65,9)])]:
 solo(b,ph,.092 if b>=64 else .075)
for b in [12,28,36,52,56,58]:
 solo(b,[(0,53,10),(11,60,4),(17,54,9),(27,53,4)],.069)
for b in [7,15,23,31,39,47,55,63,71,79]:
 t=np.arange(R*3)/R
 i=(b*2-1)*R
 for c in range(2):
  x=bp(rng.normal(size=len(t)),1700,10400)
  a[c,i:i+len(t)]+=(x+.35*S(168*t+t**3*41+c*.2))*(t/3)**3*.14
for b in list(range(24,32))+list(range(61,80)):
 for j in ([2,5,8,10,13,15] if b%2 else [1,4,7,9,12,14]):
  if j>=cuts.get(b,16):continue
  t=np.arange(int(.141*R))/R
  x=np.tanh(bp(rng.normal(size=len(t)),680,7900)+S(t*222+1.3*(1-np.exp(-t*140))))*np.exp(-t*26)
  i=round((b*2+j*.125+.006)*R)
  a[:,i:i+len(t)]+=x*(.086 if b>=64 else .062)
np.save('build/final',a)
p=Path('build/events.json')
p.write_text(json.dumps(dict(json.loads(p.read_text()),override=events)))
