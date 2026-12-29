// Read-only log analysis. Never imports application code or calls providers.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const args = process.argv.slice(2);
function option(name) {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error(`Missing value for ${name}`);
  return args[i + 1];
}
const root = path.resolve(__dirname, '..');
const since = option('--since');
if (since && !Number.isFinite(Date.parse(since))) throw new Error('Invalid --since date');
const suppliedLog = option('--log');
const dataDir = path.join(root, 'data', 'campaigns');
const logs = suppliedLog ? [path.resolve(suppliedLog)] : fs.readdirSync(dataDir, { withFileTypes: true })
  .filter(e => e.isDirectory()).map(e => path.join(dataDir, e.name, 'debug.log')).filter(p => fs.existsSync(p));
const turns = [];
const sources = [];
const requests = [];
let unfinishedStarts = 0;
for (const file of logs) {
  const content = fs.readFileSync(file, 'utf8');
  sources.push({ file: path.relative(root, file).replaceAll('\\', '/'), sha256: crypto.createHash('sha256').update(content).digest('hex') });
  let current;
  for (const line of content.split(/\r?\n/)) {
    const stamp = line.match(/^\[([^\]]+)\]/)?.[1];
    if (!stamp || !Number.isFinite(Date.parse(stamp))) continue;
    const requestEvent = line.match(/\[INFO\] \[Narration\] Action request finished \| (\{.*\})\s*$/);
    if (requestEvent) {
      try {
        const event = JSON.parse(requestEvent[1]);
        if (!since || Date.parse(stamp) >= Date.parse(since)) requests.push({ endedAt: stamp, requestId: event.requestId, durationMs: event.durationMs, lockWaitMs: event.lockWaitMs });
      } catch { /* Ignore malformed log fragments. */ }
    }
    if (line.includes('[runDungeonMaster] Called by:')) {
      if (current) unfinishedStarts++;
      const kind = line.includes('Called by: Enemies.') ? 'enemy'
        : line.includes('Start the couch campaign now.') ? 'opening'
        : /new player|rejoined|disconnected from the game/i.test(line) ? 'presence'
        : line.includes('Called by: The Party.') ? 'exploration' : 'other';
      current = { source: sources.length - 1, startedAt: stamp, kind, steps: [], phaseMs: {}, toolExecutions: {}, toolPending: {}, toolDurationMs: {}, invalidNarrations: 0, retries: 0 };
    }
    if (!current) continue;
    if (line.includes('narrate_turn (turn terminator)') && line.includes('argument parse FAILED')) current.invalidNarrations++;
    const execution = line.match(/\[Tool Call\] Executing (\w+) with args:/);
    if (execution) {
      const name = execution[1];
      current.toolExecutions[name] = (current.toolExecutions[name] || 0) + 1;
      current.toolPending[name] = Date.parse(stamp);
    }
    const result = line.match(/\[Tool Result\] (\w+) returned:/);
    if (result && current.toolPending[result[1]] !== undefined) {
      const name = result[1];
      current.toolDurationMs[name] = (current.toolDurationMs[name] || 0) + Date.parse(stamp) - current.toolPending[name];
      delete current.toolPending[name];
    }
    const event = line.match(/\[(INFO|WARN|ERROR)\] \[Narration\] (.*?) \| (\{.*\})\s*$/);
    if (!event) continue;
    let data;
    try { data = JSON.parse(event[3]); } catch { continue; }
    if (event[2] === 'Turn started') { current.turnId = data.turnId; current.features = data.features; }
    if (event[2] === 'Turn phase' && typeof data.phase === 'string' && Number.isFinite(data.durationMs)) {
      current.phaseMs[data.phase] = (current.phaseMs[data.phase] || 0) + data.durationMs;
    }
    if (event[2] === 'Provider responded') {
      current.steps.push({ step: data.step, durationMs: data.durationMs, tools: data.tools || [], toolCalls: data.toolCalls, inputChars: data.inputChars, toolChars: data.toolChars, preparedCheck: data.preparedCheck, usage: data.usage });
    }
    if (event[2] === 'Provider retry') current.retries++;
    if (!['Turn completed', 'Turn failed'].includes(event[2])) continue;
    const providerMs = current.steps.reduce((n, s) => n + (Number.isFinite(s.durationMs) ? s.durationMs : 0), 0);
    const toolOnlySteps = current.steps.filter(s => s.tools.length && !s.tools.includes('narrate_turn'));
    const diceOnlySteps = toolOnlySteps.filter(s => s.tools.every(t => ['roll_dice', 'resolve_attack'].includes(t)));
    const shape = current.kind === 'opening' ? 'opening' : current.kind === 'enemy' ? 'enemy'
      : current.invalidNarrations ? 'narration-repair'
      : current.steps.some(s => s.preparedCheck) ? 'prepared-check'
      : current.toolExecutions.roll_dice || current.toolExecutions.resolve_attack ? 'dice-turn'
      : toolOnlySteps.length ? 'other-tool-turn' : 'narration-only';
    const record = {
      source: current.source, startedAt: current.startedAt, endedAt: stamp, kind: current.kind, shape,
      turnId: data.turnId || current.turnId, features: current.features, phaseMs: data.phaseMs || current.phaseMs,
      outcome: event[2] === 'Turn completed' ? 'completed' : 'failed', model: data.model || 'unknown',
      durationMs: data.durationMs, providerMs, unassignedMs: data.durationMs - providerMs,
      toolOnlyProviderMs: toolOnlySteps.reduce((n, s) => n + s.durationMs, 0),
      diceOnlyProviderMs: diceOnlySteps.reduce((n, s) => n + s.durationMs, 0),
      invalidNarrations: current.invalidNarrations, retries: current.retries,
      toolExecutions: current.toolExecutions, toolDurationMs: current.toolDurationMs, steps: current.steps
    };
    if (!since || Date.parse(record.startedAt) >= Date.parse(since)) turns.push(record);
    current = undefined;
  }
  if (current) unfinishedStarts++;
}
function stats(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return { n: 0 };
  const n = sorted.length;
  return { n, min: sorted[0], median: n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2,
    p95: sorted[Math.ceil(n * .95) - 1], max: sorted[n - 1], mean: sorted.reduce((a, b) => a + b, 0) / n };
}
function summarize(records) {
  const phases = new Set(records.flatMap(t => Object.keys(t.phaseMs || {})));
  return { durationMs: stats(records.map(t => t.durationMs)), providerMs: stats(records.map(t => t.providerMs)),
    unassignedMs: stats(records.map(t => t.unassignedMs)), stepCount: stats(records.map(t => t.steps.length)),
    firstRequestContentChars: stats(records.map(t => t.steps[0]?.inputChars + t.steps[0]?.toolChars)),
    phaseMs: Object.fromEntries([...phases].map(phase => [phase, stats(records.map(t => t.phaseMs?.[phase]))])),
    invalidNarrations: records.reduce((n, t) => n + t.invalidNarrations, 0) };
}
const completed = turns.filter(t => t.outcome === 'completed');
const groups = {};
for (const t of completed) (groups[`${t.model}/${t.shape}`] ||= []).push(t);
const report = {
  schemaVersion: 1, generatedAt: new Date().toISOString(), since: since || null, sources,
  caveats: [
    'Historical recorded DM invocation durations, not a fresh benchmark of the current checkout.',
    'Unassigned time includes uninstrumented stage correction, TTS preparation, tool execution, storage, and other overhead; it cannot be attributed to one feature.',
    'Each enemy invocation is separate; an API request can include player and enemy invocations plus lock wait.',
    'No client polling, presentation, voice playback, player lock-in waiting, or complete background readiness timing.',
    'Small samples, log gaps, changed providers, retries, and different turn content limit comparisons.',
    'Tool names on provider events may be capped by application logging; tool execution lines are counted separately.'
  ],
  unfinishedStarts, failedTurns: turns.length - completed.length,
  requestTiming: { durationMs: stats(requests.map(r => r.durationMs)), lockWaitMs: stats(requests.map(r => r.lockWaitMs)) }, requests,
  summary: { allCompleted: summarize(completed), withoutOpening: summarize(completed.filter(t => t.kind !== 'opening')),
    byModelAndShape: Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, summarize(v)])) }, turns
};
const compareFile = option('--compare');
if (compareFile) {
  if (!since) throw new Error('--compare requires --since to avoid mixing old baseline turns into the new sample');
  const before = JSON.parse(fs.readFileSync(path.resolve(compareFile), 'utf8'));
  report.comparison = { warning: 'Unpaired descriptive comparison only. Match rules, fixtures, model, output length, voice settings, and network conditions before claiming causal savings.', groups: {} };
  for (const [key, after] of Object.entries(report.summary.byModelAndShape)) {
    const previous = before.summary.byModelAndShape[key];
    if (!previous?.durationMs.n || !after.durationMs.n) continue;
    const saved = previous.durationMs.median - after.durationMs.median;
    report.comparison.groups[key] = { beforeN: previous.durationMs.n, afterN: after.durationMs.n,
      medianBeforeMs: previous.durationMs.median, medianAfterMs: after.durationMs.median,
      medianSavedMs: saved, medianSavedPercent: previous.durationMs.median ? saved / previous.durationMs.median * 100 : null };
  }
}
const output = option('--out');
if (output) fs.writeFileSync(path.resolve(output), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ output: output || null, sources: sources.length, completedTurns: completed.length,
  failedTurns: report.failedTurns, unfinishedStarts, requestTiming: report.requestTiming, summary: report.summary, comparison: report.comparison }, null, 2));
