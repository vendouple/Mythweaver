"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { cast, cutStone, facing, type Throw } from "./castStone";
import { playSfx } from "@/lib/client/sfx";
import { themeVisual } from "./themeVisuals";
import type { DiceOutcome } from "@/lib/campaign/types";

export type DiceRollData = {
  id: string;
  notation: string;
  reason: string;
  rolls: number[];
  modifier: number;
  total: number;
  d20Mode?: "normal" | "advantage" | "disadvantage";
  dc?: number;
  outcome?: DiceOutcome;
  speaker?: string;
  color?: string;
  /** True when this roll is for an NPC/enemy. */
  isNpc?: boolean;
};

type Phase = "tumble" | "settle" | "reveal";

const TUMBLE_SECONDS = 2.1;
const SETTLE_SECONDS = 0.65;

const OUTCOME_LABELS: Record<DiceOutcome, string> = {
  "critical-success": "Triumph",
  "strong-success": "Strong Success",
  success: "Success",
  "partial-success": "Partial Success",
  failure: "Failure",
  "hard-failure": "Hard Failure",
  "critical-failure": "Catastrophe",
};

/** Pip layout per face value, in a -1..1 square. */
const PIPS: Record<number, Array<[number, number]>> = {
  1: [[0, 0]],
  2: [
    [-0.44, -0.44],
    [0.44, 0.44],
  ],
  3: [
    [-0.46, -0.46],
    [0, 0],
    [0.46, 0.46],
  ],
  4: [
    [-0.42, -0.42],
    [0.42, -0.42],
    [-0.42, 0.42],
    [0.42, 0.42],
  ],
  5: [
    [-0.44, -0.44],
    [0.44, -0.44],
    [0, 0],
    [-0.44, 0.44],
    [0.44, 0.44],
  ],
  6: [
    [-0.42, -0.48],
    [0.42, -0.48],
    [-0.42, 0],
    [0.42, 0],
    [-0.42, 0.48],
    [0.42, 0.48],
  ],
};

/**
 * One face of a numbered die.
 *
 * The old version was a slate square with a hairline border and a glowing
 * numeral — it read as a UI tile, not an object. This paints a real face:
 * a stone slab with a lit upper-left, a rounded inset panel, and then either
 * PIPS (drilled, with an inner shadow and a bright lower-right catchlight, so
 * they look like holes rather than dots) for d6 values, or an engraved numeral
 * for larger dice where pips make no sense.
 */
function makeValueTexture(value: number, accent: string, pipped: boolean) {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const c = size / 2;

  // Stone body, lit from the upper-left.
  const body = ctx.createLinearGradient(0, 0, size, size);
  body.addColorStop(0, "#2a3346");
  body.addColorStop(0.55, "#161d2b");
  body.addColorStop(1, "#0a0e16");
  ctx.fillStyle = body;
  ctx.fillRect(0, 0, size, size);

  const sheen = ctx.createRadialGradient(size * 0.3, size * 0.26, 6, size * 0.3, size * 0.26, size * 0.85);
  sheen.addColorStop(0, "rgba(255,255,255,0.14)");
  sheen.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, size, size);

  ctx.globalAlpha = 0.05;
  for (let s = 0; s < 200; s += 1) {
    const sx = (((s * 41) % 100) / 100) * size;
    const sy = (((s * 67) % 100) / 100) * size;
    ctx.fillStyle = s % 3 === 0 ? "#ffffff" : "#000000";
    ctx.fillRect(sx, sy, 3, 3);
  }
  ctx.globalAlpha = 1;

  // Chamfer: bright on the top/left edges, dark on the bottom/right.
  const bevel = size * 0.055;
  ctx.lineWidth = bevel;
  ctx.beginPath();
  ctx.moveTo(bevel / 2, size - bevel / 2);
  ctx.lineTo(bevel / 2, bevel / 2);
  ctx.lineTo(size - bevel / 2, bevel / 2);
  ctx.strokeStyle = "rgba(255,255,255,0.17)";
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(size - bevel / 2, bevel / 2);
  ctx.lineTo(size - bevel / 2, size - bevel / 2);
  ctx.lineTo(bevel / 2, size - bevel / 2);
  ctx.strokeStyle = "rgba(0,0,0,0.6)";
  ctx.stroke();

  // Inset panel, rounded — the recessed field the marks sit in.
  const inset = size * 0.13;
  const r = size * 0.09;
  ctx.beginPath();
  ctx.moveTo(inset + r, inset);
  ctx.arcTo(size - inset, inset, size - inset, size - inset, r);
  ctx.arcTo(size - inset, size - inset, inset, size - inset, r);
  ctx.arcTo(inset, size - inset, inset, inset, r);
  ctx.arcTo(inset, inset, size - inset, inset, r);
  ctx.closePath();
  ctx.strokeStyle = `${accent}30`;
  ctx.lineWidth = size * 0.008;
  ctx.stroke();

  if (pipped && PIPS[value]) {
    const pipR = size * 0.072;
    for (const [px, py] of PIPS[value]) {
      const x = c + px * size * 0.31;
      const y = c + py * size * 0.31;
      // The hole: dark at the far wall, so it reads as depth.
      const hole = ctx.createRadialGradient(x - pipR * 0.3, y - pipR * 0.3, pipR * 0.1, x, y, pipR);
      hole.addColorStop(0, "#02040a");
      hole.addColorStop(0.7, "#070c16");
      hole.addColorStop(1, "#0d1420");
      ctx.beginPath();
      ctx.arc(x, y, pipR, 0, Math.PI * 2);
      ctx.fillStyle = hole;
      ctx.fill();
      // Inlay glow pooled at the bottom of the drilling.
      const inlay = ctx.createRadialGradient(x + pipR * 0.25, y + pipR * 0.3, 1, x, y, pipR * 0.95);
      inlay.addColorStop(0, `${accent}cc`);
      inlay.addColorStop(0.6, `${accent}44`);
      inlay.addColorStop(1, `${accent}00`);
      ctx.fillStyle = inlay;
      ctx.fill();
      // The lip: bright where the light clips the near rim, dark opposite.
      ctx.beginPath();
      ctx.arc(x, y, pipR, Math.PI * 0.75, Math.PI * 1.75);
      ctx.strokeStyle = "rgba(0,0,0,0.7)";
      ctx.lineWidth = size * 0.012;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, pipR, Math.PI * 1.75, Math.PI * 2.75);
      ctx.strokeStyle = "rgba(255,255,255,0.3)";
      ctx.lineWidth = size * 0.01;
      ctx.stroke();
    }
  } else {
    // Engraved numeral, same cut-then-rim treatment as the d20.
    const label = String(value);
    const fontSize = Math.round(size * (label.length > 1 ? 0.4 : 0.5));
    ctx.font = `700 ${fontSize}px Cinzel, 'Times New Roman', serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(0,0,0,0.85)";
    ctx.fillText(label, c + fontSize * 0.03, c + fontSize * 0.035);
    ctx.fillStyle = accent;
    ctx.fillText(label, c - fontSize * 0.02, c - fontSize * 0.025);
    if (value === 6 || value === 9) {
      ctx.fillRect(c - size * 0.07, c + fontSize * 0.34, size * 0.14, size * 0.018);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/**
 * A cube with rounded edges and per-face materials.
 *
 * `BoxGeometry` gives hard 90° corners that catch the light as three flat
 * planes and look like a texture swatch. A real die is a rounded cube: the
 * chamfer is where all the specular life is. This subdivides a box and pushes
 * every vertex out onto a superellipsoid, which rounds the edges while keeping
 * the six faces flat and their UVs intact — so the face textures still map
 * correctly and each face can keep its own material.
 */
function buildRoundedDie(radius: number): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(1, 1, 1, 5, 5, 5);
  const position = geometry.getAttribute("position") as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  // Higher exponent = flatter faces and a tighter corner radius.
  const n = 2 / Math.max(0.02, radius);
  for (let i = 0; i < position.count; i += 1) {
    v.fromBufferAttribute(position, i);
    // Superellipsoid: |x|^n + |y|^n + |z|^n = const, solved along the ray.
    const ax = Math.abs(v.x * 2);
    const ay = Math.abs(v.y * 2);
    const az = Math.abs(v.z * 2);
    const d = Math.pow(Math.pow(ax, n) + Math.pow(ay, n) + Math.pow(az, n), 1 / n);
    if (d > 0.0001) v.multiplyScalar(1 / d);
    position.setXYZ(i, v.x, v.y, v.z);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

/* ------------------------------------------------------------------ */
/* Geometry                                                            */
/* ------------------------------------------------------------------ */

function playRollSound(critical: "high" | "low" | null) {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx: AudioContext = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = 0.16;
    master.connect(ctx.destination);

    // Rumbling tumble: low sawtooth with wobble, fading into the impact.
    const rumble = ctx.createOscillator();
    rumble.type = "sawtooth";
    rumble.frequency.setValueAtTime(55, ctx.currentTime);
    rumble.frequency.linearRampToValueAtTime(110, ctx.currentTime + TUMBLE_SECONDS);
    const wobble = ctx.createOscillator();
    wobble.frequency.value = 9;
    const wobbleGain = ctx.createGain();
    wobbleGain.gain.value = 22;
    wobble.connect(wobbleGain);
    wobbleGain.connect(rumble.frequency);
    const rumbleGain = ctx.createGain();
    rumbleGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    rumbleGain.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + 0.35);
    rumbleGain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + TUMBLE_SECONDS + 0.2);
    rumble.connect(rumbleGain);
    rumbleGain.connect(master);
    rumble.start();
    wobble.start();
    rumble.stop(ctx.currentTime + TUMBLE_SECONDS + 0.3);
    wobble.stop(ctx.currentTime + TUMBLE_SECONDS + 0.3);

    // Impact at settle.
    const impactAt = ctx.currentTime + TUMBLE_SECONDS;
    const thud = ctx.createOscillator();
    thud.type = "sine";
    thud.frequency.setValueAtTime(150, impactAt);
    thud.frequency.exponentialRampToValueAtTime(40, impactAt + 0.4);
    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    thudGain.gain.setValueAtTime(0.9, impactAt);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, impactAt + 0.45);
    thud.connect(thudGain);
    thudGain.connect(master);
    thud.start(impactAt);
    thud.stop(impactAt + 0.5);

    // Crit chime / dirge.
    if (critical) {
      const revealAt = impactAt + SETTLE_SECONDS + 0.1;
      const freqs = critical === "high" ? [660, 990, 1320] : [220, 208];
      freqs.forEach((freq, index) => {
        const chime = ctx.createOscillator();
        chime.type = "triangle";
        chime.frequency.value = freq;
        const chimeGain = ctx.createGain();
        chimeGain.gain.setValueAtTime(0.0001, revealAt);
        chimeGain.gain.exponentialRampToValueAtTime(0.4 / (index + 1), revealAt + 0.05 + index * 0.08);
        chimeGain.gain.exponentialRampToValueAtTime(0.0001, revealAt + 1.1);
        chime.connect(chimeGain);
        chimeGain.connect(master);
        chime.start(revealAt);
        chime.stop(revealAt + 1.2);
      });
    }

    setTimeout(() => ctx.close().catch(() => undefined), (TUMBLE_SECONDS + SETTLE_SECONDS + 2.5) * 1000);
  } catch {
    // Sound is decoration; never let it break the roll.
  }
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export default function DiceTheater({
  roll,
  theme,
  compact = false,
  muted = false,
  onDone,
}: {
  roll: DiceRollData;
  theme?: string | null;
  compact?: boolean;
  muted?: boolean;
  onDone: () => void;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>("tumble");
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const isD20 = roll.notation.toLowerCase().includes("d20") || !!roll.d20Mode;
  // How many faces the die has, so a d6 gets pips and a d10 gets numerals, and
  // the opposite-face fill uses the right total.
  const dieSize = (() => {
    const match = /d\s*(\d+)/i.exec(roll.notation);
    const parsed = match ? parseInt(match[1], 10) : 6;
    return Number.isFinite(parsed) && parsed >= 2 ? Math.min(100, parsed) : 6;
  })();
  const isDual = (roll.d20Mode === "advantage" || roll.d20Mode === "disadvantage") && roll.rolls.length >= 2;
  const chosenIndex = isDual
    ? roll.d20Mode === "advantage"
      ? roll.rolls[0] >= roll.rolls[1]
        ? 0
        : 1
      : roll.rolls[0] <= roll.rolls[1]
        ? 0
        : 1
    : 0;
  const headline = roll.total;
  const critical: "high" | "low" | null =
    roll.outcome === "critical-success" ||
    (isD20 && (isDual || roll.rolls.length === 1) && roll.rolls[chosenIndex] === 20)
      ? "high"
      : roll.outcome === "critical-failure" ||
          (isD20 && (isDual || roll.rolls.length === 1) && roll.rolls[chosenIndex] === 1)
        ? "low"
        : null;
  const visual = themeVisual(theme);
  const accent = roll.isNpc
    ? "#c48a8a"
    : critical === "high"
      ? "#ffd76a"
      : critical === "low"
        ? "#ff6a5c"
        : visual.accentBright;
  const outcomeLabel = roll.outcome ? OUTCOME_LABELS[roll.outcome] : null;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setPhase("reveal");
      if (!muted) playRollSound(critical);
      const timer = window.setTimeout(() => onDoneRef.current(), compact ? 2000 : 2900);
      return () => window.clearTimeout(timer);
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 50);
    camera.position.set(0, 0.15, compact ? 5.6 : 6.4);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.AmbientLight(0x404868, 1.4));
    const key = new THREE.PointLight(visual.accentBright, 60, 40, 1.8);
    key.position.set(-4, 5, 5);
    scene.add(key);
    const fill = new THREE.PointLight(visual.secondary, 22, 30, 2);
    fill.position.set(5, -3, 3);
    scene.add(fill);

    const disposables: Array<{ dispose: () => void }> = [];
    const dice: Array<{
      mesh: THREE.Mesh;
      spin: THREE.Vector3;
      startQ: THREE.Quaternion;
      targetQ: THREE.Quaternion;
      restX: number;
      dim: boolean;
    }> = [];

    const shownRolls = roll.rolls.slice(0, isDual ? 2 : 5);
    const spread = shownRolls.length > 1 ? (compact ? 1.5 : 1.85) : 0;
    const scale = (compact ? 0.95 : 1.15) * (shownRolls.length > 1 ? 0.82 : 1);

    /** Aim a die's presented face at the camera from its resting spot. */
    const aimAtCamera = (restX: number) => {
      const toCamera = camera.position
        .clone()
        .sub(new THREE.Vector3(restX, 0, 0))
        .normalize();
      return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), toCamera);
    };

    let faceRotations: THREE.Quaternion[] | undefined;
    if (isD20) {
      const { geometry, map: atlas } = cutStone();
      const presentation = Array.from({ length: 20 }, (_, i) => facing(i + 1));
      faceRotations = presentation;
      const material = new THREE.MeshStandardMaterial({
        map: atlas,
        roughness: 0.32,
        metalness: 0.24,
        emissiveMap: atlas,
        emissive: 0xffce83,
        emissiveIntensity: 0.32,
        flatShading: true,
      });
      disposables.push(geometry, atlas, material);

      shownRolls.forEach((value, index) => {
        const mesh = new THREE.Mesh(geometry, material.clone());
        disposables.push(mesh.material as THREE.Material);
        mesh.scale.setScalar(scale);
        const restX = (index - (shownRolls.length - 1) / 2) * spread * 1.5;
        mesh.position.set(restX, 4.5, 0);
        scene.add(mesh);
        dice.push({
          mesh,
          spin: new THREE.Vector3(
            (Math.random() * 6 + 7) * (Math.random() < 0.5 ? -1 : 1),
            (Math.random() * 6 + 7) * (Math.random() < 0.5 ? -1 : 1),
            (Math.random() * 4 + 3) * (Math.random() < 0.5 ? -1 : 1),
          ),
          startQ: new THREE.Quaternion(),
          targetQ: aimAtCamera(restX).multiply(presentation[Math.max(0, Math.min(19, value - 1))]),
          restX,
          dim: isDual && index !== chosenIndex,
        });
      });
    } else {
      // A ROUNDED cube with six DIFFERENT faces, and it lands on the right one.
      // Previously the same value was painted on all six sides of a hard box —
      // which meant it couldn't be wrong, but it also looked like a printed
      // block instead of a die. Now the die carries a real face set (the rolled
      // value forward, the rest filled in around it, opposite faces summing to
      // the die's size the way a real one does) and the settle rotation
      // presents the rolled face to camera.
      const geometry = buildRoundedDie(0.16);
      geometry.scale(1.2, 1.2, 1.2);
      disposables.push(geometry);
      // Box face order: +X, -X, +Y, -Y, +Z, -Z. +Z is the one facing camera.
      const faceCount = Math.max(2, dieSize);
      const pipped = faceCount <= 6;
      shownRolls.forEach((value, index) => {
        // Fill the other five faces with plausible neighbors so no two adjacent
        // faces repeat; +Z always holds the rolled value.
        const other = (offset: number) => ((value - 1 + offset) % faceCount) + 1;
        const faceValues = [
          other(2),
          other(faceCount - 2),
          other(1),
          other(faceCount - 1),
          value,
          // Opposite the rolled face: n+1-value, as on a real die.
          Math.max(1, faceCount + 1 - value),
        ];
        const materials = faceValues.map((faceValue) => {
          const texture = makeValueTexture(faceValue, accent, pipped);
          const material = new THREE.MeshStandardMaterial({
            map: texture,
            roughness: 0.42,
            metalness: 0.45,
          });
          disposables.push(texture, material);
          return material;
        });
        const mesh = new THREE.Mesh(geometry, materials);
        mesh.scale.setScalar(scale * 0.85);
        const restX = (index - (shownRolls.length - 1) / 2) * spread;
        mesh.position.set(restX, 4.5, 0);
        scene.add(mesh);
        dice.push({
          mesh,
          spin: new THREE.Vector3(
            (Math.random() * 5 + 6) * (Math.random() < 0.5 ? -1 : 1),
            (Math.random() * 5 + 6) * (Math.random() < 0.5 ? -1 : 1),
            (Math.random() * 3 + 2) * (Math.random() < 0.5 ? -1 : 1),
          ),
          startQ: new THREE.Quaternion(),
          targetQ: aimAtCamera(restX),
          restX,
          dim: false,
        });
      });
    }

    // Glow disc beneath the landing spot.
    const glowTexture = (() => {
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext("2d")!;
      const gradient = ctx.createRadialGradient(128, 128, 8, 128, 128, 128);
      gradient.addColorStop(0, "rgba(230,195,120,0.55)");
      gradient.addColorStop(1, "rgba(230,195,120,0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 256, 256);
      return new THREE.CanvasTexture(canvas);
    })();
    const glowMaterial = new THREE.MeshBasicMaterial({
      map: glowTexture,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), glowMaterial);
    glow.position.set(0, -1.2, -1);
    scene.add(glow);
    disposables.push(glowTexture, glowMaterial, glow.geometry);

    // An engraved casting surface gives the drop a point of contact. Each
    // die casts a soft shadow that tightens as it gets closer to the table.
    const engravings = document.createElement("canvas");
    engravings.width = engravings.height = 512;
    const ink = engravings.getContext("2d")!;
    ink.translate(256, 256);
    const felt = ink.createRadialGradient(0, -35, 0, 0, 0, 246);
    felt.addColorStop(0, visual.ambient);
    felt.addColorStop(0.94, visual.fog);
    felt.addColorStop(1, "transparent");
    ink.fillStyle = felt;
    ink.fillRect(-256, -256, 512, 512);
    ink.strokeStyle = visual.accent;
    ink.fillStyle = visual.accentBright;
    ink.globalAlpha = 0.8;
    for (const r of [179, 211, 220]) {
      ink.beginPath();
      ink.arc(0, 0, r, 0, Math.PI * 2);
      ink.stroke();
    }
    ink.font = "18px serif";
    ink.textAlign = "center";
    const glyphs = Array.from(visual.glyphs);
    for (let i = 0; i < 40; i++) {
      ink.save();
      ink.rotate((i * Math.PI) / 20);
      ink.fillRect(-1, -217, 2, 5);
      if (i % 2 === 0) ink.fillText(glyphs[(i / 2) % glyphs.length], 0, -188);
      ink.restore();
    }
    const sealTexture = new THREE.CanvasTexture(engravings);
    sealTexture.colorSpace = THREE.SRGBColorSpace;
    const surface = new THREE.Group();
    surface.position.set(0, -1.07, -0.2);
    surface.rotation.x = -1.21;
    const tableGeometry = new THREE.PlaneGeometry(1, 1);
    const tableMaterial = new THREE.MeshBasicMaterial({ map: sealTexture, transparent: true, depthWrite: false });
    const table = new THREE.Mesh(tableGeometry, tableMaterial);
    table.scale.set(Math.max(6, Math.abs(dice[0]?.restX || 0) * 2 + 3.5), 5.4, 1);
    surface.add(table);
    scene.add(surface);
    const impactMaterial = new THREE.MeshBasicMaterial({ color: accent, transparent: true, depthWrite: false });
    const wave = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 90), impactMaterial);
    wave.position.z = 0.018;
    surface.add(wave);
    const shadowMaterial = new THREE.MeshBasicMaterial({
      map: glowTexture,
      color: 0x000000,
      transparent: true,
      depthWrite: false,
    });
    const shadows = dice.map(() => {
      const shadow = new THREE.Mesh(tableGeometry, shadowMaterial);
      shadow.position.z = 0.025;
      surface.add(shadow);
      return shadow;
    });
    disposables.push(tableGeometry, tableMaterial, sealTexture, impactMaterial, wave.geometry, shadowMaterial);

    let simulation: Throw | undefined,
      cancelled = false,
      hit = -1;
    const slope = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 1.29);
    const centre = new THREE.Vector3();
    let fit = scale;
    if (isD20 && !reducedMotion) {
      dice.forEach((d) => (d.mesh.visible = false));
      void cast(shownRolls)
        .then((result) => {
          if (cancelled) return;
          simulation = result;
          const bounds = new THREE.Box3();
          for (const track of result.tracks) bounds.expandByPoint(track[result.length].p);
          bounds.getCenter(centre);
          const size = bounds.getSize(new THREE.Vector3());
          fit = Math.min(
            scale * 0.84,
            (Math.abs(dice[0].restX) * 2 + scale * 2) / (size.x + 2),
            4 / (size.z + 2),
          );
          dice.forEach((d) => (d.mesh.visible = true));
        })
        .catch(() => {
          dice.forEach((d) => (d.mesh.visible = true));
          if (!muted && !cancelled) playRollSound(critical);
        });
    } else if (!muted && !reducedMotion) playRollSound(critical);

    if (isD20) {
      surface.position.set(0, 0.46 - 0.79 * scale, 0);
      surface.rotation.x = -0.28;
      table.scale.set(Math.max(5.4, Math.abs(dice[0]?.restX || 0) * 2 + 3), 5.4, 1);
    }
    const resize = () => {
      renderer.setSize(mount.clientWidth, mount.clientHeight, false);
      camera.aspect = mount.clientWidth / Math.max(mount.clientHeight, 1);
      // Fit both advantage dice and a five-die roll on a portrait controller.
      const span = Math.abs(dice[0]?.restX || 0) + scale + 0.35;
      camera.position.z = Math.max(
        compact ? 5.6 : 6.4,
        span / (camera.aspect * Math.tan((camera.fov * Math.PI) / 360)),
      );
      for (let i = 0; i < dice.length; i++) {
        const die = dice[i];
        die.targetQ.copy(aimAtCamera(die.restX));
        if (isD20) die.targetQ.multiply(faceRotations![Math.max(0, Math.min(19, shownRolls[i] - 1))]);
      }
      camera.updateProjectionMatrix();
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(mount);

    const started = performance.now();
    let frame = 0;
    let lastT = 0;
    let currentPhase: Phase = "tumble";
    let settleCaptured = false;
    let finished = false;
    const tumbleTime = reducedMotion ? 0.01 : TUMBLE_SECONDS;
    const settleTime = reducedMotion ? 0.01 : SETTLE_SECONDS;
    const holdTime = compact ? 2.0 : 2.9;

    const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);

    const loop = () => {
      frame = requestAnimationFrame(loop);
      const t = (performance.now() - started) / 1000;
      const dt = Math.min(Math.max(t - lastT, 0.001), 0.05);
      lastT = t;

      if (simulation) {
        const progress = Math.min(1, t / tumbleTime);
        while (simulation.hits[hit + 1]?.step <= progress * simulation.length) {
          const event = simulation.hits[++hit];
          if (!muted)
            playSfx(
              event.pair
                ? "d20-pair-01"
                : hit === 0
                  ? "d20-strike-01"
                  : event.power > 5
                    ? "d20-strike-02"
                    : hit % 2
                      ? "d20-edge-03"
                      : "d20-edge-02",
              hit ? 0.5 : 0.88,
            );
        }
        const since = t - tumbleTime;
        if (progress === 1 && currentPhase === "tumble") {
          currentPhase = "settle";
          setPhase("settle");
          if (!muted) playSfx("d20-seat");
        }
        if (since >= settleTime && currentPhase !== "reveal") {
          currentPhase = "reveal";
          setPhase("reveal");
          if (!muted && critical) playSfx(critical === "high" ? "d20-radiance" : "d20-fracture");
        }
        for (let i = 0; i < dice.length; i++) {
          const { mesh, dim } = dice[i];
          simulation.sample(i, progress, mesh);
          mesh.position.sub(centre).multiplyScalar(fit).applyQuaternion(slope);
          mesh.position.y += 0.46;
          mesh.quaternion.premultiply(slope);
          mesh.scale.setScalar(fit);
          const m = mesh.material as THREE.MeshStandardMaterial;
          m.color.setScalar(dim ? 1 - 0.85 * Math.min(1, Math.max(0, since / 0.6)) : 1);
          m.emissiveIntensity = dim ? 0.08 : 0.32;
        }
        glowMaterial.opacity = 0.3 + 0.3 * progress;
        if (!finished && since > settleTime + holdTime) {
          finished = true;
          onDoneRef.current();
        }
      } else if (t < tumbleTime) {
        const progress = t / tumbleTime;
        const decay = 1 - easeOutCubic(progress) * 0.85;
        // Drop with two decaying bounces.
        const drop = Math.max(0, 4.5 * (1 - easeOutCubic(Math.min(progress * 1.6, 1))));
        const bounce = progress > 0.6 ? Math.abs(Math.sin(progress * 14)) * (1 - progress) * 0.7 : 0;
        for (const die of dice) {
          die.mesh.rotation.x += die.spin.x * dt * decay;
          die.mesh.rotation.y += die.spin.y * dt * decay;
          die.mesh.rotation.z += die.spin.z * dt * decay;
          die.mesh.position.y = drop + bounce;
          die.mesh.position.x = die.restX + Math.sin(t * 5 + die.restX) * (1 - progress) * 0.4;
        }
        glowMaterial.opacity = progress * 0.35;
      } else if (t < tumbleTime + settleTime) {
        if (!settleCaptured) {
          settleCaptured = true;
          for (const die of dice) die.startQ.copy(die.mesh.quaternion);
          if (currentPhase !== "settle") {
            currentPhase = "settle";
            setPhase("settle");
          }
        }
        const progress = easeOutCubic((t - tumbleTime) / settleTime);
        for (const die of dice) {
          die.mesh.quaternion.slerpQuaternions(die.startQ, die.targetQ, progress);
          die.mesh.position.y *= 1 - progress;
          die.mesh.position.x = die.restX;
        }
        glowMaterial.opacity = 0.35 + progress * 0.3;
      } else {
        if (currentPhase !== "reveal") {
          currentPhase = "reveal";
          setPhase("reveal");
        }
        const since = t - tumbleTime - settleTime;
        for (const die of dice) {
          die.mesh.quaternion.copy(die.targetQ);
          if (die.dim) {
            // The unchosen die sinks into shadow.
            const sink = Math.min(since / 0.9, 1);
            die.mesh.position.y = -sink * 1.4;
            die.mesh.scale.setScalar(scale * (1 - sink * 0.35));
            const material = die.mesh.material as THREE.MeshStandardMaterial;
            material.transparent = true;
            material.opacity = 1 - sink * 0.75;
          } else {
            die.mesh.position.y = Math.sin(since * 1.8) * 0.06;
          }
        }
        glowMaterial.opacity = 0.65 + Math.sin(since * 3) * 0.12;
        if (!finished && since > holdTime) {
          finished = true;
          onDoneRef.current();
        }
      }

      dice.forEach((die, i) => {
        if (simulation) {
          const index = Math.min(simulation.length, Math.floor((t / tumbleTime) * simulation.length));
          const { p } = simulation.tracks[i][index];
          const height = Math.max(0, p.y - 0.795);
          surface.position.set(0, 0.46 - 0.795 * fit * Math.cos(1.29), -0.795 * fit * Math.sin(1.29));
          shadows[i].position.set((p.x - centre.x) * fit, -(p.z - centre.z) * fit, 0.02);
          shadows[i].scale.setScalar((2 + height * 0.35) * fit);
          return;
        }
        const height = Math.max(0, die.mesh.position.y);
        shadows[i].position.x = die.mesh.position.x;
        shadows[i].scale.set(1.7 + height * 0.23, 1.25 + height * 0.18, 1);
      });
      const impact =
        (t - tumbleTime * (simulation ? (simulation.hits[0]?.step ?? 0) / simulation.length : 0.64)) / 0.85;
      wave.visible = !reducedMotion && impact >= 0 && impact < 1;
      wave.scale.setScalar(0.45 + Math.max(0, impact) * 2.1);
      impactMaterial.opacity = Math.max(0, 1 - impact) * 0.6;
      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(loop);

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.dispose();
      renderer.forceContextLoss();
      for (const item of disposables) item.dispose();
      if (renderer.domElement.parentElement === mount) mount.removeChild(renderer.domElement);
    };
    // The roll is immutable per mount; parent remounts with a new key per event.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roll.id]);

  const modeLabel =
    roll.d20Mode === "advantage" ? "Advantage" : roll.d20Mode === "disadvantage" ? "Disadvantage" : null;

  return (
    <div
      className={`dice-theater ${compact ? "compact" : ""} phase-${phase} ${critical ? `crit-${critical}` : ""} ${roll.isNpc ? "npc-roll" : ""}`}
    >
      <div className="dice-theater-canvas" ref={mountRef} />
      <div className="dice-theater-chrome">
        <div className="dice-reason">
          {roll.speaker ? (
            <span className="dice-speaker" style={{ color: roll.color || accent }}>
              {roll.speaker}
            </span>
          ) : null}
          {roll.isNpc ? <span className="dice-mode mode-npc">Enemy</span> : null}
          <span className="dice-reason-text">{roll.reason}</span>
          {modeLabel ? <span className={`dice-mode mode-${roll.d20Mode}`}>{modeLabel}</span> : null}
        </div>
        <div className="dice-result" style={{ color: accent }}>
          <span className="dice-result-number">{headline}</span>
          {critical === "high" ? <span className="dice-crit-label">Critical!</span> : null}
          {critical === "low" ? <span className="dice-crit-label">Catastrophe</span> : null}
          {isDual ? (
            <span className="dice-dual-detail">
              {roll.rolls[0]} / {roll.rolls[1]} - kept {roll.rolls[chosenIndex]}
              {roll.modifier ? " " + (roll.modifier > 0 ? "+" : "−") + " " + Math.abs(roll.modifier) : ""}
            </span>
          ) : roll.modifier ? (
            <span className="dice-dual-detail">
              {roll.rolls.join(" + ")} {roll.modifier > 0 ? `+ ${roll.modifier}` : `- ${Math.abs(roll.modifier)}`}{" "}
              = {roll.total}
            </span>
          ) : roll.rolls.length > 1 ? (
            <span className="dice-dual-detail">
              {roll.rolls.join(" + ")} = {roll.total}
            </span>
          ) : null}
          {roll.dc && outcomeLabel ? (
            <span className={`dice-verdict verdict-${roll.outcome}`}>
              vs DC {roll.dc} - {outcomeLabel}
            </span>
          ) : null}
          <span className="dice-notation">{roll.notation}</span>
        </div>
      </div>
    </div>
  );
}
