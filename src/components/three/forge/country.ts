import * as THREE from "three/webgpu";
import type { ThemeKey } from "../themeVisuals";
import { yieldFrame, type Studio } from "./studio";
import { landMaterial, openSea, plotCode, standOn } from "./surfaces";
import { outskirts, type Country } from "./terrain";

/** Gives the table around a country that country's colours. */
export function dress({ d }: Studio, country: Country) {
  d.landLow.value.set(country.low);
  d.landHigh.value.set(country.high);
  d.landRough.value = country.rough;
  d.loft.value = 2.4;
}

/** What lies beyond a country: its own trees or streets on every hill, or the open sea. */
export function surround(studio: Studio, theme: ThemeKey, seed: number): THREE.Mesh[] {
  const { d, scene, keep, small } = studio;
  if (theme === "pirate") {
    const water = openSea(d, 0.2);
    water.position.y = 0.046;
    keep(water.geometry);
    keep(water.material as THREE.Material);
    scene.add(water);
    return [water];
  }
  return outskirts(theme, seed).map((geometry, n) => {
    const mesh = keep(standOn(d, studio.table, keep(geometry), (x, z, _, c) => {
      const far = Math.hypot(x, z);
      return far > 3.75 && far < (small ? 8 : 12) && z < 6 && Math.floor(c * 997) % 4 === n;
    }));
    keep(mesh.material as THREE.Material);
    scene.add(mesh);
    return mesh;
  });
}

const PARTS = [["position", 3], ["normal", 3], ["tint", 3], ["surf", 4], ["root", 4]] as const;

/**
 * A country that was finished before the curtain went up, as one mesh for the
 * land and one for its landmark. Drawing it takes two calls instead of 38,
 * and nothing in it has to remember how it was made.
 */
export async function settle(studio: Studio, country: Country, signal: AbortSignal) {
  const { d, scene, keep } = studio, plots: THREE.BufferGeometry[] = [];
  for (const plot of country.plots) {
    plots.push(country.land(plot));
    await yieldFrame();
    if (signal.aborted) return;
  }
  const count = plots.reduce((sum, g) => sum + g.attributes.position.count, 0);
  const whole = keep(new THREE.BufferGeometry()), index = new Uint32Array(plots.reduce((sum, g) => sum + g.index!.count, 0));
  for (const [name, size] of PARTS) {
    const all = new Float32Array(count * size), placed = name === "position" || name === "root";
    let at = 0;
    plots.forEach((g, n) => {
      const part = g.attributes[name].array, { x, z } = country.plots[n], code = plotCode(x, z);
      all.set(part, at);
      if (placed) for (let i = at; i < at + part.length; i += size) {
        all[i] += x;
        all[i + 2] += z;
        if (size === 4) all[i + 3] = code;
      }
      at += part.length;
    });
    whole.setAttribute(name, new THREE.BufferAttribute(all, size));
  }
  let at = 0, base = 0;
  for (const g of plots) {
    const part = g.index!.array;
    for (let i = 0; i < part.length; i++) index[at++] = part[i] + base;
    base += g.attributes.position.count;
  }
  whole.setIndex(new THREE.BufferAttribute(index, 1));

  const crown = keep(country.landmark()), root = crown.attributes.root;
  crown.computeBoundingBox();
  for (let i = 0; i < root.count; i++) root.setW(i, plotCode(0, 0));
  const land = [new THREE.Mesh(whole, keep(landMaterial(d, "stands", undefined, true))), new THREE.Mesh(crown, keep(landMaterial(d, "stands")))];
  for (const mesh of land) {
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
  }
  return { whole, summit: crown.boundingBox!.max.y };
}
