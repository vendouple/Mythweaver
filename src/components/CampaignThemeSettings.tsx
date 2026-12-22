"use client";
import { useState } from "react";
import type { Campaign } from "@/lib/campaign/types";
import { MUSIC_THEMES } from "@/lib/campaign/musicTheme";

export function CampaignThemeSettings({ campaign, onChange }: {
  campaign: Campaign; onChange: (theme: string) => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const automatic = campaign.musicTheme || (campaign.campaignType === "dnd" ? "fantasy" : "pending");
  async function save(theme: string) {
    setBusy(true); setMessage("");
    try { await onChange(theme); setMessage("Theme saved for music, TV visuals, and controllers."); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not save theme."); }
    finally { setBusy(false); }
  }
  return <section className="narration-settings" aria-label="Campaign theme settings">
    <label className="narration-field">Campaign theme
      <select className="field" aria-label="Campaign theme" disabled={busy} value={campaign.musicThemeOverride || ""}
        onChange={e => void save(e.target.value)}>
        <option value="">Automatic · {automatic}</option>
        {MUSIC_THEMES.map(theme => <option key={theme} value={theme}>{theme}</option>)}
      </select>
    </label>
    <p className="panel-hint small">Override the AI’s genre choice for the BGM, TV visuals, and controller styling. Automatic restores the AI’s choice.</p>
    {message ? <p className="panel-hint small" role="status">{message}</p> : null}
  </section>;
}
