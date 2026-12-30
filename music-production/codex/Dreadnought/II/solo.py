from score import *
from voices import *
voice("Micah's Choir","Sustain Ahhs",2)
rng=np.random.default_rng(133)
out=np.zeros((2,R*duration),'f')
ns=sorted(events['Vow'])
for i,(s,end,p,vel) in enumerate(ns):
 before=i>0 and s-ns[i-1][1]<.17
 after=i+1<len(ns) and ns[i+1][0]-end<.17
 if after:end=ns[i+1][0]+.167
 s+=.072
 L=end-s
 transpose=max(0,p-75)
 rate=2**(transpose/12)
 ev=[Message('note_on',note=p-transpose,velocity=109,time=.08),Message('note_off',note=p-transpose,time=.08+rate*(L+.46))]
 a=v(ev,duration=.95+rate*(L+.51),sample_rate=R,num_channels=2,reset=True)
 t=np.arange(round((L+(.068 if after else .31))*R))/R
 trem=(1-np.exp(-t*2.9))*np.sin(2*np.pi*(rng.uniform(4.86,5.35)*t+.09*t*t)+rng.random()*6)
 cents=22*trem-52*np.exp(-t*21)+rng.uniform(-5,4)
 if before:cents+=np.clip(ns[i-1][2]-p,-3,3)*36*np.exp(-t*26)
 if after:cents+=np.clip(ns[i+1][2]-p,-3,3)*25*np.exp(-np.maximum(0,L+.049-t)*23)
 grid=np.cumsum(rate*2**(cents/1200))+.09*R
 env=np.sin(np.minimum(1,t/(.075 if before else .17))*1.57)*np.cos(np.clip((t-L+.062)/(.125 if after else .36),0,1)*1.57)
 env*=.76+.24*np.sin(np.minimum(1,t/(L+.06))*np.pi)+.038*trem
 new=np.array([np.interp(grid,np.arange(len(x)),x) for x in a])
 new*=env*(vel/115)**1.35/max(.015,np.std(new))
 j=round(s*R)
 out[:,j:j+len(t)]+=new
 print(i,p,round(float(abs(new).max()),2))
with AudioFile('Aria.wav','w',R,2,bit_depth=24) as f:f.write(out*.85/abs(out).max())
