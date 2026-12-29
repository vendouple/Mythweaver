import { NextResponse } from "next/server";
import { getCampaign, touchHostSession, recordPlayerHeartbeat, isHostHeartbeatActive, deleteCampaign, ownsSeat, seatIsAway, isHostSessionToken, readTome } from "@/lib/campaign/store";
import { observeTable } from "@/lib/aqua/presence";
import { projectLive, readLive, resumeTableClocks } from "@/lib/campaign/live";
import { serverLog, serverError } from "@/lib/aqua/chat";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: { id: string } }) {
  const url = new URL(request.url);
  const isHost = url.searchParams.get("host") === "1";
  const playerId = url.searchParams.get("playerId") || "";
  const hostToken = url.searchParams.get("hostToken") || "";
  const peek = url.searchParams.get("peek") === "1";

  const snapshot = await readLive(params.id, id => getCampaign(id, "table")).catch(error => {
    if (error?.code === "ENOENT") return undefined;
    throw error;
  });
  if (!snapshot) return NextResponse.json({ error: "Table no longer exists." }, { status: 404 });
  let campaign = snapshot;

  if (url.searchParams.get("tome") === "1") {
    if (!isHostSessionToken(params.id, hostToken)) {
      return NextResponse.json({ error: "Open the Tome on the active TV." }, { status: 403 });
    }
    return NextResponse.json({ entries: await readTome(params.id) });
  }

  // Lightweight pre-join projection: lets the join screen offer a "who's
  // disconnected" reconnect picker without leaking story/message content to
  // anyone who merely has the join code but hasn't joined yet.
  if (peek) {
    return NextResponse.json({
      id: campaign.id,
      title: campaign.title,
      status: campaign.status,
      reconnectable: campaign.players
        .filter(p => seatIsAway(campaign.id, p))
        .map((p) => ({ id: p.id, name: p.name, characterName: p.characterName }))
    });
  }

  let hostSession: { isLive: boolean } | undefined;
  if (isHost) {
    const resuming = !!hostToken && !isHostHeartbeatActive(params.id);
    hostSession = touchHostSession(params.id, hostToken);
    if (resuming && hostSession.isLive && campaign.status === "active") {
      resumeTableClocks(campaign);
      campaign = projectLive(campaign);
    }
  }
  // Controllers pass their playerId so the server tracks presence (drives the
  // turn system's "skip absent players" and the reconnect UI).
  if (!isHost && playerId) {
    const player = campaign.players.find(p => p.id === playerId);
    if (!player || player.left || !ownsSeat(player, request.headers.get("x-seat-token"))) {
      return NextResponse.json({ error: "This seat has been released or claimed on another device." }, { status: 409 });
    }
    recordPlayerHeartbeat(campaign.id, playerId);
  }
  if (hostSession?.isLive || (!isHost && playerId)) observeTable(campaign);

  // hostActive lets controllers show "waiting for the screen" when the TV drops.
  const { payload: _privateRetry, ...failure } = campaign.narrationFailure || {};
  return NextResponse.json({
    campaign: campaign.narrationFailure ? { ...campaign, narrationFailure: failure } : campaign,
    hostActive: isHostHeartbeatActive(params.id),
    hostSession
  });
}

export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  try {
    serverLog("API campaigns [id]", `Request to delete campaign ID: ${params.id}`);
    await deleteCampaign(params.id);
    serverLog("API campaigns [id]", `Successfully deleted campaign ID: ${params.id}`);
    return NextResponse.json({ success: true });
  } catch (error) {
    serverError("API campaigns [id]", `Failed to delete campaign ID: ${params.id}`, error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to delete campaign" }, { status: 500 });
  }
}
