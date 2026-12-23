"use client";

// Dev-only: the scenery behind a game in progress, for every genre, mood and kind of weather.
//   /envtest?theme=pirate&mood=boss&intensity=0.8&weather=rain,lightning
//   …&code=ABC123          another campaign's country
//   …&painted=1            weather and light only, over a stand-in painting
//   …&backdrop=<image url> the same over a real one
//   …&sheet=moods          one picture per mood of this genre
//   …&sheet=genres         one picture per genre in this mood
//   …&clean=1              without the buttons
//   …&webgl=1              the WebGL 2 fallback
//   …&raf=timer            keeps a hidden tab moving
// Not linked from anywhere.

import { useEffect, useRef, useState } from "react";
import StageWorld, { type AtmosphereHandle } from "@/components/three/StageWorld";
import { THEME_KEYS, type ThemeKey } from "@/components/three/themeVisuals";
import { bgmResume, bgmSetContext, bgmSetTheme, bgmStop } from "@/lib/client/audio";
import { SETTINGS } from "@/lib/campaign/setting";
import type { AmbienceMood, AmbienceVisual, SceneSetting } from "@/lib/campaign/types";
import { AMBIENCE_VISUALS, EFFECT_KINDS } from "@/lib/campaign/stageCatalog";

// Patched before any scene starts its loop.
if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("raf") === "timer") {
  window.requestAnimationFrame = (cb) => window.setTimeout(() => cb(performance.now()), 16) as unknown as number;
  window.cancelAnimationFrame = (id) => window.clearTimeout(id);
}

const EVERY_MOOD: Record<AmbienceMood, true> = { calm: true, tense: true, adrenaline: true, battle: true, boss: true, mystery: true, dread: true, triumph: true, wonder: true, somber: true, outro: true };
const MOODS = Object.keys(EVERY_MOOD) as AmbienceMood[];
const WEATHERS = AMBIENCE_VISUALS.filter((v) => v !== "none");
const PAINTING = "radial-gradient(ellipse at 62% 34%, #d9b384 0%, #8a6a58 22%, #3f4257 52%, #161a28 100%)";

type View = { theme: ThemeKey; mood: AmbienceMood; intensity: number; weather: AmbienceVisual[]; code: string; setting: SceneSetting; painted: boolean; backdrop: string | null; sheet: string | null; clean: boolean };

export default function EnvTest() {
  const [view, setView] = useState<View>();
  const [playing, setPlaying] = useState(false);
  const stage = useRef<AtmosphereHandle>(null);
  const change = (part: Partial<View>) => setView((now) => now && { ...now, ...part });

  useEffect(() => {
    const q = new URLSearchParams(window.location.search), backdrop = q.get("backdrop");
    const pick = <T extends string>(list: readonly T[], name: string, fallback: T) => list.find((item) => item === q.get(name)) ?? fallback;
    setView({
      theme: pick(THEME_KEYS, "theme", "fantasy"), mood: pick(MOODS, "mood", "calm"), intensity: Number(q.get("intensity") ?? 0.7),
      weather: WEATHERS.filter((v) => q.get("weather")?.split(",").includes(v)), code: q.get("code") ?? "TEST42", setting: pick(SETTINGS, "setting", "outdoors"),
      painted: q.get("painted") === "1" || !!backdrop, backdrop, sheet: q.get("sheet"), clean: q.get("clean") === "1",
    });
    return () => bgmStop();
  }, []);

  const theme = view?.theme, mood = view?.mood;
  useEffect(() => {
    if (!playing || !theme || !mood) return;
    bgmSetTheme(theme === "none" ? null : theme);
    bgmSetContext(mood);
  }, [playing, theme, mood]);

  if (!view) return null;
  if (view.sheet) return <Sheet {...view} />;
  const chip = (label: string, on: boolean, click: () => void) => <button key={label} className={`chip-toggle tiny ${on ? "selected" : ""}`} onClick={click}>{label}</button>;
  const row = { display: "flex", gap: 6, flexWrap: "wrap" } as const;
  return (
    <main className="screen stage">
      <div className="stage-backdrop" style={view.painted ? { background: view.backdrop ? `center / cover no-repeat url("${view.backdrop}")` : PAINTING } : undefined} />
      <StageWorld ref={stage} theme={view.theme} seed={view.code} mood={view.mood} intensity={view.intensity} visuals={view.weather} painting={view.painted ? view.backdrop ?? "none" : undefined} setting={view.setting} />
      <div className="stage-vignette" />
      {view.clean ? null : (
        <>
          <div style={{ ...row, position: "absolute", top: 12, left: 12, right: 12, zIndex: 8 }}>
            {THEME_KEYS.map((key) => chip(key, key === view.theme, () => change({ theme: key })))}
          </div>
          <div style={{ position: "absolute", bottom: 12, left: 12, right: 12, zIndex: 8, display: "grid", gap: 6 }}>
            <div style={row}>{EFFECT_KINDS.map((kind) => chip(kind, false, () => stage.current?.burst(kind, { strength: 1, x: 0.25 })))}{chip("stop effects", false, () => stage.current?.clear())}</div>
            <div style={row}>{WEATHERS.map((v) => chip(v, view.weather.includes(v), () => change({ weather: view.weather.includes(v) ? view.weather.filter((x) => x !== v) : [...view.weather, v] })))}</div>
            <div style={row}>{SETTINGS.map((s) => chip(s, s === view.setting, () => change({ setting: s })))}</div>
            <div style={row}>
              {MOODS.map((m) => chip(m, m === view.mood, () => change({ mood: m })))}
              <input type="range" min={0} max={1} step={0.05} value={view.intensity} aria-label="Intensity" onChange={(event) => change({ intensity: Number(event.target.value) })} />
              {chip("painted", view.painted, () => change({ painted: !view.painted }))}
              {chip(playing ? "music on" : "play music", playing, () => { setPlaying(true); bgmResume(); })}
            </div>
          </div>
        </>
      )}
    </main>
  );
}

/** Still pictures side by side, to compare moods or genres at a glance. */
function Sheet({ theme, mood, intensity, weather, code, sheet }: View) {
  const [shots, setShots] = useState<Record<string, string>>({});
  const names: string[] = sheet === "genres" ? [...THEME_KEYS] : MOODS;
  useEffect(() => {
    const ctrl = new AbortController(), urls: string[] = [];
    const add = (name: string) => (blob: Blob) => {
      const url = URL.createObjectURL(blob);
      urls.push(url);
      setShots((all) => ({ ...all, [name]: url }));
    };
    void (async () => {
      const { pictureCountry } = await import("@/components/three/forge/still"), size = { wide: 960, tall: 540 };
      if (sheet === "genres") {
        for (const key of THEME_KEYS) if (!ctrl.signal.aborted) await pictureCountry(key, code, size, [{ mood, intensity, visuals: weather }], ctrl.signal, add(key));
      } else await pictureCountry(theme, code, size, MOODS.map((m) => ({ mood: m, intensity, visuals: weather })), ctrl.signal, (blob, n) => add(MOODS[n])(blob));
    })();
    return () => {
      ctrl.abort();
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [theme, mood, intensity, weather, code, sheet]);
  return (
    <main data-done={Object.keys(shots).length === names.length || undefined} style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 4, padding: 4, background: "#000" }}>
      {names.map((name) => (
        <figure key={name} style={{ position: "relative", margin: 0, aspectRatio: "16 / 9", background: "#111" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {shots[name] ? <img src={shots[name]} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /> : null}
          <figcaption style={{ position: "absolute", left: 8, bottom: 6, font: "600 14px sans-serif", color: "#fff", textShadow: "0 1px 4px #000" }}>{name}</figcaption>
        </figure>
      ))}
    </main>
  );
}
