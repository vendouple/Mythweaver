import json,subprocess as sp,hashlib
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from master import meter
items=json.loads(Path('catalog.json').read_text())
def check(m):
 path=Path('../../../public/music/BGM')/m['mood']/'cyberpunk'/m['file']
 if m['mood']=='boss': path=Path('archive/boss')/m['file']
 code=sp.check_output(['ffprobe','-v','error','-show_entries','stream=codec_name,channels,sample_rate,bit_rate:format=duration:format_tags=title','-of','json',path])
 meta=json.loads(code);a=meta['streams'][0]
 assert a['codec_name']=='mp3' and a['channels']==2 and a['sample_rate']=='44100' and a['bit_rate']=='224000'
 assert abs(float(meta['format']['duration'])-m['length'])<.1 and meta['format']['tags']['title']==m['title']
 loud,peak,lra,rests=meter(path)
 assert -19<loud<-13 and peak<=-.95 and not rests,(m,loud,peak,rests)
 return dict(m,LUFS=loud,dBTP=peak,LRA=lra,sha256=hashlib.sha256(path.read_bytes()).hexdigest())
with ThreadPoolExecutor(5) as pool:report=list(pool.map(check,items))
assert len(set(a['sha256'] for a in report))==60
print('All masters verified',sum(a['length'] for a in report),min(a['length'] for a in report),max(a['length'] for a in report),max(a['dBTP'] for a in report))
Path('build/qc.txt').write_text(json.dumps(report,indent=1))
