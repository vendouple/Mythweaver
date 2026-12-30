from pathlib import Path
import getpass,requests,re,subprocess,concurrent.futures as cf,threading,time
briefs=dict(re.findall(r'\*\*Cyberpunk — .BGM/([^/]+)/cyberpunk/.*?\n1\. (.+)',Path('../../../docs/SOUND_DESIGN.md').read_text(encoding='utf8')))
del briefs['boss']
ideas="""lobby|Last Call at Neon Nine|Let the lead hesitate on its pickup, then reach higher on each return. Pull back to bass and rim clicks before the full neon theme returns.
weaving|City Loading|Let a single relay click become the rhythm. Build the arpeggio one pitch at a time, drop into a pocket of quiet, then let the pulse reconnect.
main|Street Level|Let a short bent synth question pass between a dry close lead and a distant answer in the alley. Shift the bass accents on each return.
calm|Window Seat|Give the keys human touch and rubato over a lazy pocket. Let a single glide bend into the chord and linger as the drums fall away.
tense|Trace Route|A pair of uneven ticks keeps returning a little closer. Briefly mute the pulse when the guard passes. Never release the tension into action.
adrenaline|Between Towers|A rising saw hook races the bass. Drop the kick for a breath in midair and slam it back on landing. Vary the route with breakbeat detours.
battle|Chrome Knuckles|Short syncopated bass jabs and low synth replies spar with a dry cracking snare. Cut holes into the groove, reverse the accents, then lock back in.
mystery|Borrowed Memory|Make one damaged piano phrase recur with a missing note. Let the glass plucks supply that note much later, changing the implied harmony.
dread|Camera Zero|Keep time almost invisible. An inhuman formant synth flickers behind metal groans. Let pockets of near silence make the next detuned swell feel inevitable.
triumph|Paid in Full|Start with a small hopeful pickup, gradually double the melody in octaves. Let the drums fall away under one soaring held note before the joyful groove returns.
wonder|Light Garden|Use an airy formant synth in place of human voices. Scatter bell harmonics across the stereo field; let the bass shift under a suspended melody like changing light.
somber|Empty Chair|Leave the felt piano exposed between soft pedal sounds. A frail synthesizer picks up the end of its unfinished line, then withdraws.
outro|After the Rain|Introduce a searching melody in low register. Bring it back above warm counterpoint, then let a final bare chord decay into the quiet.
outro-victory|Daybreak Protocol|Hold the major third back until the skyline clears. Give the theme one glorious high reprise and close on a confident warm tonic.
outro-defeat|Company Property|Let a descending bass figure gradually crush the upper harmonies. Strip the final phrase down to a dead stop and one low decaying resonance.
outro-bittersweet|Last Seen Online|Let two tender leads trade phrases until one stops replying. Close gently on the surviving instrument with a resolved cadence.
outro-escape|Outside the Sweep|Begin in motion, easing off the kick one layer at a time. A wary lead survives the chase, ending over a final fading scanner pulse.
outro-draw|Terms of Silence|Alternate two mirrored phrases that never quite agree. Thin the drums on each turn and end suspended over an unresolved bass note.
outro-cliffhanger|Sent From Myself|A tiny notification tone grows into a dark insistent hook. Pull the floor out under its final return and cut sharply just before resolution."""
rows=[line.split('|') for line in ideas.splitlines()]
assert len(rows)==19 and set(briefs)=={a for a,b,c in rows}
key=getpass.getpass('API key: ').strip()
url='https://gen.pollinations.ai'
headers={'Authorization':'Bearer '+key}
model='elevenlabs/music-v2.5'
m=next(m for m in requests.get(url+'/audio/models',timeout=20).json() if m['name']==model)
assert float(m['pricing']['completionAudioSeconds'])*m['max_duration']*19<=15
stop=threading.Event()
def render(row):
 a,b,c=row
 dest=Path(a+'.mp3')
 if dest.exists() or stop.is_set():return
 prompt='Choose a natural length for a fully developed 3 to 5 minute instrumental cyberpunk game score. '+briefs[a]+'. '+c+' Expressive phrasing, subtle timbre shifts and evolving variations. Clean transients, tight controlled sub, smooth highs, clearly separated layers. No lyrics, speech, chants or human singing. '
 prompt+=('Give the end credits a deliberate ending.' if a.startswith('outro') else 'Enter the scene immediately. Keep space for spoken narration. Maintain the mood through the last bar for a gameplay crossfade, no long intro or concluding fade.')
 try:
  print('Start',a,flush=True)
  r=requests.post(url+'/v1/audio/speech',headers=headers,json=dict(model=model,input=prompt,instrumental=True,response_format='mp3'),timeout=420)
  if not r.ok or not r.headers.get('Content-Type','').startswith(('audio/','application/octet-stream')):
   print(a,r.status_code,r.text.replace(key,'***')[:160],flush=True);stop.set();return
  dest.write_bytes(r.content)
  secs=float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(dest)]))
  print('Done',a,secs,flush=True)
  if secs<170:stop.set()
 except Exception as e:
  stop.set(); print(a,type(e).__name__,flush=True)
with cf.ThreadPoolExecutor(3) as pool:list(pool.map(render,rows))
