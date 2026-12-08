// MixLab 3D 시안: 시험관 거치대를 손가락으로 돌리고, 시험관을 눌러 고른다.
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
scene.add(rack);

const R = 0.3;          // 시험관 반지름
const H = 2.3;          // 시험관 높이
const GAP = 0.95;       // 시험관 사이
const MAX_LIQ = H * 0.82;
const n = state.tubes.length;
const xs = state.tubes.map((_, i) => (i - (n - 1) / 2) * GAP);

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
  group.position.x = xs[i];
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
const width = (n - 1) * GAP + 1.0;
const base = new THREE.Mesh(new THREE.BoxGeometry(width, 0.1, 0.95), chrome);
base.position.y = -0.06;
rack.add(base);
for (const sx of [-1, 1]) {
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.35, 16), chrome);
  post.position.set((sx * width) / 2 - sx * 0.06, 0.66, 0);
  rack.add(post);
}
for (const z of [-0.36, 0.36]) {
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, width - 0.08, 16), chrome);
  rail.rotation.z = Math.PI / 2;
  rail.position.set(0, 1.32, z);
  rack.add(rail);
}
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
const shadow = new THREE.Mesh(new THREE.PlaneGeometry(width * 1.5, 2.2), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
shadow.rotation.x = -Math.PI / 2;
shadow.position.y = -0.115;
scene.add(shadow);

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
function resize() {
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // 거치대 전체가 폭에 맞게 들어오도록 거리를 정한다
  const fitW = width + 0.7;
  const fov = THREE.MathUtils.degToRad(camera.fov);
  const distW = fitW / 2 / Math.tan(fov / 2) / camera.aspect;
  const distH = (H + 1.6) / 2 / Math.tan(fov / 2);
  const dist = Math.max(distW, distH);
  camera.position.set(0, 2.1, dist);
  camera.lookAt(0, 1.05, 0);
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

// ---------- 손가락으로 돌리기 / 눌러서 고르기 ----------
let rotY = -0.28;      // 처음에 살짝 비스듬히 보여 입체감을 준다
let velY = 0;
let dragging = false;
let lastX = 0;
let downX = 0;
let downY = 0;
let lastTap = 0;
const LIMIT = 0.7; // 글자가 겹치지 않을 만큼만 돌아간다
const hint = document.getElementById('hint');
setTimeout(() => hint.classList.add('gone'), 3500); // 안내는 잠깐만 보여 준다

canvas.addEventListener('pointerdown', (e) => {
  dragging = true;
  lastX = downX = e.clientX;
  downY = e.clientY;
  velY = 0;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX;
  lastX = e.clientX;
  velY = dx * 0.009;
  rotY = THREE.MathUtils.clamp(rotY + velY, -LIMIT, LIMIT);
  if (Math.abs(e.clientX - downX) > 8) hint.classList.add('gone');
});
canvas.addEventListener('pointerup', (e) => {
  dragging = false;
  const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
  if (moved > 6) return;
  const now = performance.now();
  if (now - lastTap < 300) { velY = 0; targetFront = true; } // 두 번 누르면 정면
  lastTap = now;
  const rect = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  const ray = new THREE.Raycaster();
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(tubes.map((t) => t.glass))[0];
  if (hit) select(hit.object.userData.index);
});
let targetFront = false;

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
const v = new THREE.Vector3();
function frame() {
  if (!dragging) {
    if (targetFront) {
      rotY += (0 - rotY) * 0.12;
      if (Math.abs(rotY) < 0.002) { rotY = 0; targetFront = false; }
    } else if (Math.abs(velY) > 0.0005) {
      velY *= 0.93; // 손을 떼면 조금 더 돌다가 멈춘다
      rotY = THREE.MathUtils.clamp(rotY + velY, -LIMIT, LIMIT);
    }
  }
  rack.rotation.y = rotY;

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
window.__mixlab3d = { select, setRot: (r) => { rotY = r; velY = 0; } }; // 화면 확인용
