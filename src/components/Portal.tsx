"use client";

import { useEffect, useRef, useState } from "react";
import { api, CampaignSummary } from "@/lib/client/api";
import { bgmResume, bgmSetContext, bgmSetTheme, bgmStop } from "@/lib/client/audio";
import { useThemeSkin } from "@/lib/client/skin";
import { THEME_SHOWCASE, type ThemeKey } from "@/components/three/themeVisuals";

const WORLDS = { none: { name: "The Confluence", genre: "All worlds" }, ...THEME_SHOWCASE };
const REEL = Object.keys(WORLDS) as ThemeKey[];
const SOUND_KEY = "mythweaver.portalSound";

const paths = {
  sound: "M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8M19 5q7 7 0 14",
  mute: "M3 9h4l5-5v16l-5-5H3z M16 9l6 6m0-6-6 6",
  settings: "M10 2h4l.6 2.6 2 .9 2.4-1.2 2.1 3.3-1.9 2 .3 2.4 2.4 1.5-1.2 3.7-2.7-.1-1.7 1.6-.2 2.7-4 .6-1.1-2.4-2.4-.7-2.2 1.5-2.8-2.9 1.4-2.3-.8-2.2-2.5-1 .5-4 2.7-.3 1.6-1.8-.3-2.6L10 2z M15.4 12a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 0 1 6.8 0",
  sword: "M4 20 19 5m-8 14-6-6m2.5 2.5L6 18l-1 3-2-2 3-1m3-4 9-11 4-1-1 4L10 15",
  book: "M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15M5 8l4 1m-4 3 4 1m6-4 4-1m-4 5 4-1",
  join: "M2 12h13m-5-5 5 5-5 5M6 8V3h15v18H6v-5",
  prev: "M15 5 8 12l7 7",
  next: "M9 5l7 7-7 7",
  play: "M6 4v16l13-8z",
  pause: "M8 5v14m8-14v14"
};

function Icon({ name }: { name: keyof typeof paths }) {
  return <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={paths[name]} /></svg>;
}

export default function Portal({
  world,
  onThemeChange: setWorld,
  onCreate,
  onResume,
  onJoin,
  onDebug
}: {
  world: ThemeKey;
  onThemeChange: (theme: ThemeKey) => void;
  onCreate: (voiceSettings?: { voiceId?: string }) => void;
  onResume: (campaignId: string) => void;
  onJoin: () => void;
  onDebug: () => void;
}) {
  const [campaigns, setCampaigns] = useState<CampaignSummary[] | null>(null);
  const [sagasOpen, setSagasOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [voices, setVoices] = useState<Array<{ id: string }>>([]);
  const [voiceId, setVoiceId] = useState("");

  const [playing, setPlaying] = useState(false);
  const [archiveError, setArchiveError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const [sound, setSound] = useState(false);
  useThemeSkin("none");

  const grab=useRef<{x:number;t:number}>();
  const flick=useRef(0);
  useEffect(()=>{
    const land=(e:Event)=>{setPlaying(false);setWorld((e as CustomEvent<ThemeKey>).detail);};
    window.addEventListener("myth:land",land);
    return ()=>window.removeEventListener("myth:land",land);
  },[setWorld]);
  const step = (direction: number) => REEL[(REEL.indexOf(world) + direction + REEL.length) % REEL.length];
  const choose = (key: ThemeKey) => { setPlaying(false); setWorld(key); };
  useEffect(() => {
    if (!playing || settingsOpen || sagasOpen) return;
    const id = window.setTimeout(() => setWorld(REEL[(REEL.indexOf(world) + 1) % REEL.length]), 16_000);
    return () => window.clearTimeout(id);
  }, [world, playing, sagasOpen, settingsOpen, setWorld]);

  // Optional score: each world plays its own calm shelf, so the environment's
  // music sync has something to dance to. Off by default (autoplay rules, and
  // a quiet front door); remembered per device once switched on.
  useEffect(() => {
    try {
      if (window.localStorage.getItem(SOUND_KEY) === "1") setSound(true);
    } catch {
      // Storage blocked — sound simply starts off.
    }
  }, []);

  useEffect(() => {
    if (!sound) return;
    bgmSetTheme(world);
    bgmSetContext("wonder");
  }, [sound, world]);

  useEffect(() => {
    if (!sound) return;
    // A remembered "on" still needs a gesture before the browser lets it play.
    const kick = () => bgmResume();
    window.addEventListener("pointerdown", kick, { once: true });
    window.addEventListener("keydown", kick, { once: true });
    return () => {
      window.removeEventListener("pointerdown", kick);
      window.removeEventListener("keydown", kick);
    };
  }, [sound]);

  useEffect(() => () => bgmStop(), []);

  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    try {
      window.localStorage.setItem(SOUND_KEY, next ? "1" : "0");
    } catch {
      // Not persisted.
    }
    if (next) {
      bgmSetTheme(world);
      bgmSetContext("wonder");
      bgmResume();
    } else {
      window.dispatchEvent(new Event("myth:hush"));
      bgmStop();
    }
  };

  // Archive & voice settings --------------------------------------------
  useEffect(() => {
    let cancelled = false;
    setArchiveError("");
    api.listCampaigns()
      .then(({ campaigns: list }) => {
        if (!cancelled) setCampaigns(list);
      })
      .catch(() => {
        if (!cancelled) setArchiveError("Couldn’t load your campaigns.");
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/tts?action=voices", { cache: "no-store" }).then(r => r.json()).then(data => { if (!cancelled) setVoices(data.voices || []); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);
  const closeSettings = () => {
    setSettingsOpen(false);
    settingsButton.current?.focus();
  };

  const forgeWithVoice = () => onCreate({ voiceId: voiceId || undefined });

  const removeCampaign = async (id: string) => {
    setDeleting(true);
    setArchiveError("");
    try {
      await api.deleteCampaign(id);
      setCampaigns((current) => current?.filter((item) => item.id !== id) ?? null);
      setConfirmDelete(null);
    } catch {
      setArchiveError("Couldn’t delete this campaign. Try again.");
    } finally {
      setDeleting(false);
    }
  };

  const sagas = campaigns || [];
  const show = WORLDS[world];

  return (
    <div className="portal screen" data-music-theme={world}>
      <div className="portal-veil" />

      <nav className="portal-topbar" aria-label="Table tools">
        <button onClick={toggleSound} aria-pressed={sound} aria-label={sound ? "Sound on" : "Sound off"}>
          <Icon name={sound ? "sound" : "mute"} /><span>{sound ? "Sound on" : "Sound off"}</span>
        </button>
        <button ref={settingsButton} onKeyDown={(event) => { if (event.key === "Escape") closeSettings(); }} onClick={() => setSettingsOpen(!settingsOpen)} aria-expanded={settingsOpen} aria-controls="portal-settings" aria-label="Settings">
          <Icon name="settings" /><span>Settings</span>
        </button>
      </nav>

      {settingsOpen ? (
        <aside id="portal-settings" className="portal-settings panel" aria-label="Mythweaver settings" onKeyDown={(event) => { if (event.key === "Escape") closeSettings(); }}>
          <div className="portal-settings-head">
            <span className="director-label">Voice narration</span>
            <button className="music-x" onClick={closeSettings} aria-label="Close settings">×</button>
          </div>
          <select aria-label="Narrator voice" className="field slim" value={voiceId} disabled={!voices.length} onChange={(event) => setVoiceId(event.target.value)}>
            <option value="">{voices.length ? "Default voice" : "No voices available"}</option>
            {voices.map((voice) => <option key={voice.id} value={voice.id}>{voice.id}</option>)}
          </select>
          <p className="panel-hint small">Choose the narrator for new campaigns. Adjust character voices on the host screen.</p>
          <button className="ghost-button" onClick={onDebug}>Open UI showcase</button>
        </aside>
      ) : null}

      {!sagasOpen ? (
        <main className="portal-home">
          <section className="portal-menu" aria-labelledby="portal-heading">
            <svg className="portal-crest" viewBox="0 0 320 64" aria-hidden>
              <g stroke="currentColor" fill="none" strokeWidth="1.3">
                <path d="M0 32h119l9-5 9 5-9 5-9-5m201 0H201l-9-5-9 5 9 5 9-5" />
                <path d="m160 4 24 14v28l-24 14-24-14V18zM136 18l24 5 24-5m-24 5V4m0 19-14 21h28l-14-21m-24-5 10 26-10 2m48-28-10 26 10 2m-38-2 14 16 14-16" />
                <path d="m96 32 5-3 5 3-5 3zm128 0-5-3-5 3 5 3z" fill="currentColor"/>
              </g>
            </svg>
            <h1 id="portal-heading">Mythweaver</h1>
            <p className="portal-intro">An AI Game Master for your table</p>
            <div className="portal-choices">
              <button className="portal-action primary-entry" onClick={forgeWithVoice}>
                <Icon name="sword" />Start a campaign
              </button>
              <button className="portal-action" onClick={() => setSagasOpen(true)}>
                <Icon name="book" />Campaign archive
                {sagas.length > 0 && <small aria-label={`${sagas.length} saved campaigns`}>{sagas.length}</small>}
              </button>
              <button className="portal-action" onClick={onJoin}>
                <Icon name="join" />Join a table
              </button>
            </div>
          </section>
          <button className="portal-roll" aria-label="Roll the die to preview another world" title="Roll for a world"
            style={{touchAction:"none"}}
            onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);grab.current={x:e.clientX,t:e.timeStamp};}}
            onPointerCancel={()=>{grab.current=undefined;flick.current=0;}}
            onPointerUp={e=>{
              if(grab.current)flick.current=Math.max(-3,Math.min(3,3*(e.clientX-grab.current.x)/Math.max(60,e.timeStamp-grab.current.t)));
              grab.current=undefined;
            }}
            onClick={()=>{
              setPlaying(false);
              if(!document.querySelector(".fate-menu[data-backend]"))choose(step(1));
              else window.dispatchEvent(new CustomEvent("myth:roll",{detail:flick.current}));
              flick.current=0;
            }} />
          <section className="portal-world" aria-label="World preview">
            <button aria-label="Previous world" onClick={() => choose(step(-1))}><Icon name="prev" /></button>
            <label>
              <span>{show.name}</span>
              <select aria-label="Preview a world" value={world} onChange={(e) => choose(e.target.value as ThemeKey)}>
                {REEL.map(key => <option key={key} value={key}>{WORLDS[key].name} · {WORLDS[key].genre}</option>)}
              </select>
            </label>
            <button aria-label="Next world" onClick={() => choose(step(1))}><Icon name="next" /></button>
            <button aria-label={playing ? "Pause reel" : "Play reel"} title={playing ? "Pause reel" : "Play reel"}
              onClick={() => { if (!playing) setWorld(step(1)); setPlaying(!playing); }}><Icon name={playing ? "pause" : "play"} /></button>
          </section>
        </main>
      ) : (
        <main className="portal-archive">
          <div className="archive-head">
            <h2 className="panel-title">Campaign archive</h2>
            <button className="ghost-button" onClick={() => setSagasOpen(false)}>Back to table</button>
          </div>
          <div className="archive-list">
            {archiveError && <div role="alert" className="form-error">{archiveError} {campaigns === null && <button className="ghost-button" onClick={() => setAttempt((value) => value + 1)}>Retry</button>}</div>}
            {!archiveError && campaigns === null && <p role="status">Loading campaigns…</p>}
            {campaigns?.length === 0 && <div><p>Your first campaign will appear here.</p><button className="primary-button" onClick={forgeWithVoice}>Start a campaign</button></div>}
            {sagas.map((saga) => (
              <div key={saga.id} className="archive-row">
                <button className="archive-open" onClick={() => onResume(saga.id)}>
                  <span className="archive-title">{saga.title}</span>
                  <span className="archive-meta">
                    <span className={`archive-status status-${saga.status}`}>
                      {saga.status === "active"
                        ? "In progress"
                        : saga.status === "completed"
                          ? saga.endingKind
                            ? `Ended — ${saga.endingKind}`
                            : "Ended"
                          : "Gathering"}
                    </span>
                    <span>{saga.playerCount} {saga.playerCount === 1 ? "hero" : "heroes"}</span>
                    <span>{saga.campaignType === "dnd" ? "D&D" : "Story RPG"}</span>
                    <span className="archive-code">Code {saga.joinCode}</span>
                  </span>
                </button>
                {confirmDelete === saga.id ? (
                  <span className="archive-confirm">
                    <button disabled={deleting} className="danger-button" onClick={() => removeCampaign(saga.id)}>{deleting ? "Deleting…" : "Delete campaign"}</button>
                    <button className="ghost-button" onClick={() => setConfirmDelete(null)}>Keep</button>
                  </span>
                ) : (
                  <button disabled={deleting} className="archive-delete" title="Delete campaign" aria-label={`Delete ${saga.title}`} onClick={() => setConfirmDelete(saga.id)}>✕</button>
                )}
              </div>
            ))}
          </div>
        </main>
      )}
    </div>
  );
}
