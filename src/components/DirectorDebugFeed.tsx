"use client";
import { useEffect, useState } from "react";
import type { DirectorActivity } from "@/lib/aqua/directorActivity";

export default function DirectorDebugFeed({ campaignId, hostToken }: { campaignId: string; hostToken: string }) {
  const [entries, setEntries] = useState<DirectorActivity[]>([]);
  const [status, setStatus] = useState("Connecting");
  useEffect(() => {
    setEntries([]); setStatus("Connecting");
    const query = new URLSearchParams({ campaignId, hostToken });
    const source = new EventSource(`/api/director-debug?${query}`);
    source.onopen = () => setStatus("Live");
    source.onerror = () => setStatus("Reconnecting");
    source.addEventListener("activity", event => {
      try {
        const value = JSON.parse((event as MessageEvent).data) as DirectorActivity;
        if (typeof value.id !== "string" || typeof value.phase !== "string" || typeof value.message !== "string" || !Number.isFinite(value.at)) return;
        setEntries(previous => [...previous, value].slice(-6));
      } catch { /* Ignore malformed data; the next activity can still arrive. */ }
    });
    return () => source.close();
  }, [campaignId, hostToken]);
  return <aside className="director-debug-feed" aria-label="Live model activity" role="log" aria-live="polite" aria-relevant="additions">
    <div className="director-debug-heading"><strong>Model activity</strong><span>{status}</span></div>
    {entries.map(entry => <div className="director-debug-entry" key={entry.id}>
      <div><time>{new Date(entry.at).toLocaleTimeString([], { hour12: false })}</time><strong>{entry.phase}</strong></div>
      <p>{entry.message}</p>
    </div>)}
    {!entries.length ? <p>Waiting for activity…</p> : null}
  </aside>;
}
