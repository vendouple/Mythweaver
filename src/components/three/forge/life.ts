import * as THREE from "three/webgpu";
import { Fn, abs, cos, float, fract, instancedBufferAttribute, mix, positionGeometry, sign, sin, smoothstep, texture, uniform, uv, varying, vec2, vec3, vec4 } from "three/tsl";
import type { ThemeKey } from "../themeVisuals";
import { cloth, Kit, lamp, metal, paint, type Paint } from "./kit";
import { X, Y, Z, type Studio } from "./studio";
import { detailTexture, KIND, landMaterial } from "./surfaces";
import { seeded, TAU } from "./util";

type N = any;

/* What flies over each genre ------------------------------------------------------------------- */
type Wings = { count: number; color: string; size?: number; beat?: number; low?: number; wide?: number };
type Craft = { build: (k: Kit) => void; count: number; size: number; pace: number; low: number; wide: number };

const dark = paint("#2b2f38", 0.5), pale = paint("#e6eaf0", 0.45), white = paint("#f2f4f6", 0.5), steel = metal("#9aa6b4", 0.35), brass = metal("#d99a46", 0.3), rope = paint("#5a4632");
const glow = (color: string, power = 4) => lamp(color, power);

/** Long and quiet, with engines that burn. */
const shuttle = (hull: Paint, light: string) => (k: Kit) => {
  k.drum(0.16, 1.1, 0, 0, 0, hull, 0.35, 8, { rx: Math.PI / 2 }).box(1.05, 0.05, 0.42, 0, 0, 0.05, hull).box(0.05, 0.3, 0.34, 0, 0.02, 0, hull);
  for (const e of [-1, 1]) k.box(0.05, 0.08, 0.6, e * 0.52, -0.02, 0, hull).ball(0.075, e * 0.3, 0.02, -0.12, glow(light, 6), 1, 1);
};
const car = (body: string, light: string) => (k: Kit) => {
  k.box(0.34, 0.12, 0.8, 0, 0, 0, paint(body, 0.3, 0.5)).box(0.26, 0.1, 0.4, 0, 0.12, -0.04, dark);
  k.box(0.3, 0.05, 0.03, 0, 0.04, 0.41, glow("#dff4ff", 6)).box(0.3, 0.05, 0.03, 0, 0.04, -0.41, glow("#ff3048", 5)).box(0.2, 0.02, 0.6, 0, -0.03, 0, glow(light, 4));
};
const airship = (skin: Paint, trim: Paint, light: string) => (k: Kit) => {
  k.lathe([[0, -1.1], [0.2, -0.95], [0.37, -0.5], [0.42, 0], [0.37, 0.5], [0.2, 0.95], [0, 1.15]], 0, 0, 0, skin, 14);
  for (const y of [-0.5, 0, 0.5]) k.ring(y ? 0.38 : 0.43, 0.018, 0, y, 0, trim, { rx: Math.PI / 2 });
  k.box(0.2, 0.5, 0.16, 0, -0.25, 0.52, rope).box(0.21, 0.06, 0.17, 0, 0.0, 0.53, glow(light, 4));
  for (const e of [-1, 1]) k.box(0.03, 0.34, 0.4, e * 0.3, -1.05, 0, trim).spin([e * 0.24, -0.34, 0.5], [0, 1, 0], 11, () => k.box(0.3, 0.02, 0.05, e * 0.24, -0.34, 0.5, trim));
};
const plane = (body: Paint, wing: Paint, decks: number) => (k: Kit) => {
  k.drum(0.12, 1.2, 0, 0, -0.6, body, 0.45, 10, { rx: Math.PI / 2 }).box(0.5, 0.03, 0.18, 0, 0.02, -0.5, wing).box(0.03, 0.26, 0.2, 0, 0.04, -0.5, wing);
  for (let i = 0; i < decks; i++) k.box(1.5, 0.03, 0.3, 0, i * 0.3 - (decks > 1 ? 0.1 : 0), 0.18, wing);
  k.spin([0, 0, 0.66], [0, 0, 1], 24, () => k.box(0.5, 0.05, 0.02, 0, 0, 0.66, dark));
};
const balloon = (a: string, b: string) => (k: Kit) => {
  k.lathe([[0.1, 0], [0.34, 0.34], [0.46, 0.72], [0.4, 1.05], [0.2, 1.26], [0, 1.32]], 0, 0.3, 0, paint(a, 0.8), 14).ring(0.45, 0.035, 0, 1.0, 0, paint(b, 0.8), { rx: Math.PI / 2 });
  k.box(0.18, 0.14, 0.18, 0, 0, 0, rope).ball(0.05, 0, 0.27, 0, glow("#ffb04a", 5), 1, 1);
};
const lantern = (k: Kit) => { k.drum(0.2, 0.42, 0, 0, 0, glow("#ff9a4a", 2.2), 1.15, 8).drum(0.23, 0.03, 0, 0.42, 0, cloth("#a83a28"), 1, 8); };

const LIFE: Record<ThemeKey, { wings?: Wings; craft?: Craft; smoke?: string }> = {
  none: { wings: { count: 7, color: "#dfe6f5" }, craft: { build: balloon("#c8483c", "#ffd27a"), count: 2, size: 0.2, pace: 0.02, low: 1.3, wide: 2.6 }, smoke: "#cdd6e8" },
  fantasy: { wings: { count: 9, color: "#fbf6ea" }, smoke: "#e9e2da" },
  scifi: { craft: { build: shuttle(white, "#58e6ff"), count: 5, size: 0.17, pace: 0.11, low: 0.9, wide: 3.1 } },
  horror: { wings: { count: 14, color: "#15161a", size: 0.8, beat: 2.1, low: 0.75, wide: 1.3 }, smoke: "#5b665f" },
  noir: { wings: { count: 6, color: "#aab4c6", size: 0.8 }, craft: { build: airship(paint("#59616e", 0.7), steel, "#ffc071"), count: 1, size: 0.34, pace: 0.025, low: 1.7, wide: 2.6 }, smoke: "#7a8294" },
  modern: { wings: { count: 8, color: "#ffffff", size: 0.85 }, craft: { build: plane(white, pale, 1), count: 1, size: 0.2, pace: 0.07, low: 2, wide: 3.6 } },
  western: { wings: { count: 5, color: "#33241d", size: 1.5, beat: 0.3, low: 1.5, wide: 1.5 }, smoke: "#e8d6c2" },
  postapoc: { wings: { count: 8, color: "#1f1a18", beat: 1.3, wide: 1.5 }, smoke: "#4a3d34" },
  cyberpunk: { craft: { build: car("#2b2547", "#ff3d9a"), count: 12, size: 0.17, pace: 0.16, low: 0.62, wide: 2.3 }, smoke: "#5b3d73" },
  spaceopera: { craft: { build: shuttle(paint("#ead9c6", 0.4, 0.3), "#ff9a4a"), count: 5, size: 0.2, pace: 0.09, low: 1.1, wide: 3 } },
  gothic: { wings: { count: 13, color: "#1b151f", size: 0.8, beat: 2, low: 0.9, wide: 1.2 }, smoke: "#6b5f70" },
  urbanfantasy: { wings: { count: 8, color: "#10161f", beat: 1.2 }, smoke: "#7fb7c4" },
  steampunk: { craft: { build: airship(paint("#b98a5a", 0.75), brass, "#ffcf7a"), count: 4, size: 0.27, pace: 0.032, low: 1.15, wide: 2.7 }, smoke: "#d8c2a4" },
  pirate: { wings: { count: 12, color: "#ffffff", beat: 0.7, low: 0.55, wide: 1.7 } },
  eastasian: { wings: { count: 6, color: "#fffafa", size: 1.35, beat: 0.45 }, craft: { build: lantern, count: 9, size: 0.12, pace: 0.014, low: 0.8, wide: 2.2 }, smoke: "#efe2e2" },
  superhero: { wings: { count: 6, color: "#ffffff" }, craft: { build: plane(paint("#c8322c", 0.35, 0.3), white, 1), count: 2, size: 0.18, pace: 0.12, low: 1.5, wide: 3 } },
  pulp: { wings: { count: 8, color: "#f2e2c0" }, craft: { build: plane(paint("#d9a23c", 0.5), paint("#a8412c", 0.7), 2), count: 2, size: 0.19, pace: 0.13, low: 1.2, wide: 2.8 }, smoke: "#e8dcc0" },
  cozy: { wings: { count: 8, color: "#fdf6ea", size: 0.75, beat: 1.5, low: 0.6 }, craft: { build: balloon("#e8806a", "#fff0d0"), count: 2, size: 0.22, pace: 0.018, low: 1.2, wide: 2.5 }, smoke: "#f4ece2" },
};

/** Two wings and a tail, bent in the middle so they can beat. */
function bird() {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([
    0, 0, 0.28, 0, 0, -0.16, 0.26, 0.02, 0.06, 0.56, 0, -0.14, 0.24, 0.02, -0.1,
    -0.26, 0.02, 0.06, -0.56, 0, -0.14, -0.24, 0.02, -0.1, 0.09, 0, -0.38, -0.09, 0, -0.38,
  ], 3));
  g.setIndex([0, 2, 1, 1, 2, 4, 2, 3, 4, 0, 1, 5, 1, 7, 5, 5, 7, 6, 1, 8, 9]);
  g.computeVertexNormals();
  return g;
}

/**
 * Everything that moves over a finished country: birds or ships of its own
 * genre going about their business, and smoke from its houses. `whole` is the
 * settled land.
 */
export function populate(studio: Studio, theme: ThemeKey, seed: number, whole: THREE.BufferGeometry, summit: number) {
  const { d, scene, keep, small } = studio, rand = seeded(seed + 401), { wings, craft, smoke } = LIFE[theme];
  const tilt = new THREE.Quaternion(), add = <T extends THREE.Object3D>(object: T) => (scene.add(object), object);
  let fly = (_clock: number) => {};

  const busy = uniform(0);
  if (wings) {
    const count = Math.max(3, Math.round(wings.count * (small ? 0.6 : 1.7))), beat = wings.beat ?? 1;
    // Birds keep to a few loose companies, each circling its own part of the country. Where a bird is follows from the time.
    const ring: number[] = [], self: number[] = [];
    for (let i = 0; i < count; i++) {
      const pack = i % 3;
      ring.push(pack * 2.1 + rand() * 0.5 + (i / count) * 0.5, (wings.wide ?? 1.8) * (0.55 + pack * 0.42) + rand() * 0.3, summit * 0.4 + (wings.low ?? 1) + pack * 0.24 + rand() * 0.22, (0.16 - pack * 0.03) * (pack === 1 ? -1 : 1));
      self.push(0.105 * (wings.size ?? 1) * (0.8 + rand() * 0.45), rand(), pack * 2, pack === 0 || i % 2 ? 0 : 0.3);
    }
    const [path, own]: N[] = [ring, self].map((list) => instancedBufferAttribute(new THREE.InstancedBufferAttribute(new Float32Array(list), 4) as N, "vec4"));
    const material = keep(new THREE.MeshStandardNodeMaterial({ color: wings.color, roughness: 0.9, side: THREE.DoubleSide }));
    material.positionNode = Fn(() => {
      // A few strong beats, then a glide.
      const time: N = d.time.mul(beat).add(own.y.mul(20)), effort: N = smoothstep(-0.2, 0.5, sin(time.mul(1.1))), wave: N = sin(time.mul(13)).mul(effort).mul(0.55).add(0.12);
      const p: N = positionGeometry, span: N = abs(p.x), side: N = sign(path.w);
      const x: N = p.x.mul(cos(wave.mul(0.8))), y: N = p.y.add(span.mul(wave)).add(smoothstep(0.24, 0.56, span).mul(cos(time.mul(13)).mul(effort).mul(0.1)));
      // It leans into the turn and looks where it is going.
      const bank = 0.35, bx: N = x.mul(Math.cos(bank)).add(y.mul(side).mul(Math.sin(bank))), by: N = y.mul(Math.cos(bank)).sub(x.mul(side).mul(Math.sin(bank)));
      const angle: N = path.x.add(d.time.mul(path.w)), yaw: N = angle.add(side.mul(Math.PI / 2)), wide: N = path.y.mul(sin(d.time.mul(0.21).add(own.z)).mul(0.16).add(1));
      const body: N = (vec3 as N)(bx.mul(cos(yaw)).add(p.z.mul(sin(yaw))), by, p.z.mul(cos(yaw)).sub(bx.mul(sin(yaw)))).mul(own.x).mul(smoothstep(own.w, own.w.add(0.2), busy.add(0.21)));
      return body.add((vec3 as N)(sin(angle).mul(wide), path.z.add(sin(d.time.mul(0.6).add(own.y.mul(9))).mul(0.05)), cos(angle).mul(wide).mul(0.8)));
    })();
    const mesh = add(new THREE.Mesh(keep(bird()), material) as N);
    mesh.count = count;
    mesh.frustumCulled = false;
  }

  if (craft) {
    const k = new Kit(seeded(seed + 9), seed);
    k.at(0, 0, () => craft.build(k), { y: 0 });
    const geometry = keep(k.build()), material = keep(landMaterial(d)), count = Math.max(1, Math.round(craft.count * (small ? 0.5 : 1)));
    const upright = craft.build === lantern || craft.pace < 0.022, lying = theme === "steampunk" || theme === "noir";
    const fleet = Array.from({ length: count }, (_, i) => {
      const mesh = add(new THREE.Mesh(geometry, material));
      mesh.userData.grow = 1;
      mesh.frustumCulled = false;
      const lane = i % 3;
      return { mesh, a: (i / count) * TAU + rand() * 0.8, r: craft.wide * (0.62 + lane * 0.26 + rand() * 0.12), h: craft.low + lane * 0.26 + rand() * 0.16, v: craft.pace * (lane === 1 ? -1 : 1) * (0.85 + rand() * 0.3), s: craft.size * (0.85 + rand() * 0.3) * 4.4, salt: rand() };
    });
    fly = (clock) => {
      for (const c of fleet) {
        const a = c.a + clock * c.v, dir = Math.sign(c.v);
        c.mesh.position.set(Math.sin(a) * c.r, c.h + Math.sin(clock * 0.5 + c.salt * 9) * 0.035, Math.cos(a) * c.r * 0.85);
        c.mesh.quaternion.setFromAxisAngle(Y, a + dir * Math.PI / 2);
        if (!upright) c.mesh.quaternion.multiply(tilt.setFromAxisAngle(Z, -dir * Math.min(0.3, craft.pace * 2)));
        if (lying) c.mesh.quaternion.multiply(tilt.setFromAxisAngle(X, Math.PI / 2));
        c.mesh.scale.setScalar(c.s);
      }
    };
  }

  if (smoke) {
    /* Every lit window has a point it grew from. Some of those houses have a fire going. */
    const surf = whole.attributes.surf, root = whole.attributes.root, fires: THREE.Vector3[] = [], most = small ? 9 : 22, puffs = 7;
    for (let i = 0, step = 29; i < surf.count && fires.length < 400; i += step) {
      if (Math.abs(surf.getW(i) - KIND.lamp) > 0.1) continue;
      const x = root.getX(i), y = root.getY(i), z = root.getZ(i);
      if (!fires.some((f) => Math.hypot(f.x - x, f.z - z) < 0.24)) fires.push(new THREE.Vector3(x, y, z));
    }
    const lit = fires.sort((p, q) => fractOf(p.x * 91.7 + p.z * 47.3) - fractOf(q.x * 91.7 + q.z * 47.3)).slice(0, most);
    if (lit.length) {
      const seeds = new Float32Array(lit.length * puffs * 4);
      lit.forEach((f, i) => { for (let j = 0; j < puffs; j++) seeds.set([f.x, f.y + 0.05, f.z, i * 0.37 + j / puffs], (i * puffs + j) * 4); });
      const s: N = instancedBufferAttribute(new THREE.InstancedBufferAttribute(seeds, 4) as N, "vec4");
      const age: N = fract(d.time.mul(0.085).add(s.w)), drift: N = age.mul(age).mul(d.wind.mul(0.32).add(0.06));
      const material = keep(new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false }));
      material.positionNode = s.xyz.add((vec3 as N)(drift.add(sin(age.mul(9).add(s.w.mul(20))).mul(0.018).mul(age)), age.mul(0.42).mul(float(1.25).sub(d.wind.mul(0.13)).max(0.4)), drift.mul(-0.2)));
      material.scaleNode = age.mul(0.17).add(0.03);
      const map: N = texture(detailTexture(), uv().mul(0.3).add(vec2(s.w, age.mul(0.12)))).r;
      const fade: N = varying(smoothstep(0, 0.1, age).mul(age.oneMinus().pow(1.4)));
      const color = new THREE.Color(smoke);
      const light: N = (mix(d.horizon, d.sunColor, 0.4) as N).mul(vec3(color.r, color.g, color.b)).mul(1.15);
      material.colorNode = vec4(light, smoothstep(0.5, 0.12, uv().sub(0.5).length()).mul(map.mul(1.5).min(1)).mul(fade).mul(0.42));
      const sprite = add(new THREE.Sprite(material as N));
      sprite.count = lit.length * puffs;
      sprite.frustumCulled = false;
      sprite.renderOrder = 3;
    }
  }
  /** `stir` brings out every bird there is. */
  return (clock: number, stir: number) => {
    busy.value = stir;
    fly(clock);
  };
}
const fractOf = (x: number) => { const s = Math.sin(x) * 43758.5; return s - Math.floor(s); };
