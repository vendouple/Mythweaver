"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import type { AmbienceMood, AmbienceVisual, StageEffectKind } from "@/lib/campaign/types";
import { createMusicPulse } from "@/lib/client/musicPulse";
import type { Wish } from "./forge/climate";
import type { Scenery } from "./forge/play";
import type { ThemeKey } from "./themeVisuals";

export type AtmosphereHandle = {
  /** One storyteller effect, now. */
  burst(kind: StageEffectKind, strength: number): void;
  /** Ends all running effects. */
  clear(): void;
};

/** How long the old scenery takes to give way to the new, in milliseconds. Matches the fade in globals.css. */
const LEAVE = 1800;

/**
 * The scenery behind a game in progress. Without a painting it is the
 * campaign's own country; over a painting only its weather and light remain.
 * Where no graphics are available nothing is added and the page's own
 * backdrop stays.
 */
const StageWorld = forwardRef<AtmosphereHandle, {
  theme: ThemeKey;
  /** The join code. It shapes the land, so this is the country the die built. */
  seed?: string;
  mood: AmbienceMood;
  intensity: number;
  visuals?: readonly AmbienceVisual[];
  painted: boolean;
  /** Something else is being drawn on top, so take every other frame off. */
  resting?: boolean;
}>(function StageWorld({ theme, seed, mood, intensity, visuals, painted, resting = false }, ref) {
  const hostRef = useRef<HTMLDivElement>(null);
  const scenery = useRef<Scenery>();
  const redraw = useRef<() => void>();
  const wish = useRef<Wish>({ mood, intensity, visuals });
  wish.current = { mood, intensity, visuals };
  const rest = useRef(resting);
  rest.current = resting;
  /** Everything still running, including scenery that is fading out. */
  const running = useRef(new Set<() => void>());

  useImperativeHandle(ref, () => ({
    burst: (kind, strength) => scenery.current?.burst(kind, strength),
    clear: () => scenery.current?.clear(),
  }), []);

  // Declared first, so on the way out nothing waits for a fade that nobody sees.
  useEffect(() => {
    const all = running.current;
    return () => { for (const stop of Array.from(all)) stop(); };
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const mount = document.createElement("div"), ctrl = new AbortController(), pulse = createMusicPulse();
    mount.className = "stage-world";
    if (seed) mount.dataset.seed = seed;
    host.append(mount);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let scene: Scenery | undefined, raf = 0, prev = 0, clock = 0, owed = 0, odd = false, frozen = false;
    const stop = () => {
      running.current.delete(stop);
      cancelAnimationFrame(raf);
      ctrl.abort();
      scene?.dispose();
      if (scenery.current === scene) scenery.current = undefined;
      scene = undefined;
      mount.remove();
    };
    running.current.add(stop);
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      owed += Math.min((now - prev) / 1000, 0.1);
      prev = now;
      odd = !odd;
      if (frozen || (rest.current && odd)) return;
      clock += owed;
      scene?.draw(owed, pulse.read(owed, clock));
      owed = 0;
    };
    const still = () => scene?.draw(0, pulse.read(0, 0));
    const dev = window as Window & { __stageStep?: (seconds: number, dt?: number) => number };
    import("./forge/play")
      .then(({ createGlass, createWorld }) => (painted ? createGlass : createWorld)(mount, theme, reduced, ctrl.signal))
      .then((made) => {
        if (!made) return;
        if (ctrl.signal.aborted) return made.dispose();
        scenery.current = scene = made;
        scene.ask(wish.current);
        mount.dataset.shown = "true";
        // Dev only: move time by hand and hold there, so a throttled tab can be inspected.
        if (process.env.NODE_ENV !== "production") dev.__stageStep = (seconds, dt = 1 / 30) => {
          frozen = true;
          for (let i = Math.round(seconds / dt); i > 0; i--) made.draw(dt, pulse.read(dt, (clock += dt)), i === 1);
          return clock;
        };
        redraw.current = reduced ? still : undefined;
        if (reduced) still();
        else {
          prev = performance.now();
          tick(prev);
        }
      })
      .catch((error) => {
        if (ctrl.signal.aborted) return;
        console.warn("The stage scenery is unavailable", error);
        stop();
      });
    return () => {
      delete dev.__stageStep;
      redraw.current = undefined;
      if (!scene || !host.isConnected) return stop();
      mount.dataset.leaving = "true";
      setTimeout(stop, LEAVE);
    };
  }, [theme, seed, painted]);

  const weather = visuals?.join();
  useEffect(() => {
    scenery.current?.ask(wish.current);
    redraw.current?.();
  }, [mood, intensity, weather]);

  return <div className="stage-worlds" ref={hostRef} aria-hidden />;
});

export default StageWorld;
