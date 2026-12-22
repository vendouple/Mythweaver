"use client";
import { useEffect, useState } from "react";
import type { Campaign } from "@/lib/campaign/types";

export function CharacterVoiceSettings({ campaign, characterId, onChange }: {
  campaign: Campaign; characterId: string; onChange: (voiceId: string, delivery?: "natural" | "robotic") => Promise<unknown>;
}) {
  const [voices, setVoices] = useState<Array<{ id: string; style?: string }>>([]);
  const [deliverySupported, setDeliverySupported] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    fetch("/api/tts?action=voices", { cache: "no-store" }).then(r => r.json()).then(data => {
      if (active) { setVoices(Array.isArray(data.voices) ? data.voices : []); setDeliverySupported(data.supportsInstructions === true); }
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  const assignment = campaign.ttsCharacterVoices?.[characterId];
  async function save(value: string, delivery?: "natural" | "robotic") {
    setBusy(true); setMessage("");
    try { await onChange(value, delivery); setMessage("Saved for your next generated dialogue."); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not save your voice."); }
    finally { setBusy(false); }
  }
  return <section className="narration-settings" aria-label="Your character voice">
    <label className="narration-field">Your dialogue voice
      <select className="field" aria-label="Your dialogue voice" disabled={busy} value={assignment?.source === "manual" ? assignment.voiceId : ""}
        onChange={event => void save(event.target.value)}>
        <option value="">Automatic{assignment?.source === "auto" ? ` · ${assignment.voiceId === "none" ? "None" : assignment.voiceId}` : ""}</option>
        {assignment?.source === "manual" && assignment.voiceId !== "none" && !voices.some(v => v.id === assignment.voiceId) ? <option value={assignment.voiceId}>{assignment.voiceId} · unavailable, dialogue silent</option> : null}
        <option value="none">None · dialogue subtitles only</option>
        {voices.map(voice => <option key={voice.id} value={voice.id}>{voice.id}{voice.style ? ` · ${voice.style}` : ""}</option>)}
      </select>
    </label>
    {assignment && assignment.voiceId !== "none" && voices.some(v => v.id === assignment.voiceId) ? <label className="narration-field">Delivery
      <select className="field" aria-label="Your voice delivery" disabled={busy || !deliverySupported} value={assignment.delivery || "natural"}
        onChange={e => void save(assignment.voiceId, e.target.value as "natural" | "robotic")}>
        <option value="natural">Natural</option><option value="robotic">Robotic</option>
      </select>
    </label> : null}
    {!deliverySupported ? <p className="panel-hint small">Delivery direction is not enabled for the current speech provider. Choose None if its voices do not fit.</p> : null}
    <p className="panel-hint small">Choose your character&apos;s spoken voice, or None to keep dialogue silent. Actions and descriptions still use the narrator.</p>
    {message ? <p className="panel-hint small" role="status">{message}</p> : null}
  </section>;
}
