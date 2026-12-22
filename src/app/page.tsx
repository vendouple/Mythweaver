"use client";

import { useCallback, useEffect, useState } from "react";
import type { Campaign } from "@/lib/campaign/types";
import { loadSeat, StoredSeat } from "@/lib/client/api";
import { THEME_SHOWCASE, type ThemeKey } from "@/components/three/themeVisuals";
import FateScene from "@/components/three/FateScene";
import Portal from "@/components/Portal";
import CreateWizard from "@/components/CreateWizard";
import HostExperience from "@/components/HostExperience";
import JoinFlow from "@/components/JoinFlow";
import Controller from "@/components/Controller";
import DebugShowcase from "@/components/DebugShowcase";

type View =
  | { kind: "portal" }
  | { kind: "create"; voiceSettings?: VoiceSettings }
  | { kind: "host"; campaignId: string }
  | { kind: "join"; initialCode?: string }
  | { kind: "debug" }
  | { kind: "controller"; seat: StoredSeat };

type VoiceSettings = { voiceId?: string };

/**
 * Thin shell: reads the URL once (?controller=1 / ?code= for phones,
 * ?stage= so a refreshed TV lands back on its saga) and hands off to the
 * right experience. All state lives with the server; this is just a door.
 */
export default function Home() {
  const [previewTheme, setPreviewTheme] = useState<ThemeKey>("none");
  const [view, setView] = useState<View | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code") || undefined;
    const isController = params.get("controller") === "1" || !!code;
    const stage = params.get("stage");
    const isDebug = params.get("debug") === "1";

    if (isDebug) {
      setView({ kind: "debug" });
    } else if (isController) {
      const seat = loadSeat();
      if (seat && !code) {
        setView({ kind: "controller", seat });
      } else {
        setView({ kind: "join", initialCode: code || undefined });
      }
    } else if (stage) {
      setView({ kind: "host", campaignId: stage });
    } else {
      setView({ kind: "portal" });
    }
  }, []);

  const setUrl = (query: string) => {
    window.history.replaceState(null, "", query ? `/?${query}` : "/");
  };

  const openHost = useCallback((campaignId: string) => {
    setUrl(`stage=${encodeURIComponent(campaignId)}`);
    setView({ kind: "host", campaignId });
  }, []);

  const toPortal = useCallback(() => {
    setUrl("");
    setView({ kind: "portal" });
  }, []);

  const seatPlayer = useCallback((seat: StoredSeat) => {
    setUrl("controller=1");
    setView({ kind: "controller", seat });
  }, []);

  if (!view) return <div className="screen boot" />;

  // The stage stays mounted while a host browses worlds, opens setup
  // or joins a table. Only the controls in front of it change.
  if (view.kind === "portal" || view.kind === "create" || view.kind === "join") {
    const face = previewTheme === "none" ? 20 : Object.keys(THEME_SHOWCASE).indexOf(previewTheme) + 1;
    return (
      <div className="foyer">
        <FateScene mode="menu" theme={previewTheme} face={face} />
        {view.kind === "portal" ? (
          <Portal
            world={previewTheme}
            onThemeChange={setPreviewTheme}
            onCreate={(voiceSettings) => setView({ kind: "create", voiceSettings })}
            onResume={openHost}
            onJoin={() => {
              setUrl("controller=1");
              setView({ kind: "join" });
            }}
            onDebug={() => {
              setUrl("debug=1");
              setView({ kind: "debug" });
            }}
          />
        ) : view.kind === "create" ? (
          <CreateWizard previewTheme={previewTheme} voiceSettings={view.voiceSettings} onBack={toPortal} onCreated={(campaign: Campaign) => openHost(campaign.id)} />
        ) : (
          <JoinFlow previewTheme={previewTheme} initialCode={view.initialCode} onSeated={seatPlayer} onBack={toPortal} />
        )}
      </div>
    );
  }

  switch (view.kind) {
    case "host":
      return <HostExperience campaignId={view.campaignId} onExit={toPortal} />;
    case "debug":
      return <DebugShowcase onExit={toPortal} />;
    case "controller":
      return (
        <Controller
          seat={view.seat}
          onLeave={() => {
            setUrl("controller=1");
            setView({ kind: "join" });
          }}
        />
      );
  }
}
