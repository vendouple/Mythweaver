/**
 * Which physical dice to throw for a server roll.
 *
 * A d20 or smaller is one die. Anything larger is read the way a table reads a
 * d100: one ten-sided die per digit, with all zeros standing for the top number.
 */
export type Lettering = "plain" | "units" | "tens" | "hundreds";
export type HandDie = {
  /** Slot to land on. */
  value: number;
  style: Lettering;
  /** Index of the roll this die belongs to. */
  roll: number;
};
const MOST_DICE = 5;

export function handOf(sides: number, rolls: number[]): { sides: number; dice: HandDie[] } {
  if (sides <= 20) return { sides, dice: rolls.slice(0, MOST_DICE).map((value, roll) => ({ value, style: "plain", roll })) };
  const styles: Lettering[] = sides > 100 ? ["hundreds", "tens", "units"] : ["tens", "units"];
  const dice = rolls.slice(0, Math.floor(MOST_DICE / styles.length)).flatMap((value, roll) =>
    styles.map((style) => ({ value: digit(value, style) || 10, style, roll })));
  return { sides: 10, dice };
}

const digit = (value: number, style: Lettering) =>
  Math.floor(value / { plain: 1, units: 1, tens: 10, hundreds: 100 }[style]) % 10;

/** What is printed for a slot. Odd dice such as a d3 repeat their numbers around a larger body. */
export const lettering = (slot: number, style: Lettering, sides: number) =>
  style === "plain" ? String(((slot - 1) % sides) + 1) : (slot % 10) + { units: "", tens: "0", hundreds: "00" }[style];
