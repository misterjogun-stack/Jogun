// 양몰이 울타리 — 3D (three.js). 동물·배경·소품은 assets/glb(라이선스 모델, tools/import_models.mjs),
// 예전 모델(assets/models.glb, tools/build_models.py)은 이제 쓰지 않는 것만 남아 있다: 울타리·버섯도 라이선스 모델로 바뀜.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import MODELS from '../assets/models.glb';
import { loadGLBs, staticParts, rigTemplate, Rig } from './glb.js';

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
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
stage.prepend(renderer.domElement);
renderer.domElement.setAttribute('aria-label', '게임 화면');

const scene = new THREE.Scene();
// one haze colour for the sky's horizon, the fog and the far sea, so distance melts into air
const FOG = new THREE.Color('#acd2ec');
const SKY_TOP = new THREE.Color('#2a78d6');
const FOG_WIDE = 0.0058, FOG_CHASE = 0.0082;
const FOG_U = { value: FOG_WIDE }; // shared by the hand-written shaders
scene.background = FOG.clone();
scene.fog = new THREE.FogExp2(FOG, FOG_WIDE);
const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 700);
const SUN_DIR = new THREE.Vector3(0.56, 0.7, 0.44).normalize();

const hemi = new THREE.HemisphereLight('#d6ebff', '#6f8a4c', 0.35);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff0d6', 3.7);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 70 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.025;
scene.add(sun, sun.target);

/* ------------------------------------------------------------ shaders shared */
const U = { uTime: { value: 0 }, uNight: { value: 0 }, uRain: { value: 0 }, uSnow: { value: 0 } };
const NOISE_GLSL = /* glsl */`
uniform float uTime;
float hash2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vnoise(p);p*=2.03;a*=.5;}return s;}
float cloud(vec2 p){return smoothstep(.5,.66,fbm(p*.05+vec2(uTime*.02,uTime*.011)));}`;

// the island's coastline: the field is flat out to COAST_R0, then a beach slopes into the lagoon.
// The same formula runs in JS (terrain, palms) and GLSL (sand, grass, water depth).
const COAST_R0 = 20.3, SEA_Y = -0.28;
const coastR = (x, z) => { const a = Math.atan2(z, x); return Math.hypot(x, z) + 0.9 * Math.sin(3 * a + 1.3) + 0.5 * Math.sin(7 * a + 0.4) + 0.3 * Math.sin(13 * a + 2.0); };
const sstep = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const terrainH = (x, z) => { const r = coastR(x, z); return -sstep(COAST_R0, COAST_R0 + 5.2, r) * 0.6 - sstep(COAST_R0 + 4, COAST_R0 + 22, r) * 3.4; };
const COAST_GLSL = /* glsl */`
float coastR(vec2 p){float a=atan(p.y,p.x);return length(p)+.9*sin(3.*a+1.3)+.5*sin(7.*a+.4)+.3*sin(13.*a+2.);}
float terrainH(vec2 p){float r=coastR(p);return -smoothstep(${COAST_R0.toFixed(2)},${(COAST_R0 + 5.2).toFixed(2)},r)*.6-smoothstep(${(COAST_R0 + 4).toFixed(2)},${(COAST_R0 + 22).toFixed(2)},r)*3.4;}`;

// surface detail per material, so flat-coloured models read as wood, stone, wool and leaves
const DOG_SPOT = { value: 0 };
const SPOT_GLSL = /* glsl */`
uniform float uSpot;
float sh3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float spots(vec3 p){vec3 q=p*13.;vec3 i=floor(q);float d=9.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 c=i+vec3(x,y,z);vec3 o=vec3(sh3(c),sh3(c+3.1),sh3(c+7.7));
    float r=sh3(c+11.)<.45?.34:0.;d=min(d,length(q-c-o)-r);}
  return 1.-smoothstep(-.03,.03,d);}`;
const DETAIL = { wood: 1, bark: 1, hay: 1, roof: 1, rock: 2, wool_Sheep: 3, wool_SheepBlack: 3, dogfur: 6, wolffur: 3, leaf: 4, grass: 4, barnred: 5, trim: 5 };
const ROUGH = { shine: 0.15, eye: 0.25, wolfeye: 0.25, eyewhite: 0.3, nose: 0.35, tongue: 0.45, apple: 0.4, mcap: 0.5, bandana: 0.75, leaf: 0.72, grass: 0.8 };
const DET = [
  '',
  // weathered wood: long grain streaks plus blotches
  `float gr=vnoise(vec2(dot(vOP.xz,vec2(.6,.8))*1.5+vOP.y*.4,(vOP.x+vOP.y+vOP.z)*26.));
   float bl=fbm(vWP.xz*1.7+vWP.y*2.3);
   diffuseColor.rgb*=mix(.7,1.15,bl)*mix(.84,1.08,gr);`,
  // stone: blotches, fine grit and a little lichen
  `float bl=fbm(vWP.xz*1.3+vWP.y*1.9),gt=vnoise(vWP.xz*24.+vWP.y*17.);
   diffuseColor.rgb*=mix(.46,.82,bl)*mix(.88,1.06,gt)*vec3(1.,.97,.9);
   diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.86,1.,.7),smoothstep(.6,.75,fbm(vWP.xz*2.6+3.))*.6);`,
  // wool and fur: soft curly clumps
  `float cl=vnoise(vOP.xy*38.+vOP.z*21.)*.6+vnoise(vOP.zy*71.)*.4;
   diffuseColor.rgb*=mix(.84,1.05,cl);`,
  // leaves: patchy greens with sun-bleached tips
  `float bl=fbm(vWP.xz*2.2+vWP.y*3.1);
   diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.3,.59,.11))),diffuseColor.rgb,.85)*vec3(.82,.86,.74);
   diffuseColor.rgb*=mix(.62,1.1,bl);
   diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.12,1.05,.72),smoothstep(.62,.8,bl)*.5);`,
  // painted boards: faded paint
  `float bl=fbm(vWP.xz*1.1+vWP.y*2.7),gr=vnoise(vec2(vWP.x*1.5,vWP.y*40.));
   diffuseColor.rgb*=mix(.8,1.07,bl)*mix(.9,1.04,gr);`,
  // dog coat: soft clumps, plus round spots for the dalmatian
  `float cl=vnoise(vOP.xy*38.+vOP.z*21.)*.6+vnoise(vOP.zy*71.)*.4;
   diffuseColor.rgb*=mix(.84,1.05,cl);
   if(uSpot>.5)diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012,.011,.012),spots(vOP));`,
];
// opk: scale for the raw positions the detail noise reads (models made in other units); grade: [saturation, r, g, b]
// pulls models from different makers into one palette; moss: greenery on the faces that look up
function inject(mat, { sway = 0, ground = false, detail = 0, snow = true, opk = 1, grade = null, moss = 0 } = {}) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime;
    sh.uniforms.uSway = { value: sway };
    sh.uniforms.uSpot = DOG_SPOT;
    sh.uniforms.uSnow = U.uSnow;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uSway; varying vec3 vWP; varying vec3 vOP;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vOP=position*${opk.toFixed(4)};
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
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vOP;\n' + NOISE_GLSL + COAST_GLSL + (detail === 6 ? SPOT_GLSL : ''))
      .replace('#include <opaque_fragment>', 'outgoingLight*=1.-cloud(vWP.xz)*.22;\n#include <opaque_fragment>');
    if (grade) fs = fs.replace('#include <color_fragment>', `#include <color_fragment>
      diffuseColor.rgb=mix(vec3(dot(diffuseColor.rgb,vec3(.3,.59,.11))),diffuseColor.rgb,${grade[0].toFixed(3)})*vec3(${grade.slice(1).map((v) => v.toFixed(3)).join(',')});`);
    if (detail) fs = fs.replace('#include <color_fragment>', '#include <color_fragment>\n' + DET[detail]);
    if (moss) fs = fs.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float mUp=dot(normal,normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.2,.36,.14)*(.75+.5*vnoise(vWP.xz*.4)),smoothstep(.35,.75,mUp)*${moss.toFixed(2)});`);
    // snowy days: a white blanket on everything that faces the sky (not on the animals)
    if (snow && (ground || [1, 2, 4, 5].includes(detail))) fs = fs.replace('#include <common>', '#include <common>\nuniform float uSnow;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if(uSnow>0.){
        float sUp=dot(normal,normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz));
        float sk=uSnow*smoothstep(${ground ? '.2,.6' : '.3,.75'},sUp)*${ground ? 'smoothstep(.3,.62,fbm(vWP.xz*.45)+.2)' : '(.8+.2*vnoise(vWP.xz*2.3))'};
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.85,.9),sk);
      }`);
    if (ground) fs = fs.replace('#include <color_fragment>', `#include <color_fragment>
      float n1=fbm(vWP.xz*.11),n2=fbm(vWP.xz*.8+7.);
      diffuseColor.rgb*=mix(.78,1.12,n1)*mix(.92,1.06,n2);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.1,1.02,.74),smoothstep(.55,.75,fbm(vWP.xz*.07+3.)));
      // beach: dry sand above the waterline, darker wet sand just under it
      float cr=coastR(vWP.xz)+(fbm(vWP.xz*.6)-.5)*1.6;
      vec3 sand=vec3(.86,.78,.6)*mix(.86,1.06,fbm(vWP.xz*3.1))*mix(.94,1.04,vnoise(vWP.xz*40.));
      sand=mix(sand,sand*vec3(.72,.7,.64),smoothstep(${(SEA_Y + 0.12).toFixed(2)},${(SEA_Y - 0.04).toFixed(2)},vWP.y));
      diffuseColor.rgb=mix(diffuseColor.rgb,sand,smoothstep(${(COAST_R0 - 0.5).toFixed(2)},${(COAST_R0 + 0.5).toFixed(2)},cr));`);
    sh.fragmentShader = fs;
  };
  mat.customProgramCacheKey = () => 'g' + sway + (ground ? 'G' : '') + (snow ? '' : 'n') + detail + mat.type + ':' + opk.toFixed(4) + (grade ? grade.join(',') : '') + 'm' + moss;
  return mat;
}
const OUTLINE = false; // ink outlines belonged to the cartoon look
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
  g.fillStyle = '#6ea444';
  g.fillRect(0, 0, 512, 512);
  let s = 3;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 900; i++) {
    const x = r() * 512, y = r() * 512, rr = 5 + r() * 30;
    g.fillStyle = ['rgba(92,150,52,.45)', 'rgba(140,178,78,.35)', 'rgba(78,128,44,.35)', 'rgba(170,176,96,.22)', 'rgba(120,98,60,.12)'][i % 5];
    const ry = rr * (0.5 + r() * 0.5), rot = r() * 3;
    for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { g.beginPath(); g.ellipse(x + ox, y + oy, rr, ry, rot, 0, TAU); g.fill(); }
  }
  for (let i = 0; i < 4200; i++) {
    const x = r() * 512, y = r() * 512;
    g.strokeStyle = r() < 0.55 ? `rgba(46,92,30,${0.22 + r() * 0.3})` : `rgba(168,200,110,${0.18 + r() * 0.28})`;
    g.lineWidth = 0.8 + r() * 1.1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 6, y - 3 - r() * 6); g.stroke();
  }
  for (let i = 0; i < 60; i++) {
    g.fillStyle = ['#f4f1e6', '#f2dc6a', '#e9b4c8'][i % 3];
    g.beginPath(); g.arc(r() * 512, r() * 512, 1.2 + r(), 0, TAU); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(18, 18);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
// one polar mesh: flat meadow in the middle, then the beach and the lagoon floor
function terrainGeometry() {
  const radii = [0, 4, 8, 12, 15, 17.5];
  for (let r = 19; r <= 46; r += 0.75) radii.push(r);
  for (let r = 49; r <= 95; r += 6) radii.push(r);
  const SEG = 192, pos = [], uv = [], idx = [];
  for (let i = 0; i < radii.length; i++) {
    for (let j = 0; j <= SEG; j++) {
      const a = j / SEG * TAU, x = Math.cos(a) * radii[i], z = Math.sin(a) * radii[i];
      pos.push(x, terrainH(x, z), z);
      uv.push(x / 160 + 0.5, -z / 160 + 0.5);
    }
  }
  for (let i = 0; i < radii.length - 1; i++) for (let j = 0; j < SEG; j++) {
    const a = i * (SEG + 1) + j, b = a + SEG + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b); // counter-clockwise from above, so it faces up
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const ground = new THREE.Mesh(terrainGeometry(),
  inject(new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 0.95, metalness: 0 }), { ground: true }));
ground.receiveShadow = true;
scene.add(ground);

/* ------------------------------------------------------------ sky dome */
const SKY_GLSL = /* glsl */`
uniform vec3 uSun, uTop, uHor;
uniform float uNight, uRain;
vec3 skyCol(vec3 d){
  float h=d.y;
  vec3 c=mix(uHor,uTop,pow(smoothstep(-.02,.75,h),.62));
  c=mix(c,uHor*vec3(.93,.97,1.),smoothstep(.02,-.12,h));
  float s=max(dot(d,uSun),0.);
  float dayK=1.-max(uNight,uRain*.85);
  c+=vec3(1.,.86,.64)*(pow(s,10.)*.22+pow(s,90.)*.5)*dayK+mix(vec3(1.,.96,.88)*6.,vec3(.85,.9,1.)*1.6,uNight)*smoothstep(.9994,.9998,s)*(1.-uRain);
  vec2 q=d.xz/(h+.16);
  float cl=fbm(q*1.15+vec2(uTime*.006,uTime*.003))*.75+fbm(q*3.3-uTime*.004)*.25;
  float k=smoothstep(.47-uRain*.4,.74-uRain*.3,cl)*smoothstep(.0,.2,h);
  vec3 cc=mix(vec3(.82,.86,.92),vec3(1.06,1.03,.98),smoothstep(.5,.9,cl)+pow(s,4.)*.3);
  cc*=mix(1.,.62,uRain)*mix(1.,.2,uNight);
  float hs=fract(sin(dot(floor(d*240.),vec3(12.9898,78.233,37.719)))*43758.5453);
  c+=vec3(.9,.95,1.)*step(.9972,hs)*uNight*smoothstep(.04,.3,h)*(.6+.4*sin(uTime*3.+hs*90.));
  return mix(c,cc,k*.92);
}`;
function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTime: U.uTime, uNight: U.uNight, uRain: U.uRain, uSun: { value: SUN_DIR }, uTop: { value: SKY_TOP }, uHor: { value: FOG } },
    vertexShader: `varying vec3 vDir; void main(){vDir=normalize(position);vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}`,
    fragmentShader: NOISE_GLSL + SKY_GLSL + `varying vec3 vDir; void main(){gl_FragColor=vec4(skyCol(normalize(vDir)),1.);}`,
  });
}
const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 24), skyMaterial());
sky.renderOrder = -10;
sky.frustumCulled = false;
scene.add(sky);
{ // light the materials from the same sky (soft reflections and bounce), sampled once
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), skyMaterial()));
  const fl = new THREE.Mesh(new THREE.CircleGeometry(60, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#5d7d45' }));
  fl.position.y = -2; env.add(fl);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(env, 0.02, 0.1, 100).texture;
  scene.environmentIntensity = 0.6;
  pm.dispose();
}

/* ------------------------------------------------------------ water (lagoon + ponds) */
// pond: uPond = (x, z, r); sea: uPond.z = 0 and depth comes from the island's terrain
function waterMaterial(pond = null) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: U.uTime, uNight: U.uNight, uRain: U.uRain, uSun: { value: SUN_DIR }, uTop: { value: SKY_TOP }, uHor: { value: FOG },
      uPond: { value: new THREE.Vector3(pond ? pond.x : 0, pond ? pond.z : 0, pond ? pond.r : 0) },
      uFogC: { value: FOG }, uFogD: FOG_U, uSeaY: { value: SEA_Y } },
    vertexShader: `varying vec3 vWP; varying float vDist;
      void main(){vec4 w=modelMatrix*vec4(position,1.);vWP=w.xyz;vec4 mv=viewMatrix*w;vDist=-mv.z;gl_Position=projectionMatrix*mv;}`,
    fragmentShader: NOISE_GLSL + COAST_GLSL + SKY_GLSL + `
      uniform vec3 uPond; uniform vec3 uFogC; uniform float uFogD, uSeaY;
      varying vec3 vWP; varying float vDist;
      float wh(vec2 p){float t=uTime;
        return vnoise(p*1.1+t*vec2(.32,.21))*.5+vnoise(p*2.6-t*vec2(.27,.38))*.28+vnoise(p*5.3+t*vec2(-.5,.44))*.12;}
      float caus(vec2 p){float t=uTime;
        float a=vnoise(p*1.7+vec2(t*.35,-t*.22)+vnoise(p*.9-t*.1)*2.);
        float b=vnoise(p*2.3-vec2(t*.28,t*.31)+vnoise(p*1.3+t*.13)*2.);
        return pow(1.-abs(a-b),9.);}
      void main(){
        vec2 p=vWP.xz;
        float depth;
        if(uPond.z>0.){float d=length(p-uPond.xy)/uPond.z;depth=pow(clamp(1.-d,0.,1.),.6)*1.5;}
        else depth=uSeaY-terrainH(p);
        float e=.06,amp=uPond.z>0.?.35:.6;
        vec3 n=normalize(vec3((wh(p-vec2(e,0.))-wh(p+vec2(e,0.)))/(2.*e)*amp,1.,(wh(p-vec2(0.,e))-wh(p+vec2(0.,e)))/(2.*e)*amp));
        vec3 V=normalize(cameraPosition-vWP);
        float fres=.02+.98*pow(1.-max(dot(n,V),0.),5.);
        vec3 R=reflect(-V,n);R.y=abs(R.y);
        vec3 refl=skyCol(R);
        vec3 shallow=vec3(.42,.95,.86),mid=vec3(.02,.68,.74),deep=vec3(.0,.3,.5);
        if(uPond.z>0.){shallow=vec3(.4,.78,.6);mid=vec3(.1,.5,.46);deep=vec3(.03,.26,.3);}
        vec3 body=mix(shallow,mid,smoothstep(0.,1.1,depth));
        body=mix(body,deep,smoothstep(1.1,4.2,depth));
        float ck=1.-smoothstep(.0,2.6,depth);
        body+=vec3(.9,1.,.95)*caus(p*(uPond.z>0.?2.2:1.25))*ck*(uPond.z>0.?.25:.55);
        float lit=max(dot(n,uSun),0.);
        body*=.8+.3*lit;
        vec3 H=normalize(uSun+V);
        float spec=pow(max(dot(n,H),0.),260.)*4.+pow(max(dot(n,H),0.),40.)*.12;
        vec3 col=mix(body,refl*vec3(.86,.95,1.),fres*.6)+vec3(1.,.95,.85)*spec;
        float fn=vnoise(p*3.5+uTime*.5)*.6+vnoise(p*9.-uTime*.7)*.4;
        float foam=smoothstep(.16,.02,depth+(fn-.5)*.12)*.85;
        if(uPond.z==0.)foam+=smoothstep(.05,0.,abs(fract(depth*2.2-uTime*.18)-.5)-.38)*smoothstep(.55,.15,depth)*.35*fn;
        col=mix(col,vec3(.97,.99,1.),clamp(foam,0.,1.));
        float alpha=clamp(smoothstep(0.,.45,depth)*.82+.12+fres*.3+foam,0.,1.);
        if(depth<=0.)discard;
        float fog=1.-exp(-uFogD*uFogD*vDist*vDist);
        gl_FragColor=vec4(mix(col,uFogC,fog),mix(alpha,1.,fog));
        #include <colorspace_fragment>
      }`,
  });
}
const WATER_MATS = [];
const sea = new THREE.Mesh(new THREE.CircleGeometry(420, 96).rotateX(-Math.PI / 2), waterMaterial());
sea.position.y = SEA_Y;
sea.renderOrder = 1;
scene.add(sea);
WATER_MATS.push(sea.material);

/* ------------------------------------------------------------ distant islets and the beach palms (placed once the models are in) */
function addIslets() {
  let ks = 77;
  const kr = () => ((ks = (ks * 16807) % 2147483647) / 2147483647);
  const L = {}, j = [0];
  const place = (n, r0, r1, h0, h1, w0, w1) => {
    for (let i = 0; i < n; i++, j[0]++) {
      const a = i / n * TAU + kr() * 0.5, r = r0 + kr() * (r1 - r0), k = 'islet_' + (j[0] % 3);
      const h = h0 + kr() * (h1 - h0), w = w0 + kr() * (w1 - w0);
      const b = new THREE.Box3(); for (const p of parts(k)) b.union(p.geo.boundingBox);
      const fw = Math.max(b.max.x - b.min.x, b.max.z - b.min.z), sw = 2 * w / fw; // footprint 2w across, as tall as asked
      (L[k] = L[k] || []).push(new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * r, SEA_Y - h * 0.12, Math.sin(a) * r),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), kr() * TAU), new THREE.Vector3(sw, h, sw * (0.7 + kr() * 0.5))));
    }
  };
  place(16, 100, 160, 20, 42, 11, 24); // the far ring of towers
  place(9, 62, 95, 7, 16, 5, 10); // closer islets
  for (const k in L) placeInstanced(k, L[k], { cast: false });
}
function addFerns(list) { placeInstanced('fern', list, { sway: 0.12 }); }
function addPalms(list) { // the three palm kinds, taken in turn
  const by = [[], [], []];
  list.forEach((m, i) => by[(i * 7 + (i >> 2)) % 3].push(m));
  ['palm', 'palm_b', 'palm_c'].forEach((k, i) => { if (by[i].length) placeInstanced(k, by[i], { sway: 0.006 }); });
}
function beachPalms() { // a ring of palms along the dry beach
  let qs = 5;
  const qr = () => ((qs = (qs * 16807) % 2147483647) / 2147483647);
  const list = [];
  for (let i = 0; i < 34; i++) {
    const a = i / 34 * TAU + qr() * 0.15;
    let x = 0, z = 0;
    for (let k = 0; k < 30; k++) {
      const r = 19.6 + qr() * 2.4;
      x = Math.cos(a) * r; z = Math.sin(a) * r;
      if (terrainH(x, z) > SEA_Y + 0.08 && coastR(x, z) > COAST_R0 - 0.4) break;
    }
    if (Math.abs(x) < 6 && z < -14) continue; // keep clear of the barn
    list.push(new THREE.Matrix4().compose(new THREE.Vector3(x, terrainH(x, z) - 0.05, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), qr() * TAU), new THREE.Vector3(1, 1, 1).multiplyScalar(0.9 + qr() * 0.35)));
  }
  addPalms(list);
}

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
      uFogC: { value: FOG }, uFogD: FOG_U, uSnow: U.uSnow, uShadowMap: { value: null }, uShadowM: { value: sun.shadow.matrix }, uHasShadow: { value: 0 } },
    vertexShader: NOISE_GLSL + COAST_GLSL + `
      #include <packing>
      uniform sampler2D uShadowMap; uniform mat4 uShadowM; uniform float uHasShadow;
      attribute vec4 aOff; attribute vec3 aVar;
      uniform vec3 uCenter; uniform vec3 uPlayer; uniform float uTile; uniform float uFogD; uniform float uSnow;
      varying vec3 vCol; varying float vFog;
      void main(){
        vec2 base=uCenter.xz+mod(aOff.xy-uCenter.xz+uTile*.5,uTile)-uTile*.5;
        float pat=fbm(base*.3);
        float inYard=step(abs(base.x),${(HOME.hw - 0.05).toFixed(2)})*step(base.y,${(HOME.front - 0.05).toFixed(2)})*step(${(HOME.back + 0.05).toFixed(2)},base.y);
        float h=aOff.w*(0.6+0.8*pat)*(1.-inYard*.8)*smoothstep(${(COAST_R0 + 0.3).toFixed(2)},${(COAST_R0 - 1.4).toFixed(2)},coastR(base));
        float t=position.y;
        h*=1.-uSnow*.3;
        float c=cos(aOff.z),s=sin(aOff.z);
        vec3 p=vec3(position.x*c,t*h,position.x*s);
        float w=sin(uTime*1.6+base.x*.4+base.y*.3)*.55+sin(uTime*2.7+base.x*1.2-base.y*.7)*.2;
        vec2 bend=vec2(w*.24+aVar.y*.14,w*.1+aVar.y*.06)*t*t*h*2.;
        vec2 dp=base-uPlayer.xz;float dl=length(dp);float push=smoothstep(.8,0.,dl);
        bend+=normalize(dp+1e-4)*push*.45*t*h*2.; p.y*=1.-push*.5*t;
        p.xz+=bend;
        vec3 wp=vec3(base.x,0.,base.y)+p;
        vec4 mv=viewMatrix*vec4(wp,1.);gl_Position=projectionMatrix*mv;
        vec3 tipC=mix(vec3(.24,.5,.1),vec3(.52,.62,.2),aVar.x*aVar.x);
        tipC=mix(tipC,vec3(.6,.58,.3),step(.9,aVar.z));
        tipC*=mix(.82,1.1,pat);
        vec3 col=mix(vec3(.05,.15,.03),tipC,.3+.7*t);
        col=mix(col,vec3(.8,.85,.9),uSnow*(.7-.7*t));
        // sun shadow at the blade's root, sampled from the shadow map (4 taps)
        float sh=1.;
        if(uHasShadow>.5){
          vec4 sc=uShadowM*vec4(base.x,.04,base.y,1.);
          if(sc.x>0.&&sc.x<1.&&sc.y>0.&&sc.y<1.){
            float o=1./2048.*1.5;sh=0.;
            sh+=step(sc.z-.003,unpackRGBAToDepth(texture2D(uShadowMap,sc.xy+vec2(o,o))));
            sh+=step(sc.z-.003,unpackRGBAToDepth(texture2D(uShadowMap,sc.xy+vec2(-o,o))));
            sh+=step(sc.z-.003,unpackRGBAToDepth(texture2D(uShadowMap,sc.xy+vec2(o,-o))));
            sh+=step(sc.z-.003,unpackRGBAToDepth(texture2D(uShadowMap,sc.xy+vec2(-o,-o))));
            sh*=.25;
          }
        }
        float lit=mix(.42,1.,sh)*(1.-cloud(wp.xz)*.22);
        vCol=col*lit*vec3(1.08,1.04,.96)+col*.12*t*sh;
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
const CARPET_N = MOBILE ? 22000 : 44000;
const carpet = makeCarpet(CARPET_N);
scene.add(carpet);

/* ------------------------------------------------------------ models */
const gltf = await new Promise((res, rej) =>
  new GLTFLoader().parse(MODELS.buffer.slice(MODELS.byteOffset, MODELS.byteOffset + MODELS.byteLength), '', res, rej));
gltf.scene.updateMatrixWorld(true);
const GLB = await loadGLBs('assets/glb/', (n, t) => { const el = $('splashMsg'); if (el) el.textContent = `목장을 준비하는 중… ${Math.round(n / t * 100)}%`; });
const MAT_CACHE = new Map();
// every model, ours or licensed, is drawn with the same shading; a material may carry userData.cfg:
// { color, detail, rough, metal, sway, grade, moss, opk, emissive, ei, side, snow }
function toon(mat, sway = 0) { // name kept from the toon days; these are PBR now
  const key = mat.uuid + ':' + sway;
  if (MAT_CACHE.has(key)) return MAT_CACHE.get(key);
  const base = mat.name.replace(/_(flowers|Sheep).*$/, ''), cfg = mat.userData.cfg || {};
  const m = new THREE.MeshStandardMaterial({
    name: mat.name, color: cfg.color ? new THREE.Color(cfg.color) : mat.color, vertexColors: !!mat.vertexColors,
    emissive: cfg.emissive ? new THREE.Color(cfg.emissive) : mat.emissive, emissiveIntensity: cfg.ei ?? mat.emissiveIntensity ?? 1, side: cfg.side ?? mat.side,
    map: mat.map || null, alphaTest: mat.map && mat.transparent ? Math.max(0.5, mat.alphaTest || 0) : mat.alphaTest || 0, // cut-out leaves, never sorted glass
    roughness: cfg.rough ?? ROUGH[mat.name] ?? ROUGH[base] ?? 0.92, metalness: cfg.metal ?? 0,
  });
  inject(m, { sway: cfg.sway ?? sway, detail: cfg.detail ?? (DETAIL[mat.name] || DETAIL[base] || 0), grade: cfg.grade || null, moss: cfg.moss || 0, opk: cfg.opk || 1, snow: cfg.snow ?? true });
  MAT_CACHE.set(key, m);
  return m;
}
/* licensed models (assets/glb): sizes matched to the models they replace, colours pulled into the game's palette.
   name: [file, fit, { material name: cfg }] — one entry per thing the world places */
const WOOD = { wood: { color: '#a97a4d', detail: 1 }, woodDark: { color: '#7a5436', detail: 1 }, stone: { color: '#8f8a80', detail: 2 } };
const LEAF = (g = [0.92, 0.95, 1, 0.86]) => ({ detail: 4, rough: 0.72, grade: g });
const ROCKC = { color: '#a29e92', detail: 2, rough: 0.95 };
const STATIC = {
  barn: ['barn', { fit: 'x', size: 2.6 }, { DarkRed: { detail: 5, color: '#a3322a' }, LightRed: { detail: 5, color: '#bf4234' }, White: { detail: 5, color: '#eee6d6' }, RoofBlack: { detail: 1, color: '#55504b' } }],
  hay: ['hay', { fit: 'h', size: 0.75 }, { Hay: { color: '#dcb860', detail: 1 } }],
  fence: ['fence', { fit: 'x', size: 1, sy: 1.8 }, WOOD],
  gate: ['gate', { fit: 'x', size: 1, sy: 1.8 }, WOOD],
  tree_round: ['tree_round', { fit: 'h', size: 2.6 }, { Bark_NormalTree: { detail: 1 }, Leaves_NormalTree: LEAF() }],
  pine: ['pine', { fit: 'h', size: 3.3 }, { Bark_NormalTree: { detail: 1 }, Leaves_Pine: LEAF() }],
  apple_tree: ['apple_tree', { fit: 'h', size: 2.6 }, { AppleTree_mat: { rough: 0.75, grade: [0.95, 1, 1, 0.92] } }],
  palm: ['palm', { fit: 'h', size: 4.4 }, { Atlas: { rough: 0.8, grade: [0.9, 0.95, 1, 0.88] } }],
  bush: ['bush', { fit: 'w', size: 1.05 }, { Texture_Leaves: LEAF() }],
  hedge: ['hedge', { fit: 'x', size: 0.98 }, { Texture_Leaves: LEAF() }],
  rock_0: ['rock_0', { fit: 'w', size: 0.95, sink: 0.08 }, { Stone: ROCKC }],
  rock_1: ['rock_1', { fit: 'w', size: 0.85, sink: 0.08 }, { Stone: ROCKC }],
  rock_2: ['rock_2', { fit: 'w', size: 1.05, sink: 0.1 }, { Rock_Grey: ROCKC }],
  islet_0: ['islet_0', { fit: 'h', size: 1 }, { Atlas: { detail: 2, grade: [0.15, 1.05, 1.05, 1], moss: 0.85, snow: true } }],
  islet_1: ['islet_1', { fit: 'h', size: 1 }, { Atlas: { detail: 2, grade: [0.15, 1.05, 1.05, 1], moss: 0.85 } }],
  islet_2: ['islet_2', { fit: 'h', size: 1 }, { Atlas: { detail: 2, grade: [0.15, 1.05, 1.05, 1], moss: 0.85 } }],
  fern: ['fern', { fit: 'w', size: 1.25 }, { Leaves: { ...LEAF(), side: THREE.DoubleSide } }],
  flowers_pink: ['flower_bush', { fit: 'h', size: 0.42 }, { Leaves_NormalTree: LEAF(), Flowers: { rough: 0.6 } }],
  flowers_yellow: ['flower_bush', { fit: 'h', size: 0.4 }, { Leaves_NormalTree: LEAF(), Flowers: { rough: 0.6, grade: [0, 2.3, 1.9, 0.55] } }],
  flowers_white: ['flower_bush', { fit: 'h', size: 0.38 }, { Leaves_NormalTree: LEAF(), Flowers: { rough: 0.6, grade: [0, 2.05, 2.05, 1.95] } }],
  grass_lime: ['grass', { fit: 'w', size: 0.62, sy: 2.4 }, { grass: { color: '#79b844', detail: 4, rough: 0.8 } }],
  lily: ['lily', { fit: 'w', size: 0.46 }, { leafsGreen: { color: '#58a03e' }, leafsDark: { color: '#3f8030' }, colorRed: { color: '#f49ab4' } }],
  bone: ['bone', { fit: 'x', size: 1.2 }, { Beige: { color: '#f2e9d6', rough: 0.6 } }],
  cowbell: ['cowbell', { fit: 'h', size: 0.9 }, { phong1SG: { color: '#e0ae3e', metal: 0.65, rough: 0.32 } }],
  scarecrow: ['scarecrow', { fit: 'h', size: 1.85 }, { Scarecrow_mat1: { rough: 0.9 } }],
  acc_hat: ['hat', { fit: 'x', size: 1 }, { 'mexican hat': { color: '#e6c56c', detail: 1, rough: 0.95 }, 'Material.001': { color: '#e8463c' } }],
  acc_bow: ['bow', { fit: 'x', size: 1 }, { F44336: { color: '#ff5f9e', rough: 0.5 } }],
  acc_shades: ['shades', { fit: 'x', size: 1 }, { Plastic_Main: { color: '#151318', rough: 0.2, metal: 0.4 }, Lens: { color: '#1d2430', rough: 0.08, metal: 0.3 } }],
  // pack 2: the trail fence's own post and rail (cut from the same fence set), more trees, palms and plants
  fence_post: ['post', { fit: 'h', size: 0.6 }, WOOD],
  fence_rail: ['rail', { fit: 'x', size: 1, sink: 0.036 }, WOOD], // centred on its height, like the rail it replaces
  mushroom: ['mushroom', { fit: 'h', size: 0.2 }, { brownDark: { color: '#b0482c', detail: 1, rough: 0.7 }, brownLight: { color: '#f2dfbb', detail: 1 } }],
  tree_b: ['tree_b', { fit: 'h', size: 3.1 }, { Bark_NormalTree: { detail: 1 }, Leaves_NormalTree: LEAF([0.9, 0.93, 1, 0.84]) }],
  tree_c: ['tree_c', { fit: 'h', size: 2.7 }, { Bark_NormalTree: { detail: 1 }, Leaves_NormalTree: LEAF([0.95, 1, 1.02, 0.88]) }],
  birch: ['birch', { fit: 'h', size: 2.9 }, { White: { color: '#ece8dd', detail: 1 }, Black: { color: '#2b2723' }, DarkGreen: { color: '#4f8c2e', detail: 4, rough: 0.75 }, Green: { color: '#79b03e', detail: 4, rough: 0.75 } }],
  palm_b: ['palm_b', { fit: 'h', size: 4.4 }, { Atlas: { rough: 0.8, grade: [0.9, 0.95, 1, 0.88] } }],
  palm_c: ['palm_c', { fit: 'h', size: 5.6 }, { Atlas: { rough: 0.8, grade: [0.9, 0.95, 1, 0.88] } }],
  bush_b: ['bush_b', { fit: 'w', size: 1 }, { Green: { color: '#5e9933', detail: 4, rough: 0.8 } }],
  plant_big: ['plant_big', { fit: 'w', size: 1.3 }, { Leaves: { ...LEAF(), side: THREE.DoubleSide } }],
  flower_group: ['flower_group', { fit: 'h', size: 0.5 }, { Flowers: { rough: 0.6 }, Leaves: LEAF() }],
  flower_row: ['flower_bushes', { fit: 'h', size: 0.42 }, { Flowers: { rough: 0.6, grade: [0.9, 1, 1, 0.95] } }],
  grass_tuft: ['grass_b', { fit: 'h', size: 0.42 }, { Grass: { rough: 0.8, grade: [0.9, 0.95, 1, 0.85], side: THREE.DoubleSide } }],
  grass_tall: ['tall_grass', { fit: 'h', size: 0.72 }, { Grass: { rough: 0.8, grade: [0.9, 0.95, 1, 0.85], side: THREE.DoubleSide } }],
  shelf_mushroom: ['shelf_mushroom', { fit: 'w', size: 0.55, sink: 0.04 }, { Mushrooms: { rough: 0.8 } }],
  acc_crown: ['crown', { fit: 'x', size: 1 }, { Gold: { color: '#ffc93c', rough: 0.25, metal: 0.75 }, Red: { color: '#d8342c', rough: 0.6 } }],
};
const NEWPARTS = {};
const LOWPLANT = new Set(['flowers_pink', 'flowers_yellow', 'flowers_white', 'flower_group', 'flower_row', 'grass_lime', 'grass_tuft', 'grass_tall', 'mushroom']); // too low to bother the shadow map
for (const [name, [file, fit, mats]] of Object.entries(STATIC)) {
  NEWPARTS[name] = staticParts(GLB[file], fit).map((p) => {
    const mat = p.mat.clone(); // each entry gets its own copy: the same file can be dressed differently
    mat.userData.cfg = mats[p.mat.name] || {};
    return { ...p, mat };
  });
}
function parts(name) {
  if (NEWPARTS[name]) return NEWPARTS[name];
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
    if (outline && OUTLINE) {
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
    if (outline && OUTLINE) { const ol = new THREE.Mesh(c.geometry, outlineMat(outline)); ol.castShadow = false; c.add(ol); }
  }
  scene.add(o);
  return o;
}
const M4 = (x, z, s = 1, ry = srand() * TAU, sy = s, y = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, sy, s));
// one fence piece from a to b, stretched to fit
const fenceM = (ax, az, bx, bz) => new THREE.Matrix4().compose(new THREE.Vector3((ax + bx) / 2, 0, (az + bz) / 2),
  new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.atan2(bz - az, bx - ax)), new THREE.Vector3(Math.hypot(bx - ax, bz - az) + 0.02, 1, 1));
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
    add('fence', fenceM(x0, z0, x1, z1));
  }
  // the sheep's yard: three walls and a wide gate facing the field
  const yard = (x0, z0, x1, z1, n) => {
    for (let i = 0; i < n; i++) {
      const ax = x0 + (x1 - x0) * i / n, az = z0 + (z1 - z0) * i / n, bx = x0 + (x1 - x0) * (i + 1) / n, bz = z0 + (z1 - z0) * (i + 1) / n;
      add('fence', fenceM(ax, az, bx, bz));
    }
  };
  for (const [x0, z0, x1, z1, n] of YARD_WALLS) yard(x0, z0, x1, z1, n);
  for (const sx of [-1, 1]) { // tall gate posts, and the gate swung open against the front wall
    add('fence_post', M4(sx * HOME.gate, HOME.front, 1.7, 0, 1.25));
    add('gate', fenceM(sx * (HOME.gate + 0.05), HOME.front + 0.12, sx * (HOME.gate + 1.45), HOME.front + 0.12));
  }
  // barn + hay
  add('barn', M4(BARN.x, BARN.z, 1.5, 0));
  for (const [dx, dz, ry] of [[3.4, 1.2, 0.3], [4.3, 0.4, 1.2], [3.8, 0.8, 0.6], [-3.2, 1.6, -0.2]]) add('hay', M4(BARN.x + dx, BARN.z + dz, 1.1, ry, 1.1, dx === 3.8 ? 0.62 : 0));
  // trees + bushes outside the field
  for (let i = 0; i < 52; i++) {
    const a = i / 52 * TAU + srnd(-0.05, 0.05), r = srnd(WORLD_R + 2.6, WORLD_R + 6.6);
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (nearBarn(x, z, 1.2)) continue;
    const q = srand();
    const t = srand();
    add(r > WORLD_R + 4.4 && q < 0.65 ? 'palm' : q < 0.82 ? (t < 0.6 ? 'pine' : 'birch') : ['tree_round', 'tree_b', 'tree_c'][(t * 3) | 0], M4(x, z, srnd(1.1, 1.7)));
  }
  for (let i = 0; i < 44; i++) {
    const a = srand() * TAU, r = srnd(WORLD_R + 1.5, WORLD_R + 4), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (nearBarn(x, z, 0.5)) continue;
    add(i % 3 === 1 ? ['bush', 'bush_b', 'plant_big'][i % 9 === 1 ? 2 : (i >> 1) % 2] : i % 3 ? 'fern' : i % 2 ? 'grass_tall' : 'grass_lime', M4(x, z, srnd(1, 1.6)));
  }
  for (let i = 0; i < 60; i++) { // ferns under the trees
    const a = srand() * TAU, r = srnd(WORLD_R + 1.6, WORLD_R + 7.5), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!nearBarn(x, z, 0.5)) add('fern', M4(x, z, srnd(1.2, 2.1)));
  }
  for (let i = 0; i < 70; i++) {
    const a = srand() * TAU, r = srnd(WORLD_R + 0.9, WORLD_R + 6), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!nearBarn(x, z, 0)) add(['flowers_yellow', 'flowers_pink', 'flowers_white', 'grass_lime', 'flower_group', 'grass_tuft', 'flower_row'][i % 7], M4(x, z, srnd(1.2, 1.8)));
  }
  const SWAY = { grass_lime: 0.12, grass_tuft: 0.14, grass_tall: 0.16, flowers_yellow: 0.35, flowers_pink: 0.35, flowers_white: 0.35, flower_group: 0.3, flower_row: 0.25, plant_big: 0.05 };
  const OL = { tree_round: 0.022, tree_b: 0.022, tree_c: 0.022, birch: 0.02, tree_pine: 0.02, bush: 0.022, bush_b: 0.022, rock_0: 0.02, rock_1: 0.02, rock_2: 0.02, hay: 0.02, fence_post: 0.014, mushroom: 0.012 };
  addPalms((L.palm || []).map((m) => m.scale(new THREE.Vector3(0.7, 0.7, 0.7))));
  delete L.palm;
  addFerns(L.fern || []);
  delete L.fern;
  for (const k in L) if (L[k]) placeInstanced(k, L[k], { sway: SWAY[k] || 0, cast: !LOWPLANT.has(k), outline: OL[k] || 0 });
}
scatter();
addIslets();
beachPalms();
{ // straw floor inside the yard, so home reads at a glance
  const g = new THREE.PlaneGeometry(HOME.hw * 2 - 0.2, HOME.front - HOME.back - 0.2).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, inject(new THREE.MeshStandardMaterial({ color: '#d9be7a', roughness: 1 }), { detail: 1, snow: false }));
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
const SHORE = inject(new THREE.MeshStandardMaterial({ color: '#cdb98c', roughness: 1 }), { detail: 2 });
let layDay = -1;
function buildLayout(d) {
  if (layDay === d) return;
  layDay = d;
  for (const c of [...layGroup.children]) { layGroup.remove(c); if (c.isInstancedMesh) c.dispose(); else if (c.geometry) c.geometry.dispose(); if (c.material?.isShaderMaterial) c.material.dispose(); }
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
    const ry = rr() * TAU; // a hedge stays in its line
    add(k, M4(x, z, sc, k === 'hedge' ? (ry - Math.PI) * 0.02 : ry));
    colliders.push({ x, z, r: r * sc, lay: true });
    if (extra && rr() < 0.5) add('grass_lime', M4(x + rn(-0.8, 0.8), z + rn(-0.8, 0.8), rn(0.9, 1.3), rr() * TAU));
    return true;
  };
  const rock = (x, z, tight = false) => solid('rock_' + ((rr() * 3) | 0), x, z, 0.48, rn(1.1, 1.35), true, tight);
  const bush = (x, z, sc = 1.1, tight = false) => solid(rr() < 0.4 ? 'bush_b' : 'bush', x, z, 0.5, sc, false, tight);
  const tree = (x, z) => solid(['tree_round', 'tree_b', 'tree_c', 'birch'][(rr() * 4) | 0], x, z, 0.34, rn(1.15, 1.35));
  const some = (fn, n, minR = 4, maxR = WORLD_R - 2, r = 0.7) => { for (let i = 0; i < n; i++) { const p = spotL(minR, maxR, r); if (p) fn(p[0], p[1]); } };
  const pond = (x, z, r) => {
    const shore = new THREE.Mesh(new THREE.CircleGeometry(r + 0.38, 44).rotateX(-Math.PI / 2), SHORE);
    shore.position.set(x, 0.03, z); shore.receiveShadow = true; layGroup.add(shore);
    const w = new THREE.Mesh(new THREE.CircleGeometry(r, 44).rotateX(-Math.PI / 2), waterMaterial({ x, z, r }));
    w.position.set(x, 0.045, z); w.renderOrder = 1; layGroup.add(w);
    for (let i = 0; i < 4; i++) { const a = rr() * TAU, q = rr() * r * 0.7; add('lily', M4(x + Math.cos(a) * q, z + Math.sin(a) * q, rn(0.7, 1.1), rr() * TAU, rn(0.7, 1.1), 0.05)); }
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + rn(-0.2, 0.2); add(i % 3 ? 'grass_lime' : 'flowers_white', M4(x + Math.cos(a) * (r + 0.45), z + Math.sin(a) * (r + 0.45), rn(1, 1.5), rr() * TAU)); }
    colliders.push({ x, z, r: r + 0.08, lay: true });
  };
  const kind = layoutFor(d).kind, hard = Math.floor((d - 1) / LAYOUTS.length); // later rounds get busier
  if (kind === 'meadow') { some(rock, 5 + hard); some(bush, 3); some(tree, 1, 6, WORLD_R - 3); some((x, z) => solid('hay', x, z, 0.48, 1.1), 2, 5); }
  if (kind === 'pond') { const p = spotL(2.5, 7, 2.6); if (p) pond(p[0], p[1], 2.3); some(rock, 3 + hard); some(bush, 2); }
  if (kind === 'ponds') { for (let i = 0; i < 2; i++) { const p = spotL(3, WORLD_R - 3.5, 2.1); if (p) pond(p[0], p[1], rn(1.5, 1.9)); } some(rock, 2 + hard); some(tree, 1, 6, WORLD_R - 3); }
  if (kind === 'hedge') { // a long hedge across the field with two gaps to drive the flock through
    const z0 = rn(0.8, 3.2), g1 = rn(-7.5, -2.5), g2 = rn(2.5, 7.5), gw = 1.5 - Math.min(0.4, hard * 0.15);
    for (let x = -11.5; x <= 11.5; x += 0.9) if (Math.abs(x - g1) > gw && Math.abs(x - g2) > gw) solid('hedge', x, z0 + Math.sin(x * 0.35) * 0.6, 0.5, rn(1, 1.15), false, true);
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
    for (const x of [-6.5, -2.2, 2.2, 6.5]) for (const z of [0.5, 4.2, 7.9]) if (rr() > 0.22) solid('apple_tree', x + rn(-0.6, 0.6), z + rn(-0.6, 0.6), 0.34, rn(1.05, 1.25));
    some((x, z) => solid('hay', x, z, 0.48, 1.1), 1 + hard, 4);
  }
  for (let c = 0; c < 22; c++) { // flowers and tufts, wherever they fit
    const p = spotL(2, WORLD_R - 0.8, 0.2);
    if (!p) continue;
    const k = ['flowers_yellow', 'flowers_white', 'flowers_pink', 'grass_lime', 'grass_tuft', 'mushroom', 'flower_group', 'grass_lime', 'shelf_mushroom'][c % 9];
    const n = k === 'shelf_mushroom' ? 1 : k === 'mushroom' ? 2 + ((rr() * 3) | 0) : 2 + ((rr() * 3) | 0);
    for (let i = 0; i < n; i++) add(k, M4(p[0] + rn(-0.9, 0.9), p[1] + rn(-0.9, 0.9), rn(1.1, 1.6), rr() * TAU));
  }
  const SW = { grass_lime: 0.12, grass_tuft: 0.14, flowers_yellow: 0.35, flowers_pink: 0.35, flowers_white: 0.35, flower_group: 0.3 };
  const OLW = { tree_round: 0.022, tree_b: 0.022, tree_c: 0.022, birch: 0.02, bush: 0.022, bush_b: 0.022, rock_0: 0.02, rock_1: 0.02, rock_2: 0.02, hay: 0.02, mushroom: 0.012 };
  for (const k in L) placeInstanced(k, L[k], { sway: SW[k] || 0, cast: !LOWPLANT.has(k), outline: OLW[k] || 0 }, layGroup);
}
buildLayout(1);

/* ------------------------------------------------------------ animals: licensed rigged models (assets/glb), sized to the old ones */
// rig templates are measured once; every animal in the world is its own animated copy
const TPL = {};
function tpl(key, file, o) { return TPL[key] || (TPL[key] = rigTemplate(GLB[file], o)); }
const QUAD = { clips: { idle: 'Idle', walk: 'Walk', run: 'Gallop', eat: 'Eating' }, walkV: 0.9, runV: 2.6 };
const DOG_TPL = {
  husky: () => tpl('husky', 'husky', { ...QUAD, fit: 'h', size: 0.8, eye: 0.76 }),
  fox: () => tpl('fox', 'fox', { ...QUAD, fit: 'h', size: 0.72, eye: 0.74 }),
  wolfdog: () => tpl('wolfdog', 'wolf', { ...QUAD, fit: 'h', size: 0.82, eye: 0.74 }),
  shiba: () => tpl('shiba', 'shiba', { ...QUAD, fit: 'h', size: 0.74, eye: 0.72 }),
  // the corgi has no running clip: its walk, played faster
  corgi: () => tpl('corgi', 'corgi', { fit: 'h', size: 0.64, clips: { idle: 'idle', walk: 'walk' }, walkV: 0.8, runV: 2.4, runFromWalk: 1.8, eye: 0.5 }),
};
// every model's materials, redrawn with the game's shading; a breed may repaint some of them
function rigMats(paint = {}, detailK = 1, base = {}) {
  const cache = new Map();
  return (m) => {
    if (cache.has(m)) return cache.get(m);
    const c = m.clone();
    c.userData.cfg = { ...(base[m.name] || {}), ...(paint[m.name] || {}) };
    if (c.userData.cfg.detail === 6 || c.userData.cfg.detail === 3) c.userData.cfg.opk = detailK;
    const t = toon(c, 0);
    cache.set(m, t);
    return t;
  };
}
const EYES = { rough: 0.2 }, COAT = (color) => ({ color, detail: 6, rough: 0.9 });

/* ------------------------------------------------------------ dog */
const DOG_S = 1.85;
const dog = new THREE.Group();
scene.add(dog);
const P = { x: 0, z: 2, vx: 0, vz: 0, ang: Math.PI, step: 0, bark: 0, cd: 0, ax: 0, az: 0, dash: 0, dcd: 0, ddx: 0, ddz: 1 };

/* ------------------------------------------------------------ dog breeds */
// three breeds are their own models (shiba, husky, corgi); the other four repaint a close cousin:
// collie and dalmatian the husky, golden the fox, chocolate lab the wolf
const BREEDS = [
  { id: 'collie', name: '보더 콜리', model: 'husky', paint: { Material: COAT('#25211f'), 'Material.001': COAT('#f7f2ea'), 'Material.002': EYES }, band: '#e8463c', bark: 1, s: 1 },
  { id: 'golden', name: '골든 리트리버', model: 'fox', paint: { Main: COAT('#d49a4a'), Main_Light: COAT('#efd29a'), Grey: COAT('#c8893c'), Black: EYES }, band: '#2f7fd6', bark: 0.9, s: 1.12 },
  { id: 'shiba', name: '시바견', model: 'shiba', paint: { Main: COAT('#cf7a35'), Main_Light: COAT('#f6e6cc'), Eyes_Pupil: EYES }, band: '#2f9e57', bark: 1.1, s: 1 },
  { id: 'husky', name: '허스키', model: 'husky', paint: { Material: COAT('#5d6673'), 'Material.001': COAT('#f4f3f0'), 'Material.002': { color: '#3d9cff', rough: 0.2 } }, band: '#7a4cc2', bark: 0.85, s: 1.04 },
  { id: 'corgi', name: '웰시 코기', model: 'corgi', paint: { material: { detail: 6, rough: 0.85 } }, band: '#f2b632', bark: 1.2, s: 1 },
  { id: 'dalmatian', name: '달마시안', model: 'husky', spot: true, paint: { Material: COAT('#f5f2ec'), 'Material.001': COAT('#f5f2ec'), 'Material.002': EYES }, band: '#e8463c', bark: 0.95, s: 1.04 },
  { id: 'lab', name: '초코 래브라도', model: 'wolfdog', paint: { Main: COAT('#5b3a25'), Main_Light: COAT('#6c4630'), Eyes_Black: EYES }, band: '#f2efe6', bark: 0.82, s: 1.05 },
];
let breed = BREEDS[0];
try { breed = BREEDS.find((b) => b.id === localStorage.getItem('sheep-fence-dog')) || BREEDS[0]; } catch (e) { /* storage unavailable */ }
const BREED_MATS = new Map();
function breedMats(b) {
  if (!BREED_MATS.has(b.id)) BREED_MATS.set(b.id, rigMats(b.paint, DOG_TPL[b.model]().geoK));
  return BREED_MATS.get(b.id);
}
function makeDogRig(b, pup = false) {
  const T = DOG_TPL[b.model]();
  const r = new Rig(T, breedMats(b));
  r.b = b;
  return r;
}
// spots for the dalmatian follow the dog's own coat, whichever dog is drawn
const FUR_N = 0;
function setFurLayers() { /* the shell fur went with the old models */ }
let dogS = DOG_S * breed.s, dogLift = 0;
let dogRig = null;
function setBreed(b) {
  breed = b;
  if (dogRig) { dog.remove(dogRig.obj); dogRig.dispose(); }
  dogRig = makeDogRig(b);
  dog.add(dogRig.obj);
  DOG_SPOT.value = b.spot ? 1 : 0;
  dogS = DOG_S * b.s;
  try { localStorage.setItem('sheep-fence-dog', b.id); } catch (e) { /* storage unavailable */ }
  for (const p of PUPS) paintPup(p, b);
  setAcc(accId);
}

/* ------------------------------------------------------------ puppies: little ones of the same breed trot after the dog */
const PUP_N = 1, PUPS = [];
function paintPup(p, b) {
  if (p.rig) { p.o.remove(p.rig.obj); p.rig.dispose(); }
  p.rig = makeDogRig(b, true);
  p.o.add(p.rig.obj);
}
for (let i = 0; i < PUP_N; i++) {
  const o = new THREE.Group();
  scene.add(o);
  PUPS.push({ o, i, x: P.x + (i - 1) * 0.6, z: P.z + 1 + i * 0.5, vx: 0, vz: 0, ang: Math.PI, step: Math.random() * 6, hop: 0, hv: 0, y: 0,
    k: [0.62, 0.55, 0.58][i], wa: i * 2.1, rig: null });
}
function placePups() {
  pawPath.length = 0;
  PUPS.forEach((p, i) => { p.x = P.x - Math.sin(P.ang) * (1 + i * 0.7); p.z = P.z - Math.cos(P.ang) * (1 + i * 0.7); p.vx = p.vz = 0; p.ang = P.ang; });
}
let dogIdle = 0;
const pawPath = []; // the dog's recent footsteps, newest first
function alongPath(dist) {
  let x = P.x, z = P.z;
  for (const q of pawPath) {
    const l = Math.hypot(q.x - x, q.z - z);
    if (l >= dist) { const t = dist / l; return [x + (q.x - x) * t, z + (q.z - z) * t]; }
    dist -= l; x = q.x; z = q.z;
  }
  return [x - Math.sin(P.ang) * dist, z - Math.cos(P.ang) * dist];
}
function updPups(dt, ds) {
  dogIdle = ds < 0.5 ? dogIdle + dt : 0;
  if (!pawPath.length || Math.hypot(pawPath[0].x - P.x, pawPath[0].z - P.z) > 0.15) { pawPath.unshift({ x: P.x, z: P.z }); if (pawPath.length > 40) pawPath.pop(); }
  const play = dogIdle > 1.2; // the dog stands still: the pups mill around it
  for (const p of PUPS) {
    const L = p.i ? PUPS[p.i - 1] : P;
    let tx, tz;
    const away = p.i === 0 && pupJob.mode !== 'follow' && state === 'play';
    if (away) { // chasing the butterfly, then sitting where it landed
      tx = pupJob.mode === 'chase' ? pupJob.fx : pupJob.tx; tz = pupJob.mode === 'chase' ? pupJob.fz : pupJob.tz;
    } else if (play) {
      p.wa += dt * (0.5 + p.i * 0.15) * (p.i % 2 ? -1 : 1);
      const r = 1.35 + p.i * 0.28;
      tx = P.x + Math.cos(p.wa) * r; tz = P.z + Math.sin(p.wa) * r;
    } else [tx, tz] = alongPath(1.75 + p.i * 0.8); // in a little line, stepping where the dog stepped
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz) || 1;
    const want = d < 0.1 ? 0 : away ? Math.min(3.6, d * 3) : Math.min(8.5, d * (play ? 1.6 : 7));
    const k = Math.min(1, dt * 9);
    p.vx += (dx / d * want - p.vx) * k; p.vz += (dz / d * want - p.vz) * k;
    p.x += p.vx * dt; p.z += p.vz * dt;
    // keep clear of the dog, each other and the sheep
    const near = (o, m) => { const ex = p.x - o.x, ez = p.z - o.z, e = Math.hypot(ex, ez); if (e < m && e > 1e-4) { p.x = o.x + ex / e * m; p.z = o.z + ez / e * m; } };
    near(P, 0.85);
    for (const q of PUPS) if (q !== p) near(q, 0.42);
    for (const q of sheep) if (!q.home && !q.lost && Math.abs(q.x - p.x) < 0.6 && Math.abs(q.z - p.z) < 0.6) near(q, 0.5);
    pushOut(p, 0.16, WORLD_R - 0.2);
    fenceBlock(p, 0.2, false);
    if (!away && Math.hypot(p.x - P.x, p.z - P.z) > 7) { p.x = P.x - Math.sin(P.ang) * 0.9; p.z = P.z - Math.cos(P.ang) * 0.9; } // never lost behind a hedge
    // pose: short quick steps, a happy tail, a hop when mum barks
    const s = Math.hypot(p.vx, p.vz), run = Math.min(1, s / 3);
    if (s > 0.25) p.ang = angLerp(p.ang, Math.atan2(p.vx, p.vz), Math.min(1, dt * 10));
    else if (play) p.ang = angLerp(p.ang, Math.atan2(P.x - p.x, P.z - p.z), Math.min(1, dt * 3));
    p.step += s * dt * 5.2;
    p.hv -= 22 * dt; p.y = Math.max(0, p.y + p.hv * dt); if (p.y === 0) p.hv = 0;
    const sc = dogS * p.k;
    p.o.position.set(p.x, p.y, p.z);
    p.o.rotation.y = p.ang;
    p.o.scale.setScalar(sc);
    p.rig.update(dt, s, sc, { rate: 1.2 }); // little legs step quicker
    p.rig.look(Math.sin(now * 2.2 + p.i * 1.7) * 0.12 - (p.y > 0 ? 0.3 : 0), play ? Math.sin(now * 1.4 + p.i) * 0.35 : 0);
    p.rig.wag(Math.sin(now * 17 + p.i) * 0.6);
  }
}
function pupsYip() {
  PUPS.forEach((p, i) => setTimeout(() => {
    p.hv = 4.2 + Math.random();
    sfx(pick('bark1', 'bark2', 'bark3'), { vol: 0.28, rate: rnd(1.55, 1.8) * breed.bark, pan: panAt(p.x, p.z) });
    if (state !== 'play') return;
    for (const q of sheep) { // the little helper gives nearby sheep a nudge too
      if (q.home || q.lost || q.grabbed) continue;
      const ex = q.x - p.x, ez = q.z - p.z, e = Math.hypot(ex, ez);
      if (e < 1.9 && e > 1e-4) { const k = (1.9 - e) / 1.9; q.vx += ex / e * 2.6 * k; q.vz += ez / e * 2.6 * k; q.panic = Math.max(q.panic, 0.3 * k); }
    }
  }, 220 + i * 110 + Math.random() * 60));
}

/* ------------------------------------------------------------ puppy mission: it chases a butterfly off and waits to be fetched */
const FLY = new THREE.Group();
const flyRig = new Rig(tpl('butterfly', 'butterfly', { fit: 'w', size: 0.34, clips: { fly: 'Fly' } }), rigMats({}, 1, { Wing_Monarch: { side: THREE.DoubleSide, emissive: '#5a3000', ei: 0.25 } }));
FLY.add(flyRig.obj); FLY.visible = false;
flyRig.obj.traverse((m) => { if (m.isMesh) m.castShadow = false; });
scene.add(FLY);
const pupJob = { mode: 'follow', cd: 30, fx: 0, fz: 0, tx: 0, tz: 0, t: 0, whine: 0, flyT: 0 };
function pupMission(dt) {
  const p = PUPS[0], J = pupJob;
  if (!p) return;
  if (state !== 'play') { if (J.mode !== 'follow') { J.mode = 'follow'; FLY.visible = false; } return; }
  J.t += dt;
  if (J.mode === 'follow') {
    if (!tut && timeLeft > 25) J.cd -= dt;
    if (J.cd <= 0) { // a butterfly drifts past and off it goes
      const [x, z] = freeSpot(2.5, 0, WORLD_R - 1.8);
      if (Math.hypot(x - P.x, z - P.z) < 5.5) { J.cd = 2; return; }
      J.mode = 'chase'; J.tx = x; J.tz = z; J.t = 0; J.fx = p.x; J.fz = p.z; J.far = false;
      FLY.visible = true;
      popup(p.x, 1.2, p.z, '어, 나비다!', 'woof');
    }
  } else if (J.mode === 'chase') {
    const dx = J.tx - J.fx, dz = J.tz - J.fz, d = Math.hypot(dx, dz);
    if (d > 0.2) { J.fx += dx / d * Math.min(d, 3.4 * dt); J.fz += dz / d * Math.min(d, 3.4 * dt); }
    if (Math.hypot(p.x - J.tx, p.z - J.tz) < 0.5) { J.mode = 'lost'; J.whine = 0.5; }
  } else if (J.mode === 'lost') {
    J.fx = J.tx + Math.cos(J.t * 1.7) * 0.6; J.fz = J.tz + Math.sin(J.t * 2.3) * 0.5;
    J.whine -= dt;
    if (J.whine <= 0) {
      J.whine = 3.2;
      popup(p.x, 1.1, p.z, '낑낑', 'woof');
      sfx(pick('bark1', 'bark2', 'bark3'), { vol: 0.18, rate: 1.95 * breed.bark, pan: panAt(p.x, p.z) });
    }
  }
  const dd = Math.hypot(p.x - P.x, p.z - P.z);
  if (J.mode !== 'follow' && dd > 3) J.far = true;
  if (J.mode !== 'follow' && J.far && dd < 1.5) { // found!
    J.mode = 'follow'; J.cd = rnd(30, 48); J.flyT = 1.5;
    score += 15;
    popup(p.x, 1.3, p.z, '찾았다! +15', 'good');
    sfx('pant', { vol: 0.5 }); buzz([20, 30, 20]); p.hv = 5;
    for (let i = 0; i < 6; i++) puff(p.x, 0.7, p.z, rnd(-0.3, 0.3), rnd(0.8, 1.4), rnd(-0.3, 0.3), 1, C_HEART, 0.26, 1);
  }
  if (J.flyT > 0) { J.flyT -= dt; J.fx += dt * 2.5; if (J.flyT <= 0) FLY.visible = false; }
  if (FLY.visible) {
    FLY.position.set(J.fx, 0.75 + Math.sin(J.t * 5) * 0.18 + (J.flyT > 0 ? (1.5 - J.flyT) * 1.4 : 0), J.fz);
    FLY.rotation.y = J.t * 2;
    flyRig.update(dt, 0, 1, { fly: true, rate: 1.1 });
  }
}
function resetPupJob() { pupJob.mode = 'follow'; pupJob.cd = rnd(22, 34); pupJob.flyT = 0; FLY.visible = false; }

/* ------------------------------------------------------------ dress-up: things to wear, unlocked by stars */
const ACC = [
  { id: 'none', name: '없음', need: 0 },
  { id: 'hat', name: '밀짚모자', need: 3 },
  { id: 'bow', name: '리본', need: 6 },
  { id: 'shades', name: '선글라스', need: 10 },
  { id: 'crown', name: '왕관', need: 16 },
];
// things to wear are licensed models too, sized to the head they sit on and carried by its bone
const ACC_FIT = { // width as a share of the head's width; where: on top, at the side, or over the eyes
  hat: { w: 1.45, at: 'top', y: -0.12, z: -0.18, tilt: -0.12 },
  bow: { w: 0.62, at: 'side', y: -0.06, z: -0.12, tilt: 0.2 },
  shades: { w: 1.04, at: 'eyes', tilt: 0 },
  crown: { w: 0.56, at: 'top', y: -0.06, z: -0.12, tilt: -0.1 },
};
function accMesh(id, T) {
  const g = new THREE.Group(), f = ACC_FIT[id];
  if (!f) return g;
  const inner = new THREE.Group();
  for (const p of parts('acc_' + id)) { const m = new THREE.Mesh(p.geo, toon(p.mat, 0)); m.castShadow = true; inner.add(m); }
  g.add(inner);
  const hb = T.headBox, w = hb.max.x - hb.min.x, h = hb.max.y - hb.min.y, l = hb.max.z - hb.min.z, cx = (hb.min.x + hb.max.x) / 2;
  inner.scale.setScalar(Math.min(w, h * 0.85) * f.w); // wide-eared heads don't get a cartwheel of a hat
  if (f.at === 'top') g.position.set(cx, hb.max.y + f.y * h, hb.max.z - l * 0.5 + f.z * l);
  else if (f.at === 'side') { g.position.set(cx + w * 0.34, hb.max.y + f.y * h, hb.max.z - l * 0.5 + f.z * l); g.rotation.set(0.2, 0.3, -0.45); }
  else { g.position.set(cx, T.eyeY - h * 0.06, T.eyeZ - l * 0.04); inner.rotation.y = Math.PI; } // glasses: lenses at the eyes, arms back over the ears
  g.rotation.x += f.tilt;
  return g;
}
const ACC_ICON = {
  none: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="11" fill="none" stroke="#b8a77a" stroke-width="3"/><path d="M12 28L28 12" stroke="#b8a77a" stroke-width="3"/></svg>',
  hat: '<svg viewBox="0 0 40 40"><ellipse cx="20" cy="26" rx="17" ry="5" fill="#e8c46a"/><path d="M11 25c0-9 4-13 9-13s9 4 9 13z" fill="#e8c46a"/><rect x="11" y="20" width="18" height="4" fill="#e8463c"/></svg>',
  bow: '<svg viewBox="0 0 40 40"><path d="M20 20L6 11v18zM20 20l14-9v18z" fill="#ff6fa8"/><circle cx="20" cy="20" r="4.5" fill="#e0508a"/></svg>',
  shades: '<svg viewBox="0 0 40 40"><circle cx="12" cy="21" r="7" fill="#1d1a20"/><circle cx="28" cy="21" r="7" fill="#1d1a20"/><path d="M18 20h4M4 18l3 1M36 18l-3 1" stroke="#1d1a20" stroke-width="2.4"/></svg>',
  crown: '<svg viewBox="0 0 40 40"><path d="M7 29l-1-15 8 7 6-11 6 11 8-7-1 15z" fill="#ffc93c" stroke="#d99b14" stroke-width="1.5"/><circle cx="20" cy="24" r="2.5" fill="#e8463c"/></svg>',
};
function buildAccRow() {
  const row = $('accRow'), have = totalStars();
  row.innerHTML = '';
  const cur = ACC.find((a) => a.id === accId);
  if (!cur || cur.need > have) accId = 'none';
  setAcc(accId);
  for (const a of ACC) {
    const el = document.createElement('button'), locked = a.need > have;
    el.className = 'accb' + (a.id === accId ? ' on' : '') + (locked ? ' locked' : '');
    el.innerHTML = ACC_ICON[a.id] + `<span>${locked ? '★' + a.need : a.name}</span>`;
    el.setAttribute('aria-label', locked ? `${a.name}: 별 ${a.need}개가 필요해요` : a.name);
    el.onclick = () => {
      if (locked) { $('accNote').textContent = `${a.name}는 별 ${a.need}개를 모으면 열려요 (지금 ${have}개)`; return; }
      setAcc(a.id); $('accNote').textContent = '';
      for (const c of row.children) c.classList.toggle('on', c === el);
      initAudio(); P.bark = 1; barkSnd();
    };
    row.appendChild(el);
  }
}
const totalStars = () => Object.values(stars).reduce((a, b) => a + (+b || 0), 0);
let accId = 'none';
try { accId = localStorage.getItem('sheep-fence-acc') || 'none'; } catch (e) { /* storage unavailable */ }
function setAcc(id) {
  accId = id;
  for (const r of [dogRig, ...PUPS.map((q) => q.rig)]) {
    if (!r) continue;
    if (r.acc) { r.acc.parent.remove(r.acc); r.acc = null; }
    if (id !== 'none') r.acc = r.wear(accMesh(id, r.T));
  }
  try { localStorage.setItem('sheep-fence-acc', id); } catch (e) { /* storage unavailable */ }
}
setBreed(breed);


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
const C_WOOL = [1, 1, 0.97, 0.95], C_DUST = [0.93, 0.88, 0.74, 0.55], C_HEART = [1, 0.42, 0.62, 1], C_GOLD = [1, 0.85, 0.3, 1], C_LEAF = [0.55, 0.85, 0.3, 1], C_SNOW = [0.95, 0.97, 1, 0.7];

/* ------------------------------------------------------------ fence (dynamic instances) */
const MAXP = 520, MAXR = 1040, MAXD = 70;
const onePart = (ps) => ps.length < 2 ? ps[0] : { ...ps[0], geo: mergeGeometries(ps.map((p) => { const g = p.geo.clone(); g.clearGroups(); return g; })) };
const postPart = onePart(parts('fence_post')), railPart = onePart(parts('fence_rail'));
function dynIM(part, max, th) {
  const im = new THREE.InstancedMesh(part.geo, toon(part.mat), max);
  im.count = 0; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false;
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const ol = new THREE.InstancedMesh(part.geo, outlineMat(th), max);
  ol.instanceMatrix = im.instanceMatrix; ol.count = 0; ol.frustumCulled = false; ol.visible = OUTLINE;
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
// a light film grade after tone mapping: a touch of contrast, richer greens and blues, warm sun, soft vignette
const GradeShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: `varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
    void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;
      float l=dot(c,vec3(.299,.587,.114));
      c=mix(vec3(l),c,1.06);
      c=mix(c,c*c*(3.-2.*c),.22);
      c*=mix(vec3(.97,1.,1.04),vec3(1.04,1.01,.95),smoothstep(.2,.8,l));
      vec2 q=vUv-.5;c*=mix(1.,.8,smoothstep(.35,.95,length(q*vec2(1.,1.2))));
      gl_FragColor=vec4(clamp(c,0.,1.),1.);}`,
};
const composer = new EffectComposer(renderer);
composer.renderTarget1.samples = 4; composer.renderTarget2.samples = 4;
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.55, 0.95);
composer.addPass(bloom);
composer.addPass(new OutputPass());
composer.addPass(new ShaderPass(GradeShader));

let W = 1, H = 1, camDist = 24, distWide = 24, distNear = 18, distTop = 40, dbgDist = 0;
const VIEWS = ['top', 'wide', 'near', 'chase'], VIEW_LABEL = { top: '위에서', wide: '멀리', near: '가까이', chase: '뒤에서' };
let view = 'top', camYaw = 0, camFov = 30, camOverride = null;
try { const v = localStorage.getItem('sheep-fence-view2'); if (VIEWS.includes(v)) view = v; } catch (e) { /* storage unavailable */ }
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
  distTop = Math.max(17 / (2 * tan30), 15 / (2 * tan30 * camera.aspect)); // top view: about half the field across
  camDist = distWide;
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
// one sheep model for all four: the black one is tinted dark, the golden one gilded and glowing
const SHEEP_T = tpl('sheep', 'sheep', { fit: 'h', size: 0.72, clips: { idle: 'Idle', walk: 'Walk', run: 'Run', eat: 'Idle_Eating' }, walkV: 0.7, runV: 1.8 });
const WOOL = { detail: 3, rough: 0.95 };
const SHEEP_MATS = {
  white: rigMats({ AtlasMaterial: WOOL }, SHEEP_T.geoK),
  black: rigMats({ AtlasMaterial: { ...WOOL, grade: [0.35, 0.3, 0.28, 0.3] } }, SHEEP_T.geoK),
  gold: rigMats({ AtlasMaterial: { ...WOOL, grade: [0, 1.55, 1.2, 0.42], emissive: '#7a5200', ei: 0.45, rough: 0.55 } }, SHEEP_T.geoK),
};
const WOLF_T = tpl('wolf', 'wolf', { ...QUAD, fit: 'h', size: 0.92, walkV: 0.9, runV: 2.2 });
const WOLF_MATS = rigMats({ Main: { color: '#77787c', detail: 3 }, Main_Light: { color: '#c9c6bf', detail: 3 }, Eyes_Black: { color: '#e8b828', emissive: '#6a4a00', ei: 0.6, rough: 0.2 } }, WOLF_T.geoK);
function spawnSheep(kind, at) {
  const K = KINDS[kind];
  const [x, z] = at || freeSpot(6, WORLD_R - 1.6, WORLD_R - 0.8);
  const rig = new Rig(SHEEP_T, SHEEP_MATS[kind] || SHEEP_MATS.white), obj = new THREE.Group();
  obj.add(rig.obj); scene.add(obj);
  const s = { kind, x, z, vx: 0, vz: 0, ang: Math.random() * TAU, t: Math.random() * 10, born: 0, y: 0, mode: at ? 'graze' : 'walk', mt: rnd(1, 3),
    wa: Math.atan2(-z, -x), step: 0, hd: 0, panic: 0, hop: 0, grabbed: null, lost: false, gone: false, home: false, side: Math.random() < 0.5 ? -1 : 1, ttl: kind === 'gold' ? 25 : 0,
    obj, rig };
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
  const rig = new Rig(WOLF_T, WOLF_MATS), obj = new THREE.Group();
  obj.add(rig.obj); scene.add(obj);
  const w = { x, z, vx: 0, vz: 0, ang: a + Math.PI, t: 0, born: 0, state: 'hunt', st: 0, step: 0, prey: null, wa: rnd(0, TAU), gone: false, obj, rig };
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
let sfxOn = true, vibOn = true;
try { sfxOn = localStorage.getItem('sheep-fence-sfx') !== '0'; vibOn = localStorage.getItem('sheep-fence-vib') !== '0'; } catch (e) { /* storage unavailable */ }
function sfx(name, { vol = 1, rate = 1, pan = 0, delay = 0 } = {}) {
  if (!AC || !SFX[name] || !sfxOn) return;
  const src = AC.createBufferSource(), g = AC.createGain(), p = AC.createStereoPanner();
  src.buffer = SFX[name]; src.playbackRate.value = rate; g.gain.value = vol; p.pan.value = Math.max(-1, Math.min(1, pan));
  src.connect(g).connect(p).connect(master);
  src.start(AC.currentTime + delay);
}
const pick = (...a) => a[(Math.random() * a.length) | 0];
// left/right on screen for a point in the world
const panAt = (x, z) => Math.max(-0.85, Math.min(0.85, ((x - P.x) * Math.cos(camYaw) - (z - P.z) * Math.sin(camYaw)) / 8));
const barkSnd = () => sfx(pick('bark1', 'bark2', 'bark3'), { vol: 0.9, rate: rnd(0.97, 1.05) * breed.bark });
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
  barkSnd(); buzz(15); pupsYip();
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

/* ------------------------------------------------------------ dash: a quick lunge that knocks a wolf off the ranch */
const DASH_CD = 4, DASH_T = 0.42, DASH_V = 11;
function dash() {
  if (state !== 'play' || P.dcd > 0 || P.dash > 0) return;
  let tgt = null, bd = 7.5;
  for (const w of wolves) {
    if (w.state === 'leave' || w.born < 1) continue;
    const d = Math.hypot(w.x - P.x, w.z - P.z);
    if (d < bd) { bd = d; tgt = w; }
  }
  let dx = Math.sin(P.ang), dz = Math.cos(P.ang);
  if (tgt) { dx = (tgt.x - P.x) / (bd || 1); dz = (tgt.z - P.z) / (bd || 1); } // locks onto the nearest wolf in reach
  P.dash = tgt ? Math.min(DASH_T * 1.6, bd / DASH_V + 0.12) : DASH_T; P.dcd = DASH_CD; P.ddx = dx; P.ddz = dz; P.ang = Math.atan2(dx, dz);
  sfx('growl', { vol: 0.75, rate: 1.1 * breed.bark }); sfx(pick('bark1', 'bark2', 'bark3'), { vol: 0.9, rate: 0.85 * breed.bark, delay: 0.12 }); buzz(30);
  popup(P.x, 1.6, P.z, '돌진!', 'woof');
}
function dashHit(w) {
  if (dropPrey(w)) rescue(w);
  w.state = 'leave'; w.tumble = 0.7; w.vx = P.ddx * 9; w.vz = P.ddz * 9;
  score += 30; stats.expelled++;
  popup(w.x, 1.6, w.z, '깨갱! +30', 'good');
  yelp(); buzz([40, 20, 60]);
  ringFx(w.x, w.z, '#ffe27a', 1.8, 0.35);
  for (let i = 0; i < 12; i++) puff(w.x, 0.4, w.z, rnd(-1.4, 1.4), rnd(0.6, 1.6), rnd(-1.4, 1.4), rnd(0.5, 0.8), C_DUST, rnd(0.25, 0.42), 0, 1);
  P.dash = 0; P.vx *= -0.25; P.vz *= -0.25; // bounces off
  if (tut === 5) setTut(0);
}

/* ------------------------------------------------------------ field items: bone, bell, scarecrow */
const ITEM_MAT = { bone: new THREE.MeshStandardMaterial({ color: '#f6efe0', roughness: 0.6 }), gold: new THREE.MeshStandardMaterial({ color: '#f2c14e', roughness: 0.3, metalness: 0.6 }),
  red: new THREE.MeshStandardMaterial({ color: '#e8463c', roughness: 0.6 }), wood: new THREE.MeshStandardMaterial({ color: '#8a5a32', roughness: 0.9 }),
  straw: new THREE.MeshStandardMaterial({ color: '#e3c062', roughness: 0.95 }), shirt: new THREE.MeshStandardMaterial({ color: '#3f7fd0', roughness: 0.85 }),
  sack: new THREE.MeshStandardMaterial({ color: '#e7d2a2', roughness: 0.95 }), glow: new THREE.MeshBasicMaterial({ color: '#ffe46b', transparent: true, opacity: 0.5, depthWrite: false }) };
function itemMesh(kind) {
  const g = new THREE.Group(), add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  for (const p of parts(kind === 'bell' ? 'cowbell' : kind)) { // licensed models: bone, cowbell, scarecrow
    const m = add(p.geo, toon(p.mat, 0));
    if (kind === 'bone') { m.rotation.x = -0.35; m.position.y = 0.12; }
  }
  const glow = new THREE.Mesh(new THREE.CircleGeometry(kind === 'scarecrow' ? 0.55 : 0.75, 24).rotateX(-Math.PI / 2), ITEM_MAT.glow);
  glow.userData.glow = true; g.add(glow);
  scene.add(g);
  return g;
}
let items = [], itemCd = 10, boost = 0, lure = null, scarecrows = [];
function spawnItem() {
  const kinds = ['bone', 'bell'].concat(day >= 2 && wolves.length ? ['scarecrow', 'scarecrow'] : day >= 2 ? ['scarecrow'] : []);
  const kind = pick(...kinds);
  const [x, z] = freeSpot(2.2, 2, WORLD_R - 1.6);
  const obj = itemMesh(kind);
  obj.position.set(x, 0, z);
  if (kind === 'scarecrow') obj.scale.setScalar(0.6);
  items.push({ kind, x, z, t: 0, obj });
  sfx('sparkle', { vol: 0.35, pan: panAt(x, z) });
}
function takeItem(it) {
  it.gone = true; scene.remove(it.obj);
  for (let i = 0; i < 10; i++) puff(it.x, 0.5, it.z, rnd(-0.8, 0.8), rnd(0.6, 1.4), rnd(-0.8, 0.8), rnd(0.5, 0.8), C_GOLD, rnd(0.08, 0.14));
  buzz(20);
  if (it.kind === 'bone') {
    boost = 6; popup(P.x, 1.6, P.z, '뼈다귀! 빨라져요', 'good'); sfx('pant', { vol: 0.5 }); sfx('sparkle', { vol: 0.4 });
  } else if (it.kind === 'bell') {
    lure = { x: P.x, z: P.z, t: 4 };
    popup(P.x, 1.6, P.z, '딸랑! 양들이 모여요', 'good');
    for (let i = 0; i < 3; i++) sfx('cowbell', { vol: 0.5, rate: 1.25 + i * 0.1, delay: i * 0.18 });
    ringFx(P.x, P.z, '#ffe27a', 7, 0.8);
  } else {
    const o = itemMesh('scarecrow'); o.children[o.children.length - 1].visible = false;
    o.position.set(it.x, 0, it.z); o.scale.setScalar(0.01);
    scarecrows.push({ x: it.x, z: it.z, t: 15, obj: o, born: 0 });
    popup(it.x, 1.8, it.z, '허수아비! 늑대가 못 와요', 'good'); sfx('knock', { vol: 0.6 }); sfx('gate', { vol: 0.35 });
  }
}
function updItems(dt) {
  if (state !== 'play') return;
  itemCd -= dt;
  if (itemCd <= 0 && items.length < 2 && !tut) { spawnItem(); itemCd = rnd(13, 19); }
  for (const it of items) {
    it.t += dt;
    const base = it.kind === 'scarecrow' ? 0 : 0.6;
    it.obj.position.y = base + Math.sin(it.t * 3) * 0.07;
    it.obj.rotation.y = it.kind === 'scarecrow' ? Math.sin(it.t * 2) * 0.3 : it.t * 1.6;
    const gl = it.obj.children[it.obj.children.length - 1];
    gl.position.y = -it.obj.position.y + 0.03; gl.material.opacity = 0.45 + Math.sin(it.t * 5) * 0.2;
    if (Math.random() < dt * 4) puff(it.x + rnd(-0.4, 0.4), rnd(0.4, 1.1), it.z + rnd(-0.4, 0.4), 0, rnd(0.3, 0.6), 0, 0.7, C_GOLD, rnd(0.07, 0.12));
    it.obj.visible = it.t < 13 || Math.sin(it.t * 18) > -0.2; // blinks before it fades away
    if (it.t > 16) { it.gone = true; scene.remove(it.obj); continue; }
    if (Math.hypot(it.x - P.x, it.z - P.z) < 1.1) takeItem(it);
  }
  items = items.filter((it) => !it.gone);
  boost = Math.max(0, boost - dt);
  if (boost > 0 && Math.random() < dt * 14) puff(P.x + rnd(-0.3, 0.3), rnd(0.3, 0.8), P.z + rnd(-0.3, 0.3), 0, rnd(0.2, 0.5), 0, 0.5, C_GOLD, rnd(0.06, 0.1));
  if (lure) { lure.t -= dt; if (Math.random() < dt * 6) ringFx(lure.x, lure.z, '#fff3b0', 2.5, 0.6); if (lure.t <= 0) lure = null; }
  for (const c of scarecrows) {
    c.t -= dt; c.born = Math.min(1, c.born + dt * 2.5);
    const k = c.t < 1 ? Math.max(0.01, c.t) : backOut(c.born);
    c.obj.scale.setScalar(k); c.obj.rotation.y = Math.sin(now * 1.5 + c.x) * 0.12;
    if (c.t <= 0) { scene.remove(c.obj); c.gone = true; }
  }
  scarecrows = scarecrows.filter((c) => !c.gone);
}
function clearItems() {
  for (const it of items) scene.remove(it.obj);
  for (const c of scarecrows) scene.remove(c.obj);
  items = []; scarecrows = []; lure = null; boost = 0; itemCd = rnd(9, 13);
}

/* ------------------------------------------------------------ weather: sunny, rain, fog, starry night */
const WEATHER = {
  sun: { name: '맑음', fog: '#acd2ec', sky: '#2a78d6', sunC: '#fff2d8', sunI: 3.7, hemi: 1.9, env: 0.6, fogK: 1, exp: 1, rain: 0, night: 0, slow: 1 },
  rain: { name: '비 오는 날', fog: '#8d9fad', sky: '#4f6275', sunC: '#d0dce6', sunI: 1.1, hemi: 1.25, env: 0.38, fogK: 1.7, exp: 0.88, rain: 1, night: 0, slow: 0.82 },
  fog: { name: '안개 낀 날', fog: '#d3dde3', sky: '#a9bfcf', sunC: '#f4f0e6', sunI: 2.2, hemi: 1.9, env: 0.55, fogK: 3, exp: 1, rain: 0.35, night: 0, slow: 1 },
  snow: { name: '눈 오는 날', fog: '#dce6ee', sky: '#9db2c6', sunC: '#f2f6ff', sunI: 2.0, hemi: 1.7, env: 0.55, fogK: 1.6, exp: 0.94, rain: 0.55, night: 0, slow: 0.88, slip: 0.4, snow: 1 },
  night: { name: '별빛 밤', fog: '#1b2840', sky: '#081226', sunC: '#a9bdff', sunI: 1.25, hemi: 0.75, env: 0.18, fogK: 1.3, exp: 0.95, rain: 0, night: 1, slow: 1 },
};
const weatherFor = (d) => (d < 3 ? 'sun' : ['rain', 'snow', 'fog', 'night', 'sun', 'rain', 'snow', 'night', 'fog', 'sun'][(d - 3) % 10]);
let weather = 'sun', WX = WEATHER.sun;
const SUN_C = new THREE.Color(), EVE_C = new THREE.Color('#ffb36b');
const lantern = new THREE.PointLight('#ffc477', 0, 8, 1.6); // always in the scene so lights never change count (no shader rebuilds)
scene.add(lantern);
const RAIN_N = 1500, rainPos = new Float32Array(RAIN_N * 6);
const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3).setUsage(THREE.DynamicDrawUsage));
const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: '#e6f0fa', transparent: true, opacity: 0.8, depthWrite: false, fog: false }));
rain.frustumCulled = false; rain.visible = false; scene.add(rain);
for (let i = 0; i < RAIN_N; i++) { rainPos[i * 6] = rnd(-16, 16); rainPos[i * 6 + 1] = rnd(0, 16); rainPos[i * 6 + 2] = rnd(-16, 16); }
// snowflakes: soft dots drifting down and sideways
const SNOW_N = 1400, snowPos = new Float32Array(SNOW_N * 3), snowPh = new Float32Array(SNOW_N);
const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3).setUsage(THREE.DynamicDrawUsage));
const flakeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); const g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.85)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
const snowFx = new THREE.Points(snowGeo, new THREE.PointsMaterial({ map: flakeTex, color: '#ffffff', size: 0.16, sizeAttenuation: true, transparent: true, opacity: 0.95, depthWrite: false, fog: false }));
snowFx.frustumCulled = false; snowFx.visible = false; scene.add(snowFx);
for (let i = 0; i < SNOW_N; i++) { snowPos[i * 3] = rnd(-16, 16); snowPos[i * 3 + 1] = rnd(0, 14); snowPos[i * 3 + 2] = rnd(-16, 16); snowPh[i] = rnd(0, TAU); }
// soft fog banks drifting across the field
const bankTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const banks = [];
for (let i = 0; i < 16; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: bankTex, color: '#eef3f5', transparent: true, opacity: 0, depthWrite: false }));
  sp.userData = { a: rnd(0, TAU), r: rnd(1, WORLD_R - 1), w: rnd(-0.05, 0.05) || 0.03, y: rnd(0.4, 1.4) };
  sp.scale.set(rnd(5, 8), rnd(2.4, 3.6), 1); sp.visible = false; scene.add(sp); banks.push(sp);
}
function setWeather(id) {
  weather = id; WX = WEATHER[id];
  FOG.set(WX.fog); SKY_TOP.set(WX.sky); scene.fog.color.copy(FOG);
  SUN_C.set(WX.sunC); sun.color.copy(SUN_C); sun.intensity = WX.sunI; hemi.intensity = WX.hemi;
  scene.environmentIntensity = WX.env; renderer.toneMappingExposure = WX.exp;
  U.uNight.value = WX.night; U.uRain.value = WX.rain; U.uSnow.value = WX.snow || 0;
  rain.visible = id === 'rain';
  snowFx.visible = id === 'snow';
  for (const b of banks) b.visible = id === 'fog';
  lantern.intensity = id === 'night' ? 9 : 0;
}
function updWeather(dt, sk) {
  // evening light on top of the day's weather
  sun.color.copy(SUN_C).lerp(EVE_C, sk * (1 - WX.night) * (1 - WX.rain * 0.7));
  hemi.intensity = WX.hemi - sk * 0.45 * (1 - WX.night);
  if (WX.night) {
    lantern.position.set(P.x, 1.6, P.z);
    if (Math.random() < dt * 5) puff(P.x + rnd(-9, 9), rnd(0.3, 1.4), P.z + rnd(-9, 9), rnd(-0.2, 0.2), rnd(-0.1, 0.2), rnd(-0.2, 0.2), rnd(1.5, 2.6), [1, 0.93, 0.45, 1], rnd(0.06, 0.1));
  }
  if (rain.visible) {
    const cx = P.x, cz = P.z;
    for (let i = 0; i < RAIN_N; i++) {
      const o = i * 6;
      let y = rainPos[o + 1] - dt * 17;
      if (y < 0) { y += 16; rainPos[o] = cx + rnd(-16, 16); rainPos[o + 2] = cz + rnd(-16, 16); if (Math.random() < 0.12) puff(rainPos[o], 0.05, rainPos[o + 2], 0, 0.5, 0, 0.3, [0.9, 0.95, 1, 0.75], 0.16, 0, 1.5); }
      rainPos[o + 1] = y; rainPos[o + 3] = rainPos[o] + 0.04; rainPos[o + 4] = y + 0.8; rainPos[o + 5] = rainPos[o + 2] + 0.02;
    }
    rainGeo.attributes.position.needsUpdate = true;
  }
  if (snowFx.visible) {
    const cx = P.x, cz = P.z;
    for (let i = 0; i < SNOW_N; i++) {
      const o = i * 3, ph = snowPh[i] += dt * 1.3;
      let y = snowPos[o + 1] - dt * (1.1 + (i % 5) * 0.12);
      snowPos[o] += Math.sin(ph) * dt * 0.5 + dt * 0.25; snowPos[o + 2] += Math.cos(ph * 0.7) * dt * 0.35;
      if (y < 0 || Math.abs(snowPos[o] - cx) > 17 || Math.abs(snowPos[o + 2] - cz) > 17) { y = y < 0 ? y + 14 : rnd(0, 14); snowPos[o] = cx + rnd(-16, 16); snowPos[o + 2] = cz + rnd(-16, 16); }
      snowPos[o + 1] = y;
    }
    snowGeo.attributes.position.needsUpdate = true;
  }
  if (banks[0].visible) for (const b of banks) {
    const u = b.userData; u.a += u.w * dt;
    b.position.set(Math.cos(u.a) * u.r, u.y, Math.sin(u.a) * u.r);
    b.material.opacity += (0.5 - b.material.opacity) * Math.min(1, dt);
  }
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
  if (P.dash > 0 && state === 'play') {
    P.dash -= dt; P.vx = P.ddx * DASH_V; P.vz = P.ddz * DASH_V;
    for (const w of wolves) if (w.state !== 'leave' && w.born >= 1 && Math.hypot(w.x - P.x, w.z - P.z) < 1.15) { dashHit(w); break; }
    for (const q of sheep) { // a lunge through the flock scatters it
      if (q.home || q.lost || q.grabbed) continue;
      const ex = q.x - P.x, ez = q.z - P.z, e = Math.hypot(ex, ez);
      if (e < 1.3 && e > 1e-4) { q.vx += ex / e * 4; q.vz += ez / e * 4; q.panic = Math.max(q.panic, 1); }
    }
  } else {
    P.dash = 0;
    const MAXS = 5.3 * (boost > 0 ? 1.45 : 1), kv = Math.min(1, dt * (ax || az ? 7 : 9) * (WX.slip || 1));
    P.vx += (ax * MAXS - P.vx) * kv; P.vz += (az * MAXS - P.vz) * kv;
  }
  P.dcd = Math.max(0, P.dcd - dt);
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
  dog.position.set(P.x, 0, P.z);
  dog.rotation.y = P.ang;
  dog.rotation.x = 0;
  dog.scale.set(dogS * (1 + b * 0.06), dogS * (1 - b * 0.08), dogS * (1 + b * 0.04));
  dogRig.update(dt, P.dash > 0 ? Math.max(s, 9) : s, dogS);
  let nod = -0.45 * Math.sin(Math.min(1, b * 1.4) * Math.PI) + (state === 'title' ? Math.sin(now * 1.3) * 0.05 : 0); // a bark lifts the nose
  if (state === 'play' && s > 0.3 && s < 2.6) { nod += 0.3; dog.scale.y *= 0.92; } // creeping low, like a real herding dog
  if (P.dash > 0) { dog.scale.z *= 1.12; dog.scale.y *= 0.9; nod += 0.35; }
  dogRig.look(nod, state === 'play' ? 0 : Math.sin(now * 0.8) * 0.3);
  dogRig.wag(Math.sin(now * (run > 0.2 ? 10 : 15)) * (0.55 - run * 0.25));
  // dust
  if (run > 0.5 && Math.random() < dt * 16) puff(P.x - Math.sin(P.ang) * 0.4 + rnd(-0.15, 0.15), 0.08, P.z - Math.cos(P.ang) * 0.4 + rnd(-0.15, 0.15), rnd(-0.2, 0.2), rnd(0.2, 0.5), rnd(-0.2, 0.2), rnd(0.4, 0.7), WX.snow ? C_SNOW : C_DUST, rnd(0.18, 0.28), 0, 1.4);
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
    s.rig.update(dt, 2.6 * K.s, K.s, { rate: 1.4 }); // legs kicking
    s.rig.look(-0.35, 0);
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
  if (lure && live && !s.home) { // the bell calls nearby sheep together
    const lx = lure.x - s.x, lz = lure.z - s.z, ld = Math.hypot(lx, lz);
    if (ld < 8 && ld > 0.9) { tx += lx / ld * K.sp * 0.95; tz += lz / ld * K.sp * 0.95; if (fear < 0.3) { s.mode = 'walk'; s.mt = Math.max(s.mt, 0.4); } }
  }
  tx += sx * 4; tz += sz * 4;
  const tl = Math.hypot(tx, tz), mx = K.sp * (s.panic > 0 ? 1.25 : cap) * (s.home ? 1 : WX.slow);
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
  const run = Math.min(1, v / 1.4);
  s.rig.update(dt, v, K.s, { eat: s.mode === 'graze' && v < 0.3 }); // grazing: head down, nibbling
  s.rig.look(-0.12 * run, 0);
  s.y = 0;
  if (s.hop > 0) { // happy hops on getting home
    s.hop -= dt;
    s.y += Math.abs(Math.sin(s.hop * 11)) * 0.22 * sc;
    if (Math.random() < dt * 4) puff(s.x, 0.9 * sc, s.z, rnd(-0.2, 0.2), rnd(0.8, 1.3), 0, 0.9, C_HEART, 0.26, 1);
  }
  s.obj.position.set(s.x, s.y, s.z);
  s.obj.rotation.y = s.ang;
  s.obj.rotation.z = 0;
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
  for (const c of scarecrows) { // a scarecrow keeps wolves at bay
    if (w.state === 'leave' || c.born < 0.5) continue;
    const ex = w.x - c.x, ez = w.z - c.z, e = Math.hypot(ex, ez) || 1;
    if (e < 4.2) {
      if (w.state === 'drag' && e < 3.2) { if (dropPrey(w)) rescue(w); w.state = 'flee'; w.st = 1.5; }
      const kk = (4.2 - e) / 4.2 * 2.2; tx = tx * (1 - Math.min(1, kk)) + ex / e * kk; tz = tz * (1 - Math.min(1, kk)) + ez / e * kk; spd = Math.max(spd, 3);
    }
  }
  const k = Math.min(1, dt * 3);
  w.vx += (tx * spd - w.vx) * k; w.vz += (tz * spd - w.vz) * k;
  w.x += w.vx * dt; w.z += w.vz * dt;
  if (w.state !== 'leave') { pushOut(w, 0.35, WORLD_R - 0.3); fenceBlock(w, 0.42, false); }
  else if (Math.hypot(w.x, w.z) < WORLD_R) fenceBlock(w, 0.42, false);
  if (w.born >= 1 && (w.state === 'hunt' || w.state === 'drag')) {
    if (Math.hypot(dPx, dPz) < 0.9) { // the dog body-checks it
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
  const scared = w.state === 'flee' || w.state === 'leave';
  w.rig.update(dt, w.state === 'drag' ? Math.max(v, 1.2) : v, 1.7);
  w.rig.look(w.state === 'drag' ? 0.4 : w.state === 'hunt' ? 0.22 + Math.sin(w.t * 2) * 0.05 : -0.1, 0);
  w.rig.wag(Math.sin(w.t * (scared ? 14 : 3)) * (scared ? 0.2 : 0.3));
  w.tumble = Math.max(0, (w.tumble || 0) - dt);
  w.obj.position.set(w.x, Math.sin(w.tumble / 0.7 * Math.PI) * 0.5, w.z);
  w.obj.rotation.y = w.ang;
  w.obj.rotation.z = w.tumble > 0 ? Math.sin(w.tumble * 22) * 0.7 * w.tumble : 0;
  w.obj.scale.setScalar(1.7 * (w.born < 1 ? backOut(w.born) : 1));
  if (w.born < 1 && Math.random() < dt * 20) puff(w.x + rnd(-0.4, 0.4), 0.2, w.z + rnd(-0.4, 0.4), 0, rnd(0.3, 0.8), 0, 0.6, [0.6, 0.62, 0.68, 0.6], 0.35, 0, 1);
}

const SUN_DAY = new THREE.Color('#fff2d8'), SUN_EVE = new THREE.Color('#ffb36b');
const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.6, 18).rotateX(Math.PI), new THREE.MeshStandardMaterial({ color: '#ffd23f', roughness: 0.4, emissive: '#7a5a00', emissiveIntensity: 0.6 }));
if (OUTLINE) arrow.add(new THREE.Mesh(arrow.geometry, outlineMat(0.03)));
arrow.visible = false;
scene.add(arrow);

function update(dt) {
  now += dt; U.uTime.value = now;
  if (state === 'play') {
    const paused = tut === 1 || tut === 2; // the clock waits while the first lesson runs
    if (!paused) { timeLeft -= dt; elapsed += dt; }
    tutT += dt;
    const want = day < 2 ? 0 : Math.min(4, (elapsed > 8) + (day >= 3 && elapsed > 28) + (day >= 5 && elapsed > 45) + (day >= 7 && elapsed > 20) + (WX.night && elapsed > 18 ? 1 : 0));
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
    updWeather(dt, sk);
    const field = sheep.filter((q) => q.kind !== 'gold' && !q.lost && !q.home).length;
    if (!field && !sheep.some((q) => q.kind === 'gold' && !q.lost && !q.home && q.born > 0)) endDay('all');
    else if (timeLeft <= 0) { timeLeft = 0; endDay('sunset'); }
    else if (homeCount() + field < goal) endDay('fail');
  } else { if (state === 'title') ambience(); updWeather(dt, 0); }
  const s = updDog(dt);
  updPups(dt, s);
  pupMission(dt);
  updItems(dt);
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
  if (camOverride) {
    camera.position.copy(camOverride.pos);
    camera.lookAt(camOverride.look);
  } else if (state === 'title') {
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
      let back = 5.4;
      for (let k = 0; k < 8 && Math.hypot(P.x - fx * back, P.z - fz * back) > WORLD_R + 0.9; k++) back *= 0.82;
      cx = P.x - fx * back; cz = P.z - fz * back; cy = 2.8 - (5.4 - back) * 0.12;
      lx = P.x + fx * 2.4; ly = 0.6; lz = P.z + fz * 2.4;
    } else {
      const el = THREE.MathUtils.degToRad(view === 'top' ? 74 : 55), d = dbgDist || (view === 'near' ? distNear : view === 'top' ? distTop : distWide), h = Math.cos(el) * d;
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
  const fovT = camOverride?.fov || (chaseK ? 52 : 30);
  if (Math.abs(camFov - fovT) > 0.01) { camFov += (fovT - camFov) * Math.min(1, dt * 3.2); camera.fov = camFov; camera.updateProjectionMatrix(); }
  const fogD = chaseK ? FOG_CHASE : FOG_WIDE;
  scene.fog.density += (fogD - scene.fog.density) * Math.min(1, dt * 3);
  FOG_U.value = scene.fog.density;
  sky.position.copy(camera.position);
  const cu = carpet.material.uniforms;
  if (sun.shadow.map && cu.uShadowMap.value !== sun.shadow.map.texture) { cu.uShadowMap.value = sun.shadow.map.texture; cu.uHasShadow.value = 1; }
  const lead = state === 'title' ? 0 : chaseK ? 5 : 2;
  const cxz = state === 'title' ? [0, 0] : [P.x - Math.sin(camYaw) * lead, P.z - Math.cos(camYaw) * lead];
  sun.position.set(cxz[0] + SUN_DIR.x * 30, SUN_DIR.y * 30, cxz[1] + SUN_DIR.z * 30);
  sun.target.position.set(cxz[0], 0, cxz[1]);
  const shR = state === 'play' && view === 'top' ? 21 : 15, sc = sun.shadow.camera;
  if (sc.right !== shR) { sc.left = sc.bottom = -shR; sc.right = sc.top = shR; sc.updateProjectionMatrix(); }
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
const ring = $('ring'), barkBtn = $('bark'), dashBtn = $('dash'), joy = $('joy'), knob = $('knob');
let day = 1, goal = goalFor(1), wolfCd = 0, goldAt = [], bestDay = 0, nextAction = null;
let stats = { rescued: 0, expelled: 0, lost: 0, home: 0 };
let tut = 0, tutT = 0, tutMoved = 0, tutDone = false, wolfTip = false;
let stars = {}, dayScore0 = 0;
// progress survives closing the app: the next day to play and the score carried into it
let save = null;
try { save = JSON.parse(localStorage.getItem('sheep-fence-save') || 'null'); } catch (e) { save = null; }
if (!save || !Number.isInteger(save.day) || save.day < 1 || !Number.isFinite(save.score)) save = null;
function writeSave(d, sc) {
  if (save && d < save.day) return; // replaying an old day never wipes the real progress
  save = { day: d, score: sc };
  store('sheep-fence-save', JSON.stringify(save));
}
function showContinue() {
  const b = $('cont'), on = !!save && save.day > 1;
  b.hidden = !on;
  if (on) b.innerHTML = `이어하기 <small>${save.day}일차 · ${save.score}점</small>`;
  $('go').textContent = on ? '1일차부터' : '시작';
  $('go').classList.toggle('alt', on);
}
try { stars = JSON.parse(localStorage.getItem('sheep-fence-stars') || '{}') || {}; } catch (e) { stars = {}; }
const starStr = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);
const store = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } };
try { tutDone = localStorage.getItem('sheep-fence-tut') === '1'; wolfTip = localStorage.getItem('sheep-fence-wolftip') === '1'; bestDay = +localStorage.getItem('sheep-fence-day') || 0; } catch (e) { /* storage unavailable */ }
const homeCount = () => sheep.filter((s) => s.kind !== 'gold' && s.home).length;
const flockTotal = () => sheep.filter((s) => s.kind !== 'gold' && !s.lost).length;
const buzz = (p) => { try { if (vibOn && navigator.vibrate) navigator.vibrate(p); } catch (e) { /* not supported */ } };
const TUT_TEXT = {
  1: '조이스틱을 밀어서 개를 움직여 보세요',
  2: '양 뒤쪽으로 돌아가서 화살표가 있는 집 쪽으로 몰아 보세요. 조이스틱을 살짝 밀면 살금살금 걸어서 양이 무리째 움직여요',
  3: '잘했어요! 달린 자리에 솟는 울타리는 잠깐 벽이 돼요. 양이 옆으로 새는 길을 막아 보세요',
  5: '늑대가 나타났어요! 돌진 버튼으로 들이받으면 쫓겨나요. 멍!은 잠깐 겁만 줘요',
};
function setTut(n) {
  tut = n; tutT = 0;
  const t = TUT_TEXT[n];
  $('tut').hidden = !t;
  if (t) { $('tutText').textContent = t; $('tutNote').hidden = !(n === 1 || n === 2); }
  barkBtn.classList.toggle('hint', n === 5 && false);
  dashBtn.classList.toggle('hint', n === 5);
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
  const wolfOn = state === 'play' && wolves.some((w) => w.state !== 'leave');
  if (dashBtn.hidden === wolfOn) dashBtn.hidden = !wolfOn;
  if (wolfOn) dashBtn.style.setProperty('--cd', (P.dcd / DASH_CD).toFixed(3));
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
showContinue();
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

/* ------------------------------------------------------------ no page zoom */
// iPhones (and in-app browsers like Instagram's) read two thumbs on the joystick and the bark button,
// or a quick double tap, as a zoom; block that, and snap back if a zoom slips through anyway
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 || (e.scale !== undefined && e.scale !== 1)) e.preventDefault(); }, { passive: false });
let lastTouchEnd = 0;
document.addEventListener('touchend', (e) => {
  const t = performance.now();
  if (t - lastTouchEnd < 320 && !e.target.closest('button, a, input')) e.preventDefault();
  lastTouchEnd = t;
}, { passive: false });
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
function unzoom() {
  const vv = window.visualViewport;
  if (!vv || vv.scale < 1.01) { if (scrollX || scrollY) scrollTo(0, 0); return; }
  const vp = $('vp'), c = vp.content;
  vp.content = c.replace('maximum-scale=1', 'maximum-scale=1.01'); // a changed viewport makes iOS re-fit the page
  requestAnimationFrame(() => { vp.content = c; scrollTo(0, 0); });
}
window.visualViewport?.addEventListener('resize', unzoom);
window.visualViewport?.addEventListener('scroll', unzoom);
addEventListener('scroll', unzoom);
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
  Object.assign(P, { x: 0, z: -5.6, vx: 0, vz: 0, ang: 0, cd: 0, bark: 0, dash: 0, dcd: 0 });
  placePups(); resetPupJob(); clearItems();
  setWeather(weatherFor(day));
  populate(flockFor(day));
  timeLeft = GAME_TIME; elapsed = 0; goal = goalFor(day); wolfCd = 0; homeChain = 0;
  stats = { rescued: 0, expelled: 0, lost: 0, home: 0 };
  goldAt = day >= 2 ? [rnd(15, 35)] : [];
  state = 'play';
  $('start').hidden = true; $('over').hidden = true; $('hud').hidden = false;
  joy.hidden = false; barkBtn.hidden = false;
  tutMoved = 0;
  setTut(!tutDone && day === 1 ? 1 : 0);
  dayScore0 = score;
  if (!fresh || !save || day > save.day) writeSave(day, score);
  setTimeout(() => { if (state === 'play') popup(P.x, 2.2, P.z, `${day}일차 · ${layoutFor(day).name}`, 'day'); }, 300);
  if (weather !== 'sun') setTimeout(() => { if (state === 'play') popup(P.x, 2.2, P.z, `오늘은 ${WX.name}${weather === 'rain' ? ' · 양이 느려요' : weather === 'snow' ? ' · 미끄러워요' : weather === 'night' ? ' · 늑대 조심' : ''}`, 'day'); }, 2700);
  setTimeout(() => { if (state === 'play') popup(P.x, 2.2, P.z, `${goal}마리 집으로`, 'day'); }, 1500);
  sfx('gate', { vol: 0.5 });
}
const TIPS = ['양은 개를 피해 반대쪽으로 걸어가요. 양 뒤로 크게 돌아가서 밀어 주세요.', '세게 달려들면 양이 놀라 흩어져요. 조이스틱을 살짝 밀어 살금살금 따라가면 무리째 걸어가요.', '날마다 목장 모양이 달라요. 연못과 산울타리 사이 길을 잘 이용하세요.',
  '울타리를 문 옆에 그어 두면 양이 옆으로 새지 않아요.', '멍!은 가까운 양을 한꺼번에 밀어내요. 문 앞에서 쓰면 좋아요.',
  '양이 잇따라 들어가면 연속 점수가 붙어요.', '가끔 나타나는 황금 양을 25초 안에 집에 들이면 100점이에요.', '해 질 녘까지 목표 수만큼 들이면 다음 날로 넘어가요. 모두 들이면 남은 시간만큼 보너스예요.', '새끼 강아지가 나비를 쫓아가면 노란 발자국 표시를 따라가서 데려오세요. 15점이에요.', '종을 먹으면 근처 양들이 강아지 쪽으로 모여요. 흩어진 양을 모을 때 좋아요.', '비 오는 날엔 양이 느리고, 밤에는 늑대가 하나 더 와요. 허수아비를 세워 두면 늑대가 못 다가와요.', '눈 오는 날엔 강아지가 미끄러워요. 미리 천천히 방향을 바꿔 주세요.', '점수 카드는 하루가 끝날 때 "점수 자랑하기"로 친구에게 보낼 수 있어요.', '늑대가 나오면 돌진 버튼이 생겨요. 가까이 가서 누르면 들이받아 쫓아내요. 울타리로 감싸면 50점이에요.'];
function endDay(reason) {
  if (state !== 'play') return;
  state = 'over'; trail = []; releaseJoy(); clearItems();
  if (tut) setTut(0);
  arrow.visible = false;
  joy.hidden = true; barkBtn.hidden = true; dashBtn.hidden = true;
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
  const wn = weatherFor(day + 1);
  if (ok && wn !== 'sun') $('fb').textContent += ` 내일은 ${WEATHER[wn].name}이에요.`;
  let seen = [];
  try { seen = JSON.parse(localStorage.getItem('sheep-fence-accseen') || '[]'); } catch (e) { seen = []; }
  const fresh = ACC.filter((a) => a.need > 0 && a.need <= totalStars() && !seen.includes(a.id));
  if (fresh.length) {
    $('fb').textContent += ` 새 꾸미기 '${fresh.map((a) => a.name).join("', '")}'가 열렸어요!`;
    store('sheep-fence-accseen', JSON.stringify(seen.concat(fresh.map((a) => a.id))));
  }
  makeShareCard({ day, score, stars: got, weather, wname: WX.name, place: layoutFor(day).name, dogName: breed.name,
    accName: accId !== 'none' ? ACC.find((a) => a.id === accId)?.name || '' : '', line: `집에 온 양 ${home} / ${total}마리${stats.rescued ? ` · 구출 ${stats.rescued}번` : ''}` });
  if (ok) writeSave(day + 1, score);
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
$('cont').addEventListener('click', () => { if (!save) return; day = save.day; score = save.score; beginDay(false); });
$('again').addEventListener('click', () => { if (nextAction) nextAction(); });
$('toTitle').addEventListener('click', goTitle);
function goTitle() { // back to the start card to pick a dog or something to wear
  if (tut) setTut(0);
  state = 'title'; resetPupJob(); clearItems(); trail = []; releaseJoy();
  joy.hidden = true; barkBtn.hidden = true; dashBtn.hidden = true; $('pauseOv').hidden = true;
  $('over').hidden = true; $('hud').hidden = true; $('start').hidden = false;
  Object.assign(P, { x: 0, z: 2, vx: 0, vz: 0, ang: Math.PI });
  placePups(); buildAccRow(); showContinue(); showBestLine();
}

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
// a finger lifted somewhere the stage never hears about (an in-app browser's bar, outside the page) must not leave the stick held
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, (e) => { if (e.pointerId === J.id) releaseJoy(); }, true);
for (const ev of ['touchend', 'touchcancel']) addEventListener(ev, (e) => { if (J.id !== null && e.touches.length === 0) releaseJoy(); }, true);
document.addEventListener('visibilitychange', () => { if (document.hidden) { input.keys.clear(); releaseJoy(); } });
addEventListener('pagehide', () => { input.keys.clear(); releaseJoy(); });
const viewBtn = $('view');
function setView(v) {
  view = v; qGrace = 1.5; // the camera swoop is heavy for a moment: don't count it against the quality

  $('viewLbl').textContent = VIEW_LABEL[v];
  try { localStorage.setItem('sheep-fence-view2', v); } catch (e) { /* storage unavailable */ }
}
function nextView() { setView(VIEWS[(VIEWS.indexOf(view) + 1) % VIEWS.length]); }
setView(view);
viewBtn.addEventListener('click', () => { nextView(); viewBtn.blur(); }); // keep Space for barking
barkBtn.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); bark(); });
barkBtn.addEventListener('click', (e) => { if (e.detail === 0) bark(); });
dashBtn.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); dash(); });
dashBtn.addEventListener('click', (e) => { if (e.detail === 0) dash(); });
const KEYMAP = { Shift: 'sneak', ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down', A: 'left', D: 'right', W: 'up', S: 'down' };
addEventListener('keydown', (e) => {
  const k = KEYMAP[e.key];
  if (k) { input.keys.add(k); if (state === 'play') e.preventDefault(); }
  if (e.code === 'Space' && state === 'play') { e.preventDefault(); if (!e.repeat) bark(); }
  if ((e.key === 'v' || e.key === 'V') && state === 'play' && !e.repeat) nextView();
  if ((e.key === 'e' || e.key === 'E' || e.key === 'Enter') && state === 'play' && !e.repeat) { e.preventDefault(); dash(); }
  if ((e.key === 'Escape' || e.key === 'p' || e.key === 'P') && !e.repeat) { if (state === 'play') pauseGame(); else if (state === 'pause') resumeGame(); }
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
  if (state === 'play' && pupJob.mode === 'lost' && n < EDGE_N && PUPS[0]) { // where the puppy is waiting
    const q = PUPS[0];
    v3.set(q.x, 0.5, q.z).project(camera);
    let x = (v3.x * 0.5 + 0.5) * W, y = (-v3.y * 0.5 + 0.5) * H;
    const e = edgeEls[n++];
    e.hidden = false; e.className = 'em pup';
    const inView = v3.z < 1 && x > 24 && x < W - 24 && y > 104 && y < H - 26;
    if (inView) { y -= 46; e.style.setProperty('--a', (Math.PI / 2).toFixed(3) + 'rad'); }
    else {
      const cx = W / 2, cy = H / 2; let dx = x - cx, dy = y - cy;
      if (v3.z > 1) { dx = -dx; dy = -dy; }
      const kx = dx > 0 ? (W - 24 - cx) / dx : dx < 0 ? (24 - cx) / dx : Infinity, ky = dy > 0 ? (H - 26 - cy) / dy : dy < 0 ? (104 - cy) / dy : Infinity, k = Math.min(kx, ky);
      x = cx + dx * k; y = cy + dy * k; e.style.setProperty('--a', Math.atan2(dy, dx).toFixed(3) + 'rad');
    }
    e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  }
  for (let i = n; i < EDGE_N; i++) edgeEls[i].hidden = true;
}


/* ------------------------------------------------------------ pause: stop the day and change options */
const pauseBtn = $('pause');
function seg(el, opts, get, set) {
  el.textContent = '';
  for (const [v, label] of opts) {
    const b = document.createElement('button');
    b.textContent = label; b.className = get() === v ? 'on' : '';
    b.addEventListener('click', () => { set(v); for (const c of el.children) c.className = c === b ? 'on' : ''; });
    el.appendChild(b);
  }
}
function fillPause() {
  $('pauseInfo').textContent = `${day}일차 · 남은 시간 ${Math.ceil(timeLeft)}초 · ${score}점`;
  seg($('optView'), VIEWS.map((v) => [v, VIEW_LABEL[v]]), () => view, (v) => setView(v));
  seg($('optMusic'), [[true, '켜기'], [false, '끄기']], () => musicOn, (v) => { if (musicOn !== v) musicBtn.click(); });
  seg($('optSfx'), [[true, '켜기'], [false, '끄기']], () => sfxOn, (v) => { sfxOn = v; store('sheep-fence-sfx', v ? '1' : '0'); if (v) sfx('gate', { vol: 0.4 }); });
  seg($('optVib'), [[true, '켜기'], [false, '끄기']], () => vibOn, (v) => { vibOn = v; store('sheep-fence-vib', v ? '1' : '0'); buzz(40); });
  seg($('optQ'), [['auto', '자동'], ['sharp', '선명하게'], ['smooth', '부드럽게']], () => qMode, (v) => {
    qMode = v; store('sheep-fence-qmode', v);
    setQuality(v === 'sharp' ? 0 : v === 'smooth' ? 3 : Math.min(qLevel, 2));
    qGrace = 1.5;
  });
}
function pauseGame() {
  if (state !== 'play') return;
  state = 'pause'; releaseJoy(); input.keys.clear();
  fillPause();
  $('pauseOv').hidden = false;
  setTimeout(() => $('resume').focus(), 40);
}
function resumeGame() {
  if (state !== 'pause') return;
  $('pauseOv').hidden = true;
  state = 'play'; qGrace = 1;
}
pauseBtn.addEventListener('click', () => { pauseGame(); pauseBtn.blur(); });
$('resume').addEventListener('click', resumeGame);
$('creditBtn').addEventListener('click', () => { $('creditOv').hidden = false; });
$('creditClose').addEventListener('click', () => { $('creditOv').hidden = true; });
$('restartDay').addEventListener('click', () => { $('pauseOv').hidden = true; state = 'play'; score = dayScore0; beginDay(false); });
$('quitTitle').addEventListener('click', goTitle);
// a call or switching apps mid-day: hold the day instead of letting the sheep run off
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });

/* ------------------------------------------------------------ loop */
populate();
let last = performance.now(), slow = 0, frames = 0, fast = 0, qGrace = 2, qWait = 0;
// quality steps, best first. A struggling phone gives up the effects it misses least before any sharpness,
// and climbs back up when frames are fast again, so a heavy moment never leaves the picture blurry for good.
const Q_STEPS = [
  { pr: PR_MAX, bloom: 1, fur: FUR_N, grass: 1, sh: 2048 },
  { pr: PR_MAX, bloom: 0, fur: FUR_N, grass: 1, sh: 2048 },
  { pr: PR_MAX, bloom: 0, fur: 5, grass: 0.65, sh: 2048 },
  { pr: Math.min(PR_MAX, 1.5), bloom: 0, fur: 5, grass: 0.65, sh: 1024 },
  { pr: Math.min(PR_MAX, 1.25), bloom: 0, fur: 4, grass: 0.5, sh: 1024 },
];
let qLevel = 0, qMode = 'auto';
try { qMode = localStorage.getItem('sheep-fence-qmode') || 'auto'; } catch (e) { /* storage unavailable */ }
function setQuality(l) {
  qLevel = Math.max(0, Math.min(Q_STEPS.length - 1, l));
  const q = Q_STEPS[qLevel];
  bloom.enabled = !!q.bloom;
  setFurLayers(q.fur);
  carpet.geometry.instanceCount = Math.round(CARPET_N * q.grass);
  if (sun.shadow.mapSize.x !== q.sh) { // the grass stops reading the old map until the new one exists
    sun.shadow.mapSize.set(q.sh, q.sh); sun.shadow.map?.dispose(); sun.shadow.map = null;
    carpet.material.uniforms.uShadowMap.value = null; carpet.material.uniforms.uHasShadow.value = 0;
  }
  if (Math.abs(PR - q.pr) > 0.01) { PR = q.pr; renderer.setPixelRatio(PR); resize(); }
  store('sheep-fence-q', qLevel);
}
{ let q = 0; try { q = +(localStorage.getItem('sheep-fence-q') || 0); } catch (e) { /* storage unavailable */ } if (qMode === 'sharp') setQuality(0); else if (qMode === 'smooth') setQuality(3); else if (q > 0) setQuality(Math.min(q, 2)); } // start near where this phone settled last time, never blurrier
let loopErr = 0;
function frame(t) {
  requestAnimationFrame(frame); // asked for first, so one bad frame can never stop the game
  const dt = Math.min(0.05, Math.max(0, (t - last) / 1000));
  last = t;
  if (state !== 'pause') { try { update(dt); } catch (err) { oops(err); } }
  try { writeBuffers(); composer.render(); hud(); edgeMarkers(); } catch (err) { oops(err); }
  if (qGrace > 0 || document.hidden) { qGrace -= dt; return; }
  frames++;
  slow += dt > 1 / 32 ? 1 : 0;
  fast += dt < 1 / 50 ? 1 : 0;
  qWait -= dt;
  if (frames >= 90) {
    if (qMode !== 'auto') { /* the player picked a fixed quality */ }
    else if (slow > 55 && qLevel < Q_STEPS.length - 1) { setQuality(qLevel + 1); qWait = 6; qGrace = 1; }
    else if (fast > 84 && qLevel > 0 && qWait <= 0) { setQuality(qLevel - 1); qWait = 10; qGrace = 1; }
    frames = 0; slow = 0; fast = 0;
  }
}
function oops(err) {
  if (loopErr++ < 3) { console.error(err); store('sheep-fence-lasterr', String((err && err.stack) || err).slice(0, 600)); }
}
// phones can drop the GPU context (low memory, long in the background): reload instead of sitting frozen
let ctxLost = false;
renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ctxLost = true; }, false);
renderer.domElement.addEventListener('webglcontextrestored', () => location.reload(), false);
document.addEventListener('visibilitychange', () => { if (!document.hidden && ctxLost) setTimeout(() => { if (ctxLost) location.reload(); }, 1200); });
// the title splash stays up at least two seconds, then fades into the start card
{
  const sp = $('splash'), wait = Math.max(0, 2000 - (performance.now() - (window.SPLASH_T || 0)));
  $('splashMsg').textContent = '';
  setTimeout(() => { sp.classList.add('out'); setTimeout(() => { sp.hidden = true; }, 600); }, wait);
}
/* ------------------------------------------------------------ dog picker: real 3D portraits of each breed */
function dogPortraits() {
  const ps = new THREE.Scene();
  ps.background = new THREE.Color('#e9f3f6');
  ps.environment = scene.environment; ps.environmentIntensity = 0.8;
  ps.add(new THREE.HemisphereLight('#e8f4ff', '#7a8a5a', 0.7));
  const key = new THREE.DirectionalLight('#fff1dc', 3.2); key.position.set(1.4, 2.2, 2.4); ps.add(key);
  const cam = new THREE.PerspectiveCamera(26, 1, 0.05, 20);
  cam.position.set(0.95, 0.8, 1.75); cam.lookAt(0, 0.4, 0.04);
  const S = 128, cv = renderer.domElement, out = [];
  const tmp = document.createElement('canvas'); tmp.width = tmp.height = S;
  const ctx = tmp.getContext('2d');
  renderer.setScissorTest(true);
  renderer.setViewport(0, 0, S / PR, S / PR); renderer.setScissor(0, 0, S / PR, S / PR);
  for (const b of BREEDS) {
    const r = makeDogRig(b);
    r.update(0.5, 0, 1); r.look(0.12, -0.35);
    ps.add(r.obj);
    DOG_SPOT.value = b.spot ? 1 : 0;
    renderer.render(ps, cam);
    ps.remove(r.obj); r.dispose();
    ctx.clearRect(0, 0, S, S);
    ctx.drawImage(cv, 0, cv.height - S, S, S, 0, 0, S, S);
    out.push(tmp.toDataURL('image/png'));
  }
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, W, H);
  DOG_SPOT.value = breed.spot ? 1 : 0;
  return out;
}
{
  const row = $('dogRow');
  let pics = [];
  try { pics = dogPortraits(); } catch (e) { pics = []; }
  BREEDS.forEach((b, i) => {
    const el = document.createElement('button');
    el.className = 'dogb' + (b === breed ? ' on' : '');
    el.setAttribute('aria-pressed', b === breed);
    el.innerHTML = (pics[i] ? `<img src="${pics[i]}" alt="">` : '') + `<span>${b.name}</span>`;
    el.onclick = () => {
      setBreed(b);
      for (const c of row.children) { const on = c === el; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on); }
      initAudio(); P.bark = 1; barkSnd();
    };
    row.appendChild(el);
  });
  row.querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  buildAccRow();
}

/* ------------------------------------------------------------ score card to show off: drawn when a day ends, shared with one tap */
let shotRig = null;
function dogShot(S) { // the player's own dog (breed + what it wears) with its pup, rendered on the spot
  if (!shotRig) {
    const ps = new THREE.Scene();
    ps.environment = scene.environment; ps.environmentIntensity = 0.85;
    ps.add(new THREE.HemisphereLight('#e8f4ff', '#7a8a5a', 0.75));
    const key = new THREE.DirectionalLight('#fff1dc', 3.2); key.position.set(1.4, 2.2, 2.4); ps.add(key);
    const cam = new THREE.PerspectiveCamera(24, 1, 0.05, 20);
    cam.position.set(0.55, 0.78, 2.6); cam.lookAt(0.1, 0.36, 0.1);
    shotRig = { ps, cam, key: '' };
  }
  const R = shotRig, b = breed;
  if (R.key !== b.id + accId) { // the player's dog as it is now: breed and what it wears, with its pup
    for (const r of [R.pd, R.pup]) if (r) { R.ps.remove(r.obj); r.dispose(); }
    R.pd = makeDogRig(b); R.pup = makeDogRig(b, true);
    if (accId !== 'none') { R.pd.wear(accMesh(accId, R.pd.T)); R.pup.wear(accMesh(accId, R.pup.T)); }
    R.pd.obj.rotation.set(0, -0.32, 0);
    R.pup.obj.scale.setScalar(0.62); R.pup.obj.position.set(0.42, 0, 0.38); R.pup.obj.rotation.set(0, -0.75, 0);
    R.ps.add(R.pd.obj, R.pup.obj);
    R.key = b.id + accId;
  }
  R.pd.update(0.5, 0, 1); R.pd.look(0.1, 0.25); R.pd.wag(0.4);
  R.pup.update(0.5, 0, 1); R.pup.look(-0.15, 0.45);
  const cv = renderer.domElement, exp = renderer.toneMappingExposure, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
  S = Math.min(S, cv.width, cv.height);
  renderer.toneMappingExposure = 1;
  renderer.setClearColor(0x000000, 0);
  renderer.setScissorTest(true);
  renderer.setViewport(0, 0, S / PR, S / PR); renderer.setScissor(0, 0, S / PR, S / PR);
  renderer.clear();
  renderer.render(R.ps, R.cam);
  const out = document.createElement('canvas'); out.width = out.height = S;
  out.getContext('2d').drawImage(cv, 0, cv.height - S, S, S, 0, 0, S, S);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, W, H);
  renderer.toneMappingExposure = exp; renderer.setClearColor(cc, ca);
  return out;
}
let shareBlob = null, shareUrl = '', shareJob = 0;
async function makeShareCard(info) {
  const job = ++shareJob;
  shareBlob = null; $('share').disabled = true;
  try { await Promise.race([document.fonts.load('400 80px Jua'), new Promise((r) => setTimeout(r, 1500))]); } catch (e) { /* draw with what we have */ }
  if (job !== shareJob) return;
  const CW = 1080, CH = 1350, c = document.createElement('canvas'); c.width = CW; c.height = CH;
  const x = c.getContext('2d'), F = (px) => `400 ${px}px Jua, "Gowun Dodum", sans-serif`;
  const nightK = info.weather === 'night', snowK = info.weather === 'snow';
  // sky and a soft rolling hill
  const sky = x.createLinearGradient(0, 0, 0, CH * 0.7);
  if (nightK) { sky.addColorStop(0, '#0b1730'); sky.addColorStop(1, '#2c3f66'); }
  else if (snowK) { sky.addColorStop(0, '#9fb6cc'); sky.addColorStop(1, '#e6eef5'); }
  else if (info.weather === 'rain' || info.weather === 'fog') { sky.addColorStop(0, '#7f97ad'); sky.addColorStop(1, '#d6e1e8'); }
  else { sky.addColorStop(0, '#4f9ee6'); sky.addColorStop(1, '#cfe9f7'); }
  x.fillStyle = sky; x.fillRect(0, 0, CW, CH);
  if (nightK) { x.fillStyle = '#fff'; for (let i = 0; i < 70; i++) { const r = Math.random() * 2.4 + 0.6; x.globalAlpha = 0.4 + Math.random() * 0.6; x.beginPath(); x.arc(Math.random() * CW, Math.random() * CH * 0.55, r, 0, TAU); x.fill(); } x.globalAlpha = 1; }
  if (snowK) { x.fillStyle = '#fff'; for (let i = 0; i < 90; i++) { x.globalAlpha = 0.5 + Math.random() * 0.5; x.beginPath(); x.arc(Math.random() * CW, Math.random() * CH, Math.random() * 5 + 2, 0, TAU); x.fill(); } x.globalAlpha = 1; }
  const hill = (y0, col, amp, ph) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, CH); for (let i = 0; i <= 24; i++) { const px = i / 24 * CW; x.lineTo(px, y0 + Math.sin(i / 24 * 6.3 + ph) * amp); } x.lineTo(CW, CH); x.fill(); };
  hill(CH * 0.56, snowK ? '#dfe8f0' : nightK ? '#24402a' : '#8fcf5a', 26, 0.5);
  hill(CH * 0.64, snowK ? '#f4f8fb' : nightK ? '#1b3320' : '#6dba3f', 18, 2.2);
  // a white board with the dog on it
  const rr = (X, Y, w, h, r) => { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); };
  const txt = (t, X, Y, px, col, stroke = 0, sc = '#2f4a1f') => { x.font = F(px); x.textAlign = 'center'; x.textBaseline = 'alphabetic'; if (stroke) { x.lineJoin = 'round'; x.lineWidth = stroke; x.strokeStyle = sc; x.strokeText(t, X, Y); } x.fillStyle = col; x.fillText(t, X, Y); };
  txt('양몰이 울타리', CW / 2, 150, 104, '#fff', 18);
  txt(`${info.day}일차 · ${info.place} · ${info.wname}`, CW / 2, 228, 44, nightK ? '#e6eeff' : '#2f4a1f');
  x.save(); x.shadowColor = 'rgba(30,60,20,.28)'; x.shadowBlur = 40; x.shadowOffsetY = 14;
  rr(150, 270, CW - 300, 560, 60); x.fillStyle = '#fffbea'; x.fill(); x.restore();
  try { const d = dogShot(640); x.drawImage(d, CW / 2 - 270, 262, 540, 540); } catch (e) { txt('멍!', CW / 2, 600, 120, '#2f4a1f'); }
  txt(`${info.dogName}${info.accName ? ' · ' + info.accName : ''}`, CW / 2, 806, 36, '#7a6a40');
  // score and stars
  txt(`${info.score.toLocaleString()}점`, CW / 2, 1010, 170, '#fff', 22);
  if (info.stars > 0) { x.font = F(96); x.textAlign = 'center'; for (let i = 0; i < 3; i++) { x.lineWidth = 14; x.strokeStyle = '#2f4a1f'; x.strokeText('★', CW / 2 + (i - 1) * 110, 1120); x.fillStyle = i < info.stars ? '#ffd23f' : '#e3dcc0'; x.fillText('★', CW / 2 + (i - 1) * 110, 1120); } }
  const lc = snowK ? '#2f4a1f' : '#fffbea', ls = snowK ? 0 : 10;
  txt(info.line, CW / 2, info.stars > 0 ? 1190 : 1120, 40, lc, ls, 'rgba(30,60,20,.75)');
  x.globalAlpha = 0.8; txt('sheep-fence.vercel.app', CW / 2, CH - 52, 30, lc, snowK ? 0 : 7, 'rgba(30,60,20,.6)'); x.globalAlpha = 1;
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  if (job !== shareJob || !blob) return;
  if (shareUrl) URL.revokeObjectURL(shareUrl);
  shareBlob = blob; shareUrl = URL.createObjectURL(blob);
  $('share').disabled = false;
}
function showShareOv() {
  $('shareImg').src = shareUrl; $('shareDl').href = shareUrl;
  $('shareOv').hidden = false;
}
$('share').addEventListener('click', async () => {
  if (!shareBlob) return;
  const file = new File([shareBlob], `sheep-fence-day${day}.png`, { type: 'image/png' });
  const data = { files: [file], title: '양몰이 울타리', text: `양몰이 울타리 ${day}일차 ${score}점! 같이 해요 https://sheep-fence.vercel.app` };
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share(data); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  showShareOv();
});
$('shareClose').addEventListener('click', () => { $('shareOv').hidden = true; });
$('start').hidden = false;
requestAnimationFrame(frame);
window.__dbg = (d) => { dbgDist = d; };
window.__game = { pauseGame, resumeGame, get timeLeft() { return timeLeft; }, setQuality, get qLevel() { return qLevel; }, dash, PUPS, releaseJoy, J, pupJob, setAcc, get weather() { return weather; }, get items() { return items; }, get boost() { return boost; }, get lure() { return lure; }, get scarecrows() { return scarecrows; }, spawnItemKind(k) { const o = Math.random; Math.random = () => 0; try { spawnItem(); } finally { Math.random = o; } const it = items[items.length - 1]; if (it.kind !== k) { scene.remove(it.obj); items.pop(); const obj = itemMesh(k); obj.position.set(it.x, 0, it.z); if (k === 'scarecrow') obj.scale.setScalar(0.6); items.push({ kind: k, x: it.x, z: it.z, t: 0, obj }); } }, setCam(pos, look, fov) { camOverride = pos ? { pos: new THREE.Vector3(...pos), look: new THREE.Vector3(...look), fov } : null; if (fov) { camFov = fov; camera.fov = fov; camera.updateProjectionMatrix(); } }, get breed() { return breed.id; }, setBreed: (id) => setBreed(BREEDS.find((b) => b.id === id)), BREEDS, dog, update, input, bark, spawnWolf, get trail() { return trail; }, get score() { return score; }, get state() { return state; }, get day() { return day; }, set day(v) { day = v; }, get stats() { return stats; }, get stars() { return stars; }, buildLayout, layoutFor, colliders, edgeMarkers, get musicOn() { return musicOn; }, get musicPlaying() { return !!musicSrc && musicSrc !== 'loading'; }, get sfxLoaded() { return Object.keys(SFX).length; }, reachHome, HOME, get tut() { return tut; }, get goal() { return goal; }, beginDay, endDay, closeLoop, spawnSheep, setView, get view() { return view; },
  get sheep() { return sheep; }, get wolves() { return wolves; }, P, camera, W: () => W, H: () => H };
