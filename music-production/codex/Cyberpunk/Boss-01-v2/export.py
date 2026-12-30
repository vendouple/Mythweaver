from pathlib import Path
import subprocess as sp,sys
from verify import report
stem='One-Face-a-Million-Eyes'
def encode(gain):
 args=['ffmpeg','-y','-v','error','-f','f32le','-ar','44100','-ac','2','-i','build/mix.f32','-af',f'equalizer=f=350:t=q:w=1.0:g=-0.65,equalizer=f=2550:t=q:w=0.84:g=1.45,volume={gain}dB,aresample=88200,alimiter=limit=0.825:attack=4:release=75:level=0:latency=1,aresample=44100']
 tags={'title':'One Face, a Million Eyes','album':'Mythweaver | Cyberpunk','artist':'Codex','genre':'Industrial','comment':'Boss 01, alternate score. F minor / 120 BPM.'}
 for k,v in tags.items():args+=['-metadata',k+'='+v]
 sp.run(args+['-c:a','flac','-sample_fmt','s32','-bits_per_raw_sample','24',stem+'.flac'],check=True)
 sp.run(['ffmpeg','-v','error','-y','-i',stem+'.flac','-c:a','libmp3lame','-b:a','320k','-id3v2_version','3',stem+'.mp3'],check=True)
 report(stem+'.mp3')
if __name__=='__main__':encode(float(sys.argv[1]))
