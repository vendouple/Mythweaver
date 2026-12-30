from pathlib import Path
import sys,subprocess as sp
sys.path.insert(0,'..')
from master import meter
import numpy as np
def report(p):
 print(p,meter(p))
 x=np.frombuffer(sp.check_output(['ffmpeg','-v','error','-i',str(p),'-f','f32le','-']),'<f4').reshape(-1,2)
 print('duration',len(x)/44100,'mono fold dB',20*np.log10(x.mean(axis=1).std()/x.std()),'peak',abs(x).max())
 for j in range(0,192,16):
  a=x[j*44100:(j+16)*44100].mean(axis=1).reshape(-1,4410)
  ps=abs(np.fft.rfft(a*np.hanning(4410),axis=1))**2
  vals=10*np.log10(np.maximum(1e-12,ps.mean(axis=0)/4410**2*5.33))
  f=[2,6,12,25,50,100,200,400,800,1600]
  print(j,round(float(20*np.log10(a.std())),1),[round(float(10*np.log10(sum(10**(vals[s:e]/10))))) for s,e in zip(f,f[1:])])
if __name__=='__main__':report(sys.argv[1])
