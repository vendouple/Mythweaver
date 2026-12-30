<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Mythweaver / Cyberpunk</title>
<style>
*{box-sizing:border-box}html{color-scheme:dark;--lime:#ceff55;--muted:#abaabb;--line:#31313b;background:#101015;color:#f4f3f8;font:16px 'Segoe UI',sans-serif}
body{max-width:990px;padding:36px 30px 160px;margin:auto}
header{position:relative;overflow:hidden;padding:20px 0 38px;border-top:1px solid #6a6879}
header svg{position:absolute;width:56%;right:-3%;top:0;z-index:-1;transform:skew(-16deg)}
small,h2,.id,.time,select,#count{font:12px Consolas,monospace;letter-spacing:.06em;color:var(--muted)}
small,h2{text-transform:uppercase}small{color:var(--lime);letter-spacing:.18em}
h1{font-size:clamp(56px,9vw,102px);letter-spacing:-.075em;font-weight:730;line-height:1.02;margin:23px 0 14px}
p{margin:0;color:#c2bfd4;font-size:15px}nav{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
select,input[type=search]{font:15px inherit;font-family:inherit;border:1px solid #444351;background:#191920;padding:10px 14px;border-radius:6px;color:#fff;min-width:0;max-width:100%;height:42px}input[type=search]{flex:1}#count{text-align:right}
button{cursor:pointer;color:inherit;border:0;background:none;font:inherit}
h2{color:#c3afff;font-size:13px;letter-spacing:.12em;margin:36px 0 10px;font-weight:600}
.row{width:100%;text-align:left;display:grid;grid-template-columns:28px 1fr 25% 80px 52px 40px;gap:12px;align-items:center;min-height:62px;border-top:1px solid var(--line);padding:8px 10px}
.row:hover,.row.active{background:#21202a}.row.active b,.row.active .id{color:var(--lime)}.row b{font-weight:580}.time{text-align:right}
.wave{width:100%;height:31px;fill:#74728c}.active .wave{fill:var(--lime)}
footer{position:fixed;bottom:0;left:0;right:0;background:#1c1c26f7;border-top:1px solid #4f4c65;padding:16px 30px 22px}
.deck{display:flex;align-items:center;gap:16px;max-width:930px;margin:auto}
.now{flex:1;min-width:0}.now b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:4px}#toggle{background:var(--lime);color:#11121a;border-radius:50%;height:46px;width:46px;display:grid;place-items:center}.ctrl{padding:0;display:flex;align-items:center;gap:16px}
.ctrl button{line-height:1;display:grid;place-items:center;padding:6px}
.ctrl svg{height:20px;width:20px;fill:currentColor}
.seek{display:flex;gap:10px;align-items:center;flex:1.5}.seek input{width:100%;min-width:0;accent-color:var(--lime);cursor:pointer}
@media(max-width:680px){body{padding:22px 16px 165px}.row{grid-template-columns:19px 1fr 59px 38px;gap:8px;font-size:14px}.wave,.key{display:none}#count{display:none}header svg{opacity:.56}footer{padding:12px 16px 18px}.deck{flex-wrap:wrap;gap:11px}.seek{flex-basis:100%}.ctrl{gap:7px}.now b{font-size:14px}select{width:41%}}
</style>
<header><svg id="art" viewBox="0 0 510 255" aria-hidden="true"></svg>
<small>Mythweaver / Original score</small><h1>Cyberpunk</h1>
<p>60 tracks &nbsp; / &nbsp; 20 contexts &nbsp; / &nbsp; 2 h 26 min</p></header>
<nav><input id="query" type="search" placeholder="Search the soundtrack" aria-label="Search the soundtrack"><select aria-label="Filter by context" id="filter"><option value="">All contexts</option></select><span id="count"></span></nav>
<main></main>
<footer><div class="deck"><div class="now"><small id="context"></small><b id="title"></b></div>
<div class="ctrl"><button id="prev" aria-label="Previous"><svg viewBox="0 0 24 24"><path d="M5 4h3v16H5zM20 4v16L8 12z"/></svg></button><button id="toggle" aria-label="Play"></button><button id="next" aria-label="Next"><svg viewBox="0 0 24 24"><path d="M16 4h3v16h-3zM4 4v16l12-8z"/></svg></button></div>
<div class="seek"><span id="clock" class="time">0:00</span><input aria-label="Seek" id="slider" type="range" min="0" max="1000" value="0"><span id="total" class="time"></span></div>
</div></footer>
<script>
const cues=/*catalog*/;
const $=s=>document.querySelector(s),audio=new Audio(),main=$("main"),menu=$("#filter"),query=$("#query");
let playing=0,visible=[];
function fmt(n){return Math.floor(n/60)+":"+String(Math.floor(n%60)).padStart(2,"0")}
function human(s){return s.replace("outro-","Ending / ").replace(/\b\w/g,c=>c.toUpperCase())}
for(let m of new Set(cues.map(c=>c.mood)))menu.add(new Option(human(m),m));
$("#art").innerHTML=Array.from({length:58},(_,i)=>{
 let y=166+i*2.3, x=267+Math.sin(i*.069)*71;
 return '<path d="M 0 '+y+' Q 117 '+(y-66)+' '+(x-90)+' '+(y-18)+' S '+(x+9)+' '+(y-343+i*2.35)+' '+(x+65)+' '+(y-128)+' T 540 '+(y-52)+'" fill="none" stroke="hsl('+(254+i*.57)+' 86% 72%)" stroke-opacity="'+(.17+i*.011)+'" />'
}).join("");
function show(){
 let context="",html="";visible=[];
 cues.forEach((c,i)=>{
 if(menu.value&&c.mood!==menu.value||!(c.title+" "+c.mood).toLowerCase().includes(query.value.toLowerCase().trim()))return;
 visible.push(i);
 if(context!==c.mood){context=c.mood;html+="<h2>"+human(context)+"</h2>"}
 html+='<button class="row" data-i="'+i+'"><span class="id">'+String(c.slot).padStart(2,"0")+'</span><b>'+c.title+'</b><svg class="wave" viewBox="0 0 288 44" preserveAspectRatio="none" aria-hidden="true">'+c.wave.map((h,j)=>'<rect width="2" x="'+3*j+'" y="'+(22-h)+'" height="'+2*h+'"/>').join("")+'</svg><span class="time">'+c.bpm+' BPM</span><span class="key time">'+(i===42?'Em → E':i===35?'D Lyd.':c.key)+'</span><span class="time">'+fmt(c.length)+'</span></button>';
 });
 main.innerHTML=html||'<h2>No matching tracks</h2>';$("#count").textContent=visible.length+" / 60";sync()
}
function sync(){
 const pause=!audio.paused;
 $("#toggle").setAttribute("aria-label",pause?"Pause":"Play");
 $("#toggle").innerHTML='<svg viewBox="0 0 24 24"><path d="'+(pause?'M5 4h5v16H5z M14 4h5v16h-5z':'M6 3v18l15-9z')+'"/></svg>';
 document.querySelectorAll('.row').forEach(r=>r.classList.toggle('active',Number(r.dataset.i)===playing))
}
function select(i,play=true){
 const c=cues[i];playing=i;audio.src=c.url;$("#title").textContent=c.title;$("#context").textContent=human(c.mood)+" / 0"+c.slot;$("#total").textContent=fmt(c.length);$("#slider").value=0;
 if(play)audio.play().catch(()=>{if(audio.error)$("#title").textContent="Audio file unavailable"});sync()
}
function toggle(){audio.paused?audio.play():audio.pause()}
function step(direction){
 if(!visible.length)return;
 let a=visible.indexOf(playing);if(a<0)a=direction>0?-1:0;
 select(visible[(a+direction+visible.length)%visible.length])
}
main.onclick=e=>{let row=e.target.closest(".row");if(row){let i=Number(row.dataset.i);i===playing?toggle():select(i)}};
audio.onplay=audio.onpause=sync;audio.onended=()=>step(1);
audio.ontimeupdate=()=>{$("#clock").textContent=fmt(audio.currentTime);$("#slider").value=audio.currentTime/cues[playing].length*1000};
$("#slider").oninput=e=>audio.currentTime=e.target.value/1000*cues[playing].length;
$("#prev").onclick=()=>step(-1);$("#next").onclick=()=>step(1);$("#toggle").onclick=toggle;
menu.onchange=query.oninput=()=>{show();if(audio.paused&&visible.length&&!visible.includes(playing))select(visible[0],false)};
show();select(0,false);
</script></html>
