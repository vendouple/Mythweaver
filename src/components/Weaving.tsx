"use client";

import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import FateScene from "@/components/three/FateScene";
import { themeVisual, ThemeKey } from "@/components/three/themeVisuals";
import { useThemeSkin } from "@/lib/client/skin";

/** Keep the real progress and join code readable even on a TV without WebGL. */
export default function Weaving({
  title,
  progress,
  complete = false,
  joinCode,
  theme = "none",
  onBuilt
}: {
  title: string;
  /** 0..1, monotonic — from useWeaveProgress. */
  progress: number;
  /** True once the opening is woven: the forge finishes and flares. */
  complete?: boolean;
  joinCode?: string;
  theme?: ThemeKey | string | null;
  /** The die has put the last piece of the world in place. */
  onBuilt?: () => void;
}) {
  const visual = themeVisual(theme);
  useThemeSkin(visual.key);
  const [joinUrl, setJoinUrl] = useState("");

  useEffect(() => {
    if (!joinCode) return;
    setJoinUrl(`${window.location.origin}/?controller=1&code=${joinCode}`);
  }, [joinCode]);

  const percent = complete ? Math.floor(progress * 100) : Math.min(99, Math.floor(progress * 100));

  return (
    <div className="weaving screen" data-music-theme={visual.key}>
      <FateScene mode="weave" progress={progress} theme={visual.key} seed={joinCode} onBuilt={onBuilt} />
      <div className="portal-veil weaving-veil" />
      <div className="weave-caption">
        <span>{visual.copy.kicker}</span>
        <h1>{title}</h1>
        <div role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={`Weaving ${title}`}>
          <i style={{ width: `${percent}%` }} />
        </div>
        <strong>{percent}%</strong>
      </div>

      {joinCode ? (
        <aside className="weaving-summons">
          <span className="summons-label">Join the table</span>
          <div className="weaving-summons-row">
            {joinUrl ? (
              <div className="join-qr small">
                <QRCodeSVG value={joinUrl} size={80} bgColor="#fff5db" fgColor="#0a1326" marginSize={3} level="M" />
              </div>
            ) : null}
            <div className="weaving-summons-code">
              <span className="join-code compact" aria-label={`Join code ${joinCode}`}>
                {joinCode.split("").map((char, index) => (
                  <span key={index} className="join-code-glyph small" style={{ animationDelay: `${index * 0.12}s` }}>{char}</span>
                ))}
              </span>
            </div>
          </div>
        </aside>
      ) : null}
    </div>
  );
}
