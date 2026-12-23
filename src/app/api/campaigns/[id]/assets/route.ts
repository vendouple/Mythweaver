import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import path from "path";
import { depthOf } from "@/lib/server/depth";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: { id: string } }) {
  try {
    const url = new URL(request.url);
    const filePath = url.searchParams.get("path");
    if (!filePath) {
      return NextResponse.json({ error: "path parameter is required" }, { status: 400 });
    }

    const cleanPath = filePath.replace(/\\/g, "/").replace(/^\/+/, "");
    const isImageAsset = /^(?:(?:backgrounds|inline)\/[a-zA-Z0-9_.-]+|(?:players|npcs)\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_.-]+)\.(?:png|jpe?g|gif|webp)$/i.test(cleanPath);
    if (cleanPath.includes("..") || path.isAbsolute(cleanPath) || !isImageAsset) {
      return NextResponse.json({ error: "Unsafe path" }, { status: 400 });
    }

    const dataRoot = path.join(process.cwd(), "data", "campaigns");
    const safeId = params.id.replace(/[^a-zA-Z0-9_-]/g, "");
    if (!safeId) return NextResponse.json({ error: "Invalid campaign id" }, { status: 400 });
    const campaignDir = path.join(dataRoot, safeId);
    const fullPath = path.join(campaignDir, cleanPath);

    if (!fullPath.startsWith(campaignDir)) {
      return NextResponse.json({ error: "Unsafe path" }, { status: 400 });
    }

    // How near or far things in a scene picture are. Without it the picture is shown flat, so "not here" is a fine answer.
    if (url.searchParams.get("depth") === "1") {
      if (!cleanPath.startsWith("backgrounds/")) return NextResponse.json({ error: "Only scene pictures have depth" }, { status: 400 });
      const depth = await depthOf(fullPath).catch((error) => {
        console.warn("[Depth]", error instanceof Error ? error.message : error);
        return undefined;
      });
      if (!depth) return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
      return new NextResponse(new Uint8Array(depth), { headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable" } });
    }

    const content = await readFile(fullPath);
    let contentType = "image/png";
    const lower = fullPath.toLowerCase();
    if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) contentType = "image/jpeg";
    else if (lower.endsWith(".gif")) contentType = "image/gif";
    else if (lower.endsWith(".webp")) contentType = "image/webp";

    return new NextResponse(content, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable"
      }
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Asset not found" }, { status: 404 });
  }
}
