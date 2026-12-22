import * as THREE from "three";
import { hashString, mulberry32, createTracker } from "./sceneKit";
import type { ThemeKey } from "./themeVisuals";
import { buildLandmarks } from "./realmLandmarks";

// The forge operates on individual structural parts. The instance matrix
// stays at the finished pose. Moving towards the die is reversible and
// deterministic, even when the viewer rewinds or changes worlds mid-roll.
const vertex = `
attribute vec4 motion;
#ifdef AURA
  varying vec2 vUv;
#endif
uniform vec3 source;
uniform float born, ruin, splitWorld, rift, time, flight, revealMode;
varying vec3 vColor, vNormal, vPoint;
varying float vGlow, vHeat, vSeed;
mat2 turn(float a) { return mat2(cos(a),sin(a),-sin(a),cos(a)); }
void main() {
  vec3 origin = instanceMatrix[3].xyz;
  vec3 piece = mat3(instanceMatrix) * position;
  vec3 n = normalize(mat3(instanceMatrix) * normal);
  float seed = motion.x;
  float radial = length(origin.xz)*.065;
  float level = clamp((origin.y+2.)*.19,0.,1.);
  float phase = level*.45 + radial*.24;
  if (revealMode==1.) phase = clamp(radial*.77 + (1.-level)*.12,0.,.55);
  if (revealMode==2.) phase = clamp((origin.x+6.)*.037 + level*.13,0.,.56);
  if (revealMode==3.) phase = .15 + .2*sin(atan(origin.x,origin.z)+level*3.) + level*.2;
  float start = clamp(phase+seed*.105,0.,.66);
  float rising = 1.-smoothstep(start, start+.33, born);
  float broken = smoothstep(.65-start*.86, .99-start*.86, ruin);
  if (splitWorld>.5 && origin.x>0.) broken=0.;
  float k = max(broken,rising);
  float twist = k*(seed-.5)*6.;
  float arc = sin(3.14159*k);
  // Shared ship heave, cloth ripple, water, and independent orbits.
  if (motion.z == 1.) {
    origin.y += sin(time*.76)*.055 + .032*cos(time*1.42) * origin.x;
    origin.x += sin(time*.25)*.35;
    if(position.x != 0. && abs(normal.z)>.8) piece.z *= 1.+.09*sin(time*2.1+origin.x);
  }
  if (motion.z == 2.) piece.z += .065*sin(time*3.+piece.x*12.)*(.5+position.x);
  if (motion.z == 3.) origin.y += .025*sin(seed*53.+time*3.);
  if (motion.z == 4.) {
    origin.xz = turn(time*motion.w)*origin.xz;
    piece.xz = turn(time*motion.w)*piece.xz;
    n.xz = turn(time*motion.w)*n.xz;
  }
  if (motion.z == 5.) {
    float ang = time * .74;
    vec2 pivot = vec2(motion.w, .46);
    origin.xy = turn(ang)*(origin.xy-pivot)+pivot;
    piece.xy = turn(ang)*piece.xy;
  }
  if (motion.z == 6.) {
    origin.x += .62*sin(time*.27);
    origin.y += .12*cos(time*.8);
  }
  if (motion.z == 7.) {
    float cycle = fract(.043*time+motion.w);
    origin.y += 8.*cycle;
    origin.x += .4*sin(time*.68+motion.w*15.)+cycle*1.82;
  }
  if (motion.z == 8.) {
    float cycle = fract(.036*time+abs(motion.w));
    float flap = sin(time*5.+abs(motion.w)*46.);
    piece.xy = turn(sign(motion.w)*(.24+.42*flap))*piece.xy;
    origin.y += .06*flap + .43*sin(cycle*6.28);
    origin.x += cycle*23.-11.5;
  }
  if (motion.z == 9.) {
    origin.x = mod(origin.x+time*sign(motion.w)*1.64+2.3,4.6)-2.3;
  }
  if (motion.z == 10.) {
    origin.xy += vec2(3.65*sin(time*.32),.3*cos(time*.65));
  }
  piece.xy = turn(twist)*piece.xy;
  piece.xz = turn(twist*.68)*piece.xz;
  n.xy = turn(twist)*n.xy;
  n.xz = turn(twist*.68)*n.xz;
  // Confine long-distance pieces to the back of the stage. Near the
  // die, scenery tapers to sparks moving along the same spiral.
  float path = atan(origin.x,origin.z) + 4.7*k + seed*.27;
  float bend = 1.36 + .15*revealMode;
  vec3 pos = mix(origin,source,k);
  pos.xz += vec2(cos(path),sin(path))*arc*bend;
  pos.y += arc*(.34+seed*.47);
  float solid = 1.-smoothstep(0.,.41,k);
  float spark = 1.-smoothstep(.65,1.,k);
  #ifdef AURA
    float size = .19 + min(.65,length(instanceMatrix[0].xyz)*3.5);
    pos += vec3(position.xy*size*spark, .037);
    vUv=uv;
  #else
    pos += mix(normalize(piece+vec3(.0001))*.023*spark, piece,solid);
  #endif
  pos.x += sign(origin.x)*rift*(.35+.75*seed);
  pos.y += rift*(seed-.5)*1.3;
  pos = mix(pos,vec3(.0,1.3,-96.)+pos*.2,flight);
  if(k>.999) pos.z=100.;
  vNormal=n;
  vPoint=pos;
  vGlow=motion.y;
  vColor=instanceColor;
  vHeat=1.-solid;
  vSeed=seed;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
}`;

const fragment = `
uniform float time, dawn, frost, ruin, splitWorld, rift, mirrored;
uniform vec3 air, fire;
varying vec3 vColor, vNormal, vPoint;
varying float vGlow, vHeat, vSeed;
void main() {
  if (mirrored>.5 && vPoint.y < -1.94) discard;
  vec3 normal=normalize(vNormal);
  vec3 sun=normalize(vec3(-vPoint.x*.38,.48,-1.));
  float key=max(0.,dot(normal,sun));
  float fill=max(0.,dot(normal,normalize(vec3(-.76,.88,.48))));
  float rim=pow(1.-abs(dot(normal,normalize(cameraPosition-vPoint))),3.);
  float side=splitWorld>.5 ? step(0.,vPoint.x) : 1.;
  vec3 albedo=vColor*(.84+vSeed*.32);
  float ao=.62+.38*smoothstep(-1.94,-.75,vPoint.y);
  vec3 c=albedo*(vec3(.24,.29,.46)+fill*vec3(.46,.39,.47)+key*.69)*ao;
  c+=fire*(.69*key*key+.13*rim)*ao;
  c*=.77+.23*smoothstep(-1.5,.26,vPoint.y);
  c+=.16*air*pow(max(0.,normal.y),4.);
  // Grazing sun on the upper facets and a cool falloff down to the sea.
  c+=fire*.112*max(normal.y,0.)*smoothstep(-1.72,.85,vPoint.y);
  c+=fire*.085*max(0.,dot(normal,normalize(vec3(-vPoint.x,2.,.1))))*smoothstep(-1.5,-.2,vPoint.y);
  c+=air*(.06+.07*normal.y);
  c+=fire*dawn*side*(.15+max(normal.y,0.)*.16);
  c=mix(c,albedo*vec3(.82,.22,.1),ruin*(1.-splitWorld*side));
  float distanceFog=smoothstep(.12,12.,-vPoint.z);
  c=mix(c,mix(air,fire,.34),distanceFog*.87);
  c += .085*fire*exp(-abs(vPoint.x)*.7)*smoothstep(1.,3.,-vPoint.z);
  c+=air*.17*exp(-max(0.,vPoint.y+1.94)*4.);
  float lamp=.89+.11*sin(time*2.2+vSeed*80.);
  if (vGlow>0.) c=mix(c,vColor*(.95+.32*lamp),min(1.,vGlow));
  if (vGlow>1.5) c*=.7+.3*sin(vPoint.y*13.+time*4.+vSeed*14.);
  c=mix(c,mix(fire,vec3(1.,.27,.07),ruin)*1.22,vHeat);
  c+=vec3(.34,.1,.75)*rift*exp(-abs(vPoint.x)*.8);
  c=mix(c, vec3(.6,.84,1.)*(dot(c,vec3(.24,.61,.15))+.11),frost);
  gl_FragColor=vec4(c,1.);
}`;

const primitives = {
  block: () => new THREE.BoxGeometry(),
  cylinder: () => new THREE.CylinderGeometry(.5,.5,1,10),
  spire: () => new THREE.ConeGeometry(.5,1,9),
  roof: () => new THREE.ConeGeometry(.707,1,4).rotateY(Math.PI*.25),
  stone: () => new THREE.DodecahedronGeometry(.54),
  shard: () => new THREE.OctahedronGeometry(.56),
  globe: () => new THREE.SphereGeometry(.5,20,14),
  hoop: () => new THREE.TorusGeometry(.5,.013,6,64),
  canvas: () => {
    const g = new THREE.PlaneGeometry(1,1,10,5);
    const p = g.getAttribute("position");
    for (let i=0;i<p.count;i++) {
      const x=p.getX(i), y=p.getY(i);
      p.setXYZ(i,x*(1.-y*.32),y,.23*Math.cos(x*Math.PI)*Math.cos(y*Math.PI*.74));
    }
    g.computeVertexNormals();
    return g;
  }
};

type Shape = keyof typeof primitives;
type Part = { matrix: THREE.Matrix4; tint: THREE.Color; data: number[] };
export type Place = (type: Shape, x: number, y: number, z: number, w: number, h: number, d: number, tint: string,
  glow?: number, rz?: number, ry?: number, rx?: number, rig?: number, rate?: number) => void;

export function buildRealm(key: ThemeKey) {
  const tracker = createTracker();
  const group = new THREE.Group();
  const rand = mulberry32(hashString(key) ^ 3131);
  const parts = new Map<Shape, Part[]>();
  const pose = new THREE.Object3D();
  const put: Place = (type,x,y,z,w,h,d,tint,glow=0,rz=0,ry=0,rx=0,rig=0,rate=0) => {
    pose.position.set(x,y,z);
    pose.rotation.set(rx,ry,rz);
    pose.scale.set(w,h,d);
    pose.updateMatrix();
    const list = parts.get(type) || [];
    list.push({ matrix: pose.matrix.clone(), tint: new THREE.Color(tint).convertLinearToSRGB(), data: [rand(),glow,rig,rate] });
    parts.set(type,list);
  };
  const uniforms = {
    source: { value: new THREE.Vector3() }, time: { value: 0 }, born: { value: 1 }, ruin: { value: 0 },
    splitWorld: { value: 0 }, frost: { value: 0 }, rift: { value: 0 }, flight: { value: 0 },
    air: { value: new THREE.Color() }, fire: { value: new THREE.Color() }, dawn: { value: 0 },
    revealMode: { value: 0 }, mirrored: { value: 0 }
  };
  const style = buildLandmarks(key, put, rand);
  uniforms.revealMode.value = style;
  const mat = tracker.track(new THREE.ShaderMaterial({
    uniforms, vertexShader: vertex, fragmentShader: fragment, side: THREE.DoubleSide
  }));
  function instances(geometry:THREE.BufferGeometry, mat:THREE.ShaderMaterial, list:Part[]) {
    const mesh = tracker.track(new THREE.InstancedMesh(geometry,mat,list.length));
    const data = new Float32Array(list.length * 4);
    list.forEach(({ matrix, tint, data: attr }, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, tint);
      data.set(attr, i*4);
    });
    geometry.setAttribute("motion",new THREE.InstancedBufferAttribute(data,4));
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  for (const [type, list] of parts) instances(tracker.track(primitives[type]()),mat,list);

  // Small additive billboards at illuminated windows and lanterns, with
  // depth testing so the far side of a tower cannot glow through the wall.
  const lamps = [...parts.values()].flat().filter(p=>p.data[1]>.62 && p.data[1]<1.5);
  if(lamps.length) {
    const aura = tracker.track(new THREE.ShaderMaterial({
      uniforms, vertexShader:vertex, defines:{ AURA: 1 }, depthWrite:false, transparent:true,
      blending: THREE.AdditiveBlending,
      fragmentShader:`
        varying vec2 vUv;
        varying vec3 vColor;
        uniform float time, mirrored;
        varying float vSeed;
        void main(){
          float d = distance(vUv,vec2(.5));
          float power = exp(-d*8.) * (.54+.08*sin(time*2.+vSeed*45.));
          gl_FragColor = vec4(vColor,power*(1.-smoothstep(.32,.5,d)));
        }`
    }));
    instances(tracker.track(new THREE.PlaneGeometry()),aura,lamps);
  }
  return { group, uniforms, dispose: tracker.dispose };
}
