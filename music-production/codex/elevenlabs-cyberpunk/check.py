from pathlib import Path
import numpy as np,subprocess as sp
from scipy.signal import correlate
def check(p):
 raw=sp.check_output(['ffmpeg','-v','error','-xerror','-i',str(p),'-ac','1','-ar','8000','-f','f32le','-'])
 x=np.frombuffer(raw,'<f4')
 assert np.isfinite(x).all() and abs(x).max()>.01
 spec=np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(x,512)[::80]*np.hanning(512)))
 flux=np.maximum(0,np.diff(np.log1p(spec),axis=0)).mean(axis=1)
 ac=correlate(flux-flux.mean(),flux-flux.mean(),method='fft')[len(flux)-1:]
 k=np.argmax(ac[38:112])+38
 print(p.stem, round(len(x)/8000,2), round(6000/k),round(ac[k]/ac[0],2),flush=True)
for p in sorted(Path().glob('*.mp3')):check(p)
