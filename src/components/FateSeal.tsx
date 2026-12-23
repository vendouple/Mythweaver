"use client";

import { useEffect, useRef, useState } from "react";
import { playSfx } from "@/lib/client/sfx";

/** A player gets this long to throw before the die throws itself. */
const PATIENCE_MS = 8000;
/** How far up a finger must travel to count as a throw. */
const THROW_PX = 56;

/**
 * The player's own die, waiting in their hand. The server has already rolled;
 * swiping up (or tapping) only reveals it, and it never holds up the table.
 */
export default function FateSeal({ reason, color, onThrow }: { reason: string; color: string; onThrow: () => void }) {
  const [lift, setLift] = useState(0);
  const [gone, setGone] = useState(false);
  const start = useRef<number | null>(null);
  const done = useRef(onThrow);
  done.current = onThrow;

  const release = () => {
    if (gone) return;
    setGone(true);
    playSfx("d20-release");
    navigator.vibrate?.(35);
    setTimeout(() => done.current(), 260);
  };
  useEffect(() => {
    const timer = setTimeout(() => done.current(), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className={`fate-seal ${gone ? "is-thrown" : ""}`} role="dialog" aria-label="Throw your die">
      <p className="fate-seal-reason">{reason}</p>
      <button
        type="button"
        className="fate-seal-die"
        style={{ color, transform: gone ? undefined : `translateY(${-lift}px) rotate(${lift * 0.25}deg)`, transition: start.current === null ? undefined : "none" }}
        onPointerDown={(e) => { start.current = e.clientY; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (start.current !== null) setLift(Math.max(-12, Math.min(150, start.current - e.clientY))); }}
        onPointerUp={() => { start.current = null; if (lift > THROW_PX) release(); else setLift(0); }}
        onPointerCancel={() => { start.current = null; setLift(0); }}
        onClick={() => { if (Math.abs(lift) < 6) release(); }}
      >
        <svg viewBox="-52 -52 104 104" aria-hidden>
          <path d="M0-48 42-24V24L0 48-42 24V-24Z" fill="#0b0f1c" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M0-27 24 15H-24ZM0-48V-27M42-24 24 15M42-24 0-27-42-24-24 15M42 24 24 15 0 48-24 15-42 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
        <span>Swipe up to throw</span>
      </button>
      <span className="fate-seal-time" style={{ animationDuration: `${PATIENCE_MS}ms` }} aria-hidden />
    </div>
  );
}
