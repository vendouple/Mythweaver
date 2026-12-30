from pathlib import Path
code=Path('premix.py').read_text()
code=code.replace("def track(k):", """cfg['Counter']=(27,227,-.1,.03,.65)
cfg['Halo']=(26,235,.13,.01,.65)
for key,mult in dict(Vigil=.89,Under=1.26,Signal=1.04,Weight=.84,Reply=.88,Thunder=1.16,Storm=1.04,Fleet=1.24,Aria=.57,People=.84,Air=1.16,Reactor=1.31,March=1.13,Gleam=.83).items():
 cfg[key]=(cfg[key][0]*mult,*cfg[key][1:])
def track(k):""").replace("if k=='Aria':x=filt(x,6700)","""if k=='Aria':x=filt(x,3950)
 if k in ('Storm','Weight','Abyss','Fleet','Air','March'):
  for i,val in [(2,1.08),(4,.46),(6,.87),(8,.36),(12,.52),(16,.26),(18,.69),(20,.4),(24,.29),(28,.53),(32,.6),(44,.48),(46,.69),(48,.32),(52,.32),(54,.72),(56,.4),(60,.27),(64,.39),(68,.25),(70,.68),(72,.41)]:
   if k=='March':continue
   if k=='Fleet':val=val**.54
   lo=round((B[i]-.22)*R);hi=round((B[i]+1.52)*R)
   x[lo:hi]*=np.interp(np.linspace(0,1,hi-lo),[0,.11,.78,1],[1,val,val,1])[:,None]
 if k=='Vigil':
  for i in (1,13,21,24,25,29,48,65,68,69,72):
   s=round((B[i]-.06)*R);e=round((B[i+1]+.12)*R)
   x[s:e]*=np.interp(np.linspace(0,1,e-s),[0,.17,.66,.92,1],[1,.93,.78,.58,1])[:,None]
 if k=='Signal':
  for i in [6,14,22,30,42,50,58,66,70]:
   s=round((B[i]-.22)*R);e=round((B[i+3]+1.1)*R)
   x[s:e]*=np.interp(np.linspace(0,1,e-s),[0,.05,.2,.36,.49,.66,.8,1],[.88,.95,1.19,1.05,.86,1.27,1.12,1])[:,None]
 if k=='Reactor':
  for i in (26,66):
   s=round(B[i]*R);e=round(B[i+4]*R)
   x[s:e]*=np.interp(np.linspace(0,1,e-s),[0,.16,.48,.94,1],[1,1.14,1.35,1.36,1])[:,None]""")
code=code.replace("('Aria','Ghost'", "('Aria','Halo','Counter','Ghost'").replace("mix+=filt(mix,3000,'high')*.29","""mix+=filt(mix,3550,'high')*.54
 # Parallel low shelf with compensated phase
 mix+=.27*filt(mix[::-1],178)[::-1]+.27*filt(mix,178)
 mix-=.10*filt(filt(mix,680,'high'),1800)""").replace("*.235","*.278")
Path('balance.py').write_text(code)
