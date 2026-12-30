from score import *
from play import play
from voices import *
ns=events['Vow']
for i,row in enumerate(ns):
 row[2]-=12
 row[0]-=.03
 if i<len(ns)-1 and ns[i+1][0]-row[1]<.22:row[1]=ns[i+1][0]+.052
for k,nm in [('Counter','Sustain Ahhs'),('Halo','Sustain Oohs')]:
 voice("Micah's Choir",nm,2)
 a=v(play('Vow'),sample_rate=R,duration=duration,num_channels=2,reset=False,buffer_size=512)
 print(k,abs(a).max())
 with AudioFile(k+'.wav','w',R,2,bit_depth=24) as f:f.write(a)
