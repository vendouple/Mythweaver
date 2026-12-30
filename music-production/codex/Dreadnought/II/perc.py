import sys,os
sys.path.insert(0,os.path.abspath('..'))
os.chdir('..')
from patches import *
from pedalboard.io import AudioFile
load("Percussion_Percussion")
ev=[Message("note_on",note=1,velocity=110,time=.1),Message("note_off",note=1,time=.18)]
for i in range(27):
 ev.extend([Message("note_on",note=48+i,velocity=120,time=1+i*.9),Message("note_off",note=48+i,time=1.85+i*.9)])
a=v(ev,sample_rate=44100,duration=28,reset=False)
with AudioFile('II/test.wav','w',44100,2) as f:f.write(a)
