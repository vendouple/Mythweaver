from host import *
root=Path('D:/Dev/Song Development/SpitFire')
def load(inst):
 f=next(root.rglob('*'+inst+'.nksf'))
 a=f.read_bytes()
 x=a[a.index(b'VC2!')+8:a.index(b'</SPITFIREAUDIO_AUNTIE>')+23]
 x=x[:x.index(b'</SPITFIREAUDIO_AUNTIE>')]+b'</SPITFIREAUDIO_AUNTIE>'
 base=Path(__file__).with_name('0.bin').read_bytes()
 data=b'VC2!'+struct.pack('<I',len(x))+x+b'\0'+base[base.index(b'</SPITFIREAUDIO_AUNTIE>')+24:-48]
 c=bytearray(base[:224]+data)
 for pos,num,fmt in [(40,len(c),'<Q'),(68,len(c)-72,'>I'),(220,len(data),'>I')]:struct.pack_into(fmt,c,pos,num)
 v.preset_data=bytes(c)+struct.pack('<4sI4sQQ4sQQ',b'List',2,b'Comp',48,len(c)-48,b'Cont',len(c),0)
 time.sleep(.65)
 print(inst,re.findall(b'<META [^>]+',v.preset_data)[0][:78],flush=True)
if __name__=='__main__':
 for inst,n in [('Horns_a4',60),('Celli',48),('Percussion_Percussion',43)]:
  load(inst)
  a=v([Message('note_on',note=n,time=.2),Message('note_off',note=n,time=1)],sample_rate=44100,duration=2,reset=False)
  print(abs(a).max())
