# Full-turn optimization audit and timing baseline

> Update, 26 October 2026: separate Decisions inference has been retired from campaign direction. See [the implemented campaign repair](CAMPAIGN_DIRECTION_REPAIR_PLAN.md) for the current main-storyteller scene/music contract and validation. Decisions enablement descriptions below are historical.

Reviewed 25 October 2026. The baseline below remains historical. An initial opt-in implementation now covers Decisions stage/backdrop selection, compound rules-light attack tools, request/phase timing, and stale-backdrop protection. No paid inference run or measured live speedup yet.

Adding the separate `DECISION_API_KEY` automatically enables the implemented helpers and attack shortcut, per the user's requested activation behavior. `DECISION_STAGE_ENABLED`, `DECISION_BACKDROP_ENABLED`, and `COMPOUND_ATTACKS_ENABLED` are optional overrides (blank = automatic, false = disabled). Decisions has an independent base URL/key, answer validation, total timeout, and failure cooldown. Clear `[DMaster]` console progress includes the active model, Decisions start/result/timeout/cooldown, dice, enemy-phase/initiative transitions, and timing totals. The attack tool still receives its established profile from the generative DM; it does not yet automate free-text check classification or enemy tactics. Unknown/full-5e mechanics retain the normal tools. Initiative and real dice remain server-owned. Speech is now API-only with persistent narrator/character voices and a spoiler-hidden cast panel. The extra TTS text-rewrite call was removed; context/tool pruning remains planned.

Offline regression checks demonstrate a supported stage correction needing one fewer generative call, reuse selecting an existing image without generation, conditional damage only after a hit, duplicate-strike receipts, authoritative HP after final narration, and rejection of stale background results. These establish behavior and call reduction, not real network latency savings. Thresholds remain provisional until calibrated on labeled gameplay.

## Main finding

The bigger opportunity is to remove generative planning round trips before narration. Dice generation and initiative are already cheap server operations. Decisions can select a bounded interpretation or a prepared resolution plan; code can execute it and give the storyteller authoritative results in one request. Keep the generative fallback for novel, ambiguous, or complex actions.

This extends [the Decisions integration plan](DECISION_MODELS_PLAN.md). Implement measurement first, stage correction as the smallest initial replacement, then simple action resolution as the largest measured opportunity. Enemy automation requires more structured state before it is safe to enable.

## Recorded baseline

Source: one saved campaign's `debug.log`, 21 October 2026, using `z-ai/glm-5.3`. These timings describe that recorded run, not a live benchmark of today's edited checkout. There are 12 completed invocations, no recorded failed or unfinished invocations, and no enemy-phase invocation in this sample. Some invocations include presence/setup work rather than ordinary player actions.

| Recorded invocation type | Count | Median | Range |
| --- | ---: | ---: | ---: |
| All except opening | 11 | 34.12 s | 24.45–40.58 s |
| Narration only, without malformed-output retry | 4 | 26.62 s | 24.45–36.22 s |
| Dice turns | 4 | 35.13 s | 30.83–40.58 s |
| Narration requiring an argument retry | 2 | 37.17 s | 34.95–39.40 s |
| Other tool turn | 1 | 34.04 s | 34.04 s |
| Opening | 1 | 68.98 s | 68.98 s |

Four dice turns spent 7.87, 9.28, 8.55, and 10.21 seconds on generative calls that only requested rolls. Actual roll-tool execution, including its logged application work, took 10–23 milliseconds per turn. One of these turns then spent another 8.17 seconds asking the model to submit a state update.

Two malformed `narrate_turn` calls caused additional model calls taking 11.24 and 14.69 seconds. This is an output-contract issue; another decision call would not fix it. Existing local edits may already affect this failure path, so remeasure before attributing a new improvement.

Across non-opening turns, the median sum of main model calls was 26.15 seconds. The median unassigned remainder was 8.17 seconds (6.08–10.13 seconds). These medians do not add to the median total because they are different distributions. The remainder includes stage correction, voice preparation, tools, storage, and other uninstrumented work; it is not a measured stage-director duration.

The newest recorded turn completed at 18:25:33 on 21 October, Asia/Jakarta:

| Part | Recorded time |
| --- | ---: |
| Generative call deciding/requesting a check | 10.206 s |
| Dice tool execution | 0.019 s |
| Generative final narration | 17.834 s |
| Remaining work, excluding the dice execution above | 6.060 s |
| Total invocation | 34.119 s |

Timing starts inside `runDungeonMaster`; it excludes earlier request lock wait and exploration lock-in waiting. Background images and voice playback may finish later. On the last player in combat, the same HTTP request awaits an additional enemy DM invocation. Therefore one logged DM turn is not necessarily one complete user wait.

## Work allocation

| Work | Best owner | Proposed change and limitation |
| --- | --- | --- |
| Can this actor act, and is it their turn/location? | Code | Existing guards already do this; no model needed |
| Does this declared attempt need a roll? | Decisions with rules | Select routine success / uncertain check / impossible / needs DM interpretation; respect configured roll mode and established outcomes |
| Which existing target, ability, item, or exit is meant? | Decisions for ambiguity; code for explicit IDs | Select only visible, legal candidates; include unknown/clarify; do not invent entities |
| DC, advantage, damage profile | Prepared rules + bounded selection | Use authored or previously established profiles; let the DM handle novel mechanics |
| Dice, success tier, difficulty bias | Code | Reuse existing dice and outcome functions; apply difficulty once |
| Attack → hit → damage → HP | Code for supported profiles | One conditional resolution operation replaces repeated model round trips |
| Enemy intent and target | Decisions over legal action bundles | Only known encounter enemies and supported actions; exceptional tactics stay generative |
| Enemy/player order, skip disabled actors, round and spotlight rotation | Code | Existing scheduler already handles player order and enemy slot; preserve it |
| Damage, healing, resources, downed gates | Code for defined mechanics | Apply validated numeric deltas atomically; no model arithmetic |
| Mood/combat correction | Decisions | Replace existing post-turn generative director with separate questions |
| Keep/reuse/new backdrop | Decisions | Select an existing image or new; prompt writing still requires generation |
| State updates that need no intermediate tool result | Final narrator payload | Avoid standalone update calls when final player/NPC updates already express the same result |
| Existing notes and NPC relevance | Code first, Decisions if useful | Filter by location/references; retain necessary rules, active threats, facts, unresolved state |
| New NPCs, novel consequences, descriptions, conversation and choices | Generative model | Main storyteller retains these responsibilities |
| Speech text cleanup | Code by default | Evaluate bypassing optional fast-model rewrite; Decisions cannot rewrite text |
| Summary eligibility, duplicate checks, image-job eligibility | Code | Existing predicates/counters suffice; do not replace them with API calls |

## Action resolution design

1. Represent supported controller actions with a server-owned action ID and resolution specification, separate from their visible label. Preserve natural-language custom actions. Suggestions are not proof that an action is legal: revalidate against current state when submitted.
2. For free text, construct legal candidates from the current actor, owned abilities/items, actual targets, zones, objects, and exits. Decisions chooses a complete prepared action bundle or `needs_dm`, rather than generating arbitrary arguments. If the target changes the legal check, encode target+check together or use another request; independent questions cannot consume each other's answers.
3. For simple checks, classify plausibility and uncertainty, select an allowed check profile, then execute the existing server dice code before asking for narration. Known explicit action IDs can bypass Decisions entirely. Honor prior settled uncertainties so repeated equivalent attempts do not reroll.
4. Give the narrator a compact resolution receipt: actor, attempted action, target, approved rules, real dice, outcome, changes, and unresolved consequences. The storyteller still decides creative consequences when the profile does not define them. Remove already-completed mechanical work from its instructions for that turn so it does not reroll or reapply damage.
5. For unsupported actions, low-confidence selections, full-rules interactions without implemented rules, reactions, or novel effects, return to the existing generative tool loop. Do not pre-roll speculative checks; persist receipts by action ID so retries never reroll settled results or spend resources twice.

Start with ordinary skill checks and known rules-light attacks. Full D&D cannot be inferred from the current loose strings for abilities and inventory; reactions, saving throws, concentration, resistances, critical damage, and resource costs require explicit supported rules or the current DM path.

### Compound attack resolution

Add a bounded server operation accepting a validated attacker, target, and established attack profile. It rolls to hit, judges the real outcome, conditionally rolls damage, applies approved modifiers, clamps HP, applies defined conditions, and emits dice events in order. Damage is rolled only after a real hit. Define partial-hit behavior explicitly for rules-light mode. Do not put attack and damage on independent model questions or narrate before knowing their actual results.

This can work in two increments: first expose the compound operation as a generative tool (one planning call instead of attack, damage, and HP planning calls); then let Decisions select known profiles so supported attacks need just one final narration call. Preserve intermediate results for dependent effects and interrupt the operation when a supported reaction requires a choice.

### Enemy phases and sequence

`advanceCombatAndRunEnemies` currently runs a second full DM turn at the enemy slot; the main route awaits it after the last player. The scheduler itself is code and should stay code. Do not reorder players or change the game's players-then-enemies convention for a performance improvement.

There is a prerequisite: `start_combat.enemyIds` currently relocates foes but does not persist an encounter enemy roster in `TurnState`; live NPCs have free-text status and no reliable structured hostility flag. Persist encounter membership and team/hostility before automatically choosing enemies. HP, proximity, ominous descriptions, and the private cast plan are insufficient evidence that an NPC participates in this fight.

For each confirmed, able hostile, build legal attack/move/defend/retreat bundles using established stats and tactics. Decisions can choose among these. Execute actions in the established enemy order, revalidating life, location, target eligibility, range, and remaining resources after each result. Replan a dependent enemy action if an earlier action changes its legality; never resolve it using a stale target snapshot. Generate one coherent account after the phase's real results. Taunts and unusual abilities remain the storyteller's job.

If all encounter foes are deterministically dead, fled, or disabled with no unresolved threats, code may end combat under defined encounter rules. This must not automatically end the campaign or suppress an outstanding reaction or narrative ending. Ambiguous surrender/retreat interpretation may use Decisions; unsupported cases go to the DM.

No enemy timing projection is claimed from the current logs because there are zero recorded enemy invocations. Model the last-player wait as player-resolution time + enemy-resolution time + request overhead until measured separately.

## Other reductions in model work

- **State batching:** put final HP/inventory/condition changes in `narrate_turn` when no subsequent tool needs them. Keep pre-combat NPC seeding or prerequisite location changes before the tools that need those facts. For server-resolved actions, attach authoritative receipts and reject contradictory final state updates.
- **Voice preparation:** `startTtsForTurn` awaits voice discovery and optional `prepareTtsChunks` generation before the final save. That rewrite has an 8-second default per-attempt timeout. Measure its actual cost; try deterministic cleanup first. A separate background preparation path needs turn/batch identity and a clear client-ready state so playback cannot mix turns. Do not label the current unassigned time as all TTS.
- **Narration contract:** simplify the final payload and use a supported constrained schema where the selected provider actually supports it. Retain validation and a bounded repair path. Aim to prevent the observed 11–15 second retries without accepting malformed arrays or missing story beats.
- **Context:** keep authoritative current scene, actor/target sheets, rules, recent actions/dice, and unresolved threads. Avoid resending irrelevant distant NPCs and duplicate state. Log input size and token usage first; do not promise latency savings from fewer characters alone.
- **Tools:** only filter to a supported action family after classification, retain needed utilities and a way to expand. On a narration-only receipt, offer the final narration contract and any genuinely needed creative tools. An extra router call is worthwhile only when it removes more work than it adds.
- **Parallel work:** overlap only independent read-only classification or generation using the same committed snapshot. Campaign mutations, dependent dice, NPC death checks, and combat transitions remain ordered. Automatic backdrop, portraits, and housekeeping are already background jobs.

## Timing projections, not measured improvements

For the newest recorded turn, assume the whole 10.206-second roll-planning call can be replaced, the check is supported, no fallback occurs, and all other work is unchanged:

`projected total = 34.119 s - 10.206 s + measured replacement cost`

| Assumed replacement cost, including Decisions | Projected total | Projected saving |
| --- | ---: | ---: |
| 0.2 s | 24.113 s | 10.006 s (29.3%) |
| 0.5 s | 24.413 s | 9.706 s (28.4%) |
| 2.0 s | 25.913 s | 8.206 s (24.1%) |

These are sensitivity calculations, not a forecast of Decisions latency or proof of equivalent outcomes. The check's exact DC and interpretation are not currently an authored reusable profile. They must be preserved or deliberately evaluated before treating this turn as eligible. More narration may still be needed for a creative consequence.

Across the four recorded dice turns, replacing only their dice-planning call with a hypothetical 0.5-second resolution produces 23.47, 27.37, 32.53, and 24.41 seconds, versus the recorded 30.83, 36.15, 40.58, and 34.12 seconds. Do not add further stage/TTS estimates to this calculation until those stages have separate timings. The 8.17-second separate update in one turn is an additional candidate, not automatically removable work.

## Before/after measurement contract

The frozen [baseline JSON](turn-timing-baseline-2026-10-25.json) contains timing metadata and source-log hashes, without action prose, player names, or model reasoning. The read-only script `scripts/turn-timing-report.cjs` regenerates reports from campaign debug logs and can compare a later time window with this snapshot. Reports do not call an API or mutate campaign saves.

```powershell
node scripts/turn-timing-report.cjs --out scratch/turn-timing-current.json
# Set --since to the actual UTC time the new implementation was enabled.
node scripts/turn-timing-report.cjs --since 2026-10-26T00:00:00Z --compare docs/turn-timing-baseline-2026-10-25.json --out scratch/turn-timing-after.json
```

The comparison requires a new-window start to avoid mixing baseline turns into the after sample. Its existing model/shape groups are descriptive, not paired trials: eliminating a repair or moving rolls outside the model can change the group. Add stable scenario IDs and pre-resolution action categories for causal comparison.

Before implementation, add correlated request/turn/phase IDs and timing spans for request receipt, campaign-lock acquisition, planning/Decisions, each provider call, actual tool execution, final narration, stage correction, TTS lookup/preparation, first committed playable turn, enemy phase, and background image/voice readiness. Record token usage and payload size, repair/fallback rates, enabled flags, model/provider, build ID, and voice settings. This separates thinking/model work from queueing, transport, storage, presentation, and background readiness.

Use isolated campaign copies and a fixed scenario suite: quiet conversation, ordinary check, impossible attempt, settled repeated check, attack hit/miss, damage with condition, multiple players, last player plus enemies, death mid-enemy phase, disabled/allied NPCs, split locations, and unsupported full-rules mechanics. Use injected deterministic dice for offline correctness tests; never replace live randomness. Run baseline and optimized modes on the same fixtures with the same narration model/settings and comparable output length. Alternate ordering to reduce provider-load bias; report sample counts and median/p95, with failures/timeouts retained. Distinguish cold and warm cache runs.

The existing historical sample is useful for prioritization but too small for reliable tail-performance claims. Collect at least 20–30 repetitions per representative supported scenario where practical, and report uncertainty. Measure eligible and fallback actions separately and the overall real action mix, so selection does not exaggerate savings. Attribute savings one feature at a time and then measure the combined configuration; overlapping gains must not be added twice.

Acceptance requires preserved gameplay outcomes and event order, no duplicate rolls/resource spending, and improved total playable-turn latency. Report story readiness, last-player-plus-enemies readiness, and image/voice readiness separately. If no supported operation replaces a generative call, an added Decisions request can make a turn slower.
