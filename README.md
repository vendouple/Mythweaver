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
4. Everyone writes at the same time. Each action appears at that hero's seat along the bottom of the TV, and the storyteller answers them together. Players can write their next move while the story plays.

A table holds **8 heroes** (`MAX_HEROES` in `src/lib/campaign/turns.ts`). Someone who already has a seat can always come back.

**Split parties.** Heroes in different places can all send moves at once. The TV cuts to the group that has waited longest, a fight gives way after each full round, and each phone shows its own group's scene.

### When a phone loses its connection

- Reopen the same table on the phone to resume its saved seat. On a replacement phone, enter the code and pick the disconnected hero. Once that seat is claimed, the old phone loses control. A lost reply during joining or submitting a move can be retried without creating a second hero or playing the same move twice.
- A phone is marked away after about 20 seconds without a check-in (`PLAYER_AWAY_MS`). The group can proceed without that player. Their unplayed move is withdrawn. After a further two minutes (`DEPARTURE_WEAVE_GRACE_MS`), heroes who left the same scene together can be written out together. A brief outage needs no return scene.
- A fight continues for connected heroes. If nobody can play because the group went offline, initiative waits. A completed action stays completed, even when its narration finishes during the outage. A returning hero keeps their place or joins the current fight once, without interrupting the current actor.
- If the whole room drops offline, the first check-ins clear stale, unplayed choices. A returning TV gives phones time to load before a saved timer can skip someone. A turn clock also waits for its scene’s narration and TV playback.
- The TV can retry an interrupted opening. The party leader can retry a failed turn from **Host**. If the leader is away, the active TV can replay the saved turn from **Director**. A failed group return gets one fresh attempt, then the party can continue with a local notice.
- Run one server process per campaign directory. Saved characters, pending choices and story checkpoints survive restarts. Live connections and moves still waiting in memory are local to that process.

### Tome and Debug

Open **Tome** on the TV or press **T** to search the story, moves, dice and table notices by hero, place or text. **Esc** closes it. Longer histories are kept in each campaign’s `tome.jsonl` from the events still available on the first save after upgrading. Events already discarded from older saves cannot be recovered.

Choose **Open Debug** on the portal or open `/?debug=1`. The preview and controls share one workspace. **Scenes** covers lobby size, the opening and slow storyteller timing. **Stage** includes sample fights with one hero online, everyone offline or the group returning. **World**, **Dice**, **Audio** and **Finale** cover the other previews. Playing a saved ending here leaves the campaign unchanged.

## Campaign setup options

When raising a table you can choose:

| Option | Values | What it does |
|--------|--------|--------------|
| **Discipline** | Story Engine / D&D (rules-light or full D&D) | Genre + rules. Only full D&D uses classes, levels and ability scores |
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
- **Fights take turns.** Everyone throws for initiative, and heroes and enemies share one order. Attacks, abilities, items, defending and helping are settled by the app at once. Unusual moves go to the storyteller, who also tells each round at its end.

## Full D&D

- Players pick one of 12 classes and 9 ancestries when they join. The app fills in ability scores, armor class, skills, saving throws, gear and spells.
- Levels 1 to 5, with spell slots, conditions, death saves, short and long rests and level-ups. The app does the maths; the storyteller only picks the check and its difficulty.
- About 45 spells work by themselves. For any other, the storyteller decides what it does, and it still uses a slot.
- Left out on purpose: subclasses, feats, a grid map, reactions and opportunity attacks. Area spells reach whoever stands together.
- The rules live in `src/lib/rules`.

This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

## Endings & credits

- Campaigns can end with **victory**, **defeat**, **bittersweet**, or **escape** — including **early** ends (TPK, sudden win, escape).
- `end_campaign` seals status to **completed**, plays an **outro** score, and shows a **credits reel** on the TV (title, summary, highlights, party cast).
- The Archive labels finished sagas as ended (with ending kind when known).

## Stage direction

- Ambience moods: calm, tense, adrenaline, battle, boss, mystery, dread, triumph, wonder, somber, **outro**.
- Generated pictures are drawn as living scenes with depth: lamps flicker, weather falls inside them and the camera drifts. See [the scenery guide](docs/WORLDFORGE_REPLAN.md).
- Stage effects and their sounds start from what happened, such as hits, healing and natural 20s. The storyteller can add its own, with optional **repeat** / **delay**. **Fewer flashes** in the sound panel softens them.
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
- `src/lib/rules` — D&D classes, spells, sheets and checks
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
- Combined attacks resolve established simple rules-light hit/damage/HP in one server tool. Full D&D uses `book_attack` and `cast_spell` instead, and unsupported mechanics use the individual tools. Enabled by default independently of provider credentials (`COMPOUND_ATTACKS_ENABLED=false` disables). Stable strike IDs prevent duplicate resolution of the same strike within an action/turn.
- Clear `[DMaster]` console lines show narration steps, scene direction, dice/tools, backdrop/voice preparation, failures, and final timing totals by default. `DEBUG_VERBOSE` still controls the older detailed logs; `DM_PROGRESS_LOGS=false` hides the concise progress lines.
- For solo rules-light exploration, the storyteller can attach a base `checkDc` to a suggested action requiring one normal noncombat check. Tapping that exact choice lets the server roll before the first narration request. The plan expires after use, state changes or a restart. Typed moves, party choices, combat and full D&D keep their usual resolution.
- Independent location, file, ambience and effect writes can finish alongside `narrate_turn`. Failed writes, new rolls and other decisions still require the storyteller to read the results before finishing.
- Run `node scripts/turn-timing-report.cjs` to inspect saved timings. Compare `prepared-check` with `dice-turn` for the same model. `stepCount` counts main narration calls and `firstRequestContentChars` includes serialized messages and tool definitions when both were logged. These server timings exclude TV playback. See [the full-turn audit](docs/TURN_OPTIMIZATION_AUDIT.md) for the historical baseline and comparison command.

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
