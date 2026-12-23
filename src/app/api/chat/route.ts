import { NextResponse } from "next/server";
import { serverLog, serverError } from "@/lib/aqua/chat";
import { runRounds } from "@/lib/aqua/rounds";
import { getCampaign, ensureLocations, getPlayerLocation } from "@/lib/campaign/store";
import { postMove, projectLive } from "@/lib/campaign/live";
import { turnMode } from "@/lib/campaign/turns";
import { fightMoveProblem, fightMoveText, readFightMove } from "@/lib/campaign/fight";

export const dynamic = "force-dynamic";

/** Longest message a player can send, far above anything typed at a table. */
const MAX_ACTION = 4000;

/**
 * A player hands in a move. This never waits for the storyteller: the move goes
 * into the table's inbox and the round worker picks it up. `blocked` tells the
 * phone why a move was not taken, so it can keep the player's words.
 */
export async function POST(request: Request) {
  let campaignId = "";
  try {
    const body = await request.json();
    campaignId = String(body.campaignId || "");
    const playerId = String(body.playerId || "");
    const fight = readFightMove(body.fight);
    let text = String(body.action || (fight ? "fight" : "")).trim().slice(0, MAX_ACTION);
    if (!campaignId || !playerId || !text) return NextResponse.json({ error: "campaignId, playerId, and action are required" }, { status: 400 });

    const campaign = projectLive(ensureLocations(await getCampaign(campaignId)));
    const player = campaign.players.find((item) => item.id === playerId);
    if (!player) return NextResponse.json({ error: "Player not found" }, { status: 404 });
    const name = player.characterName || player.name;
    const refuse = (blocked: string) => {
      serverLog("Turn Guard", `Kept ${name}'s action on their phone: ${blocked}`);
      return NextResponse.json({ campaign, blocked });
    };

    if (campaign.status !== "active") return refuse("not-active");
    if (player.canAct === false) return refuse("cannot-act");

    if (fight) {
      const problem = fightMoveProblem(campaign, getPlayerLocation(campaign, playerId), playerId, fight);
      if (problem) return refuse(problem);
      text = fightMoveText(campaign, fight);
    }

    const say = body.say === true;
    const action = say ? `${name} says aloud, in exactly these words: "${text}"` : text;
    const actionId = body.actionId ? String(body.actionId) : undefined;

    // A repeated request (a double tap, a retry after bad wifi) is taken once.
    const last = [...campaign.messages].reverse().find((m) => m.role === "user" && m.name === name);
    const repeated = !fight && last?.content === action && Date.now() - Date.parse(last.createdAt) < 45_000;
    if (repeated || (actionId && campaign.messages.some((m) => m.id === actionId))) return NextResponse.json({ campaign, locked: true });

    const loc = getPlayerLocation(campaign, playerId);
    // This group's story is being written, so the player has not seen what they would be answering.
    if (campaign.telling === loc.id || (campaign.dmStatus && campaign.focusedLocationId === loc.id)) return refuse("telling");
    if (loc.turnState?.telling) return refuse("telling");
    if (turnMode(loc) === "combat" && loc.turnState?.activeId !== playerId) return refuse("not-your-turn");

    const display = body.displayAction ? String(body.displayAction) : say ? text : undefined;
    postMove(campaignId, playerId, {
      action, display, actionId, locationId: loc.id,
      say: say || undefined,
      ...(fight ? { fight } : {}),
      partyActionId: body.partyActionId ? String(body.partyActionId) : undefined,
      lockedAt: new Date().toISOString(),
    });
    serverLog("API chat", `${name} at ${loc.name}: "${text}"`);
    runRounds(campaignId);
    return NextResponse.json({ campaign: projectLive(campaign), locked: true });
  } catch (error) {
    serverError("API chat", `Could not take a move for campaign: ${campaignId}`, error);
    return NextResponse.json({ error: "Your move did not reach the table. Try again." }, { status: 500 });
  }
}
