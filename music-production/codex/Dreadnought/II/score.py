# Dreadnought II | The Last Signal
import math, random, json, bisect
from collections import defaultdict
from mido import MidiFile, MidiTrack, Message, MetaMessage
import numpy as np
R=44100
rng=random.Random(31041)
# Bass plus open and closed voicings in the middle register
chords=dict(c=(36,48,51,55,60),a=(32,48,51,56,60),b=(34,46,50,53,58),
 e=(39,46,51,55,58),f=(29,48,53,56,60),d=(37,49,53,56,61),g=(31,47,50,55,59),
 h=(35,47,50,53,56),s=(31,48,50,55,60),p=(31,46,51,55,58),j=(34,48,51,55,60),
 u=(33,48,53,57,60),x=(38,48,50,53,56),r=(36,48,53,55,60))
progression='cs'+'cjaf'+'caeb'+'fadg'+'caeb'+'fasg'+'cdag'+'ccag'+'faxg'+'apfcdafg'+'cefgabdg'+'caebfadg'+'aebcfahg'+'cdafabsg'+'ccc'
assert len(progression)==77
tempo=[(0,100),(2,103),(6,101),(10,99),(13,103),(14,99),(18,104),(21,107),(26,108),(30,109),(33,100),(33.6,83),(34,82),(37,91),(41,84),(42,94),(45,98),(49,104),(49.7,89),(50,101),(54,105),(58,103),(62,107),(66,110),(70,107),(72,98),(73.4,89),(74,78),(77,78)]
bpm=np.interp(np.arange(77*8)/8,*zip(*tempo))+1.16*np.sin(np.arange(77*8)*np.pi/16)
dt=np.round(60e6/bpm).astype(int)
tgrid=np.r_[0,np.cumsum(dt/2e6)]
def T(beat):return float(np.interp(beat*2,np.arange(len(tgrid)),tgrid))+.85
duration=math.ceil(T(77*4)+3)
print(duration,[(i,round(T(i*4)-.85,1)) for i in (2,6,10,14,22,26,30,34,42,50,58,66,74)])
parts={
 'Vigil':('Violins_2',1),'Pursuit':('Violas',1),'Engines':('Celli',1),'Under':('Basses',0),
 'Sky':('Violins_1',0),'Silk':('Violas',0),'Loss':('Celli',0),'Trem':('Violins_2',3),
 'Signal':('Horns_a4',0),'Crown':('Trumpets_a3',0),'Weight':('Bass_Trombones_a2',0),
 'Reply':('Tenor_Trombones_a3',1),'Abyss':('Tuba',0),'Gleam':('Flutes_a3',1),
 'Breath':('Oboes_a3',0),'Dust':('Harp_and_Celeste',0),'Thunder':('Percussion_Percussion',0),
 'Storm':('Percussion_Percussion',1),'March':('Percussion_Percussion',1),
 'Vow':('Sustain Ahhs',-1),'Ghost':('Sustain Oohs',-1),'People':('Choir',-1)}
events=defaultdict(list)
# attack compensation in seconds
early={'Vigil':.037,'Pursuit':.04,'Engines':.04,'Under':.094,'Sky':.141,'Silk':.122,'Loss':.112,'Trem':.09,
 'Signal':.103,'Crown':.082,'Weight':.082,'Reply':.035,'Abyss':.092,'Gleam':.041,'Breath':.106,'Dust':.014,
 'Thunder':.012,'Storm':.008,'March':.009,'Vow':.124,'Ghost':.126,'People':.12}
def N(k,t,p,d,v):
 assert (28<=p<=100 and t>=0 and d>0),(k,t,p,d)
 start=T(t)-early[k]+rng.uniform(-.011,.011)
 end=max(start+.044,T(t+d)-early[k]*.38+rng.uniform(-.016,.016))
 events[k].append([start,end,p,max(12,min(126,round(v*rng.uniform(.962,1.036))))])
def line(k,bar,notes,v=105,trans=0):
 for a in notes:
  off,p,d,*l=a
  N(k,4*bar+off,p+trans,d,v*(l[0] if l else 1))
# Two related statements of the call and the sung response
call=[(0,55,.68,.73),(.75,60,2.48),(3.25,62,.67,.78),(4,63,2.94,1.09),(7,60,.72,.84),
 (7.75,67,3.04,1.1),(11,65,.45,.86),(11.5,63,.42,.73),(12,62,1.47),(13.55,58,1.8,.77)]
answer=[(-.48,67,.43,.69),(0,68,2.9),(3,67,.49,.75),(3.5,65,.45,.84),(4,63,1.48,.83),
 (5.5,60,1.15,.84),(6.75,65,2.12,1.08),(9,61,1.3,.88),(10.5,60,.44,.83),(11,56,.82,.75),(12,59,2.85,.92)]
rise=[(0,60,1.29,.84),(1.5,63,.43),(2,68,2.84,1.04),(5,67,2.48),(7.5,63,.43,.81),(8,65,1.35),
 (9.48,67,.47,.92),(10,70,2.77,1.1),(13,67,1.44),(14.5,63,1.22,.84)]
line('Signal',6,call,111)
line('Vow',10,answer,100,12)
line('Signal',14,call[:6]+[(11,70,.85),(12,65,2.55),(14.75,62,1.04,.85)],115)
line('Sky',14,[(0,67,1.8),(2,63,1.9),(4,60,2.72),(7,63,1),(8,70,3.92),(12,70,1.4),(13.5,67,.38),(14,65,1.55)],95,12)
line('Vow',18,[(0,77,2.29),(2.5,79,.46),(3,80,2.42),(5.5,79,.51),(6,75,1.76),(8,74,1.33),(9.5,72,2.34),(12,71,2.7)],106)
line('Signal',18,[(0,60,2.8),(3,56,2.4),(5.5,60,1.4),(7,63,.87),(8,62,1.4),(9.5,60,2.32),(12,59,1.6)],93)
line('Crown',20,[(0,67,1.4),(1.5,72,2.3),(4,71,1.3),(5.5,67,.63)],91)
# Second motor with accents against the bar
line('Signal',22,[(0,60,1.15),(1.5,55,.41),(2,60,.6),(3,63,.82),(4,61,1.22),(5.5,56,.41),(6,61,.68),(7,65,.85),
 (8,63,1.24),(9.5,60,1.18),(11,56,.9),(12,55,2.47)],112)
line('Sky',30,[(0,72,1.89),(2,77,2.85),(5,75,.9),(6,72,.88),(7,68,.92),(8,74,2.41),(10.5,77,1.31),(12,79,1.24)],105)
line('Signal',30,[(0,53,.71),(.75,60,2.47),(3.5,65,.45),(4,63,2.82),(7,60,.85),(8,62,1.93),(10,65,1.73),(12,67,1.3)],118)
# The survivors. Leave real gaps before the solo answers.
lament=[(.5,60,1.05,.62),(1.75,63,2.97), (4.82,62,.47,.76),(5.3,58,1.39,.84),(7,55,.94,.72),
 (8,56,1.88,.85),(10,60,2.3),(12.4,55,2.67,.69)]
line('Loss',34,lament,85)
line('Breath',34,lament[:5],66,12)
line('Vow',38,[(.45,68,1.36,.68),(1.83,73,2.05),(4,72,2.15,.77),(6.24,68,.7),(7.1,72,.84),(8,77,2.58),(10.62,75,.45,.84),(11.2,72,.77),(12,71,2.47,.69)],91)
line('Sky',38,[(0,65,3.65),(4,63,2.8),(7,60,1.78),(9,65,1.7),(11,68,.93),(12,67,3)],65,12)
line('Signal',42,[(.15,55,.7),(.91,60,1.97),(3,62,.71),(4,63,2.8),(7,58,.71),(8,60,1.8),(10,65,1.93),(12,62,2.55)],82)
line('Sky',46,rise[:6]+[(8,65,2.85),(11,61,.83),(12,59,1.45)],102,12)
line('Signal',46,[(0,56,1.34),(1.5,60,1.35),(3,63,.89),(4,62,1.46),(5.5,65,1.41),(7,58,.89),(8,61,2.89),(11,56,.82),(12,55,1.44)],104)
line('Signal',50,call,118)
line('Sky',50,call,108,12)
line('Crown',50,[(.75,67,1.9),(3,67,.39),(3.5,67,.39),(4,68,2.68),(7.75,70,2.54),(10.5,67,1.45),(12,65,1.37),(13.5,70,1.2)],99)
line('Vow',54,answer,116,12)
line('Sky',54,[(0,72,1.32),(1.5,77,1.46),(3,72,.87),(4,75,2.46),(6.5,72,1.35),(8,73,1.46),(9.5,77,1.34),(11,80,.95),(12,79,2.2)],107)
line('Signal',54,[(0,60,2.74),(3,56,.84),(4,63,1.52),(5.5,60,1.2),(7,56,.92),(8,53,1.42),(9.5,56,1.28),(11,61,.8),(12,59,2.37)],114)
for k,d,v in [('Signal',0,117),('Sky',12,114),('Crown',12,95)]:line(k,58,rise,v,d)
new=[(0,65,1.42),(1.5,60,.41),(2,68,2.43,1.06),(4.5,67,.44,.82),(5,63,1.29),(6.5,60,1.3),(8,62,1.39),(9.5,65,.43),(10,68,1.8),(12,67,2.6)]
line('Signal',62,new,119);line('Sky',62,new,117,12)
line('Vow',62,[(0,72,2.85),(3,77,1.4),(4.5,75,2.86),(8,77,1.42),(9.5,80,2.37),(12,79,2.7)],115)
line('Signal',66,[(0,60,1.31),(1.5,55,.72),(2.25,60,1.36),(4,61,1.29),(5.5,56,.78),(6.25,61,1.31),(8,63,1.36),(9.5,60,.76),(10.25,63,1.5),(12,65,2.49),(14.5,60,1.14)],115)
last=[(0,60,1.35),(1.5,63,.43),(2,68,2.56),(4.68,65,1.25),(6,70,1.92),(8,67,1.34),(9.5,60,1.15),(11,62,.87),(12,59,1.58)]
for k,d,v in [('Signal',0,119),('Sky',12,114),('Vow',12,105)]:line(k,70,last,v,d)
line('Crown',70,[(0,72,1.4),(1.5,75,.4),(2,80,1.72),(4,77,1.89),(6,74,1.77),(8,79,2.79),(11,74,.9),(12,71,1.46)],109)
for k,p,d in [('Signal',60,5.86),('Signal',67,5.82),('Crown',72,3.77),('Sky',79,5.97),('Sky',75,5.87),('Vow',72,5.99),('Loss',48,6.25)]:N(k,296,p,d,118)
# Choral breaths before the cadences. Close inner voices resolve in different directions.
breaks={1:3.64,5:3.63,9:3.35,13:3.28,17:3.68,21:2.92,25:3.10,29:3.8,33:1.47,37:3.5,41:3.35,45:3.81,49:1.55,53:3.72,57:3.02,61:3.86,65:2.94,69:3.57,73:1.52,74:6.15}
for i,ch in enumerate(progression[:75]):
 t=i*4; r,x,y,z,w=chords[ch]; length=breaks.get(i,4)
 if i in [2,4,5,8,9,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,54,55,56,57,66,67,68,69,74]:
  for a,p in enumerate([y,z,w]):
   N('Ghost',t+.12*a,p,length-.12*a,(76 if i<34 else 65 if i<46 else 89)+5*(i%2))
 if 11<=i<14 or 16<=i<22 or 30<=i<34 or 46<=i<54 or 56<=i<66 or 68<=i<75:
  d=.14 if i in (11,16,30,46,56,68) else 0
  for j,p in enumerate([x,y,z,w+12]):
   if j==3 and i in [11,12,13,18,19,20,21,62,63,64,65,70,71,72,73,74]:continue
   N('People',t+d+.055*j,p,length-d-.06*j-.03,(76 if i<22 else 91 if i<50 else 112)-3*j)

# Inner engine: repeated bow strokes, contrary motion, accents travelling up the desk
for i,ch in enumerate(progression[:75]):
 t=i*4; r,x,y,z,w=chords[ch]; L=breaks.get(i,3.985)
 limit={1:3.78,9:3.9,13:3.92,21:3.65,25:3.52,33:1.53,49:1.6,65:3.7,73:1.57}.get(i,4)
 force=np.interp(i,[0,1,2,5,6,9,10,13,14,18,22,25,26,29,32,33,34,41,42,45,48,49,50,54,58,63,66,70,74],
 [71,101,92,106,100,94,68,105,108,91,104,116,86,106,116,124,53,68,69,89,113,121,112,100,113,118,107,120,124])
 def n(k,p,b=0,d=L,v=1):
  N(k,t+b,p,d,force*v)
 if i<34 or 42<=i<74:
  # The motor climbs in steps, narrowing and expanding under the held lines
  chord=[x-12,y-12,z-12,w-12,y,z,w,y+12,z+12,w+12,y+24,z+24,w+24]
  seqs=[[3,3,4,3,5,4,3,4,5,5,6,5,7,6,5,6],
        [5,4,5,6,5,3,4,5,6,5,6,7,6,5,7,8],
        [5,4,3,4,3,4,5,4,6,5,4,5,7,6,5,6],
        [4,5,4,3,5,6,5,4,6,7,6,5,8,7,6,7]]
  scale={'c':[60,62,63,65,67,68,70,72],'d':[61,63,65,67,68,70,72,73],'a':[60,62,63,65,67,68,70,72],
   'g':[59,60,62,63,65,67,68,71],'s':[60,62,63,65,67,68,70,72],'f':[60,62,63,65,67,68,70,72]}.get(ch,[60,62,63,65,67,68,70,72])
  for j in range(16):
   s=j*.25+.012*(j%2)
   if s>=limit:continue
   path=seqs[(i+2)%4]
   p=chord[path[j]]
   # bright upper figure only in the climbing passages
   if i in (1,5,13,21,22,23,24,25,29,32,45,47,48,57,65,66,67,68,69,72):
    p=scale[[0,0,1,2,1,2,3,4,3,4,5,4,5,6,5,7][j]]
    if i in (1,21,24,25,29,48,65,68,69,72):p+=12
   if 26<=i<30:p=chord[[3,5,3,4,3,5,3,6][j%8]]
   if i in [0,2,3,4,6,7,8,14,15,16,17,30,31,42,43,50,51,52,53,58,59,60,61,62,63,64]:
    p=chord[[3,3,5,3,4,5,4,3,5,5,6,5,4,6,5,4][j]]+12
   acc=(1 if j in [0,6,12] else .86 if j in [3,8,10,14] else .68 if j%2 else .76)
   lift=.81+.32*j/16 if i in [0,1,3,5,13,21,23,25,27,29,32,47,48,65,67,69] else 1
   if i not in (26,27,42,43) and not ((i in (10,11,12,18,19,54,55) and j%2) or (i in (2,14,50) and j<2)):
    n('Vigil',p,s,.168 if j%2 else .205,acc*lift)
   if i in [0,1,3,4,5,8,9,12,13,16,17,20,21,22,23,24,25,28,29,30,31,32,44,45,46,47,48,52,53,56,57,58,59,60,61,64,65,66,67,68,69,70,71,72,73] or j%2==0:
    pp=chord[[3,4,5,3,4,3,5,4,3,4,5,6,5,4,3,4][j]]
    if i in [26,27,28,29,42,43]:pp=chord[3 if j%4==0 else 5]
    n('Pursuit',pp,s,.192,(1.1 if j%4==0 else .7)*lift)
   rhythm=([0,2,3,6,8,10,11,12,14] if i%2==0 else [0,1,2,4,6,7,8,10,12,14,15])
   if i in (0,1,10,11,18,19,42,43,54,55):rhythm=[0,2,4,6,8,10,12,14]
   if 26<=i<=29 or 66<=i<=69:rhythm=range(16)
   if j in rhythm:
    cp=[r+12,x,r+12,z,r+12,x,r+12,x,r+12,x,r+12,y,r+12,x,z,y][j]
    if 26<=i<=29:cp=[r+12,r+12,r+12,z,r+12,r+12,x,y][j%8]
    n('Engines',cp,s,.211,(1.12 if j in (0,6,12) else .9 if j%2==0 else .72)*lift)
 if i in (1,5,13,21,25,29,32,45,49,53,57,61,65,69,72):
  for j,p in enumerate([x,y,z,w,y+12,z+12,w+12,y+24]):
   if j/4+2<limit:n('Gleam',min(96,p+12),2+j*.25,.189,.71+j*.037)
 if i in (0,1,3,5,9,12,13,20,21,23,24,25,29,32,33,40,41,45,47,48,49,53,57,64,65,67,69,72,73):
  n('Trem',w+12,.05,L-.1,.76)
  n('Trem',z+12,.07,L-.12,.68)
 if i in range(34,46) or i in [9,10,11,12,18,19,54,55,56]:
  for j,p in enumerate([x-12,y,z,w,y+12,z+12,w,y+12]):
   if j*.5>=L:break
   n('Dust',p+12,j*.5,.87,(1.4 if j in [0,3,4] else 1.09))
 if i in range(34,50) or 6<=i<22 or 50<=i<=74:
  n('Silk',y+12,.08,L-.1,.84)
  if i in range(34,42) or i>=58:n('Silk',z+12,.11,L-.13,.76)
 if i==74:n('Under',36,.02,7.1,1);continue
 if i in (0,1,10,11,34,38,42,43):continue
 if i in (26,27,28,29,46,47,66,67,68,69):
  for s in (0,1.5,3):n('Under',r,s,.81,1)
 else:n('Under',r,0,L-.05,.97)

# Low brass and percussion: a handful of enormous accents with dry replies between them
impacts=[]; swells=[]
big={2,6,14,18,22,26,30,33,42,46,49,50,54,58,62,66,70,73,74}
for i,ch in enumerate(progression[:75]):
 t=i*4; r,x,y,z,w=chords[ch]; L=breaks.get(i,3.94)
 force=1 if i>=50 else .96 if i in big else .88
 def n(k,p,b,d,v):
  N(k,t+b,p,d,v*force)
 if i in big or i in (4,8,12,13,16,20,23,24,28,32,44,47,48,52,56,60,64,67,68,69,72):
  le=L-.03 if i in (2,4,12,13,24,42,56,64,74) else min(L,1.44 if i in big else 1.03)
  n('Abyss',r,0,le,119)
  n('Weight',r+12,0,le,120)
  n('Weight',z if r+12!=z else x,0,le*.87,104)
 if i in [3,5,7,8,9,13,14,15,16,17,19,20,21,22,23,24,25,28,29,30,31,32,43,44,45,46,47,48]+list(range(50,73)):
  for s in ([0,1.5,2.25,3.5] if i%4==3 else [0,.75,2.5,3] if i%4==1 else [1.5,3] if i%4==2 else [.75,1.5,3]):
   if s+.15>L:continue
   n('Reply',r+12,s,.275,110 if not s%1.5 else 89)
   n('Reply',y,s+.01,.28,99 if not s%1.5 else 75)
 if i in big or i in (4,8,12,16,20,24,28,32,44,48,52,56,60,64,68,72):
  level=1.1 if i in (2,14,26,50,58,66,74) else .87 if i in big else .72
  if i in [42,44,46]:level*=.64
  impacts.append((T(t),level,0))
  n('Storm',48,0,.76,119*level)
  if i in (2,14,22,30,33,50,58,66,74):
   n('Storm',53,.009,.96,116)
   n('Storm',71,.022,1.1,96)
  elif i in [6,18,26,46,54,62,70,73]:n('Storm',71,.017,1.12,95)
  if i in [2,26,50,74]:n('Storm',59,0,2.72,106)
 if i in [2,6,14,18,22,26,30,34,42,46,50,58,62,66,70,74]:
  swells.append([T(t),1.4 if i in [6,18,30,46,62] else 2.7, .55 if i in [34,42,46] else .94])
 if i<1 or 34<=i<=43:continue
 if i==74:
  n('Thunder',48,0,1.8,126);n('Thunder',55,.018,1.3,104)
  impacts.append((T(t+6.33),.87,0));n('Storm',48,6.33,.75,105)
  continue
 if i in [1,13,21,25,29,32,45,48,57,65,69,72]:
  for j in range(8):
   n('March',52,3+j*.125,.093,39+9*j)
  for j in range(4):
   n('Thunder',55,2+.25*j,.2,76+j*12)
  for s,k,v in [(2.5,50,104),(3,62,120),(3.5,50,114),(3.75,62,117)]:
   n('March',k,s,.215,v)
   impacts.append((T(t+s),v/139,2))
 if i in (10,11,12,18,19,54,55):rh=[0,3] if i%2==0 else [1.5]
 elif i in (33,49,73):rh=[0,.75,1.25]
 elif i in (1,2,3,4,5,26,27,42,43,44,45):rh=[0,1.5,3] if i%2==0 else [.75,2,2.5]
 else:rh=[[0,1.5,2.75,3],[0,.75,2,3.5],[0,1.5,3],[0,1.25,1.5,2.5,3.5]][i%4]
 for j,s in enumerate(rh):
  if s+.14>L or i==1 and s<2:continue
  v=117 if s==0 else 101 if s in [1.5,3] else 81
  n('Thunder',r%12+48 if j%2==0 or not s else 55,s,.248,v)
  if s or (i not in big and i%2):
   impacts.append((T(t+s),v/123*(.65 if i<14 else .84),1))
  if i>=14 and i not in (18,19,20,21,33,49,54,55,73) and s in (1.5,3):
   n('March',50,s+.013,.29,v*.89)
 if i in (5,9,15,17,23,31,47,51,53,59,61,63,67,71):
  for s in [1,2.75,3,3.5,3.75]:
   if s+.09<L:n('March',52,s,.169,102 if s in (1,3) else 56)
 if i in (22,23,24,28,29,30,31,46,47,48,58,59,60,61,66,67,68,69,70,71):
  for j in range(8):
   if j%2==1 and i%2 or j==0:n('March',62,j*.5+.005,.24,93 if j==0 else 65)
