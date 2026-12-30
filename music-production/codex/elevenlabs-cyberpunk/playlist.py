from pathlib import Path
from html import escape
import subprocess as sp, re
ideas=Path('render.py').read_text(encoding='utf8').split('ideas="""')[1].split('"""')[0]
playlist=['#EXTM3U']
buttons=[]
total=0
for i,line in enumerate(ideas.splitlines(),1):
 a,b,_=line.split('|')
 p=Path(a+'.mp3')
 if not p.exists():continue
 t=round(float(sp.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(p)])))
 total+=t
 label=a.replace('outro-','Ending / ').replace('outro','End Credits').title()
 playlist.extend([f'#EXTINF:{t},{label} - {b}',p.name])
 buttons.append(f'<button data-src="{p.name}"><small>{i:02}</small><b>{escape(b)}</b><span>{label}</span><small>{t//60}:{t%60:02}</small></button>')
print(len(buttons),total,round(total*.0025,3))
if len(buttons)!=19:quit()
Path('Cyberpunk.m3u8').write_text('\n'.join(playlist)+'\n',encoding='utf8')
Path('Listen.html').write_text("""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mythweaver • Cyberpunk</title>
<style>
*{box-sizing:border-box}body{margin:auto;padding:0 5% 80px;max-width:880px;background:#0b0c13;color:#f5f2ff;font:16px system-ui;color-scheme:dark}
header{position:sticky;top:0;background:#0b0c13f7;padding:24px 0 16px;border-bottom:1px solid #465063}em,small{font:13px monospace;color:#76f4da}em{letter-spacing:.12em}h1{font-size:clamp(24px,6vw,42px);letter-spacing:-.04em;margin:12px 0}audio{width:100%}
button{width:100%;display:grid;grid-template-columns:26px 1fr 30% 44px;align-items:center;gap:8px;text-align:left;background:none;color:inherit;font:inherit;cursor:pointer;border:none;border-bottom:1px solid #242538;padding:17px 8px}
button:hover{background:#1d1d33}button[aria-current=true]{background:#193337;color:#99ffe7}span{font-size:14px;color:#bbb9d6}
@media(max-width:580px){button{grid-template-columns:22px 1fr 42px}span{grid-column:2;grid-row:2}button small:last-child{grid-column:3;grid-row:1}}
</style><header><em>MYTHWEAVER / CYBERPUNK · 19 CUES</em><h1>Choose a track</h1><audio controls preload="metadata"></audio></header>
""" + '\n'.join(buttons)+"""
<script>
const tracks=[...document.querySelectorAll('button')], player=document.querySelector('audio')
let current=0
function select(i,play=true){
 tracks[current].removeAttribute('aria-current')
 current=i
 const row=tracks[i]
 row.setAttribute('aria-current','true')
 document.querySelector('h1').textContent=row.querySelector('b').textContent
 player.src=row.dataset.src
 if(play)player.play()
}
tracks.forEach((row,i)=>row.onclick=()=>select(i))
player.onended=()=>{if(current+1<tracks.length)select(current+1)}
select(0,false)
</script></html>""",encoding='utf8')
