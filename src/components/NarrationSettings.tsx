"use client";
import { useEffect, useState } from "react";
import type { Campaign } from "@/lib/campaign/types";

type Voice = { id: string; style?: string };
export function NarrationSettings({ campaign, onChange }: { campaign: Campaign; onChange: (settings: Record<string, unknown>) => Promise<unknown> }) {
  const [voices, setVoices] = useState<Voice[]>([]);
  const [ready, setReady] = useState<boolean | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [deliverySupported, setDeliverySupported] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [defaultVoice, setDefaultVoice] = useState("");
  useEffect(() => {
    let alive = true;
    setRevealed(false);
    Promise.all([fetch("/api/tts?action=health", { cache: "no-store" }), fetch("/api/tts?action=voices", { cache: "no-store" })])
      .then(async ([health, catalog]) => {
        const [status, list] = await Promise.all([health.json(), catalog.json()]);
        if (!alive) return;
        setReady(health.ok); setDeliverySupported(status.supportsInstructions === true); setDefaultVoice(status.defaultVoice || ""); setVoices(Array.isArray(list.voices) ? list.voices : []);
      }).catch(() => { if (alive) setReady(false); });
    return () => { alive = false; };
  }, [campaign.id]);
  async function save(settings: Record<string, unknown>) {
    setBusy(true); setMessage("");
    try { await onChange(settings); setMessage("Saved. Voice changes apply to the next generated turn."); }
    catch (e) { setMessage(e instanceof Error ? e.message : "Could not save voice settings."); }
    finally { setBusy(false); }
  }
  const characters = [...campaign.players.map(p => ({ id: p.id, name: p.characterName || p.name })),
    ...campaign.storyCharacters.filter(c => c.status !== "Future NPC" && !c.claimedByPlayerId).map(c => ({ id: c.id, name: c.name }))];
  return <section className="narration-settings" aria-label="Narration settings">
    <div className="narration-heading"><div><span className="director-label">Narration studio</span><p>AI-generated voices, cast for your story.</p></div>
      <span className={`narration-status ${ready ? "ready" : ""}`}>{ready === null ? "Checking" : ready ? "API configured" : "API unavailable"}</span></div>
    <button className={`chip-toggle ${campaign.ttsEnabled !== false ? "selected" : ""}`} disabled={busy || (campaign.ttsEnabled === false && !ready)}
      onClick={() => void save({ ttsEnabled: campaign.ttsEnabled === false })}>Narration {campaign.ttsEnabled === false ? "off" : "on"}</button>
    {!ready && ready !== null ? <p className="panel-hint small">Configure the speech API key on the server to enable narration.</p> : null}
    <label className="narration-field">Narrator<select className="field" aria-label="Narrator voice" disabled={busy || !voices.length} value={campaign.ttsVoiceId || ""}
      onChange={e => void save({ ttsVoiceId: e.target.value })}><option value="">Automatic · {campaign.ttsCharacterVoices?.NARRATOR?.voiceId || defaultVoice || "default"}</option>
      {voices.map(v => <option key={v.id} value={v.id}>{v.id}{v.style ? ` · ${v.style}` : ""}</option>)}</select></label>
    <label className="music-slider"><span>Volume</span><input aria-label="Narration volume" type="range" min="0" max="100" disabled={busy}
      value={Math.round((campaign.ttsVolume ?? 1) * 100)} onChange={e => void save({ ttsVolume: Number(e.target.value) / 100 })} />
      <span className="music-pct">{Math.round((campaign.ttsVolume ?? 1) * 100)}%</span></label>
    {!deliverySupported && ready ? <p className="panel-hint small">Delivery direction is not enabled for the current speech provider. None keeps unsuitable character voices silent.</p> : null}
    <div className="narration-cast-gate"><span>Character voices</span><p>The AI can choose a suitable voice or None for silent dialogue. Reveal the cast only when you want to see names.</p>
      <button className="ghost-button" aria-expanded={revealed} onClick={() => setRevealed(!revealed)}>{revealed ? "Hide voice cast" : "Show voice cast"}</button></div>
    {revealed ? <div className="narration-cast">{characters.length ? characters.map(character => {
      const assignment = campaign.ttsCharacterVoices?.[character.id];
      return <label className="narration-character" key={character.id}><span>{character.name}<small>{assignment?.voiceId === "none" ? "Dialogue off" : assignment?.source === "manual" ? "Your choice" : "AI casting"}</small></span>
        <select className="field" aria-label={`Voice for ${character.name}`} disabled={busy} value={assignment?.source === "manual" ? assignment.voiceId : ""}
          onChange={e => void save({ ttsCharacterVoice: { characterId: character.id, voiceId: e.target.value } })}>
          <option value="">Automatic{assignment?.source === "auto" ? ` · ${assignment.voiceId === "none" ? "None" : assignment.voiceId}` : " · chosen when speaking"}</option>
          {assignment?.source === "manual" && assignment.voiceId !== "none" && !voices.some(v => v.id === assignment.voiceId) ? <option value={assignment.voiceId}>{assignment.voiceId} · unavailable, dialogue silent</option> : null}
          <option value="none">None · dialogue subtitles only</option>
          {voices.map(v => <option key={v.id} value={v.id}>{v.id}{v.style ? ` · ${v.style}` : ""}</option>)}</select>
        {assignment && assignment.voiceId !== "none" && voices.some(v => v.id === assignment.voiceId) ? <select className="field" aria-label={`Delivery for ${character.name}`} disabled={busy || !deliverySupported}
          value={assignment.delivery || "natural"} onChange={e => void save({ ttsCharacterVoice: { characterId: character.id, voiceId: assignment.voiceId, delivery: e.target.value } })}>
          <option value="natural">Natural delivery</option><option value="robotic">Robotic delivery</option>
        </select> : null}</label>;
    }) : <p className="panel-hint small">Characters appear here after they enter the story.</p>}</div> : null}
    {message ? <p role="status" className="panel-hint small">{message}</p> : null}
  </section>;
}
