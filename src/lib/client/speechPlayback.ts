/** Every wait has a deadline and an abort path, including response bodies and audio events. */
export async function speechRequest(url: string, signal: AbortSignal, timeoutMs = 15000): Promise<{ status: number; blob?: Blob; partial: boolean }> {
  const request = new AbortController();
  const abort = () => request.abort();
  signal.addEventListener("abort", abort, { once: true });
  if (signal.aborted) request.abort();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancel: (() => void) | undefined;
  try {
    return await Promise.race([
      (async () => {
        const response = await fetch(url, { cache: "no-store", signal: request.signal });
        if (!response.ok) { void response.body?.cancel().catch(() => {}); return { status: response.status, partial: false }; }
        return { status: response.status, blob: await response.blob(), partial: response.headers.get("X-Speech-Partial") === "1" };
      })(),
      new Promise<never>((_, reject) => {
        cancel = () => reject(new Error("Speech request cancelled"));
        request.signal.addEventListener("abort", cancel, { once: true });
        timer = setTimeout(() => request.abort(), timeoutMs);
        if (request.signal.aborted) cancel();
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
    signal.removeEventListener("abort", abort);
    if (cancel) request.signal.removeEventListener("abort", cancel);
  }
}

export function playSpeechAudio(audio: HTMLAudioElement, signal: AbortSignal, onPlaying: () => void,
  limits = { stallMs: 20000, maxMs: 120000 }): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let lastTime = audio.currentTime;
    let progressAt = Date.now();
    const started = progressAt;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearInterval(watchdog);
      signal.removeEventListener("abort", aborted);
      audio.removeEventListener("ended", ended);
      audio.removeEventListener("error", failed);
      audio.pause();
      error ? reject(error) : resolve();
    };
    const ended = () => finish();
    const failed = () => finish(new Error("Speech playback failed"));
    const aborted = () => finish(new Error("Speech playback cancelled"));
    const watchdog = setInterval(() => {
      if (audio.currentTime > lastTime) { lastTime = audio.currentTime; progressAt = Date.now(); }
      if (Date.now() - progressAt >= limits.stallMs || Date.now() - started >= limits.maxMs) finish(new Error("Speech playback stalled"));
    }, Math.min(1000, limits.stallMs));
    audio.addEventListener("ended", ended);
    audio.addEventListener("error", failed);
    signal.addEventListener("abort", aborted, { once: true });
    if (signal.aborted) { aborted(); return; }
    try { audio.play().then(() => { if (!settled) onPlaying(); }).catch(failed); }
    catch { failed(); }
  });
}
