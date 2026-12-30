from mido import Message,MetaMessage,MidiFile,MidiTrack
import random,math,json
random.seed(463)
tracks=['Horns_a4','Violins_1','Violins_2','Celli','Basses','Bass_Trombones_a2','Tuba','Trumpets_a3','Violas','Percussion_Percussion','Flutes_a3','Choir','Harp_and_Celeste','Tenor_Trombones_a3']
short=[2,3,13]
parts=[[] for n in tracks]
def note(k,t,p,d,v):
 t+=random.uniform(-.022,.022)
 v=max(1,min(126,int(v*random.uniform(.94,1.05))))
 parts[k].extend([Message('note_on',note=p,velocity=v,time=t),Message('note_off',note=p,velocity=0,time=t+d)])
H=dict(c=[36,48,51,55,60],a=[32,48,51,56,60],f=[29,48,53,56,60],g=[31,47,50,55,59],d=[37,49,53,56,61],b=[34,46,50,53,58],e=[39,46,51,55,58],s=[31,48,50,55,60],h=[35,47,50,53,56],m=[33,48,51,53,57],l=[36,48,52,55,60])
seq='ccddccag'+'ccafdcsg'+'ccaebfsg'+'aebccfdg'+'acfebfsg'+'ffmaddsg'+'ccae bfsg'.replace(' ','')+'aebccfdg'+'cadgfahg'+'cccc'
assert len(seq)==76
# The challenge, descending answer, and rising counterphrase
A=[[(0,55,.68),(.75,60,1.6),(2.5,62,.38),(3,63,.93)],[(0,63,1.35),(1.5,60,.45),(2,56,1.84)],[(0,58,.68),(.75,63,1.65),(2.5,65,.4),(3,67,.95)],[(0,65,1.45),(1.5,62,.45),(2,60,1.85)],[(0,67,1.35),(1.5,63,.42),(2,60,.7),(2.75,62,.67),(3.5,63,.42)],[(0,65,2.3),(2.5,60,.38),(3,56,.9)],[(0,61,1.38),(1.5,60,.4),(2,56,.85),(3,53,.8)],[(0,55,1.7),(2,59,1.2),(3.5,55,.38)]]
B=[[(0,60,1.4),(1.5,63,.46),(2,68,1.85)],[(0,67,2.4),(2.5,63,.45),(3,58,.85)],[(0,62,1.3),(1.5,65,.45),(2,70,1.87)],[(0,67,2.45),(2.5,63,.4),(3,62,.87)],A[4],A[5],A[6],A[7]]
A[1]=[(0,63,1.35),(1.5,60,.45),(2,55,1.84)]
A[6]=[(0,60,1.35),(1.5,58,.4),(2,55,.86),(3,50,.85)]
hits=[]; choir=[]
def energy(i):
 return .55+i*.03 if i<8 else .77 if i<16 else .91 if i<24 else 1 if i<32 else .44+(i-32)*.028 if i<40 else .65+.047*(i-40) if i<48 else 1 if i<56 else 1.09 if i<64 else 1.12 if i<72 else .98
for i,ch in enumerate(seq):
 if i>72:break
 t=i*4; r,x,y,z,w=H[ch]; q=i%8; E=energy(i)
 def n(k,p,s=0,d=3.91,v=96):note(k,t+s,p,d,v*E)
 drive=8<=i<32 or 40<=i<72
 full=24<=i<32 or 48<=i<72
 cut= i in (7,15,31,47,63,71)
 length=2.48 if cut else 3.86
 if i==72:length=11.5
 n(4,r,0,length,102)
 if i<8 or full or 16<=i<24 or i>=44:
  n(6,r,0,length if q%2==0 or i==72 else 1.45,107)
  n(5,r+12,0,length if not drive else 1.18,104)
  if full or i<8 or i==72:n(5,z,0,length if not drive else 1.17,88)
 if drive:
  for j in range(16):
   if cut and j>=10:break
   if i<12 and j%2 or 40<=i<44 and j%2:continue
   p=([w,z,y,z,w,y,z,y,w,z,x,y,z,w,z,y] if i%2==0 else [y,z,w,z,x,y,z,w,y,w,z,y,x,z,y,z])[j]
   if i>=12:n(2,p+12,j/4,.19,109 if j in (0,6,12) else 85 if j%2==0 else 67)
   if j in ([0,2,3,6,8,10,12,13,14] if q%2==0 else [0,2,4,6,7,10,11,12,14,15]):
    n(3,[r+12,z,r+12,x][j%4],j/4,.205,113 if j in [0,6,12] else 84)
  if i>=16:
   for s in ([0,1.5,3] if q%2==0 else [0,1,2.5,3.5]):
    if cut and s>=2.5:continue
    for p in [r+12,y]:n(13,p,s,.29,96 if s else 111)
 if i<8 or 32<=i<48 or full or i==72:
  n(8,y+12,0,length,88)
  if i<8 or 32<=i<40 or i==72:n(8,x+12,0,length,80)
 if i in [0,2,4,6]:
  n(0,z,0,2.85,113);n(0,x,0,2.85,107)
  n(1,w+12,1,2.76,71)
 if i in (8,10,12,14):
  for j,p in enumerate([r+24,r+31,r+24]):n(0,p,[0,.75,1.5][j],[.6,.57,1.1][j],105)
 if 16<=i<32 or 48<=i<64:
  for s,p,d in (B if i in range(24,32) or i>=56 else A)[q]:
   if cut and s>=3:continue
   n(0,p,s,d,113)
   if full:n(1,p+12,s,d,104)
   if i>=56 or 24<=i<28:n(7,p+12 if p<=60 else p,s,d,94)
 if 32<=i<40:
  for s,p,d in B[q]:
   n(1,p+12,s,d,105)
   if i>=36:n(0,p,s,d,80)
  for j,p in enumerate([x,y,z,w,y+12,z,w,z]):n(12,p+12,j/2,.46,99 if j%2==0 else 78)
 if 40<=i<48 or 64<=i<72:
  n(1,z+12,0,1.86,101);n(1,w+12,2,.55 if cut else 1.85,105)
  for s,p,d in [(0,x,1.4),(1.5,z,.67),(2.25,y,.57),(3,x,.85)]:
   if cut and s>2:continue
   n(0,p+12,s,d,109)
   if i>=64:n(7,p+12,s,d,100)
 if i==72:
  for k,p in [(0,60),(0,67),(1,79),(1,75),(7,72),(5,48)]:n(k,p,0,8.7,112)
 if (full and q in (1,3,5)) or 36<=i<40:
  for j,p in enumerate([w,z,y,x,y,z,w,y+12]):n(10,p+24,2+j*.25,.2,82)
 if i<6 or 24<=i<39 or i>=44:
  for p in [x,y,z,w+12]:
   n(11,p,0,length,90)
   choir.append([t,p,length,E])
 if not 32<=i<40:
  rhythm=[0] if not drive else ([0,1.5,2.75,3] if i%2==0 else [0,.75,2,2.5,3.5])
  if cut:rhythm=[0,.75,1.5,2.25]
  for s in rhythm:
   v=113 if s==0 else 76 if s%1 else 95
   n(9,r%12+48,s,.32,v)
   hits.append([t+s,v*E/115,0])
  if q in (3,7) and drive:
   for j in range(8 if not cut else 5):n(9,55,3+j*.125,.09,45+9*j)
 if i in [0,4,8,16,24,28,32,40,48,56,60,64,68,72]:hits.append([t,1 if i!=32 else .5,1])
 if i in [8,16,24,32,48,56,64,72]:hits.append([t,1,2])
for k,part in enumerate(parts):
 part.extend([Message('note_on',note=int(k in short),velocity=100,time=-.88),Message('note_off',note=int(k in short),time=-.68)]) if k!=11 else None
 for j in range(76*8):
  e=energy(j//8)
  for cc,v in [(1,105*e+8*math.sin(j*.56)),(11,101+12*math.sin(j*.34)+7*math.sin(j*.72))]:
   part.append(Message('control_change',control=cc,value=int(min(127,v)),time=j*.5-.2))
 for m in part:
  m.time=max(0,.6*(1+m.time)-(0 if k in short+[9,12] else .091))
 part.sort(key=lambda m:m.time)
mid=MidiFile(ticks_per_beat=480)
for k,part in enumerate(parts):
 tr=MidiTrack();mid.tracks.append(tr);tr.append(MetaMessage('track_name',name=tracks[k]))
 if not k:tr.append(MetaMessage('set_tempo',tempo=600000))
 last=0
 for m in part:
  tick=round(m.time*800);tr.append(m.copy(time=tick-last));last=tick
mid.save('Dreadnought.mid')
json.dump([hits,choir],open('layers.json','w'))
