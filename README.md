# Mythweaver (TableTopRPGAI)

Couch co-op tabletop RPG: the **TV is the stage**, phones are **player controllers**, and an AI Dungeon Master runs the table.

## How to run

1. Copy `.env.example` to `.env` and fill in **Section 1** (API key, base URL, chat model, image model). Every other section is optional and documented inline — including reasoning effort for the chat and housekeeping models (`CHAT_REASONING_EFFORT`, `FAST_REASONING_EFFORT`).
2. `npm install`
3. Optional API voice narration: set `TTS_API_BASE_URL`, `TTS_API_KEY`, `TTS_API_MODEL`, and `TTS_API_VOICES` in `.env`.
4. `npm run dev`
5. Open **http://localhost:3000** on the host (TV/PC) and on phones on the same network (use the machine's LAN IP if needed).

## Play loop

1. **Host** creates a campaign (or resumes one from the Archive).
2. Players **join with the code** on their phones.
3. Host starts the table; the Weaver paints the opening scene and hands out controller choices.
4. Players pick actions; the DM resolves risk with server-side dice, updates state, and drives music/effects on the TV.

## Campaign setup options

When raising a table you can choose:

| Option | Values | What it does |
|--------|--------|--------------|
| **Discipline** | Story Engine / D&D (rules-light or full 5e) | Genre + rules flavor |
| **Difficulty** | easy · medium · hard · insane | Shifts DCs (−2 / 0 / +2 / +4). Easy/medium allow **partial successes**; hard/insane do not. |
| **Dice (roll mode)** | light · standard · heavy · all | How often the DM calls for checks |
| **Length** | auto / one evening / few nights / long / endless | Pacing hint for the Weaver |
| **Sealed Envelope** | on/off | Surprise premise invented at the table |

## Dice & combat

- Rolls are **server-true random** via `roll_dice` — the DM never invents numbers.
- Full outcome spectrum: **critical success · strong success · success · partial success · failure · hard failure · critical failure**.
- **Enemy/NPC rolls** use the same dice theater on the TV (`isNpc`).
- Chain rolls in one turn (attack → damage, multi-enemy, contested checks).
- HP and traits update through campaign state after harm/healing.

## Endings & credits

- Campaigns can end with **victory**, **defeat**, **bittersweet**, or **escape** — including **early** ends (TPK, sudden win, escape).
- `end_campaign` seals status to **completed**, plays an **outro** score, and shows a **credits reel** on the TV (title, summary, highlights, party cast).
- The Archive labels finished sagas as ended (with ending kind when known).

## Stage direction

- Ambience moods: calm, tense, adrenaline, battle, boss, mystery, dread, triumph, wonder, somber, **outro**.
- Stage effects: shake, flash, embers, fog, rain, snow, darkness, heartbeat — with optional **repeat** / **delay** for multi-hit beats.
- Host hotkeys: **Space** skip beat, **D** director drawer, **T** tome (ignored while typing in inputs).

## Voice narration

- Speech is API-only through the configured audio/speech endpoint.
- The host drawer and leader controller have a Narration studio: choose the narrator, volume, and character voices.
- Names are hidden behind Show voice cast by default. Only introduced characters appear; private future cast entries are excluded.
- The storyteller selects a suitable catalog voice or None for new speakers. Uncast, invalid, or unavailable character voices stay silent instead of being replaced arbitrarily. Existing assignments persist across turns; manual choices override automatic casting. Reset a character to Automatic to let the storyteller cast them again.
- Narrator and named-character beats use their own voices in order. Natural delivery is the default; the storyteller can deliberately cast mechanical delivery, and players/hosts can select Natural or Robotic for an assigned character voice. Changes apply to the next generated turn. The endpoint, model ID and voice IDs remain configurable, including alternative speech models through OpenAI-compatible speech endpoints. No MAI-specific casting or transport is used. Delivery instructions require a compatible speech provider: `TTS_API_SUPPORTS_INSTRUCTIONS=true` enables them for custom model aliases, `false` disables them; otherwise support is detected for `gpt-4o-mini-tts` model names. `TTS_API_INSTRUCTIONS` supplies additional shared guidance.
- Actions and descriptions always use the narrator. A mixed beat can switch between narrator and character dialogue within one combined audio clip; model-tagged speech parts preserve the full visible text, with an italic-action fallback for older beats.
- Every player can choose Automatic, a specific voice, or None for their own dialogue in the character sheet. Hosts can override introduced characters in Show voice cast. None mutes dialogue while keeping actions narrated and subtitles readable.
- Mixed speech uses the installed `ffmpeg` command to join API audio, without a local speech model or service. `TTS_FFMPEG_PATH` can override the executable path. Independent parts are generated with a maximum of two concurrent speech requests, then combined in their original order.
- Audio is temporary in-memory data, released after presentation. No local speech server or host/port setting is needed.

## Project layout (high level)

- `src/app` — Next.js routes & APIs
- `src/components` — Portal, host stage, controllers, dice theater
- `src/lib/campaign` — store, types, DM context
- `src/lib/tools` — dice, tool registry (`roll_dice`, `end_campaign`, …)
- `src/lib/aqua` — DM chat loop & prompts
- `public/music` — BGM by mood/theme + SFX
- `data/campaigns` — per-campaign JSON + notes

## Notes

- Keep the host tab open while playing (heartbeat keeps the table "live").
- Phones and TV should share the same network for join codes to work smoothly.

## Roleplay model guidance

- The selected main narration model owns physical scene, background and music direction through `narrate_turn.direction`. Separate Decisions inference is retired; legacy `DECISION_*` settings no longer affect campaigns. Missing direction gets a bounded repair pass on the same selected model.
- Background requests track pending/completed artwork separately from the scene label. Image generation is shared with narrator tools, duplicate work is suppressed, and late images cannot replace a newer scene. The TV shows pending/failed painting status; Nudge can retry.
- Music can change tracks within the same mood using an explicit cue, without changing genre or forcing a different mood. Repeated cues are consumed once and immediate track repeats are avoided when alternatives exist.
- Spoken acting lines use explicit character speech parts (or `delivery: "spoken"`); physical actions use narration. TV labels and audio share speaker-aligned playback IDs. Voice requests and playback have cancellation, body deadlines and a stall watchdog, with subtitle fallback.
- Combined attacks resolve established simple rules-light hit/damage/HP in one server tool. Full 5e and unsupported mechanics use the existing individual tools. Enabled by default independently of provider credentials (`COMPOUND_ATTACKS_ENABLED=false` disables). Stable strike IDs prevent duplicate resolution of the same strike within an action/turn.
- Clear `[DMaster]` console lines show narration steps, scene direction, dice/tools, backdrop/voice preparation, failures, and final timing totals by default. `DEBUG_VERBOSE` still controls the older detailed logs; `DM_PROGRESS_LOGS=false` hides the concise progress lines.
- Timing logs now split model, tools, stage, and voice preparation; chat request timing includes lock wait and any enemy invocation. Use `node scripts/turn-timing-report.cjs` to inspect saved timings. See [the full-turn audit](docs/TURN_OPTIMIZATION_AUDIT.md) for the historical baseline, comparison command, limitations, and work still planned.

- Narration targets must support OpenAI-compatible tool calling. The Weaver resolves declared attempts, reads dice results, then finishes with `narrate_turn`; model-generated dice numbers are not authoritative.
- Prompts prioritize player agency, distinct NPC voices, short dialogue beats, and flexible story plans. Quiet conversation does not require a roll or a new threat.
- Character images, including NPCs and portrait backfill, request square `1024x1024` output. Existing artwork is preserved and cropped in the UI. Providers without size support receive explicit square-composition guidance in the image prompt.
- Image jobs run asynchronously. A `queued` response is not an image URL, and slow pending portraits are not regenerated by backfill.
- Run `npm test` for offline regression checks with mocked model/image responses, plus `npm run typecheck` and `npm run lint`. These checks do not spend API credits or modify saved campaigns. Actual storytelling quality still needs playtesting with your chosen model.

### Host theme override

- In the controller’s **Host** tab, **Campaign theme** overrides the AI’s genre selection for BGM, TV presentation (including lobby, weaving, stage and ending), and controller styling. For example, choose `scifi` when the AI selected `spaceopera`.
- **Automatic** restores the AI’s saved choice. The override persists with the campaign and does not rewrite the story, regenerate existing artwork, or change the current musical mood.
- The TV Sound panel retains mute and volume controls; theme selection now lives in Host.

### Director controls and live activity

- The TV’s **Director’s Drawer** has the same **Campaign theme** override as the controller’s Host tab.
- **Live model activity** toggles a small activity feed above the bottom-right loading indicator. It defaults off and remembers the choice on that screen for that campaign. Turning it off clears the visible feed and closes its connection.
- Activity streams over a host-authorized SSE connection: request/response phases, tool names, completion or failure, timing, and image/voice progress. It does not expose private reasoning, prompts, or raw tool payloads, and does not require provider token-streaming support or change the model request format.
- The feed is ephemeral, separate from story beats and campaign history. It uses no turn lock, redacts credential-shaped text, and disconnects when host access changes. Existing console diagnostics are independent of the display toggle.
