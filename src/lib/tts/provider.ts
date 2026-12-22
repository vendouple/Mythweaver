/** OpenAI's built-in speech voices (gpt-4o-mini-tts supports all of them; tts-1 a subset). */
const OPENAI_VOICES = ["alloy", "ash", "ballad", "coral", "echo", "fable", "nova", "onyx", "sage", "shimmer", "verse", "marin", "cedar"];

const AUDIO_FORMATS: Record<string, string> = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  opus: "audio/ogg",
  aac: "audio/aac",
  flac: "audio/flac",
};

export type TtsApiConfig = {
  baseUrl: string;
  apiKey: string;
  model: string;
  voices: string[];
  defaultVoice: string;
  format: string;
  contentType: string;
  instructions: string;
  supportsInstructions: boolean;
  speed?: number;
};

export function ttsApiConfig(): TtsApiConfig {
  const voices = String(process.env.TTS_API_VOICES ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
  const list = [...new Set(voices.length ? voices : OPENAI_VOICES)];
  const requestedDefault = String(process.env.TTS_API_DEFAULT_VOICE ?? "").trim();
  const rawFormat = String(process.env.TTS_API_FORMAT ?? "mp3").toLowerCase().trim();
  const format = AUDIO_FORMATS[rawFormat] ? rawFormat : "mp3";
  const speed = Number(process.env.TTS_API_SPEED);
  return {
    baseUrl: (process.env.TTS_API_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/+$/, ""),
    apiKey: process.env.TTS_API_KEY?.trim() || "",
    model: process.env.TTS_API_MODEL?.trim() || "gpt-4o-mini-tts",
    voices: list,
    defaultVoice: list.includes(requestedDefault) ? requestedDefault : list[0],
    format,
    contentType: AUDIO_FORMATS[format],
    instructions: process.env.TTS_API_INSTRUCTIONS?.trim() || "",
    supportsInstructions: /^(1|true|yes)$/i.test(process.env.TTS_API_SUPPORTS_INSTRUCTIONS?.trim() || "") || (process.env.TTS_API_SUPPORTS_INSTRUCTIONS === undefined && /gpt-4o-mini-tts/.test(process.env.TTS_API_MODEL?.trim() || "gpt-4o-mini-tts")),
    speed: Number.isFinite(speed) && speed >= 0.25 && speed <= 4 ? speed : undefined,
  };
}
