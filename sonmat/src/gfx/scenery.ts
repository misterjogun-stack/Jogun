// 섬·해안선·항구·주변 어선·갈매기·비
import * as THREE from 'three';
import { makeProp } from './props';
import { glowSprite } from './sea';
import { seeded } from '../core/conditions';
import { bakeStatic } from './details';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function noise2(x: number, y: number, s: number) {
  return Math.sin(x * 1.7 + s) * Math.cos(y * 1.3 - s * .7) * .5 + Math.sin(x * 3.1 - y * 2.3 + s * 2.1) * .25 + Math.sin(x * 6.7 + y * 5.9 + s) * .12;
}
type IslandStyle = 'green' | 'west' | 'rock' | 'volcano' | 'ridge' | 'karst';
// 섬: 경사에 따라 암벽/수풀, 해안선 젖은 바위띠, 수면 포말 고리
export function makeIsland(radius: number, height: number, seed: number, style: IslandStyle, stretch = 1): THREE.Mesh {
  const near = radius < 60;
  const rings = near ? 22 : 26, segs = near ? 64 : 84; const pos: number[] = [], idx: number[] = [];
  const P = {
    green: { rock: ['#5f6a4e', '#4f5842'], veg: ['#2f5a2a', '#3f7332', '#264a22', '#558a3c'], shore: '#8a8475' },
    karst: { rock: ['#6a6f5c', '#555a4a'], veg: ['#2f5a2a', '#3f7332', '#264a22', '#558a3c'], shore: '#9a9585' },
    west: { rock: ['#7a705d', '#605847'], veg: ['#4d5a3a', '#5e6b45', '#3f4a2e', '#6a7449'], shore: '#a59a80' },
    rock: { rock: ['#2c2e30', '#3b3d3f'], veg: ['#2f3a2a', '#3a4632', '#2a3326', '#3a4632'], shore: '#1d1f20' },
    volcano: { rock: ['#4a4641', '#3a3733'], veg: ['#3d5236', '#4e6340', '#2c3b26', '#56693f'], shore: '#3a3835' },
    ridge: { rock: ['#4a5560', '#3e4852'], veg: ['#33454e', '#3b4f58', '#2d3e46', '#3b4f58'], shore: '#3a4650' },
  }[style];
  const C = (h: string) => new THREE.Color(h);
  const shape = (a: number) => 1 + noise2(Math.cos(a) * 2, Math.sin(a) * 2, seed) * .35 + noise2(Math.cos(a) * 6, Math.sin(a) * 6, seed + 9) * .08;
  pos.push(0, height, 0);
  for (let r = 1; r <= rings; r++) {
    const t = r / rings;
    for (let s = 0; s < segs; s++) {
      const a = s / segs * Math.PI * 2; const sh = shape(a);
      const rr = radius * t * sh * (r === rings ? 1.1 : 1);
      const x = Math.cos(a) * rr * stretch, z = Math.sin(a) * rr;
      let prof: number;
      if (style === 'volcano') prof = Math.pow(1 - t, 1.6);
      else if (style === 'rock') prof = Math.pow(1 - t * t, .8);
      else if (style === 'karst') prof = Math.pow(Math.max(0, 1 - Math.pow(t, 3.2)), .55);
      else prof = Math.pow(Math.cos(t * Math.PI / 2), 1.25);
      const crag = noise2(x / radius * 3, z / radius * 3, seed) * .28 + noise2(x / radius * 9, z / radius * 9, seed + 4) * .07;
      let y = height * prof * (1 + crag);
      if (r === rings) y = -3;
      else if (t > .84 && style !== 'ridge') y = Math.max(y, height * .05 * (1 - t) * 4) * (style === 'rock' ? 1 : .9);
      pos.push(x, y, z);
    }
  }
  for (let s = 0; s < segs; s++) idx.push(0, 1 + (s + 1) % segs, 1 + s);
  for (let r = 1; r < rings; r++) for (let s = 0; s < segs; s++) {
    const a = 1 + (r - 1) * segs + s, b = 1 + (r - 1) * segs + (s + 1) % segs, c = 1 + r * segs + s, d = 1 + r * segs + (s + 1) % segs;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g.computeVertexNormals();
  // 경사 기반 색 (가파르면 암벽, 완만하면 수풀) + 높이에 따른 지층 + 해안 젖은띠
  const N = g.attributes.normal as THREE.BufferAttribute; const col: number[] = [];
  const rock = P.rock.map(C), veg = P.veg.map(C), shore = C(P.shore), wet = C(P.shore).multiplyScalar(.45);
  for (let i = 0; i < pos.length / 3; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; const ny = N.getY(i);
    const nz = noise2(x * .05, z * .05, seed + 3), nf = noise2(x * .21, z * .21 + y * .1, seed + 8);
    const steep = THREE.MathUtils.smoothstep(.72, .45, ny + nf * .12);
    const v = veg[(nz > .15 ? 1 : 0) + (nf > .1 ? 2 : 0)].clone();
    const strata = .82 + .18 * Math.sin(y * .45 + nz * 3);
    const rk = rock[nf > 0 ? 0 : 1].clone().multiplyScalar(strata);
    const c = v.lerp(rk, style === 'rock' ? .85 : steep);
    const sh = Math.max(4, height * .045);
    if (y < sh) c.lerp(shore, THREE.MathUtils.smoothstep(sh, sh * .4, y) * .85);
    if (y < 1.4) c.lerp(wet, THREE.MathUtils.smoothstep(1.4, .2, y));
    c.multiplyScalar(.9 + Math.random() * .16);
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, metalness: 0 }));
  // 수면 포말 고리 (섬 둘레를 따라)
  const fr: number[] = [], fi: number[] = [], fu: number[] = [];
  const outerT = (rings - 1) / rings;
  for (let s = 0; s <= segs; s++) {
    const a = s / segs * Math.PI * 2; const sh = shape(a);
    for (const [k, w] of [[0, .98], [1, 1.16]] as number[][]) {
      const rr = radius * outerT * sh * w * (style === 'karst' ? .96 : 1.02);
      fr.push(Math.cos(a) * rr * stretch, .12, Math.sin(a) * rr); fu.push(s / segs * segs / 4, k);
    }
  }
  for (let s = 0; s < segs; s++) { const a = s * 2; fi.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fr, 3)); fg.setAttribute('uv', new THREE.Float32BufferAttribute(fu, 2)); fg.setIndex(fi);
  const foam = new THREE.Mesh(fg, new THREE.MeshBasicMaterial({ color: '#f4f8f8', alphaMap: foamTex(), transparent: true, opacity: .8, depthWrite: false, fog: true }));
  foam.renderOrder = 2; mesh.add(foam);
  return mesh;
}
let _foam: THREE.Texture | null = null;
function foamTex() {
  if (_foam) return _foam;
  const c = document.createElement('canvas'); c.width = 256; c.height = 32; const g = c.getContext('2d')!;
  const img = g.createImageData(256, 32);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 256; x++) {
    const v = y / 31; const n = noise2(x * .09, y * .3, 2) * .5 + noise2(x * .31, y * .9, 5) * .35 + .5;
    const edge = Math.pow(1 - v, 1.4) * (v < .12 ? v / .12 : 1);
    const a = Math.max(0, Math.min(1, (n * 1.4 - .35) * edge * 1.6));
    const i = (y * 256 + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = a * 255;
  }
  g.putImageData(img, 0, 0); _foam = new THREE.CanvasTexture(c); _foam.wrapS = THREE.RepeatWrapping; return _foam;
}

function box(w: number, h: number, d: number, color: string, x: number, y: number, z: number, emissive?: string) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color, emissive: emissive || '#000000' }));
  m.position.set(x, y, z); return m;
}

export interface Scenery { group: THREE.Group; lights: THREE.Object3D[]; update(t: number, night: number, wave: (x: number, z: number) => number): void; boats: THREE.Group[]; beams: THREE.Object3D[]; }

// 주변 어선 (원경용)
export function makeFarBoat(color = '#e8eef2', lamps = 0, lampColor = '#e8fff0'): THREE.Group {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 12), new THREE.MeshLambertMaterial({ color }));
  hull.position.y = .4; g.add(hull);
  const stripe = box(3.25, .3, 12.05, '#2a5fa8', 0, -.05, 0); g.add(stripe);
  g.add(box(2.4, 2.2, 3.5, '#f4f4f2', 0, 2.2, -2.5));
  g.add(box(2.45, .7, 3.55, '#20303a', 0, 2.7, -2.5, '#000000'));
  const mast = box(.15, 5, .15, '#9aa', 0, 4.5, -3); g.add(mast);
  g.userData.lamps = [];
  if (lamps) {
    for (let i = 0; i < lamps; i++) {
      const s = glowSprite(lampColor, 9, 0); s.position.set((i % 2 ? 1 : -1) * 1.2, 4.2, -4.5 + (i >> 1) * (9 / Math.max(1, lamps / 2)));
      g.add(s); g.userData.lamps.push(s);
    }
    const halo = glowSprite(lampColor, 70, 0); halo.position.set(0, 3, 0); g.add(halo); g.userData.lamps.push(halo);
    const refl = glowSprite(lampColor, 1, 0); refl.scale.set(18, 90, 1); refl.position.set(0, -30, 0); g.add(refl); g.userData.lamps.push(refl); refl.userData.refl = true;
  }
  bakeStatic(g, false, true);
  if (REAL_BOATS.n < 6) { // 가까운 몇 척만 실사 배로 바꾼다 (많으면 무거워짐)
    const name = REAL_BOATS.names[REAL_BOATS.n++ % REAL_BOATS.names.length];
    makeProp(name, 12, 'z').then(m => { if (!m) return; g.children.forEach((c: any) => { if (!c.isSprite) c.visible = false; }); m.position.y = -.2; g.add(m); });
  }
  return g;
}
const REAL_BOATS = { n: 0, names: ['trawler', 'smallboat', 'consoleboat', 'squidboat', 'sportboat'] };

// 콘크리트 질감 (얼룩·균열·이음매)
let _conc: THREE.Texture | null = null;
function concreteTex() {
  if (_conc) return _conc;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
  g.fillStyle = '#a9a8a2'; g.fillRect(0, 0, 256, 256); let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${r() < .5 ? '60,60,58' : '230,228,220'},${r() * .12})`; g.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2); }
  for (let i = 0; i < 12; i++) { const x = r() * 256, y = r() * 256, rr = 20 + r() * 60; const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, 'rgba(70,72,68,.25)'); gr.addColorStop(1, 'rgba(70,72,68,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); }
  g.strokeStyle = 'rgba(50,50,48,.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 128); g.lineTo(256, 128); g.stroke();
  for (let i = 0; i < 5; i++) { g.strokeStyle = 'rgba(55,55,52,.35)'; g.lineWidth = 1; g.beginPath(); let x = r() * 256, y = r() * 256; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - .5) * 40; y += (r() - .5) * 40; g.lineTo(x, y); } g.stroke(); }
  _conc = new THREE.CanvasTexture(c); _conc.colorSpace = THREE.SRGBColorSpace; _conc.wrapS = _conc.wrapT = THREE.RepeatWrapping; _conc.anisotropy = 8; return _conc;
}
// 갯바위 질감: 거친 알갱이, 갈라진 틈, 노란 지의류, 하얀 소금 얼룩
let _rockT: THREE.CanvasTexture | null = null;
function rockTex() {
  if (_rockT) return _rockT;
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!;
  g.fillStyle = '#b4aca2'; g.fillRect(0, 0, 512, 512); let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) { const x = r() * 512, y = r() * 512, rr = 30 + r() * 110; const gr = g.createRadialGradient(x, y, 0, x, y, rr); const d = r() < .5; gr.addColorStop(0, d ? 'rgba(60,55,50,.35)' : 'rgba(235,228,215,.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 512, 512); }
  for (let i = 0; i < 16000; i++) { g.fillStyle = `rgba(${r() < .55 ? '40,36,32' : '240,235,225'},${r() * .22})`; g.fillRect(r() * 512, r() * 512, 1 + r() * 2.5, 1 + r() * 2.5); }
  for (let i = 0; i < 40; i++) { const x = r() * 512, y = r() * 512; g.fillStyle = `rgba(${200 + r() * 40},${170 + r() * 40},${60 + r() * 30},${.35 + r() * .3})`; for (let k = 0; k < 8; k++) { g.beginPath(); g.arc(x + (r() - .5) * 18, y + (r() - .5) * 18, 1.5 + r() * 4, 0, 7); g.fill(); } }
  for (let i = 0; i < 22; i++) { g.strokeStyle = `rgba(25,22,20,${.4 + r() * .35})`; g.lineWidth = 1 + r() * 2; g.beginPath(); let x = r() * 512, y = r() * 512; g.moveTo(x, y); for (let k = 0; k < 9; k++) { x += (r() - .5) * 46; y += (r() - .5) * 46; g.lineTo(x, y); } g.stroke(); }
  _rockT = new THREE.CanvasTexture(c); _rockT.colorSpace = THREE.SRGBColorSpace; _rockT.wrapS = _rockT.wrapT = THREE.RepeatWrapping; _rockT.anisotropy = 8; _rockT.repeat.set(3, 3); return _rockT;
}
// 테트라포드: 중심에서 정사면체 방향으로 뻗은 다리 4개
function tetrapodGeo() {
  const parts: THREE.BufferGeometry[] = []; const dirs = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
  for (const d of dirs) { const v = new THREE.Vector3(...d as [number, number, number]).normalize(); const leg = new THREE.CylinderGeometry(.32, .55, 1.5, 10); leg.translate(0, .75, 0); leg.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v)); parts.push(leg.index ? leg.toNonIndexed() : leg); }
  const g = mergeGeometries(parts.map(p => { p.deleteAttribute('uv'); return p; })); g.computeVertexNormals(); return g;
}

export function makeScenery(kind: string, seed: number): Scenery {
  REAL_BOATS.n = 0;
  const group = new THREE.Group(); const lights: THREE.Object3D[] = []; const beams: THREE.Object3D[] = [];
  const rnd = seeded(seed * 9973 + 17);
  const boats: THREE.Group[] = [];
  const add = (m: THREE.Object3D) => { group.add(m); return m; };
  const islands = (n: number, minD: number, maxD: number, minR: number, maxR: number, style: IslandStyle, hMul = .35, arc: [number, number] = [0, Math.PI * 2]) => {
    for (let i = 0; i < n; i++) {
      const a = arc[0] + rnd() * (arc[1] - arc[0]); const d = minD + rnd() * (maxD - minD); const r = minR + rnd() * (maxR - minR);
      const m = makeIsland(r, r * hMul * (.7 + rnd() * .6), rnd() * 100, style, .8 + rnd() * .8);
      m.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); m.rotation.y = rnd() * 6; add(m);
    }
  };
  const ridge = (d: number, a0: number, a1: number, h: number, style: IslandStyle = 'ridge') => {
    const n = 7; for (let i = 0; i < n; i++) {
      const a = a0 + (a1 - a0) * (i / (n - 1)); const r = d * .22;
      const m = makeIsland(r, h * (.7 + rnd() * .6), rnd() * 50, style, 1.6);
      m.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); m.rotation.y = -a; add(m);
    }
  };
  const townLights = (cx: number, cz: number, spread: number, n: number, color = '#ffd9a0') => {
    const geo = new THREE.BufferGeometry(); const p: number[] = [];
    for (let i = 0; i < n; i++) p.push(cx + (rnd() - .5) * spread, 2 + rnd() * 25, cz + (rnd() - .5) * spread * .3);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: true }));
    add(pts); lights.push(pts);
  };

  if (kind === 'harbor') {
    // 산과 마을
    ridge(1400, Math.PI * .65, Math.PI * 1.35, 260, 'green');
    islands(4, 900, 2600, 120, 320, 'green', .45, [-1, 1]);
    // 방파제 + 등대
    const bwMat = new THREE.MeshLambertMaterial({ color: '#a7a9a6' });
    const bw1 = new THREE.Mesh(new THREE.BoxGeometry(14, 5, 260), bwMat); bw1.position.set(-170, 1, -80); bw1.rotation.y = .35; add(bw1);
    const bw2 = new THREE.Mesh(new THREE.BoxGeometry(14, 5, 200), bwMat); bw2.position.set(-150, 1, 160); bw2.rotation.y = -.5; add(bw2);
    // 테트라포드 느낌 블록
    for (let i = 0; i < 70; i++) { const b = box(4, 3, 4, '#8c8f8c', 0, 0, 0); const t = rnd(); b.position.set(-160 + (t - .5) * 90 + 6, .2, -80 + (t - .5) * 245); b.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); add(b); }
    const lh = (x: number, z: number, red: boolean) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, 14, 16), new THREE.MeshLambertMaterial({ color: red ? '#d6332b' : '#f3f3f0' }));
      body.position.y = 9; g.add(body);
      g.add(box(5.4, .6, 5.4, '#555', 0, 16.3, 0));
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 2.4, 12), new THREE.MeshLambertMaterial({ color: '#fff7c0', emissive: '#000' }));
      lamp.position.y = 17.8; g.add(lamp);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(2, 2, 12), new THREE.MeshLambertMaterial({ color: red ? '#b72a24' : '#2a7a3a' })); cap.position.y = 20; g.add(cap);
      const gl = glowSprite(red ? '#ff5040' : '#60ff80', 40, 0); gl.position.y = 17.8; g.add(gl); lights.push(gl);
      g.userData.blink = gl; g.position.set(x, 0, z); add(g); beams.push(g);
      makeProp('lighthouse', 21, 'y').then(m => { if (!m) return; g.children.forEach((c: any) => { if (c !== gl) c.visible = false; }); m.position.y = -.5; g.add(m); });
      return g;
    };
    lh(-215, -205, true); lh(-235, 250, false);
    // 마을 건물
    for (let i = 0; i < 60; i++) {
      const a = Math.PI * .8 + rnd() * .5; const d = 520 + rnd() * 160;
      const h = 6 + rnd() * 20; const c = ['#e8e2d8', '#d7d0c4', '#b8c4cc', '#e6d2b8', '#c9d6c8'][Math.floor(rnd() * 5)];
      const b = box(10 + rnd() * 16, h, 10 + rnd() * 12, c, Math.cos(a) * d, h / 2 - 1, Math.sin(a) * d); b.rotation.y = rnd(); add(b);
    }
    townLights(-560, 0, 600, 110);
    for (let i = 0; i < 6; i++) { const b = makeFarBoat(); b.position.set(-200 + rnd() * 80, 0, -40 + rnd() * 200); b.rotation.y = rnd() * 6; b.scale.setScalar(.9); add(b); boats.push(b); }
  } else if (kind === 'pier' || kind === 'pierin') {
    // ── 방파제: 플레이어는 x=-1.05 (끝 모서리 x=-1.9), 위 높이 3m, 방파제는 z 방향으로 길게 ──
    const inner = kind === 'pierin';
    const near = new THREE.Group(); near.userData.dynamic = true; add(near);
    const conc = new THREE.MeshStandardMaterial({ color: '#ffffff', map: concreteTex(), roughness: .95 });
    const topT = concreteTex().clone(); topT.repeat.set(2, 80); topT.needsUpdate = true;
    const topM = new THREE.MeshStandardMaterial({ color: '#ffffff', map: topT, roughness: .92 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(8.9, 17, 420), [conc, conc, topM, conc, conc, conc]); body.position.set(2.55, -5.5, 150); body.receiveShadow = true; body.castShadow = true; near.add(body);
    const sideT = concreteTex().clone(); sideT.repeat.set(70, 3); sideT.needsUpdate = true; (body.material as THREE.Material[])[1] = new THREE.MeshStandardMaterial({ map: sideT, roughness: .95 });
    // 물때 자국(수면 근처 검푸른 띠)
    const algae = new THREE.Mesh(new THREE.PlaneGeometry(420, 2.4), new THREE.MeshStandardMaterial({ color: '#2b3a2c', roughness: .8, transparent: true, opacity: .85 }));
    algae.rotation.y = -Math.PI / 2; algae.position.set(-1.905, -.2, 150); near.add(algae);
    // 바깥쪽 파라펫 + 모서리 안전선
    const para = new THREE.Mesh(new THREE.BoxGeometry(1, 1.4, 420), conc); para.position.set(6.5, 3.7, 150); para.castShadow = para.receiveShadow = true; near.add(para);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(.22, .02, 420), new THREE.MeshStandardMaterial({ color: '#f2c21a', roughness: .6 })); stripe.position.set(-1.78, 3.012, 150); near.add(stripe);
    // 계선주
    for (let z = -40; z < 300; z += 24) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.18, .24, .55, 12), new THREE.MeshStandardMaterial({ color: '#3a3d40', roughness: .5, metalness: .4 })); b.position.set(-1.35, 3.27, z + 9); b.castShadow = true; near.add(b); }
    // 가로등 (밤에 켜짐) + 플레이어 근처 실제 조명
    for (let z = -36; z < 300; z += 30) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(.07, .1, 6, 8), new THREE.MeshStandardMaterial({ color: '#8d9399', metalness: .6, roughness: .4 })); pole.position.set(5.6, 6, z); pole.castShadow = true; near.add(pole);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, .08, .12), pole.material); arm.position.set(4.9, 8.9, z); near.add(arm);
      const head = new THREE.Mesh(new THREE.BoxGeometry(.6, .14, .3), new THREE.MeshStandardMaterial({ color: '#fff3d0', emissive: '#000' })); head.position.set(4.2, 8.82, z); near.add(head);
      const gl = glowSprite('#ffd9a0', 2.6, 0); gl.position.set(4.2, 8.6, z); near.add(gl); lights.push(gl);
    }
    const pl = new THREE.PointLight('#ffd9a0', 0, 26, 1.6); pl.position.set(3.2, 8.4, -6); near.add(pl); group.userData.pl = pl;
    // 테트라포드 (바깥 바다 쪽)
    const tg = tetrapodGeo(); const n = 420; const im = new THREE.InstancedMesh(tg, new THREE.MeshStandardMaterial({ color: '#b8b6ae', map: concreteTex(), roughness: .9 }), n);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < n; i++) { const z = -70 + rnd() * 390, x = 7.4 + rnd() * 8, y = 3.2 - (x - 7.4) * .6 + rnd() * 1.2 - (z < -50 ? (-50 - z) * .1 : 0);
      e.set(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28); q.setFromEuler(e); m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1).multiplyScalar(.9 + rnd() * .3)); im.setMatrixAt(i, m4); }
    im.castShadow = true; im.receiveShadow = true; near.add(im);
    // 방파제 끝 등대 (외항: 바로 앞 / 내항: 멀리)
    const lhZ = inner ? -190 : -58;
    const lhG = new THREE.Group(); lhG.position.set(2.5, 3, lhZ); near.add(lhG);
    const lhBody = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.9, 11, 18), new THREE.MeshStandardMaterial({ color: '#d6332b', roughness: .55 })); lhBody.position.y = 5.5; lhBody.castShadow = true; lhG.add(lhBody);
    for (let k = 0; k < 2; k++) { const r = new THREE.Mesh(new THREE.CylinderGeometry(1.42 - k * .2, 1.6 - k * .2, .35, 18), new THREE.MeshStandardMaterial({ color: '#f2f2ee' })); r.position.y = 3 + k * 4; lhG.add(r); }
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1.6, 12), new THREE.MeshStandardMaterial({ color: '#fff7c0', emissive: '#331a00' })); lamp.position.y = 11.8; lhG.add(lamp);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.3, 1.2, 12), new THREE.MeshStandardMaterial({ color: '#b72a24' })); cap.position.y = 13.2; lhG.add(cap);
    const lgl = glowSprite('#ff5040', 30, 0); lgl.position.y = 11.8; lhG.add(lgl); lights.push(lgl); lhG.userData.blink = lgl; beams.push(lhG);
    // 주변: 항구 마을, 산, 묶여 있는 배(내항), 지나가는 어선(외항)
    ridge(1500, Math.PI * .55, Math.PI * 1.25, 150, 'green');
    islands(5, 900, 2800, 120, 340, 'green', .42, [-1.2, 1.2]); // v76: 레퍼런스처럼 둥근 초록 섬
    townLights(-200, 600, 900, 120);
    { // v76: 레퍼런스의 해안 마을·흰 등대 (오른쪽 산기슭)
      for (let i = 0; i < 46; i++) { const a = Math.PI * .58 + rnd() * .34; const d = 1180 + rnd() * 140; const h = 7 + rnd() * 9; const c = ['#f2efe8', '#e9e4da', '#dfe6ea', '#f3e7d6'][Math.floor(rnd() * 4)];
        const hb = box(14 + rnd() * 12, h, 12 + rnd() * 10, c, Math.cos(a) * d, h / 2 + 2 + rnd() * 10, Math.sin(a) * d); hb.rotation.y = -a; add(hb);
        const roof = box(15 + rnd() * 10, 2, 13 + rnd() * 8, ['#8a3b2e', '#3c5a7a', '#6a6a6a'][Math.floor(rnd() * 3)], hb.position.x, hb.position.y + h / 2 + 1, hb.position.z); roof.rotation.y = hb.rotation.y; add(roof); }
      const la = Math.PI * .62, ld = 1150; const wl = new THREE.Group(); wl.position.set(Math.cos(la) * ld, 6, Math.sin(la) * ld);
      const tw = new THREE.Mesh(new THREE.CylinderGeometry(4, 5.5, 34, 16), new THREE.MeshLambertMaterial({ color: '#f6f4ee' })); tw.position.y = 17; wl.add(tw);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 6, 16), new THREE.MeshLambertMaterial({ color: '#c8352b' })); top.position.y = 37; wl.add(top);
      const gl2 = glowSprite('#fff2c0', 70, 0); gl2.position.y = 37; wl.add(gl2); lights.push(gl2); add(wl);
    }
    for (let i = 0; i < 40; i++) { const a = Math.PI * .6 + rnd() * .8; const d = 420 + rnd() * 260; const h = 6 + rnd() * 18; const c = ['#e8e2d8', '#d7d0c4', '#b8c4cc', '#e6d2b8', '#c9d6c8'][Math.floor(rnd() * 5)];
      const b = box(10 + rnd() * 14, h, 10 + rnd() * 12, c, Math.cos(a) * d, h / 2 - 1, Math.sin(a) * d + 250); b.rotation.y = rnd(); add(b); }
    if (inner) { for (let i = 0; i < 9; i++) { const b = makeFarBoat(i % 2 ? '#f0f0ee' : '#e8e0c8', 0); b.position.set(-16 - (i % 3) * 9, 0, [-52, -34, 34][Math.floor(i / 3)] + rnd() * 4); /* 내 정면(좌우 22m)은 비워 둔다 */ b.rotation.y = Math.PI / 2 + (rnd() - .5) * .2; b.scale.setScalar(.85); add(b); boats.push(b); } }
    else { for (let i = 0; i < 5; i++) { const b = makeFarBoat('#f2f2f0', 6, '#fff2d0'); const a = Math.PI * .7 + rnd() * .6, d = 250 + rnd() * 900; b.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); b.rotation.y = rnd() * 6; add(b); boats.push(b); } }
  } else if (kind === 'rock') {
    // ── 갯바위: 플레이어는 x=-1.05, 바위 윗면 높이 ≈3m, 바다 쪽 끝 x≈-1.9 ──
    const near = new THREE.Group(); near.userData.dynamic = true; add(near);
    const nz = (x: number, y: number, z: number) => Math.sin(x * .9 + z * .37) * .5 + Math.sin(z * .23 - y * .8) * .6 + Math.sin(x * 2.1 + y * 1.7 + z * 1.3) * .22;
    // 큰 바위 선반 (윗면은 걸을 만큼 평평, 옆면은 울퉁불퉁)
    const shelf = new THREE.BoxGeometry(11, 9, 54, 22, 12, 70); const P = shelf.attributes.position as THREE.BufferAttribute;
    const col: number[] = []; const c1 = new THREE.Color('#8a7f72'), c2 = new THREE.Color('#5a524a'), wet = new THREE.Color('#1f2a22'), barn = new THREE.Color('#8a8578');
    for (let i = 0; i < P.count; i++) {
      let x = P.getX(i), y = P.getY(i), z = P.getZ(i); const wx = x + 3.6, wz = z + 20;
      const top = y > 4.4; const atPlayer = Math.abs(wz) < 2.2 && wx < .6;
      if (top) y += atPlayer ? nz(wx, y, wz) * .04 : nz(wx, y, wz) * .35 + (wx > 4 ? (wx - 4) * .55 : 0);
      else { x += nz(wx, y, wz) * .9; z += nz(z, y, x) * .5; }
      // 바다 쪽 벽은 앞으로 조금씩 튀어나오고, 앞쪽 끝(z)으로 갈수록 낮아짐
      if (x < -5) x -= Math.max(0, -y) * .18;
      y -= Math.max(0, -wz - 3) * .5 + Math.max(0, wz - 40) * .2; // 앞쪽 끝은 바다로 비스듬히 잠김
      P.setXYZ(i, x, y, z);
      const wy = y - .5; const c = new THREE.Color().lerpColors(c2, c1, Math.max(0, Math.min(1, (wy + 1) / 4)) * (.75 + nz(wx * 3, wy * 3, wz * 3) * .18));
      if (wy < .9 && wy > -1.2) c.lerp(wet, .7); if (wy > .9 && wy < 1.7) c.lerp(barn, .35);
      col.push(c.r, c.g, c.b);
    }
    shelf.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); shelf.computeVertexNormals();
    const rockM = new THREE.MeshStandardMaterial({ vertexColors: true, map: rockTex(), roughness: .95, flatShading: true });
    const sh = new THREE.Mesh(shelf, rockM); sh.position.set(3.6, -1.5, 20); sh.castShadow = sh.receiveShadow = true; near.add(sh);
    // 바위 덩어리들: 물속에 반쯤 잠긴 것(바다 쪽) + 뒤쪽 언덕
    const bg = new THREE.IcosahedronGeometry(1, 1); { const bp = bg.attributes.position as THREE.BufferAttribute; for (let i = 0; i < bp.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(bp, i); v.multiplyScalar(1 + nz(v.x * 3, v.y * 3, v.z * 3) * .22); bp.setXYZ(i, v.x, v.y, v.z); } bg.computeVertexNormals(); }
    const n = 140; const im = new THREE.InstancedMesh(bg, new THREE.MeshStandardMaterial({ color: '#8f857a', map: rockTex(), roughness: .95, flatShading: true }), n);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); let k = 0;
    for (let i = 0; i < n * 3 && k < n; i++) {
      const sea = k < 70; const z = (rnd() - .5) * 120; let x: number, y: number, sc: number;
      if (sea) { x = -2.6 - rnd() * 9; if (Math.abs(z) < 7 + (-x - 2.6) * 1.2) continue; y = -.6 + rnd() * .9; sc = .7 + rnd() * 2.2; }
      else { x = 6 + rnd() * 10; y = 3 + (x - 6) * .9 + rnd() * 1.5; sc = 1.2 + rnd() * 3.2; }
      e.set(rnd() * 6, rnd() * 6, rnd() * 6); q.setFromEuler(e); m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sc, sc * (.6 + rnd() * .5), sc)); im.setMatrixAt(k++, m4);
    }
    im.count = k; im.castShadow = im.receiveShadow = true; near.add(im);
    // 따개비: 물에 젖는 높이(0.2~1.6m)의 바다 쪽 바위 벽과 잠긴 바위에 다닥다닥
    { const bgeo = new THREE.ConeGeometry(1, 1.2, 7, 1, true); bgeo.translate(0, .6, 0);
      const nb = 900; const bim = new THREE.InstancedMesh(bgeo, new THREE.MeshStandardMaterial({ color: '#d9d3c4', roughness: .8, side: THREE.DoubleSide }), nb); let kb = 0;
      const up = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i < nb * 2 && kb < nb; i++) {
        let pos: THREE.Vector3, nrm: THREE.Vector3;
        if (i % 3 !== 2) { const z = -6 + rnd() * 40; if (Math.abs(z) < 1.2) continue; pos = new THREE.Vector3(-1.95 - rnd() * .35, .15 + rnd() * 1.5, z); nrm = new THREE.Vector3(-1, (rnd() - .5) * .6, (rnd() - .5) * .6).normalize(); }
        else { const z = (rnd() - .5) * 60; if (Math.abs(z) < 5) continue; pos = new THREE.Vector3(-3 - rnd() * 6, .2 + rnd() * .7, z); nrm = new THREE.Vector3((rnd() - .5), 1, (rnd() - .5)).normalize(); }
        const sc = .035 + rnd() * .07; q.setFromUnitVectors(up, nrm); m4.compose(pos, q, new THREE.Vector3(sc, sc * (.6 + rnd() * .6), sc)); bim.setMatrixAt(kb++, m4);
      }
      bim.count = kb; near.add(bim); }
    // 파도가 바위에 부딪혀 튀는 물보라
    { const pts = [[-4.5, -9], [-6, 7], [-3.2, 14], [-8, -16], [-2.4, -5.5], [-9.5, 3], [-5, 22]];
      const sprays: { g: THREE.Group; t: number; dur: number; s: THREE.Sprite[]; v: THREE.Vector3[] }[] = [];
      for (const [x, z] of pts) { const g = new THREE.Group(); g.position.set(x, 0, z); g.userData.dynamic = true; const ss: THREE.Sprite[] = []; const vv: THREE.Vector3[] = [];
        for (let k = 0; k < 9; k++) { const sp = glowSprite('#ffffff', 1, 0); (sp.material as THREE.SpriteMaterial).depthWrite = false; g.add(sp); ss.push(sp); vv.push(new THREE.Vector3()); }
        near.add(g); sprays.push({ g, t: -rnd() * 4, dur: 1.4 + rnd() * .6, s: ss, v: vv }); }
      group.userData.sprays = sprays; }
    // 뒤쪽 해안 절벽 (멀리, 등 뒤 육지 쪽)
    for (let i = 0; i < 5; i++) { const m = makeIsland(40 + rnd() * 25, 35 + rnd() * 25, rnd() * 50, i % 2 ? 'green' : 'rock', 1.3); m.position.set(190 + rnd() * 60, -2, -260 + i * 130); add(m); }
    // 바다 쪽 바위섬 (여)
    for (let i = 0; i < 6; i++) { const a = -1 + rnd() * 2; const d = 70 + rnd() * 260; const r = 6 + rnd() * 20; const m = makeIsland(r, r * (.5 + rnd() * .8), rnd() * 50, i % 2 ? 'karst' : 'rock', .8 + rnd() * .7); m.position.set(-Math.cos(a) * d, 0, Math.sin(a) * d); add(m); }
    islands(5, 1000, 3600, 200, 600, 'green', .5); islands(4, 700, 2600, 50, 180, 'karst', .55);
    for (let i = 0; i < 4; i++) { const b = makeFarBoat('#f2f2f0', 6, '#fff2d0'); const a = Math.PI * .7 + rnd() * .6, d = 300 + rnd() * 1000; b.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); b.rotation.y = rnd() * 6; add(b); boats.push(b); }
    // 밤: 멀리 등대 하나
    const lg = glowSprite('#ff5040', 30, 0); lg.position.set(-260, 18, -380); const lgG = new THREE.Group(); lgG.add(lg); lgG.userData.blink = lg; lights.push(lg); add(lgG); beams.push(lgG);
  } else if (kind === 'west' || kind === 'flat') {
    islands(kind === 'flat' ? 3 : 6, 900, 3800, 160, 520, 'west', .22);
    ridge(4200, Math.PI * .7, Math.PI * 1.3, 160, 'west');
    townLights(-4000, 300, 1600, 140, '#ffe2b0');
    for (let i = 0; i < (kind === 'flat' ? 14 : 6); i++) { const b = makeFarBoat(rnd() < .5 ? '#f0f0ee' : '#e8e0c8'); const a = rnd() * 6.28, d = 150 + rnd() * 900; b.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); b.rotation.y = rnd() * 6; add(b); boats.push(b); }
  } else if (kind === 'south') {
    islands(6, 700, 4200, 180, 700, 'green', .5); islands(7, 600, 3200, 60, 220, 'karst', .55);
    for (let i = 0; i < 8; i++) { const b = makeFarBoat('#f2f2f0', 6, '#fff2d0'); const a = rnd() * 6.28, d = 300 + rnd() * 1500; b.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); b.rotation.y = rnd() * 6; add(b); boats.push(b); }
  } else if (kind === 'reef') {
    // 가까운 검은 바위섬
    for (let i = 0; i < 7; i++) {
      const a = -1.2 + rnd() * 2.4; const d = 60 + rnd() * 160; const r = 8 + rnd() * 26;
      const m = makeIsland(r, r * (.6 + rnd() * .9), rnd() * 50, i % 3 === 0 ? 'karst' : 'rock', .7 + rnd() * .8); m.position.set(-Math.cos(a) * d, 0, Math.sin(a) * d); add(m);
    }
    islands(5, 1100, 3800, 200, 600, 'green', .5); islands(4, 800, 2600, 50, 160, 'karst', .55);
    for (let i = 0; i < 4; i++) { const b = makeFarBoat('#f2f2f0', 4, '#fff2d0'); const a = rnd() * 6.28, d = 300 + rnd() * 900; b.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); b.rotation.y = rnd() * 6; add(b); boats.push(b); }
  } else if (kind === 'fleet') {
    islands(2, 6000, 7000, 500, 900, 'green', .35);
    for (let i = 0; i < 26; i++) { const b = makeFarBoat('#eef2f4', 10, '#dfffe8'); const a = rnd() * 6.28, d = 220 + rnd() * 2600; b.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); b.rotation.y = rnd() * 6; add(b); boats.push(b); }
  } else if (kind === 'east') {
    ridge(5200, -Math.PI * .25, Math.PI * .25, 900, 'ridge'); // 등 뒤(서쪽)로 태백산맥 능선
    townLights(5000, 0, 3000, 200, '#ffe6c0');
    for (let i = 0; i < 14; i++) { const b = makeFarBoat('#eef2f4', 12, '#e8ffd8'); const a = rnd() * 6.28, d = 600 + rnd() * 3000; b.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); b.rotation.y = rnd() * 6; add(b); boats.push(b); }
  } else {
    const v = makeIsland(2600, 1300, 7, 'volcano', 1.3); v.position.set(-5200, 0, 3400); add(v);
    islands(2, 3000, 5000, 200, 400, 'green', .4);
    for (let i = 0; i < 4; i++) { const b = makeFarBoat(); const a = rnd() * 6.28, d = 400 + rnd() * 1500; b.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); b.rotation.y = rnd() * 6; add(b); boats.push(b); }
  }
  // 부표: 파도에 맞춰 까딱이는 실사 소품
  const bobs: THREE.Object3D[] = [];
  if (['harbor', 'pier', 'pierin', 'rock', 'west', 'flat', 'south'].includes(kind)) for (let i = 0; i < 4; i++) {
    const a = rnd() * 6.28, d = 60 + rnd() * 160; const px = Math.cos(a) * d, pz = Math.sin(a) * d;
    makeProp('buoy', 1.3, 'y').then(m => { if (!m) return; const h = new THREE.Group(); h.position.set(px, 0, pz); h.add(m); group.add(h); bobs.push(h); });
  }
  for (const b of boats) b.userData.dynamic = true; for (const b of beams) b.userData.dynamic = true;
  bakeStatic(group, false, true);
  const sc = { update(t: number, night: number, wave: (x: number, z: number) => number) {
    for (const h of bobs) { h.position.y = wave(h.position.x, h.position.z) - .25; h.rotation.z = Math.sin(t * 1.3 + h.position.x) * .12; h.rotation.x = Math.cos(t * 1.1 + h.position.z) * .1; }
    for (const l of lights) {
      const m = (l as any).material; if (!m) continue;
      if (l === (l.parent?.userData.blink)) m.opacity = night * (Math.sin(t * 2.4 + l.parent!.position.x) > .55 ? 1 : 0.0);
      else m.opacity = night * (l.type === 'Points' ? .75 : 1);
    }
    if (group.userData.pl) (group.userData.pl as THREE.PointLight).intensity = night * 10;
    const sprays = group.userData.sprays as any[] | undefined;
    if (sprays) { const dt = Math.min(.1, t - (group.userData.lt ?? t)); group.userData.lt = t;
      for (const sp of sprays) {
        sp.t += dt;
        if (sp.t > sp.dur + 1.5 + Math.random() * 3) { sp.t = 0; const big = .7 + Math.random() * .8; sp.v.forEach((v: THREE.Vector3) => v.set((Math.random() - .5) * 2.2 * big, (2.8 + Math.random() * 3.2) * big, (Math.random() - .5) * 2.2 * big)); sp.s.forEach((s: THREE.Sprite, i: number) => { s.position.set((Math.random() - .5) * .8, .3, (Math.random() - .5) * .8); s.userData.sz = (.6 + Math.random() * 1.2) * big; }); group.userData.onSpray?.(sp.g.getWorldPosition(new THREE.Vector3()), big); }
        const k = sp.t / sp.dur;
        sp.s.forEach((s: THREE.Sprite, i: number) => { const v = sp.v[i];
          if (k >= 0 && k < 1) { v.y -= 9.8 * dt; s.position.addScaledVector(v, dt); if (s.position.y < .1) s.position.y = .1; const sz = (s.userData.sz || 1) * (1 + k * 2.2); s.scale.set(sz, sz, 1); (s.material as THREE.SpriteMaterial).opacity = (1 - k) * .75 * (1 - night * .5); }
          else (s.material as THREE.SpriteMaterial).opacity = 0; });
      } }
    for (const b of boats) {
      b.position.y = wave(b.position.x, b.position.z) * .7 - .2;
      b.rotation.z = Math.sin(t * .8 + b.position.x) * .04; b.rotation.x = Math.sin(t * .6 + b.position.z) * .03;
      for (const s of b.userData.lamps) (s as THREE.Sprite).material.opacity = night * (s.userData.refl ? .3 : s.scale.x > 30 ? .2 : .6);
    }
  }, group, lights, boats, beams } as Scenery;
  return sc;
}

// 갈매기
export function makeGulls(n = 4) {
  const g = new THREE.Group(); const birds: { m: THREE.Group; r: number; h: number; s: number; p: number; wl: THREE.Mesh; wr: THREE.Mesh }[] = [];
  const mat = new THREE.MeshLambertMaterial({ color: '#f4f4f2', side: THREE.DoubleSide });
  const tip = new THREE.MeshLambertMaterial({ color: '#3a3f45', side: THREE.DoubleSide });
  for (let i = 0; i < n; i++) {
    const m = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(.09, .4, 3, 6), mat); body.rotation.z = Math.PI / 2; m.add(body);
    const wingG = new THREE.BufferGeometry(); wingG.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -.12, 0, 0, .14, .75, .02, .02], 3)); wingG.computeVertexNormals();
    const wl = new THREE.Mesh(wingG, mat); const wr = new THREE.Mesh(wingG, mat); wr.scale.x = -1;
    const tipG = new THREE.BufferGeometry(); tipG.setAttribute('position', new THREE.Float32BufferAttribute([.6, .015, -.03, .6, .015, .07, .8, .02, .02], 3));
    wl.add(new THREE.Mesh(tipG, tip)); wr.add(new THREE.Mesh(tipG, tip));
    const holder = new THREE.Group(); holder.rotation.y = Math.PI / 2; holder.add(wl, wr); m.add(holder);
    m.scale.setScalar(1.6); g.add(m);
    birds.push({ m, r: 18 + Math.random() * 30, h: 12 + Math.random() * 14, s: .25 + Math.random() * .2, p: Math.random() * 6, wl, wr });
  }
  return {
    group: g, update(t: number, vis: number) {
      g.visible = vis > .05;
      for (const b of birds) {
        const a = t * b.s + b.p;
        b.m.position.set(Math.cos(a) * b.r - 8, b.h + Math.sin(t * .7 + b.p) * 2, Math.sin(a) * b.r);
        b.m.rotation.y = -a; b.m.rotation.z = -.3;
        const f = Math.sin(t * 7 + b.p) * .6 * (Math.sin(t * .5 + b.p) > -.2 ? 1 : .1);
        b.wl.rotation.z = f; b.wr.rotation.z = -f;
      }
    }
  };
}

// 비

/* 눈: 천천히 흔들리며 내리는 점 입자 */
export function makeSnow(count = 3200) {
  const p = new Float32Array(count * 3), ph = new Float32Array(count);
  for (let i = 0; i < count; i++) { p.set([(Math.random() - .5) * 36, Math.random() * 20, (Math.random() - .5) * 36], i * 3); ph[i] = Math.random() * 6.28; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('ph', new THREE.BufferAttribute(ph, 1));
  const U = { uT: { value: 0 }, uOp: { value: 0 }, uPx: { value: 1 } };
  const m = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `uniform float uT; uniform float uPx; attribute float ph; void main(){ vec3 p = position; p.y = mod(p.y - uT * 1.6, 20.0) - 4.0; p.x += sin(uT * 0.7 + ph) * 0.6 + uT * 0.0; p.z += cos(uT * 0.5 + ph * 1.3) * 0.5; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(uPx * (2.4 + fract(ph) * 2.2) * 12.0 / max(1.0, -mv.z), 1.5, 9.0); }`,
    fragmentShader: `uniform float uOp; void main(){ vec2 c = gl_PointCoord - .5; float d = length(c); float a = smoothstep(.5, .15, d); gl_FragColor = vec4(1.0, 1.0, 1.0, a * .85 * uOp); }`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 4;
  return { mesh: pts, U };
}

export function makeRain(count = 2600) {
  const p = new Float32Array(count * 6);
  for (let i = 0; i < count; i++) { const x = (Math.random() - .5) * 40, y = Math.random() * 22, z = (Math.random() - .5) * 40; p.set([x, y, z, x + .04, y - .45, z], i * 6); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const U = { uT: { value: 0 }, uOp: { value: 0 } };
  const m = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `uniform float uT; void main(){ vec3 p = position; p.y = mod(p.y - uT * 18.0, 22.0) - 4.0; p.x += p.y * 0.08; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float uOp; void main(){ gl_FragColor = vec4(0.8, 0.85, 0.9, 0.32 * uOp); }`,
  });
  const l = new THREE.LineSegments(g, m); l.frustumCulled = false; l.renderOrder = 4;
  return { mesh: l, U };
}
