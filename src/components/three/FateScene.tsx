"use client";

import { useEffect, useRef } from "react";
import type { FateFrame, Mode, Stage } from "./forge/studio";
import type { ThemeKey } from "./themeVisuals";

/**
 * Starts the 3D stage without blocking the page. Drawing works at once; frames
 * appear when the stage is ready. Where no graphics are available the CSS
 * backdrop simply stays.
 */
export function createFateStage(mount: HTMLElement, theme: ThemeKey, mode: Mode, reduced: boolean, verdict: number | null = null, onBuilt?: () => void) {
  const ctrl = new AbortController();
  let stage: Stage | undefined;
  let last: FateFrame | undefined;
  let clock = 0, failed = false, told = false;
  const tell = () => {
    if (told || !(failed || stage?.finished)) return;
    told = true;
    onBuilt?.();
  };
  // The menu's die carries its lands on its faces. Everywhere else the die builds a country around it.
  const load = (mode === "menu"
    ? import("./forge/menu").then(({ createMenu }) => createMenu(mount, reduced, ctrl.signal))
    : import("./forge/realm").then(({ createRealm }) => createRealm(mount, theme, mode, reduced, ctrl.signal, verdict)))
    .then((made) => {
      stage = made;
      if (stage && last) stage.draw(clock, 0, { ...last, snap: true });
      tell();
    })
    .catch((error) => {
      if (ctrl.signal.aborted) return;
      failed = true;
      console.warn("The 3D stage is unavailable", error);
      mount.replaceChildren();
      mount.dataset.unavailable = "true";
      tell();
    });
  return {
    /** Settles once the world can be seen, or after a few seconds regardless. */
    ready: Promise.race([load, new Promise<void>((done) => setTimeout(done, 8000))]),
    draw(t: number, dt: number, frame: FateFrame, show = true) {
      last = frame;
      clock = t;
      stage?.draw(t, dt, frame, show);
      tell();
    },
    dispose() {
      ctrl.abort();
      stage?.dispose();
      stage = undefined;
    },
  };
}

export default function FateScene({ mode, theme, seed, progress = 1, arrivals = 0, onBuilt }: {
  mode: "menu" | "weave" | "lobby";
  theme: ThemeKey;
  /** Shapes the land: the join code, so every campaign has a country of its own from lobby to ending. */
  seed?: string;
  progress?: number;
  /** Heroes seated in the lobby. */
  arrivals?: number;
  /** The new world stands complete, down to its landmark, or no world can be shown. */
  onBuilt?: () => void;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const latest = useRef({ progress, arrivals, onBuilt });
  latest.current = { progress, arrivals, onBuilt };
  const still = useRef<() => void>();
  // The menu shows every world at once, so its scene never depends on the theme.
  const world = mode === "menu" ? "none" : theme;
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const reduced = !!mount.closest("[data-debug-reduced]") || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stage = createFateStage(mount, world, mode, reduced, null, () => latest.current.onBuilt?.());
    let t = 0, prev = performance.now(), raf = 0, running = false, frozen = false;
    const draw = (now: number) => {
      const dt = reduced || frozen ? 0 : Math.min((now - prev) / 1000, 0.1);
      prev = now;
      if (running) t += dt;
      const { progress: forge, arrivals: seated } = latest.current;
      stage.draw(t, dt, { forge, seated });
      if (!reduced) raf = requestAnimationFrame(draw);
    };
    void stage.ready.then(() => { running = true; });
    // Dev only: move time by hand and hold there, so a throttled tab can be inspected.
    const dev = window as Window & { __fateStep?: (seconds: number, frame?: Partial<typeof latest.current>, dt?: number) => number };
    if (process.env.NODE_ENV !== "production") dev.__fateStep = (seconds, frame, dt = 1 / 30) => {
      frozen = true;
      if (frame) Object.assign(latest.current, frame);
      const { progress: forge, arrivals: seated } = latest.current;
      for (let i = Math.round(seconds / dt); i > 0; i--) stage.draw((t += dt), dt, { forge, seated }, false);
      return t;
    };
    still.current = reduced ? () => draw(0) : undefined;
    draw(prev);
    return () => {
      still.current = undefined;
      cancelAnimationFrame(raf);
      delete dev.__fateStep;
      stage.dispose();
    };
  }, [mode, world]);
  useEffect(() => still.current?.(), [progress, arrivals]);
  return <div className={`fate-scene fate-${mode}`} ref={mountRef} data-seed={seed} aria-hidden />;
}
