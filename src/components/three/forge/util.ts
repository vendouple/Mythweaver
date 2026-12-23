export const TAU = Math.PI * 2;
/** Width of a table tile, side to side, and how far apart rows of them lie. A plot of land is exactly one tile. */
export const TILE = 0.92, ROW = Math.sin(Math.PI / 3);

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Smoothstep between two edges. */
export function smooth(a: number, b: number, x: number) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** Frame-rate independent easing amount for a given speed. */
export const approach = (dt: number, speed: number) => 1 - Math.exp(-dt * speed);

export function hashString(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Small seeded generator. The same seed always gives the same world and the same throw. */
export function seeded(seed: number | string) {
  let s = typeof seed === "string" ? hashString(seed) : seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
