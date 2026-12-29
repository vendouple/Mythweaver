"use client";

import { useEffect, useRef, useState, type Ref } from "react";
import { useWeaveProgress } from "@/lib/client/weaveProgress";
import type { AmbienceMood, AmbienceVisual, SceneSetting, DmPhase } from "@/lib/campaign/types";
import { THEME_KEYS, type ThemeKey } from "./three/themeVisuals";
import StageWorld, { type AtmosphereHandle } from "./three/StageWorld";
import StillCountry from "./three/StillCountry";
import FateScene from "./three/FateScene";
import Weaving from "./Weaving";
import HostLobby from "./HostLobby";
import { makePlayers } from "./debugFinales";

export type DebugScene = "still" | "loom" | "scrub" | "forge-lobby" | "gather" | "timing" | "world" | "genres" | "moods";
export type DebugOptions = {
  code: string; players: number; progress: number; slow: boolean; stopAt: number;
  reduced: boolean; webgl: boolean; weather: AmbienceVisual[]; setting: SceneSetting;
  intensity: number; painted: boolean; backdrop: string;
};
export const INITIAL_OPTIONS: DebugOptions = {
  code: "TEST42", players: 4, progress: 0.57, slow: false, stopAt: 0.57,
  reduced: false, webgl: false, weather: [], setting: "outdoors", intensity: 0.7, painted: false, backdrop: "",
};
export const MOODS: AmbienceMood[] = ["calm", "tense", "adrenaline", "battle", "boss", "mystery", "dread", "triumph", "wonder", "somber", "outro"];
const PAINTING = "radial-gradient(ellipse at 62% 34%, #d9b384 0%, #8a6a58 22%, #3f4257 52%, #161a28 100%)";

export function DebugSceneView({ scene, theme, mood, options, loomProgress, stage }: {
  scene: DebugScene; theme: ThemeKey; mood: AmbienceMood; options: DebugOptions;
  loomProgress: number; stage: Ref<AtmosphereHandle>;
}) {
  const { code, players, slow, stopAt, intensity, weather, setting, painted, backdrop } = options;
  if (scene === "still") return <StillCountry theme={theme} seed={code} forceWebGL={options.webgl} />;
  if (scene === "forge-lobby") return <FateScene mode="lobby" theme={theme} seed={code} arrivals={players} />;
  if (scene === "gather") return <HostLobby theme={theme} campaign={{
    id: "preview", title: "The Ashen Crown", joinCode: code, partyLeaderId: "p_0",
    startingStory: "The last ferry waits below the city gates. When the cathedral bell rings a third time, the tide will swallow the road.",
    players: makePlayers(players)
  }} />;
  if (scene === "timing") return <Timing key={`${slow}-${stopAt}`} slow={slow} stopAt={stopAt} />;
  if (scene === "genres" || scene === "moods") return <Sheet theme={theme} mood={mood} options={options} sheet={scene} />;
  if (scene === "world") return <>
    <div className="stage-backdrop" style={painted ? { background: backdrop ? `center / cover no-repeat url(${JSON.stringify(backdrop)})` : PAINTING } : undefined} />
    <StageWorld ref={stage} theme={theme} seed={code} mood={mood} intensity={intensity} visuals={weather} painting={painted ? backdrop || "none" : undefined} setting={setting} />
    <div className="stage-vignette" />
  </>;
  const progress = scene === "scrub" ? options.progress : loomProgress;
  return <Weaving title="The Ashen Crown" progress={progress} complete={progress >= 1} joinCode={code} theme={theme} />;
}

/** Exercise the very same progress curve as a live opening, without a provider. */
function Timing({ slow, stopAt }: { slow: boolean; stopAt: number }) {
  const [phase, setPhase] = useState<DmPhase>();
  const [status, setStatus] = useState<string>();
  const [complete, setComplete] = useState(false);
  const start = useRef(0);
  const [sent, setSent] = useState<number>();
  const [settled, setSettled] = useState<number>();
  const { progress } = useWeaveProgress(true, phase, status, complete);

  useEffect(() => {
    if (complete) return;
    start.current = performance.now();
    let timer: number, n = 0;
    const tick = () => {
      setStatus(`Signal ${++n}`);
      if (n === 2) setPhase("world");
      if (n === 5) setPhase("scene");
      if (n === 9) setPhase("image");
      timer = window.setTimeout(tick, slow || n < 5 ? 900 : 220);
    };
    timer = window.setTimeout(tick, 900);
    return () => window.clearTimeout(timer);
  }, [slow, complete]);
  useEffect(() => {
    if (!complete && progress >= stopAt) {
      setSent((performance.now() - start.current) / 1000);
      setComplete(true);
    }
    if (complete && progress === 1 && settled === undefined) setSettled((performance.now() - start.current) / 1000);
  }, [progress, stopAt, complete, settled]);

  return <div className="debug-timing">
    <p>Opening progress · {slow ? "Slow" : "Variable"} storyteller</p>
    <strong>{(progress * 100).toFixed(1)}%</strong>
    <progress value={progress} max={1} aria-label="Opening progress" />
    {sent == null ? <p>{phase || "Waiting"} · {status || "First signal pending"} · Send completion at {Math.round(stopAt * 100)}%</p>
      : <p>Completion sent at {sent.toFixed(2)}s {settled == null ? "· Finishing…" : `· Settled at ${settled.toFixed(2)}s · Took ${(settled - sent).toFixed(2)}s`}</p>}
  </div>;
}

function Sheet({ theme, mood, options, sheet }: {
  theme: ThemeKey; mood: AmbienceMood; options: DebugOptions; sheet: "genres" | "moods";
}) {
  const { intensity, weather, code, webgl } = options;
  const [shots, setShots] = useState<Record<string, string>>({});
  const [error, setError] = useState(false);
  const names = sheet === "genres" ? THEME_KEYS : MOODS;
  useEffect(() => {
    const ctrl = new AbortController(), urls: string[] = [];
    setShots({});
    setError(false);
    const add = (name: string) => (blob: Blob) => {
      if (ctrl.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      urls.push(url);
      setShots((all) => ({ ...all, [name]: url }));
    };
    void (async () => {
      const { pictureCountry } = await import("./three/forge/still"), size = { wide: 960, tall: 540, forceWebGL: webgl };
      if (sheet === "genres") {
        for (const key of THEME_KEYS) {
          if (ctrl.signal.aborted) return;
          await pictureCountry(key, code, size, [{ mood, intensity, visuals: weather }], ctrl.signal, add(key));
        }
      } else {
        await pictureCountry(theme, code, size, MOODS.map((m) => ({ mood: m, intensity, visuals: weather })), ctrl.signal, (blob, n) => add(MOODS[n])(blob));
      }
      if (!ctrl.signal.aborted && urls.length < (sheet === "genres" ? THEME_KEYS : MOODS).length) setError(true);
    })().catch(() => { if (!ctrl.signal.aborted) setError(true); });
    return () => {
      ctrl.abort();
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [theme, mood, intensity, weather, code, webgl, sheet]);

  return <div className="debug-sheet" data-done={Object.keys(shots).length === names.length || undefined}>
    {error ? <p role="alert">Some pictures could not be drawn. Try WebGL 2.</p> : null}
    {names.map((name) => <figure key={name}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {shots[name] ? <img src={shots[name]} alt="" /> : null}
      <figcaption>{name}{!shots[name] && !error ? "…" : ""}</figcaption>
    </figure>)}
  </div>;
}
