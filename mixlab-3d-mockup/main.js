// MixLab 3D 시안: 시험관을 눌러 고르면 약이 차오르거나 줄어든다. 거치대는 돌리지 않는다.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// ---------- 배합 (앱과 같은 계산) ----------
const state = {
  total: 90,
  tubes: [
    { key: 'd0', name: '브라운', color: '#9a6440', kind: 'dye', n: 1 },
    { key: 'd1', name: '그레이', color: '#a3a8b3', kind: 'dye', n: 1 },
    { key: 'mix', name: '틴트', color: '#3b82f6', kind: 'mix', n: 10 },
    { key: 'dev', name: '산화제', color: '#e8e2f2', kind: 'dev', n: 1 },
  ],
};
let selected = 0;
const round1 = (v) => Math.round(v * 10) / 10;

function grams() {
  const dyes = state.tubes.filter((t) => t.kind === 'dye');
  const sum = dyes.reduce((a, t) => a + t.n, 0);
  return state.tubes.map((t) => {
    if (t.kind === 'dye') return round1((state.total * t.n) / sum);
    if (t.kind === 'mix') return round1((state.total * t.n) / 100);
    return round1(state.total * t.n);
  });
}
const topText = (t) => (t.kind === 'mix' ? `${t.n}%` : t.kind === 'dev' ? `1:${t.n}` : String(t.n));

// ---------- 3D 장면 ----------
const stage = document.getElementById('stage');
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping; // 약 색이 바래지 않게
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
const key = new THREE.DirectionalLight(0xffffff, 1.6);
key.position.set(-3, 5, 4);
scene.add(key, new THREE.AmbientLight(0x8877aa, 0.35));

const rack = new THREE.Group();
rack.rotation.y = -0.22; // 돌리지는 않고 살짝 비스듬히 둬서 입체감만 준다
scene.add(rack);

const R = 0.3;          // 시험관 반지름
const H = 2.3;          // 시험관 높이
const MAX_LIQ = H * 0.82;
const n = state.tubes.length;
// 시험관 사이 간격. 칸이 낮고 넓으면(키 작은 폰) 넓혀서 글자끼리 겹치지 않게 한다
let gap = 0.95;
const xs = state.tubes.map(() => 0);

// 유리관: 둥근 바닥 + 곧은 몸통 + 입구 테두리
function tubeProfile(r, h) {
  const pts = [];
  for (let i = 0; i <= 16; i++) {
    const a = -Math.PI / 2 + (i / 16) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(0.0001, r * Math.cos(a)), r + r * Math.sin(a)));
  }
  pts.push(new THREE.Vector2(r, h), new THREE.Vector2(r + 0.035, h), new THREE.Vector2(r + 0.035, h + 0.045), new THREE.Vector2(r - 0.012, h + 0.045));
  return pts;
}
const glassGeo = new THREE.LatheGeometry(tubeProfile(R, H), 64);
const liqR = R - 0.035;
const bottomGeo = new THREE.SphereGeometry(liqR, 48, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
const bodyGeo = new THREE.CylinderGeometry(liqR, liqR, 1, 48, 1, false);
bodyGeo.translate(0, 0.5, 0);
const surfaceGeo = new THREE.CircleGeometry(liqR * 0.98, 48);
surfaceGeo.rotateX(-Math.PI / 2);

const haloTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,.9)');
  grd.addColorStop(0.4, 'rgba(255,255,255,.25)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();

const tubes = state.tubes.map((t, i) => {
  const group = new THREE.Group();
  const color = new THREE.Color(t.color);
  const hsl = color.getHSL({});
  if (hsl.l < 0.8) color.multiplyScalar(0.8); // 조명을 받으면 밝아 보여서 약 색은 조금 어둡게 (산화제 흰색은 그대로)

  const glass = new THREE.Mesh(glassGeo, new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.03, metalness: 0, transmission: 1, thickness: 0.06, ior: 1.5,
    clearcoat: 1, clearcoatRoughness: 0.03, specularIntensity: 1, envMapIntensity: 1.6,
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
  }));
  glass.renderOrder = 2;
  glass.userData.index = i;

  const liquidMat = new THREE.MeshPhysicalMaterial({
    color, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.1, transparent: true, opacity: 1,
    emissive: color, emissiveIntensity: 0.03, envMapIntensity: 0.7,
  });
  const bottom = new THREE.Mesh(bottomGeo, liquidMat);
  bottom.position.y = R;
  const body = new THREE.Mesh(bodyGeo, liquidMat);
  body.position.y = R;
  const surface = new THREE.Mesh(surfaceGeo, new THREE.MeshBasicMaterial({
    color: color.clone().lerp(new THREE.Color(0xffffff), 0.45), transparent: true, opacity: 0.75,
  }));
  group.add(bottom, body, surface, glass);

  // 고른 시험관 뒤에 번지는 빛
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.scale.set(1.5, H * 1.25, 1);
  halo.position.set(0, H * 0.5, -0.35);
  group.add(halo);
  const glow = new THREE.PointLight(color, 0, 2.2);
  glow.position.set(0, H * 0.45, 0.5);
  group.add(glow);
  rack.add(group);
  return { group, glass, liquidMat, body, bottom, surface, glow, halo, level: 0, lift: 0 };
});

// 크롬 거치대: 받침, 기둥, 앞뒤 가로대
const chrome = new THREE.MeshStandardMaterial({ color: 0xd8d6e0, metalness: 1, roughness: 0.22, envMapIntensity: 1.3 });
const base = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 0.95), chrome);
base.position.y = -0.06;
rack.add(base);
const posts = [-1, 1].map((sx) => {
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.35, 16), chrome);
  post.position.set(0, 0.66, 0);
  post.userData.sx = sx;
  rack.add(post);
  return post;
});
const rails = [-0.36, 0.36].map((z) => {
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 16), chrome);
  rail.rotation.z = Math.PI / 2;
  rail.position.set(0, 1.32, z);
  rack.add(rail);
  return rail;
});
// 바닥 그림자
const shadowTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grd.addColorStop(0, 'rgba(0,0,0,.55)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.2), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
shadow.rotation.x = -Math.PI / 2;
shadow.position.y = -0.115;
scene.add(shadow);

const rackWidth = () => (n - 1) * gap + 1.0;
function layout(g) {
  gap = g;
  const width = rackWidth();
  state.tubes.forEach((_, i) => { xs[i] = (i - (n - 1) / 2) * gap; tubes[i].group.position.x = xs[i]; });
  base.scale.x = width;
  posts.forEach((p) => { p.position.x = (p.userData.sx * width) / 2 - p.userData.sx * 0.06; });
  rails.forEach((r) => { r.scale.y = width - 0.08; });
  shadow.scale.x = width;
  rack.updateMatrixWorld(true);
}

// ---------- 글자 (시험관을 따라 움직인다) ----------
const gramEls = [];
const nameEls = [];
const labels = document.getElementById('labels');
state.tubes.forEach(() => {
  const g = document.createElement('b');
  g.className = 'gram';
  const l = document.createElement('div');
  l.className = 'name';
  labels.append(g, l);
  gramEls.push(g);
  nameEls.push(l);
});

// ---------- 크기 ----------
// 그램 글자(위)와 이름 칸(아래)까지 거치대 칸 안에 들어오는 가장 가까운 거리를 찾는다
const p3 = new THREE.Vector3();
function fitPoints() {
  const pts = [];
  xs.forEach((x) => {
    pts.push([x, H + 0.42 + 0.22, 0, -16]);  // 그램 글자 (고르면 올라가는 만큼 포함), 글자 반 높이
    pts.push([x, -0.62, 0.3, 24]);          // 이름 칸, 칸 반 높이
  });
  for (const sx of [-1, 1]) for (const z of [-0.48, 0.48]) pts.push([(sx * rackWidth()) / 2, 0, z, 0]);
  return pts;
}
function fits(w, h) {
  camera.updateMatrixWorld();
  const fitPts = fitPoints();
  return fitPts.every(([x, y, z, pad]) => {
    p3.set(x, y, z).applyMatrix4(rack.matrixWorld).project(camera);
    const px = ((p3.x + 1) / 2) * w;
    const py = ((1 - p3.y) / 2) * h;
    return px > 6 && px < w - 6 && (pad < 0 ? py + pad > 4 : py + pad < h - 4);
  });
}
function resize() {
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  // 간격을 조금씩 넓혀 가며, 시험관 사이가 글자 폭(약 72px)만큼 벌어지는 가장 좁은 간격을 고른다
  let best = null;
  for (let g = 0.95; g <= 2.3001; g += 0.05) {
    layout(g);
    const d = place(w, h);
    const sp = spacing(w);
    if (!best || sp > best.sp + 0.5) best = { g, d, sp };
    if (sp >= 72) break;
  }
  layout(best.g);
  place(w, h);
}
// 모든 글자가 칸 안에 들어오는 가장 가까운 카메라 거리
function place(w, h) {
  let lo = 3;
  let hi = 60;
  for (let k = 0; k < 22; k++) {
    const d = (lo + hi) / 2;
    aim(d);
    if (fits(w, h)) hi = d; else lo = d;
  }
  aim(hi);
  return hi;
}
function aim(d) {
  camera.position.set(0, 1.0 + d * 0.13, d); // 살짝 위에서 내려다본다
  camera.lookAt(0, 1.0, 0);
  camera.updateMatrixWorld();
}
// 이웃한 시험관 사이의 화면상 거리(px)
function spacing(w) {
  let min = Infinity;
  let prev = null;
  xs.forEach((x) => {
    p3.set(x, -0.62, 0.3).applyMatrix4(rack.matrixWorld).project(camera);
    const px = ((p3.x + 1) / 2) * w;
    if (prev !== null) min = Math.min(min, px - prev);
    prev = px;
  });
  return min;
}
new ResizeObserver(resize).observe(stage); // 화면 높이에 맞춰 거치대 크기를 다시 맞춘다

// ---------- 눌러서 고르기 ----------
// 거치대는 돌리지 않고 살짝 비스듬히 둔다(입체감만). 손가락이 시험관을 조금 벗어나도 가장 가까운 시험관이 골라진다.
const v = new THREE.Vector3();
stage.addEventListener('click', (e) => {
  const rect = stage.getBoundingClientRect();
  const x = e.clientX - rect.left;
  let best = -1;
  let bestD = Infinity;
  tubes.forEach((t, i) => {
    v.set(0, H / 2, 0).applyMatrix4(t.group.matrixWorld).project(camera);
    const d = Math.abs(((v.x + 1) / 2) * rect.width - x);
    if (d < bestD) { bestD = d; best = i; }
  });
  if (best >= 0 && bestD < rect.width / tubes.length) select(best);
});

// ---------- 아래 패널 ----------
const picker = document.getElementById('picker');
const result = document.getElementById('result');
const screen = document.getElementById('screen');
let typed = '';
let fresh = true;

function select(i) {
  selected = i;
  ui();
}

function ui() {
  const t = state.tubes[selected];
  const head = t.kind === 'mix' ? '총량의 몇 %?' : t.kind === 'dev' ? '총량의 몇 배? <small>(1 : 숫자)</small>' : '몇 배 넣을까요?';
  const steps = t.kind === 'mix' ? Array.from({ length: 10 }, (_, k) => (k + 1) * 5) : Array.from({ length: 10 }, (_, k) => k + 1);
  picker.innerHTML =
    `<div class="head"><i style="--c:${t.color}"></i><b>${t.name}</b> ${head}</div>` +
    `<div class="nums${t.kind === 'mix' ? ' pct' : ''}">${steps.map((v) => `<button class="glass${t.n === v ? ' on' : ''}" data-v="${v}">${t.kind === 'mix' ? v + '%' : v}</button>`).join('')}</div>`;
  const g = grams();
  const dyes = state.tubes.map((x, k) => [x, g[k]]).filter(([x]) => x.kind === 'dye');
  const mix = state.tubes.find((x) => x.kind === 'mix');
  const dev = state.tubes.find((x) => x.kind === 'dev');
  const gm = g[state.tubes.indexOf(mix)];
  const gd = g[state.tubes.indexOf(dev)];
  result.innerHTML = state.total > 0
    ? `${dyes.map(([x]) => x.n).join(' : ')} → <b>${dyes.map(([, v]) => v).join('g + ')}g</b> = ${state.total}g<br>${dev.name} 1:${dev.n} → <b>${gd}g</b> · ${mix.name} ${mix.n}% → <b>${gm}g</b><br>전체 <b>${round1(state.total + gd + gm)}g</b>`
    : '아래 계산기로 총량(g)을 넣어 주세요';
  screen.textContent = fresh ? String(state.total) : typed || '0';
}

picker.addEventListener('click', (e) => {
  const b = e.target.closest('[data-v]');
  if (!b) return;
  state.tubes[selected].n = Number(b.dataset.v);
  ui();
});
document.getElementById('keys').addEventListener('click', (e) => {
  const b = e.target.closest('[data-k]');
  if (!b) return;
  const k = b.dataset.k;
  if (k === 'done') { fresh = true; return ui(); }
  if (fresh) { typed = ''; fresh = false; }
  if (k === 'c') typed = '';
  else if (k === 'back') typed = typed.slice(0, -1);
  else if (k === '.') { if (!typed.includes('.')) typed = (typed || '0') + '.'; }
  else if (typed.replace('.', '').length < 5) typed = typed === '0' ? k : typed + k;
  state.total = Math.min(9999, parseFloat(typed) || 0);
  ui();
});

// ---------- 그리기 ----------
function frame() {

  const g = grams();
  const most = Math.max(1, ...g);
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  tubes.forEach((t, i) => {
    const on = i === selected;
    const target = g[i] > 0 ? Math.max(0.06, g[i] / most) * MAX_LIQ : 0;
    t.level += (target - t.level) * 0.1;
    t.lift += ((on ? 0.22 : 0) - t.lift) * 0.15;
    t.group.position.y = t.lift;
    const show = t.level > 0.01;
    t.bottom.visible = t.surface.visible = t.body.visible = show;
    const bodyH = Math.max(0.001, t.level - R);
    t.body.scale.y = bodyH;
    t.surface.position.y = R + bodyH + 0.002;
    // 고른 시험관은 빛나고, 나머지는 살짝 어두워진다
    t.liquidMat.emissiveIntensity += ((on ? 0.22 : 0.02) - t.liquidMat.emissiveIntensity) * 0.15;
    t.liquidMat.opacity += ((on ? 1 : 0.82) - t.liquidMat.opacity) * 0.15;
    t.halo.material.opacity += ((on ? 0.75 : 0) - t.halo.material.opacity) * 0.15;
    t.glow.intensity += ((on ? 3 : 0) - t.glow.intensity) * 0.15;
  });
  scene.updateMatrixWorld();
  tubes.forEach((t, i) => {
    const on = i === selected;
    // 글자 위치
    v.set(0, H + 0.42, 0).applyMatrix4(t.group.matrixWorld).project(camera);
    gramEls[i].style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%, -50%)`;
    gramEls[i].textContent = state.total > 0 ? `${g[i]}g` : '—';
    gramEls[i].classList.toggle('on', on);
    gramEls[i].style.setProperty('--c', state.tubes[i].color);
    v.set(0, -0.62, 0.3).applyMatrix4(t.group.matrixWorld).project(camera);
    nameEls[i].style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px) translate(-50%, -50%)`;
    nameEls[i].innerHTML = `<b>${topText(state.tubes[i])}</b>${state.tubes[i].name}`;
    nameEls[i].classList.toggle('on', on);
    nameEls[i].style.setProperty('--c', state.tubes[i].color);
  });
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

resize();
ui();
requestAnimationFrame(frame);
window.__mixlab3d = { select }; // 화면 확인용
