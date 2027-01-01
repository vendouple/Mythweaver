export type DiceRoll = {
  notation: string;
  rolls: number[];
  modifier: number;
  total: number;
};

export type DiceOutcome =
  | "critical-success"
  | "strong-success"
  | "success"
  | "partial-success"
  | "failure"
  | "hard-failure"
  | "critical-failure";

export type Difficulty = "easy" | "medium" | "hard" | "insane";

const dicePattern = /^(\d*)d(\d+)([+-]\d+)?$/i;

export function rollDice(notation: string): DiceRoll {
  const normalized = notation.trim().replace(/\s+/g, "");
  const match = normalized.match(dicePattern);
  if (!match) throw new Error("Dice notation must look like 1d20, 2d6+3, or 4d8-1");

  const count = Number(match[1] || "1");
  const sides = Number(match[2]);
  const modifier = Number(match[3] || "0");

  if (count < 1 || count > 100 || sides < 2 || sides > 1000) {
    throw new Error("Dice count or sides out of allowed range");
  }

  const rolls = Array.from({ length: count }, () => Math.floor(Math.random() * sides) + 1);
  const total = rolls.reduce((sum, roll) => sum + roll, 0) + modifier;
  return { notation: normalized, rolls, modifier, total };
}

/** A d20 thrown once, or twice keeping the better or worse, plus a bonus. */
export function rollD20Mode(mode: "normal" | "advantage" | "disadvantage" = "normal", modifier = 0) {
  const bonus = modifier ? `${modifier > 0 ? "+" : ""}${modifier}` : "";
  if (mode === "normal") return rollDice(`1d20${bonus}`);
  const rolls = [rollDice("1d20").rolls[0], rollDice("1d20").rolls[0]];
  const chosen = mode === "advantage" ? Math.max(...rolls) : Math.min(...rolls);
  return { notation: `1d20${bonus} ${mode}`, rolls, modifier, total: chosen + modifier };
}

/** The DM sets the near-miss window before the throw. Full rules use zero. */
export function partialWindow(value: unknown): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 4 ? value : 2;
}

export function lightDamage(total: number, graze: boolean): number {
  return Math.max(1, graze ? Math.floor(total / 2) : total);
}

/** The best a plain d20 can show. */
const DIE = 20;

export function judgeD20Outcome(opts: {
  total: number;
  natural?: number;
  dc?: number;
  partialWindow?: number;
  /** The ruling before campaign difficulty. Above 20 even a perfect throw may fall short. */
  baseDc?: number;
}): { outcome?: DiceOutcome; margin?: number } {
  const { total, natural, dc } = opts;
  // The best that can be had, without granting what was out of reach.
  if (natural === 20 && dc !== undefined && total < dc && (opts.baseDc ?? 0) > DIE) return { outcome: "partial-success", margin: total - dc };
  if (natural === 20) return { outcome: "critical-success", margin: dc !== undefined ? total - dc : undefined };
  if (natural === 1) return { outcome: "critical-failure", margin: dc !== undefined ? total - dc : undefined };
  if (dc === undefined || !Number.isFinite(dc)) return {};

  const margin = total - dc;

  if (margin >= 5) return { outcome: "strong-success", margin };
  if (margin >= 0) return { outcome: "success", margin };
  if (margin >= -4) {
    return { outcome: margin >= -partialWindow(opts.partialWindow) ? "partial-success" : "failure", margin };
  }
  return { outcome: "hard-failure", margin };
}

/** Base DC shift applied by campaign difficulty (before ability fit). */
export function difficultyDcBias(difficulty?: Difficulty | string): number {
  switch (difficulty) {
    case "easy": return -2;
    case "hard": return 2;
    case "insane": return 4;
    default: return 0;
  }
}

/** The same setting for a foe's roll against a hero: harder games make foes surer, not clumsier. */
export const foeDcBias = (difficulty?: Difficulty | string) => 0 - difficultyDcBias(difficulty);

/**
 * The number to reach once campaign difficulty has had its one say. The DM's own
 * ruling is never lowered: a base above 20 stays beyond a plain die. Difficulty
 * alone does not make a possible task impossible, so a base up to 20 stops at
 * the best total this roll can show.
 */
export function effectiveDc(base: number, difficulty: Difficulty | string | undefined, foe = false, modifier = 0): number {
  const shifted = base + (foe ? foeDcBias : difficultyDcBias)(difficulty);
  return Math.max(2, base <= DIE ? Math.min(shifted, DIE + Math.max(0, modifier)) : shifted);
}

/** How often a d20 reaches a number, 0 to 1. A 20 always does and a 1 never does. */
export function chanceToHit(dc: number, modifier = 0): number {
  return Math.max(1, Math.min(19, 21 - (dc - modifier))) / 20;
}

/** The average of dice such as 2d6+3. */
export function averageOf(notation: string): number {
  const m = notation.replace(/\s+/g, "").match(dicePattern);
  return m ? Number(m[1] || 1) * (Number(m[2]) + 1) / 2 + Number(m[3] || 0) : Number(notation) || 0;
}
