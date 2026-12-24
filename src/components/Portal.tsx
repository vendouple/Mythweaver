"use client";

import { useEffect, useRef, useState } from "react";
import { api, CampaignSummary } from "@/lib/client/api";
import { bgmResume, bgmSetContext, bgmSetTheme, bgmStop } from "@/lib/client/audio";
import { useThemeSkin } from "@/lib/client/skin";
import { THEME_GENRES, type ThemeKey } from "@/components/three/themeVisuals";
import type { Landing } from "@/components/three/forge/studio";
import Icon from "./Icon";

/** The three faces that belong to every world at once. */
const WILD_FACES: Record<number, string> = { 18: "The open sea", 19: "The fire below", 20: "Natural 20. Every world" };
const SOUND_KEY = "mythweaver.portalSound";

const heroes = (saga: CampaignSummary) => `${saga.playerCount} ${saga.playerCount === 1 ? "hero" : "heroes"}`;
const played = (at: string) => {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : days < 14 ? `${days} days ago` : new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
};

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

  const [archiveError, setArchiveError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const [sound, setSound] = useState(false);
  useThemeSkin("none");

  // Rolling the world is a toy and a hint: it names a genre and changes the music.
  const grab = useRef<{ x: number; t: number }>();
  const flick = useRef(0);
  const [landing, setLanding] = useState<Landing | null>(null);
  const [rolling, setRolling] = useState(false);
  useEffect(() => {
    const land = (e: Event) => {
      const next = (e as CustomEvent<Landing>).detail;
      setLanding(next);
      setRolling(false);
      setWorld(next.theme);
    };
    window.addEventListener("myth:land", land);
    return () => window.removeEventListener("myth:land", land);
  }, [setWorld]);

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
  const latest = sagas.find((saga) => saga.status === "active");
  const landed = landing && (WILD_FACES[landing.value] ?? (landing.theme !== "none" ? THEME_GENRES[landing.theme] : ""));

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
            <h2 className="panel-title">Voice narration</h2>
            <button className="icon-button" onClick={closeSettings} aria-label="Close settings"><Icon name="close" /></button>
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
          {latest ? (
            <button className="portal-resume" onClick={() => onResume(latest.id)}>
              <Icon name="next" />
              <span><b>Continue {latest.title}</b><small>{heroes(latest)}, last played {played(latest.updatedAt)}</small></span>
            </button>
          ) : null}
          <button className="portal-roll" aria-label="Roll the world" title="Roll the world"
            style={{ touchAction: "none" }}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); grab.current = { x: e.clientX, t: e.timeStamp }; }}
            onPointerCancel={() => { grab.current = undefined; flick.current = 0; }}
            onPointerUp={(e) => {
              if (grab.current) flick.current = Math.max(-3, Math.min(3, 3 * (e.clientX - grab.current.x) / Math.max(60, e.timeStamp - grab.current.t)));
              grab.current = undefined;
            }}
            onClick={() => {
              if (!document.querySelector(".fate-menu[data-backend]")) return;
              setRolling(true);
              window.dispatchEvent(new CustomEvent("myth:roll", { detail: flick.current }));
              flick.current = 0;
            }} />
          <p className="portal-fate" role="status" data-shown={!rolling && !!landed}>
            {landed && landing ? <><b>{landing.value}</b>{landed}</> : null}
          </p>
        </main>
      ) : (
        <main className="portal-archive dock panel">
          <header className="dock-head">
            <button className="icon-button" aria-label="Back to the title screen" onClick={() => setSagasOpen(false)}><Icon name="back" /></button>
            <h2 className="panel-title">Campaign archive</h2>
          </header>
          <div className="archive-list dock-body">
            {archiveError && <div role="alert" className="form-error">{archiveError} {campaigns === null && <button className="ghost-button" onClick={() => setAttempt((value) => value + 1)}>Retry</button>}</div>}
            {!archiveError && campaigns === null && <p role="status" className="panel-hint">Loading campaigns…</p>}
            {campaigns?.length === 0 && <div className="archive-empty"><p>Your first campaign will appear here.</p><button className="primary-button" onClick={forgeWithVoice}>Start a campaign</button></div>}
            {sagas.map((saga) => (
              <div key={saga.id} className={`archive-row status-${saga.status}`}>
                <button className="archive-open" onClick={() => onResume(saga.id)}>
                  <span className="archive-title">{saga.title}</span>
                  <span className="archive-meta">
                    <span className="archive-status">
                      {saga.status === "active"
                        ? "In progress"
                        : saga.status === "completed"
                          ? saga.endingKind
                            ? `Ended in ${saga.endingKind}`
                            : "Ended"
                          : "Gathering"}
                    </span>
                    <span>{heroes(saga)}</span>
                    <span>{saga.campaignType === "dnd" ? "D&D" : "Story RPG"}</span>
                    <span>Played {played(saga.updatedAt)}</span>
                    <span>Code <b>{saga.joinCode}</b></span>
                  </span>
                </button>
                {confirmDelete === saga.id ? (
                  <span className="archive-confirm">
                    <button disabled={deleting} className="danger-button" onClick={() => removeCampaign(saga.id)}>{deleting ? "Deleting…" : "Delete campaign"}</button>
                    <button className="ghost-button" onClick={() => setConfirmDelete(null)}>Keep</button>
                  </span>
                ) : (
                  <button disabled={deleting} className="icon-button archive-delete" title="Delete campaign" aria-label={`Delete ${saga.title}`} onClick={() => setConfirmDelete(saga.id)}><Icon name="trash" /></button>
                )}
              </div>
            ))}
          </div>
        </main>
      )}
    </div>
  );
}
