import { silentPulse } from "@/lib/client/musicPulse";
import type { ThemeKey } from "../themeVisuals";
import type { Wish } from "./climate";
import { createWorld } from "./play";

/**
 * Pictures of a country instead of a running scene, for screens that should
 * stay cool. The land is built, painted once per wish and let go again.
 */
export async function pictureCountry(theme: ThemeKey, seed: string, size: { wide: number; tall: number; forceWebGL?: boolean }, wishes: Wish[], signal: AbortSignal, each: (blob: Blob, n: number) => void) {
  const mount = document.createElement("div");
  Object.assign(mount.style, { position: "fixed", left: "-200vw", top: "0", width: `${size.wide}px`, height: `${size.tall}px`, pointerEvents: "none" });
  mount.dataset.seed = seed;
  if (size.forceWebGL) mount.dataset.debugWebgl = "";
  document.body.append(mount);
  try {
    const world = await createWorld(mount, theme, true, signal);
    if (!world) return;
    try {
      const quiet = silentPulse();
      for (let n = 0; n < wishes.length && !signal.aborted; n++) {
        world.ask(wishes[n]);
        world.draw(0, quiet, false);
        const blob = await world.picture();
        if (blob && !signal.aborted) each(blob, n);
      }
    } finally { world.dispose(); }
  } finally {
    mount.remove();
  }
}
