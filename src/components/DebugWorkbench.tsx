"use client";

import { useEffect, useRef, type ReactNode } from "react";
import Icon from "./Icon";
import MusicWidget from "./MusicWidget";
import type { DebugOptions } from "./DebugScenes";

/** Keep the TV and all its fixed-position overlays inside their own viewport. */
export default function DebugWorkbench({ options, preview, controls, tome, open, onExit, onStop, onReset, onToggle, onTome }: {
  options: DebugOptions; preview: ReactNode; controls: ReactNode; tome?: ReactNode; open: boolean;
  onExit: () => void; onStop: () => void; onReset: () => void; onToggle: () => void; onTome: () => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = viewport.current;
    if (!node) return;
    const fit = () => {
      const scale = Math.max(0.05, Math.min(1, node.clientWidth / 1040, node.clientHeight / 600));
      node.style.setProperty("--preview-scale", String(scale));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const expanded = open || !!tome;
  return (
    <div className={`debug-workbench${expanded ? " expanded" : ""}`}>
      <header className="debug-toolbar">
        <button className="icon-button" onClick={onExit} aria-label="Back to title screen" title="Back to title screen"><Icon name="back" /></button>
        <h1>Debug</h1>
        <span className="debug-tag">Preview only</span>
        <div className="debug-actions">
          <button className="tool-chip" onClick={onStop} title="Stop preview (Esc)">Stop<span> preview</span></button>
          <button className="tool-chip" onClick={onReset}>Reset<span> all</span></button>
          <button className="tool-chip" aria-expanded={!!tome} aria-controls={tome ? "tome" : undefined} onClick={onTome} title="Tome (T)"><Icon name="book" />Tome</button>
          <button className="tool-chip" aria-expanded={open && !tome} aria-controls="debug-controls" onClick={onToggle} title="Toggle controls (D)"><Icon name="grid" />{open && !tome ? "Hide" : "Controls"}</button>
          <MusicWidget />
        </div>
      </header>
      <div className="debug-viewport" ref={viewport} aria-label="TV preview">
        <div className="debug-screen" key={`${options.reduced}-${options.webgl}`}
          data-debug-reduced={options.reduced || undefined} data-debug-webgl={options.webgl || undefined}>
          {preview}
        </div>
      </div>
      <div className="debug-shelf" hidden={!expanded}>
        <div className="debug-controls" id="debug-controls" hidden={!!tome || !open}>{controls}</div>
        {tome}
      </div>
    </div>
  );
}
