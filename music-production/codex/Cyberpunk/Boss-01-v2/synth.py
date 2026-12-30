from electronics import *
def freq(n):return 440*2**((n-69)/12)
def env(t,a,r):return np.minimum(1,t/a)*np.clip((t[-1]-t)/r,0,1)
sub,acid,arp,pad,lead=[blank() for _ in range(5)]
def bass(n,d,start,g,mode,slide=0):
 t=T(d)
 f=freq(n)
 phase=f*(t+(.028*(2**(slide/12)-1))*(1-exp(t/.028)))
 x=sin(phase)+.24*sin(phase*2-.05)+.082*sin(phase*3)
 add(sub,start,x*env(t,.008,.044),g)
 if mode==0:return
 for side in [-1,1]:
  a=f*2*(1+.006*side)*t+phase*2-f*2*t
  mod=sin(.52*t+.091*start)+.57*sin(1.93*t+.17*side)
  grit=.062+.126*exp(t/.083)+.035*mod
  y=sin(a+grit*sin(phase*3+.11*sin(t*3.13)))+.36*sin(a*2+.18*mod)+.35*sin(phase*3)
  y+=.45*(2*((a*.997+.08*mod)%1)-1)
  z=np.tanh(2.82*y+.12*noise(t,2200,7000)*exp(t/.074))
  z=filt(z,900+mode*460+int(U(0,700)))
  add(acid,start,z*env(t,.004,.028),g*(.61+.39*exp(t/.095)),side*.56)
def pluck(t0,n,v,p,shape):
 f=freq(n);t=T(.41)
 x=sin(f*t+.092*exp(t/.06)*sin(t*f*2))+.52*sin(t*f*2.002)*exp(t/.13)+.18*sin(t*f*4.01)*exp(t/.059)
 if shape:x+=.17*sin(f*3*t+.16*sin(t*5))
 add(arp,t0,x*exp(t/(.066+.041*v))*env(t,.002,.04),v,p)
for b in range(96):
 start=b*2;g=power[b];root,*q=chord(b);cut=cuts.get(b,4)
 if 32<=b<40 or 64<=b<68:
  bass(root,1.94,start,.54 if b<40 else .82,0)
 else:
  if b<8 or 48<=b<56 or b>=88:steps=pulses(b)
  elif b in range(40,44):steps=[0,1.5,2.75]
  else:steps=[0,.5,1,1.5,2,2.5,3,3.5] if b%4==0 else [[0,.5,1.25,1.5,2.25,2.5,3,3.5],[0,.75,1.5,2,2.5,2.75,3.5],[0,.5,1,1.75,2.5,3,3.25,3.5]][b%4-1]
  steps=[s for s in steps if s<cut]
  for i,s in enumerate(steps):
   d=(steps+[cut])[i+1]-s
   n=root
   if b%4==1 and i==2:n+=12
   if s==3.5 and b%4==2:n+=7
   if s>=3 and b in (7,23,55,79,87):n+=1
   v=g*(1 if i==0 else .87 if s*2%2 else .92)
   bass(n,d*(.39 if 47<b<56 or b>=88 else .475),start+s*.5,v,1+int(b>=48)+int(b>=80),(-5 if s==0 and b%4==0 else 0))
 if b in (0,1,2,3,32,33,34,35,64,65,79,95):steps=[3,6,12] if b<4 else []
 elif b in range(36,44) or 48<=b<52:steps=[0,3,5,8,11,14]
 else:steps=list(range(16))
 pattern=[[1,3,2,4,1,2,3,2,0,3,2,4,1,3,2,3],[0,2,4,1,3,2,4,3,1,2,4,3,2,1,0,2],[4,3,1,2,4,2,0,1,3,2,1,3,2,4,3,2]][(b//8+b//2)%3]
 for i in steps:
  if i>=cut*4 or (b%4==3 and i in [5,6,12]):continue
  n=q[pattern[i]]+12*(1 if b>=16 or i%4==3 else 0)
  if i in (3,11) and b in range(72,94):n+=12
  v=[.92,.52,.68,.88,.45,.71,.99,.5][i%8]*g*(.72 if b<8 or 48<=b<56 else 1)
  pluck(start+i*.125+.008*(i%2)+U(-.003,.003),n,v,.59*sin(i*.276+b*.13),b//16%2)
  parts['arp'].append((start+i*.125,.102,n,int(v*110)))
 for j,n in enumerate(q[1:]):
  t=T(2.85);f=freq(n)
  for side in [-1,1]:
   a=f*t*(1+side*.0047)+U(0,1)+.031*sin(t*.46+U(0,1))
   x=sum(sin(a*h)/h**1.21 for h in range(1,9))
   add(pad,start,x*env(t,.36,.98)*(.83+.17*sin(t*.58+.21*j)),1 if b>=32 and b<48 or b>=64 else .56,.88*side)
# The AI answers the horn with wide, bending notes
def reply(b,notes):
 prev=None
 for beat,n,d in notes:
  t=T(d*.5+.055);f=freq(n);a=U(0,1)
  bend=(freq(prev)-f if prev else -.06*f)*exp(t/.031)
  for side in [-1,1]:
   hz=f*(1+.0037*side+.0046*sin(t*5.28+a)*np.minimum(1,t/.31))+bend
   phase=np.cumsum(hz/R,dtype='d')
   x=sum(sin(phase*h+.085*sin(t*.7+a)*h)/h**1.3 for h in range(1,11))
   x=np.tanh(1.26*x+.35*sin(phase*.5))
   add(lead,b*2+beat*.5,x*env(t,.026,.082)*(.75+.25*exp(t/.28)),.74,.51*side)
  prev=n
  parts['answer'].append((b*2+beat*.5,d*.5,n,94))
for b in [5,13,53,61]:
 reply(b,[(0,72,1.4),(1.5,73,.72),(2.25,72,.66),(3,68,1.8),(5,66 if b!=61 else 65,.65),(5.75,65,1.12),(7,60,.89)])
reply(29,[(0,77,1.33),(1.5,75,.46),(2,73,1.92),(4,72,3.5),(8,67,1.25),(9.5,64,1.35)])
reply(42,[(0,66,2.7),(3,70,.85),(4,73,3.7),(8,72,1.4),(9.5,68,2.28),(12,65,3.8),(16,67,1.4),(17.5,70,2),(20,76,2.5)])
reply(72,[(0,70,3),(3,73,.86),(4,77,2.8),(7,75,1),(8,72,4.5),(13,68,1),(14,65,1.8),(16,68,2.8),(19,72,.78),(20,73,3.7),(24,75,2.7),(27,70,.88),(28,67,1.8)])
reply(85,[(0,72,1.4),(1.5,68,1.43),(3,65,1.8),(5,66,1),(6,70,1.8),(8,67,2),(10,64,1.25)])
reply(91,[(0,70,1.4),(1.5,75,2.4),(4,73,3),(7,70,1),(8,65,1.42),(9.5,66,2.25),(12,67,1.35),(13.5,64,1.85),(16,65,2.46)])
for key,a in zip(('sub','acid','arp','pad','lead'),(sub,acid,arp,pad,lead)):store(key,a)
import json
Path('build/add.json').write_text(json.dumps({k:parts[k] for k in ('arp','answer')}))
