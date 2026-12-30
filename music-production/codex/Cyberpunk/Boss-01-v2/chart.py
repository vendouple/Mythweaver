"""One Face, A Million Eyes. 120 BPM, F minor. Numbers in bars, then quarter beats."""
from collections import defaultdict
from random import Random
from pathlib import Path
import math
R=44100
L=193.5
Path('build').mkdir(exist_ok=True)
# Root, open upper structure. F Phrygian intrusions interrupt the natural minor.
ch={'f':(29,48,53,56,60,67),'g':(30,49,54,58,61,68),'d':(37,49,53,56,60,65),
'e':(39,46,51,55,58,65),'b':(34,46,53,56,61,65),'c':(36,48,52,55,58,61),
'a':(32,48,51,56,60,70),'s':(36,48,53,55,58,63),'h':(29,49,53,58,61,66)}
seq=['ffhfffgc','ffffdfgc','ffdeffbc','ddefbbsc','ffdadbsc','ffhgddsc',
     'ffgffffc','ffdebfgc','ddaeffbc','bbdfdhsc','ffdebfhc','fdgebhcf']
assert all(len(q)==8 for q in seq)
def chord(b):return ch[seq[b//8][b%8]]
# 0 is a held pedal; energy by bar
power=[.81,.68,.75,.7,.81,.82,.84,.68]+[.88,.86,.88,.9,.9,.86,.92,.78]+[.91]*8+[.95]*7+[.78]+[.31,.28,.34,.36,.43,.44,.5,.48]+[.56,.61,.65,.7,.77,.83,.91,.88]+[1]*8+[.97]*8+[.68,.69,.73,.78,.83,.87,.9,.86]+[.89]*7+[.65]+[1]*15+[.97]
cuts={3:3.5,7:3.20,15:3.66,23:3.5,31:3.14,39:3.75,47:2.72,51:3.5,55:3.65,63:3.25,71:3.5,79:2.25,87:3.45,94:3.48,95:2.9}
parts=defaultdict(list)
rng=Random(290)
def put(k,b,t,d,n,v,j=.009):
 end=cuts.get(b,4)
 if t>=end:return
 if b in cuts:d=min(d,end-t)
 if d<.035:return
 parts[k].append((max(0,2*b+t*.5+rng.uniform(-j,j)),d*.5,n,min(127,max(1,round(v+rng.uniform(-3,3))))))
def pulses(b):
 if b in [32,33,34,35,36,37,38,39,64,65,66,67]:return []
 if b<8 or 40<=b<44:return [0,1.5,2.25,3.5] if b%2==0 else [0,1.75,2.5]
 if 48<=b<56 or b>=88:return [0,.75,1.5,2,2.75,3.5] if b%2==0 else [0,.5,1.25,1.75,2.5,3,3.75]
 return [0,1.5,2.5,3.25] if b%2==0 else [0,.75,1.5,2.75,3.5]
for b in range(96):
 root,*q=chord(b)
 for i,t in enumerate(pulses(b)):
  n=root+(12 if i==2 and b%4==1 else 0)
  if b%8==6 and i==3:n+=7
  put('motor',b,t,.46 if not i else .29,n+12,116 if not i else 93,.002)
  if (i==0 and b%2==0) or (b in range(48,64) or b>=72 or b<8) and (i==2 or t==0 or b%4==3):
   put('bite',b,t,.35,n+12 if n<=35 else n,112 if t==0 else 94)
 if b in [0,2,4,6,8,12,16,18,20,22,24,26,28,30,40,44,46,48,50,52,54,56,58,60,62,64,66,68,70,72,74,76,78,80,82,84,86,88,89,90,92,93,94,95]:
  put('doom',b,0, (3.2 if b%4==0 else 1.7) if b!=95 else 2.6,root+(12 if root<34 else 0),115)
 if b in range(8,32) or b in range(40,48) or b in range(52,64) or 68<=b<95:
  pat=[0,1,0,2,0,1,3,2] if b%4!=3 else [1,0,2,1,3,2,4,3]
  for i,k in enumerate(pat):
   if b<16 and i%3==2 or b<44 and b>=40 and i%2:continue
   put('saws',b,.5*i,.28,q[k]-12,[108,66,76,98,73,81,101,72][i]*power[b])
 # Human breath and inverted harmony in the vocal layer
 if b in [0,2,6,12,14,18,22] or 24<=b<48 or 54<=b<96:
  if b<32 and b%2==1 and seq[b//8][b%8-1]==seq[b//8][b%8]:continue
  long=b%2==0 and seq[b//8][b%8]==seq[b//8][b%8+1] and b<32
  for i,n in enumerate(q[1:4]):
   put('choir',b,.06*i, (7.55 if long else 3.76)-.075*i,n+(12 if i==0 and b>=64 else 0),68+32*power[b]-4*i,.028)
 if b in range(32,40) or b in (3,7,15,31,47,63,79,94):
  for i,(t,k) in enumerate([(0,1),(.75,3),(1.5,4),(2.75,2),(3.5,3)]):
   if b<32 or b>=40:
    if i<2:continue
   put('glass',b,t,2.6,q[k]+12,85-i*6,.016)
# Each phrase uses absolute MIDI pitches and beat lengths, a rest is a zero.
def line(k,b,text,v=96,shift=0):
 t=0.
 for w in text.split():
  pitch,d=w.split('/');d=float(d);n=int(pitch)
  if n:
   put(k,b+int(t//4),t%4,d-(.09 if d>=1 else .035),n+shift,v+7*math.sin(.91*t)+4*math.cos(t*1.7),.016)
  t+=d
 assert abs(t-32)<.01,(k,b,t)
A='53/1.5 60/.5 61/1.5 60/.5 56/2 55/.75 53/1.25 56/1.5 65/2 63/.5 58/2.5 55/1 0/.5 53/.75 60/.75 65/2.5 63/1.5 60/1.5 56/1 58/1.5 61/.5 60/1 58/1 55/1.5 52/1.5 0/1'
B='65/3 63/1 60/1.5 61/.5 56/2 58/2.5 55/.75 58/.75 60/3 56/1 53/1.5 58/.5 61/2 65/1.5 68/1.5 65/1 63/1.5 58/1.5 55/1 52/3 0/1'
C='60/1 61/.5 65/2.5 68/1.5 65/1.5 61/1 60/2.5 56/.75 60/.75 58/2 55/2 56/1.5 60/.5 65/3.5 63/.5 60/2 61/1.5 58/1.5 53/1 55/2 52/1 0/1'
D='53/.75 60/.75 61/1 60/1.5 56/1.5 55/.5 53/2 54/2.5 58/.5 61/1 63/1.5 58/.5 55/1.5 0/.5 53/1 58/.5 61/2.5 65/1.5 61/1 58/1.5 55/1.5 52/2 0/.5 53/3 0/1'
for b,m in [(16,A),(24,B),(64,C),(80,A),(88,D)]:
 line('horn',b,m,106)
 if b>=64 or b==24:line('sky',b,m,88,12)
 if b>=80:line('crown',b,m,100,12 if b==88 else 0)
for b in [0,8,40,48,56,72]:
 for i in range(8):
  r,*q=chord(b+i)
  if i%4 in (0,2) or i==7:
   for t,d,n in ([(0,1.4,q[1]),(1.5,.6,q[3]),(2.25,1.6,q[4] if i%4==2 else q[3]+1)] if b in (0,48) and i==0 else [(0,2.35,q[2]),(2.75,1,q[3])]):
    put('horn',b+i,t,d,n,107)
  elif i%4==1:put('horn',b+i,0,2.6,q[3],95)
  if b in (56,72):
   put('sky',b+i,0,2.5,q[4]+12,92)
   put('sky',b+i,2.5,1.45,q[3]+12,85)
line('solo',32,'65/2.5 60/.5 61/1 60/2 56/1.5 0/.5 53/.75 56/.75 60/1.5 61/1 63/2 60/2 56/1.5 53/.5 56/2 58/2 61/1 65/1 63/1.5 60/1 58/1.5 55/2 52/1 0/1',69,-12)
for b in [4,12,20,28,44,52,60,68,76,84,92]:
 for i in range(4):
  _,*q=chord(b+i)
  put('riser',b+i,0,3.88,q[3]+12,88)
for key,events in parts.items():events.sort()
