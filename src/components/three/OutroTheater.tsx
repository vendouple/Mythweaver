"use client";

import Icon from "../Icon";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CampaignEnding, DisplayEvent, Player } from "@/lib/campaign/types";
import { accentColor } from "@/lib/client/api";
import { creditCast, scoreCredits, verdicts } from "@/lib/client/credits";
import { createFateStage } from "./FateScene";
import { smooth } from "./forge/util";
import { themeVisual, type ThemeKey } from "./themeVisuals";

type Credit = ReturnType<typeof creditCast>[number];

function Portrait({ hero }: { hero: Credit }) {
  return <div className="loom-face" aria-hidden>{hero.name.trim().charAt(0).toUpperCase()}</div>;
}

function Constellation({ cast, active }: { cast: Credit[]; active?: number }) {
  const stars = cast.map(({ player }, i) => ({
    x: cast.length > 1 ? 16 + i * 268 / (cast.length - 1) : 150,
    y: 18 + Math.sin(i * 2.15 + .2) * 10,
    color: accentColor(player.color)
  }));
  return (
    <svg className="loom-stars" viewBox="0 0 300 38" aria-hidden>
      <polyline points={stars.map(p => p.x + "," + p.y).join(" ")} fill="none" stroke="#ffdb937d" strokeWidth=".75" />
      {stars.map((p, i) => (
        <g key={i} transform={`translate(${p.x} ${p.y}) scale(${active === i ? 1.45 : .85})`} opacity={active == null || active === i ? 1 : .6}>
          <path d="M0 -9 2 -2 8 0 2 2 0 9-2 2-8 0-2-2Z" fill={p.color} />
          <circle r="1.9" fill="white" />
        </g>
      ))}
    </svg>
  );
}

const NO_EVENTS: DisplayEvent[] = [];

export default function OutroTheater({ ending, players, campaignTitle, theme, seed, onExit, events = NO_EVENTS }: {
  ending: CampaignEnding;
  players: Player[];
  campaignTitle: string;
  theme?: ThemeKey | string | null;
  /** The join code, so the story ends in the country that was made for it. */
  seed?: string;
  events?: DisplayEvent[];
  onExit?: () => void;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const band = useRef<HTMLDivElement>(null);
  const seek = useRef<(index: number) => void>();
  const [position, setPosition] = useState(0);
  const world = themeVisual(theme).key;
  const kind = ending.kind;
  const verdict = verdicts[kind];
  const cast = useMemo(() => creditCast(players, ending, events), [players, ending, events]);
  const beats = useMemo(() => scoreCredits(ending, cast), [ending, cast]);
  const beat = beats[Math.min(position, beats.length - 1)];
  const { id, index } = beat;
  const hold = id === "hold";
  const hero = cast[index];
  const seat = accentColor(hero?.player.color);
  const stats = ending.stats?.slice(0, 6);
  const aside = ["epilogue", "chronicle", "cast", "ledger", "legacy"].includes(id);

  // The poller delivers fresh arrays every few seconds. Keep a single
  // running clock and GL context for the entire performance, including
  // late roster updates and seeking backwards through individual heroes.
  const timeline = useRef({ beats, cast });
  timeline.current = { beats, cast };

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const reduced = !!mount.closest("[data-debug-reduced]") || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stage = createFateStage(mount, world, "ending", reduced, verdicts[kind].face);
    let frame = 0, timer = 0, elapsed = 0, cursor = -1, ready = false;
    let prev = performance.now();
    const still = reduced;
    // The die is thrown in the opening shot, so the clock waits for the stage.
    void stage.ready.then(() => { ready = true; });
    function paint(time: number, dt: number, snap = false) {
      const { beats: score, cast: party } = timeline.current;
      const next = score.findIndex(b => time < b.start + b.seconds);
      const current = score[next];
      if (next !== cursor) {
        cursor = next;
        setPosition(next);
      }
      const roll = score[2].start;
      const finish = score[score.length - 2].start;
      const p = still ? 1 : smooth(0, current.seconds, time - current.start);
      const afterRoll = time >= roll;
      const reveal = current.id === "strike" ? 0 : current.id === "loom" ? smooth(0, .72, p) : 1;
      const verdictLight = afterRoll ? (still ? 1 : smooth(roll, roll + .8, time)) : 0;
      const end = still ? +(time >= finish) : smooth(finish + .35, finish + 5.9, time);
      // Give the last transformation an unobstructed shot. Skipping
      // directly to the hold always displays the final line immediately.
      const showNames = current.id === "fin" && !still ? smooth(finish+3.55,finish+4.76,time) : 1;
      if (band.current) band.current.style.opacity=String(showNames);
      const read = time >= score[4].start && time < finish;
      const shift = still ? +read : smooth(score[4].start, score[4].start + .95, time) * (1 - smooth(finish, finish + 1, time));
      const ruin = verdictLight * .13 + end * .87;
      const sceneTime = kind === "draw" ? Math.min(time, finish+4.8) : time;
      stage.draw(still ? 0 : sceneTime, dt, {
        forge: reveal, snap,
        aside: shift,
        seat: current.id === "cast" ? accentColor(party[current.index]?.player.color) : undefined,
        pulse: Math.sin(Math.PI * verdictLight) * .85 + Math.sin(Math.PI * end) * .6,
        dawn: kind === "victory" || kind === "bittersweet" ? .18 * verdictLight + .82 * end : 0,
        fall: kind === "defeat" || kind === "bittersweet" ? ruin : 0,
        divided: kind === "bittersweet",
        escape: kind === "escape" ? end : 0,
        frost: kind === "draw" ? .55 * verdictLight + .45 * end : 0,
        rift: kind === "cliffhanger" ? .14 * verdictLight + .86 * end : 0
      });
    }
    function go(target: number) {
      const score = timeline.current.beats;
      const selected = score[Math.max(0, Math.min(target, score.length - 1))];
      clearTimeout(timer);
      elapsed = selected.start;
      prev = performance.now();
      paint(elapsed, 0, true);
      if (still && Number.isFinite(selected.seconds)) {
        timer = window.setTimeout(() => go(cursor + 1), selected.seconds * 1000);
      }
    }
    function tick(now: number) {
      const dt = Math.max(0, Math.min(.2, (now - prev) / 1000));
      prev = now;
      if (ready) elapsed += dt;
      paint(elapsed, dt);
      frame = requestAnimationFrame(tick);
    }
    seek.current = go;
    go(0);
    if (!still) frame = requestAnimationFrame(tick);
    const dev = window as Window & { __loomTick?: (t: number) => number };
    if (process.env.NODE_ENV !== "production") dev.__loomTick = t => {
      elapsed = Math.max(0, t);
      paint(elapsed, 0, true);
      // When the last transformation begins.
      return timeline.current.beats[timeline.current.beats.length - 2].start;
    };
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable], .tome, .debug-menu, .music-widget")) return;
      const key = event.key;
      if ((key === " " || key === "Enter") && event.target instanceof HTMLButtonElement) return;
      if (key === " " || key === "Enter" || key === "ArrowRight") go(cursor + 1);
      else if (key === "Backspace" || key === "ArrowLeft") go(cursor - 1);
      else if (key === "Home") go(0);
      else if (key === "End" || key === "Escape") go(Infinity);
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      delete dev.__loomTick;
      seek.current = undefined;
      stage.dispose();
    };
  }, [world, kind]);

  const finale = hold || id === "fin";
  return (
    <div className={`loom loom-${kind} loom-beat-${id}${aside ? " loom-aside" : ""}`}
      style={{ "--seat": seat } as React.CSSProperties}
      onClick={event => { event.stopPropagation(); if (!hold) seek.current?.(position + 1); }}>
      <div ref={mountRef} className="loom-gate" data-seed={seed} aria-hidden />
      <div className="loom-scrim" aria-hidden />
      <div ref={band} className="loom-band" aria-live="polite">
        <section key={finale ? "fin" : position} className="loom-card">
          {id === "strike" && <h2>{campaignTitle}</h2>}
          {id === "loom" && <>
            <span className="loom-label">{campaignTitle}</span>
            <p>{ending.worldFate || verdict.fate}</p>
          </>}
          {id === "kind" && <h1>{verdict.label}</h1>}
          {id === "title" && <>
            <span className="loom-label">{verdict.label}</span>
            <h1 data-long={ending.title.length > 34}>{ending.title}</h1>
          </>}
          {id === "epilogue" && <>
            <span className="loom-label">Epilogue</span>
            <p data-long={ending.summary.length > 180}>{ending.summary}</p>
          </>}
          {id === "chronicle" && <>
            <span className="loom-label">The chronicle &nbsp; / &nbsp; {String(index + 1).padStart(2, "0")}</span>
            <p>{ending.highlights?.[index]}</p>
          </>}
          {id === "ledger" && <>
            <span className="loom-label">The record of the table</span>
            <dl className="loom-ledger">
              {stats?.map((s, i) => <div key={i}><dt>{s.label}</dt><dd data-long={s.value.length > 7}>{s.value}</dd></div>)}
            </dl>
          </>}
          {id === "cast" && hero && <>
            <div className="loom-hero">
              <Portrait hero={hero} />
              <div>
                <span className="loom-label">{hero.player.characterName ? `Played by ${hero.player.name}` : "At the table"}</span>
                <h2>{hero.name}</h2>
                {hero.title && <em>{hero.title}</em>}
              </div>
            </div>
            {hero.deed && <p>{hero.deed}</p>}
            {hero.fate && <p>{hero.fate}</p>}
            {hero.move && <p>Last move &nbsp; “{hero.move}”</p>}
            <div className="loom-personal">{hero.stats.map((s, i) => <span key={i}>{s.label} &nbsp; <b>{s.value}</b></span>)}</div>
            <Constellation cast={cast} active={index} />
          </>}
          {id === "legacy" && <>
            <span className="loom-label">What remains</span>
            <p>{ending.legacy}</p>
          </>}
          {finale && <>
            {cast.length > 0 && <Constellation cast={cast} />}
            <h2>{kind === "cliffhanger" ? "To be continued" : kind === "draw" ? "The scales rest even" : "The End"}</h2>
            {ending.epitaph && <p>{ending.epitaph}</p>}
            {cast.length > 0 && <div className="loom-names">{cast.map(c => <span key={c.player.id}>{c.name}</span>)}</div>}
          </>}
        </section>
      </div>
      <nav className="loom-controls" aria-label="Ending playback" onClick={e => e.stopPropagation()}>
        {position > 0 && <button onClick={() => seek.current?.(position - 1)}><Icon name="back" /> Back</button>}
        {hold && onExit && <button className="loom-leave" onClick={onExit}>Leave the table</button>}
        {hold ? <button onClick={() => seek.current?.(0)}>Replay</button> :
          <button onClick={() => seek.current?.(Infinity)}>Skip</button>}
      </nav>
    </div>
  );
}
