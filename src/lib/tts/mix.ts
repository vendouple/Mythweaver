import { spawn } from "node:child_process";
import { mkdtemp, writeFile, readFile, unlink, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

/** Decode each provider response and join it into one valid WAV, never concatenate MP3 bytes. */
export async function combineSpeechAudio(parts: Buffer[], signal?: AbortSignal): Promise<Buffer> {
  if (!parts.length || parts.length > 32) throw new Error("Invalid speech segment count");
  const directory = await mkdtemp(path.join(tmpdir(), "mythweaver-voice-"));
  const inputs = parts.map((_, i) => path.join(directory, `part-${i}.audio`));
  const output = path.join(directory, "combined.wav");
  try {
    await Promise.all(parts.map((data, i) => writeFile(inputs[i], data)));
    const conversions = inputs.map((_, i) => `[${i}:a]aresample=24000,aformat=sample_fmts=s16:channel_layouts=mono[a${i}]`);
    const concat = inputs.map((_, i) => `[a${i}]`).join("") + `concat=n=${inputs.length}:v=0:a=1[out]`;
    await new Promise<void>((resolve, reject) => {
      const process = spawn(globalThis.process.env.TTS_FFMPEG_PATH || "ffmpeg", ["-hide_banner", "-loglevel", "error", "-y",
        ...inputs.flatMap(file => ["-i", file]), "-filter_complex", [...conversions, concat].join(";"),
        "-map", "[out]", "-c:a", "pcm_s16le", "-f", "wav", output], { windowsHide: true, signal, stdio: "ignore" });
      let failure: Error | undefined;
      process.on("error", error => { failure = error; });
      process.on("close", code => failure || code !== 0 ? reject(new Error(signal?.aborted ? "Speech mixing cancelled" : "Speech mixing failed; check TTS_FFMPEG_PATH")) : resolve());
    });
    return await readFile(output);
  } finally {
    // Remove only known files, then the empty directory; never recursively remove a computed path.
    await Promise.allSettled([...inputs, output].map(file => unlink(file)));
    await rmdir(directory).catch(() => {});
  }
}
