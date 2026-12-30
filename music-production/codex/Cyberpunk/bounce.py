from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess as sp,sys,time
import os,shutil
compiler=shutil.which("g++") or r"D:\Dev\msys64\ucrt64\bin\g++.exe"
engine=Path("build/engine.exe")
if not Path("build").is_dir() or not any(Path("build").glob("*.notes")):
 raise SystemExit("Run score.py in this folder first")
if not engine.exists() or engine.stat().st_mtime<Path("city.cpp").stat().st_mtime:
 env=dict(os.environ)
 env["PATH"]=str(Path(compiler).parent)+os.pathsep+env["PATH"]
 sp.run([compiler,"-std=c++17","-O3","-static","city.cpp","-o",str(engine)],env=env,check=True)
def render(job):
 start=time.time()
 sp.run(['build/engine.exe',str(job),str(job.with_suffix('.raw'))],check=True)
 print(job.stem,round(time.time()-start,2),flush=True)
jobs=sorted(Path('build').glob('*.notes'))
prio='01 19 11 18 04 28 26 33 59 39 47 22'.split()
jobs.sort(key=lambda f:prio.index(f.stem) if f.stem in prio else 99)
with ThreadPoolExecutor(6) as pool:list(pool.map(render,[j for j in jobs if len(sys.argv)==1 or j.stem in sys.argv]))
