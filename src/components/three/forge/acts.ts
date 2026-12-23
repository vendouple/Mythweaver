import * as THREE from "three/webgpu";
import { abs, atan, float, luminance, max, mix, sin, smoothstep, texture, uniform, vec2, vec3 } from "three/tsl";
import type { StageEffectKind } from "@/lib/campaign/types";
import { detailTexture } from "./surfaces";
import { clamp01, seeded, smooth } from "./util";

/* TSL's generated types reject many valid mixed float/vector expressions, so nodes are left untyped. */
type N = any;

/**
 * Everything dramatic that can happen to a scene. An act bends, lights and
 * colours whatever picture is given to it, so a painting and the living
 * country perform the same ones.
 */
export type Act = { strength: number; /** Where across the picture it happens: 0 is left, 1 right. */ x?: number };
type Running = Act & { kind: StageEffectKind; at: number };

/** How long each act lasts, in seconds. Weather is not here: the climate sees to that. */
const SPAN: Partial<Record<StageEffectKind, number>> = {
  shake: 0.9, flash: 0.9, darkness: 7, heartbeat: 5.4, shockwave: 2.2, heal: 3.4, glitch: 1.4, spotlight: 4.6,
  lightning: 1.6, hit: 0.8, fire: 5.5, frost: 6.5, poison: 6, holy: 4.8, shadow: 6.5, whispers: 5.5, timestop: 4.2,
};
/** Light that jumps is kept to fewer than three flashes in a second, whatever is asked for. */
const FLASH_GAP = 0.4;
const FLASHES = new Set<StageEffectKind>(["flash", "lightning"]);

/** Two beats close together, then a rest. */
const beat = (t: number) => {
  const p = (t % 1.15) / 1.15, thump = (at: number, wide: number) => Math.exp(-(((p - at) / wide) ** 2));
  return thump(0.1, 0.055) + thump(0.34, 0.07) * 0.7;
};

export function createActs(o: { reduced: boolean; aspect: { value: number } }) {
  const u = {
    clock: uniform(0), dim: uniform(0), drain: uniform(0), close: uniform(0), tear: uniform(0), sick: uniform(0), heat: uniform(0), ice: uniform(0),
    ink: uniform(0), holy: uniform(0), spot: uniform(0), still: uniform(0), flash: uniform(0), flare: uniform(0),
    /** Where a wave of pressure started, how far it has come and how strong it still is. */
    wave: uniform(new THREE.Vector4(0.5, 0.5, 0, 0)),
    /** Where the healing light is, and how bright. The side a blow came from, and how hard. */
    heal: uniform(new THREE.Vector2(0.5, 0)), hit: uniform(new THREE.Vector2(0.5, 0)),
  };
  const map = detailTexture(), aspect = o.aspect as N, rand = seeded(91), read = (x: N, y: N): N => texture(map, vec2(x, y));
  let running: Running[] = [], clock = 0, soft = false, flashed = -9;
  const now = { x: 0, y: 0, frozen: false, struck: undefined as Running | undefined };

  return {
    u, now,
    /** Fewer and fainter flashes, for people they hurt. */
    set soft(on: boolean) { soft = on; },
    /** False when this is not an act, or cannot be shown, so someone else should see to it. */
    play(kind: StageEffectKind, act: Act) {
      if (o.reduced || !SPAN[kind]) return false;
      if (FLASHES.has(kind)) {
        if (clock - flashed < FLASH_GAP) return true;
        flashed = clock;
      }
      // The same act again starts over instead of piling up.
      running = running.filter((r) => r.kind !== kind);
      const one = { ...act, strength: clamp01(act.strength), kind, at: clock };
      running.push(one);
      if (kind === "lightning") now.struck = one;
      return true;
    },
    clear() { running = []; now.struck = undefined; },
    step(dt: number) {
      clock += dt;
      u.clock.value = clock;
      running = running.filter((r) => clock - r.at < SPAN[r.kind]!);
      const of = (kind: StageEffectKind) => running.find((r) => r.kind === kind);
      /** Rises, stays and passes. */
      const swell = (kind: StageEffectKind, up: number, down: number) => {
        const r = of(kind);
        if (!r) return 0;
        const age = clock - r.at, end = SPAN[kind]!;
        return r.strength * smooth(0, up, age) * smooth(end, end - down, age);
      };
      u.dim.value = swell("darkness", 2.6, 1.8);
      const heart = of("heartbeat"), held = swell("heartbeat", 0.5, 1.2);
      u.drain.value = held * 0.8;
      u.close.value = heart ? held * (0.55 + 0.45 * beat(clock - heart.at)) : 0;
      u.tear.value = swell("glitch", 0.05, 0.6) * (0.4 + 0.6 * Math.round(rand())) * (soft ? 0.4 : 1);
      u.sick.value = swell("poison", 1, 1.8);
      u.heat.value = swell("fire", 0.35, 2);
      u.ice.value = swell("frost", 1.6, 2);
      u.ink.value = Math.max(swell("shadow", 2, 1.6), swell("whispers", 1.6, 1.8) * 0.42);
      u.holy.value = swell("holy", 0.7, 2);
      u.spot.value = swell("spotlight", 0.8, 1.2);
      u.still.value = swell("timestop", 0.12, 0.5);
      now.frozen = u.still.value > 0.3;
      const flash = of("flash");
      u.flash.value = flash ? flash.strength * Math.exp(-(clock - flash.at) * 5.5) * (soft ? 0.12 : 0.85) : 0;
      u.flare.value = Math.max(u.holy.value * 0.5, u.heat.value * 0.5, flash ? Math.exp(-(clock - flash.at) * 2) * 0.6 : 0);

      const wave = of("shockwave");
      if (wave) {
        const age = clock - wave.at;
        u.wave.value.set(wave.x ?? 0.5, 0.56, 0.06 + age * 1.05, wave.strength * Math.exp(-age * 1.5));
      } else u.wave.value.w = 0;
      const heal = of("heal");
      // The light crosses from the healer, or rises in the middle when nobody in particular is healed.
      if (heal) u.heal.value.set(0.5 + ((heal.x ?? 0.5) - 0.5) * smooth(0, 1.5, clock - heal.at), swell("heal", 0.6, 1.6));
      else u.heal.value.y = 0;
      const hit = of("hit");
      if (hit) u.hit.value.set(hit.x ?? 0.5, hit.strength * Math.exp(-(clock - hit.at) * 6));
      else u.hit.value.y = 0;

      // Hard shaking dies away; a blow only knocks once.
      const shake = of("shake"), jolt = (r: Running | undefined, force: number, fade: number) => (r ? r.strength * force * Math.exp(-(clock - r.at) * fade) : 0);
      const force = jolt(shake, 0.012, 3.4) + jolt(wave, 0.012, 3) + jolt(hit, 0.006, 8) + jolt(of("lightning"), 0.004, 3);
      now.x = Math.sin(clock * 47) * force + Math.sin(clock * 31 + 1) * force * 0.6;
      now.y = Math.sin(clock * 39 + 2) * force * 0.8;
    },

    /** Where to look in the picture instead of at `p`. `far` says how distant the things there are, if known. */
    bend(p: N, far: N = float(0)): N {
      const w: N = u.wave, away: N = p.sub(w.xy).mul(vec2(aspect, 1)), r: N = away.length(), ring: N = this.ring(p, far);
      const slice: N = read(p.y.mul(3.1), u.clock.mul(7).floor().mul(0.137)).r, tear: N = smoothstep(0.55, 0.6, slice).mul(slice.sub(0.48)).mul(u.tear).mul(0.5);
      const shimmer: N = read(p.x.mul(1.7), p.y.mul(1.2).add(u.clock.mul(0.55))).r.sub(0.5).mul(u.heat).mul(smoothstep(0, 1, p.y)).mul(0.016);
      const ice: N = (read as N)(p.x.mul(1.6), p.y.mul(0.9)).rg.sub(0.5).mul(this.rime(p)).mul(0.035);
      return p.sub(away.div(r.max(0.001)).div(vec2(aspect, 1)).mul(ring).mul(0.11))
        .add(vec2(tear.add(shimmer), 0)).add(ice)
        .add(vec2(sin(p.y.mul(7).add(u.clock.mul(1.7))), sin(p.x.mul(6).add(u.clock.mul(1.3)))).mul(u.sick).mul(0.011));
    },
    /** The wave of pressure as it passes. It takes longer to reach what is far away, so it is seen to run into the distance. */
    ring(p: N, far: N): N {
      const w: N = u.wave, front: N = p.sub(w.xy).mul(vec2(aspect, 1)).length().add(far.mul(0.3)).sub(w.z).div(0.085);
      return front.mul(front).negate().exp().mul(w.w);
    },
    /** How much ice has grown from the edges. */
    rime(p: N): N {
      const edge: N = max(abs(p.x.sub(0.5)), abs(p.y.sub(0.5)).mul(0.94)).mul(2), grow: N = read(p.x.mul(0.9).mul(aspect), p.y.mul(0.9)).r;
      return smoothstep(0, 0.3, edge.add(grow.mul(0.55)).sub(mix(float(1.6), float(0.92), u.ice))).mul(u.ice.min(0.25).mul(4));
    },
    /** How far apart red and blue slip when the picture tears. */
    slip: (u.tear as N).mul(0.007),

    /** The act's light and colour on `c`, seen at `p`. `white` is how bright white is here. */
    grade(c: N, p: N, far: N = float(0.5)): N {
      const mid: N = p.sub(0.5).mul(vec2(aspect.mul(0.62), 1)), out: N = mid.length().mul(2), up: N = p.y.oneMinus(), time: N = u.clock;
      const grey: N = luminance(c);
      // Colour drains and the edges close in with every beat.
      let v: N = mix(c, vec3(grey).mul(vec3(1.08, 0.9, 0.88)), u.drain);
      v = v.mul(smoothstep(mix(float(2.6), float(0.95), u.close), mix(float(1.4), float(0.3), u.close), out).mul(u.close).add(u.close.oneMinus()));
      // Poison.
      const queasy: N = read(p.x.mul(0.5).add(time.mul(0.03)), p.y.mul(0.5).sub(time.mul(0.05))).r;
      v = mix(v, v.mul(vec3(0.6, 1.12, 0.45)).add(vec3(0.03, 0.09, 0.01).mul(out)), u.sick.mul(smoothstep(0.25, 0.75, queasy).mul(0.65).add(out.mul(0.4))).min(0.9));
      // Time stands still.
      v = mix(v, grey.mul(vec3(0.78, 0.95, 1.18)).pow(1.12), u.still.mul(0.88));
      // One beam from above; everything else steps back.
      const cone: N = smoothstep(0.34, 0.1, abs(p.x.sub(0.5)).mul(aspect).sub(p.y.mul(0.2)));
      v = v.mul(mix(float(1), cone.mul(1.25).add(0.3), u.spot)).add(vec3(1, 0.88, 0.62).mul(cone).mul(u.spot).mul(up.mul(0.16).add(0.03)));
      // Ink crawls in from the edges, with a cold light along its rim.
      const crawl: N = read(p.x.mul(0.8).add(time.mul(0.012)), p.y.mul(0.8).sub(time.mul(0.02))).r.mul(0.7).add(read(p.x.mul(2.3), p.y.mul(2.3).add(time.mul(0.04))).r.mul(0.3));
      const reach: N = out.mul(0.75).add(crawl.mul(0.9)).sub(mix(float(1.9), float(0.92), u.ink)), ink: N = smoothstep(0, 0.16, reach).mul(u.ink.mul(6).min(1));
      v = v.mul(ink.mul(0.96).oneMinus()).add(vec3(0.34, 0.16, 0.62).mul(smoothstep(-0.07, 0, reach)).mul(smoothstep(0.1, 0, reach)).mul(u.ink).mul(0.2));
      // Frost on the glass.
      const rime: N = this.rime(p), grain: N = read(p.x.mul(aspect).mul(3.1).add(p.y), p.y.mul(3.1).sub(p.x)), needles: N = read(p.x.mul(aspect).mul(7.3).sub(p.y.mul(5)), p.y.mul(1.4).add(p.x)).g;
      const vein: N = smoothstep(0.24, 0.02, grain.b), glint: N = smoothstep(0.6, 0.75, needles.mul(0.6).add(grain.g.mul(0.4)));
      v = mix(v, v.mul(0.55).add(vec3(0.5, 0.68, 0.86).mul(needles.mul(0.5).add(0.32))), rime.mul(0.82)).add(vec3(0.75, 0.9, 1).mul(vein.mul(0.16).add(glint.mul(0.3))).mul(rime));
      // Flames below the picture, each tongue at its own pace.
      const leap: N = read(p.x.mul(0.6), time.mul(0.17)).r.mul(0.65).add(read(p.x.mul(1.7).add(0.4), time.mul(0.41)).r.mul(0.35));
      const lick: N = read(p.x.mul(1.4), up.mul(0.7).sub(time.mul(0.42))).r, flame: N = smoothstep(0.16, 0.62, leap.mul(0.75).add(lick.mul(0.75)).sub(0.22).sub(up.mul(2.1)));
      v = v.add(mix(vec3(0.95, 0.16, 0.02), vec3(1, 0.74, 0.24), flame).mul(flame).mul(u.heat)).add(vec3(0.3, 0.09, 0.02).mul(u.heat).mul(up.oneMinus()).mul(leap));
      // Light from heaven.
      const from: N = vec2(p.x.sub(0.5).mul(aspect), up.sub(1.35)), angle: N = atan(from.x, from.y.negate());
      const ray: N = smoothstep(0.22, 0.7, read(angle.mul(0.8).add(time.mul(0.006)), float(0.23)).r).mul(smoothstep(1.7, 0.2, from.length()));
      v = v.add(vec3(1, 0.9, 0.62).mul(ray.mul(0.75).add(up.mul(0.12))).mul(grey.mul(0.75).oneMinus().max(0.15)).mul(u.holy));
      // Healing, as warm light that rises where it is needed.
      const near: N = p.x.sub(u.heal.x).mul(aspect), rise: N = read(p.x.mul(1.1), up.mul(0.5).sub(time.mul(0.16))).r;
      v = v.add(mix(vec3(0.5, 0.85, 0.42), vec3(1, 0.88, 0.5), up.mul(1.6).min(1)).mul(near.mul(near).mul(-3.2).exp()).mul(smoothstep(1.1, 0, up)).mul(rise.mul(1.1).add(0.1)).mul(u.heal.y).mul(0.75));
      // A blow, on the side it came from.
      const side: N = p.x.sub(u.hit.x).mul(aspect), low: N = up.mul(1.1);
      v = v.add(vec3(0.55, 0.03, 0.02).mul(side.mul(side).add(low.mul(low)).mul(-2.6).exp()).mul(u.hit.y));
      // A flash lights near things most.
      return v.add(vec3(1, 0.95, 0.82).mul(u.flash).mul(far.mul(-0.45).add(1))).add(vec3(1, 0.93, 0.82).mul(this.ring(p, far)).mul(0.2));
    },
  };
}
export type Acts = ReturnType<typeof createActs>;
