"""Original Cyberpunk score. Durations are in beats. Book notation is diatonic."""
from pathlib import Path
from math import sin, cos, pi, log2
from collections import defaultdict
import re,json,random,sys
import mido
here=Path(__file__).resolve().parent
(here/'build').mkdir(exist_ok=True)
pal=re.search('enum Sound[{]([^}]+)',(here/'city.cpp').read_text())[1]
sounds=[x.strip().replace('sawlead','saw') for x in pal.split(',')]
lines=(here/'book.txt').read_text().strip().splitlines()[1:]
# Drum patterns. Each bar has 16 subdivisions.
beats={
'wave':('0 6 8 14','4 12',2),'break':('0 7 10 14','4 12',2),'outrun':('0 4 8 12','4 12',2),
'boot':('0 8','12',4),'heart':('0 3 9','',8),'factory':('0 4 8 12','4 12',2),
'half':('0 6 11','8',2),'market':('0 7 10','4 12',2),'minimal':('0 4 8 12','12',4),
'dust':('0 7 10','4 12',4),'lofi':('0 6 9 15','4 12',2),'free':('','',0),
'trace':('0 3 10','8',4),'tick':('0 8','',4),'scan':('0 4 7 8 14','12',2),
'four':('0 4 8 12','4 12',2),'jungle':('0 10','4 12',2),'club':('0 4 8 12','4 12',2),
'electro':('0 3 6 11 14','8',2),'broken':('0 7 10 13','4 12',2),
'iron':('0 4 8 12','4 12',2),'blade':('0 3 6 8 10 14','4 12',2),'siege':('0 6 11 14','8',2),
'hush':('0 11','8',4),'void':('','',0),'distant':('0','',0),'crawl':('0 6 10','8',4),
'house':('0 4 8 12','4 12',2),'air':('','',0),'glitch':('0 7','12',4),'rail':('0 6 8 14','4 12',2)}
tonic=dict(C=60,Db=61,Cs=61,D=62,Eb=63,E=64,F=65,Fs=66,G=55,Ab=56,A=57,Bb=58,B=59)
def compose(idx):
 name,info,harm,inst,first,second,pulse,arp=map(str.strip,lines[idx].split('|'))
 mood,title=name.split('/')
 slot=idx%3+1
 bpm,key,bars=info.split();bpm=int(bpm);bars=int(bars)
 beat=60/bpm
 root=tonic[key.rstrip('mL').replace('#','s')]
 A,B=harm.split()
 main,other,pad,bass,groove=inst.split()
 first=first.replace(' ','');second=second.replace(' ','')
 seed=42000+idx*1337
 r=random.Random(seed)
 action=mood in ['boss','battle','adrenaline']
 quiet=mood in ['dread','calm','mystery','wonder','somber','tense']
 danger=mood in ['dread','tense','mystery']
 end=mood.startswith('outro')
 city=mood in ['lobby','main','weaving']
 strong=mood in ['adrenaline','triumph','lobby','outro-victory']
 slow=quiet or end or mood=='weaving'
 swing={'lofi':.057,'dust':.041,'market':.035,'broken':.049,'break':.033,'jungle':.014,'rail':.04,'hush':.024}.get(groove,.007)
 color=.31+r.random()*.52
 spread=.11+.46*r.random()
 length=bars*4*beat+(2.4 if end else .18)
 wet=.91 if quiet else .59 if action else .78
 push=.55 if groove in ['house','iron','four','wave','outrun','club','jungle'] else .31 if action else .19
 events=[]; stems=defaultdict(list); midi=defaultdict(list)
 def add(kind,t,p,d,a,pan=0,sl=0,c=.5,send=.12,role=None):
  if a<=.0001 or d<=0:return
  pos=max(0.,t*beat);du=d*beat
  if pos>=length:return
  if kind in ('glass','bell','marimba'):a*=.61 if p>76 else .74
  if kind=='clap':a*=.5 if groove in ('wave','outrun','break') else .27
  if kind=='snare':a*=.69 if not action else .8
  if kind=='zap':a*=.16 if not action else .38
  if kind=='crush':a*=.33 if not action else .72
  if kind=='can' or kind=='clink':a*=.58
  if kind=='wind':a*=.39 if not action else .69
  if kind=='hat' or kind=='ohat':a*=.85
  if kind in ['glass','marimba','koto','ep','tine','bell','voice','piano','sax','organ']:a*=.69
  elif kind in ['stab','saw','anthem','pulse','plink','pluck','velvet']:a*=1.14
  events.append((sounds.index(kind),pos,du,p,a,pan,sl,c,send))
  if kind not in ['wind','bed','crush','zap','thump']:
   midi[role or kind].append((t,p,d,a))
 def extra(inst,t,p,d,a):
  if a>0:stems[inst].append((max(0,t*beat),int(p),d*beat,int(min(125,a))))
 def roll(t,i):
  return t+i*.25+(swing if i%2 else 0)+r.uniform(-.006,.006)
 baseScale=[0,2,3,5,7,8,10] if key.endswith('m') else [0,2,4,6 if key.endswith('L') else 5,7,9,11]
 # Each four-bar phrase specifies the prominence of percussion, bass, chords, sequence and lead.
 forms={
 'a':(1,.96,.68,.76,1),'b':(.93,1,.9,.54,1),'f':(1.12,1,1,.95,1.1),
 'j':(.96,1,.32,1,0),'d':(.12,.42,1,.39,.9),'m':(.5,.74,.75,1,.0),
 'u':(.76,.92,.61,.94,.68),'v':(.33,.52,.5,.31,.86),'g':(.89,1,.9,.35,0),
 'i':(.25,.51,.85,.32,0),'o':(.54,.81,.93,.56,1),'e':(.86,.9,.65,.6,.33),
 's':(.0,.22,.84,.15,.87),'p':(.15,.9,.3,1,.28),'r':(.4,.6,.93,.45,.0)}
 recipes={
 'boss':['jauabdumfaabjffb','aubjapdmuafujfbf','bauugoudmafjabff'],
 'battle':['jaujbgfujpabjfau','agjbuapjfubajfuj','abujagdbaupjfbaj'],
 'adrenaline':['aubujfadmfabjfba','gabuajbdufajbafu','jaufbauprujfbafj'],
 'lobby':['muajbaoaugbfaufa','voubagudaugbauff','ujauabjdugabufaf'],
 'weaving':['irimvmouuauubfaf','sivrvouomuuoaabf','ipmjmugujaaubuff'],
 'main':['gauegdoaugrbaegu','auegougbduagoeua','muejguagpumgauja'],
 'calm':['vorbsiovrobdvoro','ovedrogbvidovoga','svrsdoirvsvosdrs'],
 'tense':['pmvpmuejgpmvupmj','virvipmvomupvpum','mpuemjdpumujpgua'],
 'mystery':['vidorvivmrvoedro','svdriovsoirdvsrv','mvepguvpdrmuovme'],
 'dread':['ivsrpvdipmsvrpiv','sirvimvrivpirvms','pmirvpdvmpurpmiv'],
 'wonder':['svidoorvodbavood','sirvsdrooivbsovd','rovmobauromgauod'],
 'somber':['srvsvdiorvsisvrs','isvsrivsovsvrsvs','vorovsdrvoirovds'],
 'triumph':['augbjafodufabffa','juabaufjobujfaff','voubagobraufbfao']}
 if end:
  scheme={'outro':'voagbauidoubfavo','outro-victory':'ouagabfmdaufbffo','outro-defeat':'mgboaudpgufgopvi','outro-bittersweet':'soaveordvoubfovs','outro-escape':'abfujaugoavumrvi','outro-draw':'ovaeguorbuogavom','outro-cliffhanger':'vmuagobdaujgbfup'}[mood]
  if slot==2:scheme=scheme[:2]+scheme[5:10]+scheme[2:5]+scheme[10:]
  if slot==3:scheme=scheme[:1]+scheme[3:8]+scheme[1:3]+scheme[8:]
 else:scheme=recipes[mood][slot-1]
 kit=r.uniform(-2,2)
 if groove in ('free','void','air','hush','dust','lofi','heart','tick','glitch','distant'):kit-=1.3
 opening=mood=='weaving'
 nph=bars//4
 for i in range(bars):
  t=4*i;u=i/bars;section=i//4;q=i%4;last=i==bars-1;final=last and end
  form=scheme[round(section*15/(nph-1))]
  if action and section==0:form=['a','j','b'][slot-1] if mood!='boss' else ['j','a','b'][slot-1]
  if end and i>=bars-4 and mood in ['outro-victory','outro-bittersweet']:form='f' if mood=='outro-victory' else 'o'
  change=(section%4 in [2,3] or form in 'bdo') and section>0
  if idx==42:change=u>=.5
  ch=(B if change else A)[q]
  if final:
   ch={'outro-draw':'s','outro-cliffhanger':'v','outro-escape':B[-1]}.get(mood,'1')
  scale=baseScale.copy()
  if idx==42 and u>=.5:scale=[0,2,4,5,7,9,11]
  def degree(z):return root+scale[z%7]+12*(z//7)
  if ch in '1234567':
   z=int(ch)-1;fund=degree(z)
   pitches=[degree(z+m) for m in [0,2,4,6,8]]
  else:
   offset,shapes={'s':(7,[0,5,7,10,14]),'v':(7,[0,4,7,10,13]),'n':(1,[0,4,7,11,14]),'h':(-1,[0,3,6,9,12])}[ch]
   fund=root+offset;pitches=[fund+m for m in shapes]
  bottom=32+(fund-32)%12
  # Voice leading around a fixed band avoids root-position chord jumps.
  extension=quiet or end or mood in ('main','lobby','weaving')
  triad=pitches[:4 if extension and not final and ch not in ('s','v') else 3]
  chord=sorted(52+(note-52)%12 for note in triad)
  if q in [1,3] and slot!=3:chord[0]+=12;chord.sort()
  if mood=='dread' and q in [1,2]:chord[1]=chord[0]+1
  if idx==13 and u>.45:chord[-1]-=1
  if key=='DL' and q==0:chord.append(root+6+12)
  if mood=='triumph' and last:chord=sorted(52+(note-52)%12 for note in [root,root+4,root+7]);bottom=32+(root-32)%12
  drums,low,cloud,seq,top=forms[form]
  if opening:drums*=.09+u;seq*=.22+u;cloud*=.62+u*.5
  if mood=='outro-escape':drums*=1.12-u*.68;seq*=1.15-u*.61
  if mood=='outro-defeat' and u>.76:top*=.65
  if mood=='lobby' and u<.45:top*=.8;cloud*=.82
  if idx==22 and i in [bars//2-1,bars-9]:
   add('wind',t+2.8,88,1.16,.45,0,0,.8,.33)
   add('metal',t+.09,63,.86,.061,.42,-1.95,.64,.68)
   add('crash',t+.062,79,1.08,.124,-.36,0,.45,.21)
   add('can',t+.036,76,.37,.18,.38,.12,.57,.44)
   add('thump',t,27,1.27,.44,-.03,.14,.69,.29)
   continue
  if final:drums=0;low=.76;top=0;seq=0;cloud=1
  if idx==59 and i==bars-1:top=1;seq=.86;drums=.66
  if i==0 and not quiet:drums=max(drums,.53 if not opening else .05)
  accent=(1+.105*sin((i%8)*.89+idx*.65))
  # Drum programming and phrase fills
  K,S,step=beats[groove]
  kicks=list(map(int,K.split()));snares=list(map(int,S.split()))
  if groove=='jungle':
   kicks=[[0,10],[0,7,10],[0,3,10,13],[0,7,9,14]][i%4]
   snares=[[4,12,15],[4,12],[4,7,12],[4,11,13]][i%4]
  if groove in ['break','broken','rail','half','electro','siege','market','hush','blade','lofi'] and i%2:
   kicks=kicks[:1]+[max(1,x-(1 if section%2 else 2)) for x in kicks[1:]]
   if q==3:kicks.append(15)
  intensity=.84 if strong or action else .51 if quiet else .71
  drumgain=drums*intensity
  if form in 'disvr' and q!=3:kicks=kicks[:1];snares=[]
  cut=(q==3 and action and section%3==1 and not last)
  for j in kicks:
   if cut and j>10 or opening and u<.2 and j>0:continue
   add('kick',t+j/4,31+kit,.87,.75*drumgain*(.72 if j%4 else 1),0,0,color,.014)
   if groove in ['iron','blade','electro','siege','club'] and j%4==0:add('thump',t+j/4+.012,24+kit,1.34,.3*drumgain,0,0,.5,.16)
  for j in snares:
   if cut and j>10:continue
   hit=roll(t,j)
   rim=groove in ['dust','market','lofi','hush','minimal','glitch','scan','trace']
   add('rim' if rim else 'snare',hit,(73 if rim else 54)+kit,.45,(.19 if rim else .48)*drumgain,.064,0,.5,.44 if groove in ('wave','outrun','break') else .17)
   if not rim:add('clap',hit+.025,60,.55,.31*drumgain,-.13,0,.6,.39)
   if groove in ('siege','blade','iron','outrun','wave'):add('tom',hit+.017,48+kit,.56,.21*drumgain,-.07,0,.5,.28)
  if step and drums>.19:
   for j in range(0,16,step):
    if cut and j>=11 or form in 'ims' and j%4==0:continue
    op=j%4==2 and (groove in ('four','outrun','house','club','iron','minimal','factory') or j==14 and i%2)
    add('ohat' if op else 'hat',roll(t,j),93,.35 if op else .12,(.135 if op else .096)*drumgain*r.uniform(.64,1.1),.21 if j%4 else -.24,0,.5,.12)
    if groove in ['broken','jungle','lofi','rail','break','factory'] and (j+i)%3==1:add('hat',roll(t,j+1),89,.11,.063*drumgain,-.38)
  if groove in ['market','tick','factory','rail','minimal','trace','crawl','scan','boot','glitch','heart','distant']:
   pace=3 if groove in ['market','factory','rail','crawl'] else 4
   for j in range(i%pace if pace==3 else 0,16,pace):
    if final or groove=='distant' and j>0:continue
    add('can' if j%2 else 'clink',roll(t,j),[65,83,78,94,87][(j+i)%5],.25,(.038 if quiet else .064)*(.5+drums),.34*sin(i+j),0,.44,.32)
  if action or strong or groove in ['break','wave','house','rail','factory']:
   if i%8==0 and form not in 'disv' and not final:
    add('crash',t,70,3,.125*intensity,.08,0,.7,.41)
    add('thump',t,26,1.9,.36*intensity,0,0,.48,.31)
   if q==3 and not last and drums>.5:
    for j in range(3 if section%2 else 5):
     if cut:break
     add('tom' if section%3==0 else 'snare',t+3+j*.1875,54-j*2,.32,(.106+.025*j)*drumgain,.36-j*.16,0,.5,.18)
  if i%8==7 and not last and mood not in ('somber','calm','mystery'):
   add('wind',t+(1 if action else 2),65,2.96 if action else 1.95,.105 if quiet else .19,-.07,0,.4,.23)
  if groove in ['trace','scan','boot','crawl','glitch','broken','jungle','electro','blade','iron','club','factory'] and not final and (i%8==3 or i%11==7):
   for j in range(2+section%4):
    add('crush' if (j+slot)%2 else 'zap',t+3+j*(.108+slot*.022),60+(idx+j*7)%29,.113,.038 if quiet else .079,(-1)**j*.52,0,color,.38)
  if (quiet or mood in ['main','outro','weaving'] or groove in ['dust','lofi','break']) and i%4==0:
   add('bed',t,40,15.94,.011 if not danger else .018,.04,0,.7,.28)

  # Bass articulations and transitions
  path=pulse
  if final or form in 'dsvir' or i<2 and opening:path='0...............'
  elif form=='p' or (q==3 and not slow and section%2):path=pulse[:12]+'010.'
  steps=[j for j,s in enumerate(path) if s!='.']
  if form in 'mou' and quiet:steps=steps[::2]
  for k,j in enumerate(steps):
   if cut and j>=11:continue
   nxt=steps[k+1] if k+1<len(steps) else 16
   octave=int(path[j]);p=[bottom,bottom if bass in ['bite','steel','rolling'] else bottom+12,bottom+7,bottom+12][octave]
   if bass=='fret' and j>10:p=bottom+7+(2 if q==1 else 0)
   if bass=='softsub' and p<35:p+=12
   glide=(-5 if j%2 else 4) if bass in ['slip','fret','dirty','dub'] and j in [7,10,11,12,13,14,15] else -.16
   if idx==17 and q==3 and j==0:glide=12
   dur=(nxt-j)*.25*(.89 if bass not in ('octave','rolling','bite','steel') else .72)
   level=(.296 if action else .21 if not quiet else .14)*low*(1 if octave==0 else .78)*accent
   add(bass,t+j*.25,p,dur,level,0,glide,.23+.55*(u if opening else color+.2*sin(i)),.025,'Bass')
   if idx in (19,22) and (form not in 'div' or q==3):
    add('chug',roll(t,j),p+12,min(dur,.53),.17*low,-.31,-.23,.78,.09)
    add('chug',roll(t,j)+.039,p+12.08,min(dur,.51),.14*low,.39,-.28,.81,.1)
  if idx in [21,22,23] and q in [0,2] and form not in 'div':
   add('thump',t,27,1.68,.37,0,0,.66,.34)
  if idx==28:add('whistle',t+1,root+24,.09,.018,.27,0,.47,.29)
  # Color and articulation of accompaniment
  gated=groove in ['club','blade','iron','house','break','jungle','factory'] and form not in 'dirov' and not final
  moves=[(0,4)] if not gated else ([(.5,.35),(1.5,.3),(2.5,.48),(3.5,.31)] if groove=='house' else [(0,.64),(1.5,.43),(2.75,.76)])
  if idx in (4,27,28,46) and i%2==1 and not final:moves=[(0,1.22),(1.5,.19),(1.83,.14),(2,.46),(3,.86)]
  for s,l in moves:
   for m,p in enumerate(chord):
    if cut and s>2.5:continue
    amp=(.116 if not action else .104)*cloud*(.8 if m==3 else 1)
    if pad=='voices':amp*=.65
    if mood=='dread':amp*=.52
    if gated:amp*=1.21
    add(pad if not gated or pad=='voices' else 'juno',t+s+.014*m,p,l-.07,amp,(-1)**m*(.17+.1*m),0,color+.12*cos(i*.5+m),.4,'Pad')
    if groove=='house' or idx in [9,10,13,36,39,43,48,57] and (i%2==0 or q==3):
     add('piano' if groove=='house' else 'ep',t+s+m*.035,p+12,l*.78,.093*cloud,.19*(-1)**m,0,.64,.34,'Chords')
    if idx in (11,34,36,37,41,46,49,50,53,58) and not gated and not final:
     if m<3:add('ep',t+m*.085,p,l*.86,.082*cloud,-.19+.16*m,0,.42,.37,'Keys')
    if idx in (21,22,23,4,27,31,33,37,47) and (i%4==0 or form in 'dbfo' or idx==23):
     extra('choir',t+s,p,l*.89,88*cloud)
   if mood=='boss' and not gated or idx==21 and q in [0,2]:
    for p in (bottom+12,bottom+19):extra('brass',t+s,p,1.14 if s==0 else .36,104 if s==0 else 85)
   if idx in (36,38,41,34,46,49,53,58) and q in (0,2):
    for m,p in enumerate(chord[:3]):extra('piano',t+s+m*.064,p+12,2.2,53+m*4)
  if idx in (19,21,18,22) and form not in 'diro':
   for s in ([.75,2.5,3.25] if q%2 else [0,1.5,3]):
    if cut and s>=2.5:continue
    for m,p in enumerate(chord[:3]):add('stab',t+s,p+12,.27,.089*drums,.29*(-1)**m,0,.73,.25,'Strikes')
  if idx==23:
   for p in chord[:3]:add('organ',t,p,3.65,.048*cloud,.08,0,.5,.24)
  # Each sequence has its own steps, entrance, register and rotation.
  if not final:
   pattern=arp
   if change and q in (1,3):pattern=arp[::-1]
   if form=='f' and section%2==1:pattern=arp[2:]+arp[:2]
   count=16 if action or strong or groove in ('factory','boot','outrun','minimal','scan') or idx in (35,59) else 8
   if mood in ('dread','somber') and i%2:count=0
   if quiet and form in 'sivr' and q%2:count=0
   line=['pluck','glass','pulse'][slot-1]
   if idx in [1,4,8,13,24,25,32,33,35,41,50,55]:line='glass' if slot!=3 else 'marimba'
   if idx in [3,12,26,27,28,29,46,58]:line='bits'
   if groove in ['club','iron','electro','factory']:line='acid' if idx in [5,18] else 'plink'
   if idx==7:line='koto'
   for j in range(count):
    digit=pattern[j%8]
    if digit=='.' or cut and j>=count*.7:continue
    if idx in [3,4] and j%4>u*5:continue
    if form in 'ds' and j%3==1:continue
    o=int(digit);p=chord[o%3]+12*(o//3)+12
    if j>=8 and (idx in [2,17,35] or form=='f' and slot==3):p+=12
    if line=='acid' or mood=='battle':p-=12
    if line=='bits' and q==2:p+=12
    vel=r.uniform(.78,1.07)*(.83 if j%2 else 1)
    volume=(.094 if not quiet else .076)*vel*seq
    if line=='bits':volume*=.53
    if form=='j':volume*=1.29
    add(line,t+4*j/count+.006,p,.154 if count==16 else .28,volume,spread*sin(j*.95+i),-.1,.22+.43*(u if opening else color)+.21*sin(j*.44),.44 if quiet else .28,'Sequence')
  # Call and response, rearticulated parts and a changing last phrase
  phrase=second if change else first
  lead=other if (form in 'dv' and not quiet or section%5==3 and form!='f') else main
  if idx==56:lead=main if q%2==0 else other
  if idx in [33,34,36,37,38,41,46,49,50] and section%3==1:lead=other
  if mood=='dread' and q%2==1 and section%2:top=0
  if danger and form=='j':top=.48
  if not final and top or idx==59 and final:
   melody=phrase[q*8:q*8+8]
   if section%4==3 and q in (1,3) and form not in 'sv' and mood!='outro-victory':
    melody=melody[-2:]+melody[:-2]
   for j,s in enumerate(melody):
    if s in '-.' or cut and j>=6:continue
    if idx==59 and last and j>=5:continue
    if form in 'usv' and j%2 and (q%2==1 or danger):continue
    z='xyz1234567ABCDEF'.index(s)-3
    p=degree(z)
    if ch=='v' and p%12==degree(6)%12:p+=1
    if section>0 and q==3 and form=='b' and j==0:p=min(chord+[a+12 for a in chord],key=lambda x:abs(x-p))
    if lead in ['bits','glass','bell','whistle','marimba','plink']:p+=12
    if lead in ['reed','sax','saw','velvet','anthem','guitar','scream','voice'] and (form=='f' or idx in (0,2,15,16,22,30,42) and form in 'ab'):p+=12
    if lead in ('metal','organ'):p-=12
    holds=len(melody[j+1:])-len(melody[j+1:].lstrip('-'))
    dur=(holds+1)*(.47 if not action else .42)
    if lead in ('glass','bell','marimba','piano','ep','koto'):dur+=.25
    if lead in ('bits','stab','chop'):dur*=.47
    if lead in ('sax','guitar','velvet','voice'):dur+=.058
    sl=(-1.9 if lead in ('siren','scream','guitar','sax','koto') else -.55) if j==0 or holds else -.083
    if lead in ['alarm','siren']:sl=6 if q%2 else -5
    pos=t+j*.5+(.04 if lead in ('ep','guitar','sax','velvet','piano') else .017)+r.uniform(-.015,.015)
    gain=(.177 if not quiet else .112)*top*(.89 if j%2 else 1)*accent
    if lead in ('bits','whistle','alarm','metal','siren'):gain*=.52
    if mood=='dread':gain*=.51
    add(lead,pos,p,dur,gain,.095*sin(i),sl,color+.17*sin(t*.09+j),.45 if quiet else .32,'Theme')
    if form=='f' and j%2==0 or idx==21 and form=='b':
     add(other,pos+.037,p-12 if p>=70 else p,dur*.87,.37*gain,-.26,-.25,.44,.33,'Double')
    if idx in [21,23] and holds and 46<=p<=76:extra('horn',pos,p-12 if p>67 else p,dur,112)
    if idx in [36,41,46,49,53,58] and lead in ('piano','ep','glass'):extra('piano',pos,p,dur+.26,75)
  if not final and (q==3 or form in 'rgj' and q==1) and not cut and mood!='dread':
   for j,a in enumerate(([2,1,0] if section%2 else [0,2,1])):
    if quiet and j==1:continue
    p=chord[a]+(12 if other not in ('siren','alarm','bits','metal') else 0)
    add(other,t+2.25+j*.5,p,.3 if j<2 else .63,.061 if not quiet else .039,-.36+.19*j,-.26,.49,.51,'Answer')
  if final and idx!=59:
   add(main,t+.04,chord[-1]+(12 if mood in ['outro-victory','outro-bittersweet'] else 0),2.44,.109,-.07,-.27,.46,.42,'Theme')
   if mood in ('outro-victory','outro','outro-defeat'):add('thump',t,29,1.5,.23,0,0,.55,.45)
  # Second desk: individual scene accents. Timing here is deterministic and does not
  # advance the performance RNG, so the recorded BBC and choir parts stay in sync.
  if not final:
   def ornament(kind,when,notes,sp,vol,gate=.72,pan=.21,depth=.58):
    for j,z in enumerate(notes):
     if z is None:continue
     s=when+j*sp
     if s>=4 or cut and s>2.6:continue
     add(kind,t+s,degree(z),sp*gate,vol*(.81+.19*cos(j*2.48)),pan*sin(i+j*1.4),-.18,color,depth,'Filigree')
   if idx==0 and i%8 in (3,7):ornament('anthem',2,[7,9,11,8],.46,.087,.92)
   if idx==1 and q in (0,2):ornament('koto',.35,[0,None,4,7,None,4,2],.5,.057)
   if idx==2 and u>.72:add('saw',t+.07,chord[1]+12,3.49,.074,.19,-1,.38,.44,'Crest')
   if idx==3 and q%2==0:ornament('bits',.25,[7,14,None,7,None,9,14],.29,.026,.29,.76,.68)
   if idx==4 and q==1:ornament('chop',1.5,[2,4,None,7,4,2],.36,.058,.77,.5)
   if idx==5:
    for k in range(5):
     add('tom',t+.8*k,44+(k*3)%7,.23,.063+.046*u,.27*cos(k),-.4,.4,.16)
   if idx==6 and q==1:ornament('voice',.22,[5,4,2,0],.84,.064,.89,.31)
   if idx==7 and i%8 in (3,6):ornament('koto',2.6,[7,11,14,11,9,7,4],.18,.103,.58,.64)
   if idx==8 and i%4==1:ornament('marimba',.08,[4,7,None,9,11,7,None,4],.45,.058)
   if idx==9 and q==2:ornament('ep',1.72,[7,9,7,5,2],.42,.075,1.23)
   if idx==10 and i%8==7:ornament('guitar',1.4,[8,7,5,4,2,0],.36,.082,.82)
   if idx==11 and form in 'sr':ornament('ep',.12,[0,4,9],.142,.052,6.3)
   if idx==12 and i%3==2:
    for j in range(5):add('bits',t+2.76+.17*j,root+19-j*2,.082,.019,.48*cos(j),1.41,.43,.72)
   if idx==13 and q==0:add('bell',t,root+12+int(u*4),.28,.032,.07,0,.26,.62)
   if idx==14 and i%4==2:add('wind',t+.03,82,3.57,.081,.47*cos(i),0,.68,.19)
   if idx==15 and form in 'abf':ornament('pulse',.52,[4,7,9,11,7,4,7],.49,.073,.7,.47)
   if idx==16 and q in (1,3) and form in 'fboa':
    for shift in [-.026,.026]:add('guitar',t+1,chord[1]+12+shift,1.84,.089,shift*22,-2.08,.8,.51,'Overdrive')
   if idx==17 and i%4==3:
    for j in range(6):add('rim',t+2+j*.167,55+j,.09,.055+.013*j,.24*cos(j),0,.3,.12)
   if idx==18 and i%2==0:ornament('acid',.25,[0,-3,0,None,1,None,0,0,4,-3,None,1,0,2,0],.25,.069,.72,.29,.12)
   if idx==19 and q in (0,3):ornament('plink',1.25,[11,9,7,None,11,9,7,6,4],.25,.072,.7,.6,.39)
   if idx==20 and i%4==1:ornament('koto',.2,[0,4,7,9,7,4,2,0],.375,.103,.72,.48)
   if idx==21:
    if form in 'bfaj':
     for j in (0,3,6,10,12,14):
      add('bite',t+j*.25,bottom+12,.185,.102,.11,0,.92,.04,'Servo')
    if q in [0,2] and u>.43:add('organ',t+.05,chord[1]+12,2.82,.065,-.26,-.24,.55,.4,'Tower')
   if idx==22:
    if q==1 and form not in 'vdr':ornament('scream',2,[4,7,8,9,11,9,8,7],.236,.094,.84,.41,.32)
    if i%8==4:add('metal',t+.13,root+16,1.45,.067,.37,-3,.41,.62)
   if idx==23:
    ornament('glass',.01,[0,2,4,7,9,None,11,14] if i%2==0 else [14,11,9,7,4,2,0,None],.43,.069,.66,.66,.52)
    if q==0:add('softsub',t,root-24,3.4,.14,0,-1,.21,.0,'Orbit')
   if idx==24 and q==0:ornament('piano',.05,[7,11,None,8,7],.41,.066,1.28)
   if idx==25 and i%4==3:ornament('bell',1.8,[7,11,8,7],.52,.044)
   if idx==26 and q==2:ornament('bits',.5,[2,4,8,11,4],.373,.036,.37,.67)
   if idx in (27,28,29):
    if i%3==0:add('metal',t+.1,root-5+idx%3,3.79,.045,-.37,-1.66,.43,.65)
    if q==1:add('voices',t+.17,root+1,3.62,.055,.26,.7,.77,.62)
    if idx==27 and i%4==0:add('alarm',t+.2,root+13,1.53,.019,.49,2.2,.31,.65)
   if idx==30 and q==3:ornament('anthem',1.5,[4,5,7,9,11],.46,.11,.92)
   if idx==31 and form in 'afb':ornament('chop',.4,[7,None,4,2,4,7,9,None],.49,.081,.65)
   if idx==32 and i%4==1:ornament('guitar',.1,[0,4,7,9],.72,.081,1.23)
   if idx==33 and q==2:add('voice',t+.7,root+12,2.96,.057,-.27,-.72,.4,.79,'Flowers')
   if idx==34 and u>.35 and q==1:ornament('guitar',.27,[0,4,7,9,7,4],.53,.073,.96)
   if idx==35 and i%4==2:ornament('glass',.2,[3,4,7,8,11,12,11,7],.41,.048,.49,.7)
   if idx in [36,37,38] and section%3==1 and q==3:
    ornament(['piano','voice','sax'][slot-1],.3,[4,2,None,0],.81,.062,1.15,.08)
   # credits revisit gestures from the crew, street and tower themes
   if end and i%8 in [2,6] and section%3!=0:
    part=idx-39
    recalls=[[0,2,4,5,4],[7,4,2,0,4],[2,0,-3,0,2],[4,7,8,9,11],[0,4,5,7,4],[7,11,7,9,4],
      [0,-1,0,-3,None],[4,None,2,None,0],[7,6,4,2,0],[2,4,7,5,2],[0,2,4,2,-1],[7,9,7,4,2],
      [4,2,0,1,4],[0,4,7,4,0],[0,1,None,4,1],[7,2,4,2,7],[1,4,1,4,None],[0,4,7,6,4],
      [0,2,1,None,0],[7,None,6,4,1],[4,2,0,4,7]]
    ornament(other,.42,recalls[part],.63,.069,.88,.31,.5)


  if idx==21:
   if i==0:stems['brass']=[];stems['choir']=[]
   if i%4 in (0,2) or u>.79:
    for m,n in enumerate([bottom+12,bottom+19]):
     extra('foundry',t+.019*m,n,2.55 if q==0 else 1.27,114 if q==0 else 94)
   if i%8 in [1,2,3,6] or .38<u<.5 or u>.81:
    for m,p in enumerate(chord[:3]):
     extra('circuit',t+.04*m,p,3.69-.05*m,102)
   if i%8==7:
    for s in [1.5,2.5,3.25,3.5,3.75]:add('tom',t+s,bottom+12,.24,.27,.2*cos(s*3),.5,.68,.29)
  if idx==22:
   if i%8 in (0,1,2,4,6) and i!=bars//2-1:
    for j in [0,1,3,6,7,8,11,13,15]:
     add('chug',t+j*.25,bottom+(0 if j not in [7,15] else 7),.235,.26,(-1)**j*.37,-.53,.86,.13,'Cleaver')
   if q in [0,1] and u>.5: add('reese',t,bottom,1.38,.125,.08,-.31,.77,.14,'Weight')
  if idx==23 and u>.49 and q in [0,2]:
   for j in [0,1.5,2,3.5]:
    add('tom',t+j,bottom+13,.85,.25,.28*cos(j),-.2,.41,.42)
 if idx==21:
  stems['brass']=stems.pop('foundry');stems['choir']=stems.pop('circuit')
 return locals()
def save(idx):
 x=compose(idx);code=f'{idx+1:02d}'
 name=here/'build'/code
 with open(name.with_suffix('.notes'),'w') as f:
  print(x['length'],x['bpm'],x['push'],[.75,.5,.375][idx%3],x['wet'],x['color'],.31,x['seed'],file=f)
  for ev in x['events']:print(*(round(float(a),5) if i else a for i,a in enumerate(ev)),file=f)
 meta={k:x[k] for k in ['title','slot','bpm','bars','mood','length','key','stems']}
 meta['file']=f"{x['slot']:02d}-"+re.sub('[^a-z0-9]+','-',x['title'].lower())+'.mp3'
 name.with_suffix('.json').write_text(json.dumps(meta))
 mf=mido.MidiFile(ticks_per_beat=480)
 tr=mido.MidiTrack();mf.tracks.append(tr)
 tr.append(mido.MetaMessage('set_tempo',tempo=round(60e6/x['bpm'])))
 for role,notes in x['midi'].items():
  tr=mido.MidiTrack();mf.tracks.append(tr);tr.append(mido.MetaMessage('track_name',name=role))
  ticks=[]
  for t,n,d,v in notes:
   n=max(0,min(127,round(n)))
   ticks.extend([(max(0,round(t*480)),1,n,min(124,round(460*v))),(round((t+d)*480),0,n,0)])
  last=0
  for tick,on,n,v in sorted(ticks):
   tr.append(mido.Message('note_on' if on else 'note_off',note=n,velocity=v,time=tick-last));last=tick
 mf.save(here/'midi'/(code+' '+x['title']+'.mid'))
 return meta
if __name__=='__main__':
 jobs=[save(i) for i in range(len(lines))]
 print(len(jobs),sum(x['length'] for x in jobs)/60)
 (here/'catalog.json').write_text(json.dumps([{k:v for k,v in j.items() if k!='stems'} for j in jobs],indent=2))
