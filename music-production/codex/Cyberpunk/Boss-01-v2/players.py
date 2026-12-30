from chart import *
import sys,subprocess,time,concurrent.futures
import instruments as k
import numpy as np
patches={'horn':('Brass_Horns_a4',0,.15),'saws':('Strings_Celli',1,.042),'solo':('Strings_Celli',0,.135),'riser':('Strings_Violins_2',3,.09),'sky':('Strings_Violins_1',0,.155),'crown':('Brass_Trumpets_a3',0,.138),'glass':('Piano',0,.014)}
def midi(key):
 latency=patches.get(key,(0,0,dict(motor=.004,bite=.028,doom=.072,choir=.13).get(key,0)))[2]
 events=[]; frames=np.arange(0,L,1/28)
 env=np.zeros(len(frames))
 for t,d,n,v in parts[key]:
  events.append((.5+t-latency,d,n,v))
  a=max(0,int((t-.2)*28));b=int((t+d+.14)*28)
  x=np.clip((frames[a:b]-t+.10)/(d+.10),0,1)
  swell=np.sin(x**1.45*np.pi)*(.26 if d>.45 else .08)
  env[a:b]=np.maximum(env[a:b],(.73+swell-.24*x**6)*v/112)
 if key not in ['motor','glass']:
  for t,e in zip(frames,env):
   energy=power[min(95,int(t/2))]
   for cc,value in [(1,34+e*86*energy**.54),(11,64+e*58*energy**.4)]:
    events.append((bytes([176,cc,min(127,int(value))]),.5+t-latency))
 return events
def track(key):
 if key=='motor':p=k.surge('Basses/Attacky.fxp')
 elif key=='bite':p=k.orchestra('Brass/trombone-SEC-staccato-DXF.sfz')
 elif key=='doom':p=k.orchestra('Brass/all-brass-SEC-normal-DXF.sfz')
 elif key=='choir':p=k.load_xml(k.SPL,k.splice_xml("Sustain Ahhs","1.0.2"))
 else:
  n,a,_=patches[key];p=k.load_xml(k.BBC,k.activate(k.nks(n),a))
 time.sleep(3)
 k.render(p,[],.5,False)
 out=k.render(p,midi(key),L+.5,False)[:,R//2:]
 peak=abs(out).max()
 print('RESULT',key,len(parts[key]),round(float(peak),4),np.round([float(x.std()) for x in np.array_split(out,12,axis=1)],4),flush=True)
 assert peak>.0001 and np.isfinite(out).all()
 np.save('build/'+key,out)
def worker(key):
 r=subprocess.run([sys.executable,'-B',__file__,key],capture_output=True,timeout=400)
 print(key,r.returncode,[x for x in r.stdout.decode(errors='ignore').splitlines() if x.startswith('RESULT')],r.stderr[-380:] if r.returncode else '',flush=True)
 return r.returncode
if __name__=='__main__':
 if len(sys.argv)>1:track(sys.argv[1])
 else:
  with concurrent.futures.ThreadPoolExecutor(4) as pool:sys.exit(max(pool.map(worker,parts)))
