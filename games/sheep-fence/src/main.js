// 양몰이 울타리 — 3D (three.js). 모델은 tools/build_models.py(Blender)가 만든 assets/models.glb.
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
const WORLD_R = 12.5, GAME_TIME = 80, FENCE_LIFE = 2.9, POST_GAP = 0.42, BARK_CD = 1.8;
const KINDS = {
  white: { pts: 10, model: 'Sheep', s: 1.6, sp: 2.5, fear: 3.0 },
  lamb: { pts: 20, model: 'Sheep', s: 1.05, sp: 3.3, fear: 2.7 },
  black: { pts: 30, model: 'SheepBlack', s: 1.6, sp: 3.0, fear: 3.7 },
  gold: { pts: 100, model: 'Sheep', s: 1.35, sp: 3.6, fear: 4.2 },
};
// the sheep's home: a fenced yard at the north edge with its gate facing the field
const HOME = { hw: 3.2, back: -11.6, front: -8.0, gate: 1.6 };
const inHome = (x, z, m = 0) => Math.abs(x) < HOME.hw - m && z < HOME.front - m && z > HOME.back + m;
const flockFor = (d) => Math.min(20, 8 + d * 2);
const goalFor = (d) => flockFor(d) - 2 - Math.floor(d / 2);
const MOBILE = matchMedia('(pointer:coarse)').matches || Math.min(innerWidth, innerHeight) < 600;
const rnd = (a, b) => a + Math.random() * (b - a);
let seed = 20261208;
const srand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const srnd = (a, b) => a + srand() * (b - a);
const backOut = (t) => { const c = 2.2; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
// shortest-turn blend; works however far the angles have wound up
const angLerp = (a, b, k) => a + (((((b - a) % TAU) + TAU * 1.5) % TAU) - Math.PI) * k;

/* ------------------------------------------------------------ renderer */
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
const PR_MAX = Math.min(devicePixelRatio || 1, 2);
let PR = PR_MAX;
renderer.setPixelRatio(PR);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.05;
stage.prepend(renderer.domElement);
renderer.domElement.setAttribute('aria-label', '게임 화면');

const scene = new THREE.Scene();
const FOG = new THREE.Color('#cfeab4');
scene.background = FOG.clone();
scene.fog = new THREE.FogExp2(FOG, 0.014);
const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 160);

const hemi = new THREE.HemisphereLight('#eef8ff', '#8fbf5c', 1.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff2d8', 2.9);
sun.castShadow = true;
sun.shadow.mapSize.set(MOBILE ? 1024 : 2048, MOBILE ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 60 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.03;
sun.shadow.radius = 3;
scene.add(sun, sun.target);

/* ------------------------------------------------------------ shaders shared */
const U = { uTime: { value: 0 } };
const NOISE_GLSL = /* glsl */`
uniform float uTime;
float hash2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vnoise(p);p*=2.03;a*=.5;}return s;}
float cloud(vec2 p){return smoothstep(.5,.66,fbm(p*.05+vec2(uTime*.02,uTime*.011)));}`;

const GRAD = new THREE.DataTexture(new Uint8Array([105, 105, 105, 255, 175, 175, 175, 255, 232, 232, 232, 255, 255, 255, 255, 255]), 4, 1);
GRAD.minFilter = GRAD.magFilter = THREE.NearestFilter;
GRAD.needsUpdate = true;

function inject(mat, { sway = 0, ground = false } = {}) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime;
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
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;\n' + NOISE_GLSL)
      .replace('#include <opaque_fragment>', 'outgoingLight*=1.-cloud(vWP.xz)*.2;\n#include <opaque_fragment>');
    if (ground) fs = fs.replace('#include <color_fragment>', `#include <color_fragment>
      float n1=fbm(vWP.xz*.11),n2=fbm(vWP.xz*.8+7.);
      diffuseColor.rgb*=mix(.8,1.16,n1)*mix(.93,1.06,n2);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.08,1.02,.8),smoothstep(.55,.75,fbm(vWP.xz*.07+3.)));`);
    sh.fragmentShader = fs;
  };
  mat.customProgramCacheKey = () => 'g' + sway + (ground ? 'G' : '') + mat.type;
  return mat;
}
const OUTLINES = new Map();
function outlineMat(th) {
  if (OUTLINES.has(th)) return OUTLINES.get(th);
  const m = new THREE.MeshBasicMaterial({ color: '#2b3d20', side: THREE.BackSide });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed+=normalize(normal)*${th.toFixed(4)};`);
  };
  m.customProgramCacheKey = () => 'ol' + th;
  OUTLINES.set(th, m);
  return m;
}

/* ------------------------------------------------------------ ground */
function groundTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#8fd35a';
  g.fillRect(0, 0, 512, 512);
  let s = 3;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 700; i++) {
    const x = r() * 512, y = r() * 512, rr = 6 + r() * 34;
    g.fillStyle = ['rgba(120,196,70,.45)', 'rgba(170,226,110,.4)', 'rgba(104,180,64,.3)', 'rgba(190,230,120,.25)'][i % 4];
    g.beginPath(); g.ellipse(x, y, rr, rr * (0.5 + r() * 0.5), r() * 3, 0, TAU); g.fill();
  }
  for (let i = 0; i < 2400; i++) {
    const x = r() * 512, y = r() * 512;
    g.strokeStyle = r() < 0.5 ? `rgba(70,140,40,${0.25 + r() * 0.3})` : `rgba(200,240,140,${0.25 + r() * 0.3})`;
    g.lineWidth = 1.2 + r();
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 7, y - 3 - r() * 6); g.stroke();
  }
  for (let i = 0; i < 160; i++) {
    g.fillStyle = ['#ffffff', '#fff3a6', '#ffd1e6'][i % 3];
    g.beginPath(); g.arc(r() * 512, r() * 512, 1.6 + r() * 1.2, 0, TAU); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(18, 18);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const ground = new THREE.Mesh(new THREE.CircleGeometry(80, 96),
  inject(new THREE.MeshLambertMaterial({ map: groundTexture() }), { ground: true }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

/* ------------------------------------------------------------ grass carpet (instanced blades) */
const TILE = 40;
function makeCarpet(count) {
  const g = new THREE.InstancedBufferGeometry();
  const ws = [0.08, 0.06, 0.032, 0];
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
    off[i * 4 + 3] = 0.1 + Math.pow(Math.random(), 1.8) * 0.26;
    vr[i * 3] = Math.random(); vr[i * 3 + 1] = Math.random() * 2 - 1; vr[i * 3 + 2] = Math.random();
  }
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4));
  g.setAttribute('aVar', new THREE.InstancedBufferAttribute(vr, 3));
  g.instanceCount = count;
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uTime: U.uTime, uCenter: { value: new THREE.Vector3() }, uPlayer: { value: new THREE.Vector3() }, uTile: { value: TILE },
      uFogC: { value: FOG }, uFogD: { value: 0.014 } },
    vertexShader: NOISE_GLSL + `
      attribute vec4 aOff; attribute vec3 aVar;
      uniform vec3 uCenter; uniform vec3 uPlayer; uniform float uTile; uniform float uFogD;
      varying vec3 vCol; varying float vFog;
      void main(){
        vec2 base=uCenter.xz+mod(aOff.xy-uCenter.xz+uTile*.5,uTile)-uTile*.5;
        float pat=fbm(base*.3);
        float h=aOff.w*(0.6+0.8*pat);
        float t=position.y;
        float c=cos(aOff.z),s=sin(aOff.z);
        vec3 p=vec3(position.x*c,t*h,position.x*s);
        float w=sin(uTime*1.6+base.x*.4+base.y*.3)*.55+sin(uTime*2.7+base.x*1.2-base.y*.7)*.2;
        vec2 bend=vec2(w*.24+aVar.y*.14,w*.1+aVar.y*.06)*t*t*h*2.;
        vec2 dp=base-uPlayer.xz;float dl=length(dp);float push=smoothstep(.8,0.,dl);
        bend+=normalize(dp+1e-4)*push*.45*t*h*2.; p.y*=1.-push*.5*t;
        p.xz+=bend;
        vec3 wp=vec3(base.x,0.,base.y)+p;
        vec4 mv=viewMatrix*vec4(wp,1.);gl_Position=projectionMatrix*mv;
        vec3 tipC=mix(vec3(.32,.72,.12),vec3(.62,.86,.2),aVar.x*aVar.x);
        tipC=mix(tipC,vec3(.18,.55,.1),step(.82,aVar.z));
        tipC*=mix(.85,1.12,pat);
        vec3 col=mix(vec3(.1,.3,.05),tipC,.35+.65*t);
        vCol=col*(1.-cloud(wp.xz)*.2)*1.02;
        vFog=1.-exp(-uFogD*uFogD*mv.z*mv.z);
      }`,
    fragmentShader: `uniform vec3 uFogC; varying vec3 vCol; varying float vFog; void main(){gl_FragColor=vec4(mix(vCol,uFogC,vFog),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}
const carpet = makeCarpet(MOBILE ? 22000 : 44000);
scene.add(carpet);

/* ------------------------------------------------------------ models */
const gltf = await new Promise((res, rej) =>
  new GLTFLoader().parse(MODELS.buffer.slice(MODELS.byteOffset, MODELS.byteOffset + MODELS.byteLength), '', res, rej));
gltf.scene.updateMatrixWorld(true);
const MAT_CACHE = new Map();
function toon(mat, sway = 0) {
  const key = mat.uuid + ':' + sway;
  if (MAT_CACHE.has(key)) return MAT_CACHE.get(key);
  const m = new THREE.MeshToonMaterial({
    name: mat.name, color: mat.color, vertexColors: !!mat.vertexColors, gradientMap: GRAD,
    emissive: mat.emissive, emissiveIntensity: mat.emissiveIntensity ?? 1, side: mat.side,
  });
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
function placeInstanced(name, list, { sway = 0, cast = true, outline = 0 } = {}, parent = scene) {
  if (!list.length) return;
  const tmp = new THREE.Matrix4();
  for (const p of parts(name)) {
    const im = new THREE.InstancedMesh(p.geo, toon(p.mat, sway), list.length);
    list.forEach((M, i) => im.setMatrixAt(i, tmp.multiplyMatrices(M, p.m)));
    im.castShadow = cast;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    parent.add(im);
    if (outline) {
      const ol = new THREE.InstancedMesh(p.geo, outlineMat(outline), list.length);
      ol.instanceMatrix = im.instanceMatrix;
      ol.boundingSphere = im.boundingSphere;
      parent.add(ol);
    }
  }
}
function cloneModel(name, scale = 1, outline = 0.02) {
  const o = gltf.scene.getObjectByName(name).clone(true);
  o.position.set(0, 0, 0);
  o.scale.setScalar(scale);
  const meshes = [];
  o.traverse((c) => { if (c.isMesh) meshes.push(c); });
  for (const c of meshes) {
    c.castShadow = true; c.receiveShadow = true;
    c.material = toon(c.material, 0);
    if (outline) { const ol = new THREE.Mesh(c.geometry, outlineMat(outline)); ol.castShadow = false; c.add(ol); }
  }
  scene.add(o);
  return o;
}
const M4 = (x, z, s = 1, ry = srand() * TAU, sy = s, y = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, sy, s));
const railM = (ax, az, bx, bz, y, s = 1) => {
  const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz);
  return new THREE.Matrix4().compose(new THREE.Vector3((ax + bx) / 2, y, (az + bz) / 2),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(dz, dx)), new THREE.Vector3(l + 0.06, s, s));
};

/* ------------------------------------------------------------ scatter world */
const colliders = [];
const WING = { x: 10.25, z: -7.15 };
const YARD_WALLS = [[-HOME.hw, HOME.back, HOME.hw, HOME.back, 5], [-HOME.hw, HOME.back, -HOME.hw, HOME.front, 3], [HOME.hw, HOME.back, HOME.hw, HOME.front, 3],
  [-HOME.hw, HOME.front, -HOME.gate, HOME.front, 2], [HOME.gate, HOME.front, HOME.hw, HOME.front, 2],
  // wings out to the ranch fence: a funnel, so no sheep can hide in the corners behind the yard
  [-HOME.hw, HOME.front, -WING.x, WING.z, 6], [HOME.hw, HOME.front, WING.x, WING.z, 6]];
const WALL_SEGS = YARD_WALLS.map(([x0, z0, x1, z1]) => [{ x: x0, z: z0 }, { x: x1, z: z1 }]);
const GATE_SEG = [{ x: -HOME.gate, z: HOME.front }, { x: HOME.gate, z: HOME.front }];
const BARN = { x: 0, z: -(WORLD_R + 3.4) };
function scatter() {
  const L = {};
  const add = (k, M) => (L[k] = L[k] || []).push(M);
  const free = (x, z, r) => Math.hypot(x, z + 5.5) > 3.2 && !(Math.abs(x) < HOME.hw + 2 + r && z < HOME.front + 3 + r) && !(Math.hypot(x, z) < WORLD_R + 1 && z < HOME.front + 1.4 + r) && colliders.every((c) => Math.hypot(c.x - x, c.z - z) > c.r + r);
  const spot = (minR, maxR, r) => {
    for (let k = 0; k < 60; k++) {
      const a = srand() * TAU, rr = Math.sqrt(srnd(minR * minR, maxR * maxR));
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if (free(x, z, r)) return [x, z];
    }
    return null;
  };
  const nearBarn = (x, z, m) => Math.abs(x - BARN.x) < 3.2 + m && Math.abs(z - BARN.z) < 2.6 + m;
  // ranch fence around the field
  const FR = WORLD_R + 0.7, NP = Math.round(TAU * FR / 1.25);
  for (let i = 0; i < NP; i++) {
    const a0 = i / NP * TAU, a1 = (i + 1) / NP * TAU;
    const x0 = Math.cos(a0) * FR, z0 = Math.sin(a0) * FR, x1 = Math.cos(a1) * FR, z1 = Math.sin(a1) * FR;
    add('fence_post', M4(x0, z0, 1.15, srnd(-0.2, 0.2) - a0, 1.2));
    add('fence_rail', railM(x0, z0, x1, z1, 0.27));
    add('fence_rail', railM(x0, z0, x1, z1, 0.55));
  }
  // the sheep's yard: three walls and a wide gate facing the field
  const yard = (x0, z0, x1, z1, n) => {
    for (let i = 0; i <= n; i++) add('fence_post', M4(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, 1.15, srnd(-0.2, 0.2), 1.2));
    for (let i = 0; i < n; i++) {
      const ax = x0 + (x1 - x0) * i / n, az = z0 + (z1 - z0) * i / n, bx = x0 + (x1 - x0) * (i + 1) / n, bz = z0 + (z1 - z0) * (i + 1) / n;
      add('fence_rail', railM(ax, az, bx, bz, 0.27)); add('fence_rail', railM(ax, az, bx, bz, 0.55));
    }
  };
  for (const [x0, z0, x1, z1, n] of YARD_WALLS) yard(x0, z0, x1, z1, n);
  for (const sx of [-1, 1]) add('fence_post', M4(sx * HOME.gate, HOME.front, 1.7, 0, 1.25));
  // barn + hay
  add('barn', M4(BARN.x, BARN.z, 1.5, 0));
  for (const [dx, dz, ry] of [[3.4, 1.2, 0.3], [4.3, 0.4, 1.2], [3.8, 0.8, 0.6], [-3.2, 1.6, -0.2]]) add('hay', M4(BARN.x + dx, BARN.z + dz, 1.1, ry, 1.1, dx === 3.8 ? 0.62 : 0));
  // trees + bushes outside the field
  for (let i = 0; i < 52; i++) {
    const a = i / 52 * TAU + srnd(-0.05, 0.05), r = srnd(WORLD_R + 2.6, WORLD_R + 10);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (nearBarn(x, z, 1.2)) continue;
    add(srand() < 0.55 ? 'tree_round' : 'tree_pine', M4(x, z, srnd(1.1, 1.7)));
  }
  for (let i = 0; i < 44; i++) {
    const a = srand() * TAU, r = srnd(WORLD_R + 1.5, WORLD_R + 4), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (nearBarn(x, z, 0.5)) continue;
    add(i % 3 ? 'bush' : 'grass_lime', M4(x, z, srnd(1, 1.6)));
  }
  for (let i = 0; i < 70; i++) {
    const a = srand() * TAU, r = srnd(WORLD_R + 0.9, WORLD_R + 6), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!nearBarn(x, z, 0)) add(['flowers_yellow', 'flowers_pink', 'flowers_white', 'grass_lime'][i % 4], M4(x, z, srnd(1.2, 1.8)));
  }
  const SWAY = { grass_lime: 0.12, flowers_yellow: 0.35, flowers_pink: 0.35, flowers_white: 0.35 };
  const OL = { tree_round: 0.022, tree_pine: 0.02, bush: 0.022, rock_0: 0.02, rock_1: 0.02, rock_2: 0.02, hay: 0.02, fence_post: 0.014, mushroom: 0.012 };
  for (const k in L) placeInstanced(k, L[k], { sway: SWAY[k] || 0, cast: !k.startsWith('flowers') && k !== 'grass_lime', outline: OL[k] || 0 });
}
scatter();
{ // straw floor inside the yard, so home reads at a glance
  const g = new THREE.PlaneGeometry(HOME.hw * 2 - 0.2, HOME.front - HOME.back - 0.2).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshToonMaterial({ color: '#f1d98a', gradientMap: GRAD }));
  m.position.set(0, 0.025, (HOME.front + HOME.back) / 2); m.receiveShadow = true;
  scene.add(m);
}

/* ------------------------------------------------------------ a different field every day */
const LAYOUTS = [
  { name: '넓은 풀밭', kind: 'meadow' }, { name: '연못 목장', kind: 'pond' }, { name: '산울타리 길', kind: 'hedge' },
  { name: '쌍둥이 연못', kind: 'ponds' }, { name: '바위 골짜기', kind: 'rocks' }, { name: '과수원', kind: 'orchard' },
];
const layoutFor = (d) => LAYOUTS[(d - 1) % LAYOUTS.length];
const layGroup = new THREE.Group();
scene.add(layGroup);
const WATER = new THREE.MeshToonMaterial({ color: '#62c3ea', gradientMap: GRAD });
const SHORE = new THREE.MeshToonMaterial({ color: '#e8d69e', gradientMap: GRAD });
const LILY = new THREE.MeshToonMaterial({ color: '#58a83e', gradientMap: GRAD });
let layDay = -1;
function buildLayout(d) {
  if (layDay === d) return;
  layDay = d;
  for (const c of [...layGroup.children]) { layGroup.remove(c); if (c.isInstancedMesh) c.dispose(); else if (c.geometry) c.geometry.dispose(); }
  for (let i = colliders.length - 1; i >= 0; i--) if (colliders[i].lay) colliders.splice(i, 1);
  let sd = d * 7919 + 13;
  const rr = () => ((sd = (sd * 16807) % 2147483647) / 2147483647), rn = (a, b) => a + rr() * (b - a);
  for (let i = 0; i < 5; i++) rr();
  const L = {}, add = (k, M) => (L[k] = L[k] || []).push(M);
  // keep the gate, the dog's start and the yard's wings clear
  const ok = (x, z, r, tight = false) => Math.hypot(x, z) < WORLD_R - 1 - r && !(Math.abs(x) < HOME.hw + 2.6 + r && z < HOME.front + 4.2 + r)
    && Math.hypot(x, z + 5.6) > 2.6 + r && z > HOME.front + 1.8 + r && colliders.every((c) => Math.hypot(c.x - x, c.z - z) > c.r + r + (tight ? -0.7 : 0.15));
  const spotL = (minR, maxR, r) => {
    for (let k = 0; k < 80; k++) {
      const a = rr() * TAU, q = Math.sqrt(rn(minR * minR, maxR * maxR)), x = Math.cos(a) * q, z = Math.sin(a) * q;
      if (ok(x, z, r)) return [x, z];
    }
    return null;
  };
  const solid = (k, x, z, r, sc, extra = true, tight = false) => {
    if (!ok(x, z, r * sc, tight)) return false;
    add(k, M4(x, z, sc, rr() * TAU));
    colliders.push({ x, z, r: r * sc, lay: true });
    if (extra && rr() < 0.5) add('grass_lime', M4(x + rn(-0.8, 0.8), z + rn(-0.8, 0.8), rn(0.9, 1.3), rr() * TAU));
    return true;
  };
  const rock = (x, z, tight = false) => solid('rock_' + ((rr() * 3) | 0), x, z, 0.48, rn(1.1, 1.35), true, tight);
  const bush = (x, z, sc = 1.1, tight = false) => solid('bush', x, z, 0.5, sc, false, tight);
  const tree = (x, z) => solid('tree_round', x, z, 0.34, rn(1.15, 1.35));
  const some = (fn, n, minR = 4, maxR = WORLD_R - 2, r = 0.7) => { for (let i = 0; i < n; i++) { const p = spotL(minR, maxR, r); if (p) fn(p[0], p[1]); } };
  const pond = (x, z, r) => {
    const shore = new THREE.Mesh(new THREE.CircleGeometry(r + 0.38, 44).rotateX(-Math.PI / 2), SHORE);
    shore.position.set(x, 0.03, z); shore.receiveShadow = true; layGroup.add(shore);
    const w = new THREE.Mesh(new THREE.CircleGeometry(r, 44).rotateX(-Math.PI / 2), WATER);
    w.position.set(x, 0.045, z); w.receiveShadow = true; layGroup.add(w);
    for (let i = 0; i < 4; i++) {
      const a = rr() * TAU, q = rr() * r * 0.7, pad = new THREE.Mesh(new THREE.CircleGeometry(rn(0.14, 0.24), 12, 0.4, TAU - 0.5).rotateX(-Math.PI / 2), LILY);
      pad.position.set(x + Math.cos(a) * q, 0.055, z + Math.sin(a) * q); pad.rotation.y = rr() * TAU; layGroup.add(pad);
    }
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + rn(-0.2, 0.2); add(i % 3 ? 'grass_lime' : 'flowers_white', M4(x + Math.cos(a) * (r + 0.45), z + Math.sin(a) * (r + 0.45), rn(1, 1.5), rr() * TAU)); }
    colliders.push({ x, z, r: r + 0.08, lay: true });
  };
  const kind = layoutFor(d).kind, hard = Math.floor((d - 1) / LAYOUTS.length); // later rounds get busier
  if (kind === 'meadow') { some(rock, 5 + hard); some(bush, 3); some(tree, 1, 6, WORLD_R - 3); some((x, z) => solid('hay', x, z, 0.48, 1.1), 2, 5); }
  if (kind === 'pond') { const p = spotL(2.5, 7, 2.6); if (p) pond(p[0], p[1], 2.3); some(rock, 3 + hard); some(bush, 2); }
  if (kind === 'ponds') { for (let i = 0; i < 2; i++) { const p = spotL(3, WORLD_R - 3.5, 2.1); if (p) pond(p[0], p[1], rn(1.5, 1.9)); } some(rock, 2 + hard); some(tree, 1, 6, WORLD_R - 3); }
  if (kind === 'hedge') { // a long hedge across the field with two gaps to drive the flock through
    const z0 = rn(0.8, 3.2), g1 = rn(-7.5, -2.5), g2 = rn(2.5, 7.5), gw = 1.5 - Math.min(0.4, hard * 0.15);
    for (let x = -11.5; x <= 11.5; x += 0.9) if (Math.abs(x - g1) > gw && Math.abs(x - g2) > gw) bush(x, z0 + Math.sin(x * 0.35) * 0.6, rn(1, 1.15), true);
    some(rock, 2 + hard);
  }
  if (kind === 'rocks') { // two rocky ridges forming a valley that opens toward the yard
    for (const sx of [-1, 1]) {
      const gap = rn(0.25, 0.75);
      for (let t = 0; t <= 1.001; t += 0.13) { if (Math.abs(t - gap) < 0.1) continue; rock(sx * (9.5 - t * 4.6), -3.5 + t * 9 + rn(-0.2, 0.2), true); }
    }
    some(bush, 2 + hard);
  }
  if (kind === 'orchard') {
    for (const x of [-6.5, -2.2, 2.2, 6.5]) for (const z of [0.5, 4.2, 7.9]) if (rr() > 0.22) tree(x + rn(-0.6, 0.6), z + rn(-0.6, 0.6));
    some((x, z) => solid('hay', x, z, 0.48, 1.1), 1 + hard, 4);
  }
  for (let c = 0; c < 22; c++) { // flowers and tufts, wherever they fit
    const p = spotL(2, WORLD_R - 0.8, 0.2);
    if (!p) continue;
    const k = ['flowers_yellow', 'flowers_white', 'flowers_pink', 'grass_lime', 'grass_lime', 'mushroom'][c % 6];
    const n = k === 'mushroom' ? 1 : 2 + ((rr() * 3) | 0);
    for (let i = 0; i < n; i++) add(k, M4(p[0] + rn(-0.9, 0.9), p[1] + rn(-0.9, 0.9), rn(1.1, 1.6), rr() * TAU));
  }
  const SW = { grass_lime: 0.12, flowers_yellow: 0.35, flowers_pink: 0.35, flowers_white: 0.35 };
  const OLW = { tree_round: 0.022, bush: 0.022, rock_0: 0.02, rock_1: 0.02, rock_2: 0.02, hay: 0.02, mushroom: 0.012 };
  for (const k in L) placeInstanced(k, L[k], { sway: SW[k] || 0, cast: !k.startsWith('flowers') && k !== 'grass_lime', outline: OLW[k] || 0 }, layGroup);
}
buildLayout(1);

/* ------------------------------------------------------------ dog */
const DOG_S = 1.85;
const dog = cloneModel('Dog', DOG_S, 0.016);
const D = {};
for (const n of ['dog_head', 'dog_tail', 'dog_legFL', 'dog_legFR', 'dog_legBL', 'dog_legBR']) D[n] = dog.getObjectByName(n);
const P = { x: 0, z: 2, vx: 0, vz: 0, ang: Math.PI, step: 0, bark: 0, cd: 0, ax: 0, az: 0 };

/* ------------------------------------------------------------ particles (soft discs + hearts) */
function billboards(max) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const iP = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3), iC = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4),
    iS = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2);
  for (const a of [iP, iC, iS]) a.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('iP', iP); g.setAttribute('iC', iC); g.setAttribute('iS', iS);
  g.instanceCount = 0;
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 iP; attribute vec4 iC; attribute vec2 iS; varying vec4 vC; varying vec2 vQ; varying float vT;
      void main(){vC=iC;vQ=position.xy*2.;vT=iS.y;vec4 mv=viewMatrix*vec4(iP,1.);mv.xy+=position.xy*iS.x;gl_Position=projectionMatrix*mv;}`,
    fragmentShader: `varying vec4 vC; varying vec2 vQ; varying float vT;
      void main(){float a;
        if(vT<.5){float d2=dot(vQ,vQ);a=smoothstep(1.,.55,d2);}
        else{vec2 p=vQ*1.32;p.y=p.y+.12;float h=pow(p.x*p.x+p.y*p.y-1.,3.)-p.x*p.x*p.y*p.y*p.y;a=smoothstep(.02,-.04,h);}
        if(a<.01)discard;gl_FragColor=vec4(vC.rgb,vC.a*a);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  scene.add(mesh);
  return { g, iP, iC, iS, max };
}
const SMAX = 600;
const sp = billboards(SMAX);
let spList = [];
function puff(x, y, z, vx, vy, vz, life, col, size = 0.2, type = 0, grow = 0, grav = 0) {
  if (spList.length >= SMAX) spList.shift();
  spList.push({ x, y, z, vx, vy, vz, life, t: 0, col, size, type, grow, grav });
}
const C_WOOL = [1, 1, 0.97, 0.95], C_DUST = [0.93, 0.88, 0.74, 0.55], C_HEART = [1, 0.42, 0.62, 1], C_GOLD = [1, 0.85, 0.3, 1], C_LEAF = [0.55, 0.85, 0.3, 1];

/* ------------------------------------------------------------ fence (dynamic instances) */
const MAXP = 520, MAXR = 1040, MAXD = 70;
const postPart = parts('fence_post')[0], railPart = parts('fence_rail')[0];
function dynIM(part, max, th) {
  const im = new THREE.InstancedMesh(part.geo, toon(part.mat), max);
  im.count = 0; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const ol = new THREE.InstancedMesh(part.geo, outlineMat(th), max);
  ol.instanceMatrix = im.instanceMatrix; ol.count = 0; ol.frustumCulled = false;
  scene.add(im, ol);
  return { im, ol, base: part.m };
}
const fPost = dynIM(postPart, MAXP, 0.016), fRail = dynIM(railPart, MAXR, 0.012), fDeb = dynIM(railPart, MAXD, 0.012);
let trail = [], ghosts = [], debris = [];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();

/* ------------------------------------------------------------ fx meshes */
const ringGeo = new THREE.RingGeometry(0.86, 1, 64);
ringGeo.rotateX(-Math.PI / 2);
let rings = [], flashes = [];
function ringFx(x, z, col, maxR, dur) {
  const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false, fog: false }));
  m.position.set(x, 0.06, z);
  m.renderOrder = 4;
  scene.add(m);
  rings.push({ m, t: 0, maxR, dur });
}

/* ------------------------------------------------------------ postprocessing */
const TiltShader = {
  uniforms: { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2(1, 0) }, uRes: { value: new THREE.Vector2(1, 1) },
    uFocus: { value: 0.5 }, uAmt: { value: 3 }, uVig: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uDir,uRes; uniform float uFocus,uAmt,uVig; varying vec2 vUv;
    void main(){float b=smoothstep(.24,.62,abs(vUv.y-uFocus))*uAmt;vec2 st=uDir/uRes*b;
      vec4 c=texture2D(tDiffuse,vUv)*.2270270270;
      c+=(texture2D(tDiffuse,vUv+st*1.3846153846)+texture2D(tDiffuse,vUv-st*1.3846153846))*.3162162162;
      c+=(texture2D(tDiffuse,vUv+st*3.2307692308)+texture2D(tDiffuse,vUv-st*3.2307692308))*.0702702703;
      if(uVig>.5){vec2 q=vUv-.5;c.rgb*=mix(1.,.78,smoothstep(.3,.9,length(q*vec2(1.,1.15))));c.rgb*=vec3(1.02,1.01,.97);}
      gl_FragColor=c;}`,
};
const composer = new EffectComposer(renderer);
composer.renderTarget1.samples = 4; composer.renderTarget2.samples = 4;
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.16, 0.4, 1.05);
composer.addPass(bloom);
const tilts = [0, 1, 2, 3].map((i) => {
  const t = new ShaderPass(TiltShader);
  t.uniforms.uDir.value.set(i % 2 ? 0 : 1, i % 2 ? 1 : 0);
  t.uniforms.uAmt.value = i < 2 ? 1.2 : 0.6;
  if (i === 3) t.uniforms.uVig.value = 1;
  composer.addPass(t);
  return t;
});
composer.addPass(new OutputPass());

let W = 1, H = 1, camDist = 24, distWide = 24, distNear = 18, dbgDist = 0;
const VIEWS = ['wide', 'near', 'chase'], VIEW_LABEL = { wide: '멀리', near: '가까이', chase: '뒤에서' };
let view = 'wide', camYaw = 0, camFov = 30;
try { const v = localStorage.getItem('sheep-fence-view'); if (VIEWS.includes(v)) view = v; } catch (e) { /* storage unavailable */ }
const look = new THREE.Vector3();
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
  const tan30 = Math.tan(THREE.MathUtils.degToRad(15));
  distWide = Math.max(12 / (2 * tan30), 9.2 / (2 * tan30 * camera.aspect));
  distNear = Math.max(8.6 / (2 * tan30), 6.6 / (2 * tan30 * camera.aspect));
  camDist = distWide;
  for (const p of tilts) p.uniforms.uRes.value.set(W * PR, H * PR);
}
new ResizeObserver(resize).observe(stage);
resize();

/* ------------------------------------------------------------ game state */
let sheep = [], wolves = [];
let score = 0, timeLeft = GAME_TIME, state = 'title', elapsed = 0, now = 0, postCount = 0;
let best = 0;
try { best = +localStorage.getItem('sheep-fence-best') || 0; } catch (e) { /* storage unavailable */ }
const input = { keys: new Set(), jx: 0, jy: 0 };

function freeSpot(minD, minR = 0, maxR = WORLD_R - 1.2) {
  for (let k = 0; k < 50; k++) {
    const a = Math.random() * TAU, r = Math.sqrt(rnd(minR * minR, maxR * maxR));
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x - P.x, z - P.z) > minD && !(Math.abs(x) < HOME.hw + 3 && z < HOME.front + 3.5) && z > HOME.front + 1.6 && colliders.every((c) => Math.hypot(c.x - x, c.z - z) > c.r + 0.5)) return [x, z];
  }
  return [WORLD_R - 2, 0];
}
const GOLD_MATS = new Map();
function goldify(obj) {
  obj.traverse((c) => {
    if (!c.isMesh || !c.material.name || !c.material.name.startsWith('wool_')) return;
    let m = GOLD_MATS.get(c.material.uuid);
    if (!m) {
      m = c.material.clone();
      m.color = new THREE.Color('#ffd34d'); m.emissive = new THREE.Color('#7a5200'); m.emissiveIntensity = 0.45;
      inject(m);
      GOLD_MATS.set(c.material.uuid, m);
    }
    c.material = m;
  });
}
function spawnSheep(kind, at) {
  const K = KINDS[kind];
  const [x, z] = at || freeSpot(6, WORLD_R - 1.6, WORLD_R - 0.8);
  const obj = cloneModel(K.model, K.s, kind === 'lamb' ? 0.026 : 0.017);
  if (kind === 'gold') goldify(obj);
  const pre = K.model;
  const s = { kind, x, z, vx: 0, vz: 0, ang: Math.random() * TAU, t: Math.random() * 10, born: 0, y: 0, mode: at ? 'graze' : 'walk', mt: rnd(1, 3),
    wa: Math.atan2(-z, -x), step: 0, hd: 0, panic: 0, hop: 0, grabbed: null, lost: false, gone: false, home: false, side: Math.random() < 0.5 ? -1 : 1, ttl: kind === 'gold' ? 25 : 0,
    obj, head: obj.getObjectByName(pre + '_head'), legs: ['FL', 'FR', 'BL', 'BR'].map((n) => obj.getObjectByName(pre + '_leg' + n)) };
  obj.scale.setScalar(0.01);
  sheep.push(s);
  return s;
}
function populate(n = flockFor(day)) {
  // scattered in twos and threes all over the field, away from the yard
  const kinds = [];
  for (let i = 0; i < n; i++) kinds.push(i % 5 === 3 ? 'lamb' : i % 7 === 5 ? 'black' : 'white');
  kinds.sort(() => Math.random() - 0.5);
  let i = 0;
  while (i < kinds.length) {
    const [cx, cz] = freeSpot(3.5, 3, WORLD_R - 1.8);
    const k = Math.min(kinds.length - i, 1 + (Math.random() * 3 | 0));
    for (let j = 0; j < k; j++, i++) {
      const s = spawnSheep(kinds[i], [cx + rnd(-0.8, 0.8), cz + rnd(-0.8, 0.8)]);
      s.born = 1; s.obj.scale.setScalar(KINDS[s.kind].s);
    }
  }
}
function spawnWolf() {
  let a = Math.atan2(P.z, P.x) + Math.PI + rnd(-1, 1);
  if (Math.sin(a) < -0.5) a = -a; // never behind the yard's wings
  const x = Math.cos(a) * (WORLD_R - 0.6), z = Math.sin(a) * (WORLD_R - 0.6);
  const obj = cloneModel('Wolf', 1.7, 0.016);
  const w = { x, z, vx: 0, vz: 0, ang: a + Math.PI, t: 0, born: 0, state: 'hunt', st: 0, step: 0, prey: null, wa: rnd(0, TAU), gone: false, obj,
    head: obj.getObjectByName('wolf_head'), tail: obj.getObjectByName('wolf_tail'), legs: ['FL', 'FR', 'BL', 'BR'].map((n) => obj.getObjectByName('wolf_leg' + n)) };
  obj.scale.setScalar(0.01);
  wolves.push(w);
  howl();
  setTimeout(() => { if (state === 'play') popup(w.x, 1.4, w.z, '늑대 등장!', 'bad'); }, 200);
  if (!wolfTip) { wolfTip = true; store('sheep-fence-wolftip', '1'); setTut(5); }
}
// a wolf lets go of the sheep in its jaws; true if it was carrying one
function dropPrey(w) {
  const s = w.prey;
  w.prey = null;
  if (!s || s.lost) return false;
  s.grabbed = null; s.panic = 1.6;
  const dx = s.x - w.x, dz = s.z - w.z, d = Math.hypot(dx, dz) || 1;
  s.vx = dx / d * 3; s.vz = dz / d * 3;
  return true;
}
function rescue(w) {
  score += 20; stats.rescued++;
  popup(w.x, 1.5, w.z, '구출! +20', 'good');
  sfx('pant', { vol: 0.55, pan: panAt(w.x, w.z) }); buzz(25);
}
// a sheep walks through the gate
let homeChain = 0, lastHomeT = -9;
function reachHome(s) {
  s.home = true; s.panic = 0; s.hop = 1; s.vx *= 0.3; s.vz = Math.min(s.vz, 0) * 0.3 - 0.6;
  homeChain = now - lastHomeT < 2.2 ? homeChain + 1 : 1; lastHomeT = now;
  const pts = KINDS[s.kind].pts + (homeChain - 1) * 5;
  score += pts; stats.home++;
  popup(s.x, 1.5, s.z, homeChain > 1 ? `+${pts} 연속 ${homeChain}` : `+${pts}`, 'good');
  sfx('cowbell', { vol: 0.42, rate: 0.95 + Math.min(homeChain, 6) * 0.04, pan: panAt(s.x, s.z) });
  baa(panAt(s.x, s.z), s.kind === 'lamb' ? 1.3 : s.kind === 'black' ? 0.85 : 1, 0.12);
  for (let i = 0; i < 8; i++) puff(s.x, 0.6, s.z, rnd(-0.6, 0.6), rnd(1.2, 2.2), rnd(-0.6, 0.6), rnd(0.7, 1), [C_GOLD, C_LEAF, C_HEART][i % 3], rnd(0.1, 0.15), 0, 0, -3);
  if (s.kind === 'gold') { sfx('sparkle', { vol: 0.6 }); setTimeout(() => popup(s.x, 1.9, s.z, '황금 양 귀가!', 'good'), 250); }
  buzz(20);
  if (tut === 2) setTut(3);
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
const CP = { d: 0, x: 0, z: 0 };
function segNear(px, pz, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz;
  let t = l ? ((px - a.x) * dx + (pz - a.z) * dz) / l : 0;
  t = Math.max(0, Math.min(1, t));
  CP.x = a.x + dx * t; CP.z = a.z + dz * t; CP.d = Math.hypot(px - CP.x, pz - CP.z);
  return CP;
}
function postS(p) {
  const age = now - p.t;
  return backOut(Math.min(1, age / 0.22)) * Math.max(0, Math.min(1, (FENCE_LIFE - age) / 0.4));
}

/* ------------------------------------------------------------ audio */
let AC = null, master = null, nextBird = 0, nextBaa = 0, lastBaa = 0;
// recorded effects (sfx/*.mp3), fetched now and decoded once the first tap unlocks audio
const SFX_NAMES = ['bark1', 'bark2', 'bark3', 'baa1', 'baa2', 'lamb1', 'lamb2', 'panic', 'howl1', 'howl2', 'growl', 'yelp', 'knock', 'crunch', 'cowbell', 'farmbell', 'gate', 'sparkle', 'pant', 'bird1', 'bird2'];
const SFX_RAW = {}, SFX = {};
for (const n of SFX_NAMES) SFX_RAW[n] = fetch(`sfx/${n}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
function decodeSfx() {
  for (const n of SFX_NAMES) {
    if (SFX[n]) continue;
    SFX_RAW[n].then((ab) => ab && AC.decodeAudioData(ab.slice(0))).then((buf) => { if (buf) SFX[n] = buf; }).catch(() => { /* skip a bad file */ });
  }
}
function sfx(name, { vol = 1, rate = 1, pan = 0, delay = 0 } = {}) {
  if (!AC || !SFX[name]) return;
  const src = AC.createBufferSource(), g = AC.createGain(), p = AC.createStereoPanner();
  src.buffer = SFX[name]; src.playbackRate.value = rate; g.gain.value = vol; p.pan.value = Math.max(-1, Math.min(1, pan));
  src.connect(g).connect(p).connect(master);
  src.start(AC.currentTime + delay);
}
const pick = (...a) => a[(Math.random() * a.length) | 0];
// left/right on screen for a point in the world
const panAt = (x, z) => Math.max(-0.85, Math.min(0.85, ((x - P.x) * Math.cos(camYaw) - (z - P.z) * Math.sin(camYaw)) / 8));
const barkSnd = () => sfx(pick('bark1', 'bark2', 'bark3'), { vol: 0.9, rate: rnd(0.97, 1.05) });
function baa(pan = 0, hi = 1, delay = 0, vol = 0.5) {
  if (!AC || AC.currentTime + delay - lastBaa < 0.18) return; // keep the flock from drowning everything
  lastBaa = AC.currentTime + delay;
  if (hi >= 1.25) sfx(pick('lamb1', 'lamb2'), { vol: vol * 0.9, rate: rnd(0.96, 1.08), pan, delay });
  else sfx(pick('baa1', 'baa2'), { vol, rate: hi * rnd(0.94, 1.06), pan, delay });
}
const howl = () => sfx(pick('howl1', 'howl2'), { vol: 0.55, pan: rnd(-0.6, 0.6), rate: rnd(0.95, 1.05) });
const crunch = () => sfx('crunch', { vol: 0.7, rate: rnd(0.92, 1.08) });
const knock = () => sfx('knock', { vol: 0.32, rate: rnd(0.9, 1.15), pan: rnd(-0.2, 0.2) });
const yelp = () => sfx('yelp', { vol: 0.65, rate: rnd(0.97, 1.08) });
const grabSnd = (x, z) => { sfx('growl', { vol: 0.75, pan: panAt(x, z) }); sfx('panic', { vol: 0.6, pan: panAt(x, z), delay: 0.12 }); };
const lostSnd = () => { sfx('panic', { vol: 0.45, rate: 0.82 }); sfx('howl2', { vol: 0.4, delay: 0.35 }); };
const sparkleSnd = () => sfx('sparkle', { vol: 0.6 });
function ambience() {
  if (!AC) return;
  if (AC.currentTime > nextBird) { sfx(pick('bird1', 'bird2'), { vol: rnd(0.1, 0.2), pan: rnd(-0.9, 0.9), rate: rnd(0.95, 1.1) }); nextBird = AC.currentTime + rnd(4, 8); }
  if (AC.currentTime > nextBaa) { // a sheep somewhere calls out now and then
    const q = sheep.filter((o) => !o.lost && !o.grabbed);
    if (q.length) { const o = pick(...q); baa(panAt(o.x, o.z), o.kind === 'lamb' ? 1.3 : o.kind === 'black' ? 0.85 : 1, 0, 0.22); }
    nextBaa = AC.currentTime + rnd(2.5, 5.5);
  }
}

/* ------------------------------------------------------------ popups */
const popLayer = $('pops');
const v3 = new THREE.Vector3();
function popup(x, y, z, text, cls = '') {
  v3.set(x, y, z).project(camera);
  const el = document.createElement('div');
  el.className = 'pop ' + cls;
  el.textContent = text;
  el.style.left = Math.max(60, Math.min(W - 60, (v3.x * 0.5 + 0.5) * W)) + 'px';
  el.style.top = Math.max(90, (-v3.y * 0.5 + 0.5) * H) + 'px';
  popLayer.appendChild(el);
  setTimeout(() => el.remove(), 1400);
}

/* ------------------------------------------------------------ fence events */
function plank(x, y, z, vx, vy, vz) {
  if (debris.length >= MAXD) debris.shift();
  debris.push({ x, y, z, vx, vy, vz, rx: rnd(0, TAU), ry: rnd(0, TAU), rz: rnd(0, TAU), wx: rnd(-9, 9), wy: rnd(-9, 9), wz: rnd(-9, 9), len: rnd(0.25, 0.45), t: 0, life: rnd(1, 1.5) });
}
function shatter(pts, fx, fz, every = 1) {
  for (let i = 0; i < pts.length; i += every) {
    const q = pts[i], dx = q.x - fx, dz = q.z - fz, d = Math.hypot(dx, dz) || 1;
    for (let k = 0; k < 2; k++) plank(q.x, rnd(0.2, 0.5), q.z, dx / d * rnd(1.5, 3.5) + rnd(-1, 1), rnd(3, 5.5), dz / d * rnd(1.5, 3.5) + rnd(-1, 1));
    for (let k = 0; k < 3; k++) puff(q.x, 0.2, q.z, rnd(-0.8, 0.8), rnd(0.3, 0.9), rnd(-0.8, 0.8), rnd(0.5, 0.9), C_DUST, rnd(0.25, 0.4), 0, 1.2);
  }
}
function breakFence(i, w) {
  const a = trail[i], b = trail[i + 1];
  shatter([a, b], w.x, w.z);
  const old = trail.slice(0, i);
  if (old.length > 1) ghosts.push({ pts: old, t0: now, hold: 0, dur: 0.3 });
  trail = trail.slice(i + 2);
  crunch(); buzz(60);
  popup((a.x + b.x) / 2, 1, (a.z + b.z) / 2, '와장창!', 'bad');
}
function checkLoop() {
  const n = trail.length;
  if (n < 6) return;
  const A = trail[n - 2], B = trail[n - 1];
  for (let i = n - 5; i >= 0; i--) {
    const p = segX(trail[i], trail[i + 1], A, B);
    if (!p) continue;
    const poly = [p, ...trail.slice(i + 1, n - 1)];
    if (area(poly) < 1.6) return;
    const tail = trail.slice(0, i + 1);
    if (tail.length > 1) ghosts.push({ pts: tail, t0: now, hold: 0, dur: 0.3 });
    closeLoop(poly);
    trail = [B];
    return;
  }
}
function closeLoop(poly) {
  const wIn = wolves.filter((w) => w.state !== 'leave' && w.born > 0.5 && pip(w.x, w.z, poly));
  ghosts.push({ pts: poly, closed: true, t0: now, hold: wIn.length ? 0.6 : 0.3, dur: 0.35, boing: true });
  if (!wIn.length) { knock(); return; }
  for (const w of wIn) {
    if (dropPrey(w)) rescue(w);
    w.state = 'leave'; score += 50; stats.expelled++;
    popup(w.x, 1.6, w.z, '늑대 퇴치! +50', 'good');
    for (let i = 0; i < 10; i++) puff(w.x, 0.3, w.z, rnd(-1, 1), rnd(0.4, 1.2), rnd(-1, 1), rnd(0.5, 0.8), C_DUST, rnd(0.25, 0.4), 0, 1);
  }
  yelp(); buzz([30, 30, 60]);
  if (tut === 5) setTut(0);
}

/* ------------------------------------------------------------ bark */
function bark() {
  if (state !== 'play' || P.cd > 0) return;
  P.cd = BARK_CD; P.bark = 1;
  barkSnd(); buzz(15);
  popup(P.x, 1.6, P.z, '멍!', 'woof');
  ringFx(P.x, P.z, '#fffbea', 4.2, 0.5);
  for (const s of sheep) {
    if (s.lost || s.grabbed || s.home) continue;
    const dx = s.x - P.x, dz = s.z - P.z, d = Math.hypot(dx, dz) || 1;
    if (d < 4.5) { const k = (4.5 - d) / 4.5; s.vx += dx / d * 5.5 * k; s.vz += dz / d * 5.5 * k; s.panic = Math.max(s.panic, 0.8 * k); }
  }
  let hit = false;
  for (const w of wolves) {
    if (w.state === 'leave' || Math.hypot(w.x - P.x, w.z - P.z) > 5.5) continue;
    if (dropPrey(w)) rescue(w);
    w.state = 'flee'; w.st = 2.6; hit = true;
  }
  if (hit && tut === 5) setTut(0);
}

/* ------------------------------------------------------------ update */
function pushOut(o, r0, lim = WORLD_R) {
  const d = Math.hypot(o.x, o.z);
  if (d > lim) { o.x *= lim / d; o.z *= lim / d; }
  for (const c of colliders) {
    const dx = o.x - c.x, dz = o.z - c.z, dd = Math.hypot(dx, dz), m = c.r + r0;
    if (dd < m && dd > 1e-4) { o.x = c.x + dx / dd * m; o.z = c.z + dz / dd * m; }
  }
}
function blockSeg(o, r, a, b) {
  const c = segNear(o.x, o.z, a, b);
  if (c.d < r && c.d > 1e-4) {
    const nx = (o.x - c.x) / c.d, nz = (o.z - c.z) / c.d;
    o.x = c.x + nx * r; o.z = c.z + nz * r;
    const vn = o.vx * nx + o.vz * nz;
    if (vn < 0) { o.vx -= vn * nx; o.vz -= vn * nz; }
  }
}
// everyone is stopped by the yard walls; the gate stops the dog, wolves and sheep already home.
// the fresh fence stops sheep only (wolves smash through it)
function fenceBlock(o, r, trailToo = true, gate = true) {
  if (trailToo) {
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1], b = trail[i];
      if (Math.min(postS(a), postS(b)) >= 0.5) blockSeg(o, r, a, b);
    }
  }
  for (const [a, b] of WALL_SEGS) blockSeg(o, r, a, b);
  if (gate) blockSeg(o, r, GATE_SEG[0], GATE_SEG[1]);
}

function updDog(dt) {
  let ax = 0, az = 0;
  if (state === 'play') {
    const k = input.keys;
    // stick/keys are screen-relative: turn them by the camera's heading
    let sx = input.jx + (k.has('right') - k.has('left')), sy = input.jy + (k.has('down') - k.has('up'));
    if (k.has('sneak')) { sx *= 0.4; sy *= 0.4; }
    const cy = Math.cos(camYaw), sy2 = Math.sin(camYaw);
    ax = cy * sx + sy2 * sy;
    az = -sy2 * sx + cy * sy;
    const l = Math.hypot(ax, az); if (l > 1) { ax /= l; az /= l; }
  }
  P.ax = ax; P.az = az;
  const MAXS = 5.3, kv = Math.min(1, dt * (ax || az ? 7 : 9));
  P.vx += (ax * MAXS - P.vx) * kv; P.vz += (az * MAXS - P.vz) * kv;
  const s = Math.hypot(P.vx, P.vz);
  P.x += P.vx * dt; P.z += P.vz * dt;
  pushOut(P, 0.3, WORLD_R - 0.2);
  fenceBlock(P, 0.34, false);
  if (s > 0.3) P.ang = angLerp(P.ang, Math.atan2(P.vx, P.vz), Math.min(1, dt * 12));
  P.step += s * dt * 3.3;
  P.bark = Math.max(0, P.bark - dt * 2.6);
  P.cd = Math.max(0, P.cd - dt);
  // pose
  const run = Math.min(1, s / 4), g = P.step, b = P.bark;
  dog.position.set(P.x, Math.abs(Math.sin(g)) * 0.09 * run, P.z);
  dog.rotation.y = P.ang;
  dog.rotation.x = Math.sin(g * 2) * 0.04 * run;
  dog.scale.set(DOG_S * (1 + b * 0.06), DOG_S * (1 - b * 0.08), DOG_S * (1 + b * 0.04));
  D.dog_legFL.rotation.x = Math.sin(g) * 0.95 * run;
  D.dog_legFR.rotation.x = Math.sin(g + 0.5) * 0.95 * run;
  D.dog_legBL.rotation.x = Math.sin(g + Math.PI) * 0.95 * run;
  D.dog_legBR.rotation.x = Math.sin(g + Math.PI + 0.5) * 0.95 * run;
  D.dog_tail.rotation.y = Math.sin(now * (run > 0.2 ? 10 : 15)) * (0.55 - run * 0.25);
  D.dog_tail.rotation.x = -0.25 * run;
  D.dog_head.rotation.x = -0.45 * Math.sin(Math.min(1, b * 1.4) * Math.PI) + Math.sin(g * 2) * 0.06 * run + (state === 'title' ? Math.sin(now * 1.3) * 0.05 : 0);
  D.dog_head.rotation.y = state === 'play' ? 0 : Math.sin(now * 0.8) * 0.3;
  if (state === 'play' && s > 0.3 && s < 2.6) { D.dog_head.rotation.x += 0.3; dog.scale.y *= 0.92; } // creeping low, like a real herding dog
  // dust
  if (run > 0.5 && Math.random() < dt * 16) puff(P.x - Math.sin(P.ang) * 0.4 + rnd(-0.15, 0.15), 0.08, P.z - Math.cos(P.ang) * 0.4 + rnd(-0.15, 0.15), rnd(-0.2, 0.2), rnd(0.2, 0.5), rnd(-0.2, 0.2), rnd(0.4, 0.7), C_DUST, rnd(0.18, 0.28), 0, 1.4);
  return s;
}

function updSheep(s, dt) {
  const K = KINDS[s.kind], sc = K.s / 1.45;
  s.t += dt;
  s.born = Math.min(1, s.born + dt * 1.6);
  if (s.grabbed) { // dragged backwards by a wolf, legs kicking
    const w = s.grabbed;
    const tx = w.x + Math.sin(w.ang) * 0.85, tz = w.z + Math.cos(w.ang) * 0.85;
    s.x += (tx - s.x) * Math.min(1, dt * 10); s.z += (tz - s.z) * Math.min(1, dt * 10);
    s.vx = s.vz = 0;
    s.ang = angLerp(s.ang, w.ang + Math.sin(s.t * 9) * 0.35, Math.min(1, dt * 8));
    s.step += dt * 16;
    s.legs.forEach((l, i) => { l.rotation.x = Math.sin(s.step + i * 1.7) * 0.9; });
    s.head.rotation.x = -0.35;
    s.obj.position.set(s.x, Math.abs(Math.sin(s.t * 11)) * 0.05, s.z);
    s.obj.rotation.y = s.ang;
    s.obj.rotation.z = Math.sin(s.t * 13) * 0.12;
    if (!s.lost && Math.random() < dt * 0.7) baa(rnd(-0.4, 0.4), 1.25);
    return;
  }
  if (s.kind === 'gold' && !s.home && state === 'play') {
    s.ttl -= dt;
    if (Math.random() < dt * 8) puff(s.x + rnd(-0.3, 0.3), rnd(0.4, 1), s.z + rnd(-0.3, 0.3), 0, rnd(0.3, 0.7), 0, rnd(0.5, 0.9), C_GOLD, rnd(0.07, 0.12));
    if (s.ttl <= 0) {
      s.gone = s.lost = true;
      for (let i = 0; i < 16; i++) puff(s.x, 0.6, s.z, rnd(-1, 1), rnd(0.4, 1.6), rnd(-1, 1), rnd(0.5, 0.9), C_GOLD, rnd(0.1, 0.18));
      popup(s.x, 1.2, s.z, '황금 양이 떠났어요');
      return;
    }
  }
  const live = state === 'play';
  let tx = 0, tz = 0, fear = 0;
  // flock
  let cx = 0, cz = 0, cn = 0, ax = 0, az = 0, sx = 0, sz = 0;
  for (const o of sheep) {
    if (o === s || o.grabbed || o.lost) continue;
    const dx = o.x - s.x, dz = o.z - s.z, d2 = dx * dx + dz * dz;
    if (o.home !== s.home && d2 > 0.5) continue;
    if (d2 < 9) { cx += o.x; cz += o.z; cn++; ax += o.vx; az += o.vz; }
    const rr = 0.42 * (KINDS[o.kind].s + K.s) / 1.45;
    if (d2 < rr * rr && d2 > 1e-6) { const d = Math.sqrt(d2); sx -= dx / d * (rr - d); sz -= dz / d * (rr - d); }
  }
  let cohW = 0, cap = 1;
  if (live && !s.home) {
    const dx = s.x - P.x, dz = s.z - P.z, d = Math.hypot(dx, dz) || 1;
    const dogSp = Math.hypot(P.vx, P.vz), toward = (P.vx * dx + P.vz * dz) / d;
    const charge = dogSp > 3.7 && toward > 2.4, sneak = dogSp < 2.6;
    const RF = K.fear * (charge ? 1.3 : 1);
    if (d < RF) {
      const k = (RF - d) / RF;
      if (charge) { // a dog tearing in: the flock bolts every which way
        const kk = K.sp * (0.8 + k), sw = K.sp * 0.75 * k * s.side;
        tx += dx / d * kk - dz / d * sw; tz += dz / d * kk + dx / d * sw;
        fear = k; cohW = 0.12;
        if (s.panic <= 0.05) { s.panic = 0.7; if (Math.random() < 0.3) baa(panAt(s.x, s.z), s.kind === 'lamb' ? 1.3 : 1.1, 0, 0.35); }
      } else if (sneak) { // a calm dog: the flock walks off together
        tx += dx / d * K.sp * (0.35 + 0.5 * k); tz += dz / d * K.sp * (0.35 + 0.5 * k);
        fear = k * 0.6; cohW = 1.25; cap = 0.7;
      } else { tx += dx / d * K.sp * (0.55 + k); tz += dz / d * K.sp * (0.55 + k); fear = k; }
    }
  }
  for (const w of wolves) {
    if (w.state === 'leave' || s.home) continue;
    const dx = s.x - w.x, dz = s.z - w.z, d = Math.hypot(dx, dz) || 1;
    if (d < 3.4) { const k = (3.4 - d) / 3.4; tx += dx / d * K.sp * (0.6 + k); tz += dz / d * K.sp * (0.6 + k); fear = Math.max(fear, k); }
  }
  s.panic = Math.max(0, s.panic - dt);
  if (fear > 0.05 || s.panic > 0) { s.mode = 'run'; s.mt = rnd(0.6, 1.4); }
  else {
    s.mt -= dt;
    if (s.mt <= 0) { s.mode = s.mode === 'graze' ? 'walk' : 'graze'; s.mt = s.mode === 'graze' ? rnd(1.5, 4.5) : rnd(1, 2.6); s.wa += rnd(-1.5, 1.5); }
    if (s.mode === 'walk') { s.wa += (Math.random() - 0.5) * dt * 2.5; tx += Math.cos(s.wa) * 0.55; tz += Math.sin(s.wa) * 0.55; }
  }
  // sheep that come near the open gate want to go in: it is home after all
  if (live && !s.home) {
    const gx = -s.x, gz = HOME.front - 1.2 - s.z, gd = Math.hypot(gx, gz);
    if (gd < 4.2 && s.z > HOME.front - 0.6) {
      const kk = (4.2 - gd) / 4.2 * (fear > 0.05 ? 1.6 : 1.1);
      tx += gx / gd * K.sp * kk; tz += gz / gd * K.sp * kk;
      if (fear <= 0.05 && s.panic <= 0) { s.mode = 'walk'; s.mt = Math.max(s.mt, 0.5); }
    }
  }
  if (cn) {
    cx /= cn; cz /= cn; ax /= cn; az /= cn;
    const dd = Math.hypot(cx - s.x, cz - s.z);
    if (dd > 1) { const w = cohW || (fear > 0 ? 0.9 : 0.35); tx += (cx - s.x) / dd * w; tz += (cz - s.z) / dd * w; }
    if (fear > 0) { const al = cap < 1 ? 0.5 : cohW ? 0 : 0.3; tx += ax * al; tz += az * al; }
  }
  tx += sx * 4; tz += sz * 4;
  const tl = Math.hypot(tx, tz), mx = K.sp * (s.panic > 0 ? 1.25 : cap);
  if (tl > mx) { tx *= mx / tl; tz *= mx / tl; }
  const k = Math.min(1, dt * (fear > 0 || s.panic > 0 ? 6 : 2.4));
  s.vx += (tx - s.vx) * k; s.vz += (tz - s.vz) * k;
  s.x += s.vx * dt; s.z += s.vz * dt;
  const dc = Math.hypot(s.x, s.z);
  if (dc > WORLD_R - 0.4) { s.x *= (WORLD_R - 0.4) / dc; s.z *= (WORLD_R - 0.4) / dc; s.wa = Math.atan2(-s.z, -s.x) + rnd(-0.5, 0.5); }
  pushOut(s, 0.3 * sc + 0.05);
  fenceBlock(s, 0.3 * sc + 0.08, !s.home, s.home);
  if (!s.home && state === 'play' && inHome(s.x, s.z, 0.35)) reachHome(s);
  if (s.home && Math.hypot(s.x, s.z - (HOME.front + HOME.back) / 2) > 1.3) s.wa = Math.atan2((HOME.front + HOME.back) / 2 - s.z, -s.x); // drift toward the middle of the yard
  // pose
  const v = Math.hypot(s.vx, s.vz);
  if (v > 0.12) s.ang = angLerp(s.ang, Math.atan2(s.vx, s.vz), Math.min(1, dt * 8));
  s.step += v * dt * 8 / K.s;
  const run = Math.min(1, v / 1.4), sw = Math.sin(s.step);
  s.legs[0].rotation.x = sw * 0.7 * run; s.legs[3].rotation.x = sw * 0.7 * run;
  s.legs[1].rotation.x = -sw * 0.7 * run; s.legs[2].rotation.x = -sw * 0.7 * run;
  const hdT = s.mode === 'graze' && v < 0.3 ? 0.75 + Math.sin(s.t * 7) * 0.07 : -0.12 * run;
  s.hd += (hdT - s.hd) * Math.min(1, dt * 5);
  s.head.rotation.x = s.hd;
  s.y = Math.abs(Math.sin(s.step)) * 0.07 * run * K.s;
  if (s.hop > 0) { // happy hops on getting home
    s.hop -= dt;
    s.y += Math.abs(Math.sin(s.hop * 11)) * 0.22 * sc;
    if (Math.random() < dt * 4) puff(s.x, 0.9 * sc, s.z, rnd(-0.2, 0.2), rnd(0.8, 1.3), 0, 0.9, C_HEART, 0.26, 1);
  }
  s.obj.position.set(s.x, s.y, s.z);
  s.obj.rotation.y = s.ang;
  s.obj.rotation.z = Math.sin(s.step) * 0.04 * run;
  if (s.born < 1) s.obj.scale.setScalar(K.s * backOut(s.born));
  else s.obj.scale.set(K.s, K.s * (1 + Math.sin(s.t * 3) * 0.012), K.s);
}

// the way off the ranch from here, going round the yard instead of into it
function outward(w) {
  const rc = Math.hypot(w.x, w.z) || 1;
  if (w.z < HOME.front + 2.6 && w.z > HOME.front - 0.5 && Math.abs(w.x) < WING.x) { const sx = w.x >= 0 ? 1 : -1; return [sx * 0.96, 0.28]; }
  return [w.x / rc, w.z / rc];
}
function updWolf(w, dt) {
  w.t += dt; w.born = Math.min(1, w.born + dt * 1.2);
  const lvl = (day - 1) * 0.22 + elapsed * 0.01;
  let tx = 0, tz = 0, spd = 2.2 + lvl, face = null;
  const dPx = w.x - P.x, dPz = w.z - P.z, dP = Math.hypot(dPx, dPz) || 1;
  const rc = Math.hypot(w.x, w.z) || 1;
  if (w.state === 'leave') { // off the ranch, with or without a sheep
    [tx, tz] = outward(w); spd = 4.6;
    if (rc > WORLD_R + 3) w.gone = true;
  } else if (w.state === 'flee') {
    w.st -= dt; tx = dPx / dP; tz = dPz / dP; spd = 4.4;
    if (w.st <= 0) w.state = 'hunt';
  } else if (w.state === 'rest') {
    w.st -= dt; spd = 0.5; tx = Math.cos(w.t); tz = Math.sin(w.t);
    if (w.st <= 0) w.state = w.prey ? 'drag' : 'hunt';
  } else if (w.state === 'drag') { // backs out toward the edge, facing the sheep it holds
    const s = w.prey;
    if (!s) w.state = 'hunt';
    else {
      [tx, tz] = outward(w); spd = 1.35 + lvl * 0.4;
      face = Math.atan2(-tx, -tz);
      w.dragT += dt;
      // always leaves the player a moment to give chase, even when the grab happens at the fence line
      if (rc > WORLD_R - 0.45 && w.dragT > 2.6) {
        s.lost = true; stats.lost++; w.state = 'leave';
        popup(w.x, 1.4, w.z, '양을 잃었어요', 'bad'); lostSnd(); buzz(150);
      }
    }
  } else { // hunt: the nearest sheep that is not safe in a pen
    let tgt = null, bd = 1e9;
    for (const s of sheep) {
      if (s.lost || s.grabbed || s.home || s.born < 1) continue;
      const d = Math.hypot(s.x - w.x, s.z - w.z);
      if (d < bd) { bd = d; tgt = s; }
    }
    if (tgt) {
      tx = (tgt.x - w.x) / bd; tz = (tgt.z - w.z) / bd;
      if (bd < 0.62 && w.born >= 1) {
        tgt.grabbed = w; w.prey = tgt; w.state = 'drag'; w.dragT = 0;
        grabSnd(tgt.x, tgt.z); buzz([40, 30, 40]);
        popup(tgt.x, 1.3, tgt.z, '늑대가 양을 물었어요!', 'bad');
      }
    } else { w.wa += (Math.random() - 0.5) * dt * 2; tx = Math.cos(w.wa) - w.x / rc * 0.3; tz = Math.sin(w.wa) - w.z / rc * 0.3; spd *= 0.5; }
    if (bd > 2) { const wob = Math.sin(w.t * 1.3) * 0.45, c = Math.cos(wob), sn = Math.sin(wob); [tx, tz] = [tx * c - tz * sn, tx * sn + tz * c]; }
    if (dP < 2) { tx += dPx / dP * 1.2; tz += dPz / dP * 1.2; }
  }
  const k = Math.min(1, dt * 3);
  w.vx += (tx * spd - w.vx) * k; w.vz += (tz * spd - w.vz) * k;
  w.x += w.vx * dt; w.z += w.vz * dt;
  if (w.state !== 'leave') { pushOut(w, 0.35, WORLD_R - 0.3); fenceBlock(w, 0.42, false); }
  else if (Math.hypot(w.x, w.z) < WORLD_R) fenceBlock(w, 0.42, false);
  if (w.born >= 1 && (w.state === 'hunt' || w.state === 'drag')) {
    if (dP < 0.9) { // the dog body-checks it
      if (dropPrey(w)) rescue(w);
      w.state = 'flee'; w.st = 2.2; yelp(); buzz(20);
      if (tut === 5) setTut(0);
    } else {
      for (let i = 0; i + 1 < trail.length; i++) {
        const a = trail[i], b = trail[i + 1];
        if (Math.min(postS(a), postS(b)) < 0.6) continue;
        if (segNear(w.x, w.z, a, b).d < 0.42) { breakFence(i, w); w.state = 'rest'; w.st = 0.9; break; }
      }
    }
  }
  if (w.state === 'hunt') for (const s of sheep) if (!s.grabbed && !s.lost && !s.home && Math.hypot(s.x - w.x, s.z - w.z) < 1.1) s.panic = Math.max(s.panic, 1);
  // pose
  const v = Math.hypot(w.vx, w.vz);
  const aim = face !== null ? face : v > 0.15 ? Math.atan2(w.vx, w.vz) : w.ang;
  w.ang = angLerp(w.ang, aim, Math.min(1, dt * 7));
  w.step += v * dt * 3.6 * (w.state === 'drag' ? 1.6 : 1);
  const run = Math.min(1, v / 3) + (w.state === 'drag' ? 0.4 : 0), sw = Math.sin(w.step);
  w.legs[0].rotation.x = sw * 0.8 * run; w.legs[3].rotation.x = sw * 0.8 * run;
  w.legs[1].rotation.x = -sw * 0.8 * run; w.legs[2].rotation.x = -sw * 0.8 * run;
  const scared = w.state === 'flee' || w.state === 'leave';
  w.tail.rotation.y = Math.sin(w.t * (scared ? 14 : 3)) * (scared ? 0.2 : 0.3);
  w.tail.rotation.x = scared ? 0.5 : -0.1;
  w.head.rotation.x = w.state === 'drag' ? 0.4 : w.state === 'hunt' ? 0.22 + Math.sin(w.t * 2) * 0.05 : -0.1;
  w.obj.position.set(w.x, Math.abs(sw) * 0.05 * Math.min(1, run), w.z);
  w.obj.rotation.y = w.ang;
  w.obj.scale.setScalar(1.7 * (w.born < 1 ? backOut(w.born) : 1));
  if (w.born < 1 && Math.random() < dt * 20) puff(w.x + rnd(-0.4, 0.4), 0.2, w.z + rnd(-0.4, 0.4), 0, rnd(0.3, 0.8), 0, 0.6, [0.6, 0.62, 0.68, 0.6], 0.35, 0, 1);
}

const SUN_DAY = new THREE.Color('#fff2d8'), SUN_EVE = new THREE.Color('#ffb36b');
const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.6, 18).rotateX(Math.PI), new THREE.MeshToonMaterial({ color: '#ffd23f', gradientMap: GRAD }));
arrow.add(new THREE.Mesh(arrow.geometry, outlineMat(0.03)));
arrow.visible = false;
scene.add(arrow);

function update(dt) {
  now += dt; U.uTime.value = now;
  if (state === 'play') {
    const paused = tut === 1 || tut === 2; // the clock waits while the first lesson runs
    if (!paused) { timeLeft -= dt; elapsed += dt; }
    tutT += dt;
    const want = day < 2 ? 0 : Math.min(4, (elapsed > 8) + (day >= 3 && elapsed > 28) + (day >= 5 && elapsed > 45) + (day >= 7 && elapsed > 20));
    wolfCd -= dt;
    if (wolves.filter((w) => w.state !== 'leave').length < want && wolfCd <= 0) { spawnWolf(); wolfCd = 6; }
    if (goldAt.length && elapsed >= goldAt[0]) {
      goldAt.shift();
      const g = spawnSheep('gold');
      setTimeout(() => { if (state === 'play') popup(g.x, 1.4, g.z, '황금 양 등장!', 'good'); }, 150);
      sparkleSnd();
    }
    ambience();
    const sk = Math.max(0, Math.min(1, 1 - timeLeft / 25)); // evening light
    sun.color.copy(SUN_DAY).lerp(SUN_EVE, sk);
    hemi.intensity = 1.9 - sk * 0.45;
    const field = sheep.filter((q) => q.kind !== 'gold' && !q.lost && !q.home).length;
    if (!field && !sheep.some((q) => q.kind === 'gold' && !q.lost && !q.home && q.born > 0)) endDay('all');
    else if (timeLeft <= 0) { timeLeft = 0; endDay('sunset'); }
    else if (homeCount() + field < goal) endDay('fail');
  } else if (state === 'title') ambience();
  const s = updDog(dt);
  if (state === 'play') {
    if (tut === 1) { tutMoved += s * dt; if (tutMoved > 4) setTut(2); }
    if (tut === 3 && tutT > 6) setTut(0);
    if (tut === 5 && tutT > 8) setTut(0);
    const ax = P.x - Math.sin(P.ang) * 0.5, az = P.z - Math.cos(P.ang) * 0.5;
    const last = trail[trail.length - 1];
    if (s > 0.6 && (!last || Math.hypot(ax - last.x, az - last.z) > POST_GAP)) {
      trail.push({ x: ax, z: az, t: now, r: rnd(-0.12, 0.12), yaw: rnd(0, TAU) });
      if (++postCount % 3 === 0) knock();
      puff(ax, 0.05, az, rnd(-0.3, 0.3), 0.3, rnd(-0.3, 0.3), 0.5, C_DUST, 0.22, 0, 1.2);
      checkLoop();
    }
  }
  while (trail.length && now - trail[0].t > FENCE_LIFE) trail.shift();
  if (trail.length > 200) trail.splice(0, trail.length - 200);
  ghosts = ghosts.filter((g) => now - g.t0 < g.hold + g.dur);

  for (const q of sheep) updSheep(q, dt);
  for (const w of wolves) updWolf(w, dt);
  wolves = wolves.filter((w) => { if (w.gone) { if (w.prey) w.prey.gone = true; scene.remove(w.obj); return false; } return true; });
  sheep = sheep.filter((q) => { if (q.gone) { scene.remove(q.obj); return false; } return true; });
  // a bobbing marker over the gate shows where home is
  arrow.visible = state === 'play';
  if (arrow.visible) {
    const big = tut === 2 ? 1.5 : 1;
    arrow.position.set(0, 2.4 + Math.sin(now * 4) * 0.25, HOME.front - 0.2);
    arrow.scale.setScalar(big); arrow.rotation.y += dt * 2;
  }

  for (const f of flashes) { f.t += dt; f.mesh.material.opacity = Math.max(0, 1 - f.t / 0.9) * f.a; }
  flashes = flashes.filter((f) => { if (f.t > 0.9) { scene.remove(f.mesh); f.mesh.geometry.dispose(); f.mesh.material.dispose(); return false; } return true; });
  for (const r of rings) { r.t += dt; const k = r.t / r.dur; r.m.scale.setScalar(0.3 + (1 - Math.pow(1 - Math.min(1, k), 3)) * r.maxR); r.m.material.opacity = Math.max(0, 1 - k) * 0.85; }
  rings = rings.filter((r) => { if (r.t > r.dur) { scene.remove(r.m); r.m.material.dispose(); return false; } return true; });
  for (const q of spList) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.vx *= 0.96; q.vz *= 0.96; q.vy = q.vy * 0.97 + q.grav * dt; }
  spList = spList.filter((q) => q.t < q.life);
  for (const d of debris) {
    d.t += dt; d.vy -= 15 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
    d.rx += d.wx * dt; d.ry += d.wy * dt; d.rz += d.wz * dt;
    if (d.y < 0.04) { d.y = 0.04; d.vy *= -0.3; d.vx *= 0.55; d.vz *= 0.55; d.wx *= 0.5; d.wy *= 0.5; d.wz *= 0.5; }
  }
  debris = debris.filter((d) => d.t < d.life);

  // camera
  const tx = P.x + P.vx * 0.22, tz = P.z + P.vz * 0.22;
  if (state === 'title') {
    const a = now * 0.05;
    camera.position.set(Math.sin(a) * camDist * 0.62, camDist * 0.78, Math.cos(a) * camDist * 0.62);
    camera.lookAt(0, 0, 0);
    look.set(0, 0, 0);
  } else {
    let cx, cy, cz, lx, ly, lz;
    const chase = view === 'chase';
    if (chase) {
      if (Math.hypot(P.vx, P.vz) > 0.6) camYaw = angLerp(camYaw, P.ang + Math.PI, Math.min(1, dt * 3.2));
    } else camYaw = angLerp(camYaw, 0, Math.min(1, dt * 4));
    const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
    if (chase) {
      cx = P.x - fx * 5.4; cz = P.z - fz * 5.4; cy = 2.8;
      lx = P.x + fx * 2.4; ly = 0.6; lz = P.z + fz * 2.4;
    } else {
      const el = THREE.MathUtils.degToRad(55), d = dbgDist || (view === 'near' ? distNear : distWide), h = Math.cos(el) * d;
      cx = tx - fx * h; cz = tz - fz * h; cy = Math.sin(el) * d;
      lx = tx; ly = 0; lz = tz;
    }
    const k = Math.min(1, dt * 3.2);
    camera.position.x += (cx - camera.position.x) * k;
    camera.position.y += (cy - camera.position.y) * k;
    camera.position.z += (cz - camera.position.z) * k;
    look.x += (lx - look.x) * k; look.y += (ly - look.y) * k; look.z += (lz - look.z) * k;
    camera.lookAt(look);
  }
  const chaseK = state === 'play' && view === 'chase' ? 1 : 0;
  const fovT = chaseK ? 52 : 30;
  if (Math.abs(camFov - fovT) > 0.01) { camFov += (fovT - camFov) * Math.min(1, dt * 3.2); camera.fov = camFov; camera.updateProjectionMatrix(); }
  const fogD = chaseK ? 0.026 : 0.014;
  scene.fog.density += (fogD - scene.fog.density) * Math.min(1, dt * 3);
  carpet.material.uniforms.uFogD.value = scene.fog.density;
  const focus = state === 'title' ? new THREE.Vector3(0, 0, 0) : new THREE.Vector3(P.x, 0.4, P.z);
  focus.project(camera);
  tilts.forEach((p, i) => {
    p.uniforms.uFocus.value = THREE.MathUtils.clamp(focus.y * 0.5 + 0.5, 0.25, 0.75);
    p.uniforms.uAmt.value = (i < 2 ? 2.2 : 1.1) * (chaseK ? 0.45 : 1);
  });
  const lead = state === 'title' ? 0 : chaseK ? 5 : 2;
  const cxz = state === 'title' ? [0, 0] : [P.x - Math.sin(camYaw) * lead, P.z - Math.cos(camYaw) * lead];
  sun.position.set(cxz[0] + 8, 18, cxz[1] + 6);
  sun.target.position.set(cxz[0], 0, cxz[1]);
  carpet.material.uniforms.uCenter.value.set(cxz[0], 0, cxz[1]);
  carpet.material.uniforms.uPlayer.value.set(P.x, 0, P.z);
}

/* ------------------------------------------------------------ render buffers */
function setPost(i, x, z, s, yaw, tilt) {
  _e.set(tilt, yaw, tilt * 0.6);
  _q.setFromEuler(_e);
  _m.compose(_v.set(x, 0, z), _q, _s.set(1.15, 1.2 * Math.max(0.01, s), 1.15));
  fPost.im.setMatrixAt(i, _m.multiply(fPost.base));
}
function setRail(i, a, b, y, s) {
  _m.copy(railM(a.x, a.z, b.x, b.z, y * s, Math.max(0.01, Math.min(1, s)))).multiply(fRail.base);
  fRail.im.setMatrixAt(i, _m);
}
function writeFence() {
  let np = 0, nr = 0;
  const lines = [{ pts: trail, f: postS }];
  for (const g of ghosts) {
    const age = now - g.t0;
    const base = age < g.hold ? 1 : Math.max(0, 1 - (age - g.hold) / g.dur);
    lines.push({ pts: g.pts, closed: g.closed, f: (p, k) => base * (g.boing ? 1 + 0.32 * Math.exp(-age * 4.5) * Math.sin(Math.max(0, age * 24 - k * 0.45)) : 1) });
  }
  for (const L of lines) {
    const pts = L.pts, sc = pts.map((p, k) => L.f(p, k));
    for (let k = 0; k < pts.length && np < MAXP; k++) if (sc[k] > 0.01) setPost(np++, pts[k].x, pts[k].z, sc[k], pts[k].yaw || k, pts[k].r || 0);
    const segs = L.closed ? pts.length : pts.length - 1;
    for (let k = 0; k < segs && nr < MAXR - 1; k++) {
      const k2 = (k + 1) % pts.length, s = Math.min(sc[k], sc[k2]);
      if (s < 0.05) continue;
      setRail(nr++, pts[k], pts[k2], 0.28, s);
      setRail(nr++, pts[k], pts[k2], 0.56, s);
    }
  }
  fPost.im.count = fPost.ol.count = np;
  fRail.im.count = fRail.ol.count = nr;
  fPost.im.instanceMatrix.needsUpdate = fRail.im.instanceMatrix.needsUpdate = true;
  debris.forEach((d, i) => {
    const sc = Math.min(1, (d.life - d.t) / 0.3);
    _e.set(d.rx, d.ry, d.rz);
    _q.setFromEuler(_e);
    _m.compose(_v.set(d.x, d.y, d.z), _q, _s.set(d.len * sc, sc, sc));
    fDeb.im.setMatrixAt(i, _m.multiply(fDeb.base));
  });
  fDeb.im.count = fDeb.ol.count = debris.length;
  fDeb.im.instanceMatrix.needsUpdate = true;
}
function writeBuffers() {
  writeFence();
  spList.forEach((q, i) => {
    const k = q.t / q.life, a = Math.min(1, (1 - k) * 2.5) * Math.min(1, q.t * 12 + 0.2);
    sp.iP.setXYZ(i, q.x, q.y, q.z);
    sp.iC.setXYZW(i, q.col[0], q.col[1], q.col[2], q.col[3] * a);
    sp.iS.setXY(i, q.size * (1 + q.grow * k) * (q.type ? 0.8 + 0.3 * Math.sin(q.t * 9) : 1), q.type);
  });
  sp.g.instanceCount = spList.length;
  sp.iP.needsUpdate = sp.iC.needsUpdate = sp.iS.needsUpdate = true;
}

/* ------------------------------------------------------------ HUD + flow */
const ring = $('ring'), barkBtn = $('bark'), joy = $('joy'), knob = $('knob');
let day = 1, goal = goalFor(1), wolfCd = 0, goldAt = [], bestDay = 0, nextAction = null;
let stats = { rescued: 0, expelled: 0, lost: 0, home: 0 };
let tut = 0, tutT = 0, tutMoved = 0, tutDone = false, wolfTip = false;
let stars = {};
try { stars = JSON.parse(localStorage.getItem('sheep-fence-stars') || '{}') || {}; } catch (e) { stars = {}; }
const starStr = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
const store = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } };
try { tutDone = localStorage.getItem('sheep-fence-tut') === '1'; wolfTip = localStorage.getItem('sheep-fence-wolftip') === '1'; bestDay = +localStorage.getItem('sheep-fence-day') || 0; } catch (e) { /* storage unavailable */ }
const homeCount = () => sheep.filter((s) => s.kind !== 'gold' && s.home).length;
const flockTotal = () => sheep.filter((s) => s.kind !== 'gold' && !s.lost).length;
const buzz = (p) => { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* not supported */ } };
const TUT_TEXT = {
  1: '조이스틱을 밀어서 개를 움직여 보세요',
  2: '양 뒤쪽으로 돌아가서 화살표가 있는 집 쪽으로 몰아 보세요. 조이스틱을 살짝 밀면 살금살금 걸어서 양이 무리째 움직여요',
  3: '잘했어요! 달린 자리에 솟는 울타리는 잠깐 벽이 돼요. 양이 옆으로 새는 길을 막아 보세요',
  5: '늑대가 양을 물어 가요! 몸으로 부딪히거나 멍! 해서 쫓아내요',
};
function setTut(n) {
  tut = n; tutT = 0;
  const t = TUT_TEXT[n];
  $('tut').hidden = !t;
  if (t) { $('tutText').textContent = t; $('tutNote').hidden = !(n === 1 || n === 2); }
  barkBtn.classList.toggle('hint', n === 5);
  if (n === 0 && !tutDone) { tutDone = true; store('sheep-fence-tut', '1'); }
}
$('tutSkip').addEventListener('click', () => setTut(0));
function hud() {
  $('score').textContent = score;
  $('time').textContent = Math.ceil(timeLeft);
  ring.style.strokeDashoffset = String(100 - Math.min(1, timeLeft / GAME_TIME) * 100);
  const home = homeCount();
  $('dayLbl').textContent = day + '일차';
  $('flockLbl').textContent = home;
  $('totalLbl').textContent = flockTotal();
  $('goalLbl').textContent = goal;
  $('hud').classList.toggle('low', timeLeft < 10 && state === 'play');
  $('hud').classList.toggle('danger', state === 'play' && timeLeft < 20 && home < goal);
  barkBtn.style.setProperty('--cd', (P.cd / BARK_CD).toFixed(3));
  const sp = Math.hypot(P.vx, P.vz);
  joy.classList.toggle('sneak', state === 'play' && sp > 0.3 && sp < 2.6);
  joy.classList.toggle('fast', state === 'play' && sp > 3.7);
}
function showBestLine() {
  $('bestLine').textContent = best > 0 ? `최고 점수 ${best}점 · 최고 기록 ${bestDay}일차` : '';
  // replay any day reached so far
  const row = $('dayRow'), maxD = Math.min(60, bestDay + 1);
  row.textContent = '';
  $('days').hidden = maxD < 2;
  for (let d = 1; d <= maxD; d++) {
    const b = document.createElement('button');
    b.className = 'dayb';
    const t = document.createElement('span'); t.textContent = d + '일차';
    const st = document.createElement('small'); st.textContent = starStr(stars[d] || 0);
    b.append(t, st);
    b.addEventListener('click', () => beginDay(true, d));
    row.appendChild(b);
  }
}
showBestLine();
function clearWorld() {
  for (const q of sheep) scene.remove(q.obj);
  for (const w of wolves) scene.remove(w.obj);
  for (const f of flashes) scene.remove(f.mesh);
  for (const r of rings) scene.remove(r.m);
  sheep = []; wolves = []; trail = []; ghosts = []; debris = []; flashes = []; rings = []; spList = [];
}
// iPhones mute web audio under the silent switch unless the page says it plays media
let unlockEl = null;
function iosPlayback() {
  try { if (navigator.audioSession) { navigator.audioSession.type = 'playback'; return; } } catch (e) { /* not supported */ }
  if (unlockEl || !/iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) || !('ontouchend' in document)) return;
  // older iOS: a silent looping <audio> switches the page to the media channel
  unlockEl = document.createElement('audio');
  unlockEl.setAttribute('x-webkit-airplay', 'deny'); unlockEl.preload = 'auto'; unlockEl.loop = true; unlockEl.volume = 0.01;
  unlockEl.src = 'sfx/silence.mp3';
  unlockEl.play().catch(() => { /* needs a later tap */ });
}
function wakeAudio() {
  iosPlayback();
  if (AC && AC.state !== 'running') AC.resume().catch(() => { /* retried on next touch */ });
}
addEventListener('pointerdown', wakeAudio, { capture: true });
addEventListener('touchend', wakeAudio, { capture: true });
function initAudio() {
  iosPlayback();
  try {
    if (!AC) {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      master = AC.createGain(); master.gain.value = 0.9; master.connect(AC.destination);
    }
    decodeSfx();
    if (AC.state === 'suspended') AC.resume();
    startMusic();
  } catch (e) { AC = null; }
}
function beginDay(fresh, startDay = 1) {
  initAudio();
  if (fresh) { day = startDay; score = 0; }
  clearWorld();
  buildLayout(day);
  Object.assign(P, { x: 0, z: -5.6, vx: 0, vz: 0, ang: 0, cd: 0, bark: 0 });
  populate(flockFor(day));
  timeLeft = GAME_TIME; elapsed = 0; goal = goalFor(day); wolfCd = 0; homeChain = 0;
  stats = { rescued: 0, expelled: 0, lost: 0, home: 0 };
  goldAt = day >= 2 ? [rnd(15, 35)] : [];
  sun.color.copy(SUN_DAY); hemi.intensity = 1.9;
  state = 'play';
  $('start').hidden = true; $('over').hidden = true; $('hud').hidden = false;
  joy.hidden = false; barkBtn.hidden = false;
  tutMoved = 0;
  setTut(!tutDone && day === 1 ? 1 : 0);
  setTimeout(() => { if (state === 'play') popup(P.x, 2.2, P.z, `${day}일차 · ${layoutFor(day).name}`, 'day'); }, 300);
  setTimeout(() => { if (state === 'play') popup(P.x, 2.2, P.z, `${goal}마리 집으로`, 'day'); }, 1500);
  sfx('gate', { vol: 0.5 });
}
const TIPS = ['양은 개를 피해 반대쪽으로 걸어가요. 양 뒤로 크게 돌아가서 밀어 주세요.', '세게 달려들면 양이 놀라 흩어져요. 조이스틱을 살짝 밀어 살금살금 따라가면 무리째 걸어가요.', '날마다 목장 모양이 달라요. 연못과 산울타리 사이 길을 잘 이용하세요.',
  '울타리를 문 옆에 그어 두면 양이 옆으로 새지 않아요.', '멍!은 가까운 양을 한꺼번에 밀어내요. 문 앞에서 쓰면 좋아요.',
  '양이 잇따라 들어가면 연속 점수가 붙어요.', '가끔 나타나는 황금 양을 25초 안에 집에 들이면 100점이에요.', '해 질 녘까지 목표 수만큼 들이면 다음 날로 넘어가요. 모두 들이면 남은 시간만큼 보너스예요.', '늑대가 양을 물면 따라가서 부딪히거나 멍! 하세요. 울타리로 감싸면 쫓겨나요.'];
function endDay(reason) {
  if (state !== 'play') return;
  state = 'over'; trail = []; releaseJoy();
  if (tut) setTut(0);
  arrow.visible = false;
  joy.hidden = true; barkBtn.hidden = true;
  const home = homeCount(), total = flockTotal();
  const ok = reason === 'all' || (reason === 'sunset' && home >= goal);
  let bonus = 0;
  if (reason === 'all') { bonus = Math.ceil(timeLeft) * 5; score += bonus; }
  const got = ok ? (reason === 'all' ? (stats.lost === 0 && timeLeft >= 20 ? 3 : 2) : 1) : 0;
  if (got > (stars[day] || 0)) { stars[day] = got; store('sheep-fence-stars', JSON.stringify(stars)); }
  const se = $('stars');
  se.hidden = !ok; se.textContent = '';
  for (let i = 0; i < 3; i++) { const sp = document.createElement('span'); sp.textContent = '★'; sp.className = i < got ? 'on' : ''; sp.style.animationDelay = (0.25 + i * 0.22) + 's'; se.appendChild(sp); }
  $('starHint').textContent = !ok ? '' : got === 1 ? '양을 모두 집에 들이면 별 2개' : got === 2 ? '양을 하나도 잃지 않고 20초 남기면 별 3개' : '별 3개! 완벽한 양몰이예요';
  if (ok) for (let i = 0; i < got; i++) sfx('cowbell', { vol: 0.3, rate: 1.1 + i * 0.12, delay: 0.3 + i * 0.22 });
  const nb = score > best;
  if (nb) { best = score; store('sheep-fence-best', best); }
  if (ok && day > bestDay) { bestDay = day; store('sheep-fence-day', bestDay); }
  $('overTitle').textContent = reason === 'all' ? `${day}일차 모두 집으로!` : ok ? `${day}일차 무사히 끝!` : '양들이 집에 못 갔어요';
  $('fs').textContent = score;
  $('overLine').textContent = (ok ? `집에 온 양 ${home} / ${total}마리` : `집에 온 양 ${home}마리 · 목표 ${goal}마리`)
    + (bonus ? ` · 남은 시간 +${bonus}점` : '') + (stats.rescued ? ` · 구출 ${stats.rescued}번` : '') + (stats.lost ? ` · 잃은 양 ${stats.lost}마리` : '');
  $('fb').textContent = ok ? `${day + 1}일차에는 양 ${flockFor(day + 1)}마리, 목표 ${goalFor(day + 1)}마리예요.${day + 1 >= 2 ? ' 늑대를 조심하세요.' : ''}`
    : nb && score > 0 ? '새 최고 점수예요!' : `최고 점수 ${best}점 · 최고 기록 ${bestDay}일차`;
  $('again').textContent = ok ? '다음 날' : '처음부터';
  nextAction = ok ? () => { day++; beginDay(false); } : () => beginDay(true);
  $('tip').textContent = TIPS[(Math.random() * TIPS.length) | 0];
  $('over').hidden = false;
  showBestLine();
  setTimeout(() => $('again').focus(), 60);
  if (ok) {
    sfx('farmbell', { vol: 0.6 }); sfx('gate', { vol: 0.5, delay: 1.3 });
    for (let k = 0; k < 3; k++) baa(rnd(-0.6, 0.6), k === 1 ? 1.3 : 1, 0.4 + k * 0.35, 0.4);
    buzz([30, 40, 30, 40, 80]);
  } else { sfx('howl1', { vol: 0.6 }); buzz(200); }
}
$('go').addEventListener('click', () => beginDay(true));
$('again').addEventListener('click', () => { if (nextAction) nextAction(); });

/* ------------------------------------------------------------ joystick + bark input */
const JR = 52;
const J = { id: null, ox: 0, oy: 0 };
function releaseJoy() {
  J.id = null; input.jx = input.jy = 0;
  joy.classList.add('idle');
  joy.style.left = joy.style.top = '';
  knob.style.transform = '';
}
stage.addEventListener('pointerdown', (e) => {
  if (state !== 'play' || J.id !== null || e.target.closest('button') || e.target.closest('.ov')) return;
  const r = stage.getBoundingClientRect();
  J.id = e.pointerId; J.ox = e.clientX - r.left; J.oy = e.clientY - r.top;
  joy.style.left = J.ox + 'px'; joy.style.top = J.oy + 'px';
  joy.classList.remove('idle');
  try { stage.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
  e.preventDefault();
});
stage.addEventListener('pointermove', (e) => {
  if (e.pointerId !== J.id) return;
  const r = stage.getBoundingClientRect();
  let dx = e.clientX - r.left - J.ox, dy = e.clientY - r.top - J.oy;
  let l = Math.hypot(dx, dy);
  if (l > JR * 1.6) { // drag the base along so the stick never runs out of room
    const k = (l - JR * 1.6) / l; J.ox += dx * k; J.oy += dy * k; dx -= dx * k; dy -= dy * k; l = JR * 1.6;
    joy.style.left = J.ox + 'px'; joy.style.top = J.oy + 'px';
  }
  const kl = Math.min(1, l / JR), nx = l ? dx / l : 0, ny = l ? dy / l : 0;
  knob.style.transform = `translate(${nx * kl * JR}px,${ny * kl * JR}px)`;
  const mag = kl < 0.12 ? 0 : (kl - 0.12) / 0.88;
  input.jx = nx * mag; input.jy = ny * mag;
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(ev, (e) => { if (e.pointerId === J.id) releaseJoy(); });
const viewBtn = $('view');
function setView(v) {
  view = v;
  $('viewLbl').textContent = VIEW_LABEL[v];
  try { localStorage.setItem('sheep-fence-view', v); } catch (e) { /* storage unavailable */ }
}
function nextView() { setView(VIEWS[(VIEWS.indexOf(view) + 1) % VIEWS.length]); }
setView(view);
viewBtn.addEventListener('click', () => { nextView(); viewBtn.blur(); }); // keep Space for barking
barkBtn.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); bark(); });
barkBtn.addEventListener('click', (e) => { if (e.detail === 0) bark(); });
const KEYMAP = { Shift: 'sneak', ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down', A: 'left', D: 'right', W: 'up', S: 'down' };
addEventListener('keydown', (e) => {
  const k = KEYMAP[e.key];
  if (k) { input.keys.add(k); if (state === 'play') e.preventDefault(); }
  if (e.code === 'Space' && state === 'play') { e.preventDefault(); if (!e.repeat) bark(); }
  if ((e.key === 'v' || e.key === 'V') && state === 'play' && !e.repeat) nextView();
});
addEventListener('keyup', (e) => { const k = KEYMAP[e.key]; if (k) input.keys.delete(k); });
addEventListener('blur', () => { input.keys.clear(); releaseJoy(); });

/* ------------------------------------------------------------ music */
let musicOn = true, musicSrc = null, musicGain = null, musicBuf = null;
try { musicOn = localStorage.getItem('sheep-fence-music') !== '0'; } catch (e) { /* storage unavailable */ }
const MUSIC_RAW = fetch('music/ranch.mp3').then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
function startMusic() {
  if (!AC || musicSrc || !musicOn) return;
  musicSrc = 'loading';
  MUSIC_RAW.then((ab) => musicBuf || (ab && AC.decodeAudioData(ab.slice(0)))).then((buf) => {
    if (!buf || !musicOn) { musicSrc = null; return; }
    musicBuf = buf;
    if (!musicGain) { musicGain = AC.createGain(); musicGain.connect(master); }
    musicGain.gain.cancelScheduledValues(AC.currentTime);
    musicGain.gain.setValueAtTime(0, AC.currentTime);
    musicGain.gain.setTargetAtTime(0.3, AC.currentTime, 0.9);
    musicSrc = AC.createBufferSource(); musicSrc.buffer = buf; musicSrc.loop = true;
    musicSrc.connect(musicGain); musicSrc.start();
  }).catch(() => { musicSrc = null; });
}
function stopMusic() {
  if (!musicSrc || musicSrc === 'loading' || !AC) { musicSrc = null; return; }
  const src = musicSrc; musicSrc = null;
  musicGain.gain.setTargetAtTime(0, AC.currentTime, 0.15);
  setTimeout(() => { try { src.stop(); } catch (e) { /* already stopped */ } }, 700);
}
const musicBtn = $('music');
function showMusic() { musicBtn.classList.toggle('off', !musicOn); $('musicLbl').textContent = musicOn ? '음악' : '음악 끔'; }
showMusic();
musicBtn.addEventListener('click', () => {
  musicOn = !musicOn; store('sheep-fence-music', musicOn ? '1' : '0'); showMusic();
  if (musicOn) startMusic(); else stopMusic();
  musicBtn.blur();
});

/* ------------------------------------------------------------ install to the home screen */
let installEvt = null;
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('install').hidden = standalone; });
$('install').addEventListener('click', async () => {
  if (!installEvt) return;
  installEvt.prompt();
  try { await installEvt.userChoice; } catch (e) { /* dismissed */ }
  installEvt = null; $('install').hidden = true;
});
if (!standalone && /iPhone|iPad|iPod/.test(navigator.userAgent)) $('iosHint').hidden = false;
if ('serviceWorker' in navigator && window.isSecureContext && location.hostname !== 'game.test') navigator.serviceWorker.register('sw.js').catch(() => { /* offline play stays unavailable */ });

/* ------------------------------------------------------------ edge markers for sheep off screen */
const edgeLayer = $('edge'), EDGE_N = 8, edgeEls = [];
for (let i = 0; i < EDGE_N; i++) { const e = document.createElement('div'); e.className = 'em'; e.append(document.createElement('i'), document.createElement('b')); e.hidden = true; edgeLayer.appendChild(e); edgeEls.push(e); }
function edgeMarkers() {
  let n = 0;
  if (state === 'play') {
    const list = sheep.filter((q) => !q.home && !q.lost && q.born > 0.5).map((q) => ({ q, d: Math.hypot(q.x - P.x, q.z - P.z) })).sort((a, b) => a.d - b.d);
    const top = 104, bot = 26, side = 24, cx = W / 2, cy = H / 2, placed = [];
    for (const { q } of list) {
      if (n >= EDGE_N) break;
      v3.set(q.x, 0.6, q.z).project(camera);
      let x = (v3.x * 0.5 + 0.5) * W, y = (-v3.y * 0.5 + 0.5) * H;
      const behind = v3.z > 1;
      if (behind) { x = W - x; y = H - y; }
      if (!behind && x > side && x < W - side && y > top && y < H - bot) continue; // already in view
      let dx = x - cx, dy = y - cy;
      if (behind && Math.abs(dy) < 1) dy = 1;
      const kx = dx > 0 ? (W - side - cx) / dx : dx < 0 ? (side - cx) / dx : Infinity;
      const ky = dy > 0 ? (H - bot - cy) / dy : dy < 0 ? (top - cy) / dy : Infinity;
      const k = Math.min(kx, ky);
      const ex = cx + dx * k, ey = cy + dy * k;
      if (placed.some(([px, py]) => Math.hypot(px - ex, py - ey) < 30)) continue; // one marker per bunch
      placed.push([ex, ey]);
      const e = edgeEls[n++];
      e.hidden = false;
      e.style.transform = `translate(${ex.toFixed(1)}px,${ey.toFixed(1)}px)`;
      e.style.setProperty('--a', Math.atan2(dy, dx).toFixed(3) + 'rad');
      e.className = 'em' + (q.grabbed ? ' grab' : q.kind === 'gold' ? ' gold' : '');
    }
  }
  for (let i = n; i < EDGE_N; i++) edgeEls[i].hidden = true;
}

/* ------------------------------------------------------------ loop */
populate();
let last = performance.now(), slow = 0, frames = 0;
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  update(dt);
  writeBuffers();
  composer.render();
  hud();
  edgeMarkers();
  frames++;
  slow += dt > 1 / 32 ? 1 : 0;
  if (frames >= 90) {
    if (slow > 60 && PR > 1.01) { PR = Math.max(1, PR - 0.25); renderer.setPixelRatio(PR); resize(); } // only on a really struggling phone, and never below 1x
    frames = 0; slow = 0;
  }
  requestAnimationFrame(frame);
}
$('loading').hidden = true;
$('start').hidden = false;
requestAnimationFrame(frame);
window.__dbg = (d) => { dbgDist = d; };
window.__game = { update, input, bark, spawnWolf, get trail() { return trail; }, get score() { return score; }, get state() { return state; }, get day() { return day; }, set day(v) { day = v; }, get stats() { return stats; }, get stars() { return stars; }, buildLayout, layoutFor, colliders, edgeMarkers, get musicOn() { return musicOn; }, get musicPlaying() { return !!musicSrc && musicSrc !== 'loading'; }, get sfxLoaded() { return Object.keys(SFX).length; }, reachHome, HOME, get tut() { return tut; }, get goal() { return goal; }, beginDay, endDay, closeLoop, spawnSheep, setView, get view() { return view; },
  get sheep() { return sheep; }, get wolves() { return wolves; }, P, camera, W: () => W, H: () => H };
