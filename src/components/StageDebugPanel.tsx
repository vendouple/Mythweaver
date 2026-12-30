"use client";

import { useEffect, useState } from "react";
import type { AmbienceAcoustic, AmbienceSound, DiceOutcome, EndingKind, StageEffectKind, SfxCue, StageFact } from "@/lib/campaign/types";
import { AMBIENCE_ACOUSTICS, AMBIENCE_SOUNDS, EFFECT_KINDS, SFX_CUES } from "@/lib/campaign/stageCatalog";
import { MUSIC_THEMES } from "@/lib/campaign/musicTheme";
import { loadAmbienceManifest } from "@/lib/client/audio";
import { playSfx, sfxSources, type SfxSource } from "@/lib/client/sfx";
import type { ThemeKey } from "@/components/three/themeVisuals";

import { MOODS, type DebugOptions, type DebugScene } from "./DebugScenes";
import { ENDINGS, type DebugFinale } from "./debugFinales";
import { DiceControls, FinaleControls, SceneControls, WorldControls } from "./DebugControls";
import type { DiceRollData } from "./three/DiceTheater";
export type DebugBeat = "narration" | "dialogue" | "playerAction" | "system";
export type DebugTable = {
  heroes: number; phase: "choosing" | "story" | "fight"; split?: boolean;
  connection?: "partial" | "paused" | "resumed";
};
const SCORES = [...MOODS, ...ENDINGS.map((kind) => `outro-${kind}`)];
const OUTCOMES: DiceOutcome[] = ["critical-success", "strong-success", "success", "partial-success", "failure", "hard-failure", "critical-failure"];
const TABS = ["Scenes", "World", "Stage", "Dice", "Audio", "Finale"] as const;

export default function StageDebugPanel(props: {
  stopCount: number;
  theme: ThemeKey; mood: string; scene: DebugScene | null; outro?: EndingKind; sigil: boolean;
  onTheme: (theme: ThemeKey) => void; onMood: (mood: string) => void;
  onScene: (scene: DebugScene) => void; onFinale: (ending: DebugFinale) => void;
  options: DebugOptions; change: (patch: Partial<DebugOptions>) => void;
  onWorldMood: (mood: string) => void; onClear: () => void;
  onWorldEffect: (kind: StageEffectKind, strength: number) => void;
  onRoll: (roll: DiceRollData, compact: boolean, repeat: boolean) => void;
  onEffect: (kind: StageEffectKind | undefined, strength?: number, repeat?: number, delay?: number, cues?: SfxCue[]) => void;
  onMoment: (kind: StageFact["kind"], blow: string) => void;
  onDice: (outcome: DiceOutcome, npc?: boolean) => void; onBeat: (beat: DebugBeat) => void;
  onAmbience: (sound: AmbienceSound, acoustics: AmbienceAcoustic[]) => void;
  onTable: (table: DebugTable) => void;
  onBackdrop: () => void; onSigil: () => void; onTome: () => void;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Scenes");
  const [query, setQuery] = useState("");
  const [sources, setSources] = useState<Record<string, SfxSource>>({});
  const [beds, setBeds] = useState<Record<string, string[]> | null>(null);
  const [sound, setSound] = useState<AmbienceSound>("water");
  const [acoustic, setAcoustic] = useState<AmbienceAcoustic>("outdoors");
  const [strength, setStrength] = useState(0.7);
  const [lastCue, setLastCue] = useState("");
  useEffect(() => {
    let cancelled = false;
    void sfxSources(SFX_CUES).then((value) => { if (!cancelled) setSources(value); });
    void loadAmbienceManifest().then((value) => { if (!cancelled) setBeds(value); }).catch(() => { if (!cancelled) setBeds({}); });
    return () => { cancelled = true; };
  }, []);
  const { options, change, scene, onScene } = props;
  const view = { options, change, scene, onScene };
  const heroes = Math.max(1, options.players);
  const matches = (name: string) => name.replaceAll("-", " ").includes(query.trim().toLowerCase().replaceAll("-", " "));
  const cues = SFX_CUES.filter(matches);
  return (
    <aside className="debug-menu" aria-label="Preview controls">
      <div className="debug-tabs" role="tablist" aria-label="Preview category">
        {TABS.map((name, index) => <button key={name} id={`debug-tab-${name}`} role="tab" aria-selected={tab === name} aria-controls={`debug-panel-${name}`} tabIndex={tab === name ? 0 : -1}
          onClick={() => setTab(name)} onKeyDown={(event) => {
            const next = event.key === "ArrowRight" ? (index + 1) % TABS.length : event.key === "ArrowLeft" ? (index + TABS.length - 1) % TABS.length : event.key === "Home" ? 0 : event.key === "End" ? TABS.length - 1 : -1;
            if (next < 0) return;
            event.preventDefault(); setTab(TABS[next]); document.getElementById(`debug-tab-${TABS[next]}`)?.focus();
          }}>{name}</button>)}
      </div>
      <div key={tab} className="debug-body" role="tabpanel" id={`debug-panel-${tab}`} aria-labelledby={`debug-tab-${tab}`} tabIndex={0}>
        <div className="debug-pair">
          <label className="debug-select">World theme
            <select className="field" value={props.theme} onChange={(e) => props.onTheme(e.target.value as ThemeKey)}>
              {["none", ...MUSIC_THEMES].map((theme) => <option key={theme} value={theme}>{theme}</option>)}
            </select>
          </label>
          <label className="debug-select">World seed
            <input className="field" maxLength={6} value={options.code} onChange={(e) => change({ code: e.target.value.replace(/[^a-z0-9]/gi, "").toUpperCase() })} />
          </label>
        </div>
        <div className="debug-checks">
          <label className="debug-check"><input type="checkbox" checked={options.webgl} onChange={(e) => change({ webgl: e.target.checked })} />WebGL 2</label>
          <label className="debug-check"><input type="checkbox" checked={options.reduced} onChange={(e) => change({ reduced: e.target.checked })} />Reduced motion</label>
        </div>
        {tab === "Scenes" ? <SceneControls {...view} /> : null}
        {tab === "World" ? <WorldControls {...view} mood={props.mood} onMood={props.onWorldMood} onEffect={props.onWorldEffect} onClear={props.onClear} /> : null}
        {tab === "Finale" ? <FinaleControls stopCount={props.stopCount} onFinale={props.onFinale} onTheme={props.onTheme} active={props.outro} /> : null}
        {tab === "Stage" ? <>
          <h3 className="director-label">Sample table</h3>
          <div className="debug-grid">{[1, 4, 8, 12].map((n) => <button key={n} className="chip-toggle" aria-pressed={heroes === n} onClick={() => { change({ players: n }); props.onTable({ heroes: n, phase: "choosing" }); }}>{n} {n === 1 ? "hero" : "heroes"}</button>)}
            <button className="chip-toggle" onClick={() => props.onTable({ heroes, phase: "story" })}>Play a round</button>
            <button className="chip-toggle" onClick={() => props.onTable({ heroes: Math.max(4, heroes), phase: "story", split: true })}>Split party</button>
            <button className="chip-toggle" onClick={() => props.onTable({ heroes, phase: "fight" })}>Fight</button>
          </div>
          <h3 className="director-label">Fight connections</h3>
          <div className="debug-grid">
            <button className="chip-toggle" disabled={heroes < 2} onClick={() => props.onTable({ heroes, phase: "fight", connection: "partial" })}>One online</button>
            <button className="chip-toggle" onClick={() => props.onTable({ heroes, phase: "fight", connection: "paused" })}>All offline</button>
            <button className="chip-toggle" onClick={() => props.onTable({ heroes, phase: "fight", connection: "resumed" })}>Rejoin</button>
          </div>
          <p className="debug-note">Preview the same fight with {heroes} {heroes === 1 ? "hero" : "heroes"}. Saved tables stay connected.</p>
          <label className="debug-select">Effect strength <input type="range" min="0.1" max="1" step="0.1" value={strength} onChange={(event) => setStrength(Number(event.target.value))} /></label>
          <h3 className="director-label">On-screen effects</h3>
          <div className="debug-grid">{EFFECT_KINDS.map((kind) => <button key={kind} className="chip-toggle" onClick={() => props.onEffect(kind, strength)}>{kind}</button>)}</div>
          <h3 className="director-label">What happens to someone</h3>
          <div className="debug-grid">
            <button className="chip-toggle" onClick={() => props.onMoment("hit", "The blade cuts deep")}>Hero cut</button>
            <button className="chip-toggle" onClick={() => props.onMoment("hit", "Flames roll over the hero")}>Hero burned</button>
            <button className="chip-toggle" onClick={() => props.onMoment("miss", "The swing goes wide")}>Missed</button>
            <button className="chip-toggle" onClick={() => props.onMoment("heal", "Warmth returns")}>Hero healed</button>
            <button className="chip-toggle" onClick={() => props.onMoment("down", "The hero falls")}>Hero falls</button>
            <button className="chip-toggle" onClick={() => props.onMoment("rise", "The hero stands again")}>Hero rises</button>
          </div>
          <h3 className="director-label">Paired cues</h3>
          <div className="debug-grid">
            <button className="chip-toggle" onClick={() => props.onEffect("shockwave", strength, 1, 0, ["explosion", "debris"])}>Impact</button>
            <button className="chip-toggle" onClick={() => props.onEffect("heal", strength, 1, 0, ["heal"])}>Restoration</button>
            <button className="chip-toggle" onClick={() => props.onEffect("glitch", strength, 3, 700, ["glitch", "radio-static"])}>Signal loss</button>
            <button className="chip-toggle" onClick={() => props.onEffect("spotlight", strength, 1, 0, ["discovery"])}>Discovery</button>
            <button className="chip-toggle" onClick={() => props.onEffect(undefined, strength, 3, 600, ["knock"])}>Three knocks</button>
            <button className="chip-toggle" onClick={props.onBackdrop}>Backdrop fade</button>
          </div>
          <h3 className="director-label">Chronicle and overlays</h3>
          <div className="debug-grid">{(["narration", "dialogue", "playerAction", "system"] as const).map((beat) => <button key={beat} className="chip-toggle" onClick={() => props.onBeat(beat)}>{beat === "playerAction" ? "Player action" : beat}</button>)}
            <button className="chip-toggle" aria-pressed={props.sigil} onClick={props.onSigil}>Oracle sigil</button>
            <button className="chip-toggle" onClick={props.onTome}>Tome</button>
          </div>
        </> : null}
        {tab === "Audio" ? <>
          <label className="debug-select">Score / mood<select className="field" value={props.mood} onChange={(event) => props.onMood(event.target.value)}>{SCORES.map((mood) => <option key={mood}>{mood}</option>)}</select></label>
          <button className="ghost-button" onClick={() => props.onMood(props.mood)}>Play selected score</button>
          <label className="debug-select">Find a sound<input className="field" type="search" value={query} placeholder="Door, spell, footsteps..." onChange={(event) => setQuery(event.target.value)} /></label>
          <p className="debug-note">Recorded cues use an audio file. Synthesized cues use a built-in sound. Missing cues stay silent.</p>
          <p className="debug-note" role="status">{lastCue || "Choose a cue to audition."}</p>
          <h3 className="director-label">One-shot cues ({cues.length})</h3>
          <div className="debug-grid">{cues.map((cue) => <button key={cue} className="chip-toggle debug-cue" onClick={() => { setLastCue(`${cue}: ${sources[cue] || "loading"}`); playSfx(cue); }}><span>{cue}</span><small data-source={sources[cue]}>{sources[cue] || "loading"}</small></button>)}</div>
          {!cues.length ? <p className="debug-note">No matching cues.</p> : null}

          <h3 className="director-label">Environmental loops</h3>
          <label className="debug-select">Acoustics<select className="field" value={acoustic} onChange={(event) => { const next = event.target.value as AmbienceAcoustic; setAcoustic(next); props.onAmbience(sound, [next]); }}>{AMBIENCE_ACOUSTICS.map((item) => <option key={item}>{item}</option>)}</select></label>
          <div className="debug-grid">{AMBIENCE_SOUNDS.filter(matches).map((bed) => <button key={bed} className="chip-toggle debug-cue" onClick={() => { setSound(bed); props.onAmbience(bed, [acoustic]); }}><span>{bed}</span><small>{bed === "none" ? "silence" : !beds ? "loading" : beds[bed]?.length ? "recorded" : "missing"}</small></button>)}</div>
        </> : null}
        {tab === "Dice" ? <>
          <DiceControls onRoll={props.onRoll} />
          <h3 className="director-label">Fate outcomes</h3>
          <div className="debug-grid">{OUTCOMES.map((outcome) => <button key={outcome} className="chip-toggle" onClick={() => props.onDice(outcome)}>{outcome.replaceAll("-", " ")}</button>)}
            <button className="chip-toggle" onClick={() => props.onDice("hard-failure", true)}>NPC roll</button>
          </div>
        </> : null}
      </div>
    </aside>
  );
}
