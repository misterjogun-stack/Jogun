// MixLab 3D 시험관
// 앱(dye-calc/app.js)이 그리는 시험관 버튼 자리에 맞춰 유리 시험관과 크롬 거치대를 3D로 그린다.
// 버튼은 투명하게 그대로 남아 있어서 누르기, 이름·색 바꾸기, 추가·빼기는 앱이 하던 대로 동작한다.
// WebGL을 못 쓰면 init이 null을 돌려주고, 앱은 원래 그림(CSS 시험관)을 그대로 쓴다.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const R = 0.3;          // 시험관 반지름 (모양을 만들 때의 크기. 실제 크기는 버튼에 맞춰 늘이고 줄인다)
const H = 2.3;          // 시험관 높이
const RIM = 0.035;      // 입구 테두리 두께
const MAX_LIQ = H * 0.82; // 가장 많은 칸을 82%까지 채운다 (원래 그림과 같다)
const PX = 100;         // 화면 100px = 3D 1칸
const LIFT = 0.1;       // 고른 시험관을 들어 올리는 높이 (10px)

function tubeProfile(r, h) {
  const pts = [];
  for (let i = 0; i <= 16; i++) {
    const a = -Math.PI / 2 + (i / 16) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(0.0001, r * Math.cos(a)), r + r * Math.sin(a)));
  }
  pts.push(new THREE.Vector2(r, h), new THREE.Vector2(r + RIM, h), new THREE.Vector2(r + RIM, h + 0.045), new THREE.Vector2(r - 0.012, h + 0.045));
  return pts;
}

function radialTexture(stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([at, color]) => grd.addColorStop(at, color));
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function init(stage, onLost) {
  const rackEl = stage.querySelector('.rack');
  const tubesEl = stage.querySelector('#tubes');
  if (!rackEl || !tubesEl) return null;

  const canvas = document.createElement('canvas');
  canvas.className = 'gl';
  canvas.setAttribute('aria-hidden', 'true');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.NeutralToneMapping; // 약 색이 바래지 않게
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  rackEl.prepend(canvas);

  const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  const TILT = 0.11; // 살짝 위에서 내려다본다 (약 6도)
  const keyLight = new THREE.DirectionalLight(0xffffff, 1.6);
  keyLight.position.set(-3, 5, 4);
  scene.add(keyLight, new THREE.AmbientLight(0x8877aa, 0.35));
  const glow = new THREE.PointLight(0xffffff, 0, 2);
  scene.add(glow);

  // ---------- 모양 (모든 시험관이 같이 쓴다) ----------
  const glassGeo = new THREE.LatheGeometry(tubeProfile(R, H), 48);
  const liqR = R - 0.035;
  const bottomGeo = new THREE.SphereGeometry(liqR, 40, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  const bodyGeo = new THREE.CylinderGeometry(liqR, liqR, 1, 40, 1, false);
  bodyGeo.translate(0, 0.5, 0);
  const surfaceGeo = new THREE.CircleGeometry(liqR * 0.98, 40);
  surfaceGeo.rotateX(-Math.PI / 2);
  const haloTex = radialTexture([[0, 'rgba(255,255,255,.9)'], [0.4, 'rgba(255,255,255,.25)'], [1, 'rgba(255,255,255,0)']]);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.03, metalness: 0, transmission: 1, thickness: 0.06, ior: 1.5,
    clearcoat: 1, clearcoatRoughness: 0.03, specularIntensity: 1, envMapIntensity: 1.6,
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
  });

  // ---------- 거치대 ----------
  const chrome = new THREE.MeshStandardMaterial({ color: 0xd8d6e0, metalness: 1, roughness: 0.22, envMapIntensity: 1.3 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), chrome);
  const posts = [0, 1].map(() => new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16), chrome));
  const rails = [0, 1].map(() => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16), chrome);
    m.rotation.z = Math.PI / 2;
    return m;
  });
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: radialTexture([[0.03, 'rgba(0,0,0,.55)'], [1, 'rgba(0,0,0,0)']]), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  scene.add(base, ...posts, ...rails, shadow);

  // ---------- 시험관 ----------
  const tubes = new Map(); // key('0'~'3', 'mix', 'dev') → 3D 시험관
  function makeTube() {
    const group = new THREE.Group();
    const liquidMat = new THREE.MeshPhysicalMaterial({
      roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.1, transparent: true, opacity: 1,
      emissiveIntensity: 0.03, envMapIntensity: 0.7,
    });
    const surfaceMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.75 });
    const bottom = new THREE.Mesh(bottomGeo, liquidMat);
    bottom.position.y = R;
    const body = new THREE.Mesh(bodyGeo, liquidMat);
    body.position.y = R;
    const surface = new THREE.Mesh(surfaceGeo, surfaceMat);
    const glass = new THREE.Mesh(glassGeo, glassMat);
    glass.renderOrder = 2;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(1.5, H * 1.25, 1);
    halo.position.set(0, H * 0.5, -0.35);
    group.add(bottom, body, surface, glass, halo);
    scene.add(group);
    return { group, liquidMat, surfaceMat, body, bottom, surface, halo, level: 0, lift: 0, target: 0, on: false, color: '' };
  }
  function dropTube(t) {
    scene.remove(t.group);
    t.liquidMat.dispose();
    t.surfaceMat.dispose();
    t.halo.material.dispose();
  }

  // ---------- 화면 px → 3D 위치 ----------
  const ray = new THREE.Raycaster();
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const ndc = new THREE.Vector2();
  const hit = new THREE.Vector3();
  let cw = 0;
  let ch = 0;
  function at(x, y) {
    ndc.set((x / cw) * 2 - 1, 1 - (y / ch) * 2);
    ray.setFromCamera(ndc, camera);
    return ray.ray.intersectPlane(plane, hit) ? hit.clone() : new THREE.Vector3();
  }

  // 버튼 자리에 시험관과 거치대를 맞춘다
  function layout() {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return false;
    if (box.width !== cw || box.height !== ch) {
      cw = box.width;
      ch = box.height;
      renderer.setSize(cw, ch, false);
      camera.aspect = cw / ch;
      const d = ch / PX / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
      camera.position.set(0, d * Math.sin(TILT), d * Math.cos(TILT));
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    }
    let bottomY = null;
    let tubeH = 1;
    let rWorld = 0.25;
    for (const [key, t] of tubes) {
      const btn = tubesEl.querySelector(`[data-tube="${key}"]`);
      if (!btn) continue;
      const r = btn.getBoundingClientRect();
      const cx = r.left + r.width / 2 - box.left;
      const top = r.top - box.top;
      const bot = r.bottom - box.top;
      const b = at(cx, bot);
      const tp = at(cx, top);
      const mid = (top + bot) / 2;
      const h = Math.max(0.05, tp.y - b.y);
      // 폭은 버튼 폭을 넘지 않고, 키가 낮은 칸에서도 시험관다운 가는 모양을 지킨다
      const half = Math.min((at(cx + r.width / 2, mid).x - at(cx - r.width / 2, mid).x) / 2, h * 0.18);
      const sx = half / (R + RIM);
      const sy = h / (H + 0.045);
      t.group.position.x = b.x;
      t.baseY = b.y;
      t.group.scale.set(sx, sy, sx);
      bottomY = b.y;
      tubeH = h;
      rWorld = half;
    }
    if (bottomY === null) return true;

    // 거치대: 원래 그림처럼 칸 전체 폭
    const rr = rackEl.getBoundingClientRect();
    const left = at(rr.left + 4 - box.left, rr.bottom - box.top).x;
    const right = at(rr.right - 4 - box.left, rr.bottom - box.top).x;
    const width = right - left;
    const cxw = (left + right) / 2;
    const depth = Math.min(0.7, Math.max(0.4, rWorld * 2.4));
    base.scale.set(width, 0.1, depth);
    base.position.set(cxw, bottomY - 0.05, 0); // 윗면에 시험관이 선다
    const railY = bottomY + tubeH * 0.6;
    rails.forEach((m, i) => {
      m.scale.set(0.028, width - 0.1, 0.028);
      m.position.set(cxw, railY, (i ? 1 : -1) * (rWorld + 0.05));
    });
    posts.forEach((m, i) => {
      m.scale.set(0.034, railY - bottomY, 0.034);
      m.position.set(i ? right - 0.06 : left + 0.06, (railY + bottomY) / 2, 0);
    });
    shadow.scale.set(width * 1.3, depth * 1.6, 1);
    shadow.position.set(cxw, bottomY - 0.105, 0);
    glow.distance = tubeH * 1.1;
    return true;
  }

  // ---------- 움직임 ----------
  let raf = 0;
  const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };
  const near = (a, b) => Math.abs(a - b) < 0.0005;
  function tick() {
    raf = 0;
    const k = still ? 1 : 0.14;
    let moving = false;
    let lit = null;
    const step = (v, to, f = k) => { const n = v + (to - v) * f; if (!near(n, to)) moving = true; return near(n, to) ? to : n; };
    for (const t of tubes.values()) {
      t.level = step(t.level, t.target, still ? 1 : 0.1);
      t.lift = step(t.lift, t.on ? LIFT : 0);
      t.group.position.y = (t.baseY || 0) + t.lift;
      const show = t.level > 0.01;
      t.bottom.visible = t.body.visible = t.surface.visible = show;
      const bodyH = Math.max(0.001, t.level - R);
      t.body.scale.y = bodyH;
      t.surface.position.y = R + bodyH + 0.002;
      // 고른 시험관은 빛나고, 나머지는 살짝 어두워진다
      t.liquidMat.emissiveIntensity = step(t.liquidMat.emissiveIntensity, t.on ? 0.22 : 0.02);
      t.liquidMat.opacity = step(t.liquidMat.opacity, t.on ? 1 : 0.8);
      t.halo.material.opacity = step(t.halo.material.opacity, t.on ? 0.75 : 0);
      if (t.on) lit = t;
    }
    if (lit) {
      glow.color.set(lit.color);
      glow.position.set(lit.group.position.x, lit.group.position.y + lit.group.scale.y * H * 0.45, lit.group.scale.x * 0.9);
    }
    glow.intensity = step(glow.intensity, lit ? 3 : 0);
    renderer.render(scene, camera);
    if (moving) kick();
  }

  // ---------- 앱에서 부르는 곳 ----------
  // items: [{ key, color, grams }], selectedKey: 고른 시험관 key
  function update(items, selectedKey) {
    const keys = new Set(items.map((c) => c.key));
    for (const [key, t] of tubes) if (!keys.has(key)) { dropTube(t); tubes.delete(key); }
    const most = Math.max(1, ...items.map((c) => c.grams));
    for (const c of items) {
      let t = tubes.get(c.key);
      if (!t) { t = makeTube(); tubes.set(c.key, t); }
      if (t.color !== c.color) {
        t.color = c.color;
        const color = new THREE.Color(c.color);
        if (color.getHSL({}).l < 0.8) color.multiplyScalar(0.8); // 조명을 받으면 밝아 보여서 약 색은 조금 어둡게 (흰색은 그대로)
        t.liquidMat.color.copy(color);
        t.liquidMat.emissive.copy(color);
        t.surfaceMat.color.copy(color).lerp(new THREE.Color(0xffffff), 0.45);
        t.halo.material.color.copy(color);
      }
      t.target = c.grams > 0 ? Math.max(0.06, c.grams / most) * MAX_LIQ : 0;
      t.on = c.key === selectedKey;
    }
    layout();
    kick();
  }

  new ResizeObserver(() => { if (layout()) kick(); }).observe(rackEl);
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    canvas.remove();
    if (onLost) onLost(); // 원래 그림으로 돌아간다
  });

  return { update };
}

window.MixLab3D = { init };
