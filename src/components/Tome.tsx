"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { api, type Campaign } from "@/lib/client/api";
import { renderInline } from "@/lib/client/markup";
import { notificationTitle } from "@/lib/campaign/notifications";
import { mergeTomeEntries, TOME_FILTERS, tomeEntry, tomeMatches, type TomeEntry, type TomeFilter } from "@/lib/campaign/tome";
import type { DisplayEvent } from "@/lib/campaign/types";
import Icon from "./Icon";

const PAGE_SIZE = 40;
const clock = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const date = new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" });

function Roll({ dice }: { dice: NonNullable<DisplayEvent["dice"]> }) {
  const { rolls, d20Mode, modifier, total, notation, dc, outcome } = dice;
  const mode = d20Mode && d20Mode !== "normal" ? d20Mode : "";
  const faces = rolls.join(mode ? ", " : " + ");
  const change = modifier ? ` ${modifier < 0 ? "−" : "+"} ${Math.abs(modifier)}` : "";
  return (
    <div className="tome-roll" data-outcome={outcome}>
      <strong>{total}</strong>
      <div>
        <span>{notation}{mode && ` · ${mode}`}{rolls.length > 1 || modifier ? ` · [${faces}]${change}` : ""}</span>
        <b>{outcome?.replaceAll("-", " ")}{dc != null ? `${outcome ? " · " : ""}DC ${dc}` : ""}</b>
      </div>
    </div>
  );
}

/** All browsing and searching stays on this TV. Never fetch the journal for the preview table. */
export default function Tome({ campaign, hostToken, onClose, speakerColor }: {
  campaign: Campaign; hostToken?: string; onClose: () => void; speakerColor: (event: DisplayEvent) => string | undefined;
}) {
  const [archive, setArchive] = useState<TomeEntry[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<"loading" | "failed" | "ready">(hostToken ? "loading" : "ready");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<TomeFilter>("Chronicle");
  const [place, setPlace] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [anchor, setAnchor] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    close.current?.focus({ preventScroll: true });
    return () => { if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => {
    if (!hostToken) return;
    const controller = new AbortController();
    let disposed = false;
    const timer = window.setTimeout(() => controller.abort(), 10000);
    setStatus("loading");
    void api.tome(campaign.id, hostToken, controller.signal).then(({ entries }) => {
      if (!disposed) { setArchive(entries); setStatus("ready"); }
    }).catch(() => { if (!disposed) setStatus("failed"); }).finally(() => window.clearTimeout(timer));
    return () => { disposed = true; controller.abort(); window.clearTimeout(timer); };
  }, [campaign.id, hostToken, attempt]);

  // Keep events seen during a long reading session after they leave the live
  // window. Only fetch history again if an outage skipped an entire window.
  const recent = useMemo(() => campaign.displayEvents.map(event => tomeEntry(event, campaign.locations)),
    [campaign.displayEvents, campaign.locations]);
  const lastSeen = useRef<string>();
  useEffect(() => {
    const latest = recent.at(-1)?.id, previous = lastSeen.current;
    if (!hostToken || !latest || previous === latest) return;
    lastSeen.current = latest;
    if (previous && !recent.some(event => event.id === previous)) setAttempt(n => n + 1);
    setArchive(history => mergeTomeEntries(history, recent));
  }, [hostToken, recent]);
  const entries = useMemo(() => mergeTomeEntries(archive, recent).reverse(), [archive, recent]);
  const places = new Map<string, string>();
  for (const entry of entries) if (entry.locationId && entry.locationName && !places.has(entry.locationId)) places.set(entry.locationId, entry.locationName);
  const matches = entries.filter((entry) => tomeMatches(entry, filter, query, place));
  const unseen = anchor ? Math.max(0, matches.findIndex((event) => event.id === anchor)) : 0;
  const shown = matches.slice(unseen, unseen + limit);

  const latest = () => {
    setAnchor("");
    setLimit(PAGE_SIZE);
    if (scroller.current) scroller.current.scrollTop = 0;
  };
  const clear = () => { setQuery(""); setPlace(""); setFilter("Chronicle"); latest(); };

  return (
    <aside id="tome" aria-label="The Tome" className="tome panel" onClick={(event) => event.stopPropagation()}>
      <div className="tome-head">
        <h2 className="panel-title"><Icon name="book" />The Tome</h2>
        <button ref={close} className="icon-button" aria-label="Close the Tome" onClick={onClose}><Icon name="close" /></button>
      </div>
      <div className="tome-search">
        <input className="field" type="search" aria-label="Search the Tome" placeholder="Search words, heroes or rolls" value={query} onChange={(e) => { setQuery(e.target.value); latest(); }} />
        {places.size > 1 || place ? (
          <select className="field" aria-label="Filter by place" value={place} onChange={(e) => { setPlace(e.target.value); latest(); }}>
            <option value="">All places</option>
            {Array.from(places, ([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        ) : null}
      </div>
      <div className="tome-filters" role="group" aria-label="Entries">
        {TOME_FILTERS.map((name) => <button key={name} aria-pressed={name === filter} onClick={() => { setFilter(name); latest(); }}>{name}</button>)}
      </div>
      <div className="tome-summary" role="status">
        <span>{matches.length} {matches.length === 1 ? "entry" : "entries"}{status === "loading" ? " · Loading history…" : status === "failed" ? " · History incomplete" : ""}</span>
        {status === "failed" ? <button onClick={() => setAttempt((n) => n + 1)}>Retry history</button>
          : anchor ? <button onClick={latest}>{unseen ? `${unseen} new · ` : ""}Jump to latest</button>
          : query || place ? <button onClick={clear}>Clear filters</button> : <span>Newest first</span>}
      </div>
      <div className="tome-scroll" ref={scroller} tabIndex={0} onScroll={(event) => {
        if (event.currentTarget.scrollTop < 8) setAnchor("");
        else if (!anchor && matches.length) setAnchor(matches[0].id);
      }}>
        {shown.map((entry, i) => {
          const when = new Date(entry.createdAt);
          const valid = Number.isFinite(when.getTime());
          const heading = filter === "Table" ? notificationTitle(entry) : entry.speaker || (entry.dice ? "Dice" : "Narrator");
          const newDay = valid && (!i || new Date(shown[i - 1].createdAt).toDateString() !== when.toDateString());
          const placeChanged = entry.locationName && (newDay || !i || shown[i - 1].locationId !== entry.locationId);
          return (
            <article key={entry.id} className={`tome-entry type-${entry.type}`}>
              {newDay || placeChanged ? <div className="tome-section">{newDay ? date.format(when) : null}{placeChanged ? <span><Icon name="pin" />{entry.locationName}</span> : null}</div> : null}
              <header>
                <span className="tome-speaker" style={{ color: speakerColor(entry) }}>{heading}</span>
                {valid ? <time dateTime={entry.createdAt}>{clock.format(when)}</time> : null}
              </header>
              <div className="tome-content">{renderInline(entry.dice?.reason || entry.content || "")}</div>
              {entry.dice ? <Roll dice={entry.dice} /> : null}
              {entry.itemUsed || entry.abilityUsed ? <small>{[entry.itemUsed, entry.abilityUsed].filter(Boolean).join(" · ")}</small> : null}
            </article>
          );
        })}
        {unseen + limit < matches.length ? <button className="ghost-button" onClick={() => setLimit((n) => n + PAGE_SIZE)}>Read earlier entries</button> : null}
        {!shown.length && status !== "loading" ? <div className="tome-empty">
          <p>{query || place ? "No entries match these filters." : filter === "Chronicle" ? "The first lines of your story will appear here." : "No entries in this section yet."}</p>
          {query || place || filter !== "Chronicle" ? <button className="ghost-button" onClick={clear}>Show chronicle</button> : null}
        </div> : null}
      </div>
    </aside>
  );
}
