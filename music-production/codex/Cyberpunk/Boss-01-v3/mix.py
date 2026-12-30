from grid import *
from scipy.signal import butter,sosfilt
import subprocess as sp,sys,re
def load(k):return np.load('build/'+k+'.npy')
def filt(x,l,h):return sosfilt(butter(2,[l,h],'bandpass',output='sos',fs=R).astype('f'),x)
def delay(a,g):
 y=a.copy()
 for j in range(1,4):
  n=round(j*.375*R)
  y[:,n:]+=a[::-1,:-n]*g**j
 return y
sc=load('side')
v=load('voice');br=load('hit');g=load('synth')
t=np.arange(2*R)/R
# resample the vocal into a formant-shifted, clocked transmission
for b in range(B):
 s=slice(2*b*R,2*(b+1)*R)
 idx=(t*8).astype(int)
 mask=np.array([1,0,0,.6,0,0,.8,0,0,1,0,.6,0,.66,.44,0])[idx]
 a=v[:,s].copy()
 for side in (0,1):
  r=t*(1.19+side*.013)
  if b%4==3:r[round(R*1.25):]=1+(r[round(R*1.25):]%.063)
  x=a[side,(r*R).astype(int)%len(t)]
  x*=.47+.53*np.sin(2*np.pi*t*(61+side*4))
  v[side,s]=np.tanh(x*39)*(.1+.9*mask)*np.clip((t%.125)*170,0,1)*np.clip((.125-t%.125)*88,0,1)*(.124 if 32<=b<40 or 56<=b<64 else .044)
 if b%4 not in [0,3]:br[:,s]*=.18
 if 32<=b<36:br[:,s]*=0;g[:,s]*=.18
 if 56<=b<60:g[:,s]*=.66
mix=load('beat')*.87+load('metal')*1.16+load('sub')*(1-.91*sc)
mix+=load('wires')*(1-.52*sc)*1.34
mix+=filt(np.tanh(g*6),104,3250)*.123*(1-.45*sc)
mix+=delay(filt(v,430,4800),.41)+delay(filt(np.tanh(br*32),190,3400),.17)*.091
mix+=delay(load('pulse'),.31)*1.34*(1-.38*sc)+delay(load('hook'),.26)*1.48*(1-.21*sc)
phase=load('final')
mask=np.ones(N,'f')
for b in [12,13,20,21,22,23,28,29,36,37,48,49,50,51,52,53,56,57,58,59,60,61,64,65,66,67,68,69,70,71,76,77,78,79]:
 mask[b*2*R:(b+1)*2*R]=.24
mix-=delay(load('hook'),.26)*1.48*(1-.21*sc)*(1-mask)
mix+=delay(phase,.31)*(1-.28*sc)
for b,k in cuts.items():
 i=int((2*b+k*.125)*R);j=2*(b+1)*R
 mix[:,i-882:i]*=np.linspace(1,0,882)
 mix[:,i:j]=0
 if b!=79:
  for m in range(3 if b in (7,31,63) else 1):
   n=round(R*.048);pos=j-(m+1)*n
   mix[:,pos:pos+n]=mix[::-1,i-3300:i-3300+n]*np.hanning(n)*.48
 else:
  mix[:,i:j]=mix[:,i-(j-i):i]*np.sin(np.linspace(0,np.pi,j-i))**2*.32
# digital buffer retriggers in the exposed bars
for b in [5,13,22,30,35,38,42,50,57,59,61,70,74,78]:
 i=round((2*b+1.5)*R)
 n=round(.0625*R) if b%2 else round(.125*R)
 a=mix[:,i:i+n].copy()
 for j in range(3 if b%2==0 else 6):
  x=a[:,::-1] if j==3 else a
  e=np.minimum(1,np.minimum(np.arange(n),np.arange(n)[::-1])/100)
  mix[:,i+n*j:i+n*(j+1)]=x*e*(1-.083*j)
mix=filt(mix,28,16800)
mid=mix.mean(0)
diff=filt((mix[0]-mix[1])*.5,132,15900)*1.14
mix=np.stack([mid+diff,mid-diff])
mix=.82*np.tanh(mix/.82)
mix[:,:170]*=np.linspace(0,1,170)
mix[:,-1200:]*=np.linspace(1,0,1200)
assert np.isfinite(mix).all()
print('rms',np.round([x.std() for x in np.split(mix,10,axis=1)],3),np.corrcoef(mix)[0,1],flush=True)
mix.T.astype('<f4').tofile('build/mix.f32')
sys.path.insert(0,'..')
from master import meter
src=['ffmpeg','-y','-v','error','-f','f32le','-ac','2','-ar','44100','-i','build/mix.f32']
sp.run(src+['-c:a','pcm_f32le','build/meter.wav'],check=True)
gain=-14.1-meter('build/meter.wav')[0]
print('gain',gain)
sp.run(src+['-af',f'volume={gain}dB,aresample=88200,alimiter=limit=0.81:attack=3:release=65:level=0:latency=1,aresample=44100','-metadata','title=Root Access','-metadata','artist=Codex','-metadata','album=Mythweaver | Cyberpunk Boss 1','-c:a','flac','-sample_fmt','s32','-bits_per_raw_sample','24','Root-Access.flac'],check=True)
sp.run(['ffmpeg','-v','error','-y','-i','Root-Access.flac','-b:a','320k','Root-Access.mp3'],check=True)
print(meter('Root-Access.mp3'))
