"use client";

import { useEffect, useState } from "react";
import type { ThemeKey } from "./themeVisuals";

/** The last picture made here, so coming back to a screen does not build the land again. */
let kept: { of: string; url: string } | undefined;

/**
 * A backdrop that costs nothing to keep on screen: the bare stone table, or
 * with a join code one picture of that campaign's country. Made for phones,
 * waiting screens and anything else that should not keep drawing.
 */
export default function StillCountry({ theme = "none", seed, forceWebGL = false }: { theme?: ThemeKey; seed?: string; forceWebGL?: boolean }) {
  const of = seed ? `${theme}/${seed}/${forceWebGL}` : "";
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!seed) return setUrl(undefined);
    if (kept?.of === of) return setUrl(kept.url);
    const ctrl = new AbortController();
    // Building the land takes a moment, so the page itself goes first.
    const timer = setTimeout(async () => {
      try {
        const { pictureCountry } = await import("./forge/still");
        await pictureCountry(theme, seed, { wide: window.innerWidth, tall: window.innerHeight, forceWebGL }, [{ mood: "calm", intensity: 0.5 }], ctrl.signal, (blob) => {
          if (kept) URL.revokeObjectURL(kept.url);
          kept = { of, url: URL.createObjectURL(blob) };
          setUrl(kept.url);
        });
      } catch (error) {
        if (!ctrl.signal.aborted) console.warn("The country's picture is unavailable", error);
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [theme, seed, of, forceWebGL]);
  return (
    <div className="still-country" aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url ? <img key={url} src={url} alt="" /> : null}
    </div>
  );
}
