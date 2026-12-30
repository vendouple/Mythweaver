"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { api, accentColor, Campaign } from "@/lib/client/api";
import { MAX_HEROES } from "@/lib/campaign/turns";
import { playSfx } from "@/lib/client/sfx";
import FateScene from "@/components/three/FateScene";
import { themeVisual, ThemeKey } from "@/components/three/themeVisuals";
import { useThemeSkin } from "@/lib/client/skin";
import Icon from "./Icon";
import Token from "./Token";

type Gathering = Pick<Campaign, "id" | "title" | "players" | "joinCode" | "startingStory" | "campaignType" | "isRandomized" | "partyLeaderId">;

// Match each player's seal and star in the closing credits.
export default function HostLobby({ campaign, theme, hostToken, reconnecting }: { campaign: Gathering; theme?: ThemeKey | string | null; hostToken?: string; reconnecting?: boolean }) {
  const visual = themeVisual(theme);
  useThemeSkin(visual.key);
  const [joinUrl, setJoinUrl] = useState("");
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const partySizeRef = useRef(campaign.players.length);

  useEffect(() => {
    setJoinUrl(`${window.location.origin}/?controller=1&code=${campaign.joinCode}`);
  }, [campaign.joinCode]);

  // A soft chime as each hero materializes.
  useEffect(() => {
    if (campaign.players.length > partySizeRef.current) playSfx("join");
    partySizeRef.current = campaign.players.length;
  }, [campaign.players.length]);

  const leader = useMemo(
    () => campaign.players.find((player) => player.id === campaign.partyLeaderId),
    [campaign.players, campaign.partyLeaderId]
  );
  const ready = campaign.players.length > 0;
  const preparing = campaign.players.some(p => !p.away && p.status === "Generating profile...");
  const present = campaign.players.some(p => !p.away);

  const beginFromTable = async () => {
    if (!leader || !hostToken) return;
    setStarting(true);
    setStartError(null);
    try {
      await api.party({ campaignId: campaign.id, action: "start", hostToken });
    } catch (err) {
      setStartError(err instanceof Error ? err.message : "The summons failed. Try again.");
      setStarting(false);
    }
  };

  return (
    <div className="lobby screen" data-music-theme={visual.key}>
      <FateScene mode="lobby" theme={visual.key} seed={campaign.joinCode} arrivals={campaign.players.length} />
      <div className="portal-veil" />

      <header className="lobby-mast">
        <h1 className="lobby-title">{campaign.isRandomized ? "A Sealed Legend" : campaign.title}</h1>
        {!campaign.isRandomized && campaign.startingStory ? (
          <p className="lobby-premise">{campaign.startingStory.slice(0, 260)}{campaign.startingStory.length > 260 ? "…" : ""}</p>
        ) : campaign.isRandomized ? (
          <p className="lobby-premise">The envelope stays sealed until every seat is taken. Not even the host knows what waits inside.</p>
        ) : null}
      </header>

      <main className="lobby-main">
        <section className="lobby-summons panel">
          <h2 className="panel-title">Take your seat</h2>
          <div className="join-code" aria-label={`Join code ${campaign.joinCode}`}>
            {campaign.joinCode.split("").map((char, index) => (
              <span key={index} className="join-code-glyph">{char}</span>
            ))}
          </div>
          {joinUrl ? (
            <div className="join-qr">
              <QRCodeSVG value={joinUrl} size={148} marginSize={4} bgColor="#fff6df" fgColor="#091223" level="M" />
            </div>
          ) : null}
          <span className="join-hint">Scan with a phone, or visit this address and enter the code.</span>
        </section>

        <section className="lobby-party">
          <h2 className="panel-subtitle">{ready ? "The party assembles" : "Awaiting the first hero…"}</h2>
          <div className="lobby-party-grid">
            {campaign.players.map((player) => {
              const forging = (player.status || "").toLowerCase().includes("generating");
              const failed = (player.status || "").toLowerCase().startsWith("error");
              return (
                <div key={player.id} className={`hero-card ${forging ? "forging" : ""}`} style={{ ["--seat" as string]: accentColor(player.color) }}>
                  <Token name={player.characterName || player.name} />
                  <div className="hero-who">
                    <span className="hero-name">{player.characterName || player.name}</span>
                    <span className="hero-player">{player.name}{campaign.partyLeaderId === player.id ? <em><Icon name="crown" />Party leader</em> : null}</span>
                    <span className={`hero-status ${failed ? "failed" : ""}`}>
                      {player.away ? "Away · seat saved" : forging ? "Preparing character…" : failed ? "Using original sheet" : player.status || "Ready"}
                    </span>
                  </div>
                </div>
              );
            })}
            {campaign.players.length < MAX_HEROES ? (
              <div className="hero-card empty">
                <Token name="" />
                <div className="hero-who">
                  <span className="hero-name">An empty seat</span>
                  <span className="hero-status">waits for a hero</span>
                </div>
              </div>
            ) : null}
          </div>
        </section>
      </main>

      <footer className="lobby-foot">
        {leader ? (
          <>
            <span className="lobby-foot-hint">
              <strong style={{ color: accentColor(leader.color) }}>{leader.characterName || leader.name}</strong> holds the leader&apos;s seal — their phone can begin the tale.
            </span>
            {hostToken && <button className="ghost-button" disabled={starting || preparing || !present || reconnecting} onClick={beginFromTable}>
              {starting ? "Beginning…" : preparing ? "Preparing the party…" : !present ? "Waiting for players…" : "Begin from the table instead"}
            </button>}
            {startError ? <span className="form-error inline">{startError}</span> : null}
          </>
        ) : (
          <span className="lobby-foot-hint">The first hero to join becomes party leader.</span>
        )}
      </footer>
    </div>
  );
}
