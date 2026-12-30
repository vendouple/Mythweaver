import json,numpy as np,subprocess as sp
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from html import escape
items=json.loads(Path("catalog.json").read_text())
def prep(item):
 path='../../../public/music/BGM/'+item['mood']+'/cyberpunk/'+item['file']
 if item['mood']=='boss': path='archive/boss/'+item['file']
 assert Path(path).is_file()
 item['url']=path
 a=np.frombuffer(sp.check_output(['ffmpeg','-v','error','-xerror','-i',path,'-ac','1','-ar','4000','-f','f32le','-']),dtype='<f4')
 assert abs(len(a)/4000-item['length'])<.005 and np.isfinite(a).all()
 bins=np.sqrt(np.mean(a[:len(a)//96*96].reshape(96,-1)**2,axis=1))
 item["wave"]=np.clip(np.round((bins/np.percentile(bins,94))**.86*19),1,21).astype(int).tolist()
with ThreadPoolExecutor(5) as ex:list(ex.map(prep,items))
Path('Cyberpunk.m3u8').write_text('#EXTM3U\n'+''.join('#EXTINF:'+str(round(m['length']))+','+m['title']+'\n'+m['url']+'\n' for m in items),encoding='utf-8')
src=Path('player.tpl').read_text(encoding='utf-8')
Path('Listen.html').write_text(src.replace('/*catalog*/',json.dumps(items,separators=(',',':'))),encoding='utf-8')
