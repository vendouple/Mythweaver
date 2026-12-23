import { createHash } from "crypto";
import { mkdir, readFile, rename, writeFile } from "fs/promises";
import path from "path";

/**
 * How near or far everything in a scene picture is.
 *
 * Worked out on this computer from the picture alone, once, and kept beside it
 * as a small grey image: white is near. The TV uses it to look into the picture
 * instead of at it. Nothing depends on it. When the packages, the model or the
 * result is missing, pictures are simply shown flat.
 *
 * Model: Depth Anything V2 Small, Apache-2.0, as converted by onnx-community.
 * It is fetched the first time it is needed (27 MB) and never leaves `data/`.
 */
const MODEL = {
  url: "https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/4472b7362082ad9968fee890ca0f1e5aca36b93d/onnx/model_quantized.onnx",
  sha256: "fcf51f1b230362b28690bb9d1809bf0431f29cad20534e3f589bd7285547f20d",
  file: path.join(process.cwd(), "data", "models", "depth-anything-v2-small-int8.onnx"),
};
/** The model looks at squares of 14 pixels. This is about 0.2 megapixels: sharp enough for a slow camera. */
const PATCH = 14, AREA = 616 * 350;
const MEAN = [0.485, 0.456, 0.406], SPREAD = [0.229, 0.224, 0.225];

type Runner = { run(rgb: Buffer, wide: number, tall: number): Promise<Float32Array> };
type Shared = { runner?: Promise<Runner>; failedAt?: number; queue: Promise<unknown>; busy: Map<string, Promise<Buffer>> };
const shared: Shared = ((globalThis as any).__sceneDepth ??= { queue: Promise.resolve(), busy: new Map() });
/** After a failure, such as no internet, wait this long before trying to set up again. */
const RETRY_MS = 10 * 60_000;

const sha = (data: Buffer) => createHash("sha256").update(data).digest("hex");

async function modelFile() {
  const saved = await readFile(MODEL.file).catch(() => undefined);
  if (saved && sha(saved) === MODEL.sha256) return saved;
  const response = await fetch(MODEL.url, { signal: AbortSignal.timeout(180_000) });
  if (!response.ok) throw new Error(`The depth model could not be downloaded (HTTP ${response.status})`);
  const data = Buffer.from(await response.arrayBuffer());
  if (sha(data) !== MODEL.sha256) throw new Error("The downloaded depth model is not the expected file");
  await mkdir(path.dirname(MODEL.file), { recursive: true });
  await writeFile(`${MODEL.file}.part`, data);
  await rename(`${MODEL.file}.part`, MODEL.file);
  return data;
}

async function openRunner(): Promise<Runner> {
  const ort = await import("onnxruntime-node");
  const session = await ort.InferenceSession.create(await modelFile(), { intraOpNumThreads: 4, graphOptimizationLevel: "all" });
  return {
    async run(rgb, wide, tall) {
      const size = wide * tall, input = new Float32Array(size * 3);
      for (let i = 0; i < size; i++) for (let c = 0; c < 3; c++) input[c * size + i] = (rgb[i * 3 + c] / 255 - MEAN[c]) / SPREAD[c];
      const out = await session.run({ [session.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, tall, wide]) });
      return out[session.outputNames[0]].data as Float32Array;
    },
  };
}

/** Stretches raw depth over the full range of grey, ignoring the odd extreme point. */
export function toGrey(raw: ArrayLike<number>): Uint8Array {
  const sorted = Float32Array.from(raw).sort(), low = sorted[Math.floor(sorted.length * 0.01)], high = sorted[Math.floor(sorted.length * 0.99)];
  return Uint8Array.from(raw, (v) => Math.max(0, Math.min(255, ((v - low) / (high - low || 1)) * 255)));
}

/** Lets near things spread a little over what is behind them, so their edges move with them and do not smear. */
export function spreadNear(grey: Uint8Array, wide: number, tall: number, by = 2): Uint8Array {
  const pass = (from: Uint8Array, step: number, along: (i: number) => [number, number]) => from.map((v, i) => {
    const [at, end] = along(i);
    let most = v;
    for (let k = Math.max(-by, -at); k <= Math.min(by, end - 1 - at); k++) most = Math.max(most, from[i + k * step]);
    return most;
  });
  const across = pass(grey, 1, (i) => [i % wide, wide]);
  return pass(across, wide, (i) => [Math.floor(i / wide), tall]);
}

async function measure(picture: Buffer): Promise<Buffer> {
  if (shared.failedAt && Date.now() - shared.failedAt < RETRY_MS) throw new Error("Depth is not available on this computer right now");
  shared.runner ??= openRunner();
  const runner = await shared.runner.catch((error) => {
    shared.runner = undefined;
    shared.failedAt = Date.now();
    throw error;
  });
  const sharp = (await import("sharp")).default;
  const { width = 16, height = 9 } = await sharp(picture).metadata(), k = Math.sqrt(AREA / (width * height));
  const wide = Math.max(PATCH, Math.round((width * k) / PATCH) * PATCH), tall = Math.max(PATCH, Math.round((height * k) / PATCH) * PATCH);
  const rgb = await sharp(picture).removeAlpha().toColourspace("srgb").resize(wide, tall, { fit: "fill" }).raw().toBuffer();
  const grey = spreadNear(toGrey(await runner.run(rgb, wide, tall)), wide, tall);
  return sharp(Buffer.from(grey), { raw: { width: wide, height: tall, channels: 1 } }).blur(1.1).webp({ quality: 92 }).toBuffer();
}

/** The depth of a saved picture. One is worked out at a time, and only the first time it is asked for. */
export async function depthOf(file: string): Promise<Buffer> {
  const beside = file.replace(/\.[a-z]+$/i, ".depth.webp");
  const saved = await readFile(beside).catch(() => undefined);
  if (saved) return saved;
  let job = shared.busy.get(file);
  if (!job) {
    const work = async () => {
      const depth = await measure(await readFile(file));
      await writeFile(`${beside}.part`, depth);
      await rename(`${beside}.part`, beside);
      return depth;
    };
    job = shared.queue.then(work, work).finally(() => shared.busy.delete(file));
    shared.queue = job.catch(() => undefined);
    shared.busy.set(file, job);
  }
  return job;
}
