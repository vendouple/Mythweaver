"use client";

import { useEffect, useRef, useState } from "react";
import { api, loadSeat, saveSeat, StoredSeat } from "@/lib/client/api";
import type { ThemeKey } from "@/components/three/themeVisuals";
import { useThemeSkin } from "@/lib/client/skin";
import { ANCESTRIES, CLASSES } from "@/lib/rules/classes";
import { fullRules } from "@/lib/rules/sheet";
import Icon from "./Icon";

/** Retry cadence while the opening weave still holds the doors shut. */
const QUEUE_RETRY_MS = 6000;
const QUEUE_MAX_TRIES = 50;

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

  useEffect(() => {
    setOldSeat(loadSeat());
  }, []);

  // If the QR carried a code, verify it right away.
  useEffect(() => {
    if (initialCode) checkCode(initialCode.toUpperCase());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCode]);

  async function checkCode(value: string) {
    setBusy("code");
    setError(null);
    try {
      const { campaigns } = await api.listCampaigns();
      const found = campaigns.find((item) => item.joinCode === value || item.id === value);
      if (!found) {
        setError("No table found. Check the code on the host screen.");
        return;
      }
      setCode(found.joinCode);
      setCampaignId(found.id);
      setTableTitle(found.title);
      setDnd(fullRules(found));
      await refreshReconnectable(found.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reach the table.");
    } finally {
      setBusy(null);
    }
  }

  // Who's currently disconnected and reclaimable — lets a returning player pick
  // themselves off a list instead of retyping their name (and risking a form
  // full of blank background/personality boxes overwriting nothing, since
  // rejoin no longer touches those fields anyway). Fails open to the normal
  // creation form if the peek itself errors, so a hiccup here never blocks
  // joining outright.
  async function refreshReconnectable(id: string) {
    try {
      const { reconnectable: list } = await api.peekReconnect(id);
      setReconnectable(list);
      setStep(list.length > 0 ? "picker" : "character");
    } catch {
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

  // While the opening weave runs, the server holds the doors: the join either
  // waits on the campaign lock or answers "currently starting". Either way the
  // seat is QUEUED here — a patient spinner that retries until the world is
  // ready — instead of surfacing a scary error at the worst moment.
  const queueTries = useRef(0);
  const cancelQueue = useRef(false);

  const performJoin = async (
    joinCall: () => ReturnType<typeof api.join>,
    isRetry: boolean,
    onFail?: (message: string) => void
  ) => {
    if (!isRetry) {
      queueTries.current = 0;
      cancelQueue.current = false;
      setBusy("join");
    }
    setError(null);
    try {
      const { campaignId: joinedId, player, isPartyLeader } = await joinCall();
      if (cancelQueue.current) return;
      const seat: StoredSeat = { campaignId: joinedId, playerId: player.id, name: player.name, isPartyLeader };
      saveSeat(seat);
      onSeated(seat);
    } catch (err) {
      if (cancelQueue.current) return;
      const message = err instanceof Error ? err.message : "The table refused the seat.";
      if (/currently starting/i.test(message) && queueTries.current < QUEUE_MAX_TRIES) {
        queueTries.current += 1;
        setBusy("queued");
        setTimeout(() => {
          if (!cancelQueue.current) performJoin(joinCall, true, onFail);
        }, QUEUE_RETRY_MS);
        return;
      }
      setError(message);
      setBusy(null);
      onFail?.(message);
    }
  };

  const takeSeat = () => {
    if (!name.trim()) {
      setError("Tell the table your name first.");
      return;
    }
    performJoin(
      () =>
        api.join({
          joinCode: code,
          name: name.trim(),
          characterName: characterName.trim(),
          background: background.trim(),
          personality: personality.trim(),
          ...(dnd ? { className, ancestry } : {})
        }),
      false
    );
  };

  // Tapped from the reconnect picker — claims a specific disconnected seat by
  // id instead of name-matching. On a 409 (someone else just reconnected as
  // that seat), re-peek so the stale entry disappears from the list.
  const claimSeat = (playerId: string) => {
    performJoin(
      () => api.join({ joinCode: code, rejoinPlayerId: playerId }),
      false,
      (message) => {
        if (/already reconnected/i.test(message) && campaignId) refreshReconnectable(campaignId);
      }
    );
  };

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
                className="field code-field"
                value={code}
                maxLength={8}
                autoCapitalize="characters"
                autoComplete="off"
                placeholder="e.g. K3XT9A"
                onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
              />
              {error ? <div role="alert" className="form-error">{error}</div> : null}
              <button className="primary-button" disabled={busy !== null || code.length < 4} type="submit">
                {busy === "code" ? "Finding table…" : "Find table"}
              </button>
            </form>
          </>
        ) : step === "picker" ? (
          <>
            <header className="dock-head">
              <button className="icon-button" aria-label="Different table" onClick={() => setStep("code")}><Icon name="back" /></button>
              <h1 className="panel-title">{tableTitle}</h1>
            </header>
            <p className="panel-hint">A few seats are waiting to be reclaimed — is one of them yours?</p>

            {reconnectable.map((seat) => (
              <button key={seat.id} className="choice-card resume-seat" disabled={busy !== null} onClick={() => claimSeat(seat.id)}>
                <span className="choice-title">{seat.characterName || seat.name}</span>
                <span className="choice-sub">{seat.name}</span>
              </button>
            ))}

            {error ? <div role="alert" className="form-error">{error}</div> : null}
            {busy === "queued" ? (
              <div className="join-queued">
                <span className="forge-circle small" aria-hidden />
                <p>The world is still being woven — your seat is saved, and you&apos;ll step in the moment it&apos;s ready.</p>
                <button
                  className="ghost-button"
                  onClick={() => {
                    cancelQueue.current = true;
                    setBusy(null);
                  }}
                >
                  Stop waiting
                </button>
              </div>
            ) : null}

            <button className="ghost-button" disabled={busy !== null} onClick={() => setStep("character")}>
              Start a new character instead
            </button>
          </>
        ) : (
          <>
            <header className="dock-head">
              <button className="icon-button" aria-label={reconnectable.length > 0 ? "Back" : "Different table"} onClick={() => setStep(reconnectable.length > 0 ? "picker" : "code")}><Icon name="back" /></button>
              <h1 className="panel-title">{tableTitle}</h1>
            </header>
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

            {error ? <div role="alert" className="form-error">{error}</div> : null}
            {busy === "queued" ? (
              <div className="join-queued">
                <span className="forge-circle small" aria-hidden />
                <p>The world is still being woven — your seat is saved, and you&apos;ll step in the moment it&apos;s ready.</p>
                <button
                  className="ghost-button"
                  onClick={() => {
                    cancelQueue.current = true;
                    setBusy(null);
                  }}
                >
                  Stop waiting
                </button>
              </div>
            ) : (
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
