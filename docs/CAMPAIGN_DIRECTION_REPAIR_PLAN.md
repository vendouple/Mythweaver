# Campaign direction and dialogue repair plan

Reviewed: 26 October 2026. Original audit and approved implementation record.

Campaign: `campaign_mvnitw8s_pkadmla2` — Gears of the Vanishing Foundry.

## Implementation update — 26 October 2026

Implemented after approval: main-storyteller direction payload and bounded omission repairs; no campaign Decisions calls; deterministic attacks independent of the legacy key; shared revision-aware background jobs with pending/failed display; separate acknowledgement of reviewed versus painted scenes; same-mood track cues with repeat suppression; shared speaker identity and subtitle/audio boundaries; spoken acting delivery and legacy mixed-Act recovery; distinct automatic voices; cancellation and deadlines for stalled speech fetch, synthesis bodies and audio playback.

Validation: 89 passing automated tests, TypeScript, lint with no warnings, production build, and read-only replay of all 64 retained narrative/action/dialogue events from this campaign. The replay preserved every visible word and aligned clip/subtitle IDs; Vane's introduction now uses narrator → Vane → narrator → Vane. No campaign turn was advanced and no paid inference, image or voice generation was used for validation. Actual provider voice quality and physical-speaker playback remain unverified.

The analysis and proposed sequence below are the original audit record, not a statement that implementation is still pending.

## Recommendation

Remove the separate Decisions model from background and music direction. Let the host-selected main narration model own creative direction, with explicit structured output and server validation of execution. Keep a bounded main-model repair pass for omissions. Merely returning to the old director prompts is insufficient: they also lack enough scene evidence and completion tracking.

Do not make a specialist with less context veto a scene change established by the narration. Do not introduce the housekeeping model as a creative director. Combined attack resolution is a separate deterministic feature; decouple its configuration from the Decisions key rather than removing working attack handling incidentally.

## Evidence from this campaign

Sources: local `campaign.json`, complete `debug.log`, existing background image, and a read-only replay of the current speech planner. The retained display history is limited to 80 events, so earlier turns were reconstructed from debug tool responses. No paid provider requests or live browser/audio tests were performed.

### The model is connected but produces no creative corrections

- 13 successful stage Decisions requests and 13 successful backdrop Decisions requests; no logged Decisions failures or cooldown skips in this campaign.
- All 13 applied stage results resolve to mood `keep` and combat `keep`. One request omits mood because the narrator set ambience itself.
- The 12 requested mood judgments select `keep` 11 times and `dread` once. All have confidence below the configured 0.8 acceptance threshold. The one `dread` result matches the mood already playing, so simply lowering the threshold would not establish a useful mood correction here.
- Backdrop selection chooses `keep` 12 times and reuse once. Application resolves these to 8 accepted keeps and 5 uncertain/no-change results. There are zero `new` selections. This is more than a threshold issue: lowering the threshold cannot turn the 12 keep selections into new scenes.
- The main narrator calls `set_ambience` for tense at the opening and dread on arrival at the Foundry. The current dread mood comes from the narrator, not a Decisions correction.
- Successful stage Decisions calls take about 3.8–7.4 seconds in this log and block turn completion. Backdrop Decisions calls take about 2.3–7.1 seconds in detached maintenance. These figures do not establish how fast a replacement main-model pass will be.

### The stale background is demonstrable

The main narrator's scene labels progress through:

1. Private Rail Platform Beneath Brasshaven.
2. Vane's Private Aether Carriage.
3. Foundry Terminus Platform.
4. Freight Platform, Grand Foundry.
5. Freight Descent — Lower Levels.
6. Deep Works Threshold.

The saved live image remains the Foundry terminus generated at 01:14:23 UTC on 26 October (08:14 Jakarta). Its prompt and inspected pixels show an abandoned platform, workbench/cold tea, coats, clock, and foundry doors. By the Deep Works Threshold, the narration describes a lower shaft, a riveted door, and voices beyond it. The terminal platform image has not followed that movement, even though `backdropScene` now says `Deep Works Threshold`.

`chooseBackdrop` receives only `currentScene`, `overview`, ambience, the old prompt, and reuse descriptions. It receives neither the fresh story beats nor a structured physical scene description. Similar industrial vocabulary makes a broadly themed image easy to accept as a physical match. The current image also appears among reuse choices, duplicating the effective keep action.

`applyBackdropDecision` assigns `backdropScene = scene` even for an accepted keep. That records the new scene label against unchanged pixels. It does not prove the image depicts the new location, and subsequent similarity checks can then use a misleading baseline. The overview comparison can also cause repeated reviews without a meaningful visual change.

The main narrator did not explicitly request a new image for the later descent. The evidence therefore establishes failure to catch a narration/image mismatch, not that Decisions cancelled an explicit `generate_image` command. Explicit narrator image tools are handled on a separate path.

### Music has a separate constraint

The TV requests music by mood; the engine retains the current track when the resolved shelf is unchanged and advances near track end. There are six local steampunk tracks in each mood shelf, including tense and dread. Missing music is not the apparent cause.

This campaign's later story may legitimately remain dreadful. A new location does not necessarily need a new mood. Mood choice and track variation need separate controls; forcing a different mood every turn would be a poor fix. Saved server logs cannot prove which track the browser played or whether a particular crossfade succeeded.

### Dialogue has identifiable metadata defects

The saved cast assigns Rook to `en-GB-Emily`, Vane to manual `en-US-Iris`, and narration to `en-GB-Harry`; the characters do not share a configured voice.

Read-only speech-plan replay confirms Rook's explicit dialogue at event `event_mvokna96_e4ndle74` selects Emily. Her mixed action/dialogue at `event_mvokwx8z_1tktsrvi` selects Harry then Emily in the correct order. A universal failure to switch between Rook and Vane is not established by this data.

There are concrete failures around those switches:

- At `event_mvol2w9o_2bpzpu0d`, the italic introduction “From the landing above, Vane's voice, very carefully steady:” is classified as character speech. The current heuristic misses introductory action prose beginning with “From” and ending in a colon. Replay selects Iris for that introduction, Harry for the monocle action, then Iris for dialogue.
- At `event_mvol2w9o_q5y8bmu1`, Pell's quoted speech is inside a NARRATOR beat and stored as all narration. Pell has no registered speaker identity in the current cast. The two-role speech-part schema cannot identify an additional speaker inside another speaker's beat.
- TV speaker labels, portraits, and highlighting use the outer beat speaker, even while a mixed audio clip switches narrator/character internally. Audio can change correctly while the visible speaker remains unchanged.
- Some Rook-labelled beats are third-person physical actions and correctly use the narrator voice. A Rook label alone is not evidence that her voice should speak those words.

## Proposed changes, in implementation order

### 1. Give the main narrator one explicit direction contract

Extend the final turn payload with validated direction data: physical scene description and stable scene identity, backdrop action (`keep`, `reuse`, or `new`), eligible asset ID or image prompt, and music mood/optional track-change cue. Preserve compatibility with existing tool calls.

Pass the currently displayed asset's actual depiction, pending image-job state, and relevant available images into narration context. Require a physical match for keep: a shared genre, color, or mood is insufficient. A platform, carriage, lower gallery, and sealed deep-works door are separate visual settings even within one Foundry.

If the narrator explicitly requests a new/reused background, execute that intent; an ancillary classifier must not overrule it. If it omits direction despite a physical scene transition, run at most one bounded repair call on the host-selected main model, using the final fresh beats, old/new scene evidence, and displayed-image description. Failure remains non-fatal and visibly pending/retryable rather than marked complete. Avoid extra direction calls on turns with complete valid output.

Remove Decisions routing from stage and backdrop helpers. Update settings, diagnostics, documentation, and tests together; stop implying that adding a Decisions key is necessary for direction. Audit remaining callers before deleting the provider module or status endpoint. Decouple combined-attack enablement from the credential.

### 2. Track requested scenes separately from completed artwork

Replace the overloaded `backdropScene` meaning with displayed-asset scene metadata plus desired scene/revision and pending job state. Migrate existing campaigns conservatively from the current image/prompt; do not pretend their last reviewed label is verified depiction.

Use physical scene identity and concrete visual changes to trigger reconciliation. Keep the cheap text gate only as an optimization, not the final authority. Do not acknowledge a desired scene until a fitting reuse is applied, a new image completes, or the main director explicitly establishes that the existing image physically fits it.

Deduplicate narrator-generated and maintenance-generated images for the same desired scene. Log queued, completed, reused, failed, and stale-discarded outcomes separately. Preserve locks and revision/location/image guards so late jobs cannot replace newer scenes. Remove the unused local `reconcileBackdrop` closure in `runDungeonMaster` while consolidating the active detached path; do not accidentally run both.

### 3. Separate mood from music variation

Have the narrator select mood/intensity and an optional purposeful track-change cue independently. Retain automatic end-of-track rotation and crossfades. For a same-mood scene transition, permit a deliberate new track without a fake mood change; avoid immediate track repeats and suppress repeated handling of the same cue. Preserve mute, ducking, theme, and autoplay recovery behavior.

Log requested mood, resolved shelf, actual track, and cue handling in lightweight client diagnostics so future reports distinguish a direction omission from playback failure. Keep combat validation separate and conservative throughout; creative-direction removal must not relax combat safety checks.

### 4. Make spoken identity explicit and consistent on screen

Prefer separate narrator and named-character beats. Extend mixed speech parts to carry a validated speaker identity when necessary; preserve exact words/order and stable subtitle/audio IDs. Use shared identity resolution for voices, labels, portraits, and character highlights.

Fix narrator introductions such as “From the landing above...” and preserve explicit role boundaries through subtitle splitting. Unregistered speakers require an explicit introduced voice identity or a documented narrator fallback; never guess another existing character's voice. Preserve manual assignments and text-only choices.

Prefer splitting mixed speech into speaker-aligned playback units so the visible identity follows the audio without relying on guessed timing inside a concatenated clip. Preserve linked effects once, ordered playback, skip behavior, and batch lifetime handling. Do not rewrite historical dialogue or automatically recast this campaign during implementation.

### 5. Validate against the actual campaign before rollout

Build minimal anonymized regression fixtures from the transitions and speech events above. Replay against mocked providers without changing live campaign state or paying for generation.

- Carriage → Foundry, Foundry → lower freight gallery, and gallery → Deep Works door request an appropriate background; a broadly similar industrial platform is not accepted solely for matching theme.
- Same room with new dialogue keeps its artwork. Returning to a known room reuses a fitting image. Short labels and missing optional metadata remain supported.
- Explicit narrator direction survives unchanged. Missing direction invokes one repair at most. Pending work deduplicates, failures remain unresolved, and late jobs cannot overwrite a newer scene or manual Nudge.
- Same-mood track cues change songs once, avoid immediate repeats, and retain correct shelf/theme. Mood changes crossfade correctly; unchanged quiet beats do not churn tracks. Browser playback validation is required in addition to server tests.
- Rook and Vane alternate with their assigned voices and matching visible labels; action prose uses Harry; Vane's introductory direction uses Harry; Pell uses an introduced identity or an explicit narrator fallback. Mixed beats retain every word once and in order across subtitle boundaries.
- Run appropriate unit tests, typecheck, and lint after implementation; use isolated build output if a running development server shares `.next`. Finish with a host playback check, including skip/refresh and image completion during a later turn.

Success means physical scene transitions are followed by matching applied artwork or clearly tracked pending work, explicit direction is never silently vetoed, music variation is intentional and observable, and audio/visible speaker identity agrees. Do not measure success as a mandatory number of image or song changes per turn.

## Scope and limits

This document is the only new workspace artifact from the audit. Existing uncommitted work has been preserved. No settings were disabled, no campaign advanced, no music played, and no image or voice generation was requested. Provider voice similarity, browser playback failures, and the exact moments the user heard remain unverified until a live playback check.
