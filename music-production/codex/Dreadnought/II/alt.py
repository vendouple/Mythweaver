from voices import *
for i,name in enumerate(['Gaelic Voices - Ahs','Ahhs','Long','Aahs','Gaelic Voices: Ahs','Bellowing Vowels','Wavering','The Choir','Choir']):
 voice('Gaelic Voices' if i<7 else 'Choir',name,2)
 a=v([Message('note_on',note=72,velocity=110,time=.23),Message('note_off',note=72,time=2.7)],sample_rate=44100,duration=4,reset=False)
 print(i,abs(a).max())
 if abs(a).max()>.005:
  with AudioFile('alt%d.wav'%i,'w',44100,2) as f:f.write(a)
