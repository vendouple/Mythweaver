import * as THREE from "three/webgpu";
import type { ThemeKey } from "../themeVisuals";
import { dieGeometry, faceOfValue, gridFor, numeralTexture } from "./dieBody";
import { airOf } from "./genres";
import type { HandDie, Lettering } from "./hand";
import { solid } from "./solids";
import { setAir, skyLight } from "./studio";
import { createDials, createSparks, dieMaterial, fadeBelow, hexField } from "./surfaces";
import { toss, warmPhysics, type Hit } from "./throw";
import { clamp01, mix, smooth } from "./util";

/** A hexagon of the world's own table, floating over the game, with dice thrown onto it. */
export type TrayOptions = {
  theme: ThemeKey;
  sides: number;
  dice: HandDie[];
  /** Rolls that do not count, such as the lower die of an advantage pair. */
  idle: number[];
  /** Stone and numeral colours of the dice. */
  stone: string;
  metal: string;
  glow: string;
  critical: "high" | "low" | null;
  small: boolean;
  reduced: boolean;
  onHit?: (hit: Hit, n: number) => void;
};
export type Tray = {
  /** When the last die stops moving. */
  seconds: number;
  draw(t: number): void;
  dispose(): void;
};

/** Loads physics ahead of the first roll. */
export const warm = () => warmPhysics().then(() => undefined);

const GOLD = new THREE.Color("#ffcf6a"), BLOOD = new THREE.Color("#ff3a22");

export async function createTray(mount: HTMLElement, o: TrayOptions, signal: AbortSignal): Promise<Tray | undefined> {
  const forceWebGL = !!mount.closest("[data-debug-webgl]") || new URLSearchParams(location.search).get("webgl") === "1";
  const count = o.dice.length;
  const arena = [2.1, 2.3, 2.6, 2.9, 3.3][count - 1] ?? 3.3;
  // The throw is worked out while the graphics start.
  const throwing = toss({ sides: o.sides, values: o.dice.map((die) => die.value), arena });
  throwing.catch(() => undefined);
  const renderer = new THREE.WebGPURenderer({ antialias: true, alpha: true, forceWebGL });
  const trash: { dispose(): void }[] = [renderer];
  const keep = <T extends { dispose(): void }>(thing: T) => (trash.push(thing), thing);
  const dispose = () => {
    watcher?.disconnect();
    // Free everything else before the renderer that owns it.
    for (const thing of trash.reverse()) thing.dispose();
    trash.length = 0;
    renderer.domElement.remove();
  };
  let watcher: ResizeObserver | undefined;
  try {
    await renderer.init();
    if (signal.aborted) return void dispose();
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setClearColor(0x000000, 0);

    const air = airOf(o.theme), d = createDials();
    setAir(d, air);
    // Words are laid over this table, so its stone is always dark.
    const slate = d.stone.value as THREE.Color, hsl = { h: 0, s: 0, l: 0 };
    slate.getHSL(hsl);
    slate.setHSL(hsl.h, Math.min(0.32, hsl.s), Math.min(0.16, hsl.l * 0.5));
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.3, 60);
    scene.environment = keep(skyLight(renderer, d, air)).texture;
    scene.environmentIntensity = 0.55;
    // Dark worlds still need a readable table.
    const power = Math.max(3, air.sunPower);
    const key = new THREE.DirectionalLight(air.sun, power);
    key.position.set(-4.4, 8, 3.2);
    key.castShadow = true;
    key.shadow.mapSize.setScalar(o.small ? 1024 : 2048);
    Object.assign(key.shadow.camera, { left: -4.6, right: 4.6, top: 4.6, bottom: -4.6, near: 1, far: 18 });
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.014;
    key.shadow.radius = 2.6;
    const rim = new THREE.DirectionalLight(air.accent, 2);
    rim.position.set(4, 3, -5);
    const fill = new THREE.HemisphereLight(air.horizon, air.stone, 0.9);
    const spot = new THREE.PointLight(o.glow, 0, 7, 1.6);
    scene.add(key, rim, fill, spot);

    const rings = Math.ceil((arena + 0.5) / 0.8);
    const table = keep(hexField(d, 0.8, rings, 99));
    keep(table.geometry);
    const tiles = keep(table.material as THREE.MeshStandardNodeMaterial);
    fadeBelow(tiles);
    scene.add(table);

    const body = solid(o.sides), cols = gridFor(body);
    const geometry = keep(dieGeometry(o.sides));
    const family = getComputedStyle(document.documentElement).getPropertyValue("--font-display").trim() || "Georgia, serif";
    const materials = new Map<Lettering, THREE.Material>();
    const meshes = o.dice.map((die) => {
      if (!materials.has(die.style)) {
        materials.set(die.style, keep(dieMaterial(d, keep(numeralTexture(o.sides, die.style, family)), { stone: o.stone, metal: o.metal, cols })));
      }
      const mesh = new THREE.Mesh(geometry, materials.get(die.style));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData = { glow: 0, dim: 0, face: body.sides === 4 ? -1 : faceOfValue(body, die.value) };
      scene.add(mesh);
      return mesh;
    });
    const sparks = keep(createSparks(d, o.small ? 120 : 260));
    scene.add(sparks.object);

    const thrown = await throwing;
    if (signal.aborted) return void dispose();

    /* Framing: the whole tray for the throw, then close on where the dice stopped. */
    const box = new THREE.Box3(), size = new THREE.Vector3(), centre = new THREE.Vector3();
    for (const track of thrown.tracks) box.expandByPoint(track[track.length - 1].p);
    box.getCenter(centre).setY(0.4);
    box.getSize(size);
    const eye = new THREE.Vector3(), look = new THREE.Vector3();
    const aim = (k: number) => {
      const tan = Math.tan((camera.fov * Math.PI) / 360), aspect = camera.aspect;
      const half = (x: number, z: number) => Math.max(z / (tan * 0.5), x / (tan * aspect * 0.94));
      const wide = half(arena + 0.7, arena * 0.92);
      const close = half(size.x / 2 + 1.35, size.z / 2 + 1.3);
      const away = mix(wide, Math.min(wide, close), k), angle = mix(0.98, 1.16, k);
      look.set(0, 0.3, 0).lerp(centre, k);
      eye.set(0, Math.sin(angle), Math.cos(angle)).multiplyScalar(away).add(look);
      camera.position.copy(eye);
      camera.lookAt(look);
    };
    const fit = () => {
      const w = Math.max(1, mount.clientWidth), h = Math.max(1, mount.clientHeight);
      renderer.setPixelRatio(Math.min(devicePixelRatio, o.small ? 2 : 1.5));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // Leave more room under the dice, where the result is written.
      camera.setViewOffset(w, h, 0, h * 0.075, w, h);
      camera.updateProjectionMatrix();
    };
    fit();

    let n = 0, slot = 0, burst = false, latest = 0;
    const ripple = (x: number, z: number, at: number, force: number) =>
      (d.ripples.array![slot++ % 6] as unknown as THREE.Vector4).set(x, z, at, force);
    const dust = new THREE.Color(air.stone).multiplyScalar(0.25), light = new THREE.Color(o.glow);
    const END = thrown.seconds;
    const draw = (t: number) => {
      latest = t;
      d.time.value = t;
      const at = o.reduced ? END : t;
      while (!o.reduced && n < thrown.hits.length && thrown.hits[n].at <= t) {
        const hit = thrown.hits[n], force = clamp01(hit.power / 42);
        if (hit.kind === "table" && force > 0.06) {
          ripple(hit.p.x, hit.p.z, t, force);
          sparks.emit(hit.p, Math.round(3 + force * 18), { color: light, speed: 1 + force * 3, up: 1.4, life: 0.45 + force * 0.35 }, t);
          sparks.emit(hit.p, Math.round(force * 9), { color: dust, speed: 1.2, up: 0.5, life: 0.9, sink: 0.1, spread: 0.3 }, t);
        }
        o.onHit?.(hit, n++);
      }
      const after = o.reduced ? 9 : t - END;
      const shown = smooth(0.05, 0.5, after);
      meshes.forEach((mesh, i) => {
        thrown.sample(i, at, mesh);
        const idle = o.idle.includes(o.dice[i].roll);
        mesh.userData.dim = idle ? smooth(0.1, 0.7, after) : 0;
        mesh.userData.glow = idle ? 0 : shown * (o.critical ? 1.5 : 0.8);
        if (after > 0 && !idle && !burst && i === meshes.length - 1) {
          burst = true;
          const colour = o.critical === "low" ? BLOOD : o.critical === "high" ? GOLD : light;
          meshes.forEach((m, j) => {
            if (o.idle.includes(o.dice[j].roll)) return;
            const p = m.position;
            ripple(p.x, p.z, t, o.critical ? 2.2 : 0.7);
            if (!o.reduced && o.critical) sparks.emit(p.clone().setY(0.15), o.small ? 45 : 90, { color: colour, speed: o.critical === "high" ? 3.6 : 2, up: o.critical === "high" ? 2.4 : 0.6, life: 1.3, sink: o.critical === "high" ? 0.8 : 0.2, spread: 0.7 }, t);
          });
        }
      });
      // A critical failure drains the light from the table; a critical success floods it.
      const mood = o.critical ? shown : 0;
      key.intensity = power * (o.critical === "low" ? 1 - mood * 0.6 : 1 + mood * 0.25);
      if (mood) d.accent.value.set(air.accent).lerp(o.critical === "low" ? BLOOD : GOLD, mood);
      d.gilt.value = o.critical === "high" ? mood : 0;
      spot.position.copy(centre).setY(1.9);
      spot.intensity = shown * (o.critical ? 14 : 5);
      aim(o.reduced ? 1 : smooth(END - 0.55, END + 0.45, t));
      renderer.render(scene, camera);
    };

    aim(0);
    await renderer.compileAsync(scene, camera).catch(() => undefined);
    if (signal.aborted) return void dispose();
    mount.appendChild(renderer.domElement);
    mount.dataset.backend = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend ? "webgpu" : "webgl2";
    watcher = new ResizeObserver(() => { fit(); draw(latest); });
    watcher.observe(mount);
    return { seconds: END, draw, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
