// 반딧불 올가미 — 3D (three.js). 모델은 tools/build_models.py(Blender)가 만든 assets/models.glb.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import MODELS from '../assets/models.glb';

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const TAU = Math.PI * 2;
const WORLD_R = 17, POND = { x: 5, z: -4.2, r: 2.6 };
const TRAIL_LIFE = 2.6, GAME_TIME = 60, TRAIL_Y = 0.55;
const PTS = { fly: 10, moth: 20, frog: 30 };
const MOBILE = matchMedia('(pointer:coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
const NG = 32;
const rnd = (a, b) => a + Math.random() * (b - a);
let seed = 20261208;
const srand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const srnd = (a, b) => a + srand() * (b - a);

/* ------------------------------------------------------------ renderer */
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
let PR = Math.min(devicePixelRatio || 1, MOBILE ? 1.5 : 1.75);
renderer.setPixelRatio(PR);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.45;
stage.prepend(renderer.domElement);
renderer.domElement.setAttribute('aria-label', '게임 화면');

const scene = new THREE.Scene();
const FOG = new THREE.Color('#1a3440');
scene.background = FOG.clone();
scene.fog = new THREE.FogExp2(FOG, 0.02);
const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 140);

const hemi = new THREE.HemisphereLight('#93a9ff', '#2d5040', 2.4);
scene.add(hemi);
const moon = new THREE.DirectionalLight('#c9d5ff', 3.4);
moon.castShadow = true;
moon.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
Object.assign(moon.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 50 });
moon.shadow.bias = -0.0004;
moon.shadow.normalBias = 0.03;
moon.shadow.radius = 4;
scene.add(moon, moon.target);
const jarLight = new THREE.PointLight('#ffc75a', 3, 7, 1.6);
scene.add(jarLight);

/* ------------------------------------------------------------ shared glow uniforms */
const U = {
  uTime: { value: 0 },
  uGlow: { value: Array.from({ length: NG }, () => new THREE.Vector4()) },
  uJar: { value: new THREE.Vector4() },
  uWisp: { value: Array.from({ length: 3 }, () => new THREE.Vector4()) },
  uPond: { value: new THREE.Vector3(POND.x, POND.z, POND.r) },
};
const GLOW_GLSL = /* glsl */`
#define NG ${NG}
uniform vec4 uGlow[NG]; uniform vec4 uJar; uniform vec4 uWisp[3]; uniform vec3 uPond; uniform float uTime;
float hash2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vnoise(p);p*=2.03;a*=.5;}return s;}
vec3 glowAt(vec3 p, float jarScale){
  vec3 g=vec3(0.);
  for(int i=0;i<NG;i++){float d=length(uGlow[i].xyz-p);float k=max(0.,1.-d/1.5);g+=vec3(1.,.74,.3)*uGlow[i].w*k*k;}
  for(int i=0;i<3;i++){float d=length(uWisp[i].xyz-p);float k=max(0.,1.-d/2.6);g+=vec3(.25,.62,1.)*uWisp[i].w*k*k;}
  float dj=length(uJar.xyz-p);float kj=max(0.,1.-dj/3.4);g+=vec3(1.,.7,.28)*uJar.w*kj*kj*jarScale;
  return g;
}`;

function inject(mat, { sway = 0, ground = false } = {}) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.uniforms.uSway = { value: sway };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uSway; varying vec3 vWP;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 ip=instanceMatrix[3].xyz;
        #else
          vec3 ip=modelMatrix[3].xyz;
        #endif
        float hh=max(transformed.y,0.);
        transformed.x+=sin(uTime*1.7+ip.x*.8+ip.z*.6)*uSway*hh*hh;
        transformed.z+=cos(uTime*1.3+ip.x*.5+ip.z*.9)*uSway*hh*hh*.6;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wq=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          wq=instanceMatrix*wq;
        #endif
        vWP=(modelMatrix*wq).xyz;`);
    let fs = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;\n' + GLOW_GLSL)
      .replace('#include <opaque_fragment>', 'outgoingLight+=diffuseColor.rgb*glowAt(vWP,0.)*1.6;\n#include <opaque_fragment>');
    if (ground) fs = fs.replace('#include <color_fragment>', `#include <color_fragment>
      float n1=fbm(vWP.xz*.16),n2=fbm(vWP.xz*.85+7.);
      diffuseColor.rgb*=mix(.55,1.35,n1)*mix(.8,1.12,n2);
      float pd=length(vWP.xz-uPond.xy);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05,.045,.032),smoothstep(uPond.z+1.6,uPond.z+.1,pd)*.75);
      diffuseColor.rgb*=mix(1.,.35,smoothstep(${WORLD_R + 2}.,${WORLD_R + 12}.,length(vWP.xz)));`);
    sh.fragmentShader = fs;
  };
  mat.customProgramCacheKey = () => 'g' + sway + (ground ? 'G' : '');
  return mat;
}

/* ------------------------------------------------------------ ground */
function groundTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#2e5a3a';
  g.fillRect(0, 0, 512, 512);
  let s = 3;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 900; i++) {
    const x = r() * 512, y = r() * 512, rr = 4 + r() * 30;
    g.fillStyle = ['rgba(16,40,24,.35)', 'rgba(52,96,52,.28)', 'rgba(70,64,36,.18)'][i % 3];
    g.beginPath(); g.ellipse(x, y, rr, rr * (0.5 + r() * 0.5), r() * 3, 0, TAU); g.fill();
  }
  for (let i = 0; i < 2600; i++) {
    const x = r() * 512, y = r() * 512;
    g.strokeStyle = `rgba(${90 + r() * 60 | 0},${130 + r() * 70 | 0},${70 + r() * 30 | 0},${0.25 + r() * 0.3})`;
    g.lineWidth = 1 + r();
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 8, y + (r() - 0.5) * 8); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(22, 22);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const ground = new THREE.Mesh(new THREE.CircleGeometry(70, 96),
  inject(new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 1 }), { ground: true }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

/* ------------------------------------------------------------ pond */
const pond = new THREE.Mesh(new THREE.CircleGeometry(POND.r + 0.15, 64), new THREE.ShaderMaterial({
  uniforms: { ...U, uFogC: { value: FOG }, uFogD: { value: 0.02 } },
  transparent: true,
  vertexShader: `varying vec3 vWP; varying float vDepth; void main(){vec4 w=modelMatrix*vec4(position,1.);vWP=w.xyz;vec4 mv=viewMatrix*w;vDepth=-mv.z;gl_Position=projectionMatrix*mv;}`,
  fragmentShader: GLOW_GLSL + `
    varying vec3 vWP; varying float vDepth; uniform vec3 uFogC; uniform float uFogD;
    void main(){
      vec2 q=vWP.xz-uPond.xy; float d=length(q)/uPond.z;
      vec3 c=mix(vec3(.004,.02,.03),vec3(.02,.07,.08),smoothstep(.2,1.,d));
      float rip=sin(length(q)*9.-uTime*1.6)*.5+.5; rip*=fbm(vWP.xz*1.7+uTime*.15);
      c+=vec3(.05,.1,.14)*rip*.5;
      vec2 mq=q-vec2(-.9,-1.2); float moonR=exp(-dot(mq*vec2(1.,2.4),mq*vec2(1.,2.4))*2.2)*(0.7+0.3*fbm(vWP.xz*6.+uTime*.4));
      c+=vec3(.55,.62,.9)*moonR;
      vec3 g=glowAt(vWP+vec3(0.,-1.,0.),.6); c+=g*.55;
      float a=smoothstep(1.05,.97,d);
      float fog=1.-exp(-uFogD*uFogD*vDepth*vDepth);
      gl_FragColor=vec4(mix(c,uFogC,fog),a);
    }`,
}));
pond.rotation.x = -Math.PI / 2;
pond.position.set(POND.x, 0.03, POND.z);
scene.add(pond);

/* ------------------------------------------------------------ grass carpet (instanced blades) */
const TILE = 40;
function makeCarpet(count) {
  const g = new THREE.InstancedBufferGeometry();
  const ws = [0.07, 0.055, 0.03, 0];
  const pos = [], idx = [];
  for (let i = 0; i < 4; i++) {
    const t = i / 3;
    if (i < 3) pos.push(-ws[i] / 2, t, 0, ws[i] / 2, t, 0); else pos.push(0, 1, 0);
  }
  idx.push(0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const off = new Float32Array(count * 4), vr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    off[i * 4] = Math.random() * TILE - TILE / 2;
    off[i * 4 + 1] = Math.random() * TILE - TILE / 2;
    off[i * 4 + 2] = Math.random() * TAU;
    off[i * 4 + 3] = 0.14 + Math.pow(Math.random(), 1.6) * 0.42;
    vr[i * 3] = Math.random(); vr[i * 3 + 1] = Math.random() * 2 - 1; vr[i * 3 + 2] = Math.random();
  }
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4));
  g.setAttribute('aVar', new THREE.InstancedBufferAttribute(vr, 3));
  g.instanceCount = count;
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { ...U, uCenter: { value: new THREE.Vector3() }, uPlayer: { value: new THREE.Vector3() }, uTile: { value: TILE },
      uFogC: { value: FOG }, uFogD: { value: 0.02 } },
    vertexShader: GLOW_GLSL + `
      attribute vec4 aOff; attribute vec3 aVar;
      uniform vec3 uCenter; uniform vec3 uPlayer; uniform float uTile; uniform float uFogD;
      varying vec3 vCol; varying float vFog;
      void main(){
        vec2 base=uCenter.xz+mod(aOff.xy-uCenter.xz+uTile*.5,uTile)-uTile*.5;
        float h=aOff.w*(0.75+0.5*fbm(base*.35));
        h*=smoothstep(uPond.z-.2,uPond.z+.6,length(base-uPond.xy));
        h*=1.-smoothstep(${WORLD_R + 6}.,${WORLD_R + 14}.,length(base));
        float t=position.y;
        float c=cos(aOff.z),s=sin(aOff.z);
        vec3 p=vec3(position.x*c,t*h,position.x*s);
        float w=sin(uTime*1.7+base.x*.45+base.y*.3)*.55+sin(uTime*2.9+base.x*1.3-base.y*.7)*.2;
        vec2 bend=vec2(w*.22+aVar.y*.12,w*.1+aVar.y*.05)*t*t*h*1.8;
        vec2 dp=base-uPlayer.xz;float dl=length(dp);float push=smoothstep(.85,0.,dl);
        bend+=normalize(dp+1e-4)*push*.4*t*h*1.8; p.y*=1.-push*.45*t;
        p.xz+=bend;
        vec3 wp=vec3(base.x,0.,base.y)+p;
        vec4 mv=viewMatrix*vec4(wp,1.);gl_Position=projectionMatrix*mv;
        vec3 tipC=mix(vec3(.07,.27,.1),vec3(.24,.28,.08),aVar.x*aVar.x);
        tipC=mix(tipC,vec3(.04,.17,.16),step(.86,aVar.z));
        vec3 col=mix(vec3(.012,.045,.025),tipC,t);
        vec3 light=vec3(.4,.52,.9)*(.65+.6*t)+vec3(.7,.78,1.1)*.35*t;
        vec3 gl=glowAt(wp,1.);
        vCol=col*light*1.6+col*gl*2.2+tipC*gl*t*.8;
        vFog=1.-exp(-uFogD*uFogD*mv.z*mv.z);
      }`,
    fragmentShader: `uniform vec3 uFogC; varying vec3 vCol; varying float vFog; void main(){gl_FragColor=vec4(mix(vCol,uFogC,vFog),1.);}`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}
const carpet = makeCarpet(MOBILE ? 30000 : 60000);
scene.add(carpet);

/* ------------------------------------------------------------ models */
const gltf = await new Promise((res, rej) =>
  new GLTFLoader().parse(MODELS.buffer.slice(MODELS.byteOffset, MODELS.byteOffset + MODELS.byteLength), '', res, rej));
gltf.scene.updateMatrixWorld(true);
const MAT_CACHE = new Map();
function prep(mat, sway) {
  const key = mat.uuid + ':' + sway;
  if (MAT_CACHE.has(key)) return MAT_CACHE.get(key);
  const m = mat.clone();
  if (m.name === 'glass') { m.transparent = true; m.opacity = 0.3; m.depthWrite = false; m.roughness = 0.05; }
  inject(m, { sway });
  MAT_CACHE.set(key, m);
  return m;
}
function parts(name) {
  const root = gltf.scene.getObjectByName(name);
  const inv = root.matrixWorld.clone().invert();
  const out = [];
  root.traverse((o) => { if (o.isMesh) out.push({ geo: o.geometry, mat: o.material, m: new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld) }); });
  return out;
}
function placeInstanced(name, list, { sway = 0, cast = true } = {}) {
  if (!list.length) return;
  const tmp = new THREE.Matrix4();
  for (const p of parts(name)) {
    const im = new THREE.InstancedMesh(p.geo, prep(p.mat, sway), list.length);
    list.forEach((M, i) => im.setMatrixAt(i, tmp.multiplyMatrices(M, p.m)));
    im.castShadow = cast;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    scene.add(im);
  }
}
function cloneModel(name, scale = 1) {
  const o = gltf.scene.getObjectByName(name).clone(true);
  o.position.set(0, 0, 0);
  o.scale.setScalar(scale);
  o.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; c.material = prep(c.material, 0); } });
  scene.add(o);
  return o;
}
const M4 = (x, z, s = 1, ry = srand() * TAU, sy = s) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, sy, s));

/* ------------------------------------------------------------ scatter world */
const colliders = [];
const inPond = (x, z, m = 0) => Math.hypot(x - POND.x, z - POND.z) < POND.r + m;
const P = {};
function scatter() {
  const L = {};
  const add = (k, M) => (L[k] = L[k] || []).push(M);
  const spot = (minR, maxR, pondM = 1) => {
    for (let k = 0; k < 40; k++) {
      const a = srand() * TAU, r = Math.sqrt(srnd(minR * minR, maxR * maxR));
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (!inPond(x, z, pondM) && Math.hypot(x, z) > 2.5) return [x, z];
    }
    return [maxR, 0];
  };
  // border: trees + tall grass + bushes
  for (let i = 0; i < 46; i++) { const a = i / 46 * TAU + srnd(-0.05, 0.05), r = srnd(WORLD_R + 3, WORLD_R + 9); add('tree', M4(Math.cos(a) * r, Math.sin(a) * r, srnd(1, 1.6))); }
  for (let i = 0; i < 40; i++) { const a = srand() * TAU, r = srnd(WORLD_R + 0.8, WORLD_R + 3.5); add('bush', M4(Math.cos(a) * r, Math.sin(a) * r, srnd(1.1, 1.8))); }
  for (let i = 0; i < 90; i++) { const a = srand() * TAU, r = srnd(WORLD_R + 0.2, WORLD_R + 4); add(srand() < 0.5 ? 'grass_tall' : 'grass_gold', M4(Math.cos(a) * r, Math.sin(a) * r, srnd(1.1, 1.7))); }
  // meadow clumps in clusters
  for (let c = 0; c < 30; c++) {
    const [cx, cz] = spot(3, WORLD_R - 1);
    const kind = ['grass_gold', 'grass_green', 'grass_teal', 'grass_gold', 'grass_tall'][c % 5];
    const n = 3 + (srand() * 5 | 0);
    for (let i = 0; i < n; i++) {
      const x = cx + srnd(-1, 1), z = cz + srnd(-1, 1);
      if (!inPond(x, z, 0.4)) add(kind, M4(x, z, srnd(0.8, 1.35)));
    }
    if (srand() < 0.45) add(srand() < 0.6 ? 'flowers_white' : 'flowers_blue', M4(cx + srnd(-1.4, 1.4), cz + srnd(-1.4, 1.4), srnd(1, 1.6)));
  }
  for (let i = 0; i < 18; i++) { const [x, z] = spot(3, WORLD_R - 1); add(srand() < 0.6 ? 'flowers_white' : 'flowers_blue', M4(x, z, srnd(1, 1.7))); }
  // rocks
  for (let i = 0; i < 16; i++) {
    const [x, z] = spot(4, WORLD_R - 1.5, 1.2); const s = srnd(0.7, 1.6), k = i % 3;
    add('rock_' + k, M4(x, z, s)); colliders.push({ x, z, r: 0.45 * s * (k === 2 ? 1.2 : 1) });
    if (srand() < 0.5) add('grass_green', M4(x + srnd(-0.6, 0.6), z + srnd(-0.6, 0.6), srnd(0.7, 1)));
  }
  // pond shore
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * TAU + srnd(-0.1, 0.1), r = POND.r + srnd(0.05, 0.6), x = POND.x + Math.cos(a) * r, z = POND.z + Math.sin(a) * r;
    if (i % 3 === 0) { const s = srnd(0.35, 0.7); add('rock_' + (i % 2), M4(x, z, s)); }
    else if (i % 3 === 1) add('reeds', M4(x, z, srnd(0.8, 1.2)));
    else add('grass_teal', M4(x, z, srnd(0.8, 1.2)));
  }
  for (let i = 0; i < 6; i++) { const a = srand() * TAU, r = srnd(0.4, POND.r - 0.6); add('lilypad', M4(POND.x + Math.cos(a) * r, POND.z + Math.sin(a) * r, srnd(0.9, 1.3))); }
  // stumps, logs, mushrooms
  for (let i = 0; i < 4; i++) {
    const [x, z] = spot(5, WORLD_R - 2, 2); const s = srnd(0.9, 1.3);
    add('stump', M4(x, z, s)); colliders.push({ x, z, r: 0.42 * s });
    add('mushrooms', M4(x + 0.55 * s, z + 0.2, srnd(1, 1.5))); add('grass_gold', M4(x - 0.5, z - 0.4, 1));
  }
  for (let i = 0; i < 3; i++) {
    const [x, z] = spot(6, WORLD_R - 3, 2); const ry = srand() * TAU;
    add('log', M4(x, z, 1.2, ry));
    for (let k = -2; k <= 2; k++) colliders.push({ x: x + Math.cos(-ry) * k * 0.38, z: z + Math.sin(-ry) * k * 0.38, r: 0.3 });
    add('mushrooms', M4(x + srnd(-0.6, 0.6), z + srnd(-0.6, 0.6), 1.2));
  }
  for (let i = 0; i < 10; i++) { const [x, z] = spot(4, WORLD_R - 1); add('mushrooms', M4(x, z, srnd(0.9, 1.5))); }
  for (let i = 0; i < 7; i++) { const [x, z] = spot(6, WORLD_R - 1.5, 1.5); const s = srnd(0.9, 1.3); add('bush', M4(x, z, s)); colliders.push({ x, z, r: 0.6 * s }); }
  const SWAY = { grass_green: 0.09, grass_gold: 0.08, grass_teal: 0.09, grass_tall: 0.06, reeds: 0.04, flowers_white: 0.25, flowers_blue: 0.25, bush: 0.015, tree: 0.004 };
  for (const k in L) placeInstanced(k, L[k], { sway: SWAY[k] || 0, cast: !k.startsWith('flowers') && k !== 'lilypad' });
}
scatter();

/* ------------------------------------------------------------ kid */
const kid = cloneModel('Kid', 1.5);
const K = {};
for (const n of ['kid_legL', 'kid_legR', 'kid_armL', 'kid_armR', 'kid_body', 'kid_head', 'kid_jar']) K[n] = kid.getObjectByName(n);
K.jarglow = kid.getObjectByName('kid_jarglow');
K.jarglow.traverse((c) => { if (c.isMesh) c.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.8, 0.6) }); });
K.base = {}; for (const n in K) if (K[n] && K[n].position) K.base[n] = K[n].position.clone();
Object.assign(P, { x: 0, z: 0, vx: 0, vz: 0, ang: 0, step: 0, jar: new THREE.Vector3() });

/* ------------------------------------------------------------ glow billboards (fireflies + sparkles) */
function billboards(max, frag) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const iP = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3), iC = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3),
    iS = new THREE.InstancedBufferAttribute(new Float32Array(max), 1);
  for (const a of [iP, iC, iS]) a.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iP', iP); g.setAttribute('iC', iC); g.setAttribute('iS', iS);
  g.instanceCount = 0;
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 iP; attribute vec3 iC; attribute float iS; varying vec3 vC; varying vec2 vQ;
      void main(){vC=iC;vQ=position.xy*2.;vec4 mv=viewMatrix*vec4(iP,1.);mv.xy+=position.xy*iS;gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `varying vec3 vC; varying vec2 vQ; void main(){float d2=dot(vQ,vQ);if(d2>1.)discard;${frag}}`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  scene.add(mesh);
  return { g, iP, iC, iS, max };
}
const FMAX = 70;
const ff = billboards(FMAX, 'float core=exp(-d2*30.),halo=exp(-d2*5.)*(1.-d2);gl_FragColor=vec4((vec3(1.,.96,.6)*core*6.+vec3(1.,.75,.25)*halo*1.4)*vC.x,1.);');
const SMAX = 700;
const sp = billboards(SMAX, 'gl_FragColor=vec4(vC*exp(-d2*5.)*(1.-d2),1.);');
let spList = [];
function spark(x, y, z, vx, vy, vz, life, col, size = 0.09) {
  if (spList.length >= SMAX) spList.shift();
  spList.push({ x, y, z, vx, vy, vz, life, t: 0, col, size });
}
const GOLD = [3.2, 2.3, 0.8], BLUE = [0.6, 1.6, 3.2], WHITE = [2.4, 2.4, 2.2];

/* ------------------------------------------------------------ trail ribbon */
const TMAX = 260;
const trGeo = new THREE.BufferGeometry();
trGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TMAX * 2 * 3), 3));
trGeo.setAttribute('aF', new THREE.BufferAttribute(new Float32Array(TMAX * 2 * 2), 2));
{ const idx = []; for (let i = 0; i < TMAX - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } trGeo.setIndex(idx); }
const trMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: `attribute vec2 aF; varying vec2 vF; void main(){vF=aF;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `varying vec2 vF; void main(){float s=vF.x;float core=exp(-s*s*90.),halo=exp(-s*s*7.);
    vec3 c=vec3(3.,2.4,1.1)*core+vec3(1.,.62,.18)*halo*.35;gl_FragColor=vec4(c*vF.y,1.);}`,
});
const trailMesh = new THREE.Mesh(trGeo, trMat);
trailMesh.frustumCulled = false;
scene.add(trailMesh);

/* ------------------------------------------------------------ wisps */
const wispMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uTime: U.uTime, uA: { value: 1 }, uSeed: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `varying vec2 vUv; uniform float uTime,uA,uSeed;
    float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){vec2 p=vUv*2.-1.;p.y+=.25;
      float t=uTime*2.2+uSeed;
      float fl=n(vec2(p.x*3.,p.y*2.-t*1.6))*.55+n(vec2(p.x*7.,p.y*4.-t*3.))*.3;
      float w=.55*(1.-smoothstep(-.6,1.,p.y))+.05;
      float body=smoothstep(w+.1,w-.25,abs(p.x)+fl*.25*(p.y+.6))*smoothstep(-.75,-.45,p.y)*(1.-smoothstep(.4,1.2,p.y+fl*.6));
      float core=exp(-dot(p-vec2(0.,-.25),p-vec2(0.,-.25))*7.);
      vec3 c=mix(vec3(.15,.45,1.4),vec3(1.6,2.6,3.2),core)*body+vec3(.2,.5,1.)*exp(-dot(p,p)*1.6)*.35;
      vec2 e1=(p-vec2(-.16,-.22))*vec2(9.,6.),e2=(p-vec2(.16,-.22))*vec2(9.,6.);
      float eyes=(1.-smoothstep(.8,1.,length(e1)))+(1.-smoothstep(.8,1.,length(e2)));
      c*=1.-eyes*.92;
      gl_FragColor=vec4(c*uA,1.);}`,
});
const wispGeo = new THREE.PlaneGeometry(1.5, 1.9);

/* ------------------------------------------------------------ loop flash */
const flashMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { uA: { value: 1 } },
  vertexShader: `void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform float uA; void main(){gl_FragColor=vec4(vec3(1.,.72,.25)*.55*uA,1.);}`,
});

/* ------------------------------------------------------------ postprocessing */
const TiltShader = {
  uniforms: { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2(1, 0) }, uRes: { value: new THREE.Vector2(1, 1) },
    uFocus: { value: 0.5 }, uAmt: { value: 3 }, uVig: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uDir,uRes; uniform float uFocus,uAmt,uVig; varying vec2 vUv;
    void main(){float b=smoothstep(.12,.48,abs(vUv.y-uFocus))*uAmt;vec2 st=uDir/uRes*b;
      vec4 c=texture2D(tDiffuse,vUv)*.2270270270;
      c+=(texture2D(tDiffuse,vUv+st*1.3846153846)+texture2D(tDiffuse,vUv-st*1.3846153846))*.3162162162;
      c+=(texture2D(tDiffuse,vUv+st*3.2307692308)+texture2D(tDiffuse,vUv-st*3.2307692308))*.0702702703;
      if(uVig>.5){vec2 q=vUv-.5;c.rgb*=mix(1.,.45,smoothstep(.25,.85,length(q*vec2(1.,1.15))));c.rgb=mix(c.rgb,c.rgb*vec3(.92,1.,1.08),.5);}
      gl_FragColor=c;}`,
};
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.95, 0.6, 0.82);
composer.addPass(bloom);
const tilts = [0, 1, 2, 3].map((i) => {
  const t = new ShaderPass(TiltShader);
  t.uniforms.uDir.value.set(i % 2 ? 0 : 1, i % 2 ? 1 : 0);
  t.uniforms.uAmt.value = i < 2 ? 2.4 : 1.2;
  if (i === 3) t.uniforms.uVig.value = 1;
  composer.addPass(t);
  return t;
});
composer.addPass(new OutputPass());

let W = 1, H = 1, camDist = 24;
function resize() {
  const r = stage.getBoundingClientRect();
  W = Math.max(200, r.width); H = Math.max(200, r.height);
  renderer.setSize(W, H, false);
  renderer.domElement.style.width = W + 'px';
  renderer.domElement.style.height = H + 'px';
  composer.setPixelRatio(PR);
  composer.setSize(W, H);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camDist = Math.max(9 / (2 * tanH), 7.6 / (2 * tanH * camera.aspect));
  for (const p of tilts) p.uniforms.uRes.value.set(W * PR, H * PR);
}
new ResizeObserver(resize).observe(stage);
resize();

/* ------------------------------------------------------------ game state */
let mobs = [], wisps = [], trail = [], flashes = [];
let score = 0, timeLeft = GAME_TIME, state = 'title', elapsed = 0, caughtTotal = 0, maxOnce = 0, now = 0, jarPulse = 0;
let best = 0;
try { best = +localStorage.getItem('firefly-loop-best') || 0; } catch (e) { /* storage unavailable */ }
$('best').textContent = best;
const input = { down: false, sx: 0, sy: 0, keys: new Set() };

function freeSpot(minD = 7) {
  for (let k = 0; k < 40; k++) {
    const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * (WORLD_R - 1.5);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x - P.x, z - P.z) > minD && !inPond(x, z, 0.5)) return [x, z];
  }
  return [0, 0];
}
function spawn(kind, near) {
  let [x, z] = freeSpot(near ? 4 : 7);
  if (kind === 'frog' && Math.random() < 0.5) { const a = Math.random() * TAU; x = POND.x + Math.cos(a) * (POND.r + 0.8); z = POND.z + Math.sin(a) * (POND.r + 0.8); }
  const m = { kind, x, z, y: 0, vx: 0, vz: 0, a: Math.random() * TAU, t: Math.random() * 10, born: 0, caught: 0, hop: 0, hopT: rnd(1, 3), face: 0, h: rnd(0.5, 1.5) };
  if (kind === 'moth') { m.obj = cloneModel('Moth', 1.5); m.wl = m.obj.getObjectByName('moth_wingL'); m.wr = m.obj.getObjectByName('moth_wingR'); m.h = rnd(0.9, 1.5); }
  if (kind === 'frog') { m.obj = cloneModel('Frog', 1.8); m.ll = m.obj.getObjectByName('frog_legL'); m.lr = m.obj.getObjectByName('frog_legR'); m.face = Math.random() * TAU; }
  mobs.push(m);
  return m;
}
function quota() { return { fly: 46, moth: 10, frog: 8 }; }
function populate(instant) {
  const q = quota();
  for (const k in q) for (let i = 0; i < q[k]; i++) { const m = spawn(k, true); if (instant) m.born = 1; }
}
function removeMob(m) { if (m.obj) scene.remove(m.obj); }
function spawnWisp() {
  const [x, z] = freeSpot(9);
  const mesh = new THREE.Mesh(wispGeo, wispMat.clone());
  mesh.material.uniforms.uTime = U.uTime;
  mesh.material.uniforms.uSeed.value = Math.random() * 50;
  scene.add(mesh);
  wisps.push({ x, z, vx: 0, vz: 0, t: Math.random() * 9, born: 0, mesh });
}

/* ------------------------------------------------------------ geometry helpers */
function segX(a, b, c, d) {
  const r1x = b.x - a.x, r1z = b.z - a.z, r2x = d.x - c.x, r2z = d.z - c.z, den = r1x * r2z - r1z * r2x;
  if (Math.abs(den) < 1e-9) return null;
  const ex = c.x - a.x, ez = c.z - a.z, t = (ex * r2z - ez * r2x) / den, u = (ex * r1z - ez * r1x) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: a.x + r1x * t, z: a.z + r1z * t } : null;
}
function pip(x, z, p) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i], b = p[j];
    if ((a.z > z) !== (b.z > z) && x < (b.x - a.x) * (z - a.z) / (b.z - a.z) + a.x) c = !c;
  }
  return c;
}
function area(p) { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += (p[j].x + p[i].x) * (p[j].z - p[i].z); return Math.abs(s / 2); }
function segDist(px, pz, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz;
  let t = l ? ((px - a.x) * dx + (pz - a.z) * dz) / l : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - a.x - dx * t, pz - a.z - dz * t);
}

/* ------------------------------------------------------------ audio */
let AC = null, master = null, nextCricket = 0;
function tone(f, d, type = 'sine', vol = 0.1, delay = 0, pan = 0) {
  if (!AC) return;
  const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain(), p = AC.createStereoPanner();
  o.type = type; o.frequency.setValueAtTime(f, t);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  p.pan.value = pan;
  o.connect(g).connect(p).connect(master); o.start(t); o.stop(t + d + 0.05);
}
const NOTES = [784, 880, 988, 1175, 1319, 1568, 1760, 1976];
const chime = (n) => { for (let k = 0; k < Math.min(n + 1, 8); k++) tone(NOTES[k], 0.7, 'triangle', 0.07, k * 0.07, Math.sin(k) * 0.4); };
function crickets() {
  if (!AC || AC.currentTime < nextCricket) return;
  const pan = rnd(-0.9, 0.9), f = rnd(4200, 5200);
  for (let i = 0; i < 3; i++) tone(f, 0.05, 'sine', 0.012, i * 0.07, pan);
  nextCricket = AC.currentTime + rnd(0.4, 1.8);
}

/* ------------------------------------------------------------ popups */
const popLayer = $('pops');
const v3 = new THREE.Vector3();
function popup(x, y, z, text, cls = '') {
  v3.set(x, y, z).project(camera);
  const el = document.createElement('div');
  el.className = 'pop ' + cls;
  el.textContent = text;
  el.style.left = ((v3.x * 0.5 + 0.5) * W) + 'px';
  el.style.top = ((-v3.y * 0.5 + 0.5) * H) + 'px';
  popLayer.appendChild(el);
  setTimeout(() => el.remove(), 1400);
}

/* ------------------------------------------------------------ capture */
function checkLoop() {
  const n = trail.length;
  if (n < 6) return;
  const A = trail[n - 2], B = trail[n - 1];
  for (let i = n - 5; i >= 0; i--) {
    const p = segX(trail[i], trail[i + 1], A, B);
    if (!p) continue;
    const poly = [p, ...trail.slice(i + 1, n - 1)];
    if (area(poly) < 1.4) return;
    closeLoop(poly);
    trail = [{ x: B.x, z: B.z, t: B.t }];
    return;
  }
}
function closeLoop(poly) {
  const inside = mobs.filter((m) => !m.caught && m.born > 0.6 && pip(m.x, m.z, poly));
  let cx = 0, cz = 0;
  for (const q of poly) { cx += q.x; cz += q.z; }
  cx /= poly.length; cz /= poly.length;
  // flash sheet
  const tri = THREE.ShapeUtils.triangulateShape(poly.map((q) => new THREE.Vector2(q.x, q.z)), []);
  const pos = new Float32Array(poly.length * 3);
  poly.forEach((q, i) => pos.set([q.x, TRAIL_Y - 0.05, q.z], i * 3));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(tri.flat());
  const mesh = new THREE.Mesh(g, flashMat.clone());
  scene.add(mesh);
  flashes.push({ mesh, t: 0, ok: inside.length > 0 });
  const ar = area(poly);
  for (let i = 0; i < Math.min(80, 10 + ar * 4); i++) {
    const q = poly[(Math.random() * poly.length) | 0], k = Math.random();
    spark(cx + (q.x - cx) * k, 0.2, cz + (q.z - cz) * k, rnd(-0.2, 0.2), rnd(0.8, 2.2), rnd(-0.2, 0.2), rnd(0.8, 1.6), inside.length ? GOLD : WHITE, rnd(0.05, 0.1));
  }
  if (inside.length) {
    let sum = 0;
    for (const m of inside) { m.caught = 0.001; sum += PTS[m.kind]; }
    const n = inside.length, gain = sum * n;
    score += gain; caughtTotal += n; maxOnce = Math.max(maxOnce, n); jarPulse = 1;
    popup(cx, 1, cz, n > 1 ? `+${gain} ×${n}` : `+${gain}`);
    if (n >= 5) { timeLeft += 3; setTimeout(() => popup(cx, 1, cz, '+3초', 'good'), 250); }
    chime(n);
  } else tone(392, 0.25, 'sine', 0.05);
  for (const w of wisps) {
    if (w.born < 1 || !pip(w.x, w.z, poly)) continue;
    timeLeft = Math.max(0, timeLeft - 5);
    popup(w.x, 1.2, w.z, '−5초', 'bad');
    for (let i = 0; i < 30; i++) spark(w.x, 0.9, w.z, rnd(-2, 2), rnd(0, 2), rnd(-2, 2), rnd(0.5, 1), BLUE);
    tone(150, 0.45, 'sawtooth', 0.05);
    [w.x, w.z] = freeSpot(9); w.born = 0;
  }
}

/* ------------------------------------------------------------ update */
function pushOut(o, r0) {
  const d = Math.hypot(o.x, o.z);
  if (d > WORLD_R) { o.x *= WORLD_R / d; o.z *= WORLD_R / d; if (o.vx !== undefined) { o.vx *= -0.3; o.vz *= -0.3; } }
  for (const c of colliders) {
    const dx = o.x - c.x, dz = o.z - c.z, dd = Math.hypot(dx, dz), m = c.r + r0;
    if (dd < m && dd > 1e-4) { o.x = c.x + dx / dd * m; o.z = c.z + dz / dd * m; }
  }
}
function pondOut(o, m) {
  const dx = o.x - POND.x, dz = o.z - POND.z, d = Math.hypot(dx, dz), r = POND.r + m;
  if (d < r && d > 1e-4) { o.x = POND.x + dx / d * r; o.z = POND.z + dz / d * r; }
}
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ndc = new THREE.Vector2(), hit = new THREE.Vector3();

function updPlayer(dt) {
  let ax = 0, az = 0;
  if (state === 'play') {
    if (input.down) {
      ndc.set(input.sx / W * 2 - 1, -(input.sy / H) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      if (ray.ray.intersectPlane(plane, hit)) {
        const dx = hit.x - P.x, dz = hit.z - P.z, d = Math.hypot(dx, dz);
        if (d > 0.15) { const s = Math.min(1, d / 1.4); ax = dx / d * s; az = dz / d * s; }
      }
    }
    const k = input.keys;
    ax += k.has('right') - k.has('left'); az += k.has('down') - k.has('up');
    const l = Math.hypot(ax, az); if (l > 1) { ax /= l; az /= l; }
  }
  P.vx += ax * 22 * dt; P.vz += az * 22 * dt;
  const fr = Math.pow(0.12, dt); P.vx *= fr; P.vz *= fr;
  let sp = Math.hypot(P.vx, P.vz);
  if (sp > 5.4) { P.vx *= 5.4 / sp; P.vz *= 5.4 / sp; sp = 5.4; }
  P.x += P.vx * dt; P.z += P.vz * dt;
  pushOut(P, 0.25); pondOut(P, 0.3);
  if (sp > 0.3) { const ta = Math.atan2(P.vx, P.vz); const da = ((ta - P.ang + Math.PI * 3) % TAU) - Math.PI; P.ang += da * Math.min(1, dt * 10); }
  P.step += sp * dt * 3.1;
  // pose
  const run = Math.min(1, sp / 4), sw = Math.sin(P.step);
  kid.position.set(P.x, Math.abs(Math.cos(P.step)) * 0.05 * run, P.z);
  kid.rotation.y = P.ang;
  kid.rotation.z = 0;
  K.kid_legL.rotation.x = sw * 0.75 * run;
  K.kid_legR.rotation.x = -sw * 0.75 * run;
  K.kid_armL.rotation.x = -sw * 0.6 * run + Math.sin(now * 2) * 0.04;
  K.kid_armL.rotation.z = -0.12;
  const armR = -0.95 + sw * 0.12 * run;
  K.kid_armR.rotation.x = armR;
  K.kid_jar.rotation.x = -armR + Math.sin(now * 3.1 + P.step) * 0.25 * run;
  K.kid_body.rotation.x = 0.12 * run;
  K.kid_head.rotation.x = 0.06 * run + Math.sin(now * 1.3) * 0.03;
  K.kid_head.rotation.y = Math.sin(now * 0.7) * 0.12 * (1 - run);
  kid.updateMatrixWorld(true);
  K.jarglow.getWorldPosition(P.jar);
  return sp;
}

function updMob(m, dt) {
  m.t += dt; m.born = Math.min(1, m.born + dt * 1.2);
  const live = state === 'play';
  if (m.caught) {
    m.caught += dt * 2.2;
    const k = Math.min(1, dt * 8);
    m.x += (P.jar.x - m.x) * k; m.z += (P.jar.z - m.z) * k; m.y += (P.jar.y - m.y) * k;
    if (m.obj) { m.obj.position.set(m.x, m.y, m.z); m.obj.scale.setScalar(Math.max(0.01, 1 - m.caught) * (m.kind === 'frog' ? 1.8 : 1.5)); }
    if (Math.random() < 0.5) spark(m.x, m.y, m.z, 0, 0.3, 0, 0.4, GOLD, 0.05);
    return;
  }
  const dx = m.x - P.x, dz = m.z - P.z, d = Math.hypot(dx, dz) || 1;
  if (m.kind === 'fly') {
    m.a += (Math.random() - 0.5) * 2.5 * dt;
    let tx = Math.cos(m.a) * 0.7, tz = Math.sin(m.a) * 0.7;
    if (live && d < 1.6) { tx += dx / d * 0.9; tz += dz / d * 0.9; }
    m.vx += (tx - m.vx) * dt * 1.6; m.vz += (tz - m.vz) * dt * 1.6;
    m.y = m.h + Math.sin(m.t * 0.9 + m.a) * 0.25;
  } else if (m.kind === 'moth') {
    m.a += Math.sin(m.t * 2.3) * dt * 1.8 + (Math.random() - 0.5) * dt * 2;
    let tx = Math.cos(m.a) * 1.5, tz = Math.sin(m.a) * 1.5;
    if (live && d < 2.6) { tx += dx / d * 2.4; tz += dz / d * 2.4; }
    m.vx += (tx - m.vx) * dt * 2.6; m.vz += (tz - m.vz) * dt * 2.6;
    m.y = m.h + Math.sin(m.t * 5) * 0.12;
    const fl = Math.sin(m.t * 15) * 0.85 + 0.15;
    m.wr.rotation.z = fl; m.wl.rotation.z = -fl;
    m.obj.rotation.y = Math.atan2(m.vx, m.vz);
    m.obj.rotation.x = 0.15;
  } else {
    m.hopT -= dt;
    if (m.hop > 0) m.hop -= dt; else { const f = Math.pow(0.002, dt); m.vx *= f; m.vz *= f; }
    const near = live && d < 2.2;
    if (m.hop <= 0 && (m.hopT <= 0 || (near && m.hopT < 1.1))) {
      const a = near ? Math.atan2(dz, dx) + rnd(-0.7, 0.7) : Math.random() * TAU, pw = near ? 5.4 : 2.6;
      m.vx = Math.cos(a) * pw; m.vz = Math.sin(a) * pw; m.hop = 0.42; m.hopT = rnd(1.5, 3.2);
      m.face = Math.atan2(m.vx, m.vz);
      if (near) tone(260, 0.07, 'square', 0.02);
    }
    const air = m.hop > 0 ? Math.sin((0.42 - m.hop) / 0.42 * Math.PI) : 0;
    m.y = air * 0.55;
    const leg = m.hop > 0 ? Math.min(1, (0.42 - m.hop) / 0.12) * (1 - air * 0.3) : 0;
    m.ll.rotation.x = leg * 1.1; m.lr.rotation.x = leg * 1.1;
    m.obj.rotation.y += ((((m.face - m.obj.rotation.y) + Math.PI * 3) % TAU) - Math.PI) * Math.min(1, dt * 12);
    m.obj.rotation.x = -air * 0.35;
    const breathe = 1 + Math.sin(m.t * 4) * 0.02 * (1 - air);
    m.obj.scale.set(1.8, 1.8 * breathe, 1.8);
  }
  m.x += m.vx * dt; m.z += m.vz * dt;
  const dc = Math.hypot(m.x, m.z);
  if (dc > WORLD_R - 0.5) { m.a = Math.atan2(-m.z, -m.x) + rnd(-0.6, 0.6); m.vx *= -0.5; m.vz *= -0.5; m.x *= (WORLD_R - 0.5) / dc; m.z *= (WORLD_R - 0.5) / dc; }
  if (m.kind === 'frog') { pondOut(m, 0.3); pushOut(m, 0.2); }
  if (m.obj) {
    m.obj.position.set(m.x, m.y, m.z);
    if (m.born < 1 && m.kind !== 'frog') m.obj.scale.setScalar(1.5 * m.born);
    if (m.born < 1 && m.kind === 'frog') m.obj.scale.setScalar(1.8 * m.born);
  }
}

function updWisp(w, dt) {
  w.t += dt; w.born = Math.min(1, w.born + dt * 0.5);
  const a = Math.atan2(P.z - w.z, P.x - w.x) + Math.sin(w.t * 0.8) * 1.0, sp = 1.25 + elapsed * 0.013;
  w.vx += (Math.cos(a) * sp - w.vx) * dt * 1.3; w.vz += (Math.sin(a) * sp - w.vz) * dt * 1.3;
  w.x += w.vx * dt; w.z += w.vz * dt;
  const d = Math.hypot(w.x, w.z); if (d > WORLD_R) { w.x *= WORLD_R / d; w.z *= WORLD_R / d; }
  w.mesh.position.set(w.x, 0.95 + Math.sin(w.t * 2) * 0.12, w.z);
  w.mesh.quaternion.copy(camera.quaternion);
  w.mesh.material.uniforms.uA.value = 0.25 + 0.75 * w.born;
  if (Math.random() < dt * 12) spark(w.x + rnd(-0.2, 0.2), 1.2, w.z + rnd(-0.2, 0.2), rnd(-0.2, 0.2), rnd(0.4, 1), rnd(-0.2, 0.2), rnd(0.4, 0.9), BLUE, 0.06);
  if (w.born < 1 || trail.length < 2) return;
  for (let i = 1; i < trail.length; i++) {
    if (segDist(w.x, w.z, trail[i - 1], trail[i]) < 0.4) {
      for (const q of trail) if (Math.random() < 0.5) spark(q.x, TRAIL_Y, q.z, rnd(-0.6, 0.6), rnd(0, 1), rnd(-0.6, 0.6), 0.7, BLUE, 0.07);
      trail = []; tone(140, 0.35, 'sawtooth', 0.04);
      break;
    }
  }
}

function update(dt) {
  now += dt; U.uTime.value = now;
  if (state === 'play') {
    timeLeft -= dt; elapsed += dt;
    if (timeLeft <= 0) { timeLeft = 0; end(); }
    const want = 1 + (elapsed > 20) + (elapsed > 40);
    if (wisps.length < want) spawnWisp();
    crickets();
  }
  const sp = updPlayer(dt);
  if (state === 'play') {
    const last = trail[trail.length - 1];
    if (!last || Math.hypot(P.jar.x - last.x, P.jar.z - last.z) > 0.2) { trail.push({ x: P.jar.x, z: P.jar.z, t: now }); checkLoop(); }
    if (sp > 1 && Math.random() < dt * 30) spark(P.jar.x, P.jar.y, P.jar.z, rnd(-0.3, 0.3), rnd(-0.1, 0.5), rnd(-0.3, 0.3), rnd(0.5, 1.1), GOLD, rnd(0.04, 0.08));
  }
  while (trail.length && now - trail[0].t > TRAIL_LIFE) trail.shift();
  if (trail.length > TMAX - 1) trail.splice(0, trail.length - (TMAX - 1));

  for (const m of mobs) updMob(m, dt);
  mobs = mobs.filter((m) => { if (m.caught >= 1) { removeMob(m); return false; } return true; });
  const q = quota(), cnt = { fly: 0, moth: 0, frog: 0 };
  for (const m of mobs) if (!m.caught) cnt[m.kind]++;
  for (const k in q) if (cnt[k] < q[k] && Math.random() < dt * 2) spawn(k);
  for (const w of wisps) updWisp(w, dt);

  for (const f of flashes) { f.t += dt; f.mesh.material.uniforms.uA.value = Math.max(0, 1 - f.t / 0.9) * (f.ok ? 1 : 0.35); }
  flashes = flashes.filter((f) => { if (f.t > 0.9) { scene.remove(f.mesh); f.mesh.geometry.dispose(); return false; } return true; });
  for (const s of spList) { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.vx *= 0.97; s.vz *= 0.97; }
  spList = spList.filter((s) => s.t < s.life);
  jarPulse = Math.max(0, jarPulse - dt * 1.5);

  // camera
  const tx = P.x + P.vx * 0.25, tz = P.z + P.vz * 0.25;
  if (state === 'title') {
    const a = now * 0.06;
    camera.position.set(Math.sin(a) * camDist * 0.55, camDist * 0.85, Math.cos(a) * camDist * 0.55);
    camera.lookAt(0, 0, 0);
  } else {
    const el = THREE.MathUtils.degToRad(57);
    const cx = tx, cz = tz + Math.cos(el) * camDist, cy = Math.sin(el) * camDist;
    const k = Math.min(1, dt * 3.2);
    camera.position.x += (cx - camera.position.x) * k;
    camera.position.y += (cy - camera.position.y) * k;
    camera.position.z += (cz - camera.position.z) * k;
    camera.lookAt(camera.position.x, 0, camera.position.z - Math.cos(el) * camDist);
  }
  const focus = state === 'title' ? new THREE.Vector3(0, 0, 0) : new THREE.Vector3(P.x, 0.4, P.z);
  focus.project(camera);
  const fy = focus.y * 0.5 + 0.5;
  for (const p of tilts) p.uniforms.uFocus.value = THREE.MathUtils.clamp(fy, 0.25, 0.75);
  // light follows view centre
  const cxz = state === 'title' ? [0, 0] : [P.x, P.z];
  moon.position.set(cxz[0] - 7, 16, cxz[1] - 5);
  moon.target.position.set(cxz[0], 0, cxz[1]);
  carpet.material.uniforms.uCenter.value.set(cxz[0], 0, cxz[1] - 2);
  carpet.material.uniforms.uPlayer.value.set(P.x, 0, P.z);

  // jar light
  const jarI = 0.9 + Math.min(1.4, caughtTotal * 0.035) + jarPulse * 2 + Math.sin(now * 7) * 0.05;
  jarLight.position.copy(P.jar);
  jarLight.intensity = jarI * 2.6;
  U.uJar.value.set(P.jar.x, P.jar.y, P.jar.z, jarI * 0.55);
  K.jarglow.scale.setScalar(0.8 + jarI * 0.25);
}

/* ------------------------------------------------------------ render buffers */
function writeBuffers() {
  // fireflies
  let n = 0;
  const near = [];
  for (const m of mobs) {
    if (m.kind !== 'fly' || n >= FMAX) continue;
    const blink = 0.3 + 0.7 * Math.pow(Math.sin(m.t * 1.6 + m.a * 4) * 0.5 + 0.5, 2);
    const a = blink * m.born * (m.caught ? 1 - m.caught : 1);
    ff.iP.setXYZ(n, m.x, m.y, m.z);
    ff.iC.setXYZ(n, a, 0, 0);
    ff.iS.setX(n, 0.6 * (m.caught ? 1 - m.caught * 0.7 : 1));
    near.push([Math.hypot(m.x - P.x, m.z - P.z), m.x, m.y, m.z, a * 0.32]);
    n++;
  }
  ff.g.instanceCount = n;
  ff.iP.needsUpdate = ff.iC.needsUpdate = ff.iS.needsUpdate = true;
  // glow array: nearest fireflies + trail samples
  near.sort((a, b) => a[0] - b[0]);
  const G = U.uGlow.value;
  let gi = 0;
  for (let i = 0; i < Math.min(20, near.length); i++) G[gi++].set(near[i][1], near[i][2], near[i][3], near[i][4]);
  const step = Math.max(1, Math.ceil(trail.length / (NG - gi)));
  for (let i = trail.length - 1; i >= 0 && gi < NG; i -= step) {
    const q = trail[i], al = Math.max(0, 1 - (now - q.t) / TRAIL_LIFE);
    G[gi++].set(q.x, TRAIL_Y, q.z, al * 0.32);
  }
  while (gi < NG) G[gi++].set(0, -99, 0, 0);
  for (let i = 0; i < 3; i++) {
    const w = wisps[i];
    U.uWisp.value[i].set(w ? w.x : 0, w ? 1 : -99, w ? w.z : 0, w ? 0.9 * (0.3 + 0.7 * w.born) : 0);
  }
  // sparkles
  spList.forEach((q, i) => {
    const a = 1 - q.t / q.life;
    sp.iP.setXYZ(i, q.x, q.y, q.z);
    sp.iC.setXYZ(i, q.col[0] * a, q.col[1] * a, q.col[2] * a);
    sp.iS.setX(i, q.size * 2.2 * (0.6 + 0.4 * a));
  });
  sp.g.instanceCount = spList.length;
  sp.iP.needsUpdate = sp.iC.needsUpdate = sp.iS.needsUpdate = true;
  // trail ribbon
  const tp = trGeo.attributes.position.array, tf = trGeo.attributes.aF.array;
  const pts = state === 'play' ? [...trail, { x: P.jar.x, z: P.jar.z, t: now }] : [];
  const W2 = 0.32;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const al = Math.max(0, 1 - (now - pts[i].t) / TRAIL_LIFE), w = W2 * (0.5 + 0.5 * al);
    const q = pts[i];
    tp.set([q.x - dz * w, TRAIL_Y, q.z + dx * w, q.x + dz * w, TRAIL_Y, q.z - dx * w], i * 6);
    tf.set([-1, al * al, 1, al * al], i * 4);
  }
  trGeo.setDrawRange(0, Math.max(0, (pts.length - 1) * 6));
  trGeo.attributes.position.needsUpdate = trGeo.attributes.aF.needsUpdate = true;
}

/* ------------------------------------------------------------ HUD + flow */
const ring = $('ring');
function hud() {
  $('score').textContent = score;
  $('time').textContent = Math.ceil(timeLeft);
  ring.style.strokeDashoffset = String(100 - Math.min(1, timeLeft / GAME_TIME) * 100);
  $('hud').classList.toggle('low', timeLeft < 10 && state === 'play');
}
function start() {
  try { if (!AC) { AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.gain.value = 0.9; master.connect(AC.destination); } if (AC.state === 'suspended') AC.resume(); } catch (e) { AC = null; }
  for (const m of mobs) removeMob(m);
  for (const w of wisps) scene.remove(w.mesh);
  for (const f of flashes) scene.remove(f.mesh);
  mobs = []; wisps = []; trail = []; flashes = []; spList = [];
  Object.assign(P, { x: 0, z: 2, vx: 0, vz: 0 });
  populate(true);
  score = 0; timeLeft = GAME_TIME; elapsed = 0; caughtTotal = 0; maxOnce = 0;
  state = 'play';
  $('start').hidden = true; $('over').hidden = true; $('hud').hidden = false;
}
const TIPS = ['개구리는 뛰어오른 직후가 잡을 기회예요.', '작은 원 여러 개보다 큰 원 하나가 점수가 커요.', '도깨비불은 아이를 따라와요. 멀리 돌아서 감싸 보세요.',
  '나비가 몰려 있는 곳을 크게 한 바퀴 돌아 보세요.', '빛줄기는 2초 남짓 지나면 사라져요. 빠르게 닫아야 해요.', '연못가에는 개구리가 많아요.'];
function end() {
  state = 'over'; input.down = false; trail = [];
  const nb = score > best;
  if (nb) { best = score; try { localStorage.setItem('firefly-loop-best', best); } catch (e) { /* storage unavailable */ } }
  $('best').textContent = best;
  $('fs').textContent = score; $('fc').textContent = caughtTotal; $('fm').textContent = maxOnce;
  $('fb').textContent = nb && score > 0 ? '새 최고 점수예요!' : `최고 점수 ${best}점`;
  $('tip').textContent = TIPS[(Math.random() * TIPS.length) | 0];
  $('over').hidden = false;
  setTimeout(() => $('again').focus(), 60);
  [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.8, 'triangle', 0.06, i * 0.13));
}
$('go').addEventListener('click', start);
$('again').addEventListener('click', start);

const cv = renderer.domElement;
cv.style.touchAction = 'none';
const setPos = (e) => { const r = cv.getBoundingClientRect(); input.sx = e.clientX - r.left; input.sy = e.clientY - r.top; };
cv.addEventListener('pointerdown', (e) => { input.down = true; setPos(e); try { cv.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ } e.preventDefault(); });
cv.addEventListener('pointermove', (e) => { if (input.down) setPos(e); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(ev, () => { input.down = false; });
const KEYMAP = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down', A: 'left', D: 'right', W: 'up', S: 'down' };
addEventListener('keydown', (e) => { const k = KEYMAP[e.key]; if (k) { input.keys.add(k); if (state === 'play') e.preventDefault(); } });
addEventListener('keyup', (e) => { const k = KEYMAP[e.key]; if (k) input.keys.delete(k); });
addEventListener('blur', () => { input.keys.clear(); input.down = false; });

/* ------------------------------------------------------------ loop */
populate(true);
let last = performance.now(), slow = 0, frames = 0;
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  update(dt);
  writeBuffers();
  composer.render();
  hud();
  // adapt resolution on slow devices
  frames++;
  slow += dt > 1 / 40 ? 1 : 0;
  if (frames >= 90) {
    if (slow > 45 && PR > 0.8) { PR = Math.max(0.75, PR - 0.25); renderer.setPixelRatio(PR); resize(); }
    frames = 0; slow = 0;
  }
  requestAnimationFrame(frame);
}
$('loading').hidden = true;
$('start').hidden = false;
requestAnimationFrame(frame);
window.__dbg = (d) => { camDist = d; };
window.__game = { update, input, spawn, get trail() { return trail; }, get score() { return score; }, get state() { return state; }, get mobs() { return mobs; }, P, camera, W: () => W, H: () => H };
