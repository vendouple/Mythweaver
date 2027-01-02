import { getCampaign, getCampaignLock, readCampaignTextFile, saveCampaign, writeCampaignTextFile, downloadAndSaveImage, logCampaignDebug, logCampaignEvent, safePushDisplayEvent, isValidImageUrl, pushStageSfx, endCampaign, ensureLocations, getFocusedLocation, readTome, applyFocus, resolveOrPromoteNpc, normalizeAmbienceVisuals } from "@/lib/campaign/store";
import { createId } from "@/lib/utils/ids";
import { generateImage } from "@/lib/aqua/images";
import { normalizeActions } from "@/lib/aqua/turnPayload";
import { getCurrentDate } from "./date";
import { rollD20Mode, rollDice, judgeD20Outcome, effectiveDc, partialWindow } from "./dice";
import { applyDamage, resolveAttack, type AttackContext } from "./attack";
import { armFoe, armHero, beginFight, foeNumbers, sizeUp, steadyStats } from "@/lib/campaign/fight";
import { addPlace, applyPosition, findPlace, followHeroes, goTo, joinPlaces, standIn, whereHeroesAre } from "@/lib/campaign/positions";
import { findTask, recordAttempt, settleWithoutRoll, updateTask } from "@/lib/campaign/tasks";
import { recall } from "@/lib/campaign/chronicle";
import { calm } from "@/lib/campaign/magic";
import { fullRules, settleStats } from "@/lib/rules/sheet";
import { DND_TOOLS, dndTools, runDndTool, sheetCheck } from "./dnd";
import { compoundAttacksEnabled } from "@/lib/campaign/direction";
import type { AquaToolDefinition } from "@/lib/aqua/client";
import { AmbienceAcoustic, AmbienceMood, AmbienceSound, PlayerStat, SfxCue, StageEffectKind, StoryCharacter } from "@/lib/campaign/types";
import type { Campaign } from "@/lib/campaign/types";
import { MUSIC_THEMES, MusicTheme, THEME_GUIDE } from "@/lib/campaign/musicTheme";
import { awaitingEntry, endCombat, syncFocusedMirror } from "@/lib/campaign/turns";
import { AMBIENCE_SOUNDS, AMBIENCE_ACOUSTICS, AMBIENCE_VISUALS, EFFECT_KINDS, SFX_CUES } from "@/lib/campaign/stageCatalog";

export const toolDefinitions: AquaToolDefinition[] = [
  ...dndTools,
  {
    type: "function",
    function: {
      name: "resolve_attack",
      description: "Resolve ONE established simple rules-light attack: server rolls hit, rolls damage ONLY on a hit, and applies HP/downed state. Read the result before narrating. Do not roll again or subtract HP again. Use stable strikeId per attack (e.g. hero-first-strike); reuse it for retries. Stored defense, attacks, resistances and weaknesses are used when the app knows them, so your dc and damageDice only count for what is still unknown. Use apply_damage for blasts, falls and improvised harm. Never attack for a player who did not declare it.",
      parameters: {
        type: "object", required: ["strikeId", "attackerId", "targetId", "dc", "damageDice", "partialDamage"],
        properties: {
          strikeId: { type: "string", description: "Stable ID for this strike within the declared action. Reuse on retry, never to reroll a settled hit." },
          attackerId: { type: "string" }, targetId: { type: "string" },
          dc: { type: "integer", description: "Established base target defense BEFORE campaign bias. Server adds difficulty exactly once." },
          damageDice: { type: "string", description: "Established damage profile, e.g. 1d6+2. Decide it before rolling; do not inflate damage after seeing the hit." },
          attackName: { type: "string", description: "Exact name of a known attack or weapon of the attacker, if it is one." },
          toHit: { type: "integer", description: "Attacker's bonus, only when the attack is not already known. Usually 0." },
          damageType: { type: "string", description: "Kind of harm, such as slashing or fire, when the attack is not already known. A called shot is a harder dc decided beforehand, with its special effect narrated only on a hit." },
          d20Mode: { type: "string", enum: ["normal", "advantage", "disadvantage"] },
          partialDamage: { type: "string", enum: ["none", "half", "full"], description: "Use half for hero grazes within 2, none for enemies or binary attacks. Reserve full for an explicit special ability. Critical hits automatically double dice only." }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "apply_damage",
      description: "Rules-light only. Harm or healing outside an ordinary attack: explosions, falls, fire, traps, collapsing scenery, improvised tricks, potions. Rolls once, lets targets dodge if contested, weighs resistances and applies HP to everyone exactly once. Judge dice by the situation: 1d4 scrape, 1d6 to 2d6 dangerous, 3d6 to 4d6 severe, more for what should kill. Read the result, then narrate it.",
      parameters: {
        type: "object", required: ["harmId", "targetIds", "dice", "reason"],
        properties: {
          harmId: { type: "string", description: "Stable ID for this one event. Reuse on retry." },
          targetIds: { type: "array", items: { type: "string" }, description: "Exact ids of everyone affected, heroes and NPCs." },
          dice: { type: "string", description: "Such as 3d6, decided before rolling." },
          type: { type: "string", description: "Kind of harm, such as fire, explosive, bludgeoning, cold, poison." },
          dodgeDc: { type: "integer", minimum: 1, maximum: 30, description: "Base number for each target to escape half of it. Omit when it cannot be dodged. The server adds difficulty." },
          heal: { type: "boolean", description: "True to restore HP instead." },
          reason: { type: "string", description: "Short TV-visible cause, such as 'Gas explosion'." }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "update_task",
      description: "Record progress on an obstacle WITHOUT a roll: preparation that helps, a setback, a lasting change, giving up. roll_dice already records its own results when you pass task.",
      parameters: {
        type: "object", required: ["task"],
        properties: {
          task: { type: "string", description: "Task id from context, or a short name for a new obstacle, such as 'Vault door'." },
          steps: { type: "integer", minimum: 1, maximum: 8, description: "1 for a simple job; 4, 6 or 8 for a layered one." },
          done: { type: "integer", minimum: 0, maximum: 8, description: "Steps now behind them." },
          status: { type: "string", enum: ["open", "ready", "done", "failed"], description: "ready: one more action finishes it without a roll. failed: closed for good." },
          note: { type: "string", description: "What has been achieved and what stands in the way." }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "recall_history",
      description: "Search everything that has happened in this campaign, word for word, plus old people and places. Use it when a hero returns somewhere, meets someone again or refers to something you do not see in context. Never guess at the past.",
      parameters: {
        type: "object", required: ["query"],
        properties: {
          query: { type: "string", description: "Names and key words, such as 'Mira silver key promise'." },
          locationId: { type: "string", description: "Only what happened in this place." }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "roll_dice",
      description: "Roll dice on the server (true random — you never pick or predict the number; only this tool's result counts). For checks, omit notation and pass dc + d20Mode. Difficulty lives in the DC, shifted by ability fit AND campaign difficulty. Outcome spectrum: critical-success / strong-success / success / partial-success / failure / hard-failure / critical-failure. For ENEMY/NPC rolls set isNpc true and pass playerName as the NPC name so the TV dice theater shows them. Chain multiple rolls in one turn when combat or contested actions need it.",
      parameters: {
        type: "object",
        properties: {
          notation: { type: "string", description: "Optional dice notation like 1d20, 2d6+3, or 4d8-1. Leave empty for a d20 check and use d20Mode + dc instead." },
          d20Mode: { type: "string", enum: ["normal", "advantage", "disadvantage"], description: "Default 'normal'. 'advantage'/'disadvantage' only for rare overwhelming situational edges/impairments — never merely because an ability applies." },
          dc: { type: "number", description: "Required for every d20 check. Your base DC from 1 to 30 after weighing skill, gear, help and circumstances, before server difficulty. Above 20 needs exceptional capability: a plain 20 then earns only the best partial. Impossible things are not rolled." },
          onPartial: { type: "string", enum: ["progress", "cost"], description: "Decide BEFORE rolling what a near miss gives. progress: saved unfinished work. cost: the goal, but at a price." },
          task: { type: "string", description: "Rules-light only. Id of a saved task, or a short name for an obstacle that may take more than this roll (a lock, a hack, a repair, a climb, winning someone over). The server remembers progress and refuses to roll an unchanged failed attempt again." },
          steps: { type: "integer", minimum: 1, maximum: 8, description: "Only for a new task: 1 for a simple job (default), 4, 6 or 8 for a layered one." },
          changed: { type: "string", description: "What is really different since the last failed or interrupted try: another approach, tool, helper or circumstance. Never invent one." },
          partialWindow: { type: "integer", minimum: 0, maximum: 4, description: "Rules-light only. How far below DC still earns progress or success at a cost. Default 2, zero for binary checks or enemy attacks." },
          check: { type: "string", description: "Full D&D only: what a hero is tested on, such as 'Stealth', 'Strength check' or 'Dexterity save'. Pass it with playerId and dc; the app adds the sheet's bonus." },
          reason: { type: "string", description: "Short TV-visible reason, e.g. 'Persuasion check', 'Stealth', 'Sword strike', 'Guard attack'." },
          playerId: { type: "string", description: "Optional player id this roll is for, so the TV can show whose dice are tumbling." },
          playerName: { type: "string", description: "Character or NPC name for the roll, displayed on the TV." },
          isNpc: { type: "boolean", description: "True when this roll is for an NPC/enemy (not a player). Shows full dice theater for enemies too." }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "get_date",
      description: "Get the current real-world date and time.",
      parameters: { type: "object", properties: {} }
    }
  },
  {
    type: "function",
    function: {
      name: "read_campaign_file",
      description: "Read a text file from this campaign's safe storage folder.",
      parameters: {
        type: "object",
        required: ["path"],
        properties: { path: { type: "string", description: "Relative path like notes.md or memory/npcs.md." } }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "write_campaign_file",
      description: "Write notes or memory to a text file in this campaign's safe storage folder. For quest_log.md, write only the goal and 2-4 short things left to do; never include hidden win/loss conditions, future twists, lore or finished tasks.",
      parameters: {
        type: "object",
        required: ["path", "content"],
        properties: {
          path: { type: "string" },
          content: { type: "string" }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "update_campaign_state",
      description: "Update structured state needed before the next tool: NPCs before combat, HP, inventory, location labels, backdrop URLs, or memory. Put final story/dialogue and final choices in narrate_turn, not displayEvents. Omitted fields are unchanged; inventory and abilities replace the whole list; stats merge by name.",
      parameters: {
        type: "object",
        properties: {
          currentScene: { type: "string", description: "SHORT label (a few words) for the current physical location, e.g. 'The Ashlands' or 'Haven Arcology Outskirts'. Never backstory, lore, or prose — that belongs in story[] beats and overview." },
          overview: { type: "string", description: "1-2 plain sentences the players read: where they are and what is in front of them. No controller choices." },
          memory: { type: "string" },
          currentImageUrl: { type: "string", description: "Set the current TV background scene by specifying its URL. Use this to cycle back to a previously generated background URL from the context instead of calling generate_image." },
          displayEvents: {
            type: "array",
            description: "AVOID for story: narration and dialogue belong ONLY in your final JSON story[] — anything sent here AND in story[] plays twice on the TV. Use only for rare mid-turn system notices.",
            items: {
              type: "object",
              required: ["type", "content"],
              properties: {
                type: { type: "string", enum: ["narration", "dialogue", "playerAction", "scene", "system"] },
                speaker: { type: "string", description: "Narrator, NPC name, or player character name." },
                playerId: { type: "string" },
                content: { type: "string", description: "TV-visible content. Never include Suggested Actions lists or dice results (the TV already animates rolls)." }
              }
            }
          },
          suggestedActions: {
            type: "array",
            description: "Legacy shared actions. Prefer playerActions for phone controllers.",
            items: {
              type: "object",
              required: ["title", "prompt"],
              properties: {
                title: { type: "string", description: "Short visible label shown on the player's phone." },
                prompt: { type: "string", description: "Detailed action prompt sent to the DM if the player taps this choice." }
              }
            }
          },
          partyActions: {
            type: "array",
            description: "Optional shared actions shown on every phone.",
            items: {
              type: "object",
              required: ["title", "prompt"],
              properties: {
                title: { type: "string" },
                prompt: { type: "string" }
              }
            }
          },
          playerActions: {
            type: "array",
            description: "Per-player phone controller buttons. Use playerId from context.",
            items: {
              type: "object",
              required: ["playerId", "actions"],
              properties: {
                playerId: { type: "string" },
                actions: {
                  type: "array",
                  items: {
                    type: "object",
                    required: ["title", "prompt"],
                    properties: {
                      title: { type: "string", description: "Short button label shown only on that player's phone." },
                      prompt: { type: "string", description: "Detailed hidden prompt sent if the player taps this choice." }
                    }
                  }
                }
              }
            }
          },
          playerUpdates: {
            type: "array",
            items: {
              type: "object",
              properties: {
                playerId: { type: "string" },
                playerName: { type: "string" },
                inventory: { type: "array", items: { type: "string" } },
                abilities: { type: "array", items: { type: "string" }, description: "Each \"Name: what it does\", at most 12 words after the name." },
                notes: { type: "string" },
                characterName: { type: "string" },
                status: { type: "string", description: "Free-text flavor line (e.g. 'Bleeding', 'Ready')." },
                conditions: { type: "array", items: { type: "string" }, description: "Structured conditions, e.g. ['stunned'] or ['dead']. Drives who can act." },
                canAct: { type: "boolean", description: "Set false when the player is stunned/incapacitated/dead and cannot act; true to restore. Their controller is hard-locked while false." },
                portraitUrl: { type: "string" },
                portraitPrompt: { type: "string" },
                color: { type: "string", description: "Color name or hex code (e.g. 'orange', '#00ffcc') for dialogue and cards." },
                zoneId: { type: "string", description: "Move this player to a narrative zone within their current location (e.g. 'rooftop', 'street'). Use when they physically relocate within the scene." },
                locationId: { type: "string", description: "Move this player to a different tracked location (id from the locations list). Prefer move_player for group moves." },
                stats: {
                  type: "array",
                  description: "Update HP and other tracked stats. ALWAYS apply damage/healing here after combat or harm. maxValue optional (kept if omitted).",
                  items: {
                    type: "object",
                    required: ["name", "value"],
                    properties: {
                      name: { type: "string" },
                      value: { type: "number" },
                      maxValue: { type: "number", description: "Optional — omit to keep the existing max." },
                      color: { type: "string" }
                    }
                  }
                }
              }
            }
          },
          npcUpdates: {
            type: "array",
            items: {
              type: "object",
              required: ["name"],
              properties: {
                id: { type: "string" },
                plannedNpcId: { type: "string", description: "When introducing a character from the private cast plan, pass its exact plan id to promote it into the visible roster." },
                renameFrom: { type: "string" },
                name: { type: "string" },
                description: { type: "string" },
                portraitUrl: { type: "string" },
                status: { type: "string" },
                conditions: { type: "array", items: { type: "string" }, description: "Structured conditions, e.g. ['stunned']." },
                canAct: { type: "boolean", description: "False when this enemy/NPC cannot act (stunned/downed/dead)." },
                isGroup: { type: "boolean", description: "TRUE only for faceless rank-and-file pooled into one card (e.g. 'Gang Members', 'Guards'). NEVER for a named/role NPC (leader, lieutenant) — those are their own card." },
                count: { type: "number", description: "For a group: how many are still standing. Decrement as they fall." },
                maxCount: { type: "number", description: "For a group: the size at first encounter (for the 'N left / M' display)." },
                ally: { type: "boolean", description: "True while this NPC travels with or fights beside the heroes; false when that ends. Allies stand on the left of the TV." },
                instantSpeed: { type: "boolean", description: "True only for someone truly faster than time or thought, such as a speedster. In a fight they may act once on another's turn, then miss their next one." },
                color: { type: "string", description: "Color name or hex code (e.g. 'red', '#ff4444') for dialogue and cards." },
                locationId: { type: "string", description: "Move this NPC/enemy to a different tracked location (id from the locations list). New NPCs default to the party's current location automatically — only set this to introduce one elsewhere, or to move an existing one when it follows/relocates." },
                zoneId: { type: "string", description: "Move this NPC/enemy to a narrative zone within their current location." },
                inventory: { type: "array", items: { type: "string" } },
                abilities: { type: "array", items: { type: "string" }, description: "Each \"Name: what it does\", at most 12 words after the name." },
                stats: {
                  type: "array",
                  description: "Enemy/NPC HP and stats. Seed HP the moment a foe appears so hits have something to subtract. maxValue optional (kept if omitted).",
                  items: {
                    type: "object",
                    required: ["name", "value"],
                    properties: {
                      name: { type: "string" },
                      value: { type: "number" },
                      maxValue: { type: "number", description: "Optional — omit to keep the existing max." },
                      color: { type: "string" }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "set_ambience",
      description: "Set the TV's living atmosphere: mood, music bias, long environmental sound beds, and their acoustic space. Call on a meaningful mood OR location shift. sounds describes WHAT is audible; acoustics describes HOW it is heard (for example water+cave, traffic+indoors+distant, battlefield+muffled).",
      parameters: {
        type: "object",
        required: ["mood"],
        properties: {
          mood: { type: "string", enum: ["calm", "tense", "adrenaline", "battle", "boss", "mystery", "dread", "triumph", "wonder", "somber", "outro"], description: "Emotional register of the current scene. 'battle' = ordinary combat encounters; 'boss' = climactic showdowns against a major villain or endgame threat; 'adrenaline' = high-energy excitement that is NOT combat (chases, escapes, heists, races against time). Use 'outro' only when ending the campaign (end_campaign also sets it)." },
          intensity: { type: "number", description: "0.0 to 1.0 - how hard the TV leans into the mood. Default 0.6." },
          note: { type: "string", description: "Optional short sensory flavor, e.g. 'rain hammers the tin roof'. May be shown faintly on the TV." },
          sounds: { type: "array", maxItems: 2, items: { type: "string", enum: AMBIENCE_SOUNDS }, description: "Up to two environmental beds actually audible here. Use [\"none\"] for intentional silence; omit to infer from the scene." },
          acoustics: { type: "array", maxItems: 2, items: { type: "string", enum: AMBIENCE_ACOUSTICS }, description: "Up to two acoustic modifiers: one space, optionally one distance/material treatment." },
          visuals: { type: "array", maxItems: 3, items: { type: "string", enum: AMBIENCE_VISUALS }, description: "Persistent weather/air over the backdrop painting, on top of the light mood motes the TV always shows. Each set_ambience call replaces the list (omit or [\"none\"] = just the light mood baseline). Use only when the scene truly has it: rain, snow, fog, ash, embers, lightning (storm flashes; pair with rain), motes (floating dust/light), lightrays (strong sun shafts), fog (heavy fog), world (the campaign genre's signature overlay; use sparingly). One-off moments belong to trigger_effect instead." }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "set_theme",
      description: `Choose the campaign's musical score shelf. Call EXACTLY ONCE on the opening turn when offered; never mid-campaign. ${THEME_GUIDE}`,
      parameters: {
        type: "object",
        required: ["theme"],
        properties: {
          theme: { type: "string", enum: MUSIC_THEMES }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "trigger_effect",
      description: "Fire a cinematic effect on the TV immediately: sound cues, a visual, or both. Missing cue files safely play nothing. Layer cues for moments such as explosion+debris or airlock-open+alarm. Use repeat and delayMs for heartbeats, knocks, alarms, footsteps, or gunfire. For an effect that must land on a spoken line, attach it to that narrate_turn story beat instead.",
      parameters: {
        type: "object",
        anyOf: [{ required: ["cues"] }, { required: ["visual"] }],
        properties: {
          cues: { type: "array", minItems: 1, maxItems: 4, items: { type: "string", enum: SFX_CUES }, description: "One to four sounds fired together on each repeat." },
          visual: { type: "string", enum: ["none", ...EFFECT_KINDS], description: "Optional screen enhancement. shockwave = expanding impact ring; heal = restorative glow; glitch = signal distortion; spotlight = reveal. Omit for sound only." },
          strength: { type: "number", description: "0.0 to 1.0 impact strength. Default 0.6." },
          repeat: { type: "number", description: "How many times to fire (1-12). Default 1." },
          delayMs: { type: "number", description: "Delay in ms between repeats (0-10000). Fast heartbeat about 320; slow heartbeat about 850; knocks about 600." }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "end_campaign",
      description: "End the campaign NOW with a decisive result. Call when the story reaches a close — party dead, villain defeated, escape, stalemate, bittersweet resolution, or a deliberate cliffhanger. Can end EARLY (TPK, total failure, sudden victory). The MOMENT the whole party is down (every player at 0 HP / dead / dying / unconscious / incapacitated), you MUST call this the same turn — a downed party with no one able to act is a finished saga; do not keep narrating or wait for a prompt. TIMING: this rolls the credits, so call it only once the closing scene is genuinely finished. Beats the ending still owes — a last line, the party's reaction, the reveal that makes it land — belong in THIS turn's story[], decided before you call this. Sets status to completed, plays the cinematic outro on the TV, and clears controller actions. After calling this, write a short final story[] epilogue then stop offering player choices.",
      parameters: {
        type: "object",
        required: ["kind", "title", "summary"],
        properties: {
          kind: { type: "string", enum: ["victory", "defeat", "bittersweet", "escape", "draw", "cliffhanger"], description: "victory = party won; defeat = party lost/dead/failed; bittersweet = mixed; escape = survived by fleeing; draw = stalemate, neither side prevailed; cliffhanger = the story cuts off mid-breath, deliberately unresolved (use for season-finale style stops)." },
          title: { type: "string", description: "Short credits title, e.g. 'The Fat Man Falls' or 'Veridia Burns'." },
          summary: { type: "string", description: "1-3 sentence epilogue shown on the outro. For cliffhangers, end it on the unresolved question." },
          worldFate: { type: "string", description: "ONE short line on what became of the WORLD/place itself, not the party — the outro shows the campaign's world meeting this fate, and this is its caption. Concrete and specific to this saga, e.g. 'Aethelgard was rebuilt, but nobody lives near the gate any more.' Max ~140 chars." },
          legacy: { type: "string", description: "One concrete consequence of a party choice that outlasts this ending. Even in defeat, name what they changed, whom they reached, or what their last stand cost. Stay faithful to the record. Omit when unknown. Max 180 characters." },
          epitaph: { type: "string", description: "A short, plain closing line held on the final frame, about something that really happened. Max ~110 chars." },
          highlights: { type: "array", items: { type: "string" }, description: "Optional bullet lines for credits (key moments, final fates)." },
          stats: {
            type: "array",
            items: {
              type: "object",
              required: ["label", "value"],
              properties: {
                label: { type: "string", description: "Stat name, e.g. 'Dragons Slain', 'Lies Told', 'Gold Squandered'." },
                value: { type: "string", description: "Stat value, e.g. '3', 'All of it', 'One too many'." }
              }
            },
            description: "Up to six short, supported campaign tallies. Omit uncertain numbers. The table can derive roll counts itself."
          },
          cast: {
            type: "array",
            description: "One credit per player, including fallen heroes. Use their actual choices and the established ending. Leave unknowns blank.",
            items: {
              type: "object",
              properties: {
                playerId: { type: "string", description: "The player's id (preferred) to match their seat and credited actions." },
                name: { type: "string", description: "Character or player name — a fallback when you don't have the id." },
                title: { type: "string", description: "Epithet/title they earned, e.g. 'The Salt-Blind Prophet' or 'Slayer of the Fat Man'." },
                deed: { type: "string", description: "One specific action or choice this player made. Use a name or object from the scene. Max 120 characters." },
                fate: { type: "string", description: "A short sentence about where that choice left them when the story ended. No invented future." },
                stats: {
                  type: "array",
                  description: "Optional 1-3 personal tallies for their card (kills, lies told, wounds taken).",
                  items: {
                    type: "object",
                    required: ["label", "value"],
                    properties: {
                      label: { type: "string" },
                      value: { type: "string" }
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "start_combat",
      description: "Enter COMBAT: heroes and foes act one at a time in a shared initiative order. Give every foe's numbers in foes: the app then settles ordinary attacks and plays the foes' turns itself, instantly, and asks you only for unusual moves and to tell each round. During a fight, call it again with new foes to bring in reinforcements. Call this the moment a fight actually begins — an identified hostile attacks, fires, lunges, springs an ambush, or grapples someone. Do NOT call it for tension alone: a boss or dread mood, an alarm, a countdown, enemies approaching or hunting, a standoff, a spoken threat, or striking an environmental target that happens to have HP all stay in exploration. Enemies that are dead, disabled, or otherwise canAct:false never enter initiative. Outside combat the table is in free 'exploration' where everyone acts at once. Only the active player's controller is unlocked during combat.",
      parameters: {
        type: "object",
        properties: {
          order: {
            type: "array",
            items: { type: "string" },
            description: "Leave out: the app throws initiative for everybody. Only used when foes have no numbers."
          },
          foes: {
            type: "array",
            description: "Every hostile NPC in this fight, one entry per card, with an army as several units (leader, front line, sharpshooters and so on), never one crowd. Numbers follow who they are in the story, then this party and difficulty: easy forgiving, medium believable and balanced, hard stronger, insane lethal and clever. The NPC must exist already (npcUpdates or update_campaign_state). Typical: defense 8 (clumsy) to 15 (armoured), minion 6-12 HP and 1d6, leader 20-40 HP and 1d8+2 or 2d6, boss 40-90 HP with phases. Difficulty already shifts who hits whom, so raise threat through tactics, numbers, accuracy and damage before HP. The result returns the real odds: check them.",
            items: {
              type: "object",
              required: ["id", "defense", "attacks"],
              properties: {
                id: { type: "string", description: "NPC id or exact name." },
                hp: { type: "number", description: "Full health. Full D&D: only if the NPC has no HP yet." },
                change: { type: "string", description: "Rules-light: the in-world reason a foe the table has already fought now has different numbers, such as 'armour shattered'. Without it established numbers stay." },
                phases: { type: "array", maxItems: 4, description: "Rules-light, bosses only: how it changes as it is worn down.", items: { type: "object", required: ["at", "name"], properties: {
                  at: { type: "integer", minimum: 1, maximum: 99, description: "Percent of full HP at which this begins." }, name: { type: "string", description: "What the table sees happen, such as 'the shell cracks and it goes berserk'." },
                  defense: { type: "number" }, attacks: { type: "array", items: { type: "object", required: ["name", "damage"], properties: { name: { type: "string" }, damage: { type: "string" }, toHit: { type: "number" }, ranged: { type: "boolean" }, type: { type: "string" } } } },
                  resists: { type: "array", items: { type: "string" } }, weak: { type: "array", items: { type: "string" } }, immune: { type: "array", items: { type: "string" } } } } },
                defense: { type: "number", description: "What a d20 must reach to hit it: 5-18, before campaign difficulty." },
                attacks: {
                  type: "array",
                  items: {
                    type: "object",
                    required: ["name", "damage"],
                    properties: {
                      name: { type: "string", description: "Short, such as 'rusty cleaver'." },
                      damage: { type: "string", description: "Dice, such as 1d6+1." },
                      toHit: { type: "number", description: "Bonus on the d20, usually 0 to 4." },
                      ranged: { type: "boolean", description: "True when it reaches across the place." },
                      type: { type: "string", description: "Kind of harm, such as fire." },
                      save: { type: "string", enum: ["str", "dex", "con", "int", "wis", "cha"], description: "Full D&D only: the target saves with this ability against dc instead of being rolled against, for breath, gas or gaze. Half damage on a success." },
                      dc: { type: "number", description: "Full D&D only: save DC, 11-15. Without save it is what ends the condition." },
                      condition: { type: "string", enum: ["blinded", "frightened", "poisoned", "restrained", "prone", "stunned", "paralyzed"], description: "Full D&D only: what a hit leaves behind." }
                    }
                  }
                },
                saves: { type: "number", description: "Full D&D only: bonus on its saving throws, -1 to 5." },
                resists: { type: "array", items: { type: "string" }, description: "Kinds of harm it takes half from, such as cold or slashing." },
                weak: { type: "array", items: { type: "string" }, description: "Kinds of harm it takes double from." },
                immune: { type: "array", items: { type: "string" }, description: "Kinds of harm that do nothing to it." },
                creature: { type: "string", description: "Full D&D only: person, beast, undead, fiend, dragon, construct, monster." },
                intent: { type: "string", description: "What it means to do on its first turn, in a few plain words the players will read." },
                intentMove: { type: "string", enum: ["attack", "defend", "other"] },
                intentTarget: { type: "string", description: "Hero id it is after." }
              }
            }
          },
          heroes: {
            type: "array",
            description: "Rules-light, optional: correct how a hero fights when what they carry does not say it, such as powers, martial arts or armour. Stays until changed.",
            items: { type: "object", required: ["id"], properties: {
              id: { type: "string" }, defense: { type: "number", description: "10 ordinary, 12-13 nimble or light armour, 15 heavy armour." },
              attacks: { type: "array", items: { type: "object", required: ["name", "damage"], properties: { name: { type: "string" }, damage: { type: "string" }, toHit: { type: "number" }, ranged: { type: "boolean" }, type: { type: "string" } } } }
            } }
          },
          enemyIds: {
            type: "array",
            items: { type: "string" },
            description: "Optional names or ids of the hostile NPCs fighting in THIS encounter. They're relocated to this location if they weren't already tracked here, so the TV and party roster show them correctly for the fight."
          }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "end_combat",
      description: "Leave combat and return to free exploration (everyone acts simultaneously again). Call when the fight is over — enemies dead, fled, or the party disengaged.",
      parameters: { type: "object", properties: {} }
    }
  },
  {
    type: "function",
    function: {
      name: "update_location",
      description: "Define or update a LOCATION — the authoritative contents of a place. Seed objects (items/props physically present), cover (terrain usable in combat), exits, and hazards BEFORE the players interact, so nobody can invent items or cover that isn't here. This is the ground truth: if it's not in objects/cover, it isn't in the room. Omit id to edit the current (focused) location; pass a NEW id/name to create another place (e.g. when the party splits up).",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "Existing location id to edit, or a new id to create. Omit to edit the focused location." },
          name: { type: "string", description: "Short place name, e.g. 'Relay Station Antechamber'." },
          description: { type: "string", description: "1-2 plain sentences the players may read: what kind of place it is and what stands out." },
          objects: {
            type: "array",
            description: "Things physically here: loot, interactables, props. Only listed things exist. Entries are added or updated by name; anything you leave out stays as it was.",
            items: {
              type: "object",
              required: ["name"],
              properties: {
                name: { type: "string" },
                note: { type: "string", description: "Optional detail, e.g. 'locked', 'flickering'." },
                takeable: { type: "boolean", description: "True if a player can pick it up into inventory." },
                kind: { type: "string", enum: ["item", "container", "interactable", "obstacle", "clue", "furniture", "other"], description: "Use other for anything unusual; traits/state carry its mechanics." },
                zoneId: { type: "string", description: "Narrative zone containing this object." },
                traits: { type: "array", items: { type: "string" }, description: "Capabilities/states such as locked, readable, flammable, blocks-sight." },
                state: { type: "object", description: "Persistent small facts such as locked=true, charges=2, or contents='medkit'." }
              }
            }
          },
          removeObjects: { type: "array", items: { type: "string" }, description: "Names of things taken, used up or destroyed." },
          zones: {
            type: "array",
            description: "Named narrative positions. Same zone = close/melee; adjacent zone = one normal move; farther zones require multiple moves or suitable range.",
            items: { type: "object", required: ["id", "name"], properties: {
              id: { type: "string" }, name: { type: "string" }, description: { type: "string" },
              adjacentZoneIds: { type: "array", items: { type: "string" } }
            } }
          },
          connections: {
            type: "array",
            description: "Links to other tracked locations, added or updated by destination, including reinforcement time and whether voices carry.",
            items: { type: "object", required: ["destinationId"], properties: {
              destinationId: { type: "string" }, label: { type: "string" }, travelTime: { type: "string" },
              communication: { type: "string", enum: ["open", "shouting", "blocked"] }
            } }
          },
          cover: { type: "array", items: { type: "string" }, description: "Named cover / terrain features usable in combat, e.g. 'overturned server rack', 'conduit bank'." },
          exits: { type: "array", items: { type: "string" }, description: "Ways out, e.g. 'blast doors (north)', 'service duct'." },
          hazards: { type: "array", items: { type: "string" }, description: "Environmental dangers, e.g. 'live wiring', 'static field'." }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "move_player",
      description: "Move one or more players to a location — use when the party splits up or someone travels somewhere else. Companions (ally:true) come along when nobody stays behind, and the TV follows a whole group by itself. Players in different locations act in SEPARATE turn groups. The result lists what is known about the destination; describe a new one with update_location.",
      parameters: {
        type: "object",
        required: ["playerIds", "locationId"],
        properties: {
          playerIds: { type: "array", items: { type: "string" }, description: "Player names or ids to move." },
          locationId: { type: "string", description: "Destination location id (or an existing location's name)." },
          locationName: { type: "string", description: "If creating a brand-new destination, its name." }
          ,zoneId: { type: "string", description: "Optional zone in the destination where the players arrive." }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "move_zone",
      description: "Move a player or NPC to a different narrative zone WITHIN their current location (no location change). Use when someone closes distance, retreats to cover, climbs to a vantage, or repositions in combat. Same zone = melee range; adjacent zone = one move; farther = multiple moves or range.",
      parameters: {
        type: "object",
        required: ["zoneId"],
        properties: {
          playerId: { type: "string", description: "Player name or id to reposition." },
          npcName: { type: "string", description: "NPC/enemy name to reposition (use this OR playerId, not both)." },
          zoneId: { type: "string", description: "Destination zone id within the combatant's current location." }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "set_focus",
      description: "Cut the TV to a location — show that group's backdrop, ambience, and combatants. Use when you switch which separated group you're narrating (intercut). The backdrop and mood for that place are restored automatically.",
      parameters: {
        type: "object",
        required: ["locationId"],
        properties: { locationId: { type: "string", description: "Location id (or name) to focus the TV on." } }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "generate_image",
      description: "Queue an image: scene = widescreen TV backdrop; portrait/profile = square 1:1 character card. Attach characters with playerId or npcName. Returns {queued:true}, NOT an image URL. Continue the turn without waiting or inventing a URL. Request each subject at most once per turn.",
      parameters: {
        type: "object",
        required: ["prompt"],
        properties: {
          prompt: {
            type: "string",
            description: "The detailed prompt for the image generator. IMPORTANT: The image generator is a text-to-image model and has NO knowledge of character names, specific campaigns, or in-game lore. Do NOT just pass a character's name like 'Agent Bravo' or 'Steve'. Instead, you MUST write a highly descriptive prompt describing their physical appearance, face features, gender, age, clothing, posture, and environmental style in detail (e.g. 'A close-up portrait of a rugged 35-year-old male secret agent, short dark hair, wearing a black trench coat, dark dramatic alleyway background, cinematic lighting, 8k resolution')."
          },
          kind: { type: "string", enum: ["scene", "portrait", "profile"], description: "scene = widescreen TV backdrop; portrait and profile = square 1:1 character image." },
          playerId: { type: "string", description: "For portraits of a player character." },
          npcName: { type: "string", description: "For portraits of an NPC/monster — attaches to that story character." }
        }
      }
    }
  }
];

/**
 * In-flight and recently-finished image jobs, keyed by campaign + kind +
 * target + prompt fingerprint. The DM re-issues generate_image for the same
 * subject more often than you'd think — a tool step retried, a turn re-run
 * after a parse failure, or the model simply repeating itself — and each
 * duplicate used to enqueue its own multi-minute provider job for a picture
 * the table already has coming. A key stays here while its job runs and for a
 * grace period after it succeeds, so an immediate repeat is answered from the
 * map. Failed jobs drop their key straight away: asking again after a failure
 * is legitimate.
 */
const IMAGE_JOB_DEDUP_TTL_MS = 5 * 60_000;
const imageJobs = new Map<string, number>();
const playerPortraitAttempts = new Map<string, { attempts: number; retryAfter: number }>();
const PLAYER_PORTRAIT_RETRY_MS = 60_000;
const PLAYER_PORTRAIT_MAX_ATTEMPTS = 3;

export function isSceneImagePending(campaignId: string): boolean {
  return [...imageJobs].some(([key, at]) => at === Infinity && key.startsWith(`${campaignId}|scene|`));
}

function isPlayerPortraitPending(campaignId: string, playerId: string): boolean {
  const target = playerId.toLowerCase();
  return [...imageJobs].some(([key, at]) => at === Infinity &&
    (key.startsWith(`${campaignId}|portrait|${target}|`) || key.startsWith(`${campaignId}|profile|${target}|`)));
}

/** Recover omitted/failed player images without delaying sheets or story turns. */
export function queueMissingPlayerPortraits(campaign: Campaign, playerId?: string) {
  if (campaign.status === "completed") return;
  let queued = 0;
  for (const player of campaign.players) {
    if (queued >= 2) break;
    if (playerId && player.id !== playerId) continue;
    if (player.portraitUrl || player.status === "Generating profile..." || /^error/i.test(player.status || "")) continue;
    if (isPlayerPortraitPending(campaign.id, player.id)) continue;
    const previous = playerPortraitAttempts.get(`${campaign.id}|${player.id.toLowerCase()}`);
    if (previous && (previous.attempts >= PLAYER_PORTRAIT_MAX_ATTEMPTS || Date.now() < previous.retryAfter)) continue;
    const prompt = player.portraitPrompt?.trim() ||
      `Close-up character portrait of ${player.characterName || player.name}. ${player.background || ""} ${player.personality || ""}. Setting: ${campaign.startingStory || campaign.musicTheme || "adventure"}.`;
    const result = queueImageGeneration(campaign.id, { kind: "profile", playerId: player.id, prompt });
    if (result.queued) queued += 1;
  }
}

export function isNpcPortraitPending(campaignId: string, npcName: string): boolean {
  const target = npcName.trim().toLowerCase();
  return [...imageJobs].some(([key, at]) => at === Infinity &&
    (key.startsWith(`${campaignId}|portrait|${target}|`) || key.startsWith(`${campaignId}|profile|${target}|`)));
}

/** Stable short hash of a prompt, insensitive to case and whitespace noise. */
function imagePromptFingerprint(prompt: string): string {
  const normalized = prompt.trim().toLowerCase().replace(/\s+/g, " ");
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) | 0;
  }
  return (hash >>> 0).toString(36);
}

/** Drop expired dedup keys. The map only ever holds a handful of entries. */
function pruneImageJobs(now: number) {
  for (const [key, at] of imageJobs) {
    if (now - at > IMAGE_JOB_DEDUP_TTL_MS) imageJobs.delete(key);
  }
}

function queueImageGeneration(campaignId: string, args: Record<string, unknown>, sceneCampaign?: Campaign): { queued: boolean; deduplicated: boolean } {
  const prompt = String(args.prompt || "").trim();
  const kind = args.kind === "profile" ? "profile" : args.kind === "portrait" ? "portrait" : "scene";
  const playerIdArg = String(args.playerId || "");
  const npcName = typeof args.npcName === "string" ? args.npcName.trim() : "";
  const target = kind !== "scene" ? (playerIdArg || npcName || "unknown") : "scene";

  const now = Date.now();
  pruneImageJobs(now);
  const sceneKey = kind === "scene" && sceneCampaign ? imagePromptFingerprint(`${sceneCampaign.focusedLocationId}|${sceneCampaign.currentScene}|${sceneCampaign.sceneDescription || ""}`) : "";
  const jobKey = `${campaignId}|${kind}|${target.toLowerCase()}|${sceneKey}|${imagePromptFingerprint(prompt)}`;
  if (kind === "scene" && sceneCampaign?.backdropRequest?.status === "pending" &&
    sceneCampaign.backdropRequest.scene === sceneCampaign.currentScene && sceneCampaign.backdropRequest.locationId === sceneCampaign.focusedLocationId &&
    sceneCampaign.backdropRequest.description === sceneCampaign.sceneDescription && isSceneImagePending(campaignId)) return { queued: false, deduplicated: true };
  if ((imageJobs.has(jobKey) && !(kind === "scene" && args.force === true && imageJobs.get(jobKey) !== Infinity)) || (playerIdArg && isPlayerPortraitPending(campaignId, playerIdArg))) {
    void logCampaignEvent(campaignId, "INFO", "Image", "Image job deduplicated", {
      kind,
      target,
      promptChars: prompt.length,
      ageMs: Number.isFinite(imageJobs.get(jobKey)) ? now - (imageJobs.get(jobKey) || now) : undefined
    });
    return { queued: false, deduplicated: true };
  }
  // Pending requests must survive the TTL even with a very slow provider.
  imageJobs.set(jobKey, Infinity);
  const playerKey = playerIdArg ? `${campaignId}|${playerIdArg.toLowerCase()}` : undefined;
  if (playerKey) {
    const previous = playerPortraitAttempts.get(playerKey);
    playerPortraitAttempts.set(playerKey, { attempts: (previous?.attempts || 0) + 1, retryAfter: Infinity });
  }

  void logCampaignEvent(campaignId, "INFO", "Image", "Image job queued", {
    kind,
    target,
    promptChars: prompt.length
  });

  const startedAt = Date.now();
  const sceneRequest = kind === "scene" && sceneCampaign ? {
    id: createId("backdrop"), turnId: sceneCampaign.directionTurnId, scene: sceneCampaign.currentScene,
    locationId: sceneCampaign.focusedLocationId, description: sceneCampaign.sceneDescription, status: "pending" as const, prompt, startedAt: new Date().toISOString()
  } : undefined;
  if (sceneRequest && sceneCampaign) sceneCampaign.backdropRequest = sceneRequest;
  void (async () => {
    // Which backdrop the TV was showing when this job started. If something
    // else has moved the backdrop on by the time this picture arrives, this one
    // is late to a scene that has already been redressed.
    //
    // Deliberately NOT a turn count: housekeeping trims the transcript (so the
    // count goes backwards), and combat's enemy phase, presence weaves and the
    // TPK auto-end all add turns nobody asked for — counting them meant a scene
    // image requested mid-combat could never reach the TV. Nor a scene-text
    // comparison: narrate_turn sets currentScene at the END of the same turn
    // that requested the image, so the text has always "changed" by then.
    let backdropAtQueue: string | undefined;
    try {
      backdropAtQueue = (await getCampaign(campaignId)).currentImageUrl;
    } catch {
      // Unreadable campaign here just means no staleness check — the apply
      // path below re-reads it under the lock anyway.
    }
    try {
      const image = await generateImage(prompt, {
        aspect: kind === "scene" ? "16:9" : "1:1",
        onRetry: ({ attempt, retries, status, error }) => {
          void logCampaignEvent(campaignId, "WARN", "Image", "Image provider retry", {
            kind,
            target,
            attempt,
            retries,
            status,
            error: error instanceof Error ? error.message : error ? String(error) : undefined
          });
        }
      });
      void logCampaignEvent(campaignId, "INFO", "Image", "Image generated", {
        kind,
        durationMs: Date.now() - startedAt,
        promptChars: prompt.length
      });
      // A slow CDN has no reason to hold the turn lock. Resolve the live
      // target again after downloading, as players may have joined meanwhile.
      const owner = playerIdArg || (npcName
        ? (await getCampaign(campaignId)).storyCharacters.find(c => c.name.toLowerCase() === npcName.toLowerCase())?.id || npcName
        : undefined);
      const localUrl = await downloadAndSaveImage(campaignId, image.url,
        kind === "scene" ? "backgrounds" : playerIdArg ? "players" : "npcs", owner);
      const release = await getCampaignLock(campaignId).acquire();
      try {
        const campaign = await getCampaign(campaignId);
        if (kind !== "scene") {
          const player =
            campaign.players.find((item) => item.id === playerIdArg) ||
            campaign.players.find((item) => (item.characterName || item.name).toLowerCase() === playerIdArg.toLowerCase());
          if (player) {
            player.portraitUrl = localUrl;
            player.portraitPrompt = image.prompt;
            if (!campaign.portraits) campaign.portraits = [];
            campaign.portraits.push({
              id: createId("portrait"),
              url: localUrl,
              prompt: image.prompt,
              characterName: player.characterName || player.name,
              createdAt: new Date().toISOString()
            });
            await saveCampaign(campaign);
            imageJobs.set(jobKey, Date.now());
            return;
          }

          const npc = campaign.storyCharacters.find((character) => character.name.toLowerCase() === npcName.toLowerCase());
          if (!npc) throw new Error(`No introduced NPC '${npcName}'. Add them with npcUpdates before requesting a portrait.`);
          npc.portraitUrl = localUrl;
          if (!campaign.portraits) campaign.portraits = [];
          campaign.portraits.push({
            id: createId("portrait"),
            url: localUrl,
            prompt: image.prompt,
            characterName: npc.name,
            createdAt: new Date().toISOString()
          });
          await saveCampaign(campaign);
          imageJobs.set(jobKey, Date.now());
          return;
        }

        const entry = { id: createId("image"), url: localUrl, prompt: image.prompt, createdAt: new Date().toISOString() };
        campaign.images.push(entry);
        // A slow provider can hand back a backdrop minutes later (observed:
        // 5-minute image jobs), by which time the scene director may already
        // have dressed the stage for where the party actually is. Keep the
        // picture in the gallery — the backdrop reconciler can still reuse it
        // when the scene fits again — but don't yank the live TV back to a
        // moment the table has left. Never suppressed when there's no backdrop
        // yet: a first image always shows.
        const request = campaign.backdropRequest;
        const stale = campaign.status !== "active" ||
          (!!sceneRequest && (!request || request.id !== sceneRequest.id || request.status !== "pending" ||
            request.scene !== campaign.currentScene || request.locationId !== campaign.focusedLocationId || request.description !== campaign.sceneDescription)) ||
          (!!backdropAtQueue && campaign.currentImageUrl !== backdropAtQueue);
        if (stale) {
          if (request?.id === sceneRequest?.id && request) request.status = "superseded";
          // A split party moves on while its pictures are painted. This one still belongs to the place it was made for.
          const home = sceneRequest?.locationId !== campaign.focusedLocationId ? campaign.locations?.find((l) => l.id === sceneRequest?.locationId) : undefined;
          const newer = campaign.images.find((i) => i.id === home?.imageId);
          if (home && sceneRequest && !(newer && newer.createdAt > sceneRequest.startedAt)) {
            home.imageId = entry.id;
            home.backdropScene = sceneRequest.scene;
          }
          void logCampaignEvent(campaignId, "WARN", "Image", "Scene image landed stale — kept in gallery only", {
            durationMs: Date.now() - startedAt,
            imageId: entry.id
          });
        } else {
          campaign.currentImageUrl = entry.url;
          campaign.backdropScene = campaign.currentScene;
          campaign.backdropReview = { scene: campaign.currentScene, description: campaign.sceneDescription || "", imageUrl: entry.url, locationId: campaign.focusedLocationId };
          if (request?.id === sceneRequest?.id && request) request.status = "ready";
          safePushDisplayEvent(campaign, { type: "scene", speaker: "Scene", content: "The TV scene background shifts." });
        }
        await saveCampaign(campaign);
      } finally {
        release();
      }
      // Succeeded: restart the dedup grace period from completion, so an
      // immediate repeat request is suppressed but a genuine re-ask later isn't.
      imageJobs.set(jobKey, Date.now());
    } catch (err) {
      // Release pending state even when diagnostic logging itself fails.
      imageJobs.delete(jobKey);
      if (sceneRequest) {
        const release = await getCampaignLock(campaignId).acquire();
        try {
          const fresh = await getCampaign(campaignId);
          if (fresh.backdropRequest?.id === sceneRequest.id) { fresh.backdropRequest.status = "failed"; await saveCampaign(fresh); }
        } finally { release(); }
      }
      if (playerKey) {
        const previous = playerPortraitAttempts.get(playerKey);
        if (previous) previous.retryAfter = Date.now() + PLAYER_PORTRAIT_RETRY_MS;
      }
      console.error(`[Tool Error] Image generation failed for ${campaignId}:`, err);
      const errMsg = err instanceof Error ? err.message : String(err);
      await logCampaignDebug(campaignId, `[Image] Generation failed after configured retries; skipped: ${errMsg}`).catch(() => undefined);
      void logCampaignEvent(campaignId, "ERROR", "Image", "Image generation failed", {
        kind,
        target,
        durationMs: Date.now() - startedAt,
        error: errMsg,
        errorName: err instanceof Error ? err.name : undefined,
        status: (err as { status?: unknown })?.status,
        code: (err as { code?: unknown })?.code
      });
    }
  })();

  return { queued: true, deduplicated: false };
}

export async function runTool(campaignId: string, name: string, args: Record<string, unknown>, context?: AttackContext) {
  try {
    if (name === "resolve_attack") {
      if (!compoundAttacksEnabled() || !context) return { error: "Compound attacks are not enabled for this action." };
      const campaign = await getCampaign(campaignId);
      const result = resolveAttack(campaign, args, context);
      await saveCampaign(campaign);
      return result;
    }
    if (name === "apply_damage") {
      if (!context) return { error: "Harm needs a declared action." };
      const campaign = await getCampaign(campaignId), result = applyDamage(ensureLocations(campaign), args, context);
      await saveCampaign(campaign);
      return result;
    }
    if (name === "update_task") {
      const campaign = await getCampaign(campaignId), result = updateTask(campaign, args, campaign.focusedLocationId);
      if (!("error" in result)) await saveCampaign(campaign);
      return result;
    }
    if (name === "recall_history") {
      const campaign = await getCampaign(campaignId), query = String(args.query || "").trim();
      if (!query) return { error: "Say what to look for in query." };
      const found = recall(campaign, await readTome(campaignId), query, args.locationId ? findPlace(campaign, args.locationId)?.id || String(args.locationId) : undefined);
      return { ok: true, ...found, note: "Past events, oldest first. Current state in context wins where they differ." };
    }
    if (DND_TOOLS.has(name)) {
      const campaign = await getCampaign(campaignId), result = runDndTool(campaign, name, args);
      if (!result.error) await saveCampaign(campaign);
      return result;
    }
    if (name === "roll_dice") {
      const book = /^(1?d20([+-]\d+)?)?$/i.test(String(args.notation || "").replace(/\s+/g, "")) && args.isNpc !== true ? await getCampaign(campaignId) : undefined, checked = book && sheetCheck(book, args);
      if (checked) {
        const { who, label, roll, mode, dc, outcome, margin } = checked, reason = String(args.reason || label);
        safePushDisplayEvent(book, { type: "dice", speaker: "characterName" in who && who.characterName || who.name, playerId: who.id, content: reason, dice: { ...roll, reason, d20Mode: mode, dc, outcome, margin, isNpc: false } });
        await saveCampaign(book);
        return { ...roll, reason, check: label, d20Mode: mode, dc, outcome, margin, note: "The bonus came from the hero's sheet." };
      }
      const mode = args.d20Mode as "normal" | "advantage" | "disadvantage" | undefined;
      // Advantage used to be lost whenever a bonus was sent along with it.
      const plain = String(args.notation || "1d20").replace(/\s+/g, "").match(/^1?d20([+-]\d+)?$/i);
      const campaign = await getCampaign(campaignId), light = !fullRules(campaign);
      const isNpc = args.isNpc === true || args.isNpc === "true";
      const playerId = typeof args.playerId === "string" ? args.playerId : undefined;
      const dcRaw = Number(args.dc), base = Number.isFinite(dcRaw) && dcRaw > 0 ? Math.round(dcRaw) : undefined;
      // The ruling comes before the throw. A bare d20 invites deciding afterwards what it meant.
      if (light && plain && base === undefined) return { error: "Nothing was rolled. Decide the base dc first, then roll. Skip the roll if the action simply works or cannot work." };
      if (light && plain && base! > 30) return { error: "Nothing was rolled. Beyond 30 is impossible as things stand: no check. Offer what would change that, or set the dc for a lesser goal." };
      const hero = campaign.players.find((p) => p.id === playerId), here = hero?.locationId || campaign.focusedLocationId;
      const tracked = light && !!plain && !isNpc && typeof args.task === "string" && !!args.task.trim(), by = { turn: context?.actionKey, playerId };
      const settled = tracked ? settleWithoutRoll(findTask(campaign, args.task, here), args.changed, by) : undefined;
      if (settled) {
        if (!settled.error) await saveCampaign(campaign);
        return settled;
      }
      const roll = mode && plain ? rollD20Mode(mode, Number(plain[1] || 0)) : rollDice(String(args.notation || "1d20"));
      const reason = String(args.reason || "Dice roll");
      const isD20Check = !!plain, window = light ? partialWindow(args.partialWindow) : 0;
      const dc = base !== undefined && light ? effectiveDc(base, campaign.difficulty, isNpc, isD20Check ? roll.modifier : 0) : base;
      const natural = isD20Check ? roll.total - roll.modifier : undefined;
      const judged = isD20Check
        ? judgeD20Outcome({ total: roll.total, natural, dc, partialWindow: window, ...(light ? { baseDc: base } : {}) })
        : {};
      const outcome = judged.outcome;
      const margin = judged.margin;

      const rawSpeaker = typeof args.playerName === "string" && args.playerName.trim()
        ? args.playerName.trim()
        : undefined;
      let speaker = rawSpeaker;
      if (playerId && !speaker) {
        const p = campaign.players.find((pl) => pl.id === playerId);
        if (p) speaker = p.characterName || p.name;
      }
      safePushDisplayEvent(campaign, {
        type: "dice",
        speaker: speaker || (isNpc ? "Enemy" : "Dice"),
        playerId: isNpc ? undefined : playerId,
        content: reason,
        dice: { ...roll, reason, d20Mode: mode, dc, outcome, margin, isNpc }
      });
      const task = tracked && outcome ? recordAttempt(campaign, args, here, { outcome, dc, ...by }) : undefined;
      await saveCampaign(campaign);
      return { ...roll, reason, ...(light && base !== undefined ? { baseDc: base } : {}), dc, outcome, margin, isNpc,
        ...(outcome === "partial-success" && (args.onPartial === "cost" || args.onPartial === "progress") ? { partialGives: args.onPartial } : {}), ...(task ? { task } : {}) };
    }

    if (name === "get_date") return getCurrentDate();

    if (name === "start_combat") {
      const campaign = await getCampaign(campaignId);
      ensureLocations(campaign);
      const loc = getFocusedLocation(campaign);
      const rawOrder = Array.isArray(args.order) ? (args.order as unknown[]).map(String) : undefined;
      const ids = rawOrder
        ?.map((tok) => {
          const p = campaign.players.find(
            (pl) => pl.id === tok || (pl.characterName || pl.name).toLowerCase() === tok.toLowerCase()
          );
          return p?.id;
        })
        .filter((x): x is string => !!x);
      // Pull the declared foes into this fight's location so they show up on
      // the TV rail and party roster where the fight is actually happening,
      // instead of wherever they were last tracked.
      const armed = (Array.isArray(args.foes) ? args.foes : []).filter((f): f is Record<string, unknown> => !!f && typeof f === "object" && typeof (f as any).id === "string");
      const rawEnemyIds = [...new Set([...armed.map((f) => String(f.id)), ...(Array.isArray(args.enemyIds) ? (args.enemyIds as unknown[]).map(String) : [])])];
      for (const one of Array.isArray(args.heroes) ? args.heroes as Array<Record<string, unknown>> : []) {
        const hero = campaign.players.find((p) => p.id === one?.id || (p.characterName || p.name).toLowerCase() === String(one?.id).toLowerCase());
        if (hero) armHero(hero, one, campaign);
      }
      const unchanged: string[] = [];
      const relocatedEnemies: string[] = [], unknown: string[] = [], foeIds = new Set<string>();
      for (const tok of rawEnemyIds) {
        const npc = campaign.storyCharacters.find(
          (c) => c.id === tok || c.name.toLowerCase() === tok.toLowerCase()
        );
        if (!npc) { unknown.push(tok); continue; }
        foeIds.add(npc.id);
        const numbers = armed.find((f) => f.id === tok);
        if (numbers) {
          const kept = armFoe(npc, numbers, campaign);
          if (kept.length) unchanged.push(`${npc.name}: ${kept.join(", ")}`);
        }
        if (npc.locationId !== loc.id) {
          npc.locationId = loc.id;
          npc.zoneId = undefined;
          relocatedEnemies.push(npc.name);
        }
      }
      if (unknown.length) return { error: `No such NPC: ${unknown.join(", ")}. Create them first with update_campaign_state npcUpdates (name, HP), then call start_combat again.` };
      beginFight(campaign, loc, [...foeIds], ids && ids.length ? ids : undefined);
      syncFocusedMirror(campaign);
      await saveCampaign(campaign);
      return { ok: true, mode: "combat", locationId: loc.id, order: loc.turnState?.order, activeId: loc.turnState?.activeId, relocatedEnemies,
        ...(!fullRules(campaign) ? { odds: sizeUp(campaign, loc), oddsNote: "Final chances with difficulty already counted. If they do not suit the story and difficulty, call start_combat again NOW with other numbers; once the fight is announced they hold." } : {}),
        ...(unchanged.length ? { keptAsEstablished: unchanged, keptNote: "The table already knows these numbers. Pass change with an in-world reason to alter them." } : {}),
        foes: (loc.turnState?.foes || []).map((id) => campaign.storyCharacters.find((c) => c.id === id)).map((c) => c && { id: c.id, name: c.name, ...(c.count !== undefined ? { count: c.count } : {}) }),
        ...(loc.turnState?.classic ? { note: "Initiative is thrown and the app now runs the turns. Narrate how the fight breaks out and stop; do not play anybody's turn." }
          : { note: "Some foe has no attacks, so you must play the enemy side yourself. Give every foe its numbers in foes to let the app do it." }) };
    }

    if (name === "end_combat") {
      const campaign = await getCampaign(campaignId);
      ensureLocations(campaign);
      const loc = getFocusedLocation(campaign);
      endCombat(loc);
      calm(campaign, loc);
      syncFocusedMirror(campaign);
      await saveCampaign(campaign);
      return { ok: true, mode: "exploration", locationId: loc.id };
    }

    if (name === "update_location") {
      const campaign = await getCampaign(campaignId);
      ensureLocations(campaign);
      const id = String(args.id || "").trim();
      const loc = (id ? findPlace(campaign, id) : getFocusedLocation(campaign)) || addPlace(campaign, id, String(args.name || ""));
      if (typeof args.name === "string" && args.name.trim()) loc.name = args.name.trim();
      if (typeof args.description === "string") loc.description = args.description;
      if (Array.isArray(args.objects)) {
        const told = (args.objects as any[])
          .map((o) => {
            if (typeof o === "string") return { name: o.trim() };
            if (!o || typeof o !== "object") return null;
            const nm = String(o.name || "").trim();
            if (!nm) return null;
            return {
              name: nm,
              note: typeof o.note === "string" ? o.note : undefined,
              takeable: typeof o.takeable === "boolean" ? o.takeable : undefined,
              kind: ["item", "container", "interactable", "obstacle", "clue", "furniture", "other"].includes(o.kind) ? o.kind : undefined,
              zoneId: typeof o.zoneId === "string" ? o.zoneId : undefined,
              traits: Array.isArray(o.traits) ? o.traits.map(String).filter(Boolean).slice(0, 12) : undefined,
              state: o.state && typeof o.state === "object" && !Array.isArray(o.state) ? o.state : undefined
            };
          })
          .filter((o): o is NonNullable<typeof o> => !!o);
        // What goes unmentioned is still there, with the progress made on it.
        for (const o of told) {
          const known = loc.objects.find((k) => k.name.toLowerCase() === o.name.toLowerCase());
          if (known) Object.assign(known, Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)));
          else loc.objects.push(o);
        }
        loc.objects = loc.objects.slice(-40);
      }
      if (Array.isArray(args.removeObjects)) {
        const gone = new Set((args.removeObjects as unknown[]).map((n) => String(n).trim().toLowerCase()));
        loc.objects = loc.objects.filter((o) => !gone.has(o.name.toLowerCase()));
      }
      if (Array.isArray(args.cover)) loc.cover = (args.cover as unknown[]).map(String).filter(Boolean).slice(0, 20);
      if (Array.isArray(args.exits)) loc.exits = (args.exits as unknown[]).map(String).filter(Boolean).slice(0, 20);
      if (Array.isArray(args.hazards)) loc.hazards = (args.hazards as unknown[]).map(String).filter(Boolean).slice(0, 20);
      const zonesBefore = loc.zones || [];
      if (Array.isArray(args.zones)) loc.zones = (args.zones as any[]).map((z) => ({ id: String(z.id || "").trim(), name: String(z.name || "").trim(), description: typeof z.description === "string" ? z.description : undefined, adjacentZoneIds: Array.isArray(z.adjacentZoneIds) ? z.adjacentZoneIds.map(String).filter(Boolean) : [] })).filter((z) => z.id && z.name).slice(0, 20);
      if (Array.isArray(args.zones)) {
        // Nobody falls out of the place because their corner went unmentioned.
        const used = new Set([...campaign.players, ...campaign.storyCharacters].filter((one) => one.locationId === loc.id).map((one) => one.zoneId));
        for (const zone of zonesBefore) if (used.has(zone.id) && !loc.zones!.some((z) => z.id === zone.id)) loc.zones!.push(zone);
      }
      if (Array.isArray(args.connections)) {
        const told = (args.connections as any[]).map((c) => ({ destinationId: findPlace(campaign, c.destinationId)?.id || String(c.destinationId || "").trim(), label: typeof c.label === "string" ? c.label : undefined, travelTime: typeof c.travelTime === "string" ? c.travelTime : undefined, communication: ["open", "shouting", "blocked"].includes(c.communication) ? c.communication : undefined })).filter((c) => c.destinationId);
        loc.connections = [...(loc.connections || []).filter((k) => !told.some((c) => c.destinationId === k.destinationId)), ...told].slice(-20);
      }
      await saveCampaign(campaign);
      return { ok: true, id: loc.id, name: loc.name };
    }

    if (name === "move_player") {
      const campaign = await getCampaign(campaignId);
      ensureLocations(campaign);
      const ids = Array.isArray(args.playerIds) ? (args.playerIds as unknown[]).map(String) : [];
      const locKey = String(args.locationId || "").trim();
      const heroes = ids.map((tok) => ({ tok, p: campaign.players.find((pl) => pl.id === tok || (pl.characterName || pl.name).toLowerCase() === tok.toLowerCase()) }));
      const notMoved = heroes.filter(({ p }) => !p || p.away || awaitingEntry(p)).map(({ tok }) => tok);
      if (!locKey && !args.locationName) return { error: "Say where to in locationId." };
      if (notMoved.length === heroes.length) return { error: `Nobody moved. Not in play: ${notMoved.join(", ") || "no playerIds given"}.` };
      const known = findPlace(campaign, locKey) || findPlace(campaign, args.locationName);
      const loc = known || addPlace(campaign, locKey, String(args.locationName || locKey));
      const before = whereHeroesAre(campaign), moved: string[] = [];
      for (const { p } of heroes) {
        if (!p || p.away || awaitingEntry(p)) continue;
        joinPlaces(campaign.locations!.find((l) => l.id === p.locationId), loc);
        goTo(campaign, p, loc);
        standIn(campaign, p, args.zoneId);
        moved.push(p.characterName || p.name);
      }
      const tvFollowed = followHeroes(campaign, before);
      syncFocusedMirror(campaign);
      await saveCampaign(campaign);
      return { ok: true, locationId: loc.id, name: loc.name, moved, ...(notMoved.length ? { notMoved } : {}), tvFollowed,
        alsoHere: [...campaign.players.filter((p) => p.locationId === loc.id && !p.away && !awaitingEntry(p)).map((p) => p.characterName || p.name).filter((n) => !moved.includes(n)), ...campaign.storyCharacters.filter((c) => c.locationId === loc.id).map((c) => c.name)],
        ...(known ? { place: { description: loc.description, objects: loc.objects, cover: loc.cover, exits: loc.exits, hazards: loc.hazards, zones: loc.zones, lastSeen: loc.lastSeen } } : { note: "A new place. Describe it with update_location before anyone uses it." }) };
    }

    if (name === "move_zone") {
      const campaign = await getCampaign(campaignId);
      ensureLocations(campaign);
      const zoneId = String(args.zoneId || "").trim();
      if (!zoneId) return { error: "zoneId is required." };
      const playerTok = typeof args.playerId === "string" ? String(args.playerId).trim() : "";
      const npcTok = typeof args.npcName === "string" ? String(args.npcName).trim() : "";
      if (!playerTok && !npcTok) return { error: "Provide playerId or npcName." };

      const one = playerTok
        ? campaign.players.find((pl) => pl.id === playerTok || (pl.characterName || pl.name).toLowerCase() === playerTok.toLowerCase())
        : campaign.storyCharacters.find((ch) => ch.id === npcTok || ch.name.toLowerCase() === npcTok.toLowerCase());
      if (!one) return { error: `No ${playerTok ? "player" : "NPC"} '${playerTok || npcTok}'.` };
      if ("joinedAt" in one && (one.away || awaitingEntry(one))) return { error: "This hero is outside the scene." };
      // A zone nobody defined yet is added, so the position is still tracked.
      standIn(campaign, one, zoneId);
      await saveCampaign(campaign);
      return { ok: true, zoneId: one.zoneId, locationId: one.locationId, moved: "characterName" in one && one.characterName || one.name };
    }

    if (name === "set_focus") {
      const campaign = await getCampaign(campaignId);
      ensureLocations(campaign);
      const locKey = String(args.locationId || "").trim();
      const loc = findPlace(campaign, locKey);
      if (!loc) return { error: `No location '${locKey}'. Create it with update_location first.` };
      applyFocus(campaign, loc);
      await saveCampaign(campaign);
      return { ok: true, focusedLocationId: loc.id, name: loc.name };
    }

    if (name === "set_ambience") {
      const moods: AmbienceMood[] = ["calm", "tense", "adrenaline", "battle", "boss", "mystery", "dread", "triumph", "wonder", "somber", "outro"];
      // An invalid mood used to silently become "calm" — the DM believed it
      // had set "battle" while the TV played tavern music. Tell it instead.
      const rawMood = String(args.mood || "").trim().toLowerCase();
      if (!moods.includes(rawMood as AmbienceMood)) {
        return { error: `Unknown mood '${String(args.mood)}'. Pick one of: ${moods.join(", ")}.` };
      }
      const mood = rawMood as AmbienceMood;
      const rawIntensity = Number(args.intensity ?? 0.6);
      const validSounds = AMBIENCE_SOUNDS;
      const validAcoustics = AMBIENCE_ACOUSTICS;
      const sounds = Array.isArray(args.sounds)
        ? args.sounds.map(String).filter((sound): sound is AmbienceSound => validSounds.includes(sound as AmbienceSound)).slice(0, 2)
        : undefined;
      const acoustics = Array.isArray(args.acoustics)
        ? args.acoustics.map(String).filter((acoustic): acoustic is AmbienceAcoustic => validAcoustics.includes(acoustic as AmbienceAcoustic)).slice(0, 2)
        : undefined;
      const campaign = await getCampaign(campaignId);
      campaign.ambience = {
        mood,
        intensity: Number.isFinite(rawIntensity) ? Math.max(0, Math.min(1, rawIntensity)) : 0.6,
        note: typeof args.note === "string" && args.note.trim() ? args.note.trim() : undefined,
        sounds: sounds?.length ? sounds : undefined,
        acoustics: acoustics?.length ? acoustics : undefined,
        visuals: normalizeAmbienceVisuals(args.visuals),
        updatedAt: new Date().toISOString()
      };
      await saveCampaign(campaign);
      return { ok: true, mood, intensity: campaign.ambience.intensity, sounds, acoustics, visuals: campaign.ambience.visuals || ["none"] };
    }

    if (name === "set_theme") {
      const theme = MUSIC_THEMES.includes(args.theme as MusicTheme) ? (args.theme as MusicTheme) : null;
      if (!theme) return { error: `Unknown theme '${String(args.theme)}'. Pick one of: ${MUSIC_THEMES.join(", ")}.` };
      const campaign = await getCampaign(campaignId);
      campaign.musicTheme = theme;
      await saveCampaign(campaign);
      return { ok: true, theme };
    }

    if (name === "trigger_effect") {
      const validCues = SFX_CUES;
      const visualKinds = EFFECT_KINDS;
      const cues = Array.isArray(args.cues)
        ? args.cues.map(String).filter((cue): cue is SfxCue => validCues.includes(cue as SfxCue)).slice(0, 4)
        : [];
      const rawVisual = String(args.visual || "none").trim().toLowerCase();
      if (rawVisual !== "none" && !visualKinds.includes(rawVisual as StageEffectKind)) {
        return { error: `Unknown visual '${String(args.visual)}'. Pick one of: none, ${visualKinds.join(", ")}.` };
      }
      const visual = rawVisual === "none" ? undefined : rawVisual as StageEffectKind;
      if (!cues.length && !visual) return { error: "Choose at least one valid cue or visual effect." };
      const rawStrength = Number(args.strength ?? 0.6);
      const rawRepeat = Number(args.repeat ?? 1);
      const rawDelay = Number(args.delayMs ?? 0);
      const campaign = await getCampaign(campaignId);
      pushStageSfx(campaign, cues, {
        visual,
        strength: Number.isFinite(rawStrength) ? rawStrength : 0.6,
        repeat: Number.isFinite(rawRepeat) ? rawRepeat : 1,
        delayMs: Number.isFinite(rawDelay) ? rawDelay : 0
      });
      await saveCampaign(campaign);
      return { ok: true, cues, visual: visual || "none", repeat: Math.max(1, Math.round(rawRepeat) || 1) };
    }

    if (name === "end_campaign") {
      const campaign = await getCampaign(campaignId);
      if (campaign.status === "completed") {
        return { ok: true, alreadyEnded: true, ending: campaign.ending };
      }
      endCampaign(campaign, {
        kind: String(args.kind || "bittersweet"),
        title: String(args.title || "The End"),
        summary: String(args.summary || "The saga closes."),
        worldFate: typeof args.worldFate === "string" ? args.worldFate : undefined,
        legacy: typeof args.legacy === "string" ? args.legacy : undefined,
        epitaph: typeof args.epitaph === "string" ? args.epitaph : undefined,
        highlights: Array.isArray(args.highlights) ? (args.highlights as unknown[]).map(String) : undefined,
        stats: Array.isArray(args.stats)
          ? (args.stats as Array<Record<string, unknown>>).map((stat) => ({
              label: String(stat?.label || ""),
              value: String(stat?.value ?? "")
            }))
          : undefined,
        // cast is validated/normalized inside endCampaign (per-player credits).
        cast: args.cast
      });
      await saveCampaign(campaign);
      return { ok: true, ending: campaign.ending };
    }

    if (name === "read_campaign_file") {
      return { content: await readCampaignTextFile(campaignId, String(args.path)) };
    }

    if (name === "write_campaign_file") {
      await writeCampaignTextFile(campaignId, String(args.path), String(args.content || ""));
      return { ok: true };
    }

    if (name === "update_campaign_state") {
      const campaign = await getCampaign(campaignId);
      ensureLocations(campaign);
      const focusedLocation = getFocusedLocation(campaign);
      if (typeof args.currentScene === "string" && args.currentScene.trim()) campaign.currentScene = sanitizeSceneLabel(args.currentScene);
      if (typeof args.overview === "string") campaign.overview = stripSuggestedActions(args.overview);
      if (typeof args.memory === "string") campaign.memory = args.memory;
      if (typeof args.currentImageUrl === "string" && args.currentImageUrl.trim()) {
        campaign.currentImageUrl = args.currentImageUrl.trim();
        safePushDisplayEvent(campaign, { type: "scene", speaker: "Scene", content: "The TV scene background shifts." });
      }
      if (Array.isArray(args.displayEvents)) {
        for (const event of args.displayEvents as Array<Record<string, unknown>>) {
          const type = ["narration", "dialogue", "playerAction", "scene", "system"].includes(String(event.type))
            ? String(event.type)
            : "narration";
          safePushDisplayEvent(campaign, {
            type: type as "narration" | "dialogue" | "playerAction" | "scene" | "system",
            speaker: typeof event.speaker === "string" ? event.speaker : undefined,
            playerId: typeof event.playerId === "string" ? event.playerId : undefined,
            content: stripSuggestedActions(String(event.content || ""))
          });
        }
      }
      if (Array.isArray(args.suggestedActions)) {
        campaign.suggestedActions = normalizeActions(args.suggestedActions).slice(0, 6);
      }
      if (Array.isArray(args.partyActions)) {
        campaign.partyActions = normalizeActions(args.partyActions).slice(0, 4);
      }
      if (Array.isArray(args.playerActions)) {
        for (const update of args.playerActions as Array<Record<string, unknown>>) {
          // Models routinely send the character/player NAME where the opaque
          // id belongs (especially on the setup turn) — accept both, else the
          // actions silently vanish and the controller shows empty cards.
          const token = String(update.playerId || "");
          const player =
            campaign.players.find((p) => p.id === token) ||
            campaign.players.find((p) => (p.characterName || p.name).toLowerCase() === token.toLowerCase());
          if (!player || player.away || awaitingEntry(player)) continue;
          campaign.playerActions[player.id] = normalizeActions(update.actions).slice(0, 4);
        }
      }
      const before = whereHeroesAre(campaign), placed = new Set<string>();
      if (Array.isArray(args.playerUpdates)) {
        for (const update of args.playerUpdates as Array<Record<string, unknown>>) {
          const nameToken = String(update.playerName || update.playerId || "").toLowerCase();
          const player =
            campaign.players.find((item) => item.id === String(update.playerId || "")) ||
            campaign.players.find((item) => (item.characterName || item.name).toLowerCase() === nameToken);
          if (!player || player.away || awaitingEntry(player)) continue;
          if (Array.isArray(update.inventory)) player.inventory = update.inventory.map(String);
          if (Array.isArray(update.abilities)) player.abilities = update.abilities.map(String);
          if (typeof update.notes === "string") player.notes = update.notes;
          if (typeof update.characterName === "string") player.characterName = update.characterName;
          if (typeof update.status === "string") player.status = update.status;
          if (typeof update.portraitUrl === "string" && isValidImageUrl(update.portraitUrl)) player.portraitUrl = update.portraitUrl;
          if (typeof update.portraitPrompt === "string") player.portraitPrompt = update.portraitPrompt;
          if (typeof update.color === "string") player.color = update.color;
          applyPosition(campaign, player, update);
          armHero(player, update, campaign);
          applyConditionFields(player, update);
          if (Array.isArray(update.stats)) {
            settleStats(player, mergeStats(player.stats, update.stats));
          }
        }
      }
      if (Array.isArray(args.npcUpdates)) {
        for (const update of args.npcUpdates as Array<Record<string, any>>) {
          let char = resolveOrPromoteNpc(campaign, update, focusedLocation.id);
          if (char) {
            if (typeof update.name === "string") char.name = update.name;
            if (typeof update.description === "string") char.description = update.description;
            if (typeof update.portraitUrl === "string" && isValidImageUrl(update.portraitUrl)) char.portraitUrl = update.portraitUrl;
            if (typeof update.status === "string") char.status = update.status;
            if (typeof update.color === "string") char.color = update.color;
            applyPosition(campaign, char, update);
            if (update.locationId) placed.add(char.id);
            if (Array.isArray(update.inventory)) char.inventory = update.inventory.map(String);
            if (Array.isArray(update.abilities)) char.abilities = update.abilities.map(String);
            applyNpcGroupFields(char, update);
            applyConditionFields(char, update);
            if (Array.isArray(update.stats)) {
              char.stats = mergeStats(char.stats, steadyStats(campaign, char, update));
            }
            armFoe(char, foeNumbers(update, campaign), campaign);
          } else {
            // A brand-new NPC/enemy defaults to wherever the party currently is
            // (the focused location) so it shows up in the same right-side rail
            // and combat as the players it just appeared in front of, instead of
            // silently landing on the campaign's very first location.
            const npc: StoryCharacter = {
              id: String(update.id || createId("character")),
              name: String(update.name || "NPC"),
              description: String(update.description || ""),
              portraitUrl: isValidImageUrl(update.portraitUrl) ? update.portraitUrl : undefined,
              status: update.status,
              color: update.color,
              locationId: findPlace(campaign, update.locationId)?.id || focusedLocation.id,
              inventory: Array.isArray(update.inventory) ? update.inventory.map(String) : [],
              abilities: Array.isArray(update.abilities) ? update.abilities.map(String) : [],
              stats: Array.isArray(update.stats) ? mergeStats([], update.stats) : []
            };
            applyNpcGroupFields(npc, update);
            applyConditionFields(npc, update);
            campaign.storyCharacters.push(npc);
            standIn(campaign, npc, update.zoneId);
            armFoe(npc, foeNumbers(update, campaign), campaign);
          }
        }
      }
      followHeroes(campaign, before, placed);
      await saveCampaign(campaign);
      return { ok: true };
    }

    if (name === "generate_image") {
      const prompt = String(args.prompt || "").trim();
      let playerId = String(args.playerId || "").trim();
      const npcName = String(args.npcName || "").trim();
      const kind = args.kind === "profile" ? "profile" : args.kind === "portrait" || playerId || npcName ? "portrait" : "scene";
      if (!prompt) return { error: "Image generation needs a prompt." };
      if (playerId && npcName) return { error: "Use either playerId or npcName, not both." };
      if (kind !== "scene" && !playerId && !npcName) {
        return { error: "Portraits need a target: pass playerId for a player, or npcName for an NPC/monster." };
      }
      if (playerId) {
        const campaign = await getCampaign(campaignId);
        const player = campaign.players.find((p) => p.id === playerId || (p.characterName || p.name).toLowerCase() === playerId.toLowerCase());
        if (!player) return { error: `No player '${playerId}'. Use an existing player id.` };
        playerId = player.id;
      }
      if (npcName) {
        const campaign = await getCampaign(campaignId);
        const npc = campaign.storyCharacters.find((character) => character.name.toLowerCase() === npcName.toLowerCase());
        if (!npc) return { error: `No introduced NPC '${npcName}'. Add them with npcUpdates before requesting a portrait.` };
      }
      const sceneCampaign = kind === "scene" ? await getCampaign(campaignId) : undefined;
      const outcome = queueImageGeneration(campaignId, { ...args, kind, playerId, npcName }, sceneCampaign);
      if (outcome.queued && sceneCampaign) await saveCampaign(sceneCampaign);
      if (outcome.deduplicated) {
        return {
          queued: true,
          kind,
          prompt,
          deduplicated: true,
          note: "An identical image for this subject is already generating. Do not request it again — continue the turn."
        };
      }
      return { queued: true, kind, prompt };
    }

    throw new Error(`Unknown tool: ${name}`);
  } catch (err: any) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error(`[Tool Error] Tool ${name} failed:`, err);
    await logCampaignDebug(campaignId, `[Tool Error] Tool ${name} failed: ${errorMsg}`);
    return { error: `Tool ${name} failed: ${errorMsg}` };
  }
}

function stripSuggestedActions(text: string) {
  return text
    .replace(/\n?\s*Suggested Actions?:[\s\S]*$/i, "")
    .replace(/\n?\s*Controller choices?:[\s\S]*$/i, "")
    .trim();
}

// currentScene is a short location LABEL, not narrative prose — the schema
// description is only a nudge, and a model has occasionally ignored it and
// dumped the whole campaign backstory in there instead. That value gets
// re-injected into the system prompt every subsequent turn and rendered as a
// pill-shaped chip on the TV, so an unbounded string both wastes tokens turn
// after turn and balloons that chip into a giant blob. Clamp defensively
// regardless of what the model sends.
function sanitizeSceneLabel(value: string): string {
  const flat = value.replace(/\s+/g, " ").trim();
  return flat.length > 90 ? `${flat.slice(0, 89).trimEnd()}…` : flat;
}

/** Apply group/mob fields (count, maxCount, isGroup) to an NPC from an update. */
export function applyNpcGroupFields(char: StoryCharacter, update: Record<string, any>) {
  if (typeof update.isGroup === "boolean") char.isGroup = update.isGroup;
  const count = Number(update.count);
  if (Number.isFinite(count) && count >= 0) char.count = Math.round(count);
  const maxCount = Number(update.maxCount);
  if (Number.isFinite(maxCount) && maxCount >= 0) char.maxCount = Math.round(maxCount);
  // Seed maxCount from the first count we see so "N left / M" reads correctly.
  if (char.count !== undefined && char.maxCount === undefined) char.maxCount = char.count;
  // A count that isn't exactly 1 implies a group unless told otherwise.
  if (char.isGroup === undefined && char.count !== undefined && char.count !== 1) char.isGroup = true;
  if (typeof update.ally === "boolean") char.ally = update.ally || undefined;
}

/** Apply structured combat conditions + the canAct gate to a player or NPC. */
export function applyConditionFields(entity: { conditions?: string[]; canAct?: boolean; swift?: boolean }, update: Record<string, any>) {
  if (typeof update.instantSpeed === "boolean") entity.swift = update.instantSpeed;
  if (Array.isArray(update.conditions)) entity.conditions = update.conditions.map(String);
  if (typeof update.canAct === "boolean") entity.canAct = update.canAct;
}

function mergeStats(currentStats: PlayerStat[] | undefined, incomingStats: any[]): PlayerStat[] {
  const merged = Array.isArray(currentStats) ? [...currentStats] : [];
  for (const s of incomingStats) {
    if (!s || typeof s !== "object") continue;
    const name = String(s.name || "").trim();
    if (!name) continue;
    const value = Number(s.value);
    if (!Number.isFinite(value)) continue; // value is the one field we truly need
    const incomingMax = Number(s.maxValue);
    const color = typeof s.color === "string" ? s.color : undefined;
    const idx = merged.findIndex((stat) => stat.name.toLowerCase() === name.toLowerCase());
    if (idx >= 0) {
      const prev = merged[idx];
      // maxValue omitted → keep the existing max rather than dropping the stat.
      const maxValue = Number.isFinite(incomingMax) && incomingMax > 0 ? incomingMax : prev.maxValue;
      merged[idx] = { name: prev.name, value, maxValue, color: color ?? prev.color };
    } else {
      const maxValue = Number.isFinite(incomingMax) && incomingMax > 0 ? incomingMax : (value > 0 ? value : 10);
      merged.push({ name, value, maxValue, color });
    }
  }
  return merged;
}
