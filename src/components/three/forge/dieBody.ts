import * as THREE from "three/webgpu";
import { lettering, type Lettering } from "./hand";
import { slotFor, solid, type Solid } from "./solids";
import { roundOf } from "./throw";
import { smooth } from "./util";

/**
 * The visible die. Its rounding is the same rounded hull the physics uses, so
 * what is drawn touches the table exactly where the simulation says it does.
 */
type Patch = { position: number[]; normal: number[]; uv: number[]; edge: number[]; index: number[] };

const ROWS = [0, 0.5, 0.86, 0.9, 0.93, 0.955, 0.975, 0.99, 1];
const COLS = [0, 0.008, 0.025, 0.055, 0.1, 0.3, 0.5, 0.7, 0.9, 0.945, 0.975, 0.992, 1];

/** Local axes of a face: x and y in its plane (y up the numeral), z outwards. */
export function faceFrame(body: Solid, face: number) {
  if (body.sides !== 4) return body.slots.find((s) => s.face === face)!.frame;
  const { ring, normal, centre } = body.faces[face];
  const y = body.points[ring[0]].clone().sub(centre).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y.clone().cross(normal), y, normal));
}

const reach = (body: Solid, face: number) => {
  const { ring, centre } = body.faces[face];
  return Math.max(...ring.map((q) => body.points[q].distanceTo(centre)));
};

/** One face with its share of the rounded edges. Neighbouring faces meet exactly. */
function facePatch(body: Solid, face: number, cols: number, round = roundOf(body)): Patch {
  const { ring, normal, centre } = body.faces[face];
  const shrink = 1 - round / body.inradius;
  const inner = ring.map((q) => body.points[q].clone().multiplyScalar(shrink));
  const back = faceFrame(body, face).clone().invert();
  const size = reach(body, face);
  const cell = [face % cols, Math.floor(face / cols)];
  const out: Patch = { position: [], normal: [], uv: [], edge: [], index: [] };
  const p = new THREE.Vector3(), q = new THREE.Vector3(), best = new THREE.Vector3(), seg = new THREE.Vector3(), dir = new THREE.Vector3(), side = new THREE.Vector3();
  ring.forEach((_, j) => {
    const a = body.points[ring[j]], b = body.points[ring[(j + 1) % ring.length]];
    const base = out.position.length / 3;
    ROWS.forEach((t, row) => COLS.forEach((s, col) => {
      p.lerpVectors(a, b, s).sub(centre).multiplyScalar(t).add(centre);
      q.copy(p).addScaledVector(normal, -round);
      let inside = true, near = Infinity;
      inner.forEach((v, i) => {
        const w = inner[(i + 1) % inner.length];
        seg.subVectors(w, v);
        side.crossVectors(normal, seg);
        if (side.dot(dir.subVectors(q, v)) < 0) inside = false;
        const k = THREE.MathUtils.clamp(dir.dot(seg) / seg.lengthSq(), 0, 1);
        const d = q.distanceTo(side.copy(v).addScaledVector(seg, k));
        if (d < near) { near = d; best.copy(side); }
      });
      if (!inside) q.copy(best);
      dir.subVectors(p, q).normalize();
      p.copy(q).addScaledVector(dir, round);
      out.position.push(p.x, p.y, p.z);
      out.normal.push(dir.x, dir.y, dir.z);
      out.edge.push(smooth(0.004, 0.06, 1 - dir.dot(normal)));
      p.sub(centre).applyQuaternion(back).divideScalar(size);
      out.uv.push((cell[0] + 0.5 + p.x * 0.49) / cols, 1 - (cell[1] + 0.5 - p.y * 0.49) / cols);
      if (row && col) {
        const i = base + row * COLS.length + col, up = i - COLS.length;
        out.index.push(up - 1, i - 1, i, up - 1, i, up);
      }
    }));
  });
  return out;
}

export const gridFor = (body: Solid) => Math.ceil(Math.sqrt(body.faces.length));

/** The whole die as one mesh. */
export function dieGeometry(sides: number) {
  const body = solid(sides), cols = gridFor(body);
  const position: number[] = [], normal: number[] = [], uv: number[] = [], edge: number[] = [], index: number[] = [];
  body.faces.forEach((_, f) => {
    const patch = facePatch(body, f, cols), base = position.length / 3;
    position.push(...patch.position);
    normal.push(...patch.normal);
    uv.push(...patch.uv);
    edge.push(...patch.edge);
    index.push(...patch.index.map((i) => i + base));
  });
  return pack({ position, normal, uv, edge, index });
}

function pack({ position, normal, uv, edge, index }: Patch) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("edge", new THREE.Float32BufferAttribute(edge, 1));
  g.setIndex(index);
  return g;
}

/** Numerals as a mask: white where the inlay goes. */
export function numeralTexture(sides: number, style: Lettering = "plain", family = "Georgia, serif") {
  const body = solid(sides), cols = gridFor(body), size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = cols * size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = ctx.strokeStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const write = (text: string, px: number) => {
    // A d10's kites are narrow, so 70 and 700 are cut smaller than 7.
    if (body.sides === 10) px *= [1, 0.74, 0.54][text.length - 1];
    ctx.font = `700 ${px}px ${family}`;
    const box = ctx.measureText(text);
    ctx.fillText(text, 0, (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2);
    if (body.slots.length > 8 && (text === "6" || text === "9")) ctx.fillRect(-px * 0.24, box.actualBoundingBoxAscent / 2 + px * 0.1, px * 0.48, px * 0.075);
  };
  const scale = { 4: 0.24, 6: 0.62, 8: 0.36, 10: 0.36, 12: 0.52, 20: 0.36 }[body.sides] ?? 0.36;
  body.faces.forEach((face, f) => {
    const cx = (f % cols + 0.5) * size, cy = (Math.floor(f / cols) + 0.5) * size;
    ctx.save();
    ctx.translate(cx, cy);
    if (body.sides === 4) {
      const back = faceFrame(body, f).clone().invert();
      for (const corner of face.ring) {
        const p = body.points[corner].clone().sub(face.centre).applyQuaternion(back);
        ctx.save();
        ctx.rotate(Math.atan2(p.x, p.y));
        ctx.translate(0, -size * 0.195);
        write(lettering(body.slots[corner].value, style, sides), size * scale);
        ctx.restore();
      }
    } else write(lettering(body.slots.find((s) => s.face === f)!.value, style, sides), size * scale);
    ctx.restore();
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  return texture;
}

export const faceOfValue = (body: Solid, value: number) => slotFor(body, value).face;
