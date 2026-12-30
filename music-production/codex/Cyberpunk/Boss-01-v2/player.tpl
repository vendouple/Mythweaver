<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>One Face, a Million Eyes · Mythweaver</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#090b10;color:#f4f4ef;font:16px system-ui;display:grid;min-height:100svh;place-items:center}main{width:min(96vw,680px);padding:24px}header,footer,button{font:12px ui-monospace,monospace;letter-spacing:.09em;color:#98f7e7}h1{font-size:clamp(40px,8vw,74px);line-height:.98;letter-spacing:-.065em;margin:22px 0}audio{width:100%;margin:24px 0}button{background:#12171e;cursor:pointer;border:1px solid #25333e;padding:15px;text-align:left;letter-spacing:0;color:#d9e4e5}button:hover,button.on{background:#123734;border-color:#6de3d1;color:white}b{display:block;color:#70e5cb;margin-bottom:6px}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(134px,1fr));gap:7px}footer{margin-top:25px;display:flex;justify-content:space-between}a{color:inherit}svg{display:block;width:100%;margin-top:28px}#wave{fill:#375153}#played{fill:#78ffe5}
</style><main>
<header>MYTHWEAVER &nbsp; / &nbsp; CYBERPUNK &nbsp; / &nbsp; BOSS 01.2</header>
<h1>One Face,<br>a Million Eyes</h1>
<svg viewBox="0 0 600 76" aria-hidden="true"><defs><clipPath id="progress"><rect width="0" height="76" id="bar"/></clipPath></defs><path id="wave"/><use id="played" href="#wave" clip-path="url(#progress)"/></svg>
<audio controls preload="metadata" src="One-Face-a-Million-Eyes.mp3"></audio><section></section>
<footer><span>120 BPM · F MINOR</span><a href="One-Face-a-Million-Eyes.flac">24-BIT FLAC ↗</a></footer></main>
<script>
const a=document.querySelector("audio"),s=document.querySelector("section");
const wave=/*WAVE*/[];
document.querySelector("#wave").setAttribute("d",wave.map((h,i)=>"M"+i*4+" "+(38-h)+"h2v"+2*h+"h-2Z").join(""));
for(const [i,label] of ["Broadcast","The Face","Human Memory","Overwrite","Lockout","Appeal","All Screens","Kill Switch"].entries()){
 let t=[0,32,64,80,96,128,160,176][i],b=document.createElement("button");
 b.dataset.t=t;b.innerHTML="<b>"+Math.floor(t/60)+":"+String(t%60).padStart(2,"0")+"</b>"+label;
 b.onclick=()=>{a.currentTime=t;a.play()};s.append(b)
}
a.ontimeupdate=()=>{document.querySelector('#bar').setAttribute('width',600*a.currentTime/a.duration);for(const b of s.children)b.classList.toggle('on',a.currentTime>=+b.dataset.t&&(!b.nextSibling||a.currentTime<+b.nextSibling.dataset.t))}
</script></html>
