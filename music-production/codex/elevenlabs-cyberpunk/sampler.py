from pathlib import Path
import subprocess as sp
paths=[line for line in Path('Cyberpunk.m3u8').read_text().splitlines() if line.endswith('.mp3')]
assert len(paths)==19
Path('preview').mkdir(exist_ok=True)
with sp.Popen(['ffmpeg','-v','error','-y','-f','s16le','-ar','44100','-ac','2','-i','-','-b:a','192k','preview/Sampler.mp3'],stdin=sp.PIPE) as enc:
 for path in paths:
  start={'dread.mp3':85,'lobby.mp3':92,'weaving.mp3':34,'battle.mp3':64,'wonder.mp3':110}.get(path,105 if path.startswith('outro') else 76)
  x=sp.check_output(['ffmpeg','-v','error','-ss',str(start),'-t','10','-i',path,'-af','afade=t=in:d=0.18,afade=t=out:st=9.4:d=0.6','-ac','2','-ar','44100','-f','s16le','-'])
  assert len(x)==1764000
  enc.stdin.write(x)
assert enc.returncode==0
