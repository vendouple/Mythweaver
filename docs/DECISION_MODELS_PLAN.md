# Decisions API optimization plan

> Update, 26 October 2026: separate Decisions inference has been retired from campaign direction. See [the implemented campaign repair](CAMPAIGN_DIRECTION_REPAIR_PLAN.md) for the current main-storyteller scene/music contract and validation. Decisions enablement descriptions below are historical.

Reviewed: 25 October 2026. Status: initial implementation verified offline with mocked providers. Adding the separate Decisions key automatically enables the implemented Decisions helpers and combined attack shortcut, as requested; individual false overrides remain available. No paid Decisions inference or measured live speedup yet.

Follow-up: [Full-turn audit and timing baseline](TURN_OPTIMIZATION_AUDIT.md) covers action checks, conditional attack/damage resolution, enemy phases, state batching, voice preparation, measured historical timings, and the before/after comparison procedure.

## Recommendation

Introduce OpenAI Decisions as an optional specialist for bounded stage and backdrop judgments. Start with the existing stage-director correction call, which blocks turn completion. Keep the host-selected narration model responsible for story, dialogue, novel descriptions, tool arguments, and interpreting dice outcomes.

This recommendation assumes “decision models” means the new typed-decision category, using OpenAI's API as the initial provider. A similarly named independent service also exists; its contract is different and should not be treated as a drop-in replacement.

## Verified capabilities

The [official Decisions guide](https://developers.openai.com/api/docs/guides/decisions) currently documents `POST /v1/decisions` with `gpt-6-luna`. It evaluates text, JSON, images, and conversation/tool history. Answers are predicates, choices, or rubric scores, with probabilities; it does not generate arbitrary prose or tool arguments. Independent questions can share a request (up to 400); dependent questions require another request. Files and raw audio are unsupported. Image inputs must be supplied explicitly.

OpenAI advertises about 10x faster decisions than Responses; this is not a measured Mythweaver speedup. The documented uncached input price is $0.10 per million tokens, with no output charge; cache and regional pricing differ. See the [request reference](https://developers.openai.com/api/reference/resources/decisions/methods/create) for the exact schema.

## Original application findings (before implementation; baseline line references)

- `src/lib/aqua/chat.ts:422`: `runDungeonMaster` runs a generative tool loop, then applies the final structured narration. Ordinary turns allow 16 steps by default; opening turns allow at least 24. These are ceilings, not measured step counts.
- `src/lib/aqua/chat.ts:1810`: `reconcileStageDirection` calls the selected narration model to choose mood, intensity, and combat state. The main turn awaits this before saving and queuing maintenance. It skips when both ambience and combat were already handled, or there are no beats.
- `src/lib/aqua/chat.ts:1948`: `chooseBackdrop` uses a generative tool call for keep/reuse/new, an existing image ID, and optionally a new prompt. Automatic reconciliation runs in `queuePostTurnMaintenance` after the turn save; host Nudge also uses this selector. Thus faster backdrop selection primarily improves visual readiness and cost, not the main turn wait.
- `src/lib/aqua/chat.ts:2322`: housekeeping already uses deterministic thresholds and an optional fast generative model. Its summaries require text generation.
- `src/lib/aqua/chat.ts:2153`: `toolsForTurn` currently only removes an already-selected music theme. Broad tool routing is a later possibility, not the first change.
- `src/lib/aqua/client.ts`: transport targets OpenAI-compatible chat completion providers. A compatible chat endpoint does not establish support for `/decisions`; give Decisions its own endpoint and credentials.
- Current comments restrict the fast model to housekeeping after poor small-model direction in playtesting. A dedicated Decisions path must earn its exception through evaluation; do not silently repurpose `FAST_MODEL`.
- Existing local edits affect chat, tool registry, and tests. Preserve and integrate with them when implementation starts.

## Phase 1: stage correction

Replace the generative `direct_stage` correction with one Decisions request containing independent questions:

| Question | Output | Application behavior |
| --- | --- | --- |
| What mood fits these beats? | choice: keep + existing directable moods | Apply only when the DM did not already set ambience |
| What combat transition is supported? | choice: keep/start/end | Apply only when the DM did not already touch combat, with existing server checks |

Initially retain intensity when appropriate or use the existing 0.6 default for changed mood. Add a rubric-based intensity question only if playtesting shows value; a score is not an arbitrary float generator.

Provide a compact authoritative snapshot: fresh beats, scene and location ID, current mood, current combat mode, relevant NPC names/status/HP, and explicit evidence rules. Mood and combat remain independent: threats, ominous music, pursuit, and environmental HP do not establish an engaged hostile. Living tracked HP alone is not hostility. Continue using `startCombat`, `endCombat`, and existing location checks to apply validated answers.

Omit questions whose concern the DM already handled. On uncertainty or invalid output, use keep; for a combat change that needs review, permit the old director only within an explicit remaining latency budget. Preserve non-fatal handling. Do not replace a slow call with an unbounded chain of fallback calls.

## Phase 2: backdrop selection

Use one choice over concrete actions: `keep`, `new`, and `reuse:<image-id>` for each eligible saved background. This selects mode and asset together without inventing IDs or relying on one question's answer inside another question. Validate the chosen ID against the snapshot.

For keep/reuse, no generative call is needed. For new, ask the existing generative model for a vivid image prompt, then use the current image pipeline. Measure the new-image branch separately because it adds a decision ahead of prompt generation. Retain the current cheap similarity gate and background execution. Do not add an obligatory decision to every DM turn.

For host Nudge, exclude keep and the currently displayed image from reuse candidates so the action visibly changes the backdrop. Preserve the existing force fallback.

Start with stored prompts as evidence. The model cannot inspect saved pixels merely from an asset ID or localhost URL. Later, optionally provide image bytes for genuinely ambiguous visual comparisons, after measuring the added latency and input cost.

Background results must be applied under the campaign lock to a fresh campaign. Check campaign status, focused location, scene, turn/revision, and pre-request image state so an older job cannot overwrite a newer backdrop, including a later turn in the same scene. Reuse existing async image-job and duplicate-portrait protections.

## Phase 3: investigate only after the first two prove useful

- Context relevance: rank older notes or NPC records for inclusion, while always retaining authoritative current location, players, active enemies, unresolved consequences, rules, and recent dice facts. Fetching omitted facts later can erase any savings.
- Tool families: classify likely needs such as travel, dice, inventory, or ambience. Prefer advisory hints first. If tools are later filtered, keep essential tools and an explicit expansion path; an omitted tool must not make a legal action impossible.
- Do not add model calls for deterministic housekeeping eligibility, numeric HP math, turn order, or rolling dice.
- Keep summaries, NPC creation, story beats, player choices, new visual prompts, and end credits on a generative model. Do not automatically end campaigns or decide player actions through a classifier.

## Integration and failure behavior

1. Add an isolated server-side Decisions client, with explicit `DECISION_API_KEY`, `DECISION_BASE_URL`, and `DECISION_MODEL`. The user's selected activation behavior is automatic when the key is supplied, with optional per-feature false overrides. Existing behavior works without configuration. Do not inherit an arbitrary narration-provider key or send chat-specific options such as `reasoning_effort`.
2. Validate answer names, types, finite probability bounds, allowed choices, refusals, and missing/duplicate answers before applying results. Decisions proposes; application code controls mutations.
3. Use a short total deadline (initial proposal: 2 seconds), abort on expiry, and avoid repeated interactive retries. Tune from measured tail latency. Add a cooldown after repeated provider failures and preserve the existing fallback path when disabled.
4. Calibrate separate thresholds for music and combat on labeled gameplay examples. Model confidence alone is not proof of correctness. Combat needs stricter evidence because a wrong transition changes gameplay.
5. Log duration, model, token usage, probability distribution, fallback reason, and accepted/rejected decision, without credentials. Record end-to-end turn readiness and backdrop readiness separately.
6. Only use prompt caching when actual shared input warrants it. Do not pad small requests to reach the caching threshold.

## Evaluation and rollout

First collect baseline timings and a human-reviewed fixture set spanning quiet dialogue, threats without attack, ambush, surrender, dead foes, allies with HP, split parties, same-scene changes, repeated backdrops, new scenes, Nudge, and explicit DM stage choices. Use representative saved turns read-only; never replay mutations against live campaign data.

Add focused mocked regressions in the existing stage/image suites for valid decisions, uncertainty, refusals, timeouts, unsupported endpoints, malformed responses, and stale background results. Run `npm test`, `npm run typecheck`, and `npm run lint` when implementation exists.

Then run optional shadow decisions alongside the current behavior without applying them. Compare against reviewed labels, not just the old model's answers. Measure median and p95 decision time, full turn time, fallback rate, incorrect combat transitions, backdrop reuse accuracy, and cost per turn.

The user requested that adding the key enable all implemented features automatically. Optional per-feature false overrides support isolated comparisons and rollback. Validate faster end-to-end behavior on representative turns and no incorrect combat changes in the labeled regression set; held-out live play remains necessary. A success in this fixture set is not a guarantee of future accuracy.

Expected benefit: remove a generative stage-director round trip from eligible turns and avoid generative backdrop selection for keep/reuse. Total speedup remains unmeasured and will be limited by narration, tool steps, image generation, and voice preparation.
