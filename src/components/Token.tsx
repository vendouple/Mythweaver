import type { ReactNode } from "react";

/** Somebody's playing piece: a tile off the board with their face or initial on it. Foes stand on a tile turned the other way. */
export default function Token({ name, src, color, foe, children }: { name: string; src?: string; color?: string; foe?: boolean; /** Shown instead of the initial while there is no picture. */ children?: ReactNode }) {
  return (
    <span className={`token ${foe ? "is-foe" : ""}`} style={color ? { ["--seat" as string]: color } : undefined}>
      <span className="token-face" aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src ? <img src={src} alt="" /> : children ?? <b>{name.trim().slice(0, 1).toUpperCase()}</b>}
      </span>
    </span>
  );
}
