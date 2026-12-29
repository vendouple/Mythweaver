"use client";

import { useEffect, useRef, useState } from "react";
import { api, ApiError, createSeatToken, loadSeat, saveSeat, StoredSeat } from "@/lib/client/api";
import type { ThemeKey } from "@/components/three/themeVisuals";
import { useThemeSkin } from "@/lib/client/skin";
import { ANCESTRIES, CLASSES } from "@/lib/rules/classes";
import { fullRules } from "@/lib/rules/sheet";
import Icon from "./Icon";

const PENDING_KEY = "mythweaver.joining";
type JoinRequest = { joinCode: string; seatToken: string; campaignId?: string; rejoinPlayerId?: string; name?: string; [key: string]: unknown };

export function pendingJoin(): JoinRequest | undefined {
  try {
    const saved = JSON.parse(sessionStorage.getItem(PENDING_KEY) || "null");
    if (saved?.joinCode && saved?.seatToken) return saved;
  } catch { /* Storage may be disabled. */ }
}

function rememberJoin(request?: JoinRequest) {
  try {
    if (request) sessionStorage.setItem(PENDING_KEY, JSON.stringify(request));
    else sessionStorage.removeItem(PENDING_KEY);
  } catch { /* In-memory retries still work. */ }
}

/**
 * The phone's doorway: enter the table code, then shape (or summon) the
 * character you'll carry into the tale.
 */
export default function JoinFlow({
  previewTheme,
  initialCode,
  onSeated,
  onBack
}: {
  previewTheme: ThemeKey;
  initialCode?: string;
  onSeated: (seat: StoredSeat) => void;
  onBack: () => void;
}) {
  useThemeSkin(previewTheme);
  const [step, setStep] = useState<"code" | "picker" | "character">("code");
  const [code, setCode] = useState(initialCode?.toUpperCase() || "");
  const [campaignId, setCampaignId] = useState<string | null>(null);
  /** Full D&D only: which class and ancestry this hero is. Empty lets the backstory decide. */
  const [dnd, setDnd] = useState(false);
  const [className, setClassName] = useState("");
  const [ancestry, setAncestry] = useState("");
  const [tableTitle, setTableTitle] = useState<string | null>(null);
  const [reconnectable, setReconnectable] = useState<{ id: string; name: string; characterName?: string }[]>([]);
  const [name, setName] = useState("");
  const [characterName, setCharacterName] = useState("");
  const [background, setBackground] = useState("");
  const [personality, setPersonality] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [oldSeat, setOldSeat] = useState<StoredSeat | null>(null);

  const [waiting, setWaiting] = useState("");
  const active = useRef<AbortController>();
  const retry = useRef<ReturnType<typeof setTimeout>>();
  const wake = useRef<() => void>();
  const lastClaim = useRef<JoinRequest>();
  function tokenFor(id?: string) {
    const last = lastClaim.current;
    // "Stop waiting" can cross a successful reservation with a lost reply.
    if (last?.joinCode === code && (id ? last.rejoinPlayerId === id : last.name === name.trim())) return last.seatToken;
    return createSeatToken();
  }
  function retryLater(run: () => void, attempt: number) {
    wake.current = run;
    retry.current = setTimeout(run, Math.min(7500, 1200 * 2 ** Math.min(attempt, 3)) + Math.random() * 500);
  }

  function cancel() {
    clearTimeout(retry.current);
    wake.current = undefined;
    active.current?.abort();
    active.current = undefined;
  }

  useEffect(() => {
    setOldSeat(loadSeat());
    const queued = pendingJoin();
    if (queued && (!initialCode || queued.joinCode === initialCode.toUpperCase())) {
      setCode(queued.joinCode);
      setCampaignId(queued.campaignId || null);
      setDnd(queued.className !== undefined);
      setClassName(String(queued.className || ""));
      setAncestry(String(queued.ancestry || ""));
      setName(queued.name || "");
      setCharacterName(String(queued.characterName || ""));
      setBackground(String(queued.background || ""));
      setPersonality(String(queued.personality || ""));
      setStep("character");
      void performJoin(queued);
    } else if (initialCode) {
      rememberJoin();
      void checkCode(initialCode.toUpperCase());
    }
    const online = () => { if (!document.hidden) wake.current?.(); };
    window.addEventListener("online", online);
    window.addEventListener("pageshow", online);
    document.addEventListener("visibilitychange", online);
    return () => {
      cancel();
      window.removeEventListener("online", online);
      window.removeEventListener("pageshow", online);
      document.removeEventListener("visibilitychange", online);
    };
    // Run once per door, not on every field edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCode]);

  async function checkCode(value: string, attempt = 0) {
    cancel();
    const check = new AbortController();
    active.current = check;
    const timeout = setTimeout(() => check.abort(), 9000);
    setBusy(attempt ? "finding" : "code");
    setError(null);
    try {
      const { campaigns } = await api.listCampaigns(check.signal);
      if (active.current !== check) return;
      const found = campaigns.find((item) => item.joinCode === value || item.id === value);
      if (!found) {
        setError("No table found. Check the code on the host screen.");
        return;
      }
      const seat = loadSeat();
      if (seat?.campaignId === found.id) { onSeated(seat); return; }
      if (found.status === "completed") { setError("This adventure has ended."); return; }
      setCode(found.joinCode);
      setCampaignId(found.id);
      setTableTitle(found.title);
      setDnd(fullRules(found));
      await refreshReconnectable(found.id, check.signal);
      if (check.signal.aborted) throw new Error("Timed out.");
    } catch (error) {
      if (active.current !== check) return;
      if (error instanceof ApiError && !error.retry) { setError(error.message); return; }
      setWaiting("Looking for the table again. Your code is saved.");
      setBusy("finding");
      retryLater(() => void checkCode(value, attempt + 1), attempt);
    } finally {
      clearTimeout(timeout);
      if (active.current === check && !wake.current) setBusy(null);
    }
  }

  // Who's currently disconnected and reclaimable — lets a returning player pick
  // themselves off a list instead of retyping their name (and risking a form
  // full of blank background/personality boxes overwriting nothing, since
  // rejoin no longer touches those fields anyway). Fails open to the normal
  // creation form if the peek itself errors, so a hiccup here never blocks
  // joining outright.
  async function refreshReconnectable(id: string, signal?: AbortSignal) {
    try {
      const { reconnectable: list } = await api.peekReconnect(id, signal);
      if (signal?.aborted) return;
      setReconnectable(list);
      setStep(list.length > 0 ? "picker" : "character");
    } catch {
      if (signal?.aborted) return;
      setReconnectable([]);
      setStep("character");
    }
  }

  const forgeCharacter = async () => {
    setBusy("forge");
    setError(null);
    try {
      const { result } = await api.generate({
        type: "character",
        joinCode: code,
        prompt: [dnd && ancestry ? ANCESTRIES[ancestry as keyof typeof ANCESTRIES].name : "", dnd && className ? CLASSES[className as keyof typeof CLASSES].name : "", background.trim()].filter(Boolean).join(". ") || undefined,
        characterName: characterName.trim() || undefined,
        personality: personality.trim() || undefined
      });
      setCharacterName(String(result.characterName || characterName));
      setBackground(String(result.background || background));
      setPersonality(String(result.personality || personality));
    } catch (err) {
      setError(err instanceof Error ? err.message : "The Oracle fell silent — try again.");
    } finally {
      setBusy(null);
    }
  };

  // The same claim survives a dropped response, automatic retry or reload.
  // Stop waiting also cancels the in-flight request and any queued wake-up.
  async function performJoin(body: JoinRequest, attempt = 0) {
    cancel();
    const controller = new AbortController();
    active.current = controller;
    lastClaim.current = body;
    rememberJoin(body);
    if (!attempt) setBusy("join");
    setError(null);
    const limit = setTimeout(() => controller.abort(), 9000);
    try {
      const { campaignId: joinedId, player, isPartyLeader } = await api.join(body, controller.signal);
      if (active.current !== controller) return;
      const seat = { campaignId: joinedId, playerId: player.id, name: player.name, isPartyLeader, seatToken: body.seatToken };
      saveSeat(seat);
      rememberJoin();
      onSeated(seat);
    } catch (err) {
      if (active.current !== controller) return;
      if (!(err instanceof ApiError) || err.retry) {
        setBusy("queued");
        setWaiting(err instanceof ApiError && err.status === 409
          ? "The Weaver is finishing a scene. You’ll join as soon as it’s ready."
          : "Reconnecting to the table. Your character is saved on this phone.");
        retryLater(() => void performJoin(body, attempt + 1), attempt);
        return;
      }
      rememberJoin();
      setError(err.message);
      setBusy(null);
      const id = body.campaignId || campaignId;
      if (body.rejoinPlayerId && id) await refreshReconnectable(id, controller.signal);
      else if (err.status === 404 || body.rejoinPlayerId) setStep("code");
    } finally {
      clearTimeout(limit);
    }
  }

  const takeSeat = () => {
    if (!name.trim()) { setError("Tell the table your name first."); return; }
    void performJoin({
      joinCode: code, campaignId: campaignId || undefined, seatToken: tokenFor(), name: name.trim(),
      characterName: characterName.trim(), background: background.trim(), personality: personality.trim(),
      ...(dnd ? { className, ancestry } : {})
    });
  };

  const claimSeat = (playerId: string) => {
    void performJoin({ joinCode: code, campaignId: campaignId || undefined, seatToken: tokenFor(playerId), rejoinPlayerId: playerId });
  };

  const queued = busy === "queued" || busy === "finding" ? (
    <div className="join-queued">
      <span className="forge-circle small" aria-hidden />
      <p role="status">{waiting}</p>
      <button type="button" className="ghost-button" onClick={() => {
        cancel();
        rememberJoin();
        setBusy(null);
        if (!campaignId) setStep("code");
      }}>Stop waiting</button>
    </div>
  ) : null;

  return (
    <div className="join screen">
      <div className="portal-veil" />

      <div className="join-frame dock panel">
        {step === "code" ? (
          <>
            <header className="dock-head">
              <button className="icon-button" aria-label="Back to the title screen" onClick={onBack}><Icon name="back" /></button>
              <h1 className="panel-title">Join a table</h1>
            </header>
            {oldSeat ? (
              <button className="choice-card resume-seat" onClick={() => onSeated(oldSeat)}>
                <span className="choice-title">Return to your seat</span>
                <span className="choice-sub">You were seated as {oldSeat.name} — pick up where you left off.</span>
              </button>
            ) : null}
            <form onSubmit={(event) => { event.preventDefault(); if (!busy && code.length >= 4) checkCode(code); }}>
              <label htmlFor="table-code" className="director-label">Table code</label>
              <input
                id="table-code"
                disabled={!!busy}
                className="field code-field"
                value={code}
                maxLength={8}
                autoCapitalize="characters"
                autoComplete="off"
                placeholder="e.g. K3XT9A"
                onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
              />
              {error ? <div role="alert" className="form-error">{error}</div> : null}
              {queued || <button className="primary-button" disabled={busy !== null || code.length < 4} type="submit">
                {busy === "code" ? "Finding table…" : "Find table"}
              </button>}
            </form>
          </>
        ) : step === "picker" ? (
          <>
            <header className="dock-head">
              <button className="icon-button" disabled={!!busy} aria-label="Different table" onClick={() => setStep("code")}><Icon name="back" /></button>
              <h1 className="panel-title">{tableTitle || "Joining your table"}</h1>
            </header>
            <p className="panel-hint">A few seats are waiting to be reclaimed — is one of them yours?</p>

            {reconnectable.map((seat) => (
              <button key={seat.id} className="choice-card resume-seat" disabled={busy !== null} onClick={() => claimSeat(seat.id)}>
                <span className="choice-title">{seat.characterName || seat.name}</span>
                <span className="choice-sub">{seat.name}</span>
              </button>
            ))}

            {error ? <div role="alert" className="form-error">{error}</div> : null}
            {queued}

            <button className="ghost-button" disabled={busy !== null} onClick={() => setStep("character")}>
              Start a new character instead
            </button>
          </>
        ) : (
          <>
            <header className="dock-head">
              <button className="icon-button" disabled={!!busy} aria-label={reconnectable.length > 0 ? "Back" : "Different table"} onClick={() => setStep(reconnectable.length > 0 ? "picker" : "code")}><Icon name="back" /></button>
              <h1 className="panel-title">{tableTitle || "Joining your table"}</h1>
            </header>
            {busy !== "queued" ? <fieldset className="join-details" disabled={!!busy}>
            <p className="panel-hint">Who takes this seat?</p>

            <label htmlFor="player-name" className="director-label">Your name</label>
            <input id="player-name" autoComplete="given-name" className="field" value={name} placeholder="e.g. Sam" onChange={(event) => setName(event.target.value)} />

            <label htmlFor="character-name" className="director-label">Character name (optional)</label>
            <input
              className="field"
              id="character-name"
              value={characterName}
              placeholder="Character name — or leave blank and be surprised"
              onChange={(event) => setCharacterName(event.target.value)}
            />
            {dnd ? ([["Class", CLASSES, className, setClassName], ["Ancestry", ANCESTRIES, ancestry, setAncestry]] as const).map(([label, choices, value, choose]) => (
              <div key={label} role="group" aria-label={label}>
                <span className="director-label">{label}</span>
                <div className="pick-grid">
                  <button type="button" aria-pressed={!value} onClick={() => choose("")}><b>Choose for me</b><small>From your backstory</small></button>
                  {Object.entries(choices).map(([id, info]) => (
                    <button key={id} type="button" aria-pressed={value === id} onClick={() => choose(id)}><b>{info.name}</b><small>{info.blurb}</small></button>
                  ))}
                </div>
              </div>
            )) : null}
            <label htmlFor="backstory" className="director-label">Backstory (optional)</label>
            <textarea id="backstory"
              className="field textarea slim"
              rows={3}
              value={background}
              placeholder="Backstory — a sentence is plenty. The Weaver will grow it."
              onChange={(event) => setBackground(event.target.value)}
            />
            <label htmlFor="personality" className="director-label">Personality (optional)</label>
            <textarea id="personality"
              className="field textarea slim"
              rows={2}
              value={personality}
              placeholder="Personality — quirks, flaws, fire."
              onChange={(event) => setPersonality(event.target.value)}
            />
            <button className="oracle-button" disabled={busy !== null} onClick={forgeCharacter}>
              <Icon name="spark" />{busy === "forge" ? "The Oracle forges…" : "Let the Oracle forge me"}
            </button>

            </fieldset> : null}
            {error ? <div role="alert" className="form-error">{error}</div> : null}
            {queued || (
              <button className="summon-button" disabled={busy !== null} onClick={() => takeSeat()}>
                {busy === "join" ? "Taking your seat…" : "Take the seat"}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
