from grid import *
from scipy.signal import butter,sosfilt,resample_poly
import json
rng=np.random.default_rng(427)
def filt(x,l,h):
 return sosfilt(butter(2,[l,h],'bandpass',output='sos',fs=R).astype('f'),x)
def time(d):return np.arange(round(R*d),dtype=np.float32)/R
def S(x):return np.sin(6.2831853*x)
def D(x):return np.exp(-x)
def noise(t,l,h):return filt(rng.normal(size=len(t)).astype('f'),l,h)
def hz(n):return 440*2**((n-69)/12)
def env(t,a=.002,r=.015):return np.clip(t/a,0,1)*np.clip((t[-1]-t)/r,0,1)
def blank():return np.zeros((2,N),dtype='f')
def add(y,s,x,g=1,p=0):
 i=round(s*R);j=min(N,i+len(x))
 if i<0 or j<=i:return
 y[0,i:j]+=x[:j-i]*(g*(1-p)**.5)
 y[1,i:j]+=x[:j-i]*(g*(1+p)**.5)
def save(k,x):np.save('build/'+k,x);print(k,x.std(),flush=True)
drums,breaks,low,wires,top,stabs=[blank() for _ in range(6)]
midi={'kick':[],'snare':[],'drive':[],'pulse':[],'acid':[]}
# Compressor control track
sc=np.zeros(N,'f')
t=time(.47)
p=46*t+2.54*(1-D(t/.022))+.61*(1-D(t/.003))
k=np.tanh(2.64*(S(p)+.23*S(p*3+.11)+.11*S(p*4))*D((t/.182)**1.48)+noise(t,1400,11000)*1.7*D(t/.008))*env(t,.0004)
k=filt(k,23,14400)
t=time(.44)
s=S(182*t+1.9*(1-D(t/.011)))*D(t/.058)
snap=noise(t,750,9200)*D(t/.032)
s+=sum(np.roll(snap,i) for i in (0,312,740))*.63+noise(t,1580,12500)*D(t/.128)*.87
s+=.4*S(348*t+.32*S(525*t))*D(t/.074)
s=np.tanh(1.87*s)*env(t,.0004)
for b in range(B):
 z=b*2;n=root(b);end=cuts.get(b,16)
 half=40<=b<48 or 72<=b<76
 quiet=32<=b<40
 drive=.32 if 32<=b<36 else .66 if quiet or 56<=b<60 else 1
 ks=[0,4,8,12]
 if b<4 or half:ks=[0,3,6,10,12] if b%2==0 else [0,5,8,9,14]
 if quiet:ks=[] if b<36 else [0,6,12]
 if b in [14,30,54,70,78]:ks+=[14]
 if b==79:ks=[0,3,6,8,10,12]
 for i in ks:
  if i>=end:continue
  a=z+i*.125;v=1 if i%4==0 else .77
  add(drums,a,k,.365*v)
  midi['kick'].append((a,.10,36,int(120*v)))
  u=time(.31);j=round(a*R)
  sc[j:j+len(u)]=np.maximum(sc[j:j+len(u)],D((np.maximum(u-.044,0)/.105)**1.85))
 for i in ([8] if half or b<4 else [4,12]):
  if i>=end or b in range(32,36):continue
  a=z+i*.125+.007
  add(drums,a,s,.252*drive);midi['snare'].append((a,.11,38,110))
  add(breaks,a+.046,s,.047*drive,.46)
 if b%4==3 or b in [38,62,77]:
  for i in range(5):
   u=time(.16);a=z+end*.125-.47+i*.089
   x=S((212-i*28)*u+1.67*(1-D(u/.02)))+.52*noise(u,1200,5200)
   add(breaks,a,np.tanh(x*2)*D(u/.06),(.054+i*.026)*drive,.58-.24*i)
 for i in range(end):
  a=z+i*.125+(.009 if i%2 else 0)
  if i%4==2 or (b>=4 and i%2 and rng.random()<.62):
   op=i%4==2 and not half
   u=time(.28 if op else .11)
   x=noise(u,7200,16300)+.13*S(u*6744+.46*S(3288*u))
   add(breaks,a,x*D(u/(.083 if op else .017))*env(u,.0008),drive*(.103 if op else .064),rng.uniform(-.55,.55))
  if i in ([1,7,9,14] if b%2 else [3,6,11,13]):
   u=time(.21);f=[680,1350,410,934][(b+i)%4]
   x=S(f*u+.41*S(u*f*1.492)*D(u/.027))+.54*noise(u,3100,11100)
   add(breaks,a,x*D(u/.038)*env(u,.0006),drive*.076,.64*S(.31*i))
 # Bit-crushed rivet press
 if b%2==0 or half:
  for side in [-1,1]:
   u=time(.62);x=noise(u,610,4600)
   for f in [198,415,683,1072,1903,2734]:
    x+=.24*S((f+side*.87)*u+1.4*(1-D(u/.022)))
   add(breaks,z,np.tanh(2*x)*D(u/.149),.098*drive,side*.86)
 # syncopated distorted reese with a pitch-diving tail
 for i,p,gap in riff(b):
  a=z+i*.125;d=min(.65,gap*.119)
  if quiet:d=gap*.12
  midi['drive'].append((a,d,p,110))
  u=time(d);f=hz(p)
  slide=(b%4==3 or half) and gap>=3
  phi=f*(u+.003*(1-D(u/.012))-(.17*u*u/d if slide else 0))
  add(low,a,(S(phi)+.24*S(2*phi))*env(u,.005,.024),.194*(.48 if quiet else .94))
  if b in range(32,36):continue
  for side in [-1,1]:
   u=time(2*d)/2
   x=f*(u*(1+.009*side)+.009*(1-D(u/.019))-(.16*u*u/d if slide else 0))
   m=.18+.12*S(b*.17+u*3.75+.1*side)+.28*D(u/.036)
   # Edge from a hard-synced oscillator under a formant sweep
   y=S(2*x+m*S(6*x+.07*S(4*x)))+.53*S(3*x+.078*S(x*5))+.29*(2*((x*4.013)%1)-1)
   y+=.37*S((2*x%1)*(4+4*D(u/.068)))
   y=resample_poly(np.tanh(3*y),1,2)
   u=u[::2]
   v=.5+.49*S(i*.17+u*3+.36*b)
   y+=v*filt(y,560,1050)*1.5+(1-v)*filt(y,1420,2680)
   y=filt(np.tanh(y),102,4600 if half or b>=64 else 3040)
   add(wires,a,y*env(u,.002,.018)*(.56+.44*D(u/.08)),drive*(.136 if i==0 or half else .108),side*.9)
 # A tight two-oscillator resonant line moves against the bass.
 if b>=4 and b not in range(32,36):
  pattern=[0,12,7,13,0,7,12,0,15,7,12,0,7,13,12,7] if b%2==0 else [0,7,12,0,13,12,7,0,7,12,0,19,15,12,7,12]
  for i in range(end):
   if half and i not in [2,5,7,11,14] or b<8 and i%2==0:continue
   nn=n+24+pattern[i]
   if b in range(24,32) or b>=64:nn+=12 if i%4==3 else 0
   f=hz(nn);u=time(.173);a=z+i*.125+.009*(i%2)
   x=S(f*u+(.27+.16*S(b*.16+i*.03))*D(u/.045)*S(f*2*u))+.48*S(f*u*2.006)
   x+=.37*S(f*u*3.002)*D(u/.077)
   add(top,a,np.tanh(x*1.55)*D(u/(.044+.034*(i%3==0)))*env(u,.002),(.079 if i%3==0 else .046)*drive,.66*S(i*.28+.25*b))
   midi['pulse'].append((a,.09,nn,94))
 # Alarm motif, changing register, cutoff and attack shape
 a0=[(0,0,2.6),(3,12,1.4),(6,13,.92),(7,12,2.28),(11,6,1.56),(14,7,1.42)]
 a1=[(1,7,1.45),(3,3,1.4),(6,0,4.4),(12,-1,.84),(13,0,1.61)]
 a2=[(0,12,4.4),(5,15,.94),(6,13,2.4),(10,12,1.3),(12,7,3)]
 a3=[(0,6,1.8),(3,7,2.4),(6,3,.95),(8,0,3.63)]
 hooks=[a0,a1,a2,a3]
 if b<4 or b in range(8,12) or 16<=b<32 or 40<=b<44 or 48<=b<56 or b>=64:
  for i,step,l in hooks[b%4]:
   if i>=end:continue
   nn=53+step+(12 if 24<=b<32 or 68<=b<72 else -12 if half else 0)
   f=hz(nn);d=min(l,end-i)*.125;u=time(d+.036)
   a=z+i*.125;midi['acid'].append((a,d,nn,110))
   for side in [-1,1]:
    phase=f*(u*(1+.0057*side)+.009*(1-D(u/.023))+.00038*S(6*u))
    if i==6 and b%4==1:phase-=f*.23*u**3/d**2
    saw=sum(S(phase*j)/j for j in range(1,12))
    y=saw+.55*S(phase*1.5+.18*S(phase*3)*D(u/.084))+.26*S(phase*.5)
    y=np.tanh(2.6*y)
    y=filt(y,180,2100+2100*(i%3==0))
    add(stabs,a,y*env(u,.004,.035)*(.52+.48*D(u/.11)),.069 if b<16 else .084,side*.75)
 # Downward electrical sweeps and the short-circuit before the resets
 if b%8==7:
  a=z+end*.125
  for j in range(8):
   u=time(.043)
   x=S((1060+j*136)*u+.138*S(u*3087))+noise(u,820,8000)
   add(breaks,a-.394+j*.048,x*env(u,.002,.015),.082,(-1)**j*.8)
  u=time(1.34)
  add(breaks,a-1.34,noise(u,2350,14100)*(u/1.34)**3,.15)
 if b%8==0:
  for side in [-1,1]:
   u=time(1.5);x=noise(u,800,11100)+.37*S(311*u+214*(1-D(u/.42)))
   add(breaks,z,x*D(u/.31),.148,.84*side)
for key,bus in zip(['beat','metal','sub','wires','pulse','hook'],[drums,breaks,low,wires,top,stabs]):save(key,bus)
np.save('build/side',sc)
Path('build/events.json').write_text(json.dumps(midi))
