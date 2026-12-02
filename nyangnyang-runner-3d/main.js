import * as THREE from 'three';

/* ───────── 기본 도구 ───────── */
const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const TAU = Math.PI * 2;
const ease = (t) => t * t * (3 - 2 * t);
const mq = (q) => { try { return matchMedia(q).matches; } catch (e) { return false; } };
const reduceMotion = mq('(prefers-reduced-motion: reduce)');
const coarse = mq('(pointer: coarse)');
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장소를 못 쓰는 환경 */ } }
};
function fail(msg) {
  const l = $('#loading'); l.classList.add('err'); l.hidden = false; l.textContent = msg;
  throw new Error(msg);
}

/* ───────── 렌더러·장면 ───────── */
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  fail('이 브라우저에서는 3D 화면(WebGL)을 켤 수 없어요. 다른 브라우저로 열어 보세요.');
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 150);
const hemi = new THREE.HemisphereLight(0xffffff, 0xc9a27a, 1.0);
const sun = new THREE.DirectionalLight(0xffffff, 1.0);
sun.position.set(-4, 9, 6);
scene.add(hemi, sun);
scene.fog = new THREE.Fog(0xa8dcff, 28, 95);
scene.background = new THREE.Color(0xa8dcff);

/* 장면 규격 */
const LANE = 2.0;                 // 차선 간격
const LANES = [-LANE, 0, LANE];
const WALL_X = 7;
const SPAWN_Z = -88;
const BASE_SPEED = 14, MAX_SPEED = 30;
const GRAV = 30, JUMP_V = 11.2, JUMP_V2 = 10;
const STEER = 8, XMAX = 2.75;      // 좌우 이동 속도와 이동 한계
const COUNT_STEP = 0.75;           // 카운트다운 한 칸 길이(초)
const app = $('#app');
if (coarse) app.classList.add('touchui');

/* ───────── 재질·텍스처 ───────── */
const matCache = new Map();
function mat(color, opts) {
  const key = color + JSON.stringify(opts || {});
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshLambertMaterial(Object.assign({ color }, opts || {})));
  return matCache.get(key);
}
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function box(w, h, d, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof color === 'string' ? mat(color) : color);
  m.position.set(x, y, z); return m;
}
function cyl(rt, rb, h, color, x = 0, y = 0, z = 0, seg = 16) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), typeof color === 'string' ? mat(color) : color);
  m.position.set(x, y, z); return m;
}
function ball(r, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, seg = 16) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg >> 1)), typeof color === 'string' ? mat(color) : color);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); return m;
}

const FLOOR_PERIOD = 2.4, RUG_PERIOD = 5, WALL_PERIOD = 2;
const floorTex = canvasTex(256, 256, (c, w, h) => {
  const cols = ['#c98f59', '#c0854f', '#cd9660', '#bb8049'];
  for (let i = 0; i < 4; i++) {
    c.fillStyle = cols[i]; c.fillRect(i * 64, 0, 64, h);
    c.fillStyle = 'rgba(90,50,20,.16)';
    for (let k = 0; k < 7; k++) c.fillRect(i * 64 + rand(4, 58), 0, 1.5, h);
    c.fillStyle = 'rgba(70,35,15,.5)'; c.fillRect(i * 64, 0, 2.5, h);
    const sy = (i * 83 + 40) % h; c.fillRect(i * 64, sy, 64, 2.5);
  }
});
floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(14 / FLOOR_PERIOD, 200 / FLOOR_PERIOD);
const rugTex = canvasTex(128, 256, (c, w, h) => {
  c.fillStyle = '#d9604f'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#f6e2c4'; c.fillRect(6, 0, 10, h); c.fillRect(w - 16, 0, 10, h);
  c.fillStyle = '#b84738'; c.fillRect(20, 0, 3, h); c.fillRect(w - 23, 0, 3, h);
  c.fillStyle = '#f6e2c4';
  for (let y = 32; y < h; y += 64) { c.beginPath(); c.arc(w / 2, y, 14, 0, TAU); c.fill(); c.fillStyle = '#d9604f'; c.beginPath(); c.arc(w / 2, y, 7, 0, TAU); c.fill(); c.fillStyle = '#f6e2c4'; }
  c.fillStyle = '#f6e2c4'; for (let y = 0; y < h; y += 64) { c.fillRect(36, y, 3, 8); c.fillRect(w - 39, y, 3, 8); }
});
rugTex.wrapS = rugTex.wrapT = THREE.RepeatWrapping; rugTex.repeat.set(1, 200 / RUG_PERIOD);
const wallTex = canvasTex(128, 256, (c, w, h) => {
  c.fillStyle = '#f2e1c9'; c.fillRect(0, 0, w, h * 0.74);
  c.fillStyle = 'rgba(206,160,110,.28)'; c.fillRect(0, 0, 40, h * 0.74);
  c.fillStyle = '#e9d6b8'; c.fillRect(0, h * 0.74, w, h * 0.26);
  c.fillStyle = '#b98a58'; c.fillRect(0, h * 0.74 - 6, w, 8);
  c.fillStyle = 'rgba(120,80,40,.22)'; c.fillRect(w * 0.5, h * 0.78, 2, h * 0.2);
  c.fillStyle = '#f4ead9'; c.fillRect(0, h - 14, w, 14);
});
wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;
wallTex.repeat.set(200 / WALL_PERIOD, 1);
const wallTexR = wallTex.clone(); wallTexR.needsUpdate = true; wallTexR.repeat.copy(wallTex.repeat);

const CEIL_PERIOD = 6;
const ceilTex = canvasTex(64, 128, (c, w, h) => {
  c.fillStyle = '#f6efe2'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#c99a62'; c.fillRect(0, 0, w, 14);
  c.fillStyle = 'rgba(90,50,20,.25)'; c.fillRect(0, 14, w, 3);
  c.fillStyle = '#ffe9a8'; c.beginPath(); c.arc(w / 2, h * 0.62, 7, 0, TAU); c.fill();
});
ceilTex.wrapS = ceilTex.wrapT = THREE.RepeatWrapping; ceilTex.repeat.set(1, 200 / CEIL_PERIOD);
(function buildRoom() {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 200), new THREE.MeshLambertMaterial({ map: floorTex }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -40); scene.add(floor);
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 200), new THREE.MeshLambertMaterial({ map: rugTex }));
  rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.012, -40); scene.add(rug);
  const wl = new THREE.Mesh(new THREE.PlaneGeometry(200, 5.5), new THREE.MeshLambertMaterial({ map: wallTex }));
  wl.rotation.y = Math.PI / 2; wl.position.set(-WALL_X, 2.75, -40); scene.add(wl);
  const wr = new THREE.Mesh(new THREE.PlaneGeometry(200, 5.5), new THREE.MeshLambertMaterial({ map: wallTexR }));
  wr.rotation.y = -Math.PI / 2; wr.position.set(WALL_X, 2.75, -40); scene.add(wr);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(14, 200), new THREE.MeshBasicMaterial({ map: ceilTex, color: '#ffffff' }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 5.5, -40); scene.add(ceil);
})();

/* 시간대 */
const SKY = {
  day:   { bg: '#a8dcff', hs: '#ffffff', hg: '#caa57b', hi: 1.0, di: 0.95, win: '#bfe6ff', lamp: 0, ceil: '#f6efe2' },
  dusk:  { bg: '#f4a47c', hs: '#ffe2c4', hg: '#b88a68', hi: 0.82, di: 0.8, win: '#ffb48a', lamp: 0.55, ceil: '#e8cfb4' },
  night: { bg: '#1c2354', hs: '#8fa4ff', hg: '#5a4a6a', hi: 0.55, di: 0.3, win: '#27327a', lamp: 1, ceil: '#8c86a4' },
  dawn:  { bg: '#ffc2a8', hs: '#fff0e0', hg: '#c49a78', hi: 0.88, di: 0.7, win: '#ffd9bf', lamp: 0.2, ceil: '#efdcc8' }
};
const CYCLE = [[0, 'day'], [0.32, 'day'], [0.5, 'dusk'], [0.65, 'night'], [0.86, 'night'], [0.95, 'dawn'], [1, 'day']];
const cTmp = { bg: new THREE.Color(), hs: new THREE.Color(), hg: new THREE.Color(), win: new THREE.Color(), ceil: new THREE.Color(), a: new THREE.Color(), b: new THREE.Color() };
const winMat = new THREE.MeshBasicMaterial({ color: '#bfe6ff', fog: false });
const lampMat = new THREE.MeshBasicMaterial({ color: '#ffe9a8', fog: true });
function applySky(p) {
  let a = SKY.day, b = SKY.day, t = 0;
  for (let i = 0; i < CYCLE.length - 1; i++) {
    const [p0, n0] = CYCLE[i], [p1, n1] = CYCLE[i + 1];
    if (p >= p0 && p <= p1) { a = SKY[n0]; b = SKY[n1]; t = (p - p0) / (p1 - p0 || 1); break; }
  }
  const mixc = (out, k) => out.copy(cTmp.a.set(a[k])).lerp(cTmp.b.set(b[k]), t);
  mixc(cTmp.bg, 'bg'); scene.background.copy(cTmp.bg); scene.fog.color.copy(cTmp.bg);
  mixc(cTmp.hs, 'hs'); hemi.color.copy(cTmp.hs);
  mixc(cTmp.hg, 'hg'); hemi.groundColor.copy(cTmp.hg);
  hemi.intensity = lerp(a.hi, b.hi, t); sun.intensity = lerp(a.di, b.di, t);
  mixc(cTmp.win, 'win'); winMat.color.copy(cTmp.win);
  const lamp = lerp(a.lamp, b.lamp, t);
  lampMat.color.set('#c9b27a').lerp(cTmp.a.set('#fff1b8'), lamp);
  mixc(cTmp.ceil, 'ceil'); ceilMesh.material.color.copy(cTmp.ceil);
}
const ceilMesh = scene.children.find((o) => o.isMesh && o.position.y === 5.5);

/* ───────── 가구와 소품 ───────── */
function booksTex() {
  return canvasTex(256, 512, (c, w, h) => {
    c.fillStyle = '#7d5430'; c.fillRect(0, 0, w, h);
    const cols = ['#d8665a', '#5c8fc9', '#f0c248', '#6aaa7a', '#a77fc2', '#e8864a', '#4fb0b0'];
    const rows = 5, rh = h / rows;
    for (let r = 0; r < rows; r++) {
      let x = 10;
      while (x < w - 14) {
        const bw = randInt(12, 22), bh = rh - 14 - randInt(0, 22);
        c.fillStyle = cols[randInt(0, cols.length - 1)]; c.fillRect(x, r * rh + rh - 6 - bh, bw, bh);
        c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(x + 3, r * rh + rh - 6 - bh + 6, bw - 6, 3);
        x += bw + 2;
      }
      c.fillStyle = '#9a6a3b'; c.fillRect(0, r * rh + rh - 6, w, 6);
    }
  });
}
function paintingTex(kind) {
  return canvasTex(128, 160, (c, w, h) => {
    c.fillStyle = '#f7ecd6'; c.fillRect(0, 0, w, h);
    c.fillStyle = kind ? '#cfe8f2' : '#f3d9b8'; c.fillRect(14, 14, w - 28, h - 28);
    if (kind) {
      c.fillStyle = '#4f94b8'; c.beginPath(); c.ellipse(w / 2 - 6, h / 2, 30, 15, 0, 0, TAU); c.fill();
      c.beginPath(); c.moveTo(w / 2 + 20, h / 2); c.lineTo(w / 2 + 42, h / 2 - 14); c.lineTo(w / 2 + 42, h / 2 + 14); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(w / 2 - 22, h / 2 - 3, 3, 0, TAU); c.fill();
    } else {
      c.fillStyle = '#e59a6a'; c.beginPath(); c.arc(w / 2, h * 0.45, 28, 0, TAU); c.fill();
      c.fillStyle = '#9db88a'; c.fillRect(14, h - 50, w - 28, 36);
    }
  });
}
const bookTexture = booksTex();
const pictureTex = [paintingTex(1), paintingTex(0)];

function makeSofa(color) {
  const g = new THREE.Group();
  g.add(box(1.4, 0.55, 3.2, color, 0.7, 0.28, 0));
  g.add(box(0.4, 1.2, 3.2, color, 0.2, 0.75, 0));
  g.add(box(1.4, 0.85, 0.4, color, 0.7, 0.43, 1.4)); g.add(box(1.4, 0.85, 0.4, color, 0.7, 0.43, -1.4));
  g.add(box(0.95, 0.2, 1.1, '#86a0cf', 0.78, 0.65, 0.55)); g.add(box(0.95, 0.2, 1.1, '#86a0cf', 0.78, 0.65, -0.55));
  const pil = box(0.2, 0.6, 0.7, '#f0c75a', 0.5, 0.95, 0.9); pil.rotation.z = 0.2; g.add(pil);
  return g;
}
function makeBookcase() {
  const g = new THREE.Group();
  g.add(box(0.7, 3.5, 2.2, '#9a6a3b', 0.35, 1.75, 0));
  const front = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 3.3), new THREE.MeshLambertMaterial({ map: bookTexture }));
  front.rotation.y = Math.PI / 2; front.position.set(0.71, 1.75, 0); g.add(front);
  return g;
}
function makeTower() {
  const g = new THREE.Group();
  g.add(box(1.5, 0.16, 1.5, '#cfa56f', 0.9, 0.08, 0));
  g.add(cyl(0.16, 0.16, 3.2, '#e1c28f', 0.9, 1.7, 0));
  g.add(box(1.2, 0.1, 1.2, '#cfa56f', 0.9, 1.2, 0)); g.add(box(1.0, 0.18, 1.0, '#e88f7d', 0.9, 1.34, 0));
  g.add(box(1.4, 0.1, 1.4, '#cfa56f', 0.9, 2.5, 0)); g.add(cyl(0.5, 0.55, 0.28, '#9fc7a1', 0.9, 2.7, 0));
  g.add(ball(0.2, '#ffd37a', 1.3, 1.8, 0.5));
  return g;
}
function makePlant() {
  const g = new THREE.Group();
  g.add(cyl(0.5, 0.36, 0.7, '#b5754a', 0.9, 0.35, 0));
  const lm = ['#3f8f58', '#2f7d46'];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const leaf = ball(0.18, lm[i % 2], 0.9 + Math.cos(a) * 0.25, 1.25, Math.sin(a) * 0.25, 1, 4.2, 1.6);
    leaf.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); g.add(leaf);
  }
  return g;
}
function makeLamp() {
  const g = new THREE.Group();
  g.add(cyl(0.3, 0.34, 0.1, '#6b5a52', 0.8, 0.05, 0));
  g.add(cyl(0.05, 0.05, 3.1, '#6b5a52', 0.8, 1.6, 0));
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.6, 0.8, 20, 1, true), lampMat);
  shade.material.side = THREE.DoubleSide; shade.position.set(0.8, 3.3, 0); g.add(shade);
  return g;
}
function makeWindow() {
  const g = new THREE.Group();
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.7), winMat);
  glass.rotation.y = Math.PI / 2; glass.position.set(0.04, 3.1, 0); g.add(glass);
  g.add(box(0.14, 2.9, 0.14, '#c99660', 0.08, 3.1, 1.3)); g.add(box(0.14, 2.9, 0.14, '#c99660', 0.08, 3.1, -1.3));
  g.add(box(0.14, 0.14, 2.7, '#c99660', 0.08, 4.5, 0)); g.add(box(0.14, 0.14, 2.7, '#c99660', 0.08, 1.7, 0));
  g.add(box(0.1, 2.7, 0.08, '#c99660', 0.08, 3.1, 0)); g.add(box(0.1, 0.08, 2.4, '#c99660', 0.08, 3.1, 0));
  g.add(box(0.3, 0.1, 2.9, '#e8d3b0', 0.18, 1.62, 0));
  g.add(box(0.12, 2.7, 0.5, '#e07a6a', 0.12, 3.1, 1.65)); g.add(box(0.12, 2.7, 0.5, '#e07a6a', 0.12, 3.1, -1.65));
  return g;
}
function makeFrames(i) {
  const g = new THREE.Group();
  const f = (tex, w, h, y, z) => {
    g.add(box(0.1, h + 0.2, w + 0.2, '#c4893f', 0.06, y, z));
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: tex }));
    p.rotation.y = Math.PI / 2; p.position.set(0.12, y, z); g.add(p);
  };
  f(pictureTex[i % 2], 1.1, 1.4, 3.3, -0.6); f(pictureTex[(i + 1) % 2], 0.8, 1.0, 3.0, 0.9);
  return g;
}
const KINDS = [
  [() => makeSofa('#6f87b3'), makeWindow], [makeBookcase, () => makeFrames(0)], [makePlant, makeWindow], [makeTower, null],
  [makeLamp, () => makeFrames(1)], [() => makeSofa('#c7788f'), makeWindow], [makeBookcase, null], [makePlant, () => makeFrames(0)]
];
const SLOT = 9, SLOTS = 13, SLOT_START = 46;
const slotGroups = [];
for (const side of [-1, 1]) {
  for (let i = 0; i < SLOTS; i++) {
    const [furn, wall] = KINDS[(i + (side > 0 ? 3 : 0)) % KINDS.length];
    const g = new THREE.Group();
    g.add(furn()); if (wall) g.add(wall());
    g.position.set(side * WALL_X, 0, SLOT_START - i * SLOT);
    g.scale.x = -side;
    scene.add(g); slotGroups.push(g);
  }
}

/* ───────── 장애물·아이템 만들기 ───────── */
const haloTex = canvasTex(64, 64, (c, w, h) => {
  const g = c.createRadialGradient(32, 32, 2, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
});
const shadowTex = canvasTex(64, 64, (c, w, h) => {
  const g = c.createRadialGradient(32, 32, 4, 32, 32, 32); g.addColorStop(0, 'rgba(30,15,5,.55)'); g.addColorStop(1, 'rgba(30,15,5,0)');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
});
const shadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
function makeShadow(w, d) { const m = new THREE.Mesh(shadowGeo, shadowMat); m.scale.set(w, 1, d); m.position.y = 0.025; return m; }
function halo(color, size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 }));
  s.scale.set(size, size, 1); return s;
}

const OBS = {
  box:    { w: 1.25, h: 0.95, d: 1.25 },
  tower:  { w: 1.25, h: 1.75, d: 1.25 },
  plant:  { w: 1.0,  h: 1.6,  d: 1.0 },
  vacuum: { w: 1.4,  h: 0.42, d: 1.4, vz: 2.5 },
  bird:   { w: 1.3,  h: 0.6,  d: 1.0, lift: 0.75 },
  yarn:   { w: 0.95, h: 0.95, d: 0.95, vz: 8 }
};
function buildObstacle(type) {
  const g = new THREE.Group(); const d = OBS[type];
  const parts = {};
  if (type === 'box' || type === 'tower') {
    const n = type === 'tower' ? 2 : 1, bh = d.h / n;
    for (let i = 0; i < n; i++) {
      const w = d.w - (i ? 0.12 : 0);
      g.add(box(w, bh, w, '#d29c61', 0, bh * (i + 0.5), 0));
      g.add(box(0.26, bh + 0.02, w + 0.02, '#ead7ae', 0, bh * (i + 0.5), 0));
      g.add(box(w + 0.02, 0.06, w + 0.02, '#b5813f', 0, bh * (i + 1) - 0.03, 0));
    }
  } else if (type === 'plant') {
    g.add(cyl(0.5, 0.36, 0.7, '#c4673f', 0, 0.35, 0)); g.add(cyl(0.52, 0.52, 0.12, '#d97d52', 0, 0.72, 0));
    const lm = ['#3f9a58', '#2f7d46'];
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; const leaf = ball(0.2, lm[i % 2], Math.cos(a) * 0.28, 1.2, Math.sin(a) * 0.28, 1, 3.6, 1.5); leaf.rotation.set(Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55); g.add(leaf); }
    parts.sway = g;
  } else if (type === 'vacuum') {
    g.add(cyl(0.7, 0.7, 0.34, '#e8ebf2', 0, 0.2, 0, 28));
    g.add(cyl(0.72, 0.72, 0.1, '#4a4f5c', 0, 0.12, 0, 28));
    g.add(cyl(0.38, 0.38, 0.08, '#cfd5e2', 0, 0.4, 0.05, 20));
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: '#4cd964' })); led.position.set(0, 0.46, 0.05); g.add(led); parts.led = led;
  } else if (type === 'bird') {
    const body = ball(0.5, '#6aa9ff', 0, 1.05, 0, 1, 0.75, 1.0); g.add(body);
    g.add(ball(0.4, '#e1f0ff', 0, 0.9, 0.12, 1, 0.6, 1));
    g.add(ball(0.3, '#6aa9ff', 0, 1.35, 0.35, 1, 1, 1));
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.3, 8), mat('#ffb340')); beak.rotation.x = Math.PI / 2; beak.position.set(0, 1.32, 0.68); g.add(beak);
    for (const sx of [-1, 1]) { g.add(ball(0.06, '#1e1a28', sx * 0.14, 1.42, 0.62)); }
    const wl = box(0.7, 0.06, 0.45, '#4f87dc', -0.65, 1.1, 0), wr = box(0.7, 0.06, 0.45, '#4f87dc', 0.65, 1.1, 0);
    const pl = new THREE.Group(), pr = new THREE.Group(); pl.position.set(-0.3, 1.1, 0); pr.position.set(0.3, 1.1, 0);
    wl.position.set(-0.35, 0, 0); wr.position.set(0.35, 0, 0); pl.add(wl); pr.add(wr); g.add(pl, pr); parts.wl = pl; parts.wr = pr;
    g.add(box(0.3, 0.1, 0.5, '#4f87dc', 0, 1.0, -0.6));
  } else if (type === 'yarn') {
    const ball1 = new THREE.Group();
    ball1.add(ball(0.47, '#ee6c8f', 0, 0, 0, 1, 1, 1, 20));
    for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.02, 6, 24), mat('#ffd0dc')); t.rotation.set(i * 1.05, i * 0.7, 0); ball1.add(t); }
    ball1.position.y = 0.475; g.add(ball1); parts.roll = ball1;
    const thread = box(0.05, 0.05, 1.6, '#ee6c8f', 0.3, 0.05, -1.2); g.add(thread);
  }
  const sh = makeShadow(d.w * 1.4, d.d * 1.4); g.add(sh);
  if (d.lift) sh.scale.set(d.w * 1.1, 1, d.d * 1.1);
  g.userData.parts = parts;
  return g;
}
function fishMesh(gold) {
  const g = new THREE.Group();
  const body = gold ? '#ffc933' : '#78c3ee', dark = gold ? '#e69b12' : '#4a93c4', light = gold ? '#fff0a8' : '#d2eefc';
  const f = new THREE.Group();
  f.add(ball(0.32, body, 0, 0, 0, 1.55, 0.78, 0.55, 14));
  f.add(ball(0.26, light, 0.03, -0.07, 0, 1.3, 0.5, 0.5, 12));
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.34, 4), mat(dark)); tail.rotation.z = Math.PI / 2; tail.position.set(-0.62, 0, 0); tail.scale.set(1, 1, 0.4); f.add(tail);
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 3), mat(dark)); fin.position.set(0, 0.28, 0); fin.scale.set(1, 1, 0.4); f.add(fin);
  f.add(ball(0.06, '#1e1a28', 0.34, 0.06, 0.2)); f.add(ball(0.06, '#1e1a28', 0.34, 0.06, -0.2));
  if (gold) f.scale.setScalar(1.3);
  g.add(f); g.userData.fish = f;
  if (gold) g.add(halo('#ffd54a', 2.4));
  return g;
}
const heartGeo = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, -0.36);
  s.bezierCurveTo(-0.06, -0.3, -0.46, -0.04, -0.46, 0.16);
  s.bezierCurveTo(-0.46, 0.4, -0.2, 0.46, 0, 0.28);
  s.bezierCurveTo(0.2, 0.46, 0.46, 0.4, 0.46, 0.16);
  s.bezierCurveTo(0.46, -0.04, 0.06, -0.3, 0, -0.36);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 2 });
  geo.center(); return geo;
})();
function powerMesh(kind) {
  const g = new THREE.Group();
  if (kind === 'heart') {
    g.add(new THREE.Mesh(heartGeo, mat('#ff5a6e')));
    g.add(halo('#ff8fa3', 2.4));
  } else if (kind === 'tuna') {
    g.add(cyl(0.34, 0.34, 0.4, '#4f9fc9', 0, 0, 0, 20)); g.add(cyl(0.35, 0.35, 0.06, '#f2f5f8', 0, 0.22, 0, 20)); g.add(cyl(0.355, 0.355, 0.16, '#ffe9a8', 0, 0, 0, 20));
    g.add(halo('#c9a7ff', 2.6));
  } else {
    const tube = cyl(0.14, 0.14, 0.8, '#ff9a3d', 0, 0, 0, 14); tube.rotation.z = 0.6; g.add(tube);
    const cap = cyl(0.1, 0.1, 0.2, '#fff3e0', -0.22, 0.31, 0, 12); cap.rotation.z = 0.6; cap.position.set(-0.24, 0.34, 0); g.add(cap);
    const band = cyl(0.145, 0.145, 0.2, '#ffd9a8', 0, 0, 0, 14); band.rotation.z = 0.6; g.add(band);
    g.add(halo('#ffb066', 2.6));
  }
  return g;
}

/* ───────── 고양이 ───────── */
const FURS = [
  { id: 'cheese', name: '치즈', body: '#f0a04b', stripe: '#d27a24', belly: '#ffe8c8', ear: '#ffb3a7', eye: '#3f8a52', tabby: true },
  { id: 'black',  name: '까망', body: '#34333d', stripe: '#26252d', belly: '#4a4955', ear: '#d79aa8', eye: '#f2c230' },
  { id: 'white',  name: '하양', body: '#f6f3ee', stripe: '#dad5cd', belly: '#ffffff', ear: '#ffb8b8', eye: '#4aa3d6' },
  { id: 'gray',   name: '고등어', body: '#98a2ad', stripe: '#5c6670', belly: '#e0e4e9', ear: '#f0b5b5', eye: '#d9a82a', tabby: true },
  { id: 'calico', name: '삼색', body: '#f7f2ea', stripe: '#2f2c33', belly: '#ffffff', ear: '#ffb8b0', eye: '#3f8a52', patches: ['#ee9a44', '#2f2c33'] }
];
const profile = Object.assign({ name: '', fur: 'cheese', custom: '#c99a6b', photo: null, acc: 'bell' }, store.get('nyang3d.profile', {}));
/* 꾸미기: 지금까지 모은 생선 수만큼 열린다 */
const ACCS = [
  { id: 'none', name: '없음', cost: 0 },
  { id: 'bell', name: '방울 목걸이', cost: 0 },
  { id: 'ribbon', name: '리본', cost: 100 },
  { id: 'glasses', name: '선글라스', cost: 250 },
  { id: 'crown', name: '왕관', cost: 500 }
];
let totalFish = Number(store.get('nyang3d.totalFish', 0)) || 0;
const accUnlocked = (a) => totalFish >= a.cost;
if (!ACCS.some((a) => a.id === profile.acc && accUnlocked(a))) profile.acc = 'bell';
let best = Number(store.get('nyang3d.best', 0)) || 0;
let muted = !!store.get('nyang3d.muted', false);
let photoSource = null;     // 사진을 그린 canvas 또는 Image
if (profile.photo) { const im = new Image(); im.onload = () => { photoSource = im; syncMenu(); rebuildCat(); }; im.src = profile.photo; }

function shade(hex, amt) { const c = new THREE.Color(hex); return amt < 0 ? c.lerp(new THREE.Color('#000'), -amt) : c.lerp(new THREE.Color('#fff'), amt); }
function currentLook() {
  if (profile.fur === 'custom') {
    const b = profile.custom || '#c99a6b';
    return { body: b, stripe: '#' + shade(b, -0.28).getHexString(), belly: '#' + shade(b, 0.55).getHexString(), ear: '#ffb3a7', eye: '#3f8a52', tabby: true };
  }
  return FURS.find((f) => f.id === profile.fur) || FURS[0];
}
const catName = () => (profile.name || '').trim() || '나비';

function furBodyTex(look) {
  return canvasTex(512, 256, (c, w, h) => {
    c.fillStyle = look.body; c.fillRect(0, 0, w, h);
    if (look.patches) {
      c.fillStyle = look.patches[0]; c.beginPath(); c.ellipse(w * 0.72, h * 0.4, 70, 60, 0.3, 0, TAU); c.fill();
      c.fillStyle = look.patches[1]; c.beginPath(); c.ellipse(w * 0.93, h * 0.62, 50, 54, 0, 0, TAU); c.fill(); c.beginPath(); c.ellipse(w * 0.55, h * 0.78, 38, 46, 0, 0, TAU); c.fill();
      c.fillStyle = look.patches[0]; c.beginPath(); c.ellipse(w * 0.4, h * 0.24, 46, 40, 0, 0, TAU); c.fill();
    }
    if (look.tabby) {
      c.fillStyle = look.stripe;
      for (let y = 18; y < h; y += 34) { c.beginPath(); c.roundRect ? c.roundRect(w * 0.36, y, w * 0.62, 13, 6) : c.rect(w * 0.36, y, w * 0.62, 13); c.fill(); c.beginPath(); c.roundRect ? c.roundRect(0, y, w * 0.06, 13, 6) : c.rect(0, y, w * 0.06, 13); c.fill(); }
    }
    const g = c.createLinearGradient(w * 0.12, 0, w * 0.38, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    const bg = c.createLinearGradient(w * 0.1, 0, w * 0.4, 0);
    const bc = look.belly; bg.addColorStop(0, bc + '00'); bg.addColorStop(0.3, bc); bg.addColorStop(0.7, bc); bg.addColorStop(1, bc + '00');
    c.fillStyle = bg; c.fillRect(w * 0.1, 0, w * 0.3, h);
  });
}
function furHeadTex(look) {
  return canvasTex(256, 128, (c, w, h) => {
    c.fillStyle = look.body; c.fillRect(0, 0, w, h);
    const fx = w * 0.75;
    if (look.patches) {
      c.fillStyle = look.patches[0]; c.beginPath(); c.ellipse(fx - 26, h * 0.3, 34, 26, 0.2, 0, TAU); c.fill();
      c.fillStyle = look.patches[1]; c.beginPath(); c.ellipse(fx + 30, h * 0.32, 30, 24, 0, 0, TAU); c.fill();
    }
    if (look.tabby) {
      c.fillStyle = look.stripe;
      for (const dx of [-14, 0, 14]) { c.beginPath(); c.moveTo(fx + dx - 3, 0); c.lineTo(fx + dx + 3, 0); c.lineTo(fx + dx * 0.5, h * 0.3); c.closePath(); c.fill(); }
      for (const s of [-1, 1]) { c.beginPath(); c.roundRect ? c.roundRect(fx + s * 54 - 12, h * 0.42, 24, 6, 3) : c.rect(fx + s * 54 - 12, h * 0.42, 24, 6); c.fill(); }
    }
  });
}
function faceCapGeometry() {
  const R = 0.306, th = 1.0;
  const geo = new THREE.SphereGeometry(R, 32, 16, 0, TAU, 0, th);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, uv = geo.attributes.uv, rc = R * Math.sin(th);
  for (let i = 0; i < pos.count; i++) uv.setXY(i, 0.5 - pos.getX(i) / (2 * rc), 0.5 + pos.getY(i) / (2 * rc));
  return geo;
}
function photoTexture(src) {
  return canvasTex(256, 256, (c, w, h) => {
    const sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height, s = Math.min(sw, sh);
    c.drawImage(src, (sw - s) / 2, (sh - s) / 2, s, s, 0, 0, w, h);
  });
}

const TAIL_N = 14;
let catObj = null;
const catRoot = new THREE.Group(); scene.add(catRoot);
function disposeTree(o) { o.traverse((n) => { if (n.geometry) n.geometry.dispose(); if (n.material) { [].concat(n.material).forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); }); } }); }
function rebuildCat() {
  if (catObj) { catRoot.remove(catObj.rig); disposeTree(catObj.rig); }
  const look = currentLook();
  const rig = new THREE.Group();
  const bodyMat = new THREE.MeshLambertMaterial({ map: furBodyTex(look) });
  const headMat = new THREE.MeshLambertMaterial({ map: furHeadTex(look) });
  const limbMat = new THREE.MeshLambertMaterial({ color: look.patches ? '#ffffff' : look.body });
  const bodyGeo = new THREE.SphereGeometry(1, 28, 20).rotateX(Math.PI / 2);
  const body = new THREE.Mesh(bodyGeo, bodyMat); body.scale.set(0.36, 0.34, 0.66); body.position.set(0, 0.56, 0.08); rig.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 28, 18), headMat); head.position.set(0, 0.88, -0.58); rig.add(head);
  const earMat = (c) => new THREE.MeshLambertMaterial({ color: c });
  const earCols = look.patches ? look.patches : [look.body, look.body];
  [[-1, earCols[0]], [1, earCols[1]]].forEach(([s, col]) => {
    const e = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.26, 4), earMat(col)); e.position.set(s * 0.16, 1.14, -0.56); e.rotation.set(0, Math.PI / 4, -s * 0.22); rig.add(e);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.17, 4), earMat(look.ear)); inner.position.set(s * 0.16, 1.11, -0.6); inner.rotation.set(0, Math.PI / 4, -s * 0.22); rig.add(inner);
  });
  const face = new THREE.Group(); face.position.copy(head.position); rig.add(face);
  const eyes = new THREE.Group(); face.add(eyes);
  for (const s of [-1, 1]) {
    const eye = ball(0.075, look.eye, s * 0.125, 0.04, -0.262, 1, 1.2, 0.5, 14); eyes.add(eye);
    eyes.add(ball(0.04, '#14101a', s * 0.125, 0.04, -0.285, 0.7, 1.4, 0.4, 10));
    eyes.add(ball(0.02, '#ffffff', s * 0.14, 0.075, -0.292, 1, 1, 0.5, 8));
  }
  eyes.add(ball(0.1, look.belly, 0, -0.08, -0.255, 1.3, 0.8, 0.7, 14));
  eyes.add(ball(0.04, '#ff8fa3', 0, -0.03, -0.3, 1.2, 0.8, 0.8, 10));
  for (const s of [-1, 1]) for (const dy of [-0.02, -0.07]) {
    const wsk = box(0.34, 0.006, 0.006, '#ffffff', s * 0.24, -0.06 + dy, -0.28); wsk.rotation.z = s * (0.12 + dy * -3); wsk.material = new THREE.MeshBasicMaterial({ color: '#f4eee6' }); eyes.add(wsk);
  }
  if (look.tabby) {
    face.userData.stripes = true;
  }
  let photoMat = null, cap = null;
  if (photoSource) {
    photoMat = new THREE.MeshBasicMaterial({ map: photoTexture(photoSource), toneMapped: false });
    cap = new THREE.Mesh(faceCapGeometry(), photoMat); cap.position.copy(head.position); rig.add(cap);
    eyes.visible = false;
  }
  const legs = [];
  const legDefs = [[-0.2, -0.38], [0.2, -0.38], [-0.2, 0.5], [0.2, 0.5]];
  legDefs.forEach(([x, z], i) => {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.42, z);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.4, 10), limbMat); leg.position.y = -0.18; pivot.add(leg);
    const paw = ball(0.095, limbMat, 0, -0.38, -0.03, 1, 0.7, 1.3, 10); pivot.add(paw);
    rig.add(pivot); legs.push(pivot);
  });
  const tail = []; const tailMat = new THREE.MeshLambertMaterial({ color: look.body });
  const tipMat = look.tabby ? new THREE.MeshLambertMaterial({ color: look.stripe }) : tailMat;
  for (let i = 0; i < TAIL_N; i++) { const r = 0.08 - (i / TAIL_N) * 0.025; const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), i >= TAIL_N - 3 ? tipMat : tailMat); rig.add(m); tail.push(m); }
  addAccessory(rig, profile.acc);
  catObj = { rig, body, head, legs, tail, eyes, cap, photoMat };
  catRoot.add(rig);
}
function addAccessory(rig, id) {
  const g = new THREE.Group();
  if (id === 'bell') {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.035, 8, 24), mat('#e0453a'));
    collar.position.set(0, 0.72, -0.44); collar.rotation.x = Math.PI / 2 - 0.5; g.add(collar);
    g.add(ball(0.065, '#f3c33b', 0, 0.6, -0.63)); g.add(ball(0.016, '#7a5a10', 0, 0.56, -0.69));
  } else if (id === 'ribbon') {
    const c = '#ff6fa3';
    g.add(ball(0.05, c, -0.17, 1.12, -0.66));
    const l = ball(0.1, c, -0.27, 1.15, -0.66, 1, 0.6, 0.45); l.rotation.z = 0.5; g.add(l);
    const r = ball(0.1, c, -0.07, 1.17, -0.66, 1, 0.6, 0.45); r.rotation.z = -0.5; g.add(r);
  } else if (id === 'glasses') {
    const k = '#1d1b24';
    for (const s of [-1, 1]) {
      const lens = cyl(0.09, 0.09, 0.03, k, s * 0.125, 0.92, -0.865, 20); lens.rotation.x = Math.PI / 2; g.add(lens);
      g.add(box(0.02, 0.02, 0.32, k, s * 0.215, 0.95, -0.72));
    }
    g.add(box(0.08, 0.02, 0.02, k, 0, 0.94, -0.875));
  } else if (id === 'crown') {
    const gold = '#f3c33b';
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.12, 18, 1, true), new THREE.MeshLambertMaterial({ color: gold, side: THREE.DoubleSide }));
    band.position.set(0, 1.2, -0.58); g.add(band);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU, sp = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.11, 6), mat(gold));
      sp.position.set(Math.cos(a) * 0.15, 1.31, -0.58 + Math.sin(a) * 0.15); g.add(sp);
      g.add(ball(0.022, '#e0453a', Math.cos(a) * 0.158, 1.2, -0.58 + Math.sin(a) * 0.158, 1, 1, 1, 8));
    }
  }
  rig.add(g);
}

const catShadow = makeShadow(1.3, 1.9); scene.add(catShadow);
const magnetRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.035, 8, 40), new THREE.MeshBasicMaterial({ color: '#b48cff', transparent: true, opacity: 0.75 }));
magnetRing.visible = false; scene.add(magnetRing);
const dashGlow = halo('#ffc266', 4.2); dashGlow.visible = false; scene.add(dashGlow);

/* ───────── 입자 ───────── */
const PCOLORS = { white: '#ffffff', yellow: '#ffd23f', blue: '#bfe8ff', pink: '#ffb0c0', orange: '#ffb066', purple: '#c9a7ff', dust: '#f1e1cc', gold: '#ffe066' };
const pMats = {}; for (const k in PCOLORS) pMats[k] = new THREE.MeshBasicMaterial({ color: PCOLORS[k], transparent: true });
const pGeo = new THREE.OctahedronGeometry(0.1, 0);
const pool = [];
for (let i = 0; i < 90; i++) { const m = new THREE.Mesh(pGeo, pMats.white); m.visible = false; scene.add(m); pool.push({ m, life: 0, max: 1, v: new THREE.Vector3(), g: 0, s: 1 }); }
let poolIdx = 0;
function burst(x, y, z, n, color, speed = 4, grav = 8, size = 1) {
  for (let i = 0; i < n; i++) {
    const p = pool[poolIdx++ % pool.length];
    p.m.material = pMats[color]; p.m.visible = true; p.m.position.set(x, y, z);
    p.v.set(rand(-1, 1), rand(0.2, 1.2), rand(-1, 1)).multiplyScalar(speed * rand(0.5, 1));
    p.life = p.max = rand(0.35, 0.7); p.g = grav; p.s = size * rand(0.6, 1.4);
  }
}
function updateParticles(dt) {
  for (const p of pool) {
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) { p.m.visible = false; continue; }
    p.v.y -= p.g * dt; p.m.position.addScaledVector(p.v, dt);
    const k = p.life / p.max; p.m.scale.setScalar(p.s * (0.4 + k * 0.8)); p.m.rotation.x += dt * 6; p.m.rotation.y += dt * 5;
    p.m.material.opacity = Math.min(1, k * 1.5);
  }
}
const floaterBox = $('#floaters');
const _v = new THREE.Vector3();
function floatText(pos, text, color) {
  _v.copy(pos).project(camera);
  const el = document.createElement('div'); el.className = 'fl'; el.textContent = text; if (color) el.style.color = color;
  el.style.left = ((_v.x * 0.5 + 0.5) * innerWidth) + 'px'; el.style.top = ((-_v.y * 0.5 + 0.5) * innerHeight) + 'px';
  floaterBox.appendChild(el); setTimeout(() => el.remove(), 950);
}

/* ───────── 소리 ───────── */
let actx = null, master = null;
function audioInit() {
  try {
    if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    actx = new AC(); master = actx.createGain(); master.gain.value = 0.3; master.connect(actx.destination);
  } catch (e) { actx = null; }
}
function tone(f, dur, type, vol, to, delay) {
  if (!actx || muted) return;
  const t0 = actx.currentTime + (delay || 0), o = actx.createOscillator(), gn = actx.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0); if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  gn.gain.setValueAtTime(0.0001, t0); gn.gain.exponentialRampToValueAtTime(vol || 0.3, t0 + 0.012); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(gn); gn.connect(master); o.start(t0); o.stop(t0 + dur + 0.03);
}
function noise(dur, vol) {
  if (!actx || muted) return;
  const n = Math.floor(actx.sampleRate * dur), buf = actx.createBuffer(1, n, actx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = actx.createBufferSource(), gn = actx.createGain(); s.buffer = buf; gn.gain.value = vol || 0.3; s.connect(gn); gn.connect(master); s.start();
}
const sfx = {
  jump() { tone(330, 0.14, 'triangle', 0.28, 640); },
  jump2() { tone(480, 0.14, 'triangle', 0.26, 860); },
  swish() { tone(600, 0.08, 'sine', 0.12, 900); },
  slide() { noise(0.12, 0.12); },
  fish(c) { const b = 760 + Math.min(c, 24) * 22; tone(b, 0.09, 'triangle', 0.3); tone(b * 1.5, 0.12, 'triangle', 0.26, null, 0.06); },
  gold() { [880, 1100, 1320, 1760].forEach((f, i) => tone(f, 0.16, 'sine', 0.3, null, i * 0.07)); },
  hit() { noise(0.25, 0.4); tone(220, 0.3, 'sawtooth', 0.3, 70); },
  power() { [520, 780, 1040].forEach((f, i) => tone(f, 0.14, 'square', 0.16, null, i * 0.06)); },
  heart() { [660, 880, 1320].forEach((f, i) => tone(f, 0.13, 'sine', 0.3, null, i * 0.09)); },
  smash() { noise(0.14, 0.3); tone(520, 0.1, 'square', 0.16, 240); },
  meow() { tone(520, 0.14, 'triangle', 0.26, 860); tone(860, 0.26, 'triangle', 0.22, 420, 0.1); },
  sad() { tone(540, 0.25, 'triangle', 0.24, 380); tone(380, 0.4, 'triangle', 0.22, 250, 0.2); },
  tick() { tone(660, 0.12, 'sine', 0.26); },
  go() { tone(880, 0.1, 'square', 0.16); tone(1320, 0.28, 'square', 0.15, null, 0.08); },
  stage() { [660, 880, 1100, 1320].forEach((f, i) => tone(f, 0.12, 'triangle', 0.22, null, i * 0.06)); }
};
function buzz(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* 진동을 못 쓰는 기기 */ } }

/* 배경 음악: 달리는 동안만 흐르는 짧은 4마디 반복 */
const MEL = [7, -1, 4, 7, 12, -1, 9, 7, 9, -1, 4, 9, 7, -1, 4, 2, 5, -1, 9, 5, 12, -1, 9, 5, 7, -1, 11, 7, 14, 12, 11, 7];
const BASS = [130.81, 130.81, 110, 110, 87.31, 87.31, 98, 98];
const music = { next: 0, step: 0 };
function musicTick() {
  if (!actx || muted || state !== 'playing' || countT > 0) { music.next = 0; return; }
  const now = actx.currentTime;
  if (music.next < now) music.next = now + 0.05;
  const beat = 0.2 / clamp(speed / 20, 0.9, 1.25);
  while (music.next < now + 0.15) {
    const s = music.step % 32, m = MEL[s], d = music.next - now;
    if (m >= 0) tone(523.25 * Math.pow(2, m / 12), 0.15, 'triangle', 0.05, null, d);
    if (s % 4 === 0) tone(BASS[s / 4], 0.36, 'sine', 0.1, null, d);
    music.next += beat; music.step++;
  }
}
setInterval(musicTick, 40);

/* ───────── 게임 상태 ───────── */
let state = 'loading';      // loading | menu | playing | paused | dying | over
let T = 0, dist = 0, speed = BASE_SPEED, bonus = 0, fishCount = 0, combo = 0, comboT = 0, lives = 3, healCount = 0;
let obstacles = [], items = [];
let nextAt = 50, patCount = 0, lastPower = -99, shake = 0, jumpBuf = 0, dyingT = 0, overT = 0, hintT = 0, introT = 0;
let newRecord = false, camK = 0, camTarget = 0;
let countT = 0, lastCount = -1, stage = 1, bannerT = 0, lastHeart = -99;
const power = { magnet: 0, dash: 0 };
const keys = { down: false, left: false, right: false };
const cat = { x: 0, vx: 0, lane: 1, y: 0, vy: 0, ground: true, jumps: 0, slide: 0, inv: 0, runT: 0, lean: 0, fall: 0 };
const score = () => Math.floor(dist / 2) + bonus;

function reset() {
  T = 0; dist = 0; speed = BASE_SPEED; bonus = 0; fishCount = 0; combo = 0; comboT = 0; lives = 3; healCount = 0;
  for (const o of obstacles) scene.remove(o.mesh); for (const it of items) scene.remove(it.mesh);
  obstacles = []; items = []; nextAt = 50; patCount = 0; lastPower = -99; shake = 0; jumpBuf = 0; dyingT = 0; hintT = 5; newRecord = false; introT = 0;
  countT = COUNT_STEP * 3; lastCount = -1; stage = 1; bannerT = 0; lastHeart = -99; $('#banner').hidden = true;
  power.magnet = 0; power.dash = 0; releaseAll();
  Object.assign(cat, { x: 0, vx: 0, lane: 1, y: 0, vy: 0, ground: true, jumps: 0, slide: 0, inv: 0, lean: 0, fall: 0 });
}

/* ───────── 입력 ───────── */
function jump() {
  if (state !== 'playing') return;
  if (cat.jumps >= 2) { jumpBuf = 0.12; return; }
  const first = cat.jumps === 0;
  cat.vy = first ? JUMP_V : JUMP_V2; cat.ground = false; cat.slide = 0; cat.jumps++;
  (first ? sfx.jump : sfx.jump2)();
  burst(cat.x, cat.y + 0.1, 0.2, first ? 6 : 9, 'dust', 3, 6, 1.2);
}
function duck(fixed) {
  if (state !== 'playing') return;
  if (cat.ground) { cat.slide = fixed ? 0.65 : 0.5; sfx.slide(); } else cat.vy = Math.min(cat.vy, 0) - 16;
}
function endDuck() { keys.down = false; }
addEventListener('keydown', (e) => {
  const t = e.target;
  if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) { if (e.code === 'Enter' && t.id === 'nameInput') t.blur(); return; }
  const c = e.code;
  if (c === 'KeyM') { toggleMute(); return; }
  if (state === 'playing') {
    if (c === 'Space' || c === 'ArrowUp' || c === 'KeyW') { if (!e.repeat) jump(); e.preventDefault(); }
    else if (c === 'ArrowDown' || c === 'KeyS') { if (!keys.down) { keys.down = true; duck(false); } e.preventDefault(); }
    else if (c === 'ArrowLeft' || c === 'KeyA') { keys.left = true; e.preventDefault(); }
    else if (c === 'ArrowRight' || c === 'KeyD') { keys.right = true; e.preventDefault(); }
    else if (c === 'KeyP' || c === 'Escape') pauseGame();
  } else if (state === 'paused') {
    if (c === 'KeyP' || c === 'Escape' || c === 'Enter') { resumeGame(); e.preventDefault(); }
  } else if (state === 'menu') {
    if ((c === 'Enter' || c === 'Space') && (t === document.body || !t || t.tagName === 'DIV')) { startGame(); e.preventDefault(); }
  } else if (state === 'over') {
    if ((c === 'Enter' || c === 'Space') && overT > 0.6) { startGame(); e.preventDefault(); }
  }
});
addEventListener('keyup', (e) => {
  if (e.code === 'ArrowDown' || e.code === 'KeyS') endDuck();
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
});
addEventListener('blur', () => releaseAll());
document.addEventListener('visibilitychange', () => { if (document.hidden) { releaseAll(); if (state === 'playing') pauseGame(); } });

/* 왼쪽 조이스틱: 누른 자리에 나타나고, 좌우로 민 만큼 고양이가 움직인다 */
const joy = { id: null, cx: 0, axis: 0 };
const joyZone = $('#joyZone'), joyBase = $('#joyBase'), joyKnob = $('#joyKnob');
const JOY_R = 50;
function joyReset() {
  joy.id = null; joy.axis = 0; joyKnob.style.transform = '';
  joyBase.classList.remove('on'); joyBase.style.left = ''; joyBase.style.top = ''; joyBase.style.bottom = '';
}
function joyMove(e) {
  if (e.pointerId !== joy.id) return;
  const dx = clamp(e.clientX - joy.cx, -JOY_R, JOY_R);
  joyKnob.style.transform = `translateX(${dx}px)`;
  const v = dx / JOY_R, dead = 0.12;
  joy.axis = Math.abs(v) < dead ? 0 : Math.sign(v) * (Math.abs(v) - dead) / (1 - dead);
}
joyZone.addEventListener('pointerdown', (e) => {
  if (joy.id !== null) return;
  e.preventDefault(); audioInit();
  joy.id = e.pointerId;
  try { joyZone.setPointerCapture(e.pointerId); } catch (x) { /* 무시 */ }
  const r = joyZone.getBoundingClientRect(), bw = joyBase.offsetWidth, bh = joyBase.offsetHeight;
  const x = clamp(e.clientX - r.left, bw / 2 + 6, r.width - bw / 2 - 6), y = clamp(e.clientY - r.top, bh / 2 + 30, r.height - bh / 2 - 6);
  joyBase.style.left = (x - bw / 2) + 'px'; joyBase.style.top = (y - bh / 2) + 'px'; joyBase.style.bottom = 'auto';
  joy.cx = e.clientX; joyBase.classList.add('on'); joyMove(e);
});
joyZone.addEventListener('pointermove', joyMove);
const joyEnd = (e) => { if (e.pointerId === joy.id) joyReset(); };
joyZone.addEventListener('pointerup', joyEnd); joyZone.addEventListener('pointercancel', joyEnd); joyZone.addEventListener('lostpointercapture', joyEnd);

/* 오른쪽 버튼: 점프(공중에서 한 번 더), 숙이기(누르는 동안 계속) */
function holdButton(el, onDown, onUp) {
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation(); audioInit();
    try { el.setPointerCapture(e.pointerId); } catch (x) { /* 무시 */ }
    el.classList.add('down'); onDown();
  });
  const up = () => { if (!el.classList.contains('down')) return; el.classList.remove('down'); onUp(); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
holdButton($('#bJump'), () => jump(), () => {});
holdButton($('#bDuck'), () => { keys.down = true; duck(false); }, endDuck);
function releaseAll() { keys.down = false; keys.left = false; keys.right = false; joyReset(); }
// 손가락으로 한 번이라도 누르면 화면 조작 버튼을 보여 준다
addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') app.classList.add('touchui'); }, { capture: true });
const usingTouch = () => app.classList.contains('touchui');
function steerAxis() { return joy.axis !== 0 ? joy.axis : (keys.right ? 1 : 0) - (keys.left ? 1 : 0); }

/* ───────── 화면 전환·메뉴 ───────── */
const show = (sel, on) => { $(sel).hidden = !on; };
function toMenu() {
  state = 'menu'; camTarget = 0;
  for (const o of obstacles) scene.remove(o.mesh); for (const it of items) scene.remove(it.mesh);
  obstacles = []; items = []; power.magnet = 0; power.dash = 0;
  app.classList.remove('playing'); releaseAll();
  show('#hud', false); show('#menu', true); show('#pause', false); show('#over', false);
  syncMenu(); resetMenuCat();
}
function startGame() {
  if (state === 'playing' || state === 'dying' || state === 'loading') return;
  audioInit(); reset(); state = 'playing'; camTarget = 1; app.classList.add('playing');
  show('#menu', false); show('#pause', false); show('#over', false); show('#hud', true);
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  sfx.meow();
}
function pauseGame() {
  if (state !== 'playing') return;
  endDuck(); state = 'paused';
  $('#pauseName').textContent = catName() + ' · 숨 고르는 중';
  show('#pause', true); $('#btnResume').focus({ preventScroll: true });
}
function resumeGame() {
  if (state !== 'paused') return;
  state = 'playing'; show('#pause', false);
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
}
function toggleMute() { muted = !muted; store.set('nyang3d.muted', muted); syncMute(); }
function syncMute() {
  $('#btnMute').setAttribute('aria-label', muted ? '소리 켜기' : '소리 끄기');
  $('#muteIcon').setAttribute('d', muted
    ? 'M4 9v6h4l5 4V5L8 9H4zm12.3 1.3 1.4-1.4 2.3 2.3 2.3-2.3 1.4 1.4-2.3 2.3 2.3 2.3-1.4 1.4-2.3-2.3-2.3 2.3-1.4-1.4 2.3-2.3-2.3-2.3z'
    : 'M4 9v6h4l5 4V5L8 9H4zm11.5 3a4 4 0 0 0-2-3.5v7a4 4 0 0 0 2-3.5zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z');
}
$('#btnPause').addEventListener('click', () => (state === 'paused' ? resumeGame() : pauseGame()));
$('#btnMute').addEventListener('click', toggleMute);
$('#btnStart').addEventListener('click', startGame);
$('#btnResume').addEventListener('click', resumeGame);
$('#btnPauseMenu').addEventListener('click', toMenu);
$('#btnAgain').addEventListener('click', startGame);
$('#btnChange').addEventListener('click', toMenu);

const swatchBox = $('#swatches');
function buildSwatches() {
  swatchBox.textContent = '';
  FURS.forEach((f) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'swatch'; b.dataset.id = f.id;
    b.style.background = `linear-gradient(135deg, ${f.body} 55%, ${f.stripe} 55%)`;
    b.setAttribute('role', 'radio'); b.setAttribute('aria-label', f.name); b.title = f.name;
    b.addEventListener('click', () => { profile.fur = f.id; saveProfile(); syncMenu(); rebuildCat(); });
    swatchBox.appendChild(b);
  });
  const lab = document.createElement('label'); lab.className = 'swatch custom'; lab.title = '직접 고르기'; lab.dataset.id = 'custom';
  lab.setAttribute('role', 'radio'); lab.setAttribute('aria-label', '직접 고르기');
  const inp = document.createElement('input'); inp.type = 'color'; inp.id = 'customColor'; inp.setAttribute('aria-label', '털 색깔 직접 고르기');
  let t = 0;
  inp.addEventListener('input', () => { profile.custom = inp.value; profile.fur = 'custom'; saveProfile(); syncMenu(); clearTimeout(t); t = setTimeout(rebuildCat, 120); });
  lab.appendChild(inp); swatchBox.appendChild(lab);
}
$('#btnCustom').addEventListener('click', () => {
  const open = !$('#menu').classList.contains('open');
  $('#menu').classList.toggle('open', open);
  $('#btnCustom').setAttribute('aria-expanded', String(open));
  $('#btnCustom').textContent = open ? '꾸미기 접기' : '고양이 꾸미기 (이름·털색·사진·소품)';
});
const accBox = $('#accs');
function buildAccs() {
  accBox.textContent = '';
  ACCS.forEach((a) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.dataset.id = a.id; b.setAttribute('role', 'radio');
    b.addEventListener('click', () => { if (!accUnlocked(a)) return; profile.acc = a.id; saveProfile(); syncMenu(); rebuildCat(); });
    accBox.appendChild(b);
  });
}
function saveProfile() { store.set('nyang3d.profile', profile); }
function syncMenu() {
  swatchBox.querySelectorAll('.swatch').forEach((el) => el.setAttribute('aria-checked', String(el.dataset.id === profile.fur)));
  const custom = swatchBox.querySelector('.custom');
  if (custom) { custom.style.setProperty('--c', profile.custom || '#c99a6b'); const i = custom.querySelector('input'); if (i && i.value !== profile.custom) i.value = profile.custom || '#c99a6b'; }
  const has = !!(photoSource && profile.photo);
  $('#thumb').hidden = !has; if (has) $('#thumb').style.backgroundImage = `url("${profile.photo}")`;
  $('#photoClear').hidden = !has; $('#photoLbl').textContent = has ? '사진 바꾸기' : '사진 고르기';
  const ni = $('#nameInput'); if (ni.value !== profile.name) ni.value = profile.name || '';
  if (coarse) $('#howto').textContent = '왼쪽 조이스틱을 좌우로 밀어서 움직이고, 오른쪽 버튼으로 점프(공중에서 한 번 더)와 숙이기를 해요.';
  accBox.querySelectorAll('.chip').forEach((el) => {
    const a = ACCS.find((x) => x.id === el.dataset.id), ok = accUnlocked(a);
    el.textContent = ok ? a.name : `${a.name} · 생선 ${a.cost}`;
    el.classList.toggle('locked', !ok); el.setAttribute('aria-disabled', String(!ok)); el.setAttribute('aria-checked', String(profile.acc === a.id));
  });
  const nextA = ACCS.find((a) => !accUnlocked(a));
  $('#accHint').textContent = `지금까지 모은 생선 ${totalFish}마리` + (nextA ? ` · ${nextA.name}까지 ${nextA.cost - totalFish}마리` : ' · 꾸미기를 모두 열었어요');
  $('#bestLine').innerHTML = best > 0 ? `최고 점수 <b>${best}</b>` : '아직 기록이 없어요. 첫 기록을 세워 보세요.';
}
$('#nameInput').addEventListener('input', (e) => { profile.name = e.target.value.slice(0, 8); saveProfile(); });
$('#photo').addEventListener('change', (e) => {
  const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
  const rd = new FileReader();
  rd.onload = () => {
    const im = new Image();
    im.onload = () => {
      const s = Math.min(im.width, im.height), c = document.createElement('canvas'); c.width = c.height = 192;
      c.getContext('2d').drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, 192, 192);
      profile.photo = c.toDataURL('image/jpeg', 0.84); photoSource = c; saveProfile(); syncMenu(); rebuildCat();
    };
    im.src = rd.result;
  };
  rd.readAsDataURL(f);
});
$('#photoClear').addEventListener('click', () => { profile.photo = null; photoSource = null; saveProfile(); syncMenu(); rebuildCat(); });

/* ───────── 장애물 배치 ───────── */
function addFish(x, y, z, gold) {
  const mesh = fishMesh(gold); mesh.position.set(x, y, z); scene.add(mesh);
  items.push({ k: gold ? 'gold' : 'fish', x, y, z, mesh, t: rand(0, TAU) });
}
function addPower(kind, lane, z) {
  const mesh = powerMesh(kind); mesh.position.set(LANES[lane], 0.9, z); scene.add(mesh);
  items.push({ k: kind, x: LANES[lane], y: 0.9, z, mesh, t: 0 });
}
function addObs(type, lane, z) {
  const d = OBS[type], mesh = buildObstacle(type);
  mesh.position.set(LANES[lane], 0, z); scene.add(mesh);
  const o = { type, x: LANES[lane], z, w: d.w, h: d.h, d: d.d, y0: d.lift || 0, vz: d.vz || 0, mesh, t: rand(0, 6), dead: false };
  obstacles.push(o); return o;
}
function fishArc(lane, z0, len, n, peak, gold) {
  for (let i = 0; i < n; i++) { const t = n === 1 ? 0.5 : i / (n - 1); addFish(LANES[lane], 0.62 + Math.sin(t * Math.PI) * peak, z0 - t * len, gold); }
}
const SAFE = { line: 1, snake: 1, high: 1, goldRain: 1 };
const GROUND_TYPES = ['box', 'plant', 'tower', 'vacuum'];
const PAT = {
  line(z) { const l = randInt(0, 2), n = randInt(6, 9); for (let i = 0; i < n; i++) addFish(LANES[l], 0.6, z - i * 1.6); return n * 1.6; },
  snake(z) { let l = randInt(0, 2); const n = 9; for (let i = 0; i < n; i++) { addFish(LANES[l], 0.6, z - i * 2.1); if (i % 2 === 1) l = clamp(l + pick([-1, 1]), 0, 2); } return n * 2.1; },
  high(z) { const l = randInt(0, 2), n = randInt(5, 7), gold = Math.random() < 0.3; for (let i = 0; i < n; i++) addFish(LANES[l], 2.0, z - i * 1.6, gold && i % 2 === 1); return n * 1.6; },
  goldRain(z) { fishArc(randInt(0, 2), z, 9, 5, 1.6, true); return 9; },
  jumpOver(z) {
    const l = randInt(0, 2), type = pick(GROUND_TYPES), len = Math.max(10, speed * 0.72);
    fishArc(l, z, len, Math.round(len / 1.5), 1.7); addObs(type, l, z - len / 2); return len;
  },
  blockers(z) {
    const free = randInt(0, 2), types = [pick(GROUND_TYPES), pick(GROUND_TYPES)]; let k = 0;
    for (let l = 0; l < 3; l++) { if (l === free) continue; addObs(types[k++], l, z - 4); }
    for (let i = 0; i < 7; i++) addFish(LANES[free], 0.6, z - i * 1.7);
    return 12;
  },
  wall(z) {
    for (let l = 0; l < 3; l++) addObs('box', l, z - 5);
    const len = Math.max(10, speed * 0.72); fishArc(1, z + 1, len, Math.round(len / 1.5), 1.7); return len + 1;
  },
  birdRow(z) {
    const lanes = Math.random() < 0.5 ? [0, 1, 2] : [randInt(0, 2)];
    lanes.forEach((l) => addObs('bird', l, z - 4));
    for (const l of lanes) for (let i = 0; i < 4; i++) addFish(LANES[l], 0.42, z - 2 - i * 1.5);
    return 9;
  },
  yarn(z) {
    const l = randInt(0, 2), len = Math.max(10, speed * 0.72);
    fishArc(l, z, len, Math.round(len / 1.5), 1.6); addObs('yarn', l, z - len); return len + 2;
  }
};
function pickPattern() {
  if (patCount === 0) return 'line';
  if (patCount === 1) return 'jumpOver';
  const m = dist;
  const pool = ['line', 'snake', 'high', 'jumpOver', 'jumpOver', 'blockers', 'birdRow'];
  if (m > 140) pool.push('blockers', 'wall');
  if (m > 260) pool.push('yarn', 'birdRow');
  if (m > 420) pool.push('wall', 'yarn', 'blockers');
  if (m > 100 && Math.random() < 0.08) return 'goldRain';
  return pick(pool);
}
function spawn() {
  const name = pickPattern(), len = PAT[name](SPAWN_Z);
  const gap = SAFE[name] ? rand(5, 9) : rand(8, 12) * (1 - Math.min(0.25, dist / 2400)) + speed * 0.4;
  if (!SAFE[name] && T - lastPower > 16 && Math.random() < 0.3) { addPower(Math.random() < 0.55 ? 'tuna' : 'churu', randInt(0, 2), SPAWN_Z - len - gap * 0.5); lastPower = T; }
  else if (!SAFE[name] && lives < 3 && T - lastHeart > 18 && Math.random() < 0.2) { addPower('heart', randInt(0, 2), SPAWN_Z - len - gap * 0.5); lastHeart = T; }
  patCount++; nextAt = dist + len + gap;
}

/* ───────── 충돌과 효과 ───────── */
const catCenter = () => new THREE.Vector3(cat.x, cat.y + (cat.slide > 0 && cat.ground ? 0.28 : 0.55), 0);
function hurt(o) {
  lives--; combo = 0; comboT = 0; cat.inv = 1.7; shake = reduceMotion ? 0 : 0.45; sfx.hit(); buzz(lives <= 0 ? [80, 60, 120] : 70);
  burst(cat.x, cat.y + 0.9, 0, 12, 'yellow', 5, 10, 1.3);
  const f = $('#flash'); f.style.transition = 'none'; f.style.opacity = reduceMotion ? '0' : '0.35'; requestAnimationFrame(() => { f.style.transition = ''; f.style.opacity = '0'; });
  if (lives <= 0) { dying(); return; }
  cat.vy = 7; cat.ground = false; cat.jumps = 1; cat.slide = 0;
}
function smash(o) {
  o.dead = true; bonus += 5; shake = reduceMotion ? 0 : 0.18; sfx.smash();
  burst(o.x, o.y0 + o.h / 2, o.z, 14, 'gold', 6, 9, 1.2); burst(o.x, o.y0 + 0.3, o.z, 8, 'dust', 4, 8, 1.4);
  floatText(new THREE.Vector3(o.x, o.y0 + o.h, o.z), '+5', '#ffe08a');
}
function dying() {
  state = 'dying'; dyingT = 0; endDuck(); power.dash = 0; power.magnet = 0;
  cat.vy = 8; cat.ground = false; cat.slide = 0;
  const s = score(); if (s > best) { best = s; newRecord = true; store.set('nyang3d.best', best); }
  sfx.sad();
}
function showResult() {
  state = 'over'; overT = 0;
  const s = score();
  $('#oScore').textContent = s; $('#oFish').textContent = fishCount; $('#oDist').textContent = Math.floor(dist); $('#oBest').textContent = best; $('#oNew').hidden = !newRecord;
  const msg = s < 150 ? '몸풀기로 딱 좋았어요.' : s < 450 ? '점점 빨라지고 있어요.' : s < 1000 ? '사냥 감각이 살아났어요.' : '전설의 생선 사냥꾼이에요.';
  $('#oMsg').textContent = catName() + '의 오늘 기록 · ' + msg;
  const before = totalFish; totalFish += fishCount; store.set('nyang3d.totalFish', totalFish);
  const opened = ACCS.filter((a) => a.cost > before && a.cost <= totalFish), nextA = ACCS.find((a) => totalFish < a.cost);
  const un = $('#oUnlock');
  un.textContent = opened.length ? `새 꾸미기가 열렸어요: ${opened.map((a) => a.name).join(', ')}! '고양이 바꾸기'에서 골라 보세요.`
    : nextA ? `지금까지 모은 생선 ${totalFish}마리 · ${nextA.name}까지 ${nextA.cost - totalFish}마리 남았어요`
    : `지금까지 모은 생선 ${totalFish}마리 · 꾸미기를 모두 열었어요`;
  un.classList.toggle('new', opened.length > 0);
  app.classList.remove('playing'); releaseAll();
  show('#hud', false); show('#over', true); $('#btnAgain').focus({ preventScroll: true });
}
function collect(it) {
  const pos = new THREE.Vector3(it.x, it.y, it.z);
  if (it.k === 'fish' || it.k === 'gold') {
    const gold = it.k === 'gold'; combo++; comboT = 2.0;
    const mult = 1 + Math.min(3, Math.floor(combo / 10)), pts = (gold ? 50 : 10) * mult;
    bonus += pts; fishCount++;
    if (gold) sfx.gold(); else sfx.fish(combo);
    burst(it.x, it.y, it.z, gold ? 12 : 6, gold ? 'gold' : 'blue', 4, 7, gold ? 1.3 : 1);
    floatText(pos, '+' + pts, gold ? '#ffd23f' : '#fff');
    if (++healCount >= 30) { healCount = 0; if (lives < 3) { lives++; sfx.heart(); floatText(new THREE.Vector3(cat.x, cat.y + 2, 0), '하트 +1', '#ff7a8a'); } }
  } else if (it.k === 'heart') {
    if (lives < 3) lives++;
    sfx.heart(); buzz(25); burst(it.x, it.y, it.z, 14, 'pink', 5, 6, 1.3); floatText(pos, '하트 +1', '#ff8fa3');
  } else if (it.k === 'tuna') {
    power.magnet = 6.5; sfx.power(); buzz(20); burst(it.x, it.y, it.z, 16, 'purple', 5, 6, 1.3); floatText(pos, '자석 6초', '#d9c2ff');
  } else {
    power.dash = 5; cat.inv = Math.max(cat.inv, 0.2); sfx.power(); burst(it.x, it.y, it.z, 18, 'orange', 6, 6, 1.3); floatText(pos, '츄르 대시!', '#ffc58a');
  }
}
function overlap1(a0, a1, b0, b1) { return a0 < b1 && a1 > b0; }

/* ───────── 업데이트 ───────── */
let dustT = 0;
function updateCatPhysics(dt) {
  const target = steerAxis() * STEER * (power.dash > 0 ? 1.15 : 1);
  cat.vx += (target - cat.vx) * (1 - Math.exp(-14 * dt));
  cat.x += cat.vx * dt;
  if (cat.x > XMAX) { cat.x = XMAX; cat.vx = Math.min(cat.vx, 0); } else if (cat.x < -XMAX) { cat.x = -XMAX; cat.vx = Math.max(cat.vx, 0); }
  cat.lean = cat.vx * 0.2;
  cat.lane = cat.x < -LANE / 2 ? 0 : cat.x > LANE / 2 ? 2 : 1;
  if (!cat.ground) {
    cat.vy -= GRAV * dt; cat.y += cat.vy * dt;
    if (cat.y <= 0) {
      cat.y = 0; cat.vy = 0; cat.ground = true; cat.jumps = 0; burst(cat.x, 0.1, 0.2, 6, 'dust', 3, 6, 1.2);
      if (jumpBuf > 0) { jumpBuf = 0; jump(); } else if (keys.down) cat.slide = 0.5;
    }
  }
  jumpBuf = Math.max(0, jumpBuf - dt);
  if (cat.slide > 0) { cat.slide -= dt; if (keys.down && cat.ground) cat.slide = Math.max(cat.slide, 0.12); }
  cat.inv = Math.max(0, cat.inv - dt);
}
const controlsLine = () => (usingTouch()
  ? '왼쪽 조이스틱으로 좌우 이동 · 오른쪽 버튼으로 점프·숙이기'
  : '← → 누르고 있으면 좌우 이동 · Space 점프 · ↓ 숙이기');
function showBanner(main, sub, dur) {
  const el = $('#banner'), s = $('#bannerSub');
  $('#bannerMain').textContent = main; s.textContent = sub || ''; s.hidden = !sub;
  el.hidden = false; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  bannerT = dur || 0.9;
}
function update(dt) {
  if (countT > 0) {
    // 출발 전 카운트다운: 세상은 멈추고 좌우 이동만 연습할 수 있다
    countT -= dt; speed = 0; cat.runT += dt * 0.35; updateCatPhysics(dt);
    const n = countT > 0 ? Math.ceil(countT / COUNT_STEP) : 0;
    if (n !== lastCount) {
      lastCount = n;
      if (n > 0) { showBanner(String(n), controlsLine(), COUNT_STEP + 0.1); sfx.tick(); }
      else { showBanner('출발!', '', 0.8); sfx.go(); }
    }
    return;
  }
  T += dt; introT += dt;
  const dashOn = power.dash > 0;
  const ramp = clamp(0.35 + introT / 1.2, 0.35, 1);
  speed = Math.min(MAX_SPEED, BASE_SPEED + T * 0.28) * (dashOn ? 1.6 : 1) * ramp;
  dist += speed * dt; hintT = Math.max(0, hintT - dt);
  cat.runT += dt * (0.9 + speed / 40);
  const st = 1 + Math.floor(dist / 400);
  if (st > stage) { stage = st; showBanner('스테이지 ' + st, '조금 더 빨라져요!', 1.5); sfx.stage(); }
  updateCatPhysics(dt);
  comboT -= dt; if (comboT <= 0) combo = 0;
  power.magnet = Math.max(0, power.magnet - dt);
  if (power.dash > 0) { power.dash -= dt; if (power.dash <= 0) cat.inv = Math.max(cat.inv, 0.8); }
  dustT -= dt;
  if (cat.ground && dustT <= 0) { dustT = cat.slide > 0 ? 0.04 : 0.12; burst(cat.x, 0.06, 0.6, 1, 'dust', 2, 4, 1); }
  while (dist >= nextAt) spawn();

  const sl = cat.slide > 0 && cat.ground, ch = sl ? 0.45 : 1.0;
  const cx0 = cat.x - 0.36, cx1 = cat.x + 0.36, cy0 = cat.y + 0.02, cy1 = cat.y + ch, cz0 = -0.5, cz1 = 0.5;
  for (const o of obstacles) {
    o.z += (speed + o.vz) * dt; o.t += dt; o.mesh.position.z = o.z;
    const pr = o.mesh.userData.parts;
    if (o.type === 'yarn') pr.roll.rotation.x += ((speed + o.vz) / 0.47) * dt;
    if (o.type === 'bird') { const f = Math.sin(o.t * 16) * 0.7; pr.wl.rotation.z = f; pr.wr.rotation.z = -f; o.mesh.position.y = Math.sin(o.t * 4) * 0.06; }
    if (o.type === 'vacuum') pr.led.material.color.set(Math.floor(o.t * 4) % 2 ? '#ff5a5a' : '#4cd964');
    if (o.type === 'plant') o.mesh.rotation.z = Math.sin(o.t * 2) * 0.02;
    if (o.dead) continue;
    const hx = o.w / 2 - 0.08, hz = o.d / 2 - 0.06;
    const hit = overlap1(cx0, cx1, o.x - hx, o.x + hx) && overlap1(cy0, cy1, o.y0 + 0.05, o.y0 + o.h - 0.04) && overlap1(cz0, cz1, o.z - hz, o.z + hz);
    if (!hit) continue;
    if (dashOn) smash(o); else if (cat.inv <= 0) hurt(o);
    if (state === 'dying') break;
  }
  for (let i = obstacles.length - 1; i >= 0; i--) { const o = obstacles[i]; if (o.dead || o.z > 14) { scene.remove(o.mesh); obstacles.splice(i, 1); } }

  const cc = catCenter();
  for (const it of items) {
    it.z += speed * dt; it.t += dt * 4;
    if (power.magnet > 0 && (it.k === 'fish' || it.k === 'gold')) {
      const dx = cc.x - it.x, dy = cc.y - it.y, dz = cc.z - it.z, d = Math.hypot(dx, dy, dz);
      if (d < 9 && d > 0.05) { const s = 24 * dt / d; it.x += dx * s; it.y += dy * s; it.z += dz * s; }
    }
    const bob = Math.sin(it.t) * 0.08;
    it.mesh.position.set(it.x, it.y + bob, it.z);
    if (it.k === 'fish' || it.k === 'gold') { const f = it.mesh.userData.fish; f.rotation.y = it.k === 'gold' ? it.t * 0.8 : Math.sin(it.t * 0.6) * 0.6; }
    else it.mesh.rotation.y = it.t * 0.6;
    const rr = it.k === 'fish' || it.k === 'gold' ? 0.95 : 1.1;
    if (Math.abs(it.z) < 1.2 && Math.hypot(cc.x - it.x, cc.y - it.y, cc.z - it.z) < rr) { it.got = true; collect(it); }
  }
  for (let i = items.length - 1; i >= 0; i--) { const it = items[i]; if (it.got || it.z > 8) { scene.remove(it.mesh); items.splice(i, 1); } }
}
function updateDying(dt) {
  dyingT += dt; speed *= Math.pow(0.02, dt);
  for (const o of obstacles) { o.z += (speed + o.vz * 0.2) * dt; o.mesh.position.z = o.z; }
  for (const it of items) { it.z += speed * dt; it.mesh.position.z = it.z; }
  if (!cat.ground) { cat.vy -= GRAV * dt; cat.y += cat.vy * dt; if (cat.y <= 0) { cat.y = 0; cat.vy = 0; cat.ground = true; } }
  cat.fall = Math.min(1, cat.fall + dt * 3); cat.runT += dt * 0.3;
  if (dyingT > 1.2) showResult();
}
function resetMenuCat() { Object.assign(cat, { x: 0, lane: 1, y: 0, vy: 0, ground: true, jumps: 0, slide: 0, inv: 0, lean: 0, fall: 0 }); }
function updateMenu(dt) { speed = 9; dist += speed * dt; cat.runT += dt * 1.1; }

/* ───────── 고양이 애니메이션 ───────── */
function animateCat(dt) {
  if (!catObj) return;
  const { rig, legs, tail, body, head } = catObj;
  const pose = !cat.ground ? 'jump' : (cat.slide > 0 ? 'slide' : 'run');
  const t = cat.runT, sw = Math.sin(t * 14);
  const tgt = pose === 'run' ? [sw * 0.95, -sw * 0.95, -sw * 0.95, sw * 0.95] : pose === 'jump' ? [-0.9, -0.9, 0.95, 0.95] : [-1.35, -1.35, 1.35, 1.35];
  const k = 1 - Math.exp(-22 * dt);
  legs.forEach((l, i) => { l.rotation.x += (tgt[i] - l.rotation.x) * k; });
  const bob = pose === 'run' ? Math.abs(Math.sin(t * 14)) * 0.07 : 0;
  rig.position.set(cat.x, cat.y + bob - (pose === 'slide' ? 0.1 : 0), 0);
  const sy = pose === 'slide' ? 0.62 : 1;
  rig.scale.y += (sy - rig.scale.y) * k; rig.scale.z += ((pose === 'slide' ? 1.12 : 1) - rig.scale.z) * k;
  rig.rotation.x += ((pose === 'jump' ? clamp(cat.vy * 0.035, -0.45, 0.45) : 0) - rig.rotation.x) * k;
  rig.rotation.y += ((-cat.lean * 0.28) - rig.rotation.y) * k;
  const lz = state === 'dying' ? Math.PI / 2 * cat.fall : clamp(-cat.lean * 0.14, -0.3, 0.3);
  rig.rotation.z += (lz - rig.rotation.z) * k;
  const wag = Math.sin(t * 5);
  tail.forEach((m, i) => {
    const u = i / (TAIL_N - 1), lowTail = pose === 'slide' ? 0.55 : 0;
    m.position.set(wag * u * u * 0.3, 0.64 + u * 0.78 * (1 - lowTail) - lowTail * u * u * 0.1, 0.68 + Math.sin(u * 2.6) * 0.3 + u * 0.1 + lowTail * u * 0.5);
  });
  head.position.y = 0.88 + (pose === 'run' ? Math.sin(t * 14 + 1) * 0.015 : 0);
  catRoot.visible = !(cat.inv > 0 && power.dash <= 0 && Math.floor(cat.inv * 14) % 2 === 0);
  const hgt = clamp(cat.y / 3, 0, 1);
  catShadow.position.set(cat.x, 0.03, 0.1); catShadow.scale.set(1.4 - hgt * 0.5, 1, 2.0 - hgt * 0.6);
  catShadow.material.opacity = 1;
  magnetRing.visible = power.magnet > 0 && state !== 'menu';
  if (magnetRing.visible) { magnetRing.position.set(cat.x, cat.y + 0.6, 0); magnetRing.rotation.set(Math.PI / 2 + Math.sin(T * 3) * 0.3, T * 2, 0); const s = 1 + Math.sin(T * 6) * 0.06; magnetRing.scale.setScalar(s); }
  dashGlow.visible = power.dash > 0;
  if (dashGlow.visible) { dashGlow.position.set(cat.x, cat.y + 0.7, 0.3); dashGlow.material.opacity = 0.55 + Math.sin(T * 12) * 0.15; }
}

/* ───────── 카메라 ───────── */
const gamePos = new THREE.Vector3(), gameLook = new THREE.Vector3(), menuPos = new THREE.Vector3(), menuLook = new THREE.Vector3(), lookV = new THREE.Vector3();
let fovNow = 58;
function placeCamera(dt) {
  const a = camera.aspect;
  const d = a >= 1.3 ? 5.2 : 5.2 + (1.3 - a) * 4.6, h = 2.9 + (d - 5.2) * 0.3;
  gamePos.set(cat.x * 0.55, h, d); gameLook.set(cat.x * 0.4, a < 0.9 ? 1.5 : 1.0, -8);
  menuLook.set(0, 0.8, -0.2);
  menuPos.set(2.1 + Math.sin(T * 0.45) * 0.5, 1.35, -3.3);
  if (a < 0.9) menuPos.sub(menuLook).multiplyScalar(1.5).add(menuLook);
  camK += Math.sign(camTarget - camK) * Math.min(Math.abs(camTarget - camK), dt / 0.9);
  const k = ease(clamp(camK, 0, 1));
  camera.position.lerpVectors(menuPos, gamePos, k);
  lookV.lerpVectors(menuLook, gameLook, k);
  if (shake > 0) { camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake * 0.6; shake = Math.max(0, shake - dt * 1.8); }
  camera.lookAt(lookV);
  const wantFov = (power.dash > 0 ? 68 : 60) + (a < 0.9 ? 6 : 0);
  fovNow += (wantFov - fovNow) * (1 - Math.exp(-6 * dt)); camera.fov = fovNow;
  const w = innerWidth, hh = innerHeight, portrait = a < 0.9, m = 1 - k;
  const ox = portrait ? 0 : -0.2 * m, oy = portrait ? 0.24 * m : 0;
  if (m > 0.001) camera.setViewOffset(w, hh, ox * w, oy * hh, w, hh); else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

/* ───────── HUD ───────── */
const heartSvg = (on) => `<svg viewBox="0 0 24 22" class="${on ? 'on' : 'off'}" aria-hidden="true"><path d="M12 21 C5 15 1 11.5 1 7.2 1 3.8 3.6 1.5 6.7 1.5c2.1 0 4 1.1 5.3 3 1.3-1.9 3.2-3 5.3-3C20.4 1.5 23 3.8 23 7.2 23 11.5 19 15 12 21z" stroke="rgba(43,34,48,.7)" stroke-width="1.5"/></svg>`;
const hud = { score: -1, fish: -1, dist: -1, lives: -1, mag: -1, dash: -1, combo: '', hint: '' };
function updateHud() {
  const s = score(); if (s !== hud.score) { hud.score = s; $('#hScore').textContent = s; }
  if (fishCount !== hud.fish) { hud.fish = fishCount; $('#hFish').textContent = '× ' + fishCount; }
  const dm = Math.floor(dist); if (dm !== hud.dist) { hud.dist = dm; $('#hDist').textContent = dm; }
  if (lives !== hud.lives) { hud.lives = lives; $('#hearts').innerHTML = [0, 1, 2].map((i) => heartSvg(i < lives)).join(''); }
  const mg = Math.ceil(power.magnet * 4), ds = Math.ceil(power.dash * 4);
  if (mg !== hud.mag || ds !== hud.dash) {
    hud.mag = mg; hud.dash = ds;
    $('#powers').innerHTML = (power.magnet > 0 ? `<div class="pw"><span>자석</span><i><b style="width:${(power.magnet / 6.5) * 100}%;background:#b48cff"></b></i></div>` : '') + (power.dash > 0 ? `<div class="pw"><span>대시</span><i><b style="width:${(power.dash / 5) * 100}%;background:#ffa04d"></b></i></div>` : '');
  }
  const mult = 1 + Math.min(3, Math.floor(combo / 10));
  const cs = combo >= 5 && comboT > 0 ? `${combo} 콤보` + (mult > 1 ? `  ×${mult}` : '') : '';
  if (cs !== hud.combo) { hud.combo = cs; const el = $('#combo'); el.hidden = !cs; el.textContent = cs; el.classList.toggle('x', mult > 1); }
  const hint = hintT > 0 && countT <= 0 ? (usingTouch() ? '조이스틱으로 피하고, 새는 숙이기로 지나가요' : '← → 이동 · Space/↑ 점프(두 번 가능) · ↓ 숙이기 · P 일시정지') : '';
  if (hint !== hud.hint) { hud.hint = hint; const el = $('#hint'); el.hidden = !hint; el.textContent = hint; }
  const tag = $('#nameTag');
  if (T < 3.4 && state === 'playing') {
    _v.set(cat.x, cat.y + 1.55, 0).project(camera);
    tag.hidden = false; tag.textContent = catName(); tag.style.opacity = clamp(3.4 - T, 0, 1);
    tag.style.left = ((_v.x * 0.5 + 0.5) * innerWidth) + 'px'; tag.style.top = ((-_v.y * 0.5 + 0.5) * innerHeight) + 'px';
  } else tag.hidden = true;
}

/* ───────── 장면 갱신 ───────── */
const FLOOR_OFF = 1 / FLOOR_PERIOD, RUG_OFF = 1 / RUG_PERIOD, WALL_OFF = 1 / WALL_PERIOD;
function updateWorld(dt) {
  floorTex.offset.y = dist * FLOOR_OFF; rugTex.offset.y = dist * RUG_OFF;
  wallTex.offset.x = dist * WALL_OFF; wallTexR.offset.x = -dist * WALL_OFF; ceilTex.offset.y = -dist / CEIL_PERIOD;
  for (const g of slotGroups) { g.position.z += speed * dt; if (g.position.z > SLOT_START + 2) g.position.z -= SLOTS * SLOT; }
  applySky(state === 'menu' || state === 'loading' ? 0.06 : (dist / 800) % 1);
}

/* ───────── 루프 ───────── */
let last = performance.now();
let curDpr = Math.min(window.devicePixelRatio || 1, 2), perfAcc = 0, perfN = 0;
function frame(now) {
  const raw = Math.max(0, (now - last) / 1000), dt = Math.min(0.05, raw); last = now;
  // 휴대폰이 버거워하면(초당 42프레임 미만) 화면 해상도를 조금씩 낮춘다
  if (state === 'playing' && countT <= 0 && raw < 0.2) {
    perfAcc += raw; perfN++;
    if (perfAcc > 2) {
      if (perfAcc / perfN > 1 / 42 && curDpr > 1) { curDpr = Math.max(1, curDpr - 0.25); renderer.setPixelRatio(curDpr); resize(); }
      perfAcc = 0; perfN = 0;
    }
  }
  if (bannerT > 0 && state !== 'paused') { bannerT -= dt; if (bannerT <= 0) $('#banner').hidden = true; }
  if (state === 'playing') update(dt);
  else if (state === 'dying') updateDying(dt);
  else if (state === 'menu' || state === 'loading') { T += dt; updateMenu(dt); }
  else if (state === 'over') { overT += dt; T += dt; }
  if (state !== 'paused') { updateWorld(state === 'dying' || state === 'over' ? dt : dt); updateParticles(dt); }
  animateCat(dt);
  placeCamera(dt);
  if (state === 'playing' || state === 'dying' || state === 'paused') updateHud();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

/* ───────── 시작 ───────── */
buildSwatches(); buildAccs(); syncMenu(); syncMute(); resize();
rebuildCat();
applySky(0.06);
renderer.compile(scene, camera);
state = 'menu';
show('#menu', true); $('#loading').hidden = true;
requestAnimationFrame(frame);

window.__nyang = {
  get: () => ({ state, score: score(), lives, dist, fish: fishCount, speed, combo, obstacles: obstacles.length, items: items.length, power: { ...power }, lane: cat.lane, x: cat.x, y: cat.y, slide: cat.slide, camK, countT, stage, totalFish, dpr: curDpr }),
  skipCount: () => { countT = 0.01; },
  setTotal: (n) => { totalFish = n; store.set('nyang3d.totalFish', n); syncMenu(); },
  hold: () => { nextAt = Infinity; },
  give: (k) => addPower(k, cat.lane, -6),
  obs: (type, lane, z) => addObs(type, lane == null ? cat.lane : lane, z == null ? -14 : z),
  fish: (lane, z, gold) => addFish(LANES[lane], 0.6, z, gold)
};
