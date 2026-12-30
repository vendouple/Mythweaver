from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from host import *
from pedalboard.io import AudioFile
def voice(family,name,ver):
 base=(Path(__file__).resolve().parents[1]/'2.bin').read_bytes()
 x=base[232:].split(b'\0')[0]
 x=x.replace(b'Synth Strings',family.encode()).replace(b'Strings Pad',name.encode()).replace(b'version="1.0.0"',b'version="1.0.'+str(ver).encode()+b'"').replace(b'16777216',str(16777216+ver*256).encode())
 data=b'VC2!'+struct.pack('<I',len(x))+x+base[base.index(b'</SpliceINSTRUMENT>')+len(b'</SpliceINSTRUMENT>'):-48]
 c=bytearray(base[:224]+data)
 for pos,num,fmt in [(40,len(c),'<Q'),(68,len(c)-72,'>I'),(220,len(data),'>I')]:struct.pack_into(fmt,c,pos,num)
 v.preset_data=bytes(c)+struct.pack('<4sI4sQQ4sQQ',b'List',2,b'Comp',48,len(c)-48,b'Cont',len(c),0)
 time.sleep(1.55)
 print(family,name,v.preset_data[280:440])
if __name__=='__main__':
 for i,s in enumerate([('Choir','Choir',1),("Micah's Choir","Sustain Ahhs",2),("Micah's Choir","Sustain Oohs",2),('Gaelic Voices','Ahs',1)]):
  voice(*s)
  a=v([Message('note_on',note=n,velocity=113,time=.5) for n in (60,67,75)]+[Message('note_off',note=n,time=3) for n in (60,67,75)],sample_rate=44100,duration=5,reset=False)
  print(i,abs(a).max())
  with AudioFile('choir%d.wav'%i,'w',44100,2) as f:f.write(a)
