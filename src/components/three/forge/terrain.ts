import * as THREE from "three/webgpu";
import type { ThemeKey } from "../themeVisuals";
import { FACES, GENRES, LAKES, PEAKS, WILDS, type Genre } from "./genres";
import { fbm, Kit, lamp, paint, type Site } from "./kit";
import { TILE } from "./studio";
import { clamp01, mix, seeded, smooth, TAU } from "./util";

/**
 * The country the die builds: 37 hexagonal plots, one per table tile, cut from
 * a single landscape with mountains behind, a river running through and one
 * great landmark in the middle.
 *
 * Distances in here are in kit units, ten to one unit of the scene.
 */
const UNIT = 0.1;
const SIZE = TILE / UNIT;
const LIFT = 0.44;
/** How much larger the landmark is built than everything else. */
const GRAND = 2.5;
/** Ground kept clear for it. */
const COURT = 8.8;

type Kind = "court" | "peak" | "town" | "forest" | "meadow";
export type Plot = {
  /** Middle of the plot in the scene. */
  x: number; z: number;
  /** Distance from the middle of the world, in the scene. */
  far: number;
  kind: Kind;
  /** The genre it is made of; differs per plot only in a mixed world. */
  genre: Genre;
  theme: ThemeKey;
  chance: number;
};
type Rise = { x: number; z: number; r: number; h: number };
export type Country = {
  /** From the back of the world to the front, each row continuing where the last one ended. */
  plots: Plot[];
  /** `clear` keeps the middle of the plot free, for something else to stand there. */
  land(plot: Plot, clear?: number): THREE.BufferGeometry;
  /** Height of the ground in the middle of a plot, in the scene. */
  floor(plot: Plot): number;
  landmark(): THREE.BufferGeometry;
  low: string; high: string; rough: number; flat: boolean;
};

const CITY_WATER: Partial<Record<ThemeKey, string>> = { noir: "#18212e", modern: "#3a86a4", cyberpunk: "#1d1546", urbanfantasy: "#17464e", superhero: "#2f7db6" };
/** Distance inside a plot; negative outside. Corners point along z. */
const edge = (x: number, z: number) => SIZE / 2 - Math.max(Math.abs(x), Math.abs(x) * 0.5 + Math.abs(z) * 0.8660254);

/** Ground around the golden crown that stands in the middle of a mixed world. */
const CROWNLAND: Genre = { ...GENRES.fantasy, ground: { low: "#b98a45", high: "#f0cd84", rock: "#a87434" } };

/** What stands on the hills beyond the country, all the way to the horizon. */
export function outskirts(theme: ThemeKey, seed: number) {
  const genre = GENRES[theme === "none" ? "fantasy" : theme], city = !!genre.dense;
  // Seen by the hundred, so towers are plain blocks with a few lit bands.
  const wall = paint(genre.ground.rock, 0.8), glow = [lamp(genre.air.accent, 1.6), lamp(genre.air.sun, 1.2)];
  const block = (k: Kit) => {
    const w = k.range(0.8, 1.2), h = k.range(1.4, 5);
    k.box(w, h, w, 0, 0, 0, wall).box(w * 0.6, h * 0.12, w * 0.6, 0, h, 0, wall);
    for (let i = 0; i < 5; i++) k.box(w * k.range(0.3, 0.85), 0.07, w * 1.02, 0, h * (0.12 + i * 0.17), 0, k.pick(glow));
  };
  return [0, 1, 2].map((n) => {
    const k = new Kit(seeded(seed + n * 31), seed, { scale: UNIT * 1.15, lift: 0, reach: 3.6, tall: 1, height: () => 0, edge: (x, z) => 3.7 - Math.hypot(x, z) });
    k.scatter(city ? 5 : 5 - n, city ? 2 : 1.5, 0, (x, z, i) => k.at(x, z, () => (city ? block(k) : genre.flora(k, i + n * 7)), { turn: city ? 0.42 : k.rand() * TAU, scale: city ? 1 : k.range(1.1, 1.5) }));
    return k.build();
  });
}

/** `open` leaves out the landmark, the river and the mountains, for plots that stand alone. */
export function survey(theme: ThemeKey, seed: number, open = false): Country {
  const mixed = theme === "none", home = GENRES[mixed ? "fantasy" : theme];
  const { ground, stage } = home, sea = theme === "pirate", city = !!home.dense && !mixed;
  const rand = seeded(seed + 71);
  const hill = mixed ? 0.45 : ground.hill ?? 0.5, freq = ground.freq ?? 0.45;
  const level = sea ? 0.02 : Math.min(-0.1, ground.water?.level ?? -0.16);
  const wet = ground.water?.color ?? CITY_WATER[theme] ?? LAKES[theme] ?? "#2f8fa8";

  const plots: Plot[] = [];
  for (let r = -3; r <= 3; r++) {
    const row: Plot[] = [];
    for (let q = Math.max(-3, -r - 3); q <= Math.min(3, -r + 3); q++) {
      const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)), side = q + r / 2;
      const kind: Kind = open ? ((q - r + 9) % 3 ? "forest" : "town")
        : ring < 2 ? "court"
        : !city && !mixed && (r === -3 || (ring === 3 && r === -2)) ? "peak"
        : r === 3 ? "meadow"
        : city || (ring === 2 && (r === 0 || (r === -2 && side === 0) || r === 2 || (r === 1 && side < 0))) || (ring === 3 && r === 1) ? "town"
        : "forest";
      const own: ThemeKey = mixed ? FACES[(plots.length + row.length) % FACES.length] : theme;
      const x = TILE * side, z = TILE * r * Math.sin(Math.PI / 3);
      row.push({ x, z, far: Math.hypot(x, z), kind, genre: !mixed ? home : kind === "court" ? CROWNLAND : GENRES[own as keyof typeof GENRES], theme: own, chance: rand() });
    }
    if (r % 2) row.reverse();
    plots.push(...row);
  }

  /* The lie of the land -------------------------------------------------------------- */
  const rises: Rise[] = [], levels: Rise[] = [];
  for (const p of plots) {
    const x = p.x / UNIT, z = p.z / UNIT;
    if (p.kind === "peak") {
      rises.push({ x: x + mix(-1.5, 1.5, rand()), z: z + mix(-2, 0.5, rand()), r: mix(6, 8, rand()), h: mix(6.5, 11, rand()) * (sea ? 0.7 : 1) });
      rises.push({ x: x + mix(-4, 4, rand()), z: z + mix(-1, 3, rand()), r: mix(3, 4.5, rand()), h: mix(2, 4, rand()) });
    } else if (sea && p.kind !== "court" && p.chance > 0.3) rises.push({ x: x + mix(-1, 1, rand()), z: z + mix(-1, 1, rand()), r: mix(3, 4.6, rand()), h: mix(1.5, 2.5, rand()) });
    if (p.kind === "town" && !city) levels.push({ x, z, r: 4.8, h: 0 });
  }
  /** The empty tiles around the country. Hills come down before they reach one. */
  const outside: Rise[] = [];
  for (let r = -4; r <= 4; r++) for (let q = -4; q <= 4; q++) {
    if (Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) === 4) outside.push({ x: SIZE * (q + r / 2), z: SIZE * r * Math.sin(Math.PI / 3), r: 4, h: 0 });
  }
  const bend = rand() * 2;
  /** Distance from the middle of the river, which passes the landmark on the right and widens towards the viewer. */
  const river = (x: number, z: number) => (sea || open ? 99 : Math.abs(x - (13 - 0.0086 * z * z + Math.sin(z * 0.24 + bend) * 1.5)) - Math.max(0, z) * 0.03);

  /** Height over any point, with only the features that matter near the given one. */
  const lay = (cx: number, cz: number) => {
    const near = (f: Rise) => Math.hypot(f.x - cx, f.z - cz) < f.r + 7;
    const peaks = rises.filter(near), towns = levels.filter(near), ends = sea || open ? [] : outside.filter(near), court = !open && Math.hypot(cx, cz) < 18;
    const own = (stage?.hill ?? hill) * 2, form = stage?.form ?? ground.form;
    return (x: number, z: number) => {
      let h = sea ? -0.75 + fbm(x * 0.4, z * 0.4, seed) * 0.3 : (fbm(x * 0.17 + 40, z * 0.17 + 40, seed) - 0.42) * hill * 4 + (fbm(x * freq + 40, z * freq + 40, seed + 3) - 0.4) * hill * 0.8;
      for (const t of towns) h *= 1 - 0.75 * smooth(t.r, t.r * 0.55, Math.hypot(x - t.x, z - t.z));
      for (const p of peaks) {
        const d = Math.hypot(x - p.x, z - p.z) / p.r;
        if (d < 1) h += p.h * Math.pow(smooth(1, 0.02, d), 1.45) * (0.62 + 0.76 * fbm(x * 0.55 + p.h, z * 0.55, seed + 5));
      }
      if (court) {
        const at = smooth(COURT + 3, COURT, Math.hypot(x, z));
        if (at > 0) {
          const a = x / GRAND, b = z / GRAND;
          h = mix(h, mixed ? 0 : ((fbm(a * freq + 40, b * freq + 40, seed) - 0.4) * own + (form?.(a, b) ?? 0)) * GRAND, at);
        }
      }
      const d = river(x, z);
      // It rises in the mountains and ends in a lake before the edge of the country.
      if (d < 4) h = mix(h, -0.62, smooth(city ? 1.9 : 3.1, city ? 1.5 : 0.7, d) * smooth(33, 27.5, Math.hypot(x, z)));
      let rim = 1;
      for (const o of ends) rim = Math.min(rim, smooth(0, 2.6, -edge(x - o.x, z - o.z)));
      if (rim < 1) h = mix(Math.min(h, level + 0.06), h, rim);
      return LIFT + Math.max(-LIFT * 0.85, h);
    };
  };

  /* Colour --------------------------------------------------------------------------- */
  const painter = (p: Plot) => {
    const g = p.genre.ground, low = new THREE.Color(g.low), high = new THREE.Color(g.high), rock = new THREE.Color(g.rock);
    const cap = PEAKS[p.theme], tone = (!mixed && stage?.tone) || g.tone, snow = new THREE.Color(cap ?? g.high);
    return (x: number, z: number, y: number, flat: number, out: THREE.Color) => {
      const patch = fbm(x * 0.5 + 9, z * 0.5, seed + 8) * 0.55 + fbm(x * 1.4 + 9, z * 1.4, seed + 9) * 0.45;
      out.lerpColors(low, high, clamp01(patch * 1.7 - 0.4 + y * 0.09)).lerp(rock, smooth(0.88, 0.66, flat + (patch - 0.5) * 0.14));
      if (cap && y > 3.4) out.lerp(snow, smooth(4.4, 5.6, y + (patch - 0.5) * 4) * smooth(0.45, 0.7, flat));
      const a = x / GRAND, b = z / GRAND, r = Math.hypot(a, b);
      if (p.kind === "court" && tone && !mixed && r < 3.7) {
        const mark = tone(a, b, y / GRAND, 2.9 - r);
        if (mark) out.set(mark);
      }
      // Banks darken towards the water.
      out.multiplyScalar(1 - 0.5 * smooth(level + 0.25, level - 0.12, y));
    };
  };

  /* Plots ---------------------------------------------------------------------------- */
  const land = (p: Plot, clear = 0) => {
    const cx = p.x / UNIT, cz = p.z / UNIT, height = lay(cx, cz), genre = p.genre;
    const site: Site = { scale: UNIT, lift: LIFT, reach: 5.2, tall: 1.6, height: (x, z) => height(x + cx, z + cz), edge };
    const k = new Kit(seeded(seed * 97 + Math.round(p.chance * 1e6)), seed, site), colour = painter(p);
    k.plot(SIZE, (x, z, y, flat, out) => colour(x + cx, z + cz, y, flat, out), genre.ground.rock, {
      color: mixed ? genre.ground.water?.color ?? LAKES[p.theme] ?? CITY_WATER[p.theme] ?? wet : wet, level, rough: 0.07,
    });
    const dry = level + 0.14, dense = genre.dense;
    /** Keeps the landmark's ground and the river clear. */
    const free = (x: number, z: number, room = 0) => Math.hypot(x, z) >= clear + room * 0.6 && (p.kind !== "court" || Math.hypot(x + cx, z + cz) > COURT + room) && river(x + cx, z + cz) > (dense ? 1.9 : 1.4) + room;
    const flora = (n: number, gap: number, big = 1) => k.scatter(n, gap, 0, (x, z, i) => {
      if (!free(x, z) || k.h(x, z) - LIFT > 5.2) return;
      k.at(x, z, () => genre.flora(k, i), { turn: k.rand() * TAU, scale: k.range(0.8, 1.3) * big });
    }, 0.1, dry);

    if (dense && p.kind !== "meadow") {
      // Streets run straight through the whole city, whatever plot they cross.
      const pitch = dense * 1.5, angle = 0.42, c = Math.cos(angle), s = Math.sin(angle), slab = paint(genre.ground.high, 0.8);
      const reach = Math.ceil(8 / pitch), u0 = Math.round((cx * c - cz * s) / pitch), v0 = Math.round((cx * s + cz * c) / pitch);
      for (let i = u0 - reach; i <= u0 + reach; i++) for (let j = v0 - reach; j <= v0 + reach; j++) {
        if (i % 4 === 0 || j % 5 === 0) continue;
        const u = i * pitch, v = j * pitch, x = u * c + v * s - cx, z = -u * s + v * c - cz;
        if (edge(x, z) < 0 || !free(x, z, 0.7)) continue;
        const turn = angle + (Math.floor(k.rand() * 4) * Math.PI) / 2;
        // Low towards the viewer, tall behind the landmark.
        const up = mix(1.75, 0.7, smooth(-26, 22, z + cz)) * k.range(0.75, 1.3);
        k.at(x, z, () => k.box(pitch * 0.86, 0.06, pitch * 0.86, 0, 0, 0, slab), { turn: angle, when: 0.1 });
        if (k.rand() < 0.1) k.at(x, z, () => genre.flora(k, Math.abs(i + j)), { scale: 1.1, turn });
        else k.at(x, z, () => genre.house(k, i * 7 + j * 3 + 900), { turn, scale: 1.15, up });
      }
      flora(5, 1.2, 0.9);
    } else if (p.kind === "town") {
      k.scatter(11, 1.75, 0.4, (x, z, i) => {
        if (free(x, z, 0.5)) k.at(x, z, () => genre.house(k, i), { turn: Math.atan2(-x, -z) + k.range(-0.3, 0.3), scale: k.range(1.15, 1.5) });
      }, 0.75, dry);
      flora(16, 1);
    } else if (p.kind === "peak") flora(26, 0.9, 0.95);
    else if (p.kind === "forest") flora(46, 0.85, 1.15);
    else if (p.kind === "meadow") flora(18, 1.2, 0.9);
    else flora(12, 0.95);
    return k.build();
  };

  const landmark = () => {
    const height = lay(0, 0);
    const site: Site = {
      scale: UNIT * GRAND, lift: LIFT / GRAND, reach: 3.4, tall: 5,
      height: (x, z) => height(x * GRAND, z * GRAND) / GRAND, edge: (x, z) => 3.6 - Math.hypot(x, z),
    };
    const k = new Kit(seeded(seed * 97 + 20 * 7919), seed + 260, site);
    if (mixed) WILDS.crown(k);
    else home.hero(k);
    return k.build();
  };

  return {
    plots, land, landmark, floor: (p) => lay(p.x / UNIT, p.z / UNIT)(p.x / UNIT, p.z / UNIT) * UNIT, flat: sea || city,
    low: sea ? "#17808e" : ground.low, high: sea ? "#2fb4bb" : ground.high, rough: sea ? 0.22 : 0.95,
  };
}
