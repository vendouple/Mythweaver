from electronics import *
from scipy.signal import resample_poly
# Phase distortion, a detuned fifth and mutually moving formants, oversampled.
a=blank();trans=blank()
for b in range(96):
 if b in range(32,40) or b in range(64,68):continue
 root=chord(b)[0];cut=cuts.get(b,4)
 full=(b<4 or b in range(48,56) or b>=80)
 steps=pulses(b)
 if not full and b%2:steps=[0,1.5,2.75]
 if b in range(40,44):steps=[0,2.75]
 steps=[s for s in steps if s<cut]
 for j,s in enumerate(steps):
  dur=(steps+[cut])[j+1]-s
  d=min(dur*.47,.53 if j==0 else .345)
  if b%4==3 and j==0:d=dur*.47
  t=T(d*2)/2
  f=440*2**((root-69)/12)
  vol=power[b]*(1 if full else .68)*(.98 if j==0 else .79)
  for side in [-1,1]:
   phase=f*(1+.005*side)*(t+.004*(1-exp(175*t)))
   if b%4==3 and s==0:phase+=f*.07*(t/d)**3
   grow=.5+.46*sin(.19*b+.22+side*.06+t*(1.6+j*.27))
   x=sin(phase*2+(.075+.33*grow+.2*exp(t/.043))*sin(phase*6+.038*sin(phase*3)))
   x+=.69*sin(phase*3+.11*sin(phase*2))+.27*sin(phase*4+.09*sin(phase*7))
   x+=.33*sin(phase*1.004)+noise(t,2400,8900)*.14*exp(t/.068)
   y=resample_poly(np.tanh(3.6*x),1,2)
   u=t[::2];y=filt(y,4200)
   y+=1.3*filt(y,[640,1060],'bandpass')*grow[::2]+1.1*filt(y,[1520,2370],'bandpass')*(1-grow[::2])
   y=filt(y,114,'high')
   e=np.minimum(1,u/.003)*np.clip((d-u)/.028,0,1)*(.6+.4*exp(u/.098))
   add(a,b*2+s*.5+U(0,.006),np.tanh(1.2*y)*e,vol,.89*side)
 if b in [0,4,8,16,24,40,48,52,56,64,72,80,88,92,95]:
  t=T(1.7)
  for side in [-1,1]:
   v=noise(t,1680,7600)*exp(t/.186)+.57*noise(t,560,3500)*exp(t/.61)
   for n in [7,11.04,16.15,22.4,31.1,45.6]:
    v+=.14*sin(f*n*(t+.011*(1-exp(t/.07)))+side*.04)*exp(t/.38)
   add(trans,b*2,v,.9,.85*side)
for z in np.load('build/kicks.npy'):
 t=T(.14)
 y=sin(108*t+2.14*(1-exp(t/.005)))+.64*noise(t,800,5500)*exp(t/.014)
 add(trans,z,np.tanh(y*2.75)*exp(t/.038),1.36)
store('fang',a);store('steel',trans)
