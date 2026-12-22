import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
export async function GET() {
  return NextResponse.json({ configured: false, stage: false, backdrop: false, retired: true, directionModel: "storyteller" });
}
export async function POST() {
  return NextResponse.json({ error: "Separate Decisions inference has been retired. The selected storyteller directs scenes and music." }, { status: 410 });
}
