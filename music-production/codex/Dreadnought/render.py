from score import *
from patches import *
from pedalboard.io import AudioFile
for k,name in enumerate(tracks):
 if k==11 or Path(name+'.wav').exists():continue
 load(name)
 time.sleep(.5)
 a=v(parts[k],duration=188,sample_rate=44100,num_channels=2,reset=False,buffer_size=1024)
 print(name,abs(a).max(),np.round(np.sqrt(np.mean(a[:,:44100*180].reshape(2,10,-1)**2,axis=(0,2))),4),flush=True)
 with AudioFile(name+'.wav','w',44100,2,bit_depth=24) as f:f.write(a)
