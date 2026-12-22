import * as T from "three";
import { glowTexture, canvasTexture, hashString, mulberry32, smooth, TAU } from "./sceneKit";
import type { ThemeKey } from "./themeVisuals";

export const worlds: ThemeKey[] = [
  "fantasy",
  "scifi",
  "horror",
  "noir",
  "modern",
  "western",
  "postapoc",
  "cyberpunk",
  "spaceopera",
  "gothic",
  "urbanfantasy",
  "steampunk",
  "pirate",
  "eastasian",
  "superhero",
  "pulp",
  "cozy",
];
// Upper night, atmospheric light, sun, windows, arrival cue.
export const inks = {
  none: ["08132e", "38678b", "ffbb76", "ffbc66", "ferry-creak"],
  fantasy: ["0c1640", "278e96", "c8ffe1", "fff5aa", "glacier-song"],
  scifi: ["03051c", "294379", "73faff", "65eaff", "airlock-open"],
  horror: ["091516", "2c4845", "baca74", "f39952", "root-split"],
  noir: ["070b1d", "375171", "c4d9ef", "fbdab3", "wet-tires"],
  modern: ["040f1d", "194354", "b2d1ce", "ff6344", "relay-bank"],
  western: ["401629", "dc6041", "ffd88a", "ffd482", "steam-whistle"],
  postapoc: ["231928", "97583a", "ffd293", "fa631e", "power-down"],
  cyberpunk: ["100a34", "493a9b", "ff428a", "67faff", "rail-flyby"],
  spaceopera: ["060724", "492560", "fc855b", "78d6ff", "fleet-ignition"],
  gothic: ["130c22", "67263c", "ff7141", "ffb65e", "bell"],
  urbanfantasy: ["141037", "665896", "e7a1ff", "9afff0", "iron-stairs"],
  steampunk: ["191026", "985748", "ffba58", "ffbc41", "chain-rattle"],
  pirate: ["071c2f", "11748f", "ffd29e", "ffb259", "sail-fill"],
  eastasian: ["1d1640", "905065", "ffc48d", "ff632b", "paper-lantern"],
  superhero: ["111f52", "2364af", "ffb93f", "fff69a", "power-up"],
  pulp: ["102029", "38634a", "ffe897", "ed983a", "vault-rotate"],
  cozy: ["1e2241", "67679c", "ffba8e", "ffc456", "oven-door"],
} as const;

let clouds: Float32Array | undefined;
// A cached field of turbulent cloud density shared between skies.
function cloudField() {
  if (clouds) return clouds;
  const rand = mulberry32(443),
    grid = Float32Array.from({ length: 65536 }, rand);
  const v = (x: number, y: number) => grid[(x & 255) + ((y & 255) << 8)];
  const noise = (x: number, y: number) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      u = smooth(0, 1, x - i),
      w = smooth(0, 1, y - j);
    return (v(i, j) * (1 - u) + v(i + 1, j) * u) * (1 - w) + (v(i, j + 1) * (1 - u) + v(i + 1, j + 1) * u) * w;
  };
  clouds = new Float32Array(1024 * 512);
  for (let y = 0; y < 512; y++)
    for (let x = 0; x < 1024; x++) {
      let a = x * 0.008,
        b = y * 0.017 + Math.sin(x * 0.013) * 0.6,
        sum = 0;
      for (let k = 0; k < 7; k++) {
        sum += (noise(a, b) - 0.5) * 0.57 ** k;
        const next = a * 1.89 + b * 0.78;
        a = next;
        b = b * 2.07 - next * 0.55;
      }
      clouds[y * 1024 + x] = sum;
    }
  return clouds;
}
export function atmosphere(key: ThemeKey) {
  const [top, haze, light] = inks[key].map((c) => [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)));
  const field = cloudField(),
    rand = mulberry32(hashString(key));
  return canvasTexture(1024, 512, (c) => {
    const im = c.createImageData(1024, 512);
    for (let j = 0; j < 512; j++)
      for (let i = 0; i < 1024; i++) {
        const id = j * 1024 + i,
          y = j / 512,
          x = i / 1024 - 0.5;
        const r = Math.hypot(x * 2, y - 0.4),
          n = field[id],
          cloud = smooth(-0.13, 0.43, n) * smooth(0.035, 0.32, r);
        const sun = Math.exp(-r * 5.2),
          rim = Math.max(0, n - field[Math.max(0, id - 1024)]) * 4;
        const a = smooth(0, 0.62, y);
        for (let k = 0; k < 3; k++) {
          const base = top[k] * (1 - a) + haze[k] * a;
          im.data[id * 4 + k] =
            base * (1 - 0.78 * cloud) +
            light[k] * (sun * 0.89 + 0.23 * Math.exp(-Math.abs(y - 0.57) * 14) + rim * (0.25 + sun) * cloud) +
            rand() * 5;
        }
        im.data[id * 4 + 3] = 255;
      }
    c.putImageData(im, 0, 0);
    // Fine celestial arcs and a scattering of chart marks above the canyon.
    c.save();
    c.translate(512, 131);
    c.strokeStyle = "rgba(255,220,162,.32)";
    for (const r of [92, 95, 146, 236]) {
      c.lineWidth = r === 95 ? 0.85 : 0.42;
      c.beginPath();
      c.arc(0, 0, r, -3.01, -0.22);
      c.stroke();
      for (let k = 0; k < 94; k++) {
        const a = k * 0.029 + 0.25;
        c.save();
        c.rotate(-a);
        c.fillStyle = "rgba(255,221,177,.55)";
        c.fillRect(r - 1, 0, k % 9 ? 1.6 : 5, 0.65);
        c.restore();
      }
    }
    c.restore();
    for (let i = 0; i < 2900; i++) {
      const x = rand() * 1024,
        y = rand() * 260,
        r = rand() ** 7;
      c.fillStyle = "rgba(248,241,222," + (0.18 + rand() * 0.75) + ")";
      c.fillRect(x, y, 0.45 + r, 0.45 + r);
      if (r > 0.94) {
        c.fillRect(x + 0.45, y - 1, 0.4, 4);
        c.fillRect(x - 1, y + 0.45, 4, 0.4);
      }
    }
  });
}

type Piece = [T.Matrix4, T.Color];
const dark = 0x0e1929,
  stone = 0x414453,
  metal = 0x986639,
  trim = 0x796759;
export function city(key: ThemeKey) {
  const group = new T.Group(),
    rand = mulberry32(hashString(key) + 9);
  const neon = parseInt(inks[key][3], 16);
  const urban = ["noir", "modern", "cyberpunk", "superhero", "urbanfantasy"].includes(key);
  const orbit = key === "scifi" || key === "spaceopera",
    east = key === "eastasian",
    wild = ["western", "horror", "pulp", "postapoc", "pirate"].includes(key);
  const canvas = new T.PlaneGeometry(1, 1, 18, 10);
  const sail = canvas.getAttribute("position");
  for (let i = 0; i < sail.count; i++) {
    const x = sail.getX(i),
      y = sail.getY(i),
      billow = 0.25 - x * x;
    sail.setXYZ(
      i,
      x * (1.05 - 0.19 * y) - 0.43 * billow * (1 - y * y * 4),
      y + 0.37 * billow,
      0.54 * billow + 0.12 * Math.sin(x * 15) * billow,
    );
  }
  canvas.computeVertexNormals();
  const shapes = {
    canvas,
    block: new T.BoxGeometry(),
    spire: new T.ConeGeometry(0.5, 1, 12),
    column: new T.CylinderGeometry(0.5, 0.5, 1, 16),
    rock: new T.DodecahedronGeometry(0.6, 0),
    orb: new T.SphereGeometry(0.5, 20, 14),
    ring: new T.TorusGeometry(0.5, 0.012, 6, 96),
    tile: new T.CylinderGeometry(0.18, 0.71, 1, 4),
    light: new T.BoxGeometry(),
  };
  const surface = canvasTexture(256, 256, (c) => {
    c.fillStyle = "#dfdfdf";
    c.fillRect(0, 0, 256, 256);
    for (let j = 0; j < 24; j++) {
      c.fillStyle = "#26263436";
      c.fillRect(0, j * 11, 256, 1);
      for (let i = 0; i < 12; i++) {
        const x = i * 23 + (j % 2) * 11;
        c.fillStyle = "#251c2933";
        c.fillRect(x, j * 11, 1, 11);
        c.fillStyle = "rgba(20,15,25," + rand() * 0.17 + ")";
        c.fillRect(x, j * 11, 23, 11);
      }
    }
    for (let i = 0; i < 7700; i++) {
      c.fillStyle = rand() < 0.5 ? "#18122136" : "#ffffff57";
      c.fillRect(rand() * 256, rand() * 256, 1, rand() * 6);
    }
  });
  const mat = new T.MeshLambertMaterial({ map: surface }),
    lit = new T.MeshBasicMaterial();
  const haloMap = glowTexture();
  const lantern = new T.SpriteMaterial({
    map: haloMap,
    color: neon,
    transparent: true,
    opacity: 0.57,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  const sections: { node: T.Group; delay: number; side: number }[] = [];
  const m = new T.Object3D();
  function section(delay: number, side: number, build: () => void) {
    pool = new Map();
    build();
    const node = new T.Group();
    group.add(node);
    for (const [kind, parts] of pool) {
      const mesh = new T.InstancedMesh(shapes[kind], kind === "light" ? lit : mat, parts.length);
      parts.forEach(([matrix, color], i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color);
      });
      node.add(mesh);
    }
    if (delay > 0.379) {
      for (let i = -2; i <= 2; i++) {
        const light = new T.Sprite(lantern);
        light.position.set(side * 5.6 + i * 1.12, 4.16, 5.09);
        light.scale.set(0.91, 0.91, 1);
        node.add(light);
      }
    }
    sections.push({ node, delay, side });
    return node;
  }
  type Kind = keyof typeof shapes;
  let pool: Map<Kind, Piece[]>;
  function put(
    kind: Kind,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    col: number,
    rz = 0,
    ry = 0,
    rx = 0,
  ) {
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.scale.set(w, h, d);
    m.updateMatrix();
    const parts = pool.get(kind) ?? [];
    parts.push([
      m.matrix.clone(),
      new T.Color(col).multiplyScalar(kind === "light" ? 1.72 : 0.65 + rand() * 0.53),
    ]);
    pool.set(kind, parts);
  }
  const box = block;
  function block(x: number, y: number, z: number, w: number, h: number, d: number, col = stone, rz = 0) {
    put("block", x, y, z, w, h, d, col, rz);
  }
  function lamp(x: number, y: number, z: number, w = 0.055, h = 0.14, col = neon) {
    put("light", x, y, z, w, h, 0.04, col);
  }
  function tower(x: number, b: number, z: number, w: number, h: number, hero = false) {
    const y = b + h;
    const walls = urban || orbit || east || key === "cozy" ? "block" : "column";
    put(walls, x, b + h / 2, z, w, h, w, rand() < 0.55 ? stone : 0x242d42);
    if (hero && !urban && !orbit && !east) {
      // Recessed lancets, radial mullions and successive cornices.
      for (let j = -3; j <= 3; j++) {
        const a = j * 0.39,
          xx = x + Math.sin(a) * w * 0.505,
          zz = z + Math.cos(a) * w * 0.505;
        put("column", xx, y - h * 0.49, zz, 0.069, h, 0.069, trim);
        put("spire", xx, y + 0.15, zz, 0.135, 0.66, 0.135, metal);
        for (let i = 1; i < 5; i++) {
          const b = y - i * h * 0.17;
          put("block", xx, b, zz, 0.142, 0.66, 0.07, dark, 0, a);
          for (const dx of [-0.032, 0.032]) lamp(xx + dx, b, zz + 0.045, 0.026, 0.44);
          put("spire", xx, b + 0.38, zz, 0.19, 0.29, 0.15, metal);
        }
      }
      for (let j = 0; j < 7; j++) {
        const yy = y - j * 0.075;
        put("column", x, yy, z, w * (1.22 - j * 0.027), 0.048, w * (1.22 - j * 0.027), j % 2 ? dark : metal);
      }
      for (let j = 0; j < 11; j++) {
        const r = w * 1.22 * (1 - j / 12);
        put("column", x, y + j * w * 0.225, z, r, 0.03, r, j % 4 ? stone : metal);
      }
    }
    const levels = Math.min(30, Math.floor(h / (hero ? 0.46 : 0.32)));
    for (let i = 1; i <= levels; i++) {
      const f = b + (h * i) / (levels + 1);
      for (let j = -1; j <= 1; j++)
        if (rand() > 0.34) {
          const dz = walls === "column" && j !== 0 ? 0.41 : 0.51;
          lamp(
            x + w * 0.26 * j,
            f,
            z + w * dz,
            w * (urban ? 0.185 : 0.062),
            hero ? 0.23 : 0.105,
            key === "cyberpunk" && i % 3 === 1 ? 0xff2696 : neon,
          );
        }
      if (i % 4 === 0 || urban) put(walls, x, f - 0.14, z, w * 1.08, 0.06, w * 1.08, dark);
    }
    put(walls, x, y, z, w * 1.13, 0.18, w * 1.13, trim);
    if (urban || orbit) {
      box(x, y + w * 0.24, z, w * 0.69, w * 0.48, w * 0.68, dark);
      box(x + w * 0.24, y + w, z, 0.045, w * 1.7, 0.045);
      lamp(x + w * 0.24, y + w * 1.85, z, 0.07, 0.075, 0xff3131);
      if (key === "cyberpunk" || key === "superhero")
        lamp(x - 0.42 * w, y - h * 0.24, z + w * 0.53, 0.054, h * 0.53, rand() < 0.5 ? neon : 0xff266f);
    } else if (east || key === "cozy") {
      for (let i = 0; i < (east ? Math.max(1, Math.ceil(h / 1.35)) : 1); i++)
        put("tile", x, y + w * 0.3 - i * 1.28, z, w * 1.36, w * 0.68, w * 1.36, 0x402135, 0, Math.PI / 4);
    } else {
      const cap = w * (hero ? 2.7 : 1.48);
      put("spire", x, y + cap / 2, z, w * 1.23, cap, w * 1.23, 0x172338);
      put("column", x, y + cap, z, 0.032, w * 0.82, 0.032, metal);
      if (hero) {
        for (let j = -1; j <= 1; j += 2) {
          box(x + j * w * 0.45, y - h * 0.52, z + w * 0.28, w * 0.11, h * 1.15, w * 0.25, trim);
          put("spire", x + j * w * 0.45, y + w * 0.38, z + w * 0.28, w * 0.19, w * 0.86, w * 0.19, dark);
        }
        lamp(x, y + cap + 0.4 * w, z, 0.05, 0.08);
      }
    }
  }
  // Staggered banks leave an open sight line down the flooded valley.
  for (const side of [-1, 1])
    for (let layer = 0; layer < 3; layer++)
      section(0.03 + layer * 0.12, side, () => {
        const z = -26 + layer * 13;
        for (let i = 0; i < 33; i++) {
          const r = rand(),
            x = side * (3.1 + layer * 0.63 + r * (35 - layer * 10)),
            depth = z + rand() * 6;
          const h = (0.5 + rand() * 0.72) * (2 + Math.min(1, r * 3) * (12 - layer * 3));
          const rock = wild ? h * 1.22 : h * 0.59;
          put("rock", x, rock * 0.38 - 2, depth, 2 + rand() * 3, rock + 5, 3, 0x263549, rand() * 0.3, rand());
          if (!wild || rand() > 0.78)
            tower(x, rock * 0.62 - 1, depth, 0.35 + rand() * 1.18, h * (urban ? 0.92 : 0.58));
          if (key === "horror" || key === "pulp" || key === "cozy") {
            for (let n = 0; n < 4; n++)
              put("spire", x + n * 0.36, rock * 0.73, depth + 1, 0.98, rand() * 4 + 0.55, 0.98, 0x102322);
          }
        }
        if (layer === 2 && !wild && !urban && !orbit && !east) {
          for (let i = 0; i < 13; i++) {
            const x = side * (3.65 + i * 0.55),
              h = 3.1 + rand() * 1.9;
            tower(x, 0, 1.2 + rand(), 0.4 + rand() * 0.38, h);
          }
        }
        if (layer === 1 && !wild && !orbit) {
          const x = side * 7.3;
          tower(x, -1, -4, 1.65, side === 1 ? 9 : 7.9, true);
          tower(x - side * 1.36, 0, -3.7, 0.78, 5.9, true);
          tower(x + side * 1.5, 0, -4, 1.1, 6.7, true);
        }
      });
  // Voussoirs are separate tapered courses with a gold keystone and parapet.
  for (let j = -2; j <= 2; j++)
    section(0.62 - Math.abs(j) * 0.12, j, () => {
      const x = j * 5.6,
        z = 4.5,
        y = 0.08;
      if (orbit || urban) {
        box(x, 2.72, z, 5.62, 0.42, 0.95, dark);
        for (let i = -1; i <= 1; i += 2) box(x + i * 2.14, 1, z, 0.32, 4, 0.48, stone, i * 0.36);
        lamp(x, 2.74, z + 0.49, 5.59, 0.045);
      } else {
        for (let i = 0; i < 31; i++) {
          const a = ((i + 0.5) * Math.PI) / 31;
          for (let k = 0; k < 2; k++) {
            const r = 2.37 + 0.32 * k;
            box(
              x + Math.cos(a) * r,
              y + Math.sin(a) * r,
              z,
              0.102 * r,
              k ? 0.23 : 0.44,
              k ? 1.09 : 1.27,
              i === 15 ? metal : k ? trim : stone,
              a - Math.PI / 2,
            );
          }
          const dx = (i - 15) * 0.18,
            base = Math.sqrt(Math.max(0, 2.75 ** 2 - dx ** 2)),
            height = 2.96 - base;
          box(x + dx, y + base + height / 2, z, 0.18, height, 0.88);
        }
        for (const sign of [-1, 1]) {
          box(x + sign * 2.8, -0.42, z, 0.99, 3.65, 1.44, dark);
          for (let n = 0; n < 5; n++)
            box(x + sign * 2.8, n * 0.49, z, 0.84 - 0.08 * n, 0.47, 1.58 - 0.12 * n, stone);
        }
      }
      for (let n = 0; n < 3; n++) box(x, 3 + n * 0.12, z, 5.61, 0.105, 1.34 - n * 0.14, n === 1 ? metal : trim);
      for (let n = 0; n < 28; n++) box(x - 2.8 + n * 0.2, 3.45, z + 0.47, 0.054, 0.38, 0.09, stone);
      box(x, 3.65, z + 0.47, 5.61, 0.047, 0.11, trim);
      for (let i = -2; i <= 2; i++) {
        box(x + i * 1.12, 3.71, z + 0.47, 0.029, 0.95, 0.04, dark);
        const px = x + i * 1.12;
        put("spire", px, 4.31, z + 0.48, 0.165, 0.16, 0.165, metal);
        box(px, 4.06, z + 0.48, 0.129, 0.022, 0.129, metal);
        lamp(px, 4.16, z + 0.48, 0.071, 0.153);
        if (i % 2 === 0) {
          for (let k = 0; k < 9; k++)
            box(px, 3.01 - k * 0.075, z + 0.69, 0.24 - 0.013 * k, 0.072, 0.13, k % 3 === 0 ? metal : stone);
          put("ring", px, 2.88, z + 0.79, 0.18, 0.18, 0.18, metal);
        }
        lamp(x + i * 1.12, 3.17, z + 0.66, 0.82, 0.019);
      }
    });
  const wheel = section(0.24, 1, () => {
    if (orbit || key === "none" || key === "steampunk" || key === "gothic" || key === "cyberpunk") {
      const size = orbit ? 15 : key === "none" ? 11 : 4.5;
      for (const r of [1, 0.93, 0.71]) put("ring", 0, 0, 0, size * r, size * r, size * r, metal);
      for (let i = 0; i < 60; i++) {
        const a = (i * TAU) / 60;
        put(
          "block",
          Math.cos(a) * size * 0.44,
          Math.sin(a) * size * 0.44,
          0,
          0.08,
          size * (i % 5 ? 0.086 : 0.21),
          0.22,
          stone,
          a - Math.PI / 2,
        );
        if (i % 5 === 0) {
          lamp(Math.cos(a) * size * 0.4, Math.sin(a) * size * 0.4, 0.14, 0.11, 0.11);
          if (key === "gothic")
            put(
              "ring",
              Math.cos(a) * size * 0.22,
              Math.sin(a) * size * 0.22,
              0,
              size * 0.14,
              size * 0.38,
              1,
              metal,
              a - Math.PI / 2,
            );
        }
      }
      if (key === "cyberpunk") {
        box(0, 0.65, 0, 0.085, 1.4, 0.12, metal);
        box(-0.43, 0, 0, 0.96, 0.09, 0.12, metal);
      }
    }
  });
  const landmark = section(0.19, -1, () => {
    if (key === "fantasy" || key === "none" || key === "pulp") {
      for (let i = 0; i < 6; i++) {
        const x = (i % 2 ? 1 : -1) * (4 + i * 0.65),
          y = 5 + rand() * 4;
        put("rock", x, y, -11, 2.9, 1.1, 2.9, stone);
        if (key === "pulp") {
          for (let j = 0; j < 6; j++)
            box(x, y + 0.53 + j * 0.28, -11, 2.7 - j * 0.33, 0.28, 2.7 - j * 0.33, trim);
        } else tower(x, y + 0.16, -11, 0.54, 1.4);
        for (let j = 0; j < 12; j++) {
          const a = rand() - 0.5;
          put(
            "rock",
            x + a * 2,
            y - 0.5 + Math.abs(a) * 0.57,
            -11 + rand(),
            0.35 + rand() * 0.7,
            0.5 + rand() * (1 - Math.abs(a) * 1.6) * 2,
            0.75,
            dark,
            rand() * 0.54,
          );
        }
      }
    }
    if (key === "western" || key === "postapoc") {
      for (const sign of [-1, 1])
        for (let i = 0; i < 6; i++) {
          const x = sign * (4 + i * 2.3),
            h = 3 + rand() * 8;
          for (let j = 0; j < 16; j++)
            box(x, (h * j) / 16, -7, 3.5 - j * 0.112 + rand() * 0.19, h / 16 + 0.04, 3, 0x893c28);
          if (key === "western")
            for (let j = 0; j < 4; j++) box(x + 0.31 * j, h + 1, -7, 0.13, 2, 0.14, dark, j % 2 ? 0.13 : -0.13);
          else {
            box(x, h + 1, -7, 0.086, 5, 0.09, dark, -0.24);
            box(x + 0.45, h + 2.6, -7, 2.4, 0.12, 0.14, dark, -0.24);
          }
        }
    }
    if (key === "horror") {
      for (let i = 0; i < 15; i++) {
        let x = (i % 2 ? 1 : -1) * (4 + rand() * 6),
          y = 0;
        for (let j = 0; j < 13; j++) {
          const a = rand() * 0.72 - 0.36;
          box(x, y, 4, 0.44 - j * 0.031, 0.97, 0.28, dark, a);
          for (let k = 0; k < 3; k++)
            box(
              x + Math.sign(a) * 0.45,
              y + 0.41,
              4,
              0.049,
              1.51,
              0.056,
              dark,
              -Math.sign(a) * (0.6 + rand() * 0.7),
            );
          y += 0.74;
          x -= 0.74 * Math.sin(a);
        }
      }
    }
    if (key === "steampunk") {
      put("orb", 5, 8, -7, 5.3, 1.73, 1.81, 0x86502f);
      for (let i = -3; i <= 3; i++) put("ring", 5 + i * 0.58, 8, -7, 1.8, 1.78, 1.72, metal, 0, 1.56);
      box(5, 6.94, -7, 2, 0.4, 0.45, dark);
      for (let i = -4; i <= 4; i++) lamp(5 + i * 0.21, 6.96, -6.75, 0.14, 0.1);
    }
    if (orbit) {
      for (let i = 0; i < 24; i++) {
        const x = (i % 2 ? 1 : -1) * (2 + rand() * 15),
          y = 5 + rand() * 9;
        box(x, y, -7, 1.36, 0.22, 0.42, dark, -0.19);
        lamp(x - 0.65, y + 0.12, -6.7, 0.3, 0.065);
      }
    }
    if (key === "eastasian" || key === "cozy") {
      for (let i = 0; i < 58; i++) {
        const x = (i % 2 ? 1 : -1) * (2.7 + rand() * 8),
          h = rand() * 9 + 2;
        lamp(x, h, 2, 0.118, 0.18, 0xff6326);
        box(x, h - 0.15, 2, 0.015, 0.13, 0.02, metal);
      }
    }
    if (key === "modern" || key === "superhero" || key === "urbanfantasy") {
      for (let j = 0; j < 12; j++) {
        const x = 4.6 + j * 0.47;
        box(x, 5 + j * 0.19, 2, 0.48, 0.063, 0.5, metal);
        lamp(x, 5 + j * 0.19, 2.3, 0.48, 0.027);
      }
      for (const k of [-1, 1]) box(5.6 + k * 0.4, 9, 0, 0.081, 8, 0.08, trim, k * 0.1);
      for (let j = 0; j < 12; j++) box(5.6, 5.4 + j * 0.61, 0, 1.5 - j * 0.114, 0.043, 0.05, metal);
      lamp(5.6, 13, 0, 0.18, 0.17, 0xff5361);
    }
    if (key === "gothic") {
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        for (let k = 0; k < 7; k++)
          lamp(
            -5.2 + Math.cos(a + k * 0.05) * 1.18,
            6.4 + Math.sin(a + k * 0.05) * 1.18,
            2.73,
            0.052,
            0.115,
            0xff4421,
          );
      }
    }
  });
  const train = urban || key === "western" || orbit;
  const vessel = section(0.3, -1, () => {
    if (train) {
      for (let i = 0; i < 5; i++) {
        box(i * 2.25, 0.33, 0, 2.18, 0.65, 0.63, 0x433642);
        for (let j = -3; j <= 3; j++) lamp(i * 2.25 + j * 0.28, 0.39, 0.33, 0.215, 0.24);
        lamp(i * 2.25, 0.11, 0.34, 2.1, 0.028, 0xff5555);
      }
    } else {
      for (let j = 0; j < 4; j++) box(0, 0.06 * j, 0, 1.45 + j * 0.18, 0.065, 0.56, j === 3 ? metal : dark);
      box(0, 0.36, 0, 0.95, 0.35, 0.46, stone);
      for (let j = -2; j <= 2; j++) lamp(j * 0.18, 0.36, 0.241, 0.125, 0.22);
      if (key === "pirate" || key === "none") {
        box(0, 1, 0, 0.034, 2, 0.035, metal);
        for (let i = 0; i < 3; i++) {
          const w = 1.05 - 0.17 * i,
            y = 0.74 + i * 0.43;
          put("canvas", -0.06, y, 0, w, 0.405, 1, 0xffdb9c, -0.09);
          box(-0.06, y + 0.21, 0.04, w + 0.05, 0.022, 0.024, dark, -0.09);
          for (let j = 0; j < 3; j++) box(-0.06 + j * 0.122, y, 0.145, 0.009, 0.38, 0.01, trim, -0.09);
        }
        for (const side of [-1, 1]) {
          box(side * 0.448, 1.02, -0.03, 0.014, 1.93, 0.02, dark, side * 0.48);
          box(side * 0.85, 0.24, 0, 0.55, 0.07, 0.19, dark, side * 0.31);
        }
        box(0.19, 1.97, 0, 0.38, 0.107, 0.02, 0x9d2022, 0.19);
      }
    }
  });
  function animate(t: number, build: number, fall: number, split: boolean) {
    for (const { node, delay, side } of sections) {
      const collapse =
        split && side > 0 ? 0 : smooth(0.16 + Math.abs(side) * 0.11, 0.76 + Math.abs(side) * 0.11, fall);
      const rise = smooth(delay, delay + 0.38, build);
      node.position.y = -15 * (1 - rise) ** 2 - 18 * collapse ** 2;
      node.rotation.z = (side || 1) * collapse * 0.32;
      node.visible = rise > 0.025 && collapse < 0.99;
      node.position.x = -side * collapse * 2;
    }
    if (key === "steampunk" || orbit || key === "eastasian" || key === "cozy") {
      landmark.position.y += Math.sin(t * 0.44) * 0.38;
      landmark.position.x += Math.sin(t * 0.24) * (orbit ? 3.5 : 1.3);
    }
    wheel.position.add(
      new T.Vector3(key === "none" ? -10 : -5.2, key === "none" ? 9 : 6.4, key === "none" ? -17 : 2.6),
    );
    wheel.rotation.set(
      orbit || key === "none" ? 1.18 : 0,
      0.08,
      key === "none" ? 0.43 : key === "cyberpunk" ? 0 : t * 0.036,
    );
    vessel.position.x += train ? 12 - ((t * 3.2) % 34) : Math.sin(t * 0.19) * 2.7;
    vessel.position.y += (train ? 3.36 : 0.61) + Math.sin(t * 1.6) * 0.045;
    vessel.position.z = train ? 4.47 : 6.8;
    vessel.scale.setScalar(key === "pirate" ? 1.78 : train ? 1 : 0.85);
  }
  return {
    group,
    animate,
    dispose() {
      group.traverse((o) => {
        if (o instanceof T.InstancedMesh) o.dispose();
      });
      Object.values(shapes).forEach((g) => g.dispose());
      surface.dispose();
      mat.dispose();
      lit.dispose();
      lantern.dispose();
      haloMap.dispose();
    },
  };
}
