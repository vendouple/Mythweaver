import { getCampaign, isHostSessionToken, scrubLogText } from "@/lib/campaign/store";
import { subscribeDirectorActivity } from "@/lib/aqua/directorActivity";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** This connection never takes the campaign turn lock or changes provider requests. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const campaignId = url.searchParams.get("campaignId") || "";
  const hostToken = url.searchParams.get("hostToken") || "";
  if (!campaignId || !hostToken || !isHostSessionToken(campaignId, hostToken)) {
    return Response.json({ error: "Host access required" }, { status: 403 });
  }
  let status: string;
  try { status = (await getCampaign(campaignId)).dmStatus || "Waiting for the next model request."; }
  catch { return Response.json({ error: "Campaign unavailable" }, { status: 404 }); }
  const encoder = new TextEncoder();
  let unsubscribe = () => {};
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let lifetime: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  let closeStream = () => {};
  const cleanup = () => {
    closed = true; unsubscribe(); clearInterval(heartbeat); clearTimeout(lifetime);
    request.signal.removeEventListener("abort", closeStream);
  };
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      closeStream = () => { if (!closed) { cleanup(); controller.close(); } };
      const send = (value: unknown) => {
        if (closed) return;
        try { controller.enqueue(encoder.encode(`event: activity\ndata: ${JSON.stringify(value)}\n\n`)); }
        catch { cleanup(); }
      };
      unsubscribe = subscribeDirectorActivity(campaignId, send);
      send({ id: `connected-${Date.now()}`, at: Date.now(), phase: "LIVE", message: scrubLogText(status, 360) });
      if (closed) return;
      heartbeat = setInterval(() => {
        if (!isHostSessionToken(campaignId, hostToken)) { closeStream(); return; }
        try { controller.enqueue(encoder.encode(": keepalive\n\n")); } catch { cleanup(); }
      }, 15000);
      // EventSource reconnects automatically. Bound each connection's lifetime/resources.
      lifetime = setTimeout(closeStream, 60000);
      request.signal.addEventListener("abort", closeStream, { once: true });
      if (request.signal.aborted) closeStream();
    },
    cancel() { cleanup(); }
  });
  return new Response(stream, { headers: {
    "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-store, no-transform",
    "X-Accel-Buffering": "no", "Referrer-Policy": "no-referrer"
  } });
}
