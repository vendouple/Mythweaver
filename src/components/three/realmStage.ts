import * as THREE from "three";
import type { FateFrame } from "./FateScene";
import { buildRealm } from "./realmGeometry";
import { realmThreads } from "./realmThreads";
import { realmSky } from "./realmSky";
import { approach, smooth, type Tracker } from "./sceneKit";
import type { ThemeKey } from "./themeVisuals";

type Island = ReturnType<typeof buildRealm> & { progress: number };

// A continuous camera move across the seam between casts. Old and new
// scenery coexist in the same depth buffer and the same reflection.
export function realmStage(renderer: THREE.WebGLRenderer, tracker: Tracker, theme: ThemeKey, reduced: boolean, intro: boolean) {
  const sky = realmSky(tracker, theme);
  const land = new THREE.Scene(), sea = new THREE.Scene();
  const threads = realmThreads(tracker);
  sea.add(sky.ocean, threads.mesh);
  const camera = new THREE.PerspectiveCamera(32.8,1,.1,180);
  const realms = new Map<ThemeKey, Island>();
  const farShore = new THREE.Vector3();
  let turn = 0, lift = 0, direction = 1;
  let previous = theme;
  function resize(w:number,h:number) {
    const scale = Math.min(.58,1100/w,640/h);
    sky.mirror.setSize(Math.max(1,Math.floor(w*scale)),Math.max(1,Math.floor(h*scale)));
    camera.aspect = w/h;
  }

  function draw(t:number,dt:number,frame:FateFrame,axis:number,height:number,tilt:THREE.Vector2) {
    const { world = theme, forge, fall=0, divided=false, dawn=0, frost=0, escape=0, rift=0 } = frame;
    const u = sky.uniforms;
    let active = realms.get(world);
    if(!active) {
      const fresh = buildRealm(world);
      active = { ...fresh, progress: intro && !reduced ? 0 : 1 };
      land.add(active.group);
      realms.set(world,active);
    }
    if (previous!==world) {
      direction *= -1;
      previous = world;
    }
    const style = active.uniforms.revealMode.value;
    let retiring = 0;
    for(const [key,island] of realms) {
      if(key===world) continue;
      island.progress = reduced ? 0 : Math.max(0,island.progress-dt*.82);
      if(island.progress===0) {
        land.remove(island.group);
        island.dispose();
        realms.delete(key);
      } else retiring = Math.max(retiring,island.progress);
    }
    const duration = [2.32,2.14,1.96,2.54][style];
    if(retiring<.81) active.progress = reduced ? 1 : Math.min(1,active.progress+dt/duration);
    const progress = active.progress*forge;
    const entrance = reduced ? 0 : 1-smooth(.04,1,progress);
    const bank = [1,-.62,-1,1.28][style]*direction;
    const rate = reduced || frame.snap ? 1 : approach(dt,3.2);
    turn += ((entrance*bank*.255 + Math.sin(t*.106)*.051 + tilt.x*.14 + fall*.22) - turn)*rate;
    lift += ((entrance*(style===1 ? 1.44 : .58)+tilt.y*.44) - lift)*rate;
    const radius = 17 + 8*Math.max(0,1.24-camera.aspect) + lift*1.84;
    camera.position.set(Math.sin(turn)*radius,1.48+lift+Math.sin(t*.157)*.21,Math.cos(turn)*radius);
    camera.lookAt(0,0,0);
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8] = 1-2*axis;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld();
    // Project a distant point along the viewing direction to lock the
    // horizon and the water highlights to the moving camera.
    farShore.set(-39*Math.sin(turn),-1.94,-39*Math.cos(turn)).project(camera);
    u.horizon.value = .5+.5*farShore.y;
    u.aspect.value=camera.aspect;
    u.axis.value=axis;
    u.time.value=t;
    u.drift.value=turn;
    u.strength.value=(intro?1:smooth(.01,.38,forge))*(divided?1:1-smooth(.72,1,fall))*(1-smooth(.08,.95,escape));
    u.dawn.value=dawn;
    u.divided.value=+divided;
    u.ruin.value=fall;
    u.frost.value=frost;
    u.rift.value=rift;
    sky.tint(world,reduced ? 1 : approach(dt,2.15));
    for (const island of realms.values()) {
      const v = island.uniforms;
      v.time.value=t;
      v.source.value.set(0,height*radius*.59,0);
      v.air.value.copy(u.mid.value);
      v.fire.value.copy(u.fire.value);
      v.born.value=forge*island.progress;
      v.ruin.value=fall;
      v.splitWorld.value=+divided;
      v.dawn.value=dawn;
      v.frost.value=frost;
      v.rift.value=rift;
      v.flight.value=escape;
      island.group.visible=v.born.value>0 && (divided || fall<1);
    }
    const lines = threads.uniforms;
    lines.time.value=t;
    lines.birth.value=progress;
    lines.retreat.value=retiring;
    lines.hue.value.copy(u.fire.value);
    lines.style.value=style;
    lines.origin.value.copy(active.uniforms.source.value);
    lines.ruin.value=fall;
    lines.splitWorld.value=+divided;
    const phase = fall>0 ? fall : retiring || progress;
    lines.intensity.value=smooth(.01,.25,phase)*(1-smooth(.68,1,phase));
    threads.mesh.visible=lines.intensity.value>.003;
    u.wavePower.value=lines.intensity.value;
    // Reflect the actual animated geometry. Sea level is -1.94.
    renderer.setRenderTarget(sky.mirror);
    renderer.clear();
    if(u.strength.value>.001){
      land.scale.y=-1;
      land.position.y=-3.88;
      for (const island of realms.values()) island.uniforms.mirrored.value=1;
      renderer.render(land,camera);
      for (const island of realms.values()) island.uniforms.mirrored.value=0;
      land.scale.y=1;
      land.position.y=0;
    }
    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(sky.background,camera);
    renderer.render(land,camera);
    if(u.strength.value>.001) renderer.render(sea,camera);
    renderer.clearDepth();
  }

  return { draw, resize, dispose() { for(const island of realms.values()) island.dispose(); realms.clear(); } };
}
