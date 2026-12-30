from electronics import *
from scipy.signal import oaconvolve
import subprocess,sys
# name, strong 200ms rms target in thousandths, band limits, duck amount, room, pan
levels=[('fang',76,122,5400,.3,.085,0),('steel',64,89,9600,.0,.18,0),
('kick',149,28,12900,0,.015,0),('sub',87,29,158,.84,0,0),
('acid',60,108,4200,.61,.04,0),('motor',51,94,5800,.37,.075,0),
('drum',75,70,14300,.12,.22,0),('hats',27,960,15900,.21,.14,.04),
('fx',47,50,12600,.35,.23,0),('doom',72,69,6600,.33,.19,0),
('bite',52,118,7600,.21,.23,.12),('saws',53,100,8700,.17,.18,-.16),
('riser',26,460,7000,.27,.45,.21),('horn',76,135,7000,.155,.19,-.085),
('sky',52,245,7900,.19,.23,-.19),('crown',42,231,7500,.2,.26,.21),
('solo',129,96,8100,.05,.26,-.06),('glass',62,170,9800,.09,.35,.15),
('choir',46,195,7900,.25,.23,0),('lead',46,240,7100,.26,.14,0),
('arp',38,345,9400,.32,.14,0),('pad',30,169,5400,.37,.13,0),
('verb',24,330,6000,.34,0,0)]
def curve(nodes):
 a,b=zip(*nodes);return np.interp(np.arange(N),np.array(a)*R,b).astype('f')
def mix():
 m=blank(); room=blank()
 side=np.zeros(N,'f')
 for time in np.load('build/kicks.npy'):
  i=round(time*R); t=T(.32)
  side[i:i+len(t)]=np.maximum(side[i:i+len(t)],np.minimum(1,(.003+t)*300)*exp((np.maximum(t-.046,0)/.118)**1.76))
 sec=curve([(0,1),(62,1),(64,.2),(76,.2),(85,.85),(96,1),(126,1),(128,.49),(135,.52),(145,1),(192,1)])
 gate=curve([(i*.125+d,v) for i in range(8*194) for d,v in [(0,.32 if i%8 in (2,5,7) else .91),(.072,1 if i%8 in (0,3,6) else .38),(.119,.26)]])
 for key,target,lo,hi,duck,send,pan in levels:
  x=np.load('build/'+key+'.npy')
  x=filt(filt(x,lo,'high'),hi)
  if key in ['horn','bite','crown','doom','lead','choir','sky','arp','acid']:
   x-=.12*filt(x,[2150,4600],'bandpass',1)
  if key in ['doom','motor','acid','pad','choir','saws','horn']:
   x-=.23*filt(x,[245,415],'bandpass',1)
  if key=='choir':
   x=x*(1-(1-gate)*sec*.29)
  w=R//5
  rms=np.sqrt(np.mean(x[:,:N//w*w].reshape(2,-1,w)**2,axis=(0,2)))
  ref=np.mean(np.sort(rms)[-22:])
  assert ref>1e-6 and np.isfinite(x).all()
  x*=.001*target/ref
  if key in ['motor','doom','bite','saws','glass','horn','drum','arp','fx','lead']:
   ceiling=.001*target*(4.7 if key in ['drum','bite','saws','glass'] else 3.65)
   x=ceiling*np.tanh(x/ceiling)
  if key=='choir':x*=.53+.47*sec
  if key=='arp':x*=curve([(0,.67),(16,1.18),(31,1.11),(32,.69),(49,.85),(63,.76),(80,1.23),(95,1.4),(96,.78),(129,.68),(151,1.22),(160,.9),(191,.98)])
  if key=='lead':x*=curve([(0,1.2),(32,1.05),(80,1.22),(95,1.26),(96,1.1),(159,1.18),(160,.85)])
  if key in ['lead','arp','glass']:
   for j,v in enumerate([.29,.156,.081]):
    d=round((j+1)*.375*R)
    x[:,d:]+=filt(x[::-1,:-d],4300)*v
  if key=='motor':x*=sec
  x*=np.array([[1-pan],[1+pan]],dtype='f')
  if send:room+=x*send
  m+=x*(1-side*duck)
  print(key,round(float(ref),5),round(float(abs(x).max()),3),flush=True)
 for c in range(2):
  t=T(1.83)
  ir=noise(t,240,7900)*exp(t/.274)*np.clip((t-.018)/.041,0,1)
  ir/=np.linalg.norm(ir)
  for ms in (22,36,56,72,89):ir[int(R*(ms+U(-3,3))/1000)]+=U(.13,.32)
  m[c]+=oaconvolve(room[c]*.55+room[1-c]*.45,ir)[:N]*(1-side*.32)
 # Tight bus mutes expose the aspirated pickups.
 edits=[(0,.001),(.006,1)]
 for b in (7,31,47,63,79,87,94):
  a=b*2+cuts[b]*.5
  edits.extend([(a-.03,1),(a+.07,.09 if b in (47,79) else .34),(2*b+1.965,.16),(2*b+1.999,1)])
 edits.extend([(191.37,1),(191.9,.71),(192.64,.27),(193.49,0)])
 m*=curve(edits)
 m*=curve([(0,1),(58,1),(63,.93),(65,.76),(74,.84),(83,.9),(95,.98),(96,1.04),(125,1),(129,.83),(136,.96),(159,1),(160,1.065),(192,1.065)])
 m=filt(m,25,'high')
 mid=m.mean(0);diff=filt((m[0]-m[1])*.5,132,'high')*1.14
 m=np.stack([mid+diff,mid-diff])
 # A slow stereo-linked VCA before peak control.
 rms=np.sqrt(np.mean(m.reshape(2,-1,441)**2,axis=(0,2)))
 env=0.;gain=[]
 for r in rms:
  env+=(r-env)*(.24 if r>env else .04)
  gain.append(max(1,env/.167)**(-.39))
 m*=np.interp(np.arange(N),np.arange(len(gain))*441,gain).astype('f')
 m=.74*np.tanh(m/.74)
 print('mix rms 8 bars',np.round([x.std() for x in np.split(m[:,:R*192],12,axis=1)],3),'corr',np.corrcoef(m)[0,1])
 m.T.astype('<f4').tofile('build/mix.f32')
if __name__=='__main__':mix()
