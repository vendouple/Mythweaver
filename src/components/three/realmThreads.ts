import * as THREE from "three";
import type { Tracker } from "./sceneKit";

// Parameterised ribbons join the die to the forming landscape. The phase
// runs in reverse for departing worlds and for the final unwinding.
export function realmThreads(tracker: Tracker) {
  const uniforms = {
    time: {value:0}, origin: {value:new THREE.Vector3()}, hue: {value:new THREE.Color()},
    birth: {value:0}, retreat: {value:0}, ruin: {value:0}, splitWorld: {value:0},
    style: {value:0}, intensity: {value:0}
  };
  const geometry = tracker.track(new THREE.InstancedBufferGeometry());
  const base = tracker.track(new THREE.PlaneGeometry(1,1,128,1));
  geometry.index = base.index;
  geometry.setAttribute("position",base.attributes.position);
  geometry.setAttribute("uv",base.attributes.uv);
  geometry.instanceCount = 14;
  const material = tracker.track(new THREE.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide,
    vertexShader: `
      uniform vec3 origin;
      uniform float time, style, birth, retreat, ruin, splitWorld;
      varying vec2 vUv;
      varying float seed, pulse;
      vec3 strand(float a,float s,float p) {
        float spread = 2.65 + 2.8*s;
        float bend = sin(p*3.14159);
        float theta = a+p*(1.45+style*.22) + .15*sin(time*1.45+a);
        float r = spread*pow(p,.91);
        vec3 end = vec3(cos(theta)*r, mix(origin.y,-1.93,p), sin(theta)*r);
        end.y += bend*(.45 + 1.2*s);
        if(style==1.) end.y -= bend*1.65;
        if(style==2.) {
          end.x = mix(end.x, (s-.5)*11.*p, p);
          end.y += bend*cos(p*5.+a)*.63;
        }
        if(style==3.) end.xz = mat2(cos(4.*p),sin(4.*p),-sin(4.*p),cos(4.*p))*end.xz;
        if(splitWorld>.5 && ruin>0.) end.x=-abs(end.x);
        return end;
      }
      void main(){
        float i = float(gl_InstanceID);
        seed = fract(i*.618+.17);
        float a = i*2.4;
        float p = uv.x;
        vUv = uv;
        vec3 at = strand(a,seed,p);
        vec3 tangent = strand(a,seed,p+.002)-at;
        vec3 across = normalize(cross(cameraPosition-at,tangent));
        float phase = mix(birth,retreat,step(.001,retreat));
        phase = mix(phase,1.-ruin,step(.001,ruin));
        float head = phase*1.55-.34*seed;
        pulse = exp(-abs(head-p)*11.);
        at += across*(uv.y-.5)*(.16+seed*.15+pulse*.34);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(at,1.);
      }`,
    fragmentShader: `
      uniform vec3 hue;
      uniform float intensity, time, ruin;
      varying vec2 vUv;
      varying float seed, pulse;
      void main(){
        float d = abs(vUv.y-.5);
        float glimmer = .67+.33*sin(vUv.x*31.-time*4.+seed*6.);
        float edge = smoothstep(.09,.27,vUv.x)*(1.-smoothstep(.82,.999,vUv.x));
        float filament = exp(-d*74.)+.22*exp(-d*9.);
        float light = edge*intensity*(.73+1.68*pulse)*glimmer;
        vec3 color=mix(hue,vec3(1.,.75,.29),seed);
        color=mix(color,vec3(1.,.29,.09),ruin);
        gl_FragColor=vec4(color+vec3(.22)*pulse,filament*light);
      }`
  }));
  material.forceSinglePass=true;
  const mesh = new THREE.Mesh(geometry,material);
  mesh.frustumCulled=false;
  mesh.renderOrder=5;
  return {mesh, uniforms};
}
