"use client";

import { useEffect, useRef, useState } from "react";
import type { DisplayEvent } from "@/lib/campaign/types";
import { isSideNotification, notificationTitle, supersedesNotice } from "@/lib/campaign/notifications";
import Icon from "./Icon";

export default function SideNotifications({ events }: { events: DisplayEvent[] }) {
  const seen = useRef<Set<string> | null>(null);
  const [notices, setNotices] = useState<Array<{ event: DisplayEvent; expires: number }>>([]);
  useEffect(() => {
    if (!seen.current) { seen.current = new Set(events.map(e => e.id)); return; }
    const fresh = events.filter(e => !seen.current!.has(e.id) && isSideNotification(e));
    seen.current = new Set(events.map(e => e.id));
    if (fresh.length) setNotices(previous => {
      let next = previous;
      for (const event of fresh) {
        next = next.filter(n => !supersedesNotice(event, n.event));
        next.push({ event, expires: Date.now() + 6500 });
      }
      return next.slice(-3);
    });
  }, [events]);
  useEffect(() => {
    if (!notices.length) return;
    const timer = setTimeout(() => setNotices(previous => previous.filter(n => n.expires > Date.now())), Math.max(0, Math.min(...notices.map(n => n.expires)) - Date.now()));
    return () => clearTimeout(timer);
  }, [notices]);
  return <aside className="side-notifications" aria-label="Table notifications" aria-live="polite" aria-atomic="false" onClick={event => event.stopPropagation()}>
    {notices.map(({ event }) => <div className="side-notification" key={event.id}>
      <div><strong>{notificationTitle(event)}</strong><p>{event.content}</p></div>
      <button type="button" className="icon-button" aria-label="Dismiss notification" onClick={() => setNotices(previous => previous.filter(n => n.event.id !== event.id))}><Icon name="close" /></button>
    </div>)}
  </aside>;
}
