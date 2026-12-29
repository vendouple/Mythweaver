import { NextResponse } from "next/server";
import {
  controllerHash, getCampaign, getCampaignLock, getFocusedLocation, listCampaigns, playerLastSeen,
  reconcilePresence, recordPlayerHeartbeat, saveCampaign, seatIsAway
} from "@/lib/campaign/store";
import { MAX_HEROES, hasStory } from "@/lib/campaign/turns";
import { createId } from "@/lib/utils/ids";
import { equip, fullRules } from "@/lib/rules/sheet";
import { observeTable } from "@/lib/aqua/presence";
import { runRounds } from "@/lib/aqua/rounds";
import { serverError } from "@/lib/aqua/chat";

export const dynamic = "force-dynamic";

const reject = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const code = String(body.joinCode || "").trim().toUpperCase();
  const rejoinId = String(body.rejoinPlayerId || "").trim();
  const name = String(body.name || "").trim();
  const claim = controllerHash(body.seatToken);
  if (!code || (!name && !rejoinId)) return reject("A table code and player name or seat are required.", 400);
  if (body.seatToken !== undefined && !claim) return reject("Invalid seat token.", 400);

  // The code screen already looked this table up. Avoid scanning every
  // saved saga on each retry, but never trust a mismatched id or code.
  const known = body.campaignId && typeof body.campaignId === "string"
    ? await getCampaign(body.campaignId, "table").catch(() => undefined) : undefined;
  const summary = known && (known.joinCode === code || known.id.toUpperCase() === code)
    ? known : (await listCampaigns()).find(c => c.joinCode === code || c.id.toUpperCase() === code);
  if (!summary) return reject("Campaign not found", 404);

  // A lost acknowledgement can be retried even while the opening holds
  // the write lock. Only the original controller can use this fast path.
  if (claim) {
    const current = summary === known ? known : await getCampaign(summary.id, "table");
    const saved = current?.players.find(p => p.controllerHash === claim);
    if (current && saved && !saved.left && (!rejoinId || saved.id === rejoinId)) {
      recordPlayerHeartbeat(current.id, saved.id);
      observeTable(current);
      return NextResponse.json({ campaignId: current.id, player: saved, isPartyLeader: current.partyLeaderId === saved.id });
    }
  }

  // Only reservation and identity changes need the lock. Never wait for a
  // portrait, a profile or a story turn while other phones are taking seats.
  const release = await getCampaignLock(summary.id).acquireWithin(1500);
  if (!release) return NextResponse.json({ error: "The storyteller is finishing a turn.", retry: true }, { status: 409 });
  try {
    const campaign = await getCampaign(summary.id);
    if (campaign.status === "completed") {
      const existing = campaign.players.find(p => p.controllerHash && p.controllerHash === claim);
      if (!existing) return reject("This adventure has ended.", 409);
      return NextResponse.json({ campaignId: campaign.id, player: existing, isPartyLeader: campaign.partyLeaderId === existing.id });
    }
    const reserved = claim && campaign.players.find(p => p.controllerHash === claim);
    if (reserved && rejoinId && reserved.id !== rejoinId) return reject("This claim already belongs to another seat.", 409);
    let player = reserved || (rejoinId
      ? campaign.players.find(p => p.id === rejoinId)
      : campaign.players.find(p => p.name.toLowerCase() === name.toLowerCase()));
    if (rejoinId && !player) return reject("That seat no longer exists. Pick another or start fresh.", 404);

    if (player) {
      // A retry after a lost HTTP response gets the same seat. A different
      // device must wait for a real absence, even when it used the same name.
      const sameClaim = !!claim && claim === player.controllerHash;
      const unclaimedLegacy = !rejoinId && !player.controllerHash && playerLastSeen(campaign.id, player.id) === undefined;
      if (!sameClaim && !unclaimedLegacy && !seatIsAway(campaign.id, player)) {
        return reject(rejoinId
          ? "That seat already reconnected on another device. Pick another seat."
          : "That name is already seated. Use your saved seat or choose another name.", 409);
      }
      // A returning player owns their existing sheet, including name and gear.
      player.left = undefined;
      player.controllerHash = claim;
    } else {
      if (campaign.status === "active" && !hasStory(campaign) && !campaign.narrationFailure) {
        return NextResponse.json({ error: "The campaign is currently starting. Please wait for the opening scene.", retry: true }, { status: 409 });
      }
      if (campaign.players.length >= MAX_HEROES) {
        return reject(`This table is full. It seats ${MAX_HEROES} heroes. Returning players can reclaim their seat.`, 409);
      }
      player = {
        id: createId("player"), name, controllerHash: claim,
        characterName: String(body.characterName || "").trim() || undefined,
        background: String(body.background || "").trim() || undefined,
        personality: String(body.personality || "").trim() || undefined,
        joinedAt: new Date().toISOString(),
        inventory: [], abilities: [], notes: "", status: "Generating profile...",
        stats: [{ name: "HP", value: 20, maxValue: 20, color: "red" }],
        arrivalPending: (campaign.status === "active" && hasStory(campaign)) || undefined,
        locationId: getFocusedLocation(campaign).id
      };
      if (fullRules(campaign)) equip(player, { className: String(body.className || "").trim(), ancestry: String(body.ancestry || "").trim() });
      campaign.players.push(player);
    }

    campaign.partyLeaderId ||= player.id;
    recordPlayerHeartbeat(campaign.id, player.id);
    const changed = reconcilePresence(campaign);
    await saveCampaign(campaign);
    if (changed && campaign.status === "active") runRounds(campaign.id);
    observeTable(campaign);
    return NextResponse.json({ campaignId: campaign.id, player, isPartyLeader: campaign.partyLeaderId === player.id });
  } catch (error) {
    serverError("API join", "Could not reserve a seat", error);
    return reject("Could not save your seat. Please try again.", 500);
  } finally {
    release();
  }
}
