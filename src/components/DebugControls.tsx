"use client";

import { useEffect, useRef, useState } from "react";
import { api, type CampaignSummary } from "@/lib/client/api";
import { AMBIENCE_VISUALS, EFFECT_KINDS } from "@/lib/campaign/stageCatalog";
import { SETTINGS } from "@/lib/campaign/setting";
import { ENDINGS, sampleFinale, type DebugFinale } from "./debugFinales";
import { MOODS, type DebugOptions, type DebugScene } from "./DebugScenes";
import type { DiceRollData } from "./three/DiceTheater";
import type { EndingKind, StageEffectKind } from "@/lib/campaign/types";
import { themeVisual, type ThemeKey } from "./three/themeVisuals";

type ViewProps = { options: DebugOptions; change: (settings: Partial<DebugOptions>) => void; scene: DebugScene | null; onScene: (scene: DebugScene) => void };

export function SceneControls({ options, change, scene, onScene }: ViewProps) {
  return <>
    <h3 className="director-label">Before the story</h3>
    <div className="debug-grid">
      <button className="chip-toggle" aria-pressed={scene === "gather"} onClick={() => onScene("gather")}>Party lobby</button>
      <button className="chip-toggle" aria-pressed={scene === "forge-lobby"} onClick={() => onScene("forge-lobby")}>Bare lobby</button>
      <button className="chip-toggle" aria-pressed={scene === "still"} onClick={() => onScene("still")}>Still picture</button>
    </div>
    <label className="debug-range">Lobby heroes <input type="range" min={0} max={12} value={options.players} onChange={(e) => change({ players: +e.target.value })} /><output>{options.players}</output></label>
    <h3 className="director-label">Worldforge intro</h3>
    <div className="debug-grid two">
      <button className="chip-toggle" aria-pressed={scene === "loom"} onClick={() => onScene("loom")}>Play intro</button>
      <button className="chip-toggle" aria-pressed={scene === "scrub"} onClick={() => onScene("scrub")}>Hold frame</button>
    </div>
    <label className="debug-range">Progress <input type="range" min={0} max={100} value={Math.round(options.progress * 100)}
      onChange={(e) => { change({ progress: +e.target.value / 100 }); if (scene !== "scrub") onScene("scrub"); }} /><output>{Math.round(options.progress * 100)}%</output></label>
    <h3 className="director-label">Storyteller timing</h3>
    <p className="debug-note">Simulate the server finishing while the opening bar is still moving.</p>
    <label className="debug-range">Finish at <input type="range" min={5} max={95} value={Math.round(options.stopAt * 100)} onChange={(e) => change({ stopAt: +e.target.value / 100 })} />
      <output>{Math.round(options.stopAt * 100)}%</output></label>
    <label className="debug-check"><input type="checkbox" checked={options.slow} onChange={(e) => change({ slow: e.target.checked })} />Slow storyteller</label>
    <button className="ghost-button" onClick={() => onScene("timing")}>{scene === "timing" ? "Restart timing test" : "Run timing test"}</button>
  </>;
}

export function WorldControls({ options, change, scene, onScene, mood, onMood, onEffect, onClear }: ViewProps & {
  mood: string; onMood: (mood: string) => void; onEffect: (kind: StageEffectKind, strength: number) => void; onClear: () => void;
}) {
  const { intensity, setting, weather, painted, backdrop } = options;
  const [url, setUrl] = useState(backdrop);
  const activate = (patch: Partial<DebugOptions>) => {
    change(patch);
    if (scene !== "world" && scene !== "genres" && scene !== "moods") onScene("world");
  };
  const valid = !url || /^(?:https?:\/\/|\/(?!\/))/i.test(url);
  return <>
    <h3 className="director-label">Landscape</h3>
    <div className="debug-grid">
      <button className="chip-toggle" aria-pressed={scene === "world"} onClick={() => onScene("world")}>View world</button>
      <button className="chip-toggle" aria-pressed={scene === "moods"} onClick={() => onScene("moods")}>All moods</button>
      <button className="chip-toggle" aria-pressed={scene === "genres"} onClick={() => onScene("genres")}>All themes</button>
    </div>
    <div className="debug-pair">
      <label className="debug-select">Mood<select className="field" value={mood.startsWith("outro-") ? "outro" : mood} onChange={(e) => { activate({}); onMood(e.target.value); }}>
        {MOODS.map((item) => <option key={item}>{item}</option>)}
      </select></label>
      <label className="debug-select">Setting<select className="field" value={setting} onChange={(e) => { change({ setting: e.target.value as DebugOptions["setting"] }); if (scene !== "world") onScene("world"); }}>
        {SETTINGS.map((item) => <option key={item}>{item}</option>)}
      </select></label>
    </div>
    <label className="debug-range">Intensity<input type="range" min={0} max={100} step={5} value={Math.round(intensity * 100)} onChange={(e) => activate({ intensity: +e.target.value / 100 })} /><output>{Math.round(intensity * 100)}%</output></label>
    <label className="debug-check"><input type="checkbox" checked={painted} onChange={(e) => { change({ painted: e.target.checked }); if (scene !== "world") onScene("world"); }} />Painted backdrop</label>
    {painted ? <form onSubmit={(e) => { e.preventDefault(); if (valid) { change({ backdrop: url }); if (scene !== "world") onScene("world"); } }}>
      <label className="debug-select">Backdrop URL<input className="field" placeholder="Leave blank for sample" value={url} onChange={(e) => setUrl(e.target.value.trim())} /></label>
      {valid ? null : <p className="form-error">Use a web address or a path starting with /.</p>}
      <button className="ghost-button" disabled={!valid}>Apply backdrop</button>
    </form> : null}
    <h3 className="director-label">Weather</h3>
    <div className="debug-grid">
      {AMBIENCE_VISUALS.filter((v) => v !== "none").map((v) => <button className="chip-toggle" key={v} aria-pressed={weather.includes(v)}
        onClick={() => activate({ weather: weather.includes(v) ? weather.filter((x) => x !== v) : [...weather, v] })}>{v}</button>)}
      <button className="chip-toggle" onClick={() => activate({ weather: [] })}>Clear sky</button>
    </div>
    <h3 className="director-label">Effect bursts</h3>
    <div className="debug-grid">
      {EFFECT_KINDS.map((kind) => <button key={kind} className="chip-toggle" onClick={() => onEffect(kind, 1)}>{kind}</button>)}
      <button className="chip-toggle" onClick={onClear}>Stop effects</button>
    </div>
  </>;
}

export function DiceControls({ onRoll }: { onRoll: (roll: DiceRollData, compact: boolean, repeat: boolean) => void }) {
  const [notation, setNotation] = useState("2d6");
  const [values, setValues] = useState("3, 5");
  const [mode, setMode] = useState<NonNullable<DiceRollData["d20Mode"]>>("normal");
  const [npc, setNpc] = useState(false);
  const [compact, setCompact] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [modifier, setModifier] = useState(3);
  const match = /^([1-5]?)d(4|6|8|10|12|20|100|1000)$/i.exec(notation.trim());
  const sides = Number(match?.[2]), dual = mode !== "normal";
  const count = dual ? 2 : Number(match?.[1] || 1);
  const rolls = values.split(",").map(Number);
  const error = !match || count > (sides > 100 ? 1 : sides > 20 ? 2 : 5) ? "Use up to five dice, two d100s or one d1000."
    : dual && (sides !== 20 || Number(match[1] || 1) !== 1) ? "Use 1d20 with two results for advantage or disadvantage."
    : rolls.length !== count || rolls.some((n) => !Number.isInteger(n) || n < 1 || n > sides) ? `Enter ${count} ${count === 1 ? "result" : "results"} from 1 to ${sides}.` : "";
  const total = (mode === "advantage" ? Math.max(...rolls) : mode === "disadvantage" ? Math.min(...rolls) : rolls.reduce((a, b) => a + b, 0)) + modifier;
  return <form onSubmit={(event) => {
    event.preventDefault();
    if (error) return;
    onRoll({ id: `roll-${Date.now()}`, notation: notation.trim() + (modifier ? (modifier > 0 ? "+" : "") + modifier : ""),
      rolls, modifier, total, dc: 14, d20Mode: dual ? mode : undefined, outcome: total >= 14 ? "success" : "failure",
      speaker: npc ? "The Adversary" : "Vess Aldemar", reason: "Leaps for the ferry rail", isNpc: npc }, compact, repeat);
  }}>
    <h3 className="director-label">Custom roll</h3>
    <div className="debug-pair">
      <label className="debug-select">Dice<input className="field" value={notation} onChange={(e) => setNotation(e.target.value)} maxLength={8} /></label>
      <label className="debug-select">Modifier<input className="field" type="number" min={-99} max={99} value={modifier} onChange={(e) => setModifier(+e.target.value)} /></label>
    </div>
    <label className="debug-select">Results, separated by commas<input className="field" value={values} onChange={(e) => setValues(e.target.value)} maxLength={36} /></label>
    <label className="debug-select">Roll mode<select className="field" value={mode} onChange={(e) => {
      const next = e.target.value as typeof mode;
      if (next !== "normal" && !dual) { setNotation("1d20"); setValues("8, 17"); }
      else if (next === "normal" && dual) setValues(values.split(",")[0]);
      setMode(next);
    }}>{["normal", "advantage", "disadvantage"].map((item) => <option key={item}>{item}</option>)}</select></label>
    <div className="debug-checks">
      <label className="debug-check"><input type="checkbox" checked={npc} onChange={(e) => setNpc(e.target.checked)} />NPC</label>
      <label className="debug-check"><input type="checkbox" checked={compact} onChange={(e) => setCompact(e.target.checked)} />Compact</label>
      <label className="debug-check"><input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />Loop</label>
    </div>
    {error ? <p role="status" className="debug-note">{error}</p> : null}
    <button className="ghost-button" disabled={!!error}>{error ? "Roll dice" : `Roll dice · ${total} vs DC 14`}</button>
  </form>;
}

export function FinaleControls({ onFinale, onTheme, active, stopCount }: {
  stopCount: number;
  onFinale: (ending: DebugFinale) => void; onTheme: (theme: ThemeKey) => void; active?: EndingKind;
}) {
  const [count, setCount] = useState(4);
  const [long, setLong] = useState(false);
  const [bare, setBare] = useState(false);
  const [completed, setCompleted] = useState<CampaignSummary[]>();
  const [status, setStatus] = useState("");
  const request = useRef<AbortController>();
  useEffect(() => {
    setStatus("");
    return () => { request.current?.abort(); request.current = undefined; };
  }, [stopCount]);
  const load = async (id?: string) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    const timer = window.setTimeout(() => controller.abort(), 10000);
    setStatus("Loading…");
    try {
      if (!id) {
        const data = await api.listCampaigns(controller.signal);
        if (request.current !== controller) return;
        const sagas = data.campaigns.filter((saga) => saga.status === "completed" && saga.endingKind);
        setCompleted(sagas);
        setStatus(sagas.length ? "" : "No saved endings yet.");
      } else {
        const { campaign } = await api.getCampaign(id, false, undefined, undefined, undefined, controller.signal);
        if (request.current !== controller) return;
        if (!campaign.ending || campaign.status !== "completed") { setStatus("This ending is no longer available."); return; }
        onTheme(themeVisual(campaign.musicTheme).key);
        onFinale({ title: campaign.title, players: campaign.players, displayEvents: campaign.displayEvents, ending: campaign.ending });
        setStatus("");
      }
    } catch {
      if (request.current === controller) setStatus("Could not read the archive. Try again.");
    } finally { window.clearTimeout(timer); }
  };
  return <>
    <label className="debug-range">Cast size<input type="range" min={0} max={12} value={count} onChange={(e) => setCount(+e.target.value)} /><output>{count}</output></label>
    <div className="debug-checks">
      <label className="debug-check"><input type="checkbox" checked={long} onChange={(e) => setLong(e.target.checked)} />Long text</label>
      <label className="debug-check"><input type="checkbox" checked={bare} onChange={(e) => setBare(e.target.checked)} />Minimal details</label>
    </div>
    <h3 className="director-label">Play a finale</h3>
    <div className="debug-grid two">{ENDINGS.map((kind) => <button key={kind} className="chip-toggle" aria-pressed={active === kind}
      onClick={() => { request.current?.abort(); request.current = undefined; setStatus(""); onFinale(sampleFinale(kind, count, long, bare)); }}>{kind}</button>)}</div>
    <p className="debug-note">Click the scene to advance. Use ← and → to step through the credits, Home to restart and End to finish.</p>
    <h3 className="director-label">Saved endings</h3>
    <button className="ghost-button" onClick={() => void load()}>{completed ? "Refresh list" : "Browse completed sagas"}</button>
    {status ? <p className="debug-note" role="status">{status}</p> : null}
    {completed?.map((saga) => <button className="chip-toggle debug-saga" key={saga.id} onClick={() => void load(saga.id)}>{saga.title} · {saga.endingKind}</button>)}
  </>;
}
