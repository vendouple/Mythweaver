import * as THREE from "three";
import type { Tracker } from "./sceneKit";
import type { ThemeKey } from "./themeVisuals";

// Zenith, middle sky, horizon, reflected fire, satellite tint, ring opacity.
const skies: Record<ThemeKey, [string, string, string, string, string, number]> = {
  none: ["020827","253e92","ff804a","ffbc6b","829dff",1],
  fantasy: ["050b27","17668c","73ebcf","ffcb82","99fff1",0],
  scifi: ["020619","164083","74d7ff","b3f6ff","54dfff",1],
  horror: ["050711","233039","8ba68e","efd092","c3dd99",0],
  noir: ["07091a","333a50","a3b8c4","ffcb8b","cdd1e1",0],
  modern: ["091327","274b68","8eafcb","ff815a","ffb786",0],
  western: ["241740","ba4f4a","ffb932","ffeb87","ff8537",0],
  postapoc: ["140d26","5d3539","fa894d","ffe4a2","f7754c",.22],
  cyberpunk: ["090520","422677","ed5399","49f2ff","ff60e6",.56],
  spaceopera: ["04051a","442974","ff746b","ffb278","ff9169",1],
  gothic: ["060515","332445","be4c59","ffdfb9","ff4949",0],
  urbanfantasy: ["040c27","553995","ea84c9","fedb94","eb87ff",.38],
  steampunk: ["152643","356279","ff9f63","ffdf8a","ffaa62",.9],
  pirate: ["040c27","125789","59cfd5","fff8cf","e2ffff",0],
  eastasian: ["181132","93496b","ffb89d","ffefae","ff8d7e",0],
  superhero: ["0b1231","2457a1","f98755","ffe88d","6ad6ff",.36],
  pulp: ["082025","177163","ffc065","fff197","adffbb",0],
  cozy: ["281c4d","b16178","ffc896","ffed8a","ffe9c2",0]
};

// Value noise in display space. The sky is drawn directly into the main
// viewport. The sea samples a mirrored render of the actual world geometry.
const noise = `
float hash(vec2 p) {
  vec3 p3 = fract(p.xyx * vec3(.1031, .11369, .13787));
  p3 += dot(p3, p3.yzx + 19.19);
  return fract((p3.x + p3.y) * p3.z);
}
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 p) {
  float s = 0., a = .52;
  for (int i=0;i<5;++i) {
    s += noise2(p)*a;
    p = mat2(1.72,1.18,-1.18,1.72)*p + 13.6;
    a *= .48;
  }
  return s;
}
uniform vec3 zenith, mid, edge, fire, moon;
uniform float time, aspect, axis, rings, strength, frost, dawn, rift, ruin, divided, drift, horizon, wavePower;
vec3 grade(vec3 c, vec2 uv) {
  float side = mix(1.,smoothstep(axis-.02,axis+.02,uv.x),divided);
  c += fire * dawn * side * (.05+c*.22);
  c = mix(c, c * vec3(1.,.34,.19) + vec3(.08,.016,.01), ruin * (1.-divided*side));
  c = mix(c,vec3(.68,.86,1.)*(dot(c,vec3(.27,.6,.13))+.06),frost);
  return c;
}`;

const sky = noise + `
varying vec2 vUv;
void main() {
  vec2 p = vec2((vUv.x-axis)*aspect, vUv.y-horizon+.034);
  vec2 q = p + vec2(drift*.034,0.);
  float height = max(p.y,0.);
  float light = exp(-abs(q.x)*1.8 - height*3.2);
  float n = fbm(vec2(q.x*3. + time*.008, q.y*7.3));
  vec3 col = mix(mid,zenith,smoothstep(.04,.52,height));
  col = mix(col,edge,exp(-height*7.)*.87);
  col += light*(fire*.62 + .05);
  // A narrow spiral of dust, scattered stars and an atmospheric limb.
  float dust = fbm(q*vec2(5.,9.)+n*1.7);
  float band = exp(-abs(q.y-.38-q.x*.32+.07*n)*9.);
  col += band * pow(dust,3.) * vec3(.53,.47,1.5);
  vec2 s = q*385.;
  vec2 cell = floor(s);
  float a = hash(cell);
  float star = max(0.,1.-length(fract(s)-.5)*2.);
  col += step(.971,a)*star*star*(.55+.45*sin(time*1.5+76.*a))*smoothstep(.08,.27,height);
  vec2 m = q - vec2(-.31,.259);
  float radius = .084 + rings*.029;
  float d = length(m)/radius;
  vec2 ring = mat2(.9397,-.342,.342,.9397)*m;
  float arc = length(ring*vec2(1.,5.4))/radius;
  float grooves = (.44 + .12*sin(arc*54.) + .04*sin(arc*130.));
  float belt = smoothstep(1.18,1.24,arc)*(1.-smoothstep(1.89,2.04,arc))*grooves;
  float sphere = sqrt(max(0.,1.-d*d));
  vec3 normal = vec3(m/radius,sphere);
  float sun = max(0.,dot(normal,normalize(vec3(.89,.3,-.27+.5*(1.-rings)))));
  vec3 orb = mix(zenith,moon,sun*(.73+.2*noise2(vec2(m.x*18.,m.y*130.))));
  orb += moon * pow(1.-sphere,4.) * (.28+sun);
  col += moon*.19*exp(-abs(d-1.)*6.);
  col = mix(col,orb,1.-smoothstep(.99,1.,d));
  col += moon*belt*rings*step(0.,max(d-1.,-ring.y))*.75;
  // Meteor trains cross the high, dark part of the sky at long intervals.
  vec2 meteor = q-vec2(.48,.35);
  meteor.y -= .39*meteor.x;
  float head = (fract(time*.137)-.12)*4.+meteor.x;
  col += .85*vec3(.62,.82,1.)*exp(-abs(meteor.y)*720.)*exp(-abs(head)*14.)*step(0.,head);
  // Wind-sheared clouds with sunlit edges.
  float h = height + .038;
  float c = fbm(vec2(q.x*.83+time*.008,1.4)/(h+.13) + n*.94);
  float cloud = smoothstep(.48,.74,c)*smoothstep(.0,.1,height);
  col = mix(col,mid*.55+edge*(.15+light*.58),cloud*.86);
  col += edge * .21 * exp(-abs(c-.555)*31.) * smoothstep(.02,.15,height);
  // Successive ridgelines occupy distinct parallax depths.
  for(int i=0;i<3;i++) {
    float k = float(i);
    float x = (q.x + drift*k*.05)*(3.2+k*1.75) + k*93.4;
    float ridge = fbm(vec2(x,8.5));
    float top = (.008+.20*ridge-.048*k)*(.52+smoothstep(.08,.48,abs(p.x))*.75);
    float cover = 1.-smoothstep(top-.001,top+.001,p.y);
    vec3 hills = mix(zenith,mid,.6-.18*k) + edge*(.34-.1*k+light*.33);
    hills += vec3(.09,.11,.15) * (1.-smoothstep(.0,.065,top-p.y)) * ridge;
    col = mix(col,hills,cover);
  }
  float crack = abs(q.x + (fbm(vec2(q.y*8.,time*.08))-.5)*.12);
  col += vec3(.66,.24,1.)*rift*(exp(-crack*22.)+exp(-crack*320.));
  vec3 night = zenith*.49 + vec3(.21,.24,.64)*pow(n,3.) + band*dust*dust*moon*.45;
  night += step(.969,a)*star*.77;
  col += exp(-abs(p.y-.035)*16.)*(edge*.38+fire*light*.52);
  col = mix(night,grade(col,vUv),strength);
  col += (hash(gl_FragCoord.xy)-.5)/255.;
  gl_FragColor = vec4(col,1.);
}`;

const water = noise + `
uniform sampler2D reflection;
varying vec4 clipPosition;
void main() {
  vec2 uv = clipPosition.xy/clipPosition.w*.5+.5;
  float depth = max(.0,horizon-uv.y);
  vec2 p = vec2((uv.x-axis)*aspect,depth);
  float z = 1./(.065+depth);
  vec2 pos = vec2(p.x*z, z*6.);
  float swell = noise2(pos*vec2(3.,2.4) + time*.55);
  float detail = noise2(pos*vec2(12.,8.) - vec2(0.,time*1.55));
  float chop = .65*swell+.35*detail-.5;
  vec2 warp = vec2(chop*.022,(chop*.09 + (detail-.5)*.018))*(.46+depth*2.);
  vec4 mirrored = texture2D(reflection,uv+warp);
  float firepath = exp(-abs(p.x+warp.x*6.)*8.);
  float shimmer = smoothstep(.08,.39,chop)*firepath;
  vec3 glint = mix(edge,fire,.65);
  vec3 c = mix(mid*.66,zenith,smoothstep(.0,.38,depth));
  c += glint * (.26*firepath + shimmer*.97) + vec3(.075,.15,.2)*chop;
  c = mix(c,mirrored.rgb*.78,mirrored.a*.84);
  c += glint*shimmer*.33 + vec3(.14,.23,.22)*smoothstep(.25,.45,chop);
  c += .42*edge*exp(-depth*37.);
  c += .27*fire*firepath*exp(-depth*2.);
  c += vec3(.43,.56,.64)*pow(max(0.,chop*2.36),6.)*firepath;
  float ring = length(vec2(p.x*z*.38,z*.45-1.37));
  float wake = fract(.48*time-ring);
  c += wavePower * mix(fire,moon,.33)*exp(-wake*22.)*exp(-ring*.91);
  gl_FragColor = vec4(grade(c,uv),strength*smoothstep(.0,.018,depth));
}`;

export function realmSky(tracker: Tracker, initial: ThemeKey) {
  const mirror = tracker.track(new THREE.WebGLRenderTarget(4, 4));
  const palette = ["zenith", "mid", "edge", "fire", "moon"] as const;
  const uniforms = {
    wavePower: { value: 0 }, horizon: { value: .57 }, time: { value: 0 }, axis: { value: .5 }, aspect: { value: 1 }, rings: { value: 0 },
    strength: { value: 1 }, dawn: { value: 0 }, frost: { value: 0 }, rift: { value: 0 },
    ruin: { value: 0 }, divided: { value: 0 }, drift: { value: 0 }, reflection: { value: mirror.texture },
    zenith: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, edge: { value: new THREE.Color() },
    fire: { value: new THREE.Color() }, moon: { value: new THREE.Color() }
  };
  const target = new THREE.Color();
  function tint(theme: ThemeKey, amount: number) {
    const swatch = skies[theme];
    palette.forEach((name, i) => uniforms[name].value.lerp(target.set("#" + swatch[i]).convertLinearToSRGB(), amount));
    uniforms.rings.value += (swatch[5] - uniforms.rings.value) * amount;
  }
  tint(initial, 1);
  const background = new THREE.Scene();
  const quad = new THREE.Mesh(tracker.track(new THREE.PlaneGeometry(2,2)), tracker.track(new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }",
    fragmentShader: sky
  })));
  quad.frustumCulled = false;
  background.add(quad);
  const ocean = new THREE.Mesh(tracker.track(new THREE.PlaneGeometry(140, 75)), tracker.track(new THREE.ShaderMaterial({
    uniforms, vertexShader: `
      varying vec4 clipPosition;
      void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); clipPosition=gl_Position; }`,
    fragmentShader: water, transparent: true
  })));
  ocean.position.set(0,-1.94,-22);
  ocean.rotation.x = -Math.PI/2;
  return { background, ocean, mirror, uniforms, tint };
}
