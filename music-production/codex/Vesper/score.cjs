const fs=require('fs'),{execFileSync:run}=require('child_process')
const R=44100, beat=60/138, u=beat/2, bars=64, end=bars*6, duration=end*u+5, N=Math.ceil(duration*R)
const names=['Belfry','Procession','The first gate','Lament','The black crown','The last toll']
const sections=[0,8,24,32,40,56]
const lanes=['Bells','Low strings','Spiccato','Horns','Choir','Violins','Organ','War drums','Cymbals']
let seed=65471
function rnd(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
const notes=lanes.map(()=>[]), gain=[.22,.22,.165,.20,.15,.19,.135,.42,.13]
function n(k,t,p,d,v=1){notes[k].push([Math.max(0,t+(rnd()-.5)*.034),p,d,v*(.94+rnd()*.1)])}
const H={f:[41,53,56,60],d:[37,53,56,61],b:[34,53,58,61],c:[36,52,55,60],g:[30,54,58,61],a:[32,51,56,60],e:[39,51,55,58],s:[36,53,55,61]}
const prog='ffggddsc'+'ffddbbsc'+'ffaegbsc'+'fdfcg bsc'.replace(' ','')+'ddaa bbgc'.replace(' ','')+'ffddbbsc'+'faedgbsc'+'fdfgbcff'
const motif=[
[[0,72,2],[2,73,.8],[3,68,2.7]],
[[0,65,3.6],[4,67,1],[5,68,1]],
[[0,70,1.4],[1.5,68,1.4],[3,65,2.8]],
[[0,61,4],[4,65,1],[5,68,1]],
[[0,73,3],[3,77,2],[5,75,.9]],
[[0,73,2],[2,72,1],[3,70,2],[5,68,.9]],
[[0,67,2],[2,65,1],[3,61,2.7]],
[[0,64,4.3],[5,67,.8]]]
for(let i=0;i<bars;i++){
 const t=i*6, [bass,x,y,z]=H[prog[i]], drive=(i>=8&&i<32)||(i>=40&&i<62), big=i>=40&&i<56, climax=i>=48&&i<56
 let power=big?1:i<8?.58:i>=32&&i<40?.53:.83
 if(i>=62){if(i===62){[29,41,48,53,56,60].forEach(p=>n(6,t,p,10,.84));n(7,t,36,2,1.35);n(8,t,49,4,.9);n(0,t,77,7,.8);n(0,t+3,84,6,.46);n(1,t,41,8,.9)}continue}
 n(1,t,bass,i===39?3.2:5.8,power)
 if(i%2===0||big)n(6,t,bass- (bass>35?12:0),5.95,power*.92)
 if(i<8||i>=24&&i<56||i===61)[x,y,z].forEach((p,j)=>n(4,t,p+12,i===39?3:6.2,power*(j===2?.74:.62)))
 if(i<8||i>=32&&i<40||i>=56)[x,y,z].forEach(p=>n(6,t,p,5.95,.38))
 if(i<8||i>=56||big&&i%2===0){
  let pattern=i%2?[[0,z+12],[3,y+12]]:[[0,z+24],[2,x+24],[3,y+24]]
  if(i===0)pattern=[[1,84],[3,85],[4,80]]
  for(let [q,p] of pattern)n(0,t+q,p,3.4,big?.48:q===0?.91:.64)
 }
 if(drive||i>=4&&i<8){
 let pat=i%2?[x,y,z,x,z,y]:[x,z,y,x,y,z]
 for(let q=0;q<6;q++){
 if(!drive&&q%3||i===31&&q>=3||i===61&&q>=3)continue
 let v=[1,.54,.68,.87,.51,.72][q]*power
 n(2,t+q,pat[q],q%3?.58:.83,v)
 if(q%3===0)n(2,t+q,bass+12,.88,v*.9)
 if(big||i>=24&&i<31){n(2,t+q,pat[5-q]+12,.6,v*.77);if(climax&&q%3===2)n(2,t+q+.5,z+12,.38,.58)}
 }
 }
 if(drive){
 if(i%2===0||big||i>=24&&i<32){
 for(let p of [bass+12,x+7*(0),z])n(3,t,p,big?2.5:1.95,power*.73)
 if(big||i%4===3)[x,y].forEach(p=>n(3,t+3,p,1.5,.61))
 }
 let rhythm=i%4===3?[0,2,3,4,5,5.5]:i%2?[0,2,3,5]:[0,3,4.5]
 for(let q of rhythm){if((i===31||i===61)&&q>=3)continue;n(7,t+q,q===0?36:q===3?41:45,.6,power*(q===0?1.22:q===3?.85:.51))}
 if(big)for(let q of [0,2,3,5])n(8,t+q,42,.22,q===0?.46:.28)
 }
 if([0,4,7,32,36,39].includes(i))n(7,t,36,2,i===32?.35:.81)
 if([8,16,24,32,40,48,56].includes(i))n(8,t,49,4,i===32?.48:.89)
 if([7,15,23,39,47,55,61].includes(i)){n(8,t,46,5.94,.82);if(i!==61)for(let q=0;q<6;q++)n(7,t+3+q/2,47,.35,.2+.08*q)}
 if(i>=8&&i<24||i>=32&&i<56){
 let a=motif[i%8]
 if(i>=32&&i<40)a=[[[0,65,4],[4,68,2]],[[0,73,5.8]],[[0,72,4.6],[5,70,1]],[[0,68,6]],[[0,65,2],[2,70,1],[3,73,3]],[[0,72,2],[2,70,1],[3,65,3]],[[0,66,4],[4,65,2]],[[0,64,3]]][i-32]
 if(i>=48||i>=16&&i<24)a=[[[0,77,3],[3,75,1],[4,72,2]],[[0,80,4],[4,79,2]],[[0,75,3],[3,70,3]],[[0,68,2],[2,70,1],[3,73,3]],[[0,78,4],[4,77,2]],[[0,73,2],[2,72,1],[3,70,3]],[[0,67,2],[2,65,1],[3,73,3]],[[0,72,2],[2,67,1],[3,64,2.8]]][i%8]
 for(let [q,p,d] of a){n(5,t+q,p,d+.09,power*(q===0?1:.87));if(big)n(3,t+q,p-12,d*.88,.54)}
 }
 if(i>=24&&i<32||i>=56)for(let [q,p] of [[0,z],[3,y]])n(5,t+q,p+12,2.65,.73)
}
const B=Buffer.from,be=(x,l)=>{let b=Buffer.alloc(l);b.writeUIntBE(x,0,l);return b},chunk=(s,b)=>Buffer.concat([B(s),be(b.length,4),b])
function vl(x){let a=[x&127];while(x>>=7)a.unshift((x&127)|128);return a}
function tr(ev){let prev=0;return chunk('MTrk',B(ev.sort((a,b)=>a[0]-b[0]).flatMap(([t,...msg])=>{let d=t-prev;prev=t;return [...vl(d),...msg]}).concat([0,255,47,0])))}
let tempo=tr([[0,255,81,3,...be(Math.round(beat*1e6),3)],[0,255,88,4,6,3,36,8],...sections.map((b,i)=>[b*1440,255,6,names[i].length,...B(names[i])])])
let tracks=notes.map((ns,k)=>{let c=k>=7?9:k;let ev=[[0,255,3,lanes[k].length,...B(lanes[k])]];if(k<7)ev.push([0,192+c,[14,43,48,60,52,40,19][k]])
for(let [t,p,d,v] of ns.sort((a,b)=>a[0]-b[0])){let start=Math.round(t*240),stop=Math.round((t+d)*240);let last=ev.findLast(e=>e[1]===128+c&&e[2]===p);if(last&&last[0]>=start)last[0]=start-1;ev.push([start,144+c,p,Math.min(126,Math.round(110*v))],[stop,128+c,p,0])}return tr(ev)})
fs.writeFileSync('Vesper.mid',Buffer.concat([chunk('MThd',B([0,1,0,10,1,224])),tempo,...tracks]))
const S=32768,M=S-1,sine=Float32Array.from({length:S},(_,i)=>Math.sin(2*Math.PI*i/S)),sin=x=>sine[(x*S)&M]
function table(k,f){
 let a=new Float32Array(4096),sum=0
 for(let h=1;h<=Math.min(50,12000/f);h++){
 let z=h*f,g=(freq,width)=>Math.exp(-((z-freq)**2)/(2*width**2)),amp=
 k===4?(.12/h+g(650,119)+.54*g(1080,150)+.22*g(2550,220))/h**.36:
 k===6?([0,1,.43,.19,.26,.06,.07,0,.07][h]||0):
 k===3?(1+1.85*g(720,390))*Math.exp(-h*.14)/h**.64:
 (.85+g(480,140)+.67*g(2300,490))*(.65+rnd()*.58)/h**(k===5?1.18:1.07)
 if(!amp)continue
 let phase=rnd()
 for(let j=0;j<a.length;j++)a[j]+=amp*sin(j*h/4096+phase)
 sum+=amp*amp
 }
 return a.map(x=>x/Math.sqrt(sum))
}
let mix=new Float32Array(2*N),project='<REAPER_PROJECT 0.1 "7.0"\n  TEMPO 138 6 8\n  SAMPLERATE 44100 1 0\n'
sections.forEach((b,i)=>project+='  MARKER '+(i+1)+' '+(b*6*u)+' "'+names[i]+'" 0 0 1\n')
for(let k=0;k<9;k++){
 let a=new Float32Array(2*N),cache={}
 for(let [t,p,d,v] of notes[k]){
 let f=440*2**((p-69)/12),len=d*u,gain0=gain[k]*v,st=Math.floor(t*u*R)
 if(k===0){
 for(let [h,vol,dec] of [[.5,.28,1.45],[1,1,1.06],[1.003,.36,1.22],[2.01,.4,.48],[2.69,.24,.24],[4.08,.19,.13],[5.43,.11,.06]]){
 let m=Math.exp(-1/(R*dec)),amp=vol*gain0,pan=.3+rnd()*.4
 for(let j=0;j<R*dec*5&&j+st<N;j++){let s=amp*sin(j*f*h/R)*Math.min(1,j/170);amp*=m;a[2*(j+st)]+=s*pan;a[2*(j+st)+1]+=s*(1-pan)}
 }continue}
 if(k>=7){
 let low=0,high=0,ph=0,base=({36:49,41:77,45:106,47:147})[p],dec=p===36?.49:p===41?.32:.17,L=k===7?dec*6:p===49?3.8:p===46?len:.21
 for(let j=0;j<L*R&&st+j<N;j++){
 let time=j/R,r=rnd()*2-1;low+=.054*(r-low);high+=.58*(r-high)
 ph+=(base+90*Math.exp(-time*48)+17*Math.exp(-time*9))/R
 let s=k===7?Math.min(1,j/64)*((sin(ph)+.35*sin(ph*1.55)+.16*sin(ph*2.13)+low*1.45)*Math.exp(-time/dec)+r*.45*Math.exp(-time*75)):
 ((r-high)*1.6+low*.4)*(p===46?(time/L)**3:p===49?Math.exp(-time*1.55):Math.exp(-time*32))
 s*=gain0*Math.min(1,(L-time)*80);a[2*(st+j)]+=s*.91;a[2*(st+j)+1]+=s
 }continue}
 let voices=[0,4,4,4,8,6,2][k],att=[0,.048,.013,.042,.27,.074,.033][k],rel=[0,.18,.076,.14,.54,.22,.16][k],L=rel+len
 for(let m=0;m<voices;m++){
 let tab=cache[p+'-'+m]??=table(k,f),ph=rnd(),inc=f/R*(1+(rnd()-.5)*(k===6?.001:.009)),vib=4.7+rnd()*1.3,off=rnd(),pan=[0,.49,.31,.63,.48,.44,.52][k]+(rnd()-.5)*.55
 let gl=gain0*Math.sqrt(1-pan)/Math.sqrt(voices),gr=gain0*Math.sqrt(pan)/Math.sqrt(voices),filter=0,idx=st+Math.floor(rnd()*R*(k===2?.009:.022))
 for(let j=0;j<L*R&&idx+j<N;j++){
 let time=j/R,progress=time/len,env=Math.min(1,time/att)*Math.min(1,(L-time)/rel)**2
 if(k===2)env*=Math.exp(-time*9)
 else env*=.87+.12*sin(.65*progress-.15)+.06*sin(time*2+off)
 ph+=inc*(1+(k===6?0:k===5?.004:.002)*sin(time*vib+off)*Math.min(1,time*4))
 let raw=tab[(ph*4096)&4095],cf=k===3?.15+.32*Math.min(1,time*9):k===4?.32:k===2?.24+.51*env:.43
 filter+=cf*(raw-filter)
 let s=env*filter,pos=2*(idx+j);a[pos]+=s*gl;a[pos+1]+=s*gr
 }
 }
 }
 // Decorrelated hall reflections and a diffuse feedback tail.
 let wet=[.39,.105,.22,.26,.42,.32,.3,.21,.34][k]
 let delays=[1783,2017,2381,2791,3089,3323,3719,4127].map(n=>new Float32Array(n)),q=new Float32Array(8),sum=0
 for(let i=0;i<N;i++){
 let l=a[i*2],r=a[i*2+1],prev=sum*.25;sum=0
 for(let h=0;h<8;h++){let b=delays[h],j=i%b.length,w=b[j];b[j]=((h%2?l:r)*(h%3?1:-1))*.35+(prev-q[h])*.817;q[h]+=.52*(w-q[h]);sum+=q[h]}
 a[i*2]+=wet*(q[0]+q[2]-q[4]+q[6]);a[i*2+1]+=wet*(q[1]-q[3]+q[5]+q[7])
 }
 for(let j=0;j<a.length;j++){a[j]*=Math.min(1,(a.length-j)/(R*3));mix[j]+=a[j];a[j]*=.38}
 let file=lanes[k]+'.flac'
 run('ffmpeg',['-loglevel','error','-y','-f','f32le','-ar','44100','-ac','2','-i','-','-sample_fmt','s32','-compression_level','3',file],{input:Buffer.from(a.buffer)})
 project+='  <TRACK\n    NAME "'+lanes[k]+'"\n    VOLPAN 0.65 0 -1 -1 1\n    <ITEM\n      POSITION 0\n      LENGTH '+duration+'\n      NAME "'+lanes[k]+'"\n      <SOURCE FLAC\n        FILE "'+file+'"\n      >\n    >\n  >\n'
 console.log(file)
}
fs.writeFileSync('Vesper.rpp',project+'>\n')
for(let j=0;j<mix.length;j++)mix[j]=Math.tanh(mix[j]*.81)*.9
fs.writeFileSync('mix.raw',Buffer.from(mix.buffer))
