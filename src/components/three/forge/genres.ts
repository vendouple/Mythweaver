import { cloth, inset, Kit, lamp, leaf, metal, paint, water, type Ground, type Paint, type V3 } from "./kit";
import type { ThemeKey } from "../themeVisuals";
import { seeded, smooth, TAU } from "./util";

/** Light and air for a world made of a single genre. */
export type Air = { sky: string; horizon: string; sun: string; sunPower: number; fill: number; stone: string; accent: string; cloud: string; stars: number; haze: number };
export type Genre = {
  air: Air;
  ground: Ground;
  /** The one thing this genre is remembered by. */
  hero: (k: Kit) => void;
  /** Ground under the hero, when it needs its own shape. */
  stage?: Partial<Ground>;
  house: (k: Kit, i: number) => void;
  flora: (k: Kit, i: number) => void;
  /** Building spacing in towns. */
  dense?: number;
};

/* Shared pieces ------------------------------------------------------------------------ */
const warm = lamp("#ffb45e"), pale = lamp("#ffe3b0", 2), cyan = lamp("#58e6ff", 3), pink = lamp("#ff3d9a", 3.4), red = lamp("#ff3b30", 3), violet = lamp("#a66bff", 3.2);
const bark = paint("#5a4030"), char = paint("#231e22"), plank = paint("#8a623c"), darkWood = paint("#4d3524");
const stone = paint("#b9b0a0"), paleStone = paint("#dcd5c6"), greyStone = paint("#7d8088"), steel = metal("#aab4c0", 0.38), iron = metal("#4b4f58", 0.5), gold = metal("#ffc25a", 0.24), brass = metal("#d99a46", 0.3), copper = metal("#c26e42", 0.36), rust = paint("#8b4a28", 0.9, 0.25);
const white = paint("#eef0f2", 0.55), concrete = paint("#8e8a84"), glass = paint("#3e6f8f", 0.12, 0.65);

function round(k: Kit, colors: Paint[], s = 1) {
  k.drum(0.07 * s, 0.4 * s, 0, 0, 0, bark, 0.7, 7);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + k.rand();
    k.ball(k.range(0.2, 0.3) * s, Math.cos(a) * 0.17 * s, (0.5 + k.rand() * 0.22) * s, Math.sin(a) * 0.17 * s, k.pick(colors), 0.85, 1);
  }
  k.ball(0.27 * s, 0, 0.78 * s, 0, colors[0], 0.9, 1);
}
function pine(k: Kit, look: Paint, s = 1, cap?: Paint) {
  k.drum(0.05 * s, 0.25 * s, 0, 0, 0, bark, 1, 6);
  for (let i = 0; i < 4; i++) k.cone((0.33 - i * 0.065) * s, 0.42 * s, 0, (0.17 + i * 0.23) * s, 0, look, 9, { ry: i });
  if (cap) k.cone(0.13 * s, 0.24 * s, 0, 1.06 * s, 0, cap, 9);
}
function bare(k: Kit, look: Paint, s = 1) {
  const grow = (from: V3, dir: V3, len: number, r: number, depth: number) => {
    const to: V3 = [from[0] + dir[0] * len, from[1] + dir[1] * len, from[2] + dir[2] * len];
    k.beam(from, to, r, r * 0.6, look);
    if (depth) for (let i = 0; i < 3; i++) {
      const a = k.rand() * TAU, w = k.range(0.5, 0.95);
      grow(to, [dir[0] * 0.5 + Math.cos(a) * w, 0.55 + k.rand() * 0.35, dir[2] * 0.5 + Math.sin(a) * w], len * 0.58, r * 0.55, depth - 1);
    }
  };
  grow([0, 0, 0], [k.range(-0.15, 0.15), 1, k.range(-0.15, 0.15)], 0.55 * s, 0.07 * s, 2);
}
function palm(k: Kit, s = 1) {
  const lean = 0.35 * s, trunk = paint("#8c6a45");
  const at = (t: number): V3 => [lean * t * t, 1.25 * s * t, 0];
  for (let i = 0; i < 5; i++) k.beam(at(i / 5), at((i + 1) / 5), (0.075 - i * 0.008) * s, (0.067 - i * 0.008) * s, trunk);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU, c = Math.cos(a), t = Math.sin(a), look = leaf(i % 2 ? "#3f8f3c" : "#5aa845");
    k.beam([lean, 1.25 * s, 0], [lean + c * 0.32 * s, 1.36 * s, t * 0.32 * s], 0.045 * s, 0.05 * s, look, 7);
    k.beam([lean + c * 0.32 * s, 1.36 * s, t * 0.32 * s], [lean + c * 0.62 * s, 1.14 * s, t * 0.62 * s], 0.05 * s, 0.008 * s, look, 7);
  }
  for (let i = 0; i < 3; i++) k.ball(0.05 * s, lean + Math.cos(i * 2) * 0.07, 1.2 * s, Math.sin(i * 2) * 0.07, darkWood, 1, 1);
}
function cactus(k: Kit, s = 1) {
  const g = paint("#4e7d43");
  k.drum(0.09 * s, 0.75 * s, 0, 0, 0, g, 0.85, 8).ball(0.077 * s, 0, 0.75 * s, 0, g, 1, 1);
  for (const [d, h] of [[1, 0.3], [-1, 0.42]]) {
    k.beam([0, h * s, 0], [d * 0.2 * s, h * s, 0], 0.06 * s, 0.06 * s, g).beam([d * 0.2 * s, h * s, 0], [d * 0.2 * s, (h + 0.27) * s, 0], 0.06 * s, 0.05 * s, g).ball(0.053 * s, d * 0.2 * s, (h + 0.27) * s, 0, g, 1, 1);
  }
}
/** Small gabled house with a door, chimney and lit windows. */
function cottage(k: Kit, wall: Paint, roof: Paint, light: Paint, s = 1, chimney = stone) {
  const w = 0.62 * s, d = 0.85 * s, h = 0.42 * s;
  k.box(w, h, d, 0, 0, 0, wall).gable(w, 0.42 * s, d * 0.98, 0, h, 0, wall);
  for (const e of [-1, 1]) k.box(0.55 * s, 0.045 * s, d * 1.14, e * 0.18 * s, h + 0.2 * s, 0, roof, { rz: -e * 0.93 });
  k.box(0.13 * s, 0.4 * s, 0.13 * s, 0.17 * s, h + 0.12 * s, -0.2 * s, chimney);
  k.box(0.14 * s, 0.25 * s, 0.02, 0, 0, d / 2, darkWood);
  k.windows(w, h, d, 0, 0, 0, 2, 1, [light], 0.85, 0, 0.36);
}
function tower(k: Kit, r: number, h: number, x: number, z: number, wall: Paint, roof: Paint, light?: Paint, y = 0) {
  k.drum(r * 1.12, h * 0.1, x, y, z, wall, 0.92, 14).drum(r, h, x, y, z, wall, 0.92, 14).drum(r * 1.18, h * 0.07, x, y + h, z, wall, 1, 14);
  for (let i = 0; i < 7; i++) k.box(r * 0.36, r * 0.32, r * 0.3, x + Math.cos((i * TAU) / 7) * r * 1.02, y + h * 1.07, z + Math.sin((i * TAU) / 7) * r * 1.02, wall, { ry: (-i * TAU) / 7 });
  k.cone(r * 1.12, r * 2.7, x, y + h * 1.07, z, roof, 14).ball(r * 0.13, x, y + h * 1.07 + r * 2.7, z, gold, 1, 1);
  if (light) for (let i = 0; i < 4; i++) k.box(r * 0.22, r * 0.5, 0.02, x + Math.sin(i * 1.57 + 0.4) * r * 0.97, y + h * (0.45 + (i % 2) * 0.25), z + Math.cos(i * 1.57 + 0.4) * r * 0.97, light, { ry: i * 1.57 + 0.4 });
}
/** Tower block with setbacks and window lights. */
function block(k: Kit, w: number, d: number, h: number, wall: Paint, lights: Paint[], lit = 0.5, steps = 1, x = 0, z = 0) {
  let y = 0, ww = w, dd = d;
  for (let i = 0; i < steps; i++) {
    const hh = (h * (steps - i)) / ((steps * (steps + 1)) / 2);
    k.box(ww, hh, dd, x, y, z, wall).box(ww * 1.05, 0.05, dd * 1.05, x, y + hh, z, wall);
    k.windows(ww, hh * 0.94, dd, x, y + hh * 0.03, z, Math.max(2, Math.round(ww / 0.16)), Math.max(2, Math.round(hh / 0.2)), lights, lit, 0, 0.5);
    y += hh;
    ww *= 0.72;
    dd *= 0.72;
  }
  return y;
}
const post = (k: Kit, light: Paint, h = 0.5) => k.drum(0.02, h, 0, 0, 0, iron, 0.8, 6).ball(0.06, 0, h, 0, light, 1, 1);
const lane = (width: number, color: string, bend = 0.5) => (x: number, z: number, _h: number, edge: number) =>
  Math.abs(x - Math.sin(z * 0.7) * bend) < width && edge > 0.12 ? color : undefined;

/* Genres ------------------------------------------------------------------------------- */
const greens = [leaf("#4f8f3f"), leaf("#6aa84a"), leaf("#3f7a3a")];
const blossoms = [leaf("#ffb3cf"), leaf("#ff8fb8"), leaf("#ffd3e2")];
const autumn = [leaf("#e08a2e"), leaf("#c9542b"), leaf("#e8b13c")];

export const GENRES: Record<Exclude<ThemeKey, "none">, Genre> = {
  fantasy: {
    air: { sky: "#2f6fc4", horizon: "#f3d2a4", sun: "#ffe0a8", sunPower: 4.2, fill: 1, stone: "#6d7466", accent: "#ffd27a", cloud: "#fff4e6", stars: 0, haze: 0.04 },
    ground: { low: "#4e8a3c", high: "#8dbb55", rock: "#8c8578", hill: 0.8, water: { color: "#2c86a8", level: -0.12 } },
    stage: { form: (x, z) => 1.15 * smooth(2.2, 0.9, Math.hypot(x, z)) - 0.55 * smooth(0.7, 0, Math.abs(z - 2.6 + x * 0.2)), hill: 0.35 },
    hero(k) {
      const roof = paint("#2f5fa8", 0.6), wall = paint("#e6dcc8");
      k.at(0, 0, () => {
        for (let i = 0; i < 6; i++) {
          const a = (i * TAU) / 6, b = ((i + 1) * TAU) / 6, r = 1.12;
          tower(k, 0.2, 0.85, Math.cos(a) * r, Math.sin(a) * r, wall, roof, warm);
          k.box(r * 0.86, 0.6, 0.12, Math.cos((a + b) / 2) * r * 0.87, 0, Math.sin((a + b) / 2) * r * 0.87, wall, { ry: -(a + b) / 2 + Math.PI / 2 });
        }
        k.box(0.95, 1.25, 0.8, 0, 0, 0, wall).hip(1.05, 0.6, 0.9, 0, 1.25, 0, roof, 0.3).windows(0.95, 1.2, 0.8, 0, 0, 0, 4, 3, [warm], 0.8, 0, 0.32);
        tower(k, 0.3, 2.5, 0.28, -0.2, wall, roof, warm);
        tower(k, 0.22, 1.9, -0.42, 0.28, wall, roof, warm);
        tower(k, 0.16, 2.1, -0.3, -0.38, wall, roof, warm);
        k.sheet(0.4, 0.2, 0.5, 3.45, -0.2, cloth("#d8343a"), 0.06);
      }, { when: 0.42 });
    },
    house: (k, i) => cottage(k, paint("#e9dcc0"), paint(["#9c4a32", "#3f6ea0", "#b0793a"][i % 3]), warm, 1),
    flora: (k, i) => (i % 3 ? round(k, greens) : pine(k, leaf("#2f6b3c"))),
  },
  scifi: {
    air: { sky: "#12305c", horizon: "#9fd0e6", sun: "#e6f4ff", sunPower: 3.3, fill: 0.9, stone: "#65788a", accent: "#58e6ff", cloud: "#e2f4ff", stars: 0.5, haze: 0.035 },
    ground: { low: "#6d8496", high: "#a9bccb", rock: "#5b6d80", hill: 0.35, tone: (x, z) => (Math.abs(Math.hypot(x, z) - 2.05) < 0.07 ? "#3bb8d8" : undefined) },
    stage: { form: (x, z) => 0.25 * smooth(2.3, 1.9, Math.hypot(x, z)) },
    hero(k) {
      k.at(0, 0, () => {
        k.drum(1.35, 0.2, 0, 0, 0, white, 0.94, 28).ring(1.32, 0.035, 0, 0.18, 0, cyan, { rx: Math.PI / 2 });
        k.lathe([[1.0, 0], [1.02, 0.25], [0.9, 0.62], [0.6, 0.92], [0.22, 1.08], [0, 1.1]], 0, 0.2, 0, paint("#9fd8ee", 0.08, 0.35), 28);
        for (let i = 0; i < 8; i++) k.ring(1.03, 0.022, 0, 0.2, 0, white, { ry: (i * TAU) / 16 }, Math.PI);
        k.drum(0.24, 2.6, 0, 0.6, 0, white, 0.45, 16).drum(0.42, 0.14, 0, 2.5, 0, white, 1, 20).ring(0.43, 0.03, 0, 2.57, 0, cyan, { rx: Math.PI / 2 }).cone(0.05, 1.1, 0, 3.2, 0, steel, 8).ball(0.07, 0, 4.3, 0, red, 1, 1);
        k.spin([0, 3.05, 0], [0, 1, 0], 0.5, () => k.lathe([[0.03, 0], [0.24, 0.05], [0.4, 0.17], [0.46, 0.3]], 0, 3.0, 0, white, 18));
      }, { when: 0.4 });
      k.at(0, 3.2, () => {
        k.drum(0.62, 0.1, 0, 0, 0, steel, 0.95, 20).ring(0.5, 0.03, 0, 0.11, 0, cyan, { rx: Math.PI / 2 });
        k.lathe([[0.1, 0], [0.2, 0.15], [0.21, 0.8], [0.14, 1.15], [0, 1.45]], 0, 0.2, 0, white, 14);
        for (let i = 0; i < 3; i++) k.box(0.03, 0.4, 0.3, Math.sin(i * 2.09) * 0.25, 0.12, Math.cos(i * 2.09) * 0.25, paint("#e8603a", 0.5), { ry: i * 2.09 });
      }, { when: 0.6 });
    },
    house(k, i) {
      if (i % 3 === 0) k.drum(0.45, 0.12, 0, 0, 0, white, 1, 18).lathe([[0.4, 0], [0.38, 0.2], [0.24, 0.36], [0, 0.42]], 0, 0.12, 0, paint("#a9dff0", 0.1, 0.3), 18);
      else if (i % 3 === 1) { k.box(0.9, 0.32, 0.42, 0, 0.08, 0, white).box(0.94, 0.05, 0.46, 0, 0.4, 0, steel); k.windows(0.9, 0.32, 0.42, 0, 0.08, 0, 5, 1, [cyan], 0.9, 0, 0.5); }
      else for (let j = 0; j < 3; j++) k.box(0.5, 0.025, 0.34, 0, 0.3, j * 0.42 - 0.42, paint("#1c3f7a", 0.15, 0.6), { rx: -0.5 }).drum(0.02, 0.3, 0, 0, j * 0.42 - 0.42, steel, 1, 6);
    },
    flora: (k, i) => (i % 4 === 0 ? post(k, cyan, 0.6) : k.rock(k.range(0.1, 0.28), 0, 0.05, 0, paint("#7e90a2"))),
  },
  horror: {
    air: { sky: "#0b1014", horizon: "#46584a", sun: "#c4dcc8", sunPower: 3.3, fill: 0.95, stone: "#33393a", accent: "#ff8a3c", cloud: "#4d5a55", stars: 0.15, haze: 0.085 },
    ground: { low: "#454b3a", high: "#77785a", rock: "#3a3a40", hill: 0.7 },
    stage: { form: (x, z) => 1.0 * smooth(2.4, 0.4, Math.hypot(x, z)) },
    hero(k) {
      const wall = paint("#6b6268"), roof = paint("#2c2733"), glow = lamp("#ff8a3c", 3);
      k.at(0, 0, () => {
        k.box(1.1, 1.0, 0.9, 0, 0, 0, wall, { rz: 0.03 }).gable(1.25, 1.0, 1.0, 0, 0.98, 0, roof, { rz: 0.04 });
        k.windows(1.1, 1.0, 0.9, 0, 0, 0, 3, 2, [glow], 0.65, 0, 0.36);
        k.box(0.62, 1.95, 0.62, 0.62, 0, 0.35, wall, { rz: -0.05 }).hip(0.8, 1.35, 0.8, 0.72, 1.92, 0.35, roof).windows(0.62, 1.8, 0.62, 0.66, 0.1, 0.35, 1, 3, [glow], 0.8, 0, 0.4);
        k.box(0.5, 0.75, 0.6, -0.72, 0, 0.1, wall, { rz: 0.06 }).gable(0.6, 0.5, 0.7, -0.74, 0.74, 0.1, roof);
        k.box(0.16, 0.9, 0.16, -0.25, 1.3, -0.2, char, { rz: 0.1 }).beam([0.76, 3.2, 0.35], [0.8, 3.65, 0.35], 0.02, 0.008, iron);
        k.box(0.5, 0.06, 0.35, 0, 0.3, 0.6, darkWood).beam([-0.2, 0, 0.72], [-0.2, 0.32, 0.72], 0.025, 0.025, darkWood).beam([0.2, 0, 0.72], [0.2, 0.32, 0.72], 0.025, 0.025, darkWood);
      }, { when: 0.45, scale: 1.12 });
      k.scatter(11, 0.42, 1.7, (x, z) => k.at(x, z, () => k.box(0.17, 0.27, 0.05, 0, 0, 0, greyStone, { rz: k.range(-0.2, 0.2) }).drum(0.085, 0.05, 0, 0.25, 0.025, greyStone, 1, 10, { rx: -Math.PI / 2 }), { turn: k.rand() * 0.8 }));
      k.at(1.7, -1.6, () => bare(k, char, 2));
      k.at(-1.9, -1.1, () => bare(k, char, 1.6));
    },
    house: (k) => cottage(k, paint("#6d636b"), paint("#352f3b"), lamp("#ff9a4a", 2.2), 1.05, char),
    flora: (k, i) => (i % 3 ? bare(k, char, k.range(1, 1.7)) : k.box(0.16, 0.3, 0.05, 0, 0, 0, greyStone, { rz: k.range(-0.2, 0.2) })),
  },
  noir: {
    air: { sky: "#0a0f1a", horizon: "#4a5468", sun: "#b9cbe8", sunPower: 1.9, fill: 0.5, stone: "#2c323d", accent: "#ffc071", cloud: "#4a5262", stars: 0, haze: 0.075 },
    ground: { low: "#23262e", high: "#343843", rock: "#1d2027", hill: 0, rough: 0.22, tone: lane(0.34, "#14161c", 0.15) },
    hero(k) {
      const wall = paint("#4a4d57", 0.7), lights = [warm, pale];
      k.at(-0.75, -0.3, () => {
        const top = block(k, 1.25, 1.1, 3.6, wall, lights, 0.42, 3);
        for (const e of [-1, 1]) k.box(0.05, top * 0.98, 0.09, e * 0.2, 0, 0.56, paint("#6b6e78")).box(0.05, top * 0.9, 0.09, e * 0.2, 0, -0.56, paint("#6b6e78"));
        k.hip(0.6, 0.6, 0.55, 0, top, 0, brass).cone(0.04, 0.8, 0, top + 0.5, 0, steel, 8);
      }, { when: 0.35 });
      k.at(1.35, -1.2, () => { block(k, 0.95, 0.9, 2.1, paint("#3a3d47", 0.7), lights, 0.35, 2); }, { when: 0.5 });
      k.at(1.25, 0.95, () => {
        block(k, 0.85, 0.8, 1.35, paint("#53443f", 0.75), lights, 0.5);
        k.drum(0.24, 0.35, 0.1, 1.62, 0, darkWood, 1, 12).cone(0.27, 0.2, 0.1, 1.97, 0, darkWood, 12);
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.beam([0.1 + a * 0.15, 1.38, b * 0.15], [0.1 + a * 0.13, 1.64, b * 0.13], 0.02, 0.02, iron);
        k.box(0.08, 0.75, 0.22, -0.48, 0.45, 0.2, red);
      }, { when: 0.55 });
      k.at(-1.5, 1.35, () => { block(k, 0.7, 0.7, 1.0, paint("#3f424c", 0.7), lights, 0.55); }, { when: 0.55 });
      for (const [x, z] of [[0.3, 2.1], [-0.35, 3.1], [0.38, 0.2], [-0.2, -2.1]]) k.at(x, z, () => post(k, pale, 0.62), { when: 0.75 });
      k.at(0.05, 1.7, () => k.box(0.22, 0.09, 0.5, 0, 0.05, 0, char).box(0.19, 0.09, 0.25, 0, 0.14, -0.03, char).box(0.16, 0.03, 0.01, 0, 0.08, 0.255, pale), { when: 0.8 });
    },
    house: (k, i) => { block(k, k.range(0.6, 0.9), 0.75, k.range(0.9, 2.2), paint(["#454853", "#54433e", "#383c47"][i % 3], 0.7), [warm, pale], 0.42, 1 + (i % 2)); },
    flora: (k) => post(k, pale, 0.6),
    dense: 1.15,
  },
  modern: {
    air: { sky: "#3f86cf", horizon: "#d7e4ea", sun: "#fff1d8", sunPower: 3.5, fill: 0.9, stone: "#7e8588", accent: "#8fd0ff", cloud: "#ffffff", stars: 0, haze: 0.035 },
    ground: { low: "#6f9a55", high: "#8bb465", rock: "#8d8f90", hill: 0, tone: (x, z, h, edge) => lane(0.3, "#4b4e54", 0)(x, z, h, edge) ?? (Math.abs(z + 0.9) < 0.26 && edge > 0.1 ? "#4b4e54" : Math.hypot(x - 1.25, z - 0.7) > 1.1 && Math.hypot(x, z) < 2.7 ? "#a5a7a6" : undefined) },
    hero(k) {
      k.at(-1.15, 0.35, () => {
        k.box(1.0, 3.9, 0.9, 0, 0, 0, glass);
        for (let i = 1; i < 14; i++) k.box(1.03, 0.035, 0.93, 0, i * 0.28, 0, white);
        for (let i = 0; i < 5; i++) k.box(0.03, 3.9, 0.93, -0.5 + i * 0.25, 0, 0, white);
        k.windows(1.0, 3.8, 0.9, 0, 0.05, 0, 6, 14, [pale], 0.22, 0, 0.6).drum(0.03, 0.9, 0.2, 3.9, 0, steel, 0.4, 6);
      }, { when: 0.35 });
      k.at(1.1, -1.75, () => { k.lathe([[0.52, 0], [0.62, 0.9], [0.5, 2.0], [0.3, 2.85], [0, 3.1]], 0, 0, 0, glass, 20); for (let i = 0; i < 9; i++) k.ring(0.6 - i * i * 0.0045, 0.02, 0, 0.3 + i * 0.3, 0, white, { rx: Math.PI / 2 }); }, { when: 0.45 });
      k.at(-0.95, -1.75, () => { block(k, 0.95, 0.75, 1.9, paint("#c9c2b6"), [pale], 0.3); }, { when: 0.5 });
      k.at(1.3, 0.75, () => k.drum(0.62, 0.04, 0, 0.02, 0, water("#3fa3c4"), 1, 20).drum(0.1, 0.25, 0, 0, 0, white, 0.5, 10), { when: 0.6 });
      for (let i = 0; i < 7; i++) k.at(1.3 + Math.cos(i * 0.9) * 0.88, 0.75 + Math.sin(i * 0.9) * 0.8, () => round(k, greens, 0.62), { when: 0.7 });
      ["#d8433a", "#f0c33c", "#f3f3f3", "#3a6fc0"].forEach((c, i) => k.at(i % 2 ? 0.13 : -0.13, -0.2 + i * 1.0, () => k.box(0.16, 0.08, 0.36, 0, 0.04, 0, paint(c, 0.3)).box(0.14, 0.07, 0.2, 0, 0.12, 0, glass), { when: 0.85 }));
    },
    house(k, i) {
      if (i % 3 === 0) cottage(k, paint("#ece7dd"), paint("#6b5148"), pale, 0.95);
      else { const h = k.range(0.8, 2.3); k.box(0.7, h, 0.65, 0, 0, 0, i % 2 ? glass : paint("#cfc9be")); k.windows(0.7, h, 0.65, 0, 0, 0, 4, Math.round(h / 0.2), [pale, glass], 0.8, 0, 0.55); }
    },
    flora: (k) => round(k, greens, 0.85),
    dense: 1.2,
  },
  western: {
    air: { sky: "#3f7fb8", horizon: "#ffc48a", sun: "#ffcf8c", sunPower: 4.6, fill: 0.9, stone: "#8d5c43", accent: "#ff9d4a", cloud: "#ffe6cb", stars: 0, haze: 0.045 },
    ground: { low: "#c27a45", high: "#e3a868", rock: "#a5512f", hill: 0.45 },
    stage: { tone: lane(0.45, "#e8bd85", 0.2), form: (x) => 0.1 * smooth(1, 2, Math.abs(x)) },
    hero(k) {
      const banding = ["#b4552f", "#cf7443", "#a84a2a", "#d98a55", "#b85c35"];
      k.at(-0.35, -1.35, () => {
        for (let i = 0; i < 9; i++) {
          const r = 1.05 - i * 0.045 - (i % 2) * 0.05;
          k.drum(r, 0.3, Math.sin(i * 2) * 0.03, i * 0.29, 0, paint(banding[i % 5]), 0.97, 13, { ry: i * 0.5 });
          if (i < 6) k.drum(r * 0.45, 0.3, 1.1, i * 0.27, 0.15, paint(banding[(i + 2) % 5]), 0.95, 9, { ry: i });
        }
        for (let i = 0; i < 9; i++) k.rock(k.range(0.12, 0.28), Math.cos(i * 0.8) * 1.3, 0.05, Math.sin(i * 0.8) * 1.15, paint("#b05a35"));
      }, { when: 0.35 });
      const front = (x: number, z: number, turn: number, c: string, h: number) => k.at(x, z, () => {
        k.box(0.72, h * 0.8, 0.62, 0, 0, 0, paint(c)).box(0.78, h, 0.06, 0, 0, 0.33, paint(c)).box(0.84, 0.07, 0.1, 0, h, 0.33, darkWood);
        k.box(0.78, 0.04, 0.3, 0, h * 0.46, 0.5, darkWood);
        for (const e of [-0.34, 0, 0.34]) k.beam([e, 0, 0.62], [e, h * 0.47, 0.62], 0.022, 0.022, darkWood);
        k.box(0.18, 0.26, 0.02, 0, 0, 0.365, darkWood).box(0.13, 0.14, 0.02, -0.23, 0.12, 0.365, warm).box(0.13, 0.14, 0.02, 0.23, 0.12, 0.365, warm).box(0.42, 0.13, 0.02, 0, h * 0.68, 0.37, paint("#f3dfb5"));
      }, { turn, when: 0.6 });
      front(1.02, 0.7, -Math.PI / 2, "#a5673a", 1.0);
      front(1.0, 1.6, -Math.PI / 2, "#b98a56", 0.82);
      front(-1.0, 0.9, Math.PI / 2, "#8f4f36", 0.92);
      front(-0.92, 1.85, Math.PI / 2, "#c09a68", 0.78);
      k.at(0.2, 3.5, () => {
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.beam([a * 0.26, 0, b * 0.26], [a * 0.16, 0.85, b * 0.16], 0.028, 0.028, darkWood);
        k.drum(0.29, 0.42, 0, 0.85, 0, plank, 1, 14).cone(0.34, 0.24, 0, 1.27, 0, darkWood, 14).ring(0.295, 0.014, 0, 0.95, 0, iron, { rx: Math.PI / 2 }).ring(0.295, 0.014, 0, 1.17, 0, iron, { rx: Math.PI / 2 });
      }, { when: 0.75 });
      k.at(2.35, -1.5, () => {
        for (const e of [-1, 0, 1]) k.beam([Math.sin(e * 2.1) * 0.2, 0, Math.cos(e * 2.1) * 0.2], [0, 1.45, 0], 0.024, 0.016, plank);
        k.spin([0, 1.45, 0.08], [0, 0, 1], 1.4, () => { for (let i = 0; i < 10; i++) k.box(0.1, 0.36, 0.012, Math.sin(i * 0.628) * 0.1, 1.45 + Math.cos(i * 0.628) * 0.1, 0.09, white, { rz: -i * 0.628, ry: 0 }); });
      }, { when: 0.7 });
      k.scatter(5, 0.7, 2.3, (x, z) => k.at(x, z, () => cactus(k)));
    },
    house: (k, i) => { cottage(k, paint(["#a5673a", "#8f4f36", "#c09a68"][i % 3]), darkWood, warm, 1, darkWood); k.box(0.7, 0.62, 0.05, 0, 0, 0.45, paint(["#a5673a", "#8f4f36", "#c09a68"][i % 3])); },
    flora(k, i) {
      if (i % 4 === 0) for (let j = 0; j < 5; j++) k.drum(0.5 - j * 0.05, 0.28, 0, j * 0.27, 0, paint(["#b4552f", "#cf7443", "#d98a55"][j % 3]), 0.95, 9, { ry: j });
      else if (i % 4 === 3) k.rock(0.22, 0, 0.08, 0, paint("#b05a35"));
      else cactus(k, k.range(0.8, 1.25));
    },
  },
  postapoc: {
    air: { sky: "#6b4f38", horizon: "#d59a58", sun: "#ffb765", sunPower: 3.1, fill: 0.7, stone: "#5b4d42", accent: "#b6ff4a", cloud: "#b98d5f", stars: 0, haze: 0.08 },
    ground: { low: "#6e5a45", high: "#a08360", rock: "#4d4138", hill: 0.65 },
    stage: { tone: (x, z) => (Math.hypot(x - 1.2, z - 1.6) < 0.62 ? "#5f7a24" : undefined), form: (x, z) => -0.4 * smooth(0.9, 0.2, Math.hypot(x - 1.2, z - 1.6)) },
    hero(k) {
      const grim = paint("#6d655c"), bone = paint("#8a8074");
      k.at(-0.5, -0.5, () => {
        k.box(1.05, 2.9, 0.95, 0, 0, 0, grim, { rz: 0.13 });
        for (let i = 1; i < 11; i++) k.box(1.12, 0.045, 1.0, -i * 0.036, i * 0.28, 0, bone, { rz: 0.13 });
        k.windows(0.98, 2.6, 0.95, -0.2, 0.1, 0.0, 4, 9, [char], 0.75, 0, 0.62);
        for (let i = 0; i < 9; i++) k.beam([-0.8 + i * 0.12, 2.75 + k.rand() * 0.2, k.range(-0.4, 0.4)], [-0.9 + i * 0.12, 3.15 + k.rand() * 0.5, k.range(-0.45, 0.45)], 0.018, 0.012, rust);
        k.box(0.5, 0.5, 0.6, -0.7, 2.75, -0.1, grim, { rz: 0.3 });
      }, { when: 0.38 });
      k.at(1.35, -1.5, () => { k.box(0.8, 1.5, 0.75, 0, 0, 0, grim, { rz: -0.22 }).windows(0.75, 1.3, 0.75, 0.12, 0.1, 0, 3, 5, [char], 0.8, 0, 0.6).box(0.7, 0.4, 0.6, 0.2, 1.4, 0.1, bone, { rz: 0.4 }); }, { when: 0.5 });
      k.at(-1.6, 1.3, () => {
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.beam([a * 0.24, 0, b * 0.24], [a * 0.05 + 0.2, 2.1, b * 0.05], 0.025, 0.018, rust);
        for (let i = 1; i < 6; i++) k.box(0.48 - i * 0.07, 0.025, 0.48 - i * 0.07, i * 0.035, i * 0.35, 0, rust);
        k.lathe([[0.02, 0], [0.22, 0.06], [0.3, 0.2]], 0.3, 1.4, 0, rust, 12).ball(0.05, 0.2, 2.12, 0, red, 1, 1);
      }, { when: 0.55 });
      k.at(1.2, 1.6, () => { k.drum(0.62, 0.03, 0, 0.16, 0, paint("#9dd12e", 0.1, 0, 0.9), 1, 18); for (let i = 0; i < 5; i++) k.drum(0.1, 0.27, Math.cos(i * 1.4) * 0.75, 0.15, Math.sin(i * 1.4) * 0.68, i % 2 ? rust : paint("#c9a227"), 1, 10, { rz: i % 2 ? 1.4 : 0 }); }, { when: 0.65 });
      k.scatter(12, 0.4, 1.5, (x, z, i) => k.at(x, z, () => (i % 2 ? k.rock(k.range(0.1, 0.25), 0, 0.04, 0, concrete) : k.box(0.3, 0.1, 0.22, 0, 0, 0, bone, { rx: k.rand(), rz: k.rand() }))));
    },
    house(k, i) {
      const sheet = k.pick([rust, paint("#77705f"), paint("#5d6c70")]);
      k.box(0.7, 0.42, 0.6, 0, 0, 0, sheet).box(0.85, 0.04, 0.78, 0, 0.43, 0, rust, { rx: 0.14 }).box(0.16, 0.28, 0.02, 0.1, 0, 0.31, char).windows(0.7, 0.4, 0.6, 0, 0, 0, 2, 1, [warm], 0.4, 0, 0.3);
      if (i % 2) k.drum(0.12, 0.3, 0.45, 0, 0.1, paint("#c9a227"), 1, 10).beam([-0.3, 0.4, 0], [-0.3, 1.0, 0], 0.015, 0.01, iron);
    },
    flora: (k, i) => (i % 3 === 0 ? bare(k, paint("#4b3a2e"), 1.2) : i % 3 === 1 ? k.box(0.5, 0.7, 0.12, 0, 0, 0, concrete, { rz: k.range(-0.4, 0.4) }).beam([0.1, 0.6, 0], [0.15, 0.95, 0], 0.012, 0.01, rust) : k.rock(0.25, 0, 0.06, 0, concrete)),
  },
  cyberpunk: {
    air: { sky: "#150a2e", horizon: "#7a2f7d", sun: "#c08aff", sunPower: 1.7, fill: 0.55, stone: "#2a2740", accent: "#ff3d9a", cloud: "#5c3474", stars: 0, haze: 0.07 },
    ground: { low: "#1c1b2b", high: "#2c2a42", rock: "#15141f", hill: 0, rough: 0.16, tone: (x, z) => (Math.abs(Math.hypot(x, z) - 2.2) < 0.05 ? "#ff2d8e" : undefined) },
    hero(k) {
      const wall = paint("#262a3d", 0.45, 0.4), wall2 = paint("#33304a", 0.45, 0.4), neon = [pink, cyan, violet];
      const mega = (x: number, z: number, w: number, h: number, c: Paint, when: number) => k.at(x, z, () => {
        k.box(w, h, w * 0.9, 0, 0, 0, c).box(w * 0.72, h * 0.26, w * 0.66, 0.05, h, 0, wall2).box(w * 1.14, h * 0.12, w * 1.02, 0, h * 0.62, 0, wall2);
        k.windows(w, h * 0.95, w * 0.9, 0, 0, 0, 5, Math.round(h / 0.17), [cyan, pale, violet], 0.34, 0, 0.44);
        const n = k.pick(neon);
        for (const [a, b] of [[-1, 1], [1, -1]]) k.box(0.035, h * 0.92, 0.035, (a * w) / 2, 0.05, (b * w * 0.9) / 2, n);
        k.box(0.05, h * 0.34, w * 0.42, w / 2 + 0.07, h * 0.22, 0, k.pick(neon)).beam([0, h * 1.26, 0], [0, h * 1.26 + 0.55, 0], 0.02, 0.008, steel).ball(0.04, 0, h * 1.26 + 0.55, 0, red, 1, 1);
      }, { when });
      mega(0, -0.35, 1.1, 3.1, wall, 0.35);
      mega(-1.4, -1.45, 0.8, 1.9, wall2, 0.45);
      mega(1.45, -1.4, 0.85, 2.3, wall, 0.5);
      mega(-1.2, 1.0, 0.68, 1.5, wall, 0.55);
      mega(1.15, 1.15, 0.7, 1.75, wall2, 0.55);
      k.at(0, 2.9, () => { k.box(0.6, 0.7, 0.55, 0, 0, 0, wall2).windows(0.6, 0.7, 0.55, 0, 0, 0, 3, 3, [pink, cyan], 0.6); k.ring(0.34, 0.035, 0, 1.25, 0, pink).box(0.3, 0.05, 0.04, 0, 1.22, 0, cyan); }, { when: 0.65 });
      k.at(0, 0, () => {
        k.ring(2.0, 0.05, 0, 1.2, 0, wall, { rx: Math.PI / 2 }).ring(2.03, 0.018, 0, 1.24, 0, cyan, { rx: Math.PI / 2 });
        k.spin([0, 1.32, 0], [0, 1, 0], 0.35, () => { for (let i = 0; i < 5; i++) k.box(0.09, 0.06, 0.26, Math.cos(i * 1.3) * 2.0, 1.3, Math.sin(i * 1.3) * 2.0, i % 2 ? pink : pale, { ry: -i * 1.3 }); });
      }, { when: 0.7 });
    },
    house(k, i) {
      const h = k.range(0.8, 2.2);
      k.box(0.72, h, 0.68, 0, 0, 0, paint("#2b2a40", 0.45, 0.4)).windows(0.72, h, 0.68, 0, 0, 0, 4, Math.round(h / 0.18), [cyan, violet, pale], 0.4, 0, 0.45);
      k.box(0.045, h * 0.5, 0.3, 0.41, h * 0.3, 0, [pink, cyan, violet][i % 3]);
      for (const e of [-1, 1]) k.box(0.76, 0.04, 0.03, 0, h, e * 0.35, [cyan, pink, violet][i % 3]);
    },
    flora: (k, i) => post(k, [pink, cyan, violet][i % 3], 0.5),
    dense: 1.05,
  },
  spaceopera: {
    air: { sky: "#180d3a", horizon: "#b0628e", sun: "#ffd0a0", sunPower: 3.2, fill: 0.85, stone: "#584a72", accent: "#ffc56a", cloud: "#d79ac2", stars: 1, haze: 0.04 },
    ground: { low: "#6b3f78", high: "#c07c8f", rock: "#4b2c62", hill: 0.6, water: { color: "#39c4c0", level: -0.18 } },
    stage: { form: (x, z) => 0.55 * smooth(2.2, 1.6, Math.hypot(x, z)), hill: 0.25 },
    hero(k) {
      const ivory = paint("#efe2cf", 0.45);
      k.at(0, 0, () => {
        k.drum(1.5, 0.16, 0, 0, 0, ivory, 0.95, 26).drum(1.2, 0.14, 0, 0.16, 0, ivory, 0.94, 26).ring(1.38, 0.03, 0, 0.17, 0, gold, { rx: Math.PI / 2 });
        k.ring(1.15, 0.11, 0, 1.55, 0, gold).ring(0.99, 0.035, 0, 1.55, 0, violet);
        for (let i = 0; i < 12; i++) k.box(0.13, 0.13, 0.3, Math.cos((i * TAU) / 12) * 1.16, 1.49 + Math.sin((i * TAU) / 12) * 1.16, 0, ivory);
        k.lathe([[0, 0], [0.9, 0.002], [0.94, 0.006]], 0, 0, 0, gold, 30);
        k.drum(0.93, 0.02, 0, 1.55, -0.01, paint("#7a4bff", 0.2, 0, 1.5), 1, 30, { rx: Math.PI / 2 }).drum(0.45, 0.03, 0, 1.55, -0.015, paint("#d8c4ff", 0.2, 0, 2.6), 1, 24, { rx: Math.PI / 2 });
        for (const e of [-1, 1]) k.lathe([[0.17, 0], [0.13, 1.3], [0.2, 1.4], [0.09, 1.55], [0, 2.4]], e * 1.45, 0, 0, ivory, 12).ball(0.07, e * 1.45, 2.42, 0, pale, 1, 1);
      }, { when: 0.42, turn: 0.5 });
      const ship = paint("#dfe3ec", 0.35, 0.5, 0, 5), jet = paint("#7fe0ff", 0.3, 0, 3, 5);
      k.at(0.35, 2.4, () => {
        k.lathe([[0, 0], [0.13, 0.2], [0.16, 0.7], [0.08, 1.15], [0, 1.35]], 0, 0, 0, ship, 12);
        for (const e of [-1, 1]) k.box(0.5, 0.35, 0.03, e * 0.28, 0.15, 0, ship, { rz: e * -0.5 });
        k.ball(0.09, 0, 0.0, 0, jet, 1, 1);
      }, { y: 2.0, when: 0.9, turn: 0.6, scale: 0.8 });
      k.scatter(8, 0.7, 1.9, (x, z, i) => k.at(x, z, () => { for (let j = 0; j < 4; j++) k.beam([j * 0.08 - 0.1, 0, 0], [j * 0.17 - 0.25, k.range(0.4, 0.95), k.range(-0.15, 0.15)], 0.07, 0.012, paint(i % 2 ? "#64e8dd" : "#ff8ad0", 0.15, 0, 0.9)); }));
    },
    house(k, i) {
      const ivory = paint("#efe2cf", 0.45);
      if (i % 2) k.lathe([[0.4, 0], [0.42, 0.25], [0.34, 0.45], [0.12, 0.62], [0.04, 0.95], [0, 1.1]], 0, 0, 0, ivory, 16).ring(0.42, 0.025, 0, 0.25, 0, gold, { rx: Math.PI / 2 });
      else k.lathe([[0.2, 0], [0.13, 0.9], [0.4, 1.1], [0.36, 1.25], [0.1, 1.4], [0, 2.0]], 0, 0, 0, ivory, 16).ring(0.4, 0.022, 0, 1.12, 0, violet, { rx: Math.PI / 2 });
    },
    flora: (k, i) => { for (let j = 0; j < 4; j++) k.beam([0, 0, 0], [Math.cos(j * 1.6) * 0.18, k.range(0.35, 0.9), Math.sin(j * 1.6) * 0.18], 0.06, 0.01, paint(i % 2 ? "#64e8dd" : "#ff8ad0", 0.15, 0, 0.7)); },
  },
  gothic: {
    air: { sky: "#1a1528", horizon: "#8a5a66", sun: "#ffb49a", sunPower: 2.4, fill: 0.6, stone: "#46424e", accent: "#ff5a52", cloud: "#6b5b6d", stars: 0.3, haze: 0.06 },
    ground: { low: "#3e4238", high: "#62604f", rock: "#45424b", hill: 0.55 },
    stage: { form: (x, z) => 0.75 * smooth(2.6, 1.3, Math.hypot(x * 1.1, z)), hill: 0.25 },
    hero(k) {
      const wall = paint("#837b84"), slate = paint("#38334a"), rose = lamp("#ff4a5e", 3);
      k.at(0, 0, () => {
        k.box(0.95, 1.35, 2.3, 0, 0, -0.1, wall).gable(1.05, 0.85, 2.3, 0, 1.35, -0.1, slate).box(2.0, 1.15, 0.75, 0, 0, -0.45, wall).gable(0.85, 0.7, 2.0, 0, 1.15, -0.45, slate, { ry: Math.PI / 2 });
        for (const e of [-1, 1]) {
          k.box(0.48, 2.3, 0.48, e * 0.52, 0, 1.1, wall).hip(0.5, 1.5, 0.5, e * 0.52, 2.3, 1.1, slate).beam([e * 0.52, 3.75, 1.1], [e * 0.52, 4.0, 1.1], 0.015, 0.01, gold);
          for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.cone(0.06, 0.45, e * 0.52 + a * 0.21, 2.28, 1.1 + b * 0.21, wall, 6);
          k.box(0.13, 0.62, 0.02, e * 0.52, 1.35, 1.345, rose).box(0.13, 0.4, 0.02, e * 0.52, 0.65, 1.345, rose);
          for (let i = 0; i < 4; i++) {
            const z = 0.65 - i * 0.55;
            k.box(0.12, 0.95, 0.14, e * 0.95, 0, z, wall).cone(0.07, 0.4, e * 0.95, 0.95, z, wall, 6).beam([e * 0.95, 0.85, z], [e * 0.48, 1.3, z], 0.04, 0.035, wall);
            k.box(0.02, 0.62, 0.17, e * 0.485, 0.45, z - 0.27, rose);
          }
        }
        k.drum(0.3, 0.02, 0, 1.5, 1.06, rose, 1, 20, { rx: Math.PI / 2 }).ring(0.31, 0.04, 0, 1.5, 1.08, wall).box(0.3, 0.55, 0.02, 0, 0, 1.06, darkWood).box(0.55, 1.95, 0.2, 0, 0, 0.95, wall);
        k.hip(0.5, 1.9, 0.5, 0, 1.7, -0.45, slate).beam([0, 3.5, -0.45], [0, 3.95, -0.45], 0.018, 0.01, gold);
      }, { when: 0.42, scale: 1.05 });
      k.scatter(7, 0.6, 2.1, (x, z, i) => k.at(x, z, () => (i % 2 ? bare(k, char, 1.3) : k.box(0.05, 0.3, 0.05, 0, 0, 0, greyStone).box(0.2, 0.05, 0.05, 0, 0.18, 0, greyStone))));
    },
    house: (k) => { cottage(k, paint("#6d6570"), paint("#38334a"), lamp("#ffab66", 2.2), 0.95); k.hip(0.2, 0.7, 0.2, 0, 0.8, 0.25, paint("#38334a")); },
    flora: (k, i) => (i % 3 ? pine(k, leaf("#2c3a34"), 1.15) : bare(k, char, 1.2)),
  },
  urbanfantasy: {
    air: { sky: "#0f1f3c", horizon: "#5a7f96", sun: "#a9d8ff", sunPower: 2.3, fill: 0.7, stone: "#3c4654", accent: "#5affc8", cloud: "#6b8ea3", stars: 0.6, haze: 0.055 },
    ground: { low: "#3f4a4c", high: "#5a6862", rock: "#353c44", hill: 0.1, tone: (x, z, h, edge) => (Math.abs(Math.hypot(x, z) - 1.35) < 0.05 ? "#4dffc0" : lane(0.32, "#2a2f38", 0.1)(x, z, h, edge)) },
    hero(k) {
      const glowLeaf = [paint("#4dffc6", 0.6, 0, 0.75, 2), paint("#39d9b0", 0.7, 0, 0.45, 2), paint("#a4ffe2", 0.5, 0, 1.0, 2)];
      k.at(0, 0, () => {
        const trunk = paint("#4b3b46");
        for (let i = 0; i < 6; i++) { const a = i * 1.05; k.beam([Math.cos(a) * 0.75, -0.05, Math.sin(a) * 0.75], [Math.cos(a) * 0.16, 0.6, Math.sin(a) * 0.16], 0.07, 0.15, trunk); }
        k.beam([0, 0.3, 0], [0.08, 1.7, 0.03], 0.3, 0.17, trunk, 9);
        for (let i = 0; i < 9; i++) {
          const a = i * 2.4, r = 0.55 + (i % 3) * 0.3, y = 2.0 + (i % 4) * 0.32;
          k.beam([0.08, 1.45 + i * 0.03, 0.03], [Math.cos(a) * r, y, Math.sin(a) * r], 0.08, 0.03, trunk);
          for (let j = 0; j < 4; j++) k.ball(k.range(0.2, 0.38), Math.cos(a) * r + k.range(-0.25, 0.25), y + k.range(-0.05, 0.3), Math.sin(a) * r + k.range(-0.25, 0.25), k.pick(glowLeaf), 0.75, 1);
        }
      }, { when: 0.5 });
      const brown = (x: number, z: number, turn: number, c: string) => k.at(x, z, () => {
        k.box(0.62, 1.15, 0.6, 0, 0, 0, paint(c)).box(0.68, 0.07, 0.68, 0, 1.15, 0, paleStone).windows(0.62, 1.1, 0.6, 0, 0, 0, 3, 4, [warm, pale], 0.6, 0, 0.42);
        for (let i = 0; i < 3; i++) k.box(0.2, 0.07 * (3 - i), 0.1, 0.12, 0, 0.35 + i * 0.09, paleStone);
      }, { turn, when: 0.45 });
      brown(-1.55, -1.5, 0.5, "#8a4a3a"); brown(-0.75, -1.95, 0.15, "#a0604a"); brown(1.6, -1.45, -0.6, "#7a5148"); brown(0.75, -1.95, -0.1, "#6f5a58");
      brown(1.25, 1.35, -2.1, "#93574a"); brown(-1.25, 1.35, 2.1, "#7c4f4f");
      for (let i = 0; i < 6; i++) k.at(Math.cos(i * 1.05 + 0.5) * 1.35, Math.sin(i * 1.05 + 0.5) * 1.35, () => k.hip(0.16, 0.2, 0.16, 0, 0.12, 0, paint("#8affe0", 0.2, 0, 2.4, 5)).hip(0.16, -0.12, 0.16, 0, 0.12, 0, paint("#8affe0", 0.2, 0, 2.4, 5)), { y: 0.75, when: 0.9 });
      k.at(0.1, 2.9, () => post(k, lamp("#7dffd8", 3), 0.65));
    },
    house: (k, i) => { block(k, 0.65, 0.65, k.range(0.8, 1.7), paint(["#8a4a3a", "#6f5a58", "#7c4f4f"][i % 3]), [warm, pale, lamp("#5affc8", 2.4)], 0.5); },
    flora: (k, i) => (i % 2 ? round(k, [paint("#3fae8c", 0.7, 0, 0.3, 2), leaf("#2f7a64")], 0.95) : post(k, lamp("#7dffd8", 3), 0.6)),
    dense: 1.15,
  },
  steampunk: {
    air: { sky: "#5c4a3e", horizon: "#e0b277", sun: "#ffce86", sunPower: 3.7, fill: 0.8, stone: "#6a5443", accent: "#ffad4a", cloud: "#e6cfae", stars: 0, haze: 0.06 },
    ground: { low: "#6a5a49", high: "#8f7a5e", rock: "#55483d", hill: 0.12, tone: lane(0.3, "#a08a6c", 0.4) },
    hero(k) {
      const brick = paint("#8e4f38"), dark = paint("#4a352a");
      k.at(0, -0.3, () => {
        k.box(1.0, 2.35, 1.0, 0, 0, 0, brick);
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.box(0.14, 2.45, 0.14, a * 0.48, 0, b * 0.48, brass);
        for (const y of [0.7, 1.45, 2.35]) k.box(1.12, 0.08, 1.12, 0, y, 0, brass);
        k.windows(1, 0.7, 1, 0, 0, 0, 3, 1, [warm], 1, 0, 0.45);
        k.box(1.1, 0.95, 1.1, 0, 2.43, 0, dark).hip(1.25, 0.95, 1.25, 0, 3.38, 0, copper, 0.25).cone(0.05, 0.7, 0, 4.3, 0, brass, 8);
        for (let s = 0; s < 4; s++) {
          const a = (s * Math.PI) / 2, x = Math.sin(a) * 0.56, z = Math.cos(a) * 0.56;
          k.drum(0.4, 0.03, x, 2.9, z, pale, 1, 22, { rx: Math.PI / 2, ry: a }).ring(0.41, 0.04, x * 1.04, 2.9, z * 1.04, brass, { ry: a });
          k.box(0.035, 0.3, 0.02, x * 1.08, 2.9, z * 1.08, char, { ry: a }).box(0.03, 0.2, 0.02, x * 1.08, 2.9, z * 1.08, char, { ry: a, rz: 0 });
        }
      }, { when: 0.38 });
      const gear = (x: number, y: number, z: number, r: number, speed: number, look: Paint) => k.spin([x, y, z], [0, 0, 1], speed, () => {
        k.ring(r * 0.78, r * 0.16, x, y, z, look).drum(r * 0.2, 0.1, x, y, z - 0.05, look, 1, 10, { rx: Math.PI / 2 });
        for (let i = 0; i < 12; i++) k.box(r * 0.2, r * 0.26, 0.09, x + Math.sin(i * 0.5236) * r * 0.86, y + Math.cos(i * 0.5236) * r * 0.86, z, look, { rz: -i * 0.5236 });
        for (let i = 0; i < 3; i++) k.box(r * 0.12, r * 1.5, 0.05, x + Math.sin(i * 1.047) * -r * 0.75, y - Math.cos(i * 1.047) * r * 0.75, z, look, { rz: -i * 1.047 });
      });
      k.at(0, 0, () => { gear(1.05, 0.95, 0.32, 0.62, 0.5, brass); gear(0.32, 1.72, 0.36, 0.42, -0.74, copper); gear(-0.95, 0.6, 0.35, 0.5, -0.6, copper); }, { when: 0.6 });
      for (const [x, z, h] of [[1.55, -1.7, 1.9], [2.0, -1.2, 1.4], [-1.6, -1.6, 1.7]]) k.at(x, z, () => {
        k.drum(0.2, h, 0, 0, 0, brick, 0.72, 14).ring(0.16, 0.03, 0, h, 0, brass, { rx: Math.PI / 2 }).box(0.6, 0.45, 0.6, 0, 0, 0, dark);
        for (let i = 0; i < 4; i++) k.ball(0.14 + i * 0.05, i * 0.13, h + 0.2 + i * 0.27, i * 0.05, paint("#d8cbb8", 1, 0, 0, 5), 0.85, 1);
      }, { when: 0.55 });
      k.at(-0.4, 2.6, () => {
        const hull = paint("#a5342c", 0.6, 0, 0, 5), trim = paint("#e0a34c", 0.3, 1, 0, 5), wood = paint("#7a5230", 0.8, 0, 0, 5);
        k.ball(0.5, 0, 0.75, 0, hull, 0.72, 3).ball(0.47, 0.5, 0.75, 0, hull, 0.66, 3).ball(0.47, -0.5, 0.75, 0, hull, 0.66, 3);
        for (const x of [-0.5, 0, 0.5]) k.ring(0.36, 0.015, x, 0.75, 0, trim, { ry: Math.PI / 2 });
        k.box(0.65, 0.16, 0.24, 0, 0.12, 0, wood).box(0.3, 0.35, 0.02, -1.0, 0.62, 0, trim);
        for (const e of [-1, 1]) k.beam([e * 0.28, 0.25, 0], [e * 0.36, 0.5, 0], 0.012, 0.012, trim);
      }, { y: 1.6, when: 0.9, turn: 0.4, scale: 0.9 });
      k.path([[-1.9, 0.5, 0.2], [-1.2, 0.5, 0.9], [-0.5, 0.5, 1.3], [0.7, 0.5, 1.3]].map((p) => p as V3), 0.055, copper);
    },
    house(k, i) {
      cottage(k, paint(i % 2 ? "#8e4f38" : "#7b5b44"), copper, warm, 1.05, brass);
      k.drum(0.07, 0.9, -0.36, 0, 0.1, brass, 1, 8).ball(0.14, -0.36, 1.0, 0.1, paint("#d8cbb8", 1, 0, 0, 5), 0.9, 1);
    },
    flora: (k, i) => (i % 3 === 0 ? k.drum(0.2, 0.55, 0, 0, 0, copper, 1, 14).ball(0.2, 0, 0.55, 0, copper, 0.6, 1).ring(0.2, 0.02, 0, 0.3, 0, brass, { rx: Math.PI / 2 }) : i % 3 === 1 ? post(k, warm, 0.6) : round(k, [leaf("#7a7a3a"), leaf("#94803a")], 0.85)),
  },
  pirate: {
    air: { sky: "#1f7fc0", horizon: "#ffdca0", sun: "#ffe2a6", sunPower: 4.4, fill: 1.1, stone: "#7a7466", accent: "#ffcf5a", cloud: "#fff6e4", stars: 0, haze: 0.035 },
    ground: { low: "#e2c98c", high: "#6fa04c", rock: "#8c7f6c", hill: 0.5, form: (x, z) => 0.55 * smooth(3.2, 0.4, Math.hypot(x, z)) - 0.45, water: { color: "#1fa6b4", level: 0.02 } },
    stage: { form: (x, z) => 1.05 * smooth(1.7, 0.4, Math.hypot(x + 1.1, z + 0.95)) - 0.6, hill: 0.3 },
    hero(k) {
      const hull = paint("#6b4327"), trim = paint("#d9a545", 0.4, 0.6), sail = cloth("#f5ecd8");
      k.at(0.65, 1.0, () => {
        const ribs = 9;
        for (let i = 0; i < ribs; i++) {
          const u = i / (ribs - 1), w = 0.62 * Math.sin(Math.PI * (0.18 + u * 0.72)) + 0.05, lift = 0.4 * Math.pow(Math.abs(u - 0.45) * 1.9, 2.4);
          k.hip(w, -0.45, 0.32, 0, 0.42 + lift, -1.05 + u * 2.1, hull, 0.55).box(w * 1.06, 0.07, 0.3, 0, 0.4 + lift, -1.05 + u * 2.1, i % 2 ? hull : plank).box(w * 1.1, 0.03, 0.29, 0, 0.29 + lift, -1.05 + u * 2.1, trim);
        }
        k.box(0.5, 0.36, 0.5, 0, 0.6, -0.92, hull).box(0.56, 0.05, 0.56, 0, 0.96, -0.92, trim).windows(0.5, 0.3, 0.5, 0, 0.62, -0.92, 3, 1, [warm], 1, 0, 0.5);
        k.beam([0, 0.75, 1.0], [0, 1.15, 1.75], 0.04, 0.015, hull);
        [[-0.55, 2.1, 0.85], [0.1, 2.6, 1.05], [0.68, 1.95, 0.8]].forEach(([z, h, w]) => {
          k.beam([0, 0.4, z], [0, 0.4 + h, z], 0.042, 0.02, darkWood);
          for (const [a, b] of [[0.3, 0.42], [0.62, 0.32]]) k.sheet(w * (1.15 - a * 0.5), h * b, 0, 0.45 + h * a, z + 0.03, sail, 0.2).beam([-w * 0.5, 0.45 + h * (a + b), z], [w * 0.5, 0.45 + h * (a + b), z], 0.018, 0.018, darkWood);
        });
        k.sheet(0.34, 0.2, 0.18, 2.95, 0.1, cloth("#1a1a1e"), 0.05);
      }, { y: -0.15, when: 0.55, turn: 0.7, scale: 1.05 });
      k.at(-1.1, -0.95, () => {
        const bone = paint("#cfc4ab");
        k.ball(0.62, 0, 0.72, 0, bone, 1.02, 3).box(0.62, 0.42, 0.5, 0, 0.08, 0.3, bone).rock(0.5, -0.65, 0.05, -0.3, bone).rock(0.5, 0.6, 0.05, -0.35, bone);
        for (const e of [-1, 1]) k.ball(0.17, e * 0.24, 0.76, 0.48, char, 1.1, 1).box(0.1, 0.13, 0.04, e * 0.12, 0.13, 0.55, char);
        k.cone(0.08, 0.17, 0, 0.44, 0.58, char, 4).box(0.05, 0.13, 0.04, 0, 0.13, 0.55, char);
      }, { when: 0.45, turn: 0.6 });
      for (const [x, z] of [[-1.95, -1.4], [-0.35, -1.8], [-1.95, -0.4], [-0.55, -0.3]]) k.at(x, z, () => palm(k, k.range(0.9, 1.25)), { turn: k.rand() * TAU, when: 0.65 });
    },
    house(k, i) {
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.beam([a * 0.24, 0, b * 0.3], [a * 0.24, 0.24, b * 0.3], 0.03, 0.03, darkWood);
      k.at(0, 0, () => cottage(k, plank, paint(i % 2 ? "#c9a45c" : "#a8803f"), warm, 0.85, darkWood), { y: 0.22 });
    },
    flora: (k, i) => (i % 4 ? palm(k, k.range(0.85, 1.25)) : k.rock(0.26, 0, 0.05, 0, paint("#8c7f6c"))),
  },
  eastasian: {
    air: { sky: "#4a78a8", horizon: "#ffcfc0", sun: "#ffdcc0", sunPower: 3.8, fill: 1.05, stone: "#6b6f72", accent: "#ff8f7a", cloud: "#fff0ee", stars: 0, haze: 0.055 },
    ground: { low: "#5f8a4e", high: "#94b56c", rock: "#7b7f80", hill: 0.55, water: { color: "#3b8f96", level: -0.14 } },
    stage: { form: (x, z) => 0.6 * smooth(2.0, 1.0, Math.hypot(x, z + 0.4)) - 0.6 * smooth(1.2, 0.3, Math.hypot(x, z - 3.0)), hill: 0.35 },
    hero(k) {
      const lacquer = paint("#b8322a", 0.5), tile = paint("#3f7f7a", 0.42), wall = paint("#f0e4d0");
      k.at(0, -0.4, () => {
        k.box(1.75, 0.2, 1.75, 0, 0, 0, paleStone);
        let y = 0.2, w = 1.15;
        for (let i = 0; i < 5; i++) {
          k.box(w * 0.8, 0.42, w * 0.8, 0, y, 0, wall).windows(w * 0.8, 0.42, w * 0.8, 0, y, 0, 3, 1, [warm], 0.9, 0, 0.42);
          for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            k.box(0.07, 0.44, 0.07, a * w * 0.4, y, b * w * 0.4, lacquer);
            k.beam([a * w * 0.62, y + 0.44, b * w * 0.62], [a * w * 0.9, y + 0.6, b * w * 0.9], 0.045, 0.012, gold);
          }
          k.hip(w * 1.62, 0.12, w * 1.62, 0, y + 0.4, 0, tile, 0.8).hip(w * 1.32, 0.26, w * 1.32, 0, y + 0.5, 0, tile, 0.55).box(w * 0.9, 0.05, w * 0.9, 0, y + 0.37, 0, lacquer);
          y += 0.66;
          w *= 0.86;
        }
        k.hip(w * 0.9, 0.35, w * 0.9, 0, y - 0.05, 0, tile).drum(0.03, 0.75, 0, y + 0.2, 0, gold, 0.6, 8);
        for (let i = 0; i < 4; i++) k.ring(0.1 - i * 0.015, 0.018, 0, y + 0.4 + i * 0.13, 0, gold, { rx: Math.PI / 2 });
      }, { when: 0.4 });
      k.at(0, 2.35, () => {
        for (const e of [-1, 1]) k.beam([e * 0.5, -0.2, 0], [e * 0.44, 1.1, 0], 0.07, 0.06, lacquer, 10).box(0.2, 0.12, 0.2, e * 0.5, -0.1, 0, char);
        k.box(1.25, 0.09, 0.12, 0, 0.82, 0, lacquer).box(1.5, 0.1, 0.17, 0, 1.08, 0, lacquer).box(1.62, 0.05, 0.2, 0, 1.18, 0, char).box(0.13, 0.2, 0.08, 0, 0.9, 0, gold);
      }, { when: 0.65, y: 0.0 });
      k.scatter(8, 0.75, 1.75, (x, z, i) => k.at(x, z, () => (i % 4 === 3 ? k.box(0.16, 0.3, 0.16, 0, 0, 0, greyStone).box(0.13, 0.13, 0.13, 0, 0.3, 0, warm).hip(0.34, 0.15, 0.34, 0, 0.43, 0, greyStone) : round(k, blossoms, 1.05))), 0.4, -0.05);
    },
    house(k) {
      const w = 0.75;
      k.box(w, 0.36, 0.62, 0, 0.08, 0, paint("#f0e4d0")).box(w * 1.1, 0.08, 0.7, 0, 0, 0, darkWood).windows(w, 0.36, 0.62, 0, 0.08, 0, 4, 1, [warm], 0.8, 0, 0.5);
      k.hip(w * 1.55, 0.12, 1.02, 0, 0.42, 0, paint("#3f7f7a", 0.42), 0.75).gable(0.62, 0.28, w * 1.12, 0, 0.52, 0, paint("#3f7f7a", 0.42), { ry: Math.PI / 2 });
    },
    flora: (k, i) => (i % 3 === 2 ? pine(k, leaf("#3b6b4a"), 0.95) : round(k, blossoms, 1.05)),
  },
  superhero: {
    air: { sky: "#1f4fae", horizon: "#ffd08c", sun: "#ffe0a0", sunPower: 4.3, fill: 1.05, stone: "#5c6f94", accent: "#ffcf3c", cloud: "#fff2dc", stars: 0, haze: 0.035 },
    ground: { low: "#8f9cb0", high: "#b4bfce", rock: "#66738a", hill: 0, tone: (x, z, _h, edge) => (Math.abs(Math.abs(x) - 0.52) < 0.24 && edge > 0.1 && z > 0.8 ? "#4c5568" : undefined) },
    hero(k) {
      const wall = paint("#d8cdb8", 0.6), blue = paint("#3565b8", 0.4, 0.3);
      k.at(0, -0.55, () => {
        const top = block(k, 1.5, 1.35, 2.9, wall, [pale, warm], 0.38, 3);
        for (const e of [-1, 0, 1]) k.box(0.07, top, 0.07, e * 0.24, 0, 0.69, blue).box(0.07, top * 0.96, 0.07, e * 0.24, 0, -0.69, blue);
        k.drum(0.24, 0.32, 0, top, 0, wall, 0.8, 14).ball(0.44, 0, top + 0.7, 0, gold, 1, 3);
        k.spin([0, top + 0.7, 0], [0.2, 1, 0], 0.6, () => k.ring(0.62, 0.06, 0, top + 0.7, 0, brass, { rx: 1.35 }));
      }, { when: 0.35 });
      k.at(1.75, -1.55, () => { block(k, 0.8, 0.75, 1.9, paint("#b9624a", 0.7), [pale], 0.4, 2); });
      k.at(-1.75, -1.5, () => { block(k, 0.8, 0.8, 2.2, paint("#5f7fb4", 0.4, 0.3), [pale], 0.45, 2); });
      k.at(-1.45, 0.6, () => {
        block(k, 0.65, 0.65, 1.0, paint("#c9bda8"), [pale], 0.5);
        k.drum(0.13, 0.18, 0, 1.05, 0, iron, 1, 10, { rz: -0.4 }).beam([0.05, 1.15, 0], [0.9, 3.3, -0.35], 0.1, 0.5, paint("#fff0b0", 1, 0, 0.28), 14);
      });
      k.at(1.4, 0.6, () => { block(k, 0.62, 0.62, 1.3, paint("#8fa3c4"), [pale], 0.5); });
      k.at(0, 1.95, () => {
        const suit = metal("#ffcf5a", 0.32);
        k.drum(0.38, 0.22, 0, 0, 0, paleStone, 0.9, 16).drum(0.28, 0.2, 0, 0.22, 0, paleStone, 0.9, 16);
        k.beam([-0.09, 0.42, 0], [-0.05, 0.8, 0], 0.055, 0.07, suit).beam([0.09, 0.42, 0], [0.05, 0.8, 0], 0.055, 0.07, suit).beam([0, 0.76, 0], [0, 1.15, 0], 0.09, 0.15, suit, 10).ball(0.09, 0, 1.3, 0, suit, 1.1, 1);
        k.beam([0.12, 1.12, 0], [0.24, 1.68, 0.05], 0.05, 0.04, suit).beam([-0.13, 1.1, 0], [-0.27, 0.9, 0.05], 0.05, 0.045, suit).beam([-0.27, 0.9, 0.05], [-0.1, 0.8, 0.1], 0.042, 0.04, suit);
        k.sheet(0.5, 0.72, 0, 0.44, -0.16, cloth("#c8302c"), -0.12, { rx: 0.12 }, 0.6);
      }, { when: 0.75 });
    },
    house: (k, i) => { block(k, 0.72, 0.72, k.range(1, 2.4), paint(["#d8cdb8", "#5f7fb4", "#b9624a"][i % 3], 0.6), [pale, warm], 0.42, 1 + (i % 3)); },
    flora: (k) => round(k, greens, 0.75),
    dense: 1.15,
  },
  pulp: {
    air: { sky: "#2f7a86", horizon: "#ffd68a", sun: "#ffd88c", sunPower: 4.1, fill: 0.95, stone: "#66694f", accent: "#ffb340", cloud: "#fff0d0", stars: 0, haze: 0.06 },
    ground: { low: "#3f7038", high: "#79a044", rock: "#7d735c", hill: 0.75 },
    stage: { hill: 0.35, tone: lane(0.24, "#c0a26c", 0.35) },
    hero(k) {
      const old = paint("#b5a57f"), moss = paint("#7f8f56");
      k.at(0, -0.5, () => {
        for (let i = 0; i < 6; i++) k.box(2.7 - i * 0.4, 0.33, 2.7 - i * 0.4, 0, i * 0.32, 0, i % 2 ? old : moss).box(2.74 - i * 0.4, 0.06, 2.74 - i * 0.4, 0, i * 0.32 + 0.29, 0, old);
        for (let s = 0; s < 4; s++) {
          const a = (s * Math.PI) / 2;
          for (let i = 0; i < 13; i++) { const r = 1.52 - i * 0.092; k.box(0.52, 0.16, 0.13, Math.sin(a) * r, i * 0.15, Math.cos(a) * r, paint("#d0c096"), { ry: a }); }
        }
        k.box(0.68, 0.5, 0.68, 0, 1.92, 0, old).box(0.86, 0.12, 0.86, 0, 2.42, 0, old).box(0.6, 0.16, 0.6, 0, 2.54, 0, moss).box(0.24, 0.36, 0.7, 0, 1.92, 0, char).ball(0.17, 0, 2.95, 0, metal("#ffcb52", 0.18), 1, 2).ball(0.1, 0, 2.08, 0, lamp("#ffb340", 4), 1, 1);
        for (const e of [-1, 1]) k.box(0.2, 0.55, 0.2, e * 0.55, 0, 1.75, old).box(0.27, 0.27, 0.27, e * 0.55, 0.55, 1.75, moss);
      }, { when: 0.38 });
      k.at(1.6, 1.0, () => {
        const body = paint("#d9452f", 0.4, 0, 0, 5), wing = paint("#f1d79a", 0.6, 0, 0, 5);
        k.beam([0, 0, -0.6], [0, 0.02, 0.45], 0.05, 0.13, body, 10).box(1.35, 0.03, 0.28, 0, 0.17, 0.2, wing).box(1.35, 0.03, 0.28, 0, -0.1, 0.2, wing).box(0.45, 0.025, 0.16, 0, 0.05, -0.58, wing).box(0.025, 0.24, 0.16, 0, 0.03, -0.58, body);
        for (const e of [-0.5, 0.5]) k.beam([e, -0.1, 0.2], [e, 0.18, 0.2], 0.012, 0.012, body);
        k.spin([0, 0.02, 0.6], [0, 0, 1], 14, () => k.box(0.62, 0.05, 0.02, 0, 0, 0.6, darkWood));
      }, { y: 2.5, when: 0.92, turn: -0.9 });
      k.scatter(13, 0.65, 2.0, (x, z, i) => k.at(x, z, () => (i % 3 ? round(k, [leaf("#2f7a3a"), leaf("#4a9440"), leaf("#26633a")], 1.2) : palm(k, 1.15)), { turn: k.rand() * TAU }));
    },
    house(k, i) {
      if (i % 2) { k.box(0.8, 0.3, 0.8, 0, 0, 0, paint("#b5a57f")).box(0.55, 0.28, 0.55, 0, 0.3, 0, paint("#7f8f56")).box(0.2, 0.5, 0.2, 0.45, 0, 0.5, paint("#b5a57f")); }
      else k.gable(0.62, 0.55, 0.8, 0, 0, 0, cloth("#d9c595")).box(0.18, 0.3, 0.02, 0, 0, 0.405, warm);
    },
    flora: (k, i) => (i % 3 ? round(k, [leaf("#2f7a3a"), leaf("#4a9440"), leaf("#26633a")], k.range(1, 1.4)) : palm(k, 1.2)),
  },
  cozy: {
    air: { sky: "#6fa0c8", horizon: "#ffdcae", sun: "#ffd9a0", sunPower: 3.9, fill: 1.1, stone: "#83796a", accent: "#ffb86a", cloud: "#fff6ea", stars: 0, haze: 0.045 },
    ground: { low: "#7c9a4c", high: "#b9b45c", rock: "#94846c", hill: 0.6, water: { color: "#4c9cb0", level: -0.16 } },
    stage: { form: (x, z) => -0.55 * smooth(1.0, 0.3, Math.hypot(x - 1.25, z - 1.35)) + 0.3 * smooth(2, 0.5, Math.hypot(x + 0.3, z + 0.4)), tone: (x, z, _h, edge) => (Math.abs(x + 0.45 - Math.sin(z * 0.9) * 0.3) < 0.17 && z > 0.5 && edge > 0.2 ? "#d9bf8c" : undefined), hill: 0.3 },
    hero(k) {
      const cream = paint("#f4e6cc"), thatch = paint("#c4934c"), beam = paint("#6d4a30");
      k.at(-0.35, -0.55, () => {
        k.box(1.35, 0.75, 1.1, 0, 0, 0, cream);
        k.gable(1.75, 1.05, 1.45, 0, 0.68, 0, thatch).gable(1.8, 0.2, 1.5, 0, 1.6, 0, paint("#a87a3a"));
        k.box(0.62, 0.95, 0.55, 0.42, 0, 0.55, cream).gable(0.85, 0.62, 0.75, 0.42, 0.92, 0.55, thatch);
        for (const x of [-0.67, -0.22, 0.1]) k.box(0.06, 0.75, 0.04, x, 0, 0.56, beam);
        k.box(1.38, 0.06, 0.04, 0, 0.7, 0.56, beam).windows(1.35, 0.75, 1.1, 0, 0, 0, 4, 1, [warm], 0.9, 0, 0.38);
        k.box(0.26, 0.26, 0.02, 0.42, 0.6, 0.835, warm).box(0.24, 0.42, 0.03, 0.42, 0, 0.835, paint("#4f7f72")).drum(0.05, 0.02, 0.42, 0.7, 0.85, beam, 1, 8, { rx: Math.PI / 2 });
        k.box(0.27, 1.25, 0.27, -0.5, 0.75, -0.2, stone).box(0.33, 0.07, 0.33, -0.5, 2.0, -0.2, stone);
        for (let i = 0; i < 5; i++) k.ball(0.11 + i * 0.045, -0.5 + i * 0.08, 2.2 + i * 0.25, -0.2 - i * 0.03, paint("#f6efe6", 1, 0, 0, 5), 0.85, 1);
        for (let i = 0; i < 7; i++) k.ball(0.1, -0.62 + i * 0.1, 0.08, 0.68, leaf(["#d86a8a", "#5f8f45", "#f0c04c"][i % 3]), 0.8, 1);
      }, { when: 0.42, scale: 1.2 });
      for (let i = 0; i < 9; i++) k.at(-1.55 + i * 0.27, 1.75 + Math.sin(i) * 0.05, () => k.box(0.05, 0.26, 0.05, 0, 0, 0, white).box(0.27, 0.035, 0.025, 0, 0.16, 0, white), { when: 0.7 });
      for (let i = 0; i < 6; i++) k.at(k.range(-1.7, -0.9), k.range(2.0, 2.4), () => k.ball(k.range(0.08, 0.14), 0, 0.07, 0, paint("#e07a24", 0.6), 0.75, 2).beam([0, 0.14, 0], [0.02, 0.21, 0], 0.016, 0.012, leaf("#4f7f35")), { when: 0.85 });
      k.at(1.7, -1.55, () => {
        k.drum(0.45, 1.15, 0, 0, 0, cream, 0.72, 14).cone(0.42, 0.45, 0, 1.15, 0, paint("#a3452f"), 14).box(0.2, 0.35, 0.02, 0, 0, 0.44, beam);
        k.spin([0, 1.15, 0.4], [0, 0, 1], 0.55, () => { for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2; k.box(0.05, 0.85, 0.03, 0, 1.15, 0.42, beam, { rz: a }).box(0.2, 0.58, 0.012, -Math.sin(a) * 0.24 + Math.cos(a) * 0.1, 1.15 + Math.cos(a) * 0.24 + Math.sin(a) * 0.1, 0.43, cloth("#f7efdf"), { rz: a }); } });
      }, { when: 0.55, turn: 0.35 });
      k.scatter(9, 0.75, 1.9, (x, z) => k.at(x, z, () => round(k, autumn, k.range(0.95, 1.25))), 0.4, -0.05);
    },
    house: (k, i) => cottage(k, paint(i % 2 ? "#f4e6cc" : "#e6cdb0"), paint(["#c4934c", "#a3452f", "#7d6a4a"][i % 3]), warm, 1.05),
    flora: (k, i) => (i % 4 === 3 ? k.ball(0.13, 0, 0.09, 0, paint("#e07a24", 0.6), 0.75, 2) : round(k, autumn, k.range(0.9, 1.25))),
  },
};

/** The three faces that belong to no genre: open sea, fire, and the golden crown on 20. */
export const WILDS = {
  sea(k: Kit) {
    k.ground({ low: "#2d5b6e", high: "#5f8c86", rock: "#4d5a62", hill: 0.9, form: (x, z) => 0.95 * smooth(1.2, 0.3, Math.hypot(x + 0.5, z + 0.6)) - 0.75, water: { color: "#12628a", level: 0.05 } });
    k.at(-0.5, -0.6, () => {
      for (let i = 0; i < 5; i++) k.drum(0.34 - i * 0.03, 0.46, 0, i * 0.45, 0, paint(i % 2 ? "#d8433a" : "#f4f0e6", 0.6), 0.91, 16);
      k.drum(0.32, 0.06, 0, 2.25, 0, char, 1, 16).drum(0.17, 0.32, 0, 2.31, 0, lamp("#ffe9a8", 5), 1, 12).cone(0.27, 0.32, 0, 2.63, 0, paint("#b8322a"), 14);
      k.spin([0, 2.47, 0], [0, 1, 0], 0.7, () => { for (const e of [-1, 1]) k.beam([e * 0.18, 2.47, 0], [e * 2.1, 2.47, 0], 0.05, 0.3, paint("#fff0b8", 1, 0, 0.3), 12); });
    }, { when: 0.45 });
    k.at(1.1, 1.2, () => {
      const hide = paint("#2c4a63", 0.35);
      k.beam([0, -0.1, 0], [0.05, 0.6, 0], 0.24, 0.1, hide, 12);
      for (const e of [-1, 1]) k.beam([0.05, 0.56, 0], [0.05 + e * 0.5, 0.88, 0.05], 0.13, 0.03, hide, 9);
      k.ring(0.42, 0.045, 0, 0.0, 0, white, { rx: Math.PI / 2 });
    }, { y: 0.05, when: 0.7, turn: 0.5 });
    k.scatter(7, 0.7, 1.5, (x, z) => k.at(x, z, () => k.cone(0.2, 0.2, 0, -0.04, 0, paint("#d6eef2", 0.4), 5, { rx: 0.3 }), { y: 0.05 }));
  },
  fire(k: Kit) {
    const lava = paint("#ff5a1e", 0.6, 0, 4);
    k.ground({ low: "#2a2326", high: "#4b3c3a", rock: "#1f1a1d", hill: 0.6, form: (x, z) => { const r = Math.hypot(x, z + 0.3); return 2.5 * Math.pow(smooth(2.7, 0.35, r), 1.6) - 1.0 * smooth(0.62, 0.2, r); }, tone: (x, z, h) => { const r = Math.hypot(x, z + 0.3), a = Math.atan2(z + 0.3, x); return Math.abs(Math.sin(a * 2.5 + Math.sin(r * 3) * 0.5)) < 0.07 / Math.max(0.5, r) && r > 0.4 && h > 0 ? "#ff6a22" : undefined; } });
    k.at(0, -0.3, () => {
      k.drum(0.5, 0.05, 0, -0.12, 0, lava, 1, 18);
      for (let i = 0; i < 6; i++) k.ball(0.2 + i * 0.085, Math.sin(i) * 0.12, 0.35 + i * 0.33, Math.cos(i * 1.7) * 0.12, i < 2 ? paint("#ff8a4a", 1, 0, 0.8, 5) : paint(["#6b5a5a", "#53474b"][i % 2], 1, 0, 0, 5), 0.85, 1);
    }, { when: 0.6 });
    for (let j = 0; j < 4; j++) {
      const a = j * 1.62 + 0.4, pts: V3[] = [];
      for (let i = 0; i < 9; i++) { const r = 0.45 + i * 0.24, b = a + Math.sin(i * 0.9 + j) * 0.16, x = Math.cos(b) * r, z = Math.sin(b) * r - 0.3; if (inset(x, z) > 0.25) pts.push([x, k.h(x, z) + 0.005, z]); }
      k.path(pts, 0.065, lava);
    }
    k.scatter(10, 0.6, 1.9, (x, z) => k.at(x, z, () => k.rock(k.range(0.12, 0.32), 0, 0.05, 0, char)));
  },
  crown(k: Kit) {
    const ivory = paint("#f6ead0", 0.4);
    k.ground({ low: "#b98a45", high: "#f0cd84", rock: "#a87434", hill: 0.15, tone: (x, z) => { const r = Math.hypot(x, z); return Math.abs(r - 2.1) < 0.06 || Math.abs(r - 1.6) < 0.04 ? "#fff0b8" : undefined; } });
    k.at(0, 0, () => {
      k.drum(1.4, 0.14, 0, 0, 0, ivory, 0.95, 30).drum(1.1, 0.14, 0, 0.14, 0, ivory, 0.95, 30).drum(0.8, 0.14, 0, 0.28, 0, ivory, 0.95, 30);
      for (let i = 0; i < 7; i++) {
        const a = (i * TAU) / 7, x = Math.cos(a), z = Math.sin(a), h = 1.7 + (i % 2) * 0.55;
        k.drum(0.11, h, x, 0.28, z, ivory, 0.8, 12).drum(0.15, 0.08, x, 0.28 + h, z, gold, 1, 12).cone(0.13, 0.5, x, 0.36 + h, z, gold, 12).ball(0.06, x, 0.92 + h, z, lamp("#ffe28a", 4), 1, 1);
      }
      k.ring(1.0, 0.055, 0, 1.55, 0, gold, { rx: Math.PI / 2 });
      k.spin([0, 1.3, 0], [0, 1, 0], 0.5, () => k.hip(0.5, 0.62, 0.5, 0, 1.3, 0, paint("#ffe9a0", 0.1, 0.2, 2.4)).hip(0.5, -0.62, 0.5, 0, 1.3, 0, paint("#ffd460", 0.1, 0.2, 1.8)));
    }, { when: 0.45 });
    k.scatter(9, 0.8, 1.8, (x, z) => k.at(x, z, () => pine(k, paint("#d9a545", 0.4, 0.6), 0.75)));
  },
};

/** The mix of all worlds under a clear night sky, used by the menu. */
const MASHUP_AIR: Air = { sky: "#0c1c46", horizon: "#56689a", sun: "#ffe0b4", sunPower: 3.9, fill: 0.95, stone: "#454f6c", accent: "#ffc46b", cloud: "#dfe6f5", stars: 1, haze: 0.05 };
export const airOf = (theme: ThemeKey) => (theme === "none" ? MASHUP_AIR : GENRES[theme].air);

/** Which genre each number belongs to. 18, 19 and 20 are the wild faces. */
export const FACES = Object.keys(GENRES) as Exclude<ThemeKey, "none">[];
export const genreOfFace = (value: number): ThemeKey => FACES[value - 1] ?? "none";

/** Mountain tops and still water, where a genre wants something other than its own ground. */
export const PEAKS: Partial<Record<ThemeKey, string>> = { fantasy: "#f2f6fa", scifi: "#ffffff", gothic: "#d8d5de", eastasian: "#f4f2f0", cozy: "#f7f3ea", spaceopera: "#ffd9a0", western: "#e8a868", pirate: "#8fb45a", horror: "#6a6a62", postapoc: "#c9a878", steampunk: "#d8c8ae" };
export const LAKES: Partial<Record<ThemeKey, string>> = { horror: "#26332c", scifi: "#4fc4dd", western: "#3f97a0", postapoc: "#7f9a2e", gothic: "#2f3f50", steampunk: "#4f7a74", spaceopera: "#39c4c0", pulp: "#2f8f86" };

/** Land for one face of the menu's die: a genre's landmark, or one of the three wild lands. */
export function landscape(value: number, seed: number) {
  const k = new Kit(seeded(seed * 97 + value * 7919), seed + value * 13);
  if (value > FACES.length) (value === 18 ? WILDS.sea : value === 19 ? WILDS.fire : WILDS.crown)(k);
  else {
    const genre = GENRES[FACES[value - 1]];
    k.ground({ ...genre.ground, ...genre.stage });
    genre.hero(k);
    k.scatter(13, 0.6, 2.25, (x, z, i) => k.at(x, z, () => genre.flora(k, i), { turn: k.rand() * TAU, scale: 0.75 }), 0.32, -0.05);
  }
  return k.build();
}
