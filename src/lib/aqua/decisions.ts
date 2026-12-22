import { compoundAttacksEnabled } from "@/lib/campaign/direction";
import { createHash } from "node:crypto";
import { logCampaignEvent } from "@/lib/campaign/store";
import { dmProgress, seconds } from "./progress";

export type DecisionChoice = { value: string; description: string };
export type DecisionQuestion = { type: "choice"; name: string; instructions: string; choices: DecisionChoice[] };
export type DecisionAnswer = { choice: string; confidence: number; probabilities: Array<{ value: string; probability: number }> };
type DecisionResult = { status: "ok" | "unconfigured" | "cooldown" | "error"; answers: Record<string, DecisionAnswer | null> };

function bounded(raw: string | undefined, fallback: number, min: number, max: number): number {
  const value = raw?.trim() ? Number(raw) : NaN;
  return Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
}

export function decisionConfig() {
  const apiKey = process.env.DECISION_API_KEY?.trim() || "";
  const baseUrl = (process.env.DECISION_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/+$/, "");
  const native = process.env.DECISION_API_FORMAT === "systemone" ||
    (process.env.DECISION_API_FORMAT !== "openai" && /^https?:\/\/(?:staging\.)?gen\.pollinations\.ai\/alpha$/i.test(baseUrl));
  return {
    // Separate credentials by design: never leak the narration key to another host.
    baseUrl,
    format: native ? "systemone" : "openai",
    apiKey,
    model: process.env.DECISION_MODEL?.trim() || "gpt-6-luna",
    stage: false,
    backdrop: false,
    compoundAttacks: compoundAttacksEnabled(),
    timeoutMs: bounded(process.env.DECISION_TIMEOUT_MS, 2000, 100, 30000),
    moodThreshold: bounded(process.env.DECISION_MOOD_THRESHOLD, 0.8, 0.5, 1),
    combatThreshold: bounded(process.env.DECISION_COMBAT_THRESHOLD, 0.95, 0.8, 1),
    backdropThreshold: bounded(process.env.DECISION_BACKDROP_THRESHOLD, 0.85, 0.5, 1)
  };
}

// One active configuration, bounded memory. A key/host/model change resets the circuit.
let circuit = { fingerprint: "", failures: 0, until: 0 };
const empty = (status: DecisionResult["status"]): DecisionResult => ({ status, answers: {} });

function parseAnswers(raw: unknown, questions: DecisionQuestion[]): Record<string, DecisionAnswer | null> {
  const answers = (raw as { answers?: unknown })?.answers;
  if (!Array.isArray(answers) || answers.length !== questions.length) throw new Error("invalid_answers");
  const found = new Map<string, Record<string, unknown>>();
  for (const answer of answers) {
    if (!answer || typeof answer !== "object" || typeof answer.name !== "string" || found.has(answer.name)) throw new Error("invalid_answers");
    found.set(answer.name, answer);
  }
  const parsed: Record<string, DecisionAnswer | null> = {};
  for (const question of questions) {
    const answer = found.get(question.name);
    if (!answer) throw new Error("invalid_answers");
    if (answer.type === "refusal") { parsed[question.name] = null; continue; }
    const values = new Set(question.choices.map(c => c.value));
    if (answer.type !== "choice" || typeof answer.choice !== "string" || !values.has(answer.choice) ||
      typeof answer.confidence !== "number" || !Number.isFinite(answer.confidence) || answer.confidence < 0 || answer.confidence > 1 ||
      !Array.isArray(answer.probabilities) || answer.probabilities.length !== values.size) throw new Error("invalid_answers");
    let sum = 0;
    const seen = new Set<string>();
    const probabilities: DecisionAnswer["probabilities"] = [];
    for (const item of answer.probabilities) {
      if (!item || typeof item.value !== "string" || !values.has(item.value) || seen.has(item.value) ||
        typeof item.probability !== "number" || !Number.isFinite(item.probability) || item.probability < 0 || item.probability > 1) throw new Error("invalid_answers");
      seen.add(item.value);
      sum += item.probability;
      probabilities.push({ value: item.value, probability: item.probability });
    }
    if (Math.abs(sum - 1) > 0.01) throw new Error("invalid_answers");
    parsed[question.name] = { choice: answer.choice, confidence: answer.confidence, probabilities };
  }
  return parsed;
}

/** No retries; the deadline covers headers AND body. Only sanitized metadata is logged. */
export async function requestDecisions(campaignId: string, purpose: string, input: string, questions: DecisionQuestion[]): Promise<DecisionResult> {
  const config = decisionConfig();
  if (!config.apiKey) return empty("unconfigured");
  const fingerprint = createHash("sha256").update(`${config.baseUrl}\n${config.model}\n${config.apiKey}`).digest("hex");
  if (circuit.fingerprint !== fingerprint) circuit = { fingerprint, failures: 0, until: 0 };
  if (circuit.until > Date.now()) {
    dmProgress(campaignId, "DECISION", `${purpose}: skipped during provider cooldown; keeping current state.`);
    void logCampaignEvent(campaignId, "WARN", "Narration", "Decision skipped", { purpose, reason: "cooldown", model: config.model });
    return empty("cooldown");
  }
  const startedAt = Date.now();
  dmProgress(campaignId, "DECISION", `${purpose}: evaluating ${questions.map(q => q.name).join(", ")} with ${config.model}.`);
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const url = new URL(`${config.baseUrl}/decisions`);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error("invalid_base_url");
    if (!questions.length || questions.length > 400 || new Set(questions.map(q => q.name)).size !== questions.length ||
      questions.some(q => q.choices.length < 2 || q.choices.length > 255 || new Set(q.choices.map(c => c.value)).size !== q.choices.length)) throw new Error("invalid_questions");
    const payload = JSON.stringify(config.format === "systemone"
      ? { model: config.model, state: input, questions: Object.fromEntries(questions.map(q => [q.name,
        { type: "choice", instructions: q.instructions, criteria: Object.fromEntries(q.choices.map(c => [c.value, c.description])) }])) }
      : { model: config.model, input, questions });
    const raw = await Promise.race([
      (async () => {
        const response = await fetch(url.toString(), {
          method: "POST", redirect: "error", signal: controller.signal, cache: "no-store",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.apiKey}` }, body: payload
        });
        // Never include a provider body, which may echo secrets, in errors/logs.
        if (!response.ok) { void response.body?.cancel().catch(() => {}); throw new Error(`http_${response.status}`); }
        return await response.json() as Record<string, unknown>;
      })(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => { controller.abort(); reject(new Error("timeout")); }, config.timeoutMs);
      })
    ]);
    let normalized = raw;
    if (config.format === "systemone" && raw.answers && !Array.isArray(raw.answers) && typeof raw.answers === "object") {
      normalized = { ...raw, answers: Object.entries(raw.answers).map(([name, value]) => {
        const a = value as Record<string, unknown>;
        if (!a || typeof a !== "object") return null;
        return { ...a, name, probabilities: a.probabilities && !Array.isArray(a.probabilities) && typeof a.probabilities === "object"
          ? Object.entries(a.probabilities).map(([value, probability]) => ({ value, probability })) : a.probabilities };
      }) };
    }
    const answers = parseAnswers(normalized, questions);
    dmProgress(campaignId, "DECISION", `${purpose}: answered in ${seconds(Date.now() - startedAt)} — ${Object.entries(answers).map(([name, a]) => `${name}=${a ? `${a.choice} (${Math.round(a.confidence * 100)}% confidence)` : "refused"}`).join(", ")}.`);
    if (circuit.fingerprint === fingerprint) { circuit.failures = 0; circuit.until = 0; }
    const usage = raw.usage as { input_tokens?: unknown } | undefined;
    void logCampaignEvent(campaignId, "INFO", "Narration", "Decision completed", {
      purpose, model: config.model, durationMs: Date.now() - startedAt, requestChars: payload.length,
      inputTokens: typeof usage?.input_tokens === "number" && Number.isFinite(usage.input_tokens) ? usage.input_tokens : undefined,
      answers
    });
    return { status: "ok", answers };
  } catch (error) {
    if (circuit.fingerprint === fingerprint && ++circuit.failures >= 3) circuit.until = Date.now() + 60_000;
    const reason = error instanceof Error && /^(http_\d{3}|invalid_answers|invalid_base_url|invalid_questions|timeout)$/.test(error.message)
      ? error.message : controller.signal.aborted ? "timeout" : "network_or_schema";
    dmProgress(campaignId, "DECISION", `${purpose}: ${reason} after ${seconds(Date.now() - startedAt)}; keeping current state${circuit.until > Date.now() ? "; provider paused for 60s" : ""}.`);
    void logCampaignEvent(campaignId, "WARN", "Narration", "Decision failed", {
      purpose, model: config.model, durationMs: Date.now() - startedAt, reason
    });
    return empty("error");
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Threshold both the selected probability and the distinct confidence field. */
export function acceptedChoice(answer: DecisionAnswer | null | undefined, threshold: number): string | undefined {
  if (!answer || answer.confidence < threshold) return undefined;
  return (answer.probabilities.find(p => p.value === answer.choice)?.probability ?? 0) >= threshold ? answer.choice : undefined;
}

export function choiceQuestion(name: string, instructions: string, choices: DecisionChoice[]): DecisionQuestion {
  return { type: "choice", name, instructions, choices };
}
