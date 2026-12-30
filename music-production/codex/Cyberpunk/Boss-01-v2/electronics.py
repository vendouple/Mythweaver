from chart import *
import numpy as np
from scipy.signal import butter,sosfilt
from math import pi
rng=np.random.default_rng(73414)
U=rng.uniform
N=int(R*L)
def T(d):return np.arange(round(d*R),dtype='f')/R
def blank():return np.zeros((2,N),dtype='f')
def filt(a,f,ty='low',o=2):return sosfilt(butter(o,f,ty,fs=R,output='sos').astype('f'),a)
def noise(t,lo,hi):return filt(filt(rng.standard_normal(len(t),dtype='f'),lo,'high'),hi)
def sin(x):return np.sin(x*(2*pi))
def exp(x):return np.exp(-x)
def add(bus,t,x,v=1,pan=0):
 i=round(t*R);j=min(N,i+len(x));a=max(0,i)
 if j<=a:return
 for c,g in enumerate([1-pan,1+pan]):bus[c,a:j]+=x[a-i:j-i]*(v*g**.5)
def store(key,a):
 assert np.isfinite(a).all()
 print(key,abs(a).max(),a.std(),flush=True);np.save('build/'+key,a.astype('f'))
def kick():
 t=T(.57)
 ph=43.65*t+2.18*(1-exp(t/.025))+.60*(1-exp(t/.0033))
 body=sin(ph+.035)+.23*sin(ph*2+.18)*exp(t/.074)+.16*sin(3*ph)*exp(t/.094)
 knock=noise(t,880,9600)*exp(t/.005)+.55*sin(ph*4)*exp(t/.012)
 return filt(np.tanh(1.75*body*exp((t/.195)**1.65)+.96*knock)*np.minimum(1,t*4000),26,'high')
def snare():
 t=T(.65)
 tick=noise(t,780,9700)
 clap=sum(np.roll(tick*exp(t/.013),i) for i in (0,327,733,1180))
 metal=sum(sin(t*f+.58*(1-exp(t/.009))) for f in [341,499,726,1201,1710])
 x=sin(180*t+.95*(1-exp(t/.009)))*exp(t/.078)+.14*metal*exp(t/.048)
 x+=.59*clap+.68*tick*exp(t/.10)+noise(t,500,2100)*exp(t/.19)
 return np.tanh(1.45*x)*np.minimum(1,t*4000)
def hat(d):
 t=T(5*d)
 a=sum(np.sign(sin(t*f)) for f in [362,471,806,1074,1563,2267])
 return filt(.17*a+noise(t,3900,16000),6600,'high')*exp(t/d)*np.minimum(1,t*2400)
def rim(f):
 t=T(.38)
 return (.25*noise(t,1400,6200)*exp(t/.027)+sum(sin(t*f*k)*exp(t/(.087/k)) for k in [1,1.47,2.474,3.92,6.11])*.26)*np.minimum(1,t*2400)
def tom(f):
 t=T(.84);p=f*t+2.3*(1-exp(t/.047))
 return np.tanh((sin(p)+.32*sin(p*1.503)+.36*sin(p*2.18))*exp(t/.172)+noise(t,450,5500)*exp(t/.04))
def drums():
 K=blank();D=blank();H=blank();F=blank()
 k=kick();s=[snare() for _ in range(5)]
 metal=[rim(n) for n in [523,694,932,1046]]; toms=[tom(n) for n in [76,100,130,171]]
 kicks=[];midi=[]
 for b in range(96):
  z=b*2;g=power[b];cut=cuts.get(b,4)
  if b<8:ks=[[0,1.5,2.25],[0,2.5,3.25],[0,1.5,2.75],[0,2.25],[0,1.5,2,3],[0,1.75,2.5],[0,1,2,3],[0,1.5,2.5]][b]
  elif 32<=b<40:ks=([0, .75] if b%2==0 else []) if b>=36 else []
  elif 40<=b<44 or 64<=b<68:ks=[0,2.75] if b%2==0 else [0,1.5,3]
  elif 48<=b<56 or 88<=b<94:ks=[0,.75,1.5,2,2.75,3.5] if b%2==0 else [0,1.25,2,3,3.5]
  elif b==95:ks=[0,1.5,2.25]
  elif b%8==7:ks=[0,1,1.75,2.5,3]
  else:ks=[0,1,2,3]+([3.5] if b%8 in [2,5] else [])
  for t in ks:
   if t>=cut:continue
   strength=(.5+.5*g)*(1 if t==0 else .91 if t%1==0 else .75)
   add(K,z+t*.5,k,strength);kicks.append(z+t*.5);midi.append((z+t*.5,.1,36,int(120*strength)))
  slow=b<8 or 16<=b<24 or 32<=b<44 or 48<=b<56 or 64<=b<72 or b>=88
  for t in ([] if 32<=b<39 or b==95 else [2] if slow else [1,3]):
   if t>=cut:continue
   a=z+t*.5+U(.004,.014);add(D,a,s[b%5],.83*g);midi.append((a,.11,38,108))
   add(D,a+.014,rim(398),.27*g,.25)
   if b%4==2:add(D,a+.345,s[3],.135,-.2)
  if b>=4 and not 32<=b<40:
   for i in range(16):
    if (slow and i%2 and b%4!=2) or i*.25>=cut:continue
    if i%2 and U()<.46:continue
    if i%4==0 and U()<.59:continue
    a=z+i*.125+(.012 if i%2 else 0)+U(-.003,.003)
    op=i%4==2 and b>=8
    add(H,a,hat(.094 if op else .018),(.22 if op else .119)*g*U(.66,1.2),U(-.42,.42))
    midi.append((a,.06,46 if op else 42,74 if op else 50))
  if b%2 in (0,1) and not 32<=b<36:
   for j,i in enumerate(([3,7,10,14] if b%2 else [2,5,11,13])[:2 if slow else 4]):
    if i*.25>=cut:continue
    add(H,z+i*.125+U(.002,.015),metal[(j+b)%4],g*U(.11,.21),(-1)**j*.58)
  if b%4==3 or b in [46,78,93,94]:
   for j in range(6):
    t=2.25+j*.25
    if t>=cut or b in [35,39] or (j==2 and b%8==3):continue
    add(D,z+t*.5+U(-.005,.005),toms[[3,3,2,0,1,0][j]],g*(.31+.063*j),.35-j*.145)
  if b in [44,45,46,47,76,77,78,79]:
   for i in range(8 if b%4==0 else 16):
    u=i*(.5 if b%4==0 else .25)
    if u>=cut:break
    add(D,z+u*.5+U(-.005,.005),s[i%5],(.08+.082*(b%4)+u*.04)*(.65 if i%4 else 1),(-1)**i*.33)
  if b in [0,4,8,16,24,32,40,48,56,64,68,72,80,88,95]:
   t=T(3.1)
   for pan in [-.68,.68]:
    wash=noise(t,3600,13500)*exp(t/.67)+noise(t,320,2100)*exp(t/.99)
    add(F,z,wash,.29 if b!=32 else .14,pan)
    add(F,z,tom(55),.78,pan*.55)
   add(F,z,sin(t*36+6*(1-exp(t/.24)))*exp(t/.65),.68)
  if b in [7,15,23,31,39,47,55,63,71,79,87,94]:
   d=3.6 if b in [47,79] else 1.74;t=T(d)
   for pan in [-.8,.8]:
    x=noise(t,690,7800)+.115*sin(230*t+t*t*141/d+.3*sin(5*t))
    add(F,z+cut*.5-d,x*(t/d)**2.8,.32,pan)
  if b in [3,7,15,31,47,51,63,79,87,94]:
   # Repeating mechanical relay collapses into the empty downbeat.
   for j in range(6):
    t=T(.048);x=noise(t,1700,8400)+.58*sin(t*(660+j*46))
    add(F,z+cut*.5-.34+j*.055,x*exp(t/.018),.44-j*.049,(-1)**j*.7)
 np.save('build/kicks',kicks);np.save('build/drummidi',midi)
 for name,x in zip(('kick','drum','hats','fx'),(K,D,H,F)):store(name,x)
if __name__=='__main__':drums()
