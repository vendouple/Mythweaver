import * as THREE from "three/webgpu";
import {
  builtinAOContext, fog, mrt, normalViewGeometry, normalWorldGeometry, packNormalToRGB, pass, sample, screenUV, smoothstep,
  unpackRGBToNormal, vec3, vec4,
} from "three/tsl";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { ssao } from "three/addons/tsl/display/SSAONode.js";
import { playSfx } from "@/lib/client/sfx";
import type { ThemeKey } from "../themeVisuals";
import type { Air } from "./genres";
import { createDials, createSparks, hazeFactor, hexField, skyNode, type Dials } from "./surfaces";
import type { Hit } from "./throw";
import { clamp01, TAU } from "./util";

type N = any;

/** What a screen asks of the world this frame. Everything runs 0 to 1. */
export type FateFrame = {
  /** Nothing built at 0, finished world at 1. */
  forge: number;
  /** Heroes at the table; each wakes one plot of land in the lobby. */
  seated?: number;
  /** Moves the world aside to leave room for text. */
  aside?: number;
  pulse?: number;
  seat?: string;
  /** The clock jumped, so skip easing and one-off effects. */
  snap?: boolean;
  /* How it ended. */
  fall?: number;
  divided?: boolean;
  dawn?: number;
  escape?: number;
  frost?: number;
  rift?: number;
};
export type Mode = "lobby" | "menu" | "weave" | "ending";
export type Stage = {
  /** `show` false advances everything without drawing it. */
  draw(t: number, dt: number, frame: FateFrame, show?: boolean): void;
  /** True once the last piece of a new world is in place. */
  readonly finished?: boolean;
  dispose(): void;
};
/** Fired when the menu's die comes to rest. */
export type Landing = { value: number; theme: ThemeKey };

/** Width of a table tile, side to side. A plot of land is exactly one tile. */
export const TILE = 0.92;
export const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
export const yieldFrame = () => new Promise((r) => setTimeout(r));

type Mood = { sky: string; horizon: string; sun: string };
/** Colours the shared sky and light, optionally part of the way towards another mood. */
export function setAir(d: Dials, from: Air, to?: Mood, k = 0) {
  const blend = (a: string, b?: string) => {
    const color = new THREE.Color(a);
    return b ? color.lerp(new THREE.Color(b), k) : color;
  };
  d.sky.value.copy(blend(from.sky, to?.sky));
  d.horizon.value.copy(blend(from.horizon, to?.horizon));
  d.sunColor.value.copy(blend(from.sun, to?.sun));
  d.stone.value.set(from.stone);
  d.accent.value.set(from.accent);
  d.stars.value = from.stars * (1 - k);
  d.haze.value = from.haze;
}

/** Reflections taken from the scene's own sky, with soft panels for the metal to catch. */
export function skyLight(renderer: THREE.WebGPURenderer, d: Dials, air: Air) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new THREE.Scene();
  room.backgroundNode = skyNode(d, normalWorldGeometry.normalize());
  const panel = new THREE.MeshBasicMaterial({ color: new THREE.Color(air.sun).multiplyScalar(9), side: THREE.DoubleSide });
  const quad = new THREE.PlaneGeometry(1, 1);
  for (const [x, y, z, w, h] of [[-6, 6, 5, 6, 3], [7, 3, -4, 2, 6], [0, 9, 0, 5, 5]]) {
    const light = new THREE.Mesh(quad, panel);
    light.position.set(x, y, z);
    light.scale.set(w, h, 1);
    light.lookAt(0, 0, 0);
    room.add(light);
  }
  const target = pmrem.fromScene(room, 0.03);
  pmrem.dispose();
  panel.dispose();
  quad.dispose();
  return target;
}

/** Clouds like cotton on a model table, circling `r` from the middle at height `h`. */
export type Puff = { a: number; r: number; h: number; s: number; dx: number; dy: number; dz: number; v: number };

/**
 * Everything the big scenes share: renderer, sky, lights, stone table, sparks,
 * the finished picture, and the quality control that keeps it smooth.
 */
export async function openStudio(mount: HTMLElement, air: Air, o: {
  fov: number; reach: number; flat: number; reduced: boolean; audible: () => boolean;
}, signal: AbortSignal) {
  const forceWebGL = new URLSearchParams(location.search).get("webgl") === "1";
  const renderer = new THREE.WebGPURenderer({ antialias: false, forceWebGL, powerPreference: "high-performance" });
  await renderer.init();
  if (signal.aborted) return void renderer.dispose();
  const modern = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend === true;
  const small = Math.min(mount.clientWidth, mount.clientHeight) < 560;
  const rich = modern && !small;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const d = createDials();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(o.fov, 1, 0.12, 90);
  const trash: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(thing: T) => (trash.push(thing), thing);

  /* Sky, light and air --------------------------------------------------------------- */
  scene.backgroundNode = skyNode(d, normalWorldGeometry.normalize());
  scene.fogNode = (fog as N)(d.horizon, hazeFactor(d));
  const key = new THREE.DirectionalLight("#fff", 4);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(rich ? 2048 : 1024);
  Object.assign(key.shadow.camera, { left: -o.reach, right: o.reach, top: o.reach, bottom: -o.reach, near: 1, far: 20 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.012;
  key.shadow.radius = 2.4;
  const rim = new THREE.DirectionalLight(air.accent, 1.6);
  rim.position.set(5, 3.4, -6);
  const fill = new THREE.HemisphereLight("#fff", "#444", 1);
  const heart = new THREE.PointLight("#ffb45a", 0, 9, 1.8);
  scene.add(key, key.target, rim, fill, heart);

  /* The table ------------------------------------------------------------------------ */
  const table = hexField(d, TILE, small ? 18 : 27, o.flat);
  keep(table.geometry);
  keep(table.material as THREE.Material);
  // Drawn after the die, near tiles first, so hidden stone is never shaded.
  table.renderOrder = 1;
  scene.add(table);

  const sparks = createSparks(d, small ? 220 : 640);
  trash.push(sparks);
  scene.add(sparks.object);
  setAir(d, air);
  scene.environment = keep(skyLight(renderer, d, air)).texture;

  /* Image ------------------------------------------------------------------------------ */
  const pipeline = new THREE.RenderPipeline(renderer);
  const colour = pass(scene, camera, { samples: 4 });
  if (rich) {
    // The shading is worked out at half size, so the shapes feeding it can be too.
    const pre = pass(scene, camera, { type: THREE.UnsignedByteType, samples: 0 });
    pre.setResolutionScale(0.5);
    pre.transparent = false;
    pre.setMRT(mrt({ output: packNormalToRGB(normalViewGeometry) }));
    const facing = (sample as N)((at: N) => unpackRGBToNormal((pre.getTextureNode() as N).sample(at)));
    const ambient = ssao(pre.getTextureNode("depth") as N, facing, camera);
    ambient.radius.value = 0.22;
    ambient.intensity.value = 1.9;
    colour.contextNode = builtinAOContext((ambient.getTextureNode() as N).sample(screenUV).r);
    trash.push(pre, ambient);
  }
  const halo = bloom(colour.getTextureNode() as N, 0.42, 0.62, 0.95);
  const image: N = (colour as N).add(halo);
  const corner: N = (screenUV as N).sub(0.5).length();
  pipeline.outputNode = (vec4 as N)(image.rgb.mul((smoothstep as N)(0.95, 0.35, corner).mul(0.35).add(0.65)), 1);
  trash.push(colour, halo, pipeline);

  /* Size and quality --------------------------------------------------------------------- */
  let density = Math.min(devicePixelRatio, rich ? 1.5 : 1.25);
  const view = { wide: 1, tall: 1 };
  let onResize = () => {};
  const fit = () => {
    view.wide = Math.max(1, mount.clientWidth);
    view.tall = Math.max(1, mount.clientHeight);
    // Beyond full HD the extra pixels cost more than they show.
    density = Math.min(density, Math.max(0.7, Math.sqrt(2.1e6 / (view.wide * view.tall))));
    renderer.setPixelRatio(density);
    renderer.setSize(view.wide, view.tall, false);
    camera.aspect = view.wide / view.tall;
  };
  fit();
  mount.appendChild(renderer.domElement);
  mount.dataset.backend = modern ? "webgpu" : "webgl2";
  const watcher = new ResizeObserver(() => { fit(); onResize(); });
  watcher.observe(mount);
  /** Frame times, used to trade resolution for smoothness on slower machines. */
  const times: number[] = [];
  let warm = 0, still = 0, tried: { density: number; ms: number } | undefined, tuned = false;
  const tune = (dt: number) => {
    // Long gaps are a hidden tab, not a slow machine, and the first seconds go into loading.
    if (tuned || dt <= 0 || dt > 0.09 || (warm += dt) < 3) return;
    if (times.push(dt * 1000) < 60) return;
    const ms = times.sort((a, b) => a - b)[30];
    times.length = 0;
    mount.dataset.frame = ms.toFixed(1);
    if (tried && ms > tried.ms * 0.93) {
      // Fewer pixels did not help, so something else sets the pace. Take the detail back.
      density = tried.density;
      tuned = true;
      fit();
    } else if (ms > 21 && density > 0.7) {
      tried = { density, ms };
      density = Math.max(0.7, density * (ms > 32 ? 0.75 : 0.87));
      fit();
    } else tried = undefined;
  };

  /* Impacts ---------------------------------------------------------------------------------- */
  const say = (name: Parameters<typeof playSfx>[0], gain: number) => { if (!o.reduced && o.audible()) playSfx(name, gain, signal); };
  let slot = 0;
  const ripple = (x: number, z: number, power: number) => (d.ripples.array![slot++ % 6] as unknown as THREE.Vector4).set(x, z, d.time.value, power);
  const amber = new THREE.Color(), dust = new THREE.Color();
  const shake = { now: 0 };
  /** Sparks, dust, a wave through the tiles and a knock, as hard as the blow. */
  const strike = (hit: Pick<Hit, "kind" | "power" | "p">, n: number) => {
    const force = clamp01(hit.power / 42);
    if (hit.kind === "table" && force > 0.06) {
      ripple(hit.p.x, hit.p.z, force * 1.25);
      sparks.emit(hit.p, Math.round(4 + force * 26), { color: amber.set(air.accent), speed: 1.2 + force * 3.4, up: 1.4, life: 0.5 + force * 0.4 }, d.time.value);
      sparks.emit(hit.p, Math.round(force * 12), { color: dust.set(air.stone).multiplyScalar(0.35), speed: 1.4, up: 0.5, life: 1.1, sink: 0.1, spread: 0.3 }, d.time.value);
    }
    shake.now = Math.max(shake.now, force * 0.06);
    if (force > 0.4) say(n % 2 ? "d20-strike-02" : "d20-strike-01", 0.35 + force * 0.6);
    else if (force > 0.06) say((["d20-edge-01", "d20-edge-02", "d20-edge-03"] as const)[n % 3], 0.2 + force);
  };

  /* Clouds ------------------------------------------------------------------------------------- */
  const makeClouds = (puffs: Puff[]) => {
    const material = keep(new THREE.MeshStandardNodeMaterial({ color: air.cloud, roughness: 1 }));
    material.emissiveNode = (vec3 as N)(...new THREE.Color(air.cloud).toArray()).mul(0.09);
    const mesh = new THREE.InstancedMesh(keep(new THREE.IcosahedronGeometry(1, 3)), material, puffs.length);
    trash.push(mesh);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    const turn = new THREE.Quaternion(), at = new THREE.Vector3(), size = new THREE.Vector3(), m = new THREE.Matrix4();
    return (clock: number, amount: number, base: number, thin?: (x: number, z: number) => number) => {
      mesh.visible = amount > 0.02;
      if (!mesh.visible) return;
      puffs.forEach((p, i) => {
        const angle = p.a + clock * p.v;
        turn.setFromAxisAngle(Y, -angle);
        const x = Math.cos(angle) * p.r, z = Math.sin(angle) * p.r, whole = amount * (thin?.(x, z) ?? 1);
        at.set(p.dz, p.dy, p.dx).multiplyScalar(whole).applyQuaternion(turn);
        at.x += x;
        at.z += z;
        at.y += base + p.h + Math.sin(clock * 0.4 + p.a * 3) * 0.03;
        const s = p.s * whole;
        m.compose(at, turn, size.set(s, s * 0.78, s));
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
  };

  return {
    renderer, scene, camera, d, key, rim, fill, heart, table, sparks, trash, keep, view, small, say, ripple, strike, shake, makeClouds,
    onResize: (then: () => void) => { onResize = then; },
    render(dt: number) {
      tune(dt);
      if (!o.reduced) return void pipeline.render();
      // The passes run once per browser frame. A still picture is drawn only once, so it waits for a frame of its own.
      cancelAnimationFrame(still);
      still = requestAnimationFrame(() => pipeline.render());
    },
    /** Slides the picture, not the camera, so the world keeps its perspective. */
    slide(x: number, y: number) {
      camera.setViewOffset(view.wide, view.tall, -x * view.wide, -y * view.tall, view.wide, view.tall);
      camera.updateProjectionMatrix();
    },
    dispose() {
      cancelAnimationFrame(still);
      watcher.disconnect();
      for (const thing of trash) thing.dispose();
      table.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      delete mount.dataset.backend;
      delete mount.dataset.frame;
    },
  };
}
export type Studio = NonNullable<Awaited<ReturnType<typeof openStudio>>>;

/** One bank of cloud every `a`, each a row of soft balls. */
export function cloudBanks(count: number, chance: () => number, r: (i: number) => number, h: (i: number) => number, scale = 1): Puff[] {
  const puffs: Puff[] = [];
  for (let c = 0; c < count; c++) {
    const a = (c / count) * TAU + chance() * 0.5, far = r(c), high = h(c), v = 0.05 + chance() * 0.05;
    for (let i = 0; i < 7; i++) puffs.push({
      a, r: far, h: high, v: v * Math.min(1, 1.6 / far), s: (0.035 + 0.066 * Math.sin(((i + 0.7) / 7.4) * Math.PI) * (0.7 + chance() * 0.5)) * scale,
      dx: (i - 3) * 0.06 * scale, dy: chance() * 0.035 * scale, dz: (chance() - 0.5) * 0.07 * scale,
    });
  }
  return puffs;
}
