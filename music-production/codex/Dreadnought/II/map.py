from voices import *
for name in ['Sustain Ahhs','Sustain Oohs','Choir']:
 voice("Micah's Choir" if name!='Choir' else "Choir",name,2)
 ev=[]
 for i in range(40,86):
  t=1.0+(i-40)*1.56
  ev += [Message('note_on',velocity=116,note=i,time=t),Message('note_off',note=i,time=t+.63)]
 a=v(ev,duration=75,sample_rate=44100,num_channels=2,reset=False)
 print(name,'levels by note',[(i,round(1000*float(abs(a[:,int((1.27+(i-40)*1.56)*44100):int((1.56+(i-40)*1.56)*44100)]).max()))) for i in range(40,86)])
