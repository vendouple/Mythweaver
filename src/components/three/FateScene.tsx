"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { createMusicPulse } from "@/lib/client/musicPulse";
import { realmStage } from "./realmStage";
import { createD20 } from "./forgeWorld";
import { themeVisual, type ThemeKey } from "./themeVisuals";
import {
  TAU,
  approach,
  canvasTexture,
  createParticles,
  createTracker,
  glowSprite,
  glowTexture,
  mulberry32,
  raysTexture,
  shapeAtlasTexture,
  smooth,
} from "./sceneKit";

export type FateFrame = {
  forge: number;
  target: number | null;
  spin: number;
  fall?: number;
  divided?: boolean;
  dawn?: number;
  frost?: number;
  escape?: number;
  rift?: number;
  aside?: number;
  pulse?: number;
  seat?: string;
  snap?: boolean;
  world?: ThemeKey;
  arrival?: number;
};

type Mode = "lobby" | "menu" | "weave" | "ending";

// The fine divisions are etched into two counter-rotating brass rings.
// A single texture per ring keeps the draw count independent of detail.
function dialTexture(inner: boolean) {
  return canvasTexture(1024, 1024, (ctx) => {
    ctx.translate(512, 512);
    ctx.strokeStyle = "#ffda8a";
    ctx.fillStyle = "#fff3cb";
    ctx.shadowBlur = 7;
    ctx.shadowColor = "#ff992b";
    for (const r of inner ? [378, 388] : [432, 454]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    for (let i = 0; i < 120; i++) {
      ctx.rotate(TAU / 120);
      if (inner && i % 3) continue;
      const r = inner ? 382 : 443;
      const h = i % 10 === 0 ? 16 : i % 5 === 0 ? 9 : 4;
      ctx.fillRect(-1.5, r - h, 3, 2 * h);
      if (i % 10 === 0) {
        const y = inner ? 354 : 476;
        ctx.beginPath();
        ctx.moveTo(0, y - 17);
        ctx.lineTo(8, y);
        ctx.lineTo(0, y + 17);
        ctx.lineTo(-8, y);
        ctx.closePath();
        ctx.fill();
      }
    }
  });
}

export function createFateStage(mount: HTMLElement, theme: ThemeKey, mode: Mode, reduced: boolean) {
  if (location.search.includes("legacy=1")) return legacyStage(mount, theme, mode, reduced);
  const ctrl = new AbortController();
  let active: ReturnType<typeof legacyStage> | undefined;
  let last: [number, number, FateFrame] | undefined;
  let offset = 0;
  function fallback(error: unknown) {
    if (ctrl.signal.aborted) return;
    console.warn("Using compatible realm renderer", error);
    ctrl.abort();
    active?.dispose();
    active = legacyStage(mount, theme, mode, reduced);
    if (last) active?.draw(...last);
  }
  void import("./atlasStage")
    .then(async ({ atlasStage }) => {
      active = await atlasStage(mount, theme, mode, reduced, ctrl.signal);
      if (active && last) {
        offset = mode === "ending" ? 0 : last[0];
        active.draw(last[0] - offset, 0, last[2]);
      }
    })
    .catch(fallback);
  return {
    draw(t: number, dt: number, f: FateFrame) {
      last = [t, dt, f];
      try {
        active?.draw(t - offset, dt, f);
      } catch (e) {
        fallback(e);
      }
    },
    dispose() {
      ctrl.abort();
      active?.dispose();
    },
  };
}

function legacyStage(mount: HTMLElement, theme: ThemeKey, mode: Mode, reduced: boolean) {
  const menu = mode === "menu",
    lobby = mode === "lobby",
    weaving = mode === "weave";
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  } catch {
    mount.dataset.unavailable = "true";
    return null;
  }
  delete mount.dataset.unavailable;
  mount.appendChild(renderer.domElement);
  const visual = themeVisual(theme);
  const tracker = createTracker();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera((2 * Math.atan(0.5) * 180) / Math.PI, 1, 0.1, 180);
  camera.position.z = 10;
  const music = createMusicPulse();
  const rand = mulberry32(317);
  const gold = new THREE.Color("#ffcd75");
  const ember = new THREE.Color("#ff5016");
  const light = new THREE.Color(visual.accentBright);
  const themeColor = light.clone();
  const glow = tracker.track(glowTexture());
  const die = createD20(visual, tracker, 1, glow, "Georgia, serif");
  const heart = new THREE.Group();
  heart.add(die.group);
  scene.add(heart);
  const rays = glowSprite(tracker, tracker.track(raysTexture(54)), gold, 0.35);
  rays.scale.setScalar(6);
  heart.add(rays);
  const rings = [true, false].map((inner) => {
    const ring = new THREE.Mesh(
      tracker.track(new THREE.PlaneGeometry(3.8, 3.8)),
      tracker.track(
        new THREE.MeshBasicMaterial({
          transparent: true,
          map: tracker.track(dialTexture(inner)),
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      ),
    );
    ring.position.z = -0.45;
    ring.renderOrder = 5;
    heart.add(ring);
    return ring;
  });

  // The moving lights follow ellipses in different planes. Let the die
  // occlude their far arcs and pass the near arcs in front of its edges.
  const orbits = [0, 1].map((i) => {
    const geo = tracker.track(new THREE.TorusGeometry(1.86 + i * 0.36, 0.006, 5, 144));
    const hoop = new THREE.Mesh(
      geo,
      tracker.track(
        new THREE.MeshBasicMaterial({
          color: "#ffe3a3",
          transparent: true,
          opacity: 0.76,
          depthWrite: false,
        }),
      ),
    );
    hoop.renderOrder = 22;
    const flare = glowSprite(tracker, glow, "#fff1be", 0.96);
    flare.material.depthTest = true;
    flare.renderOrder = 23;
    flare.scale.setScalar(0.54);
    hoop.add(flare);
    heart.add(hoop);
    return { hoop, flare };
  });
  const dust = createParticles(tracker, tracker.track(shapeAtlasTexture()), 680);
  dust.points.renderOrder = 24;
  scene.add(dust.points);
  let last: FateFrame | undefined,
    lastTime = 0,
    disposed = false;
  const refresh = () => {
    if (!disposed && last) draw(lastTime, 0, last);
  };
  renderer.autoClear = false;
  renderer.setClearColor(0, 0);
  const realms = realmStage(renderer, tracker, theme, reduced, lobby || menu);
  const star = glowSprite(tracker, glow, "#fff1ce", 0);
  star.scale.setScalar(1.5);
  star.renderOrder = 23;
  scene.add(star);
  const pointer = new THREE.Vector2(),
    tilt = new THREE.Vector2();
  const look = (e: PointerEvent) => {
    pointer.set(e.clientX / window.innerWidth - 0.5, e.clientY / window.innerHeight - 0.5);
  };
  if (menu && !reduced) window.addEventListener("pointermove", look);
  let compact = false;
  const resize = () => {
    const w = Math.max(1, mount.clientWidth),
      h = Math.max(1, mount.clientHeight);
    const ratio = Math.min(2, window.devicePixelRatio, Math.sqrt(8294400 / (w * h)));
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    compact = window.matchMedia("(max-width: 760px) and (orientation: portrait)").matches;
    realms.resize(Math.round(w * ratio), Math.round(h * ratio));
    dust.setScale(h * ratio);
    refresh();
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(mount);

  let carry = 0,
    dial = 0,
    weather = 0;
  function draw(t: number, delta: number, frame: FateFrame) {
    const { forge, target, spin, fall = 0, dawn = 0, frost = 0, escape = 0, aside = 0, pulse = 0, seat } = frame;
    const first = !last;
    last = frame;
    lastTime = t;
    const dt = Math.min(0.1, delta);
    const palette = themeVisual(frame.world ?? theme);
    const motion = palette.loom.motion;
    light.lerp(themeColor.set(palette.accentBright), reduced ? 1 : approach(dt, 2.5));
    dial += dt * motion.ringSpeed * (1 - frost);
    const sound = music.read(dt, t);
    const energy = reduced ? 0 : sound.swell * 0.23 + sound.kick * 0.14 + pulse;
    const x = menu ? (compact ? 0 : 0.202) : compact ? 0 : aside * 0.22;
    const rising = (menu || lobby) && !reduced ? 1 - smooth(0.03, 1.14, t) : 0;
    const y = lobby
      ? 0.166 - rising * 0.079
      : menu
        ? 0.25 - rising * 0.115
        : weaving
          ? 0.11 + forge * 0.105
          : 0.16 + (compact ? 0.14 : -0.09) * aside;
    const size = lobby
      ? 0.9 + rising * 0.37
      : menu
        ? 1.02 + rising * 0.42
        : weaving
          ? 1.28 - 0.44 * forge
          : 1.07 + 0.36 * (1 - forge) + 0.18 * aside;
    tilt.lerp(pointer, approach(dt, 3));
    heart.position.set(
      x * 10 * camera.aspect + tilt.x * 0.22,
      y * 10 + Math.sin(t * 0.79) * 0.063 - tilt.y * 0.18,
      -escape * 43,
    );
    heart.position.y *= 1 + escape * 4.3;
    heart.scale.setScalar(size * Math.min(1, camera.aspect * 1.12) * (1 + energy * 0.08));
    if (lobby && frame.arrival != null) {
      const k = frame.arrival;
      star.position.set((1 - k) * 3.6 * camera.aspect, Math.sin(Math.PI * k) * 1.36 + k * y * 9, 1);
      star.material.opacity = Math.sin(Math.PI * k);
    } else {
      star.position.set(0, 1.6, 0);
      star.material.opacity = smooth(0.55, 0.94, escape);
    }
    die.group.rotation.set(0, 0, 0);
    heart.updateMatrixWorld();
    die.spin = spin;
    die.target = target;
    die.balance = frost > 0.8;
    die.settleRate = 7;
    die.uniforms.uLit.value = 20;
    die.uniforms.uShow.value = target ?? -1;
    die.uniforms.uShowAmt.value = 0.8;
    die.uniforms.uGold.value = dawn * 0.45;
    die.uniforms.uCrack.value = fall * 0.85;
    die.uniforms.uFrost.value = frost;
    die.uniforms.uHeat.value = 0.36 + energy;
    die.edges.opacity = 0.41;
    die.halo.material.opacity = 0.58 + energy * 0.2;
    die.halo.material.color.copy(gold).lerp(light, 0.25);
    if (fall > 0) die.halo.material.color.lerp(ember, fall);
    if (seat) die.halo.material.color.set(seat);
    die.update(first || frame.snap || reduced ? 2 : dt * (1 - frost), camera.position);
    // Keep the numeral readable while the suspended jewel rocks on its axis.
    const rock = 1 - frost;
    die.group.rotation.set(
      (0.14 * Math.cos(t * 0.61) + tilt.y * 0.4) * rock,
      (0.27 * Math.sin(t * 0.54) + tilt.x * 0.52) * rock,
      0.1 * Math.sin(t * 0.32) * rock,
    );
    rays.material.color.copy(die.halo.material.color);
    rays.material.opacity = 0.18 + energy * 0.34;
    rays.material.rotation = t * 0.08;
    rings[0].rotation.z = dial * 0.12 + rising * 0.92;
    rings[0].rotation.x = rising * 1.28 + motion.ringSway * Math.sin(t);
    rings[1].rotation.y = rising * 1.14;
    rings[1].rotation.z = -dial * 0.063 - rising * 1.04;
    rings.forEach((r) => {
      r.material.opacity = 0.75 - 0.22 * fall;
    });
    orbits.forEach(({ hoop, flare }, i) => {
      const phase = dial * (0.54 + 0.21 * i) + i * 3.1;
      hoop.rotation.set(1.27 + Math.sin(t * 0.24 + i) * 0.13, 0.09, i ? -0.49 : 0.34, "ZXY");
      const radius = hoop.geometry.parameters.radius;
      flare.position.set(radius * Math.cos(phase), radius * Math.sin(phase), 0);
    });
    if (!reduced) {
      if (dawn > 0.32 && rand() < dt * 1.4 && !frame.divided) {
        const cx = (rand() < 0.5 ? 1 : -1) * camera.aspect * (1.9 + rand() * 2.3);
        const cy = 0.55 + rand() * 3;
        for (let i = 0; i < 68; i++) {
          const a = rand() * TAU,
            speed = 0.4 + rand() * 1.35;
          dust.spawn({
            x: cx,
            y: cy,
            z: -1,
            vx: speed * Math.sin(a),
            vy: speed * Math.cos(a),
            vz: rand() - 0.5,
            size: 0.09 + 0.1 * rand(),
            life: 1.6,
            drag: 0.52,
            gravity: 0.88,
            color: i % 3 ? gold : light,
            shape: i % 4 ? 0 : 3,
          });
        }
      }
      const rain = palette.key === "noir" || palette.key === "cyberpunk";
      const petals = palette.key === "eastasian" || palette.key === "cozy";
      if (rain || petals || motion.rise < 0) {
        weather += dt * (rain ? 98 : 21) * (1 - fall) * (1 - frost);
        while (weather >= 1) {
          weather--;
          dust.spawn({
            x: (rand() - 0.46) * camera.aspect * 15,
            y: 6,
            z: rand() * 5 - 2,
            vx: rain ? -3.5 : -0.59,
            vy: rain ? -10 : -0.83 - rand() * 0.67,
            size: rain ? 0.18 : 0.065 + rand() * 0.16,
            alpha: rain ? 0.27 : 0.78,
            life: rain ? 1.34 : 8,
            color: petals ? light : rain ? light : ember,
            shape: rain || petals ? 1 : 2,
            flutter: rain ? 0 : 0.51,
          });
        }
      }
      dust.target.copy(heart.position);
      carry += dt * (46 + 105 * energy + 55 * fall) * (1 - frost);
      while (carry >= 1) {
        carry--;
        const trail = fall < 0.23 && rand() < 0.31;
        const angle = rand() * TAU;
        const speed = motion.swirl * 0.65 + rand() * 1.6;
        dust.spawn({
          x: trail ? heart.position.x : (rand() - 0.5) * 13 * camera.aspect,
          y: trail ? heart.position.y : (rand() - 0.5) * 13,
          z: trail ? 0 : rand() * 8 - 4,
          vx: trail ? Math.cos(angle) * speed : 0.12,
          vy: trail ? Math.sin(angle) * speed : 0.25 + rand() * 0.54,
          vz: trail ? rand() * 0.65 : 0.05,
          gravity: fall * 0.5,
          drag: trail ? 0.22 : 0.05,
          size: 0.04 + rand() ** 3 * 0.15,
          life: trail ? 1.75 : 6,
          flutter: 0.16 * motion.wobble,
          homing: fall > 0.23 && fall < 0.98 ? 1.55 : 0,
          color: fall > 0.5 && rand() < 0.55 ? ember : trail || rand() < 0.74 ? gold : light,
          shape: rand() < 0.14 ? 3 : 0,
        });
      }
      dust.update(dt * (1 - frost));
    }
    realms.draw(t, dt, frame, 0.5 + x, y, tilt);
    renderer.render(scene, camera);
  }

  return {
    draw,
    dispose() {
      disposed = true;
      observer.disconnect();
      window.removeEventListener("pointermove", look);
      realms.dispose();
      tracker.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}

export default function FateScene({
  mode,
  theme,
  progress = 1,
  face = 20,
  arrivals = 0,
}: {
  mode: "menu" | "weave" | "lobby";
  theme: ThemeKey;
  progress?: number;
  face?: number;
  arrivals?: number;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const latest = useRef({ progress, theme, face, arrivals });
  latest.current = { progress, theme, face, arrivals };
  const still = useRef<() => void>();
  // Browsing worlds reuses the same die and rendering context.
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const stage = createFateStage(mount, latest.current.theme, mode, reduced);
    if (!stage) return;
    let t = 0,
      prev = performance.now(),
      raf = 0;
    let { progress: p, arrivals: seated, face: number, theme: world } = latest.current;
    let impact = mode === "weave" ? -5 : 0.92;
    const draw = (now: number) => {
      const dt = reduced ? 0 : Math.min((now - prev) / 1000, 0.1);
      prev = now;
      t += dt;
      const input = latest.current;
      if (number !== input.face || input.arrivals > seated) impact = t + 0.65;
      if (input.arrivals < seated) impact = -5;
      if (input.theme !== world) impact = t + 1.12;
      world = input.theme;
      number = input.face;
      seated = input.arrivals;
      const rolling = t < impact && !reduced;
      p = reduced ? input.progress : p + (input.progress - p) * approach(dt, 6);
      const target = mode === "lobby" ? Math.min(20, seated) || 20 : number;
      stage.draw(t, dt, {
        world,
        arrival: mode === "lobby" && rolling ? smooth(impact - 0.65, impact, t) : undefined,
        forge: p,
        target: rolling || (mode === "weave" && p < 0.984 && !reduced) ? null : target,
        spin: rolling ? 7.8 : 0.8 + p * 3.6,
        pulse:
          mode === "weave"
            ? smooth(0.93, 0.98, p) * (1 - smooth(0.98, 1, p))
            : 0.08 + 0.95 * Math.exp(-Math.abs(t - impact) * 4),
      });
      if (!reduced) raf = requestAnimationFrame(draw);
    };
    still.current = reduced ? () => draw(0) : undefined;
    draw(prev);
    return () => {
      still.current = undefined;
      cancelAnimationFrame(raf);
      stage.dispose();
    };
  }, [mode]);
  useEffect(() => still.current?.(), [progress, arrivals, face, theme]);
  return <div className={`fate-scene fate-${mode}`} ref={mountRef} aria-hidden />;
}
