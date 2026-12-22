import * as T from "three/webgpu";
import {
  screenUV,
  texture,
  uniform,
  vec2,
  vec3,
  vec4,
  mix,
  sin,
  smoothstep,
  float,
  mx_noise_float,
} from "three/tsl";
import { atmosphere, city, inks, worlds } from "./engravedCity";
import { cast, cutStone, facing, type Throw } from "./castStone";
import { canvasTexture, glowTexture, mulberry32, smooth, TAU } from "./sceneKit";
import { playSfx, type SfxName } from "@/lib/client/sfx";
import type { ThemeKey } from "./themeVisuals";
import type { FateFrame } from "./FateScene";

function river() {
  const target = new T.RenderTarget(1, 1, { samples: 4, type: T.HalfFloatType });
  const prior = new T.RenderTarget(1, 1, { type: T.HalfFloatType });
  const time = uniform(0),
    water = uniform(0.77),
    turn = uniform(1),
    flash = uniform(0),
    night = uniform(1),
    split = uniform(0),
    axis = uniform(0.5);
  const p = screenUV,
    d = p.y.sub(water).max(0),
    x = p.x.sub(axis);
  const chop = mx_noise_float(vec3(p.x.mul(52), p.y.mul(870), time.mul(0.8)));
  const swell = sin(p.y.mul(252).add(time).add(p.x.mul(16)))
    .mul(0.16)
    .add(chop);
  const reflected = vec2(p.x.add(chop.mul(0.008)), water.sub(d.mul(1.16)).add(swell.mul(d.add(0.01)).mul(0.42)));
  const light = texture(target.texture, reflected).rgb;
  const foam = swell
    .sub(0.24)
    .max(0)
    .mul(float(1).sub(x.abs().mul(6)).max(0))
    .mul(1.4);
  const lake = light
    .mul(vec3(0.42, 0.59, 0.72))
    .add(vec3(0.005, 0.014, 0.034))
    .add(vec3(1, 0.65, 0.28).mul(foam));
  const image = mix(texture(target.texture, p).rgb, lake, smoothstep(water.sub(0.002), water.add(0.002), p.y));
  const line = p.x.add(p.y.sub(0.34).abs().mul(0.47)).sub(turn.mul(1.75)).add(0.19);
  const fade = smoothstep(-0.095, 0.095, line);
  const seam = x.abs().div(p.y.sub(0.34).abs().add(0.04)).mul(27);
  const crack = float(1).sub(seam).max(0).mul(split);
  const old = mix(
    texture(prior.texture, p.add(vec2(turn.mul(0.044), turn.mul(0.013)))).rgb,
    texture(prior.texture, reflected).rgb.mul(vec3(0.42, 0.59, 0.72)),
    smoothstep(0.783, 0.787, p.y),
  );
  const colour = mix(image, old, fade)
    .mul(night)
    .add(vec3(1, 0.63, 0.25).mul(flash.add(crack).add(line.abs().mul(-32).exp().mul(0.46))));
  const material = new T.NodeMaterial();
  material.fragmentNode = vec4(colour, 1);
  const quad = new T.QuadMesh(material);
  return { target, prior, quad, material, time, water, turn, night, flash, split, axis };
}

export async function atlasStage(
  mount: HTMLElement,
  theme: ThemeKey,
  mode: string,
  reduced: boolean,
  signal: AbortSignal,
) {
  if (signal.aborted) return;
  const renderer = new T.WebGPURenderer({ antialias: true, forceWebGL: location.search.includes("webgl=1") });
  await renderer.init();
  if (signal.aborted) {
    renderer.dispose();
    return;
  }
  const menu = mode === "menu",
    ending = mode === "ending",
    weave = mode === "weave";
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(44, 1, 0.08, 140);
  const sky = atmosphere(theme);
  scene.background = sky;
  let district = city(theme),
    key = theme;
  const fog = new T.FogExp2("#" + inks[key][1], 0.021);
  scene.fog = fog;
  const sun = new T.DirectionalLight(0xffd2a1, 3.1);
  sun.position.set(-9, 8, 2);
  const edge = new T.DirectionalLight(0xa9dfff, 2);
  edge.position.set(4, 2, -6);
  const aura = new T.PointLight(0xffad4d, 110, 16, 2);
  scene.add(district.group, sun, edge, aura, new T.HemisphereLight(0xc2d9ff, 0x55394b, 1.24));
  const { geometry, map } = cutStone();
  const gem = new T.MeshStandardMaterial({
    map,
    roughness: 0.34,
    metalness: 0.28,
    emissiveMap: map,
    emissive: 0xffcb75,
    emissiveIntensity: 0.26,
    fog: false,
  });
  const die = new T.Mesh(geometry, gem);
  const glow = glowTexture();
  const flare = (color: number) =>
    new T.Sprite(
      new T.SpriteMaterial({
        map: glow,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        color,
        fog: false,
      }),
    );
  const halo = flare(0xffaf55),
    spark = flare(0xffc672);
  const scratch = canvasTexture(1024, 1024, (c) => {
    const rand = mulberry32(712);
    c.fillStyle = "#142034";
    c.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 70000; i++) {
      c.fillStyle = rand() < 0.5 ? "#748d992c" : "#00031145";
      c.fillRect(rand() * 1024, rand() * 1024, rand() * 10, rand() * 1.7);
    }
    c.translate(512, 512);
    c.strokeStyle = "#ddae644a";
    for (let i = 0; i < 86; i++) {
      c.beginPath();
      const y = rand() * 1000 - 500;
      c.moveTo(-512, y);
      c.bezierCurveTo(-300, y + 180 * Math.cos(y * 0.015), 280, y - 190, 512, y - 67);
      c.stroke();
    }
    c.strokeStyle = "#d09d56";
    c.fillStyle = "#deb76f";
    for (const r of [168, 174, 190, 265, 268]) {
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.stroke();
    }
    for (let i = 0; i < 180; i++) {
      c.rotate(TAU / 180);
      c.fillRect(0, 177, 1.3, i % 5 ? 4 : 10);
    }
  });
  const slate = new T.Mesh(
    new T.CircleGeometry(7.5, 144),
    new T.MeshStandardMaterial({
      map: scratch,
      roughness: 0.33,
      metalness: 0.42,
      transparent: true,
      opacity: 0.89,
    }),
  );
  slate.rotation.x = -Math.PI / 2;
  const reflection = new T.Group();
  const reflectedDie = new T.Mesh(geometry, gem);
  reflection.add(reflectedDie);
  reflection.scale.y = -1;
  scene.add(reflection);
  slate.renderOrder = -1;
  const shadow = new T.Mesh(
    new T.PlaneGeometry(3.7, 3.7),
    new T.MeshBasicMaterial({ map: glow, color: 0, transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  const wave = new T.Mesh(
    new T.RingGeometry(0.992, 1, 100),
    new T.MeshBasicMaterial({ color: 0xffca84, transparent: true, depthWrite: false }),
  );
  wave.rotation.x = -Math.PI / 2;
  scene.add(die, halo, spark, slate, shadow, wave);
  const fx = river(),
    random = mulberry32(444);
  const motes = new T.InstancedMesh(
    new T.SphereGeometry(1, 5, 4),
    new T.MeshBasicMaterial({ color: 0xffd49c }),
    280,
  );
  const seeds = Array.from({ length: motes.count }, () => [
    random() * 27 - 14,
    random() * 14,
    random() * 13,
    random(),
  ]);
  scene.add(motes);
  const tmp = new T.Object3D();
  const tracer = new T.InstancedMesh(
    new T.SphereGeometry(1, 6, 4),
    new T.MeshBasicMaterial({ color: 0xffdc80, fog: false }),
    170,
  );
  const ruins = new T.InstancedMesh(
    new T.TetrahedronGeometry(1),
    new T.MeshLambertMaterial({ color: 0xa57c57 }),
    210,
  );
  scene.add(tracer, ruins);
  let width = 1,
    height = 1;
  function size() {
    width = mount.clientWidth || 1;
    height = mount.clientHeight || 1;
    camera.aspect = width / height;
    const ratio = Math.min(devicePixelRatio, 1.6, Math.sqrt(2900000 / (width * height)));
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    fx.target.setSize(Math.floor(width * ratio), Math.floor(height * ratio));
    fx.prior.setSize(fx.target.width, fx.target.height);
  }
  size();
  let take: Throw | undefined,
    age = 0,
    selected = 20,
    free = false,
    turn = 1,
    request = 0,
    special = 0,
    hit = -1,
    prevForge = 0,
    lastFall = 0,
    lastDawn = 0,
    lastSeat: string | undefined;
  let lastT = 0,
    journey = 0,
    visible = false,
    pending = false;
  let audio = new AbortController();
  const hush = () => {
    audio.abort();
    audio = new AbortController();
  };
  if (menu) window.addEventListener("myth:hush", hush);
  const voice = (name: SfxName, gain = 0.64) => {
    if (signal.aborted) return;
    try {
      if (menu && localStorage.getItem("mythweaver.portalSound") !== "1") return;
    } catch {
      return;
    }
    playSfx(name, gain, audio.signal);
  };
  async function launch(n: number | null, flick = 0) {
    const id = ++request;
    pending = true;
    const next = await cast([n], flick);
    if (id !== request || signal.aborted) return;
    pending = false;
    take = next;
    age = n == null && !reduced ? -0.95 : 0;
    hit = -1;
    free = n === null;
    special = 0;
    if (free) voice("d20-lift");
  }
  const initial = worlds.indexOf(theme) + 1 || 20;
  selected = initial;
  if (menu && !reduced)
    await launch(initial).catch(() => {
      pending = false;
    });
  if (ending && !reduced && mount.dataset.verdict)
    await launch(Number(mount.dataset.verdict)).catch(() => {
      pending = false;
    });
  function roll(e: Event) {
    const flick = (e as CustomEvent<number>).detail;
    if (!pending && (!take || age >= 2))
      void launch(null, flick)
        .then(() => {
          if (reduced && previous) render(...previous);
        })
        .catch(() => {
          pending = false;
        });
  }
  if (menu) window.addEventListener("myth:roll", roll);
  const at = new T.Vector3(),
    from = new T.Quaternion(),
    spin = new T.Quaternion();
  const render = (t: number, dt: number, f: FateFrame) => {
    if (signal.aborted) return;
    const { fall = 0, frost = 0, dawn = 0, rift = 0, escape = 0, aside = 0 } = f;
    const world = f.world ?? theme;
    if (f.snap) hush();
    if (world !== key) {
      if (!free) hush();
      request++;
      pending = false;
      if (visible && !reduced && (!free || age < 2)) {
        renderer.setRenderTarget(fx.prior);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        turn = 0;
      }
      district.dispose();
      scene.remove(district.group);
      const previous = key;
      key = world;
      district = city(key);
      scene.add(district.group);
      (scene.background as T.Texture).dispose();
      scene.background = atmosphere(key);
      fog.color.set("#" + inks[key][1]);
      if (!free || age < 2) {
        selected = worlds.indexOf(key) + 1 || 20;
        special = 0;
        take = undefined;
      }
      free = false;
      if (!take) voice(previous === "gothic" && key === "cyberpunk" ? "bell" : "facet-pass");
    }
    const before = turn;
    turn = Math.min(1, turn + dt / 2.48);
    if (before < 0.55 && turn >= 0.55) voice(inks[key][4]);
    if (before < 0.84 && turn >= 0.84 && key === "cyberpunk") voice("rail-doors");
    if (!f.snap && !reduced) {
      if (f.arrival != null && f.arrival < 0.15 && lastT > 0 && t - lastT > 0 && journey <= 0) {
        voice("gold-trace");
        journey = 0.8;
      }
      if (weave && prevForge < 0.1 && f.forge >= 0.1) voice("seal-open");
      if (weave && prevForge < 0.45 && f.forge >= 0.45) voice("stone-rise");
      if (weave && prevForge < 0.98 && f.forge >= 0.98) voice("keystone");
      if (ending) {
        for (const [start, cue] of [
          [0.04, "d20-fracture"],
          [0.18, "gold-retract"],
          [0.29, "arch-strain"],
          [0.42, "arch-failure"],
          [0.57, "debris"],
          [0.78, "world-fold"],
        ] as const)
          if (lastFall < start && fall >= start) voice(cue);
        if ((escape || frost || rift) && lastDawn < 0.8 && Math.max(escape, frost, rift) >= 0.8)
          voice(escape ? "wind-gust" : rift ? "rift-open" : "time-hold");
        if (lastDawn < 0.38 && dawn >= 0.38) voice("thread-release");
        if (f.seat && lastSeat !== f.seat) voice("star-pin", 0.42);
        if (!f.seat && lastSeat) voice("constellation-link", 0.35);
      }
    }
    lastFall = fall;
    lastDawn = Math.max(dawn, escape, frost, rift);
    prevForge = f.forge;
    lastSeat = f.seat;
    lastT = t;
    journey = Math.max(0, journey - dt);
    const small = menu
        ? matchMedia("(max-width:760px) and (orientation:portrait)").matches
        : camera.aspect < 1.14,
      axis = small ? 0.5 : menu ? 0.702 : 0.5 + aside * 0.22;
    const prev = age;
    age = ending ? t : age + dt;
    if (ending && f.snap && take) {
      hit = take.hits.filter((h) => h.step <= age * 0.5 * take!.length).length - 1;
      selected = take.result[0];
    }
    if (reduced) age = 10;
    if (take && prev < 0 && age >= 0) voice("d20-release");
    if (take && age >= 2 && prev < 2 && !f.snap) {
      selected = take.result[0];
      if (free) {
        const next = worlds[selected - 1] ?? (selected === 20 ? "none" : key);
        if (selected === 18 || selected === 19) {
          special = selected;
          voice(selected === 18 ? "eclipse" : "meteor-pass");
        }
        window.dispatchEvent(new CustomEvent("myth:land", { detail: next }));
        if (key === next) free = false;
      }
      if (!reduced) voice("d20-seat");
    }
    if (take && !f.snap && prev < 2.24 && age >= 2.24 && !reduced) voice("gold-trace");
    if (take && !f.snap && prev < 2.78 && age >= 2.78 && !reduced) voice("portal");
    if (take && !f.snap && prev < 3.56 && age >= 3.56 && !reduced) voice(inks[key][4], 0.46);
    if (!menu && !ending && !reduced && prev < 1.7 && age >= 1.7) voice(inks[key][4], 0.48);
    if (menu && take && !f.snap && prev < 4.65 && age >= 4.65 && !reduced) voice("keystone");
    const rise = take ? (age < 0 ? 1 - smooth(-0.95, 0, age) : smooth(2.3, 4.75, age)) : 1;
    if (ending && age < 2 && take) selected = take.result[0];
    const intro = menu ? rise : reduced || ending ? 1 : smooth(0, 3.25, t);
    const build =
      menu && take
        ? age < 0
          ? rise
          : smooth(2.38, 5.1, age)
        : weave
          ? f.forge
          : ending
            ? f.forge
            : 0.25 + 0.75 * intro;
    const air = 1 - frost,
      drift = reduced ? 0 : Math.sin(t * 0.127) * air;
    district.animate(t, build, fall, !!f.divided);
    district.group.visible = rise > 0.001;
    district.group.position.x = (1 - smooth(0.1, 1, turn)) * (key === "cyberpunk" ? -3 : 2);
    district.group.position.z = (1 - intro) * 2;
    const roll = take && age < 4.75;
    slate.visible = shadow.visible = !!roll && rise < 0.64;
    slate.material.opacity = 0.89 * (1 - smooth(0.32, 0.64, rise));
    reflection.visible = slate.visible && rise < 0.19;
    wave.visible = false;
    const distance = 22 + Math.max(0, 1 - camera.aspect) * 5;
    const arrival = (1 - intro) * rise;
    const arc = worlds.indexOf(key) * 1.74;
    camera.position.set(
      drift * 0.73 * rise + arrival * 4 * Math.cos(arc),
      5.85 - rise * 1.85 + arrival * (2 + Math.sin(arc)),
      6.15 + (distance - 6.15) * rise,
    );
    at.set(0, 1.02 + 2.98 * rise, 0);
    const desired = ending ? (f.target ?? (take ? selected : initial)) : selected;
    const h = menu ? 0.25 : mode === "lobby" ? 0.32 : weave ? 0.36 : 0.33 + (small ? -0.12 : 0.08) * aside;
    const depth = distance - 1;
    const worldPos = new T.Vector3(0, 4 + (0.5 - h) * depth * 0.808 + drift * 0.14, 1 - escape * 48);
    const scale = depth * 0.116 * Math.min(1, camera.aspect * 1.26);
    if (roll && take) {
      take.sample(0, age / 2, die);
      const end = take.tracks[0][take.length].p;
      const follow = (age < 0 ? 0 : smooth(0, 1.6, age)) * (1 - rise);
      at.x = end.x * follow;
      at.z = end.z * follow;
      camera.position.x += at.x;
      camera.position.z += at.z;
      slate.position.set(end.x, 0, end.z);
      shadow.position.set(die.position.x, 0.014, die.position.z);
      shadow.material.opacity = Math.min(0.76, 0.84 / die.position.y) * (1 - smooth(0, 0.45, rise));
      const first = take.hits[0];
      if (first) {
        const elapsed = age - (2 * first.step) / take.length;
        if (elapsed > 0 && elapsed < 1) {
          const pos = take.tracks[0][first.step].p;
          wave.position.set(pos.x, 0.02, pos.z);
          wave.visible = true;
          wave.scale.setScalar(0.3 + elapsed * 3);
          wave.material.opacity = 1 - elapsed;
        }
      }
      while (take.hits[hit + 1]?.step <= age * 0.5 * take.length) {
        const event = take.hits[++hit];
        voice(
          hit === 0
            ? "d20-strike-01"
            : event.power > 5
              ? "d20-strike-02"
              : hit % 2
                ? "d20-edge-01"
                : "d20-edge-02",
          hit ? 0.45 : 0.9,
        );
        if (!hit) voice("d20-ripple", 0.29);
        if (hit === 1 && event.power > 2) voice("d20-skid", 0.27);
        if (hit === take.hits.length - 1 && hit > 1) voice("d20-rock", 0.32);
      }
      die.position.lerp(worldPos, rise);
      die.quaternion.slerp(facing(selected), rise);
    } else {
      die.position.copy(worldPos);
      from.setFromEuler(
        new T.Euler(0.17 * Math.cos(t * 0.56) * air, 0.29 * Math.sin(t * 0.43) * air + 0.045, 0.09 * drift),
      );
      if (ending && !take && f.target == null) from.setFromEuler(new T.Euler(t * air * 0.48, t * air, 0.12));
      spin.copy(from).multiply(facing(desired));
      if (reduced || f.snap || !visible) die.quaternion.copy(spin);
      else die.quaternion.slerp(spin, 1 - Math.exp(-dt * 5));
    }
    die.scale.setScalar((1 + (scale - 1) * rise) * (1 - 0.74 * dawn + 0.16 * (f.pulse ?? 0)));
    if (reflection.visible) {
      reflectedDie.position.copy(die.position);
      reflectedDie.quaternion.copy(die.quaternion);
      reflectedDie.scale.copy(die.scale).multiplyScalar(1 - smooth(0.02, 0.19, rise));
    }
    camera.lookAt(at);
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8] = 1 - 2 * axis;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    const bg = scene.background as T.Texture;
    bg.repeat.x = Math.min(1, camera.aspect * 0.44);
    bg.offset.x = 0.5 - axis * bg.repeat.x + drift * 0.012;
    bg.wrapS = T.MirroredRepeatWrapping;
    halo.position.copy(die.position);
    halo.position.z -= 2.85;
    halo.scale.setScalar(15 + 5 * dawn);
    halo.material.color.set(f.seat ?? "#" + inks[key][2]);
    halo.material.opacity = rise * (0.67 + 0.25 * Math.sin(t * 0.64));
    spark.position.copy(die.position);
    spark.position.y -= die.scale.x * 0.93;
    spark.position.z += 0.5;
    spark.scale.setScalar(2 + 5 * (f.pulse ?? 0));
    spark.material.opacity = rise * 0.85;
    gem.emissive.set(fall > 0.2 ? 0xff3914 : frost > 0.5 ? 0x55ccff : 0xffbd68);
    gem.emissiveIntensity = 0.22 + fall * 0.7 + rift + Math.sin(rise * Math.PI) * 0.9;
    aura.position.copy(die.position);
    aura.position.y -= 2.2;
    aura.intensity = rise * (125 + 360 * dawn + 85 * (f.pulse ?? 0));
    // A seam travels from the die to the crown of the arch, then along the parapet.
    const line = f.arrival ?? (weave ? f.forge : fall > 0.15 ? 1 - fall : take ? smooth(3.1, 5.3, age) : turn);
    tracer.visible = rise > 0.25 && line > 0 && line < 1;
    if (tracer.visible) {
      for (let i = 0; i < tracer.count; i++) {
        const u = i / tracer.count,
          s = smooth(0.37, 1, u),
          v = Math.min(1, u / 0.38),
          w = i % 2 ? 1 : -1;
        tmp.position.set(
          die.position.x * (1 - v) + w * (s * 11 + 0.04),
          die.position.y * (1 - v) + 3.22 * v + Math.sin(u * 18) * 0.045,
          die.position.z * (1 - v) + 5.24 * v,
        );
        tmp.scale.setScalar(0.054 * smooth(0, 0.04, line - u) * (1 - smooth(0.18, 0.48, line - u)));
        tmp.rotation.set(0, 0, 0);
        tmp.updateMatrix();
        tracer.setMatrixAt(i, tmp.matrix);
      }
      tracer.instanceMatrix.needsUpdate = true;
    }
    ruins.visible = fall > 0.19 && fall < 0.99;
    if (ruins.visible) {
      for (let i = 0; i < ruins.count; i++) {
        const [x, y, z, s] = seeds[i],
          u = smooth(0.19 + s * 0.33, 0.84 + s * 0.15, fall);
        tmp.position.set(
          (f.divided ? -Math.abs(x) : x) * 0.64 * (1 - u),
          3.1 + y * 0.33 + u * (5 - y * 0.22) - Math.sin(u * TAU) * 1.35,
          4 + z * 0.34 - u * 5,
        );
        tmp.rotation.set(u * 5, i + u * 13, z + u * 4);
        tmp.scale.setScalar(0.3 * (0.2 + s) * Math.sin(Math.PI * u));
        tmp.updateMatrix();
        ruins.setMatrixAt(i, tmp.matrix);
      }
      ruins.instanceMatrix.needsUpdate = true;
    }
    const rain = key === "cyberpunk" || key === "noir" || key === "horror";
    motes.visible = rise > 0.3;
    seeds.forEach(([x, y, z, s], i) => {
      const speed = rain ? -7 : fall > 0.3 ? -2 : 0.26;
      const u = t * (1 - frost * 0.97);
      tmp.position.set(x + Math.sin(u * 0.3 + i) * 0.6, (y + ((u * speed * (0.6 + s)) % 14) + 14) % 14, z);
      const size = 0.004 + 0.019 * s ** 3;
      tmp.scale.set(size, rain || special === 19 ? size * 9 : size, size);
      tmp.rotation.set(0, 0, 0);
      tmp.rotation.z = special === 19 ? -0.89 : 0.14;
      tmp.updateMatrix();
      motes.setMatrixAt(i, tmp.matrix);
    });
    motes.instanceMatrix.needsUpdate = true;
    fx.time.value = t;
    fx.water.value = 1.14 - 0.355 * rise;
    fx.axis.value = axis;
    fx.turn.value = turn;
    fx.flash.value = Math.sin(rise * Math.PI) ** 12 * 0.35 + dawn * 0.065;
    fx.night.value = (special === 18 ? 0.23 : 1) * (1 - (f.divided ? 0.32 : 0.92) * smooth(0.32, 1, fall));
    fx.split.value = rift * 3;
    renderer.setRenderTarget(fx.target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    fx.quad.render(renderer);
    if (!visible) {
      visible = true;
      mount.dataset.backend = renderer.coordinateSystem === T.WebGPUCoordinateSystem ? "webgpu" : "webgl2";
      mount.appendChild(renderer.domElement);
    }
  };
  let previous: Parameters<typeof render> | undefined;
  const observer = new ResizeObserver(() => {
    size();
    if (previous && reduced) render(...previous);
  });
  observer.observe(mount);
  function dispose() {
    window.removeEventListener("myth:roll", roll);
    window.removeEventListener("myth:hush", hush);
    audio.abort();
    observer.disconnect();
    scene.remove(district.group);
    district.dispose();
    scene.traverse((obj) => {
      if (obj !== reflectedDie && (obj instanceof T.Mesh || obj instanceof T.Sprite)) {
        obj.geometry.dispose();
        obj.material.dispose();
      }
    });
    tracer.dispose();
    ruins.dispose();
    motes.dispose();
    map.dispose();
    glow.dispose();
    scratch.dispose();
    (scene.background as T.Texture).dispose();
    fx.target.dispose();
    fx.prior.dispose();
    fx.material.dispose();
    delete mount.dataset.backend;
    renderer.domElement.remove();
    renderer.dispose();
  }
  if (signal.aborted) {
    dispose();
    return;
  }
  return {
    draw(...args: Parameters<typeof render>) {
      previous = args;
      render(...args);
    },
    dispose,
  };
}
