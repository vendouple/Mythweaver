import { NextResponse } from "next/server";
import { forScreens } from "@/lib/campaign/live";
import { createCampaign, listCampaigns } from "@/lib/campaign/store";
import { chooseCampaignTheme, serverLog, serverError } from "@/lib/aqua/chat";
import { isValidVoiceId } from "@/lib/tts/voices";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ campaigns: await listCampaigns() });
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const title = String(body.title || "Untitled Adventure");
    const randomized = !!body.isRandomized;
    const length = body.campaignLength ? String(body.campaignLength) : "auto";
    const campaignType = body.campaignType === "dnd" ? "dnd" : "tabletop";
    serverLog("API campaigns", `Creating campaign: '${title}' | type: ${campaignType} | randomized: ${randomized} | length: ${length}`);
    
    const rulesMode = campaignType === "dnd" && body.rulesMode === "full" ? "full" : "casual";
    const difficulty = ["easy", "medium", "hard", "insane"].includes(String(body.difficulty || ""))
      ? String(body.difficulty)
      : "medium";
    const rollMode = ["light", "standard", "heavy", "all"].includes(String(body.rollMode || ""))
      ? String(body.rollMode)
      : "standard";
    const ttsVoiceId = String(body.ttsVoiceId || "").trim();
    const created = await createCampaign(
      title,
      String(body.startingStory || body.premise || ""),
      Array.isArray(body.castPlan) ? body.castPlan : [],
      randomized,
      length,
      rulesMode,
      campaignType,
      difficulty,
      rollMode,
      ttsVoiceId && isValidVoiceId(ttsVoiceId) ? ttsVoiceId : undefined
    );

    // Let the AI pick the score before we hand back the campaign, so the lobby
    // music is already on the right shelf when the table lights up.
    const campaign = await chooseCampaignTheme(created.id);

    serverLog("API campaigns", `Successfully created campaign ID: ${campaign.id} | Code: ${campaign.joinCode} | theme: ${campaign.musicTheme || "none"}`);
    return NextResponse.json({ campaign: forScreens(campaign) });
  } catch (error) {
    serverError("API campaigns", "Failed to create campaign", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unknown campaigns error" }, { status: 500 });
  }
}
