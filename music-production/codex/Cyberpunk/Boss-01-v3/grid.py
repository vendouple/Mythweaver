from pathlib import Path
import numpy as np
R=44100
B=80
N=R*B*2
Path('build').mkdir(exist_ok=True)
roots=[
[0,0,0,1,0,0,0,7],[0,0,0,0,0,0,1,7],
[0,0,0,1,0,0,8,7],[0,0,3,1,0,0,1,7],
[0,0,0,0,8,8,1,7],[0,0,0,1,0,0,6,1],
[0,0,0,0,3,3,1,7],[0,0,0,0,1,1,7,7],
[0,0,0,1,0,0,3,7],[0,0,1,7,0,0,1,0]]
def root(b):return 29+roots[b//8][b%8]
cuts={3:14,7:11,15:14,23:15,31:10,39:11,43:14,47:12,55:14,63:9,71:12,75:14,79:13}
def riff(b):
 seq=[[0,3,6,7,10,12,14],[0,2,3,6,9,11,14],[0,3,5,6,8,11,12,15],[0,2,5,7,10,11,14]]
 if b in range(32,36):seq=[[0,6,11]]*4
 if 40<=b<48 or b>=72:seq=[[0,2,4,7,10,12,14],[0,3,6,8,9,12,15],[0,2,5,8,11,14],[0,1,2,6,10,12]]
 stop=cuts.get(b,16)
 a=[i for i in seq[b%4] if i<stop]
 for j,i in enumerate(a):
  n=root(b)
  gap=(a+[stop])[j+1]-i
  if (j==2 and b%4==1) or i==7 and b%2==0:n+=12
  if i==11 and b%4==2:n+=1
  if i==14 and b%4==0:n+=7
  yield i,n,gap
if __name__=='__main__':
 import instruments as k,time
 def render(key,p,ev):
  time.sleep(2)
  k.render(p,[],.25,False)
  a=k.render(p,ev,2*B+.5,False)[:,R//2:]
  print(key,float(abs(a).max()),flush=True)
  assert a.std()>1e-6
  np.save('build/'+key,a)
 ev=[(.5+2*b+i*.125,min(.21,g*.105),n+12,115 if i%3==0 else 91) for b in range(B) for i,n,g in riff(b)]
 render('synth',k.surge('Basses/Attacky.fxp'),ev)
 ev=[(.47+2*b+i*.125,.19,root(b)+12,120) for b in range(B) for i in (0,6,11) if i<cuts.get(b,16)]
 render('hit',k.orchestra('Brass/trombone-SEC-staccato-DXF.sfz'),ev)
 render('voice',k.load_xml(k.SPL,k.splice_xml('Sustain Ahhs','1.0.2')),[(.38+b*2,1.78,root(b)+24,103) for b in range(B)])
