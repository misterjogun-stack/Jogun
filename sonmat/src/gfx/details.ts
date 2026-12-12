// 디테일 — 절차적 텍스처 · 갑판 소품 · 조타실 부속 · 여분 로드 · 펜더 · 구명환
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const cache = new Map<string, THREE.Texture>();
function canvasTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, srgb = true, repeat?: [number, number]) {
  const k = key + (repeat ? repeat.join('x') : '');
  if (cache.has(k)) return cache.get(k)!;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; draw(g, w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; if (repeat) t.repeat.set(repeat[0], repeat[1]); t.anisotropy = 8;
  cache.set(k, t); return t;
}
function rnd(seed: number) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

// 갑판: 미끄럼 방지 다이아몬드 패턴 + 마모 + 물기
export function deckMaps() {
  const map = canvasTex('deck', 512, 512, (g, w, h) => {
    g.fillStyle = '#b9bfc2'; g.fillRect(0, 0, w, h);
    const r = rnd(11);
    for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < w; x += 16) {
      g.fillStyle = `rgba(255,255,255,${.18 + r() * .1})`; g.beginPath(); g.moveTo(x + 8, y + 2); g.lineTo(x + 14, y + 8); g.lineTo(x + 8, y + 14); g.lineTo(x + 2, y + 8); g.fill();
      g.fillStyle = `rgba(40,48,52,${.12 + r() * .08})`; g.fillRect(x + 7, y + 11, 3, 2);
    }
    for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${r() < .5 ? '255,255,255' : '50,56,60'},${r() * .14})`; g.fillRect(r() * w, r() * h, 2, 2); }
    for (let i = 0; i < 22; i++) { g.strokeStyle = `rgba(60,66,70,${.06 + r() * .12})`; g.lineWidth = 1 + r() * 3; g.beginPath(); const x = r() * w, y = r() * h; g.moveTo(x, y); g.lineTo(x + (r() - .5) * 160, y + (r() - .5) * 40); g.stroke(); }
    for (let i = 0; i < 10; i++) { const x = r() * w, y = r() * h, rr = 30 + r() * 90; const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, 'rgba(70,80,86,.22)'); gr.addColorStop(1, 'rgba(70,80,86,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    g.strokeStyle = 'rgba(70,76,80,.45)'; g.lineWidth = 3; for (let y = 0; y < h; y += 128) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  });
  const rough = canvasTex('deckR', 256, 256, (g, w, h) => {
    g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, w, h); const r = rnd(5);
    for (let i = 0; i < 9; i++) { const x = r() * w, y = r() * h, rr = 20 + r() * 60; const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, 'rgba(20,20,20,.9)'); gr.addColorStop(.6, 'rgba(40,40,40,.5)'); gr.addColorStop(1, 'rgba(40,40,40,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  }, false);
  return { map, rough };
}
export function fabricTex(base: string, key: string) {
  return canvasTex('fab' + key, 256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h); const r = rnd(key.length * 31 + 7);
    for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) { g.fillStyle = `rgba(${(x + y) % 8 ? '0,0,0' : '255,255,255'},${.05 + r() * .06})`; g.fillRect(x, y, 3, 3); }
    for (let i = 0; i < 18; i++) { g.strokeStyle = `rgba(0,0,0,${.08 + r() * .1})`; g.lineWidth = 2 + r() * 4; g.beginPath(); const y = r() * h; g.moveTo(0, y); g.bezierCurveTo(w * .3, y + (r() - .5) * 30, w * .7, y + (r() - .5) * 30, w, y + (r() - .5) * 10); g.stroke(); }
  }, true, [1, 2]);
}
export function corkTex() {
  return canvasTex('cork', 256, 256, (g, w, h) => {
    g.fillStyle = '#b98a57'; g.fillRect(0, 0, w, h); const r = rnd(9);
    for (let i = 0; i < 2600; i++) { const s = 1 + r() * 3; g.fillStyle = `rgba(${r() < .5 ? '80,50,25' : '230,200,150'},${.15 + r() * .3})`; g.fillRect(r() * w, r() * h, s, s); }
    for (let y = 0; y < h; y += 32) { g.fillStyle = 'rgba(70,45,20,.35)'; g.fillRect(0, y, w, 2); }
  }, true, [2, 1]);
}
export function evaTex() {
  return canvasTex('eva', 128, 128, (g, w, h) => {
    g.fillStyle = '#17191c'; g.fillRect(0, 0, w, h); const r = rnd(3);
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(255,255,255,${r() * .06})`; g.fillRect(r() * w, r() * h, 1.5, 1.5); }
  }, true, [3, 1]);
}
export function lineSpoolTex(color: string) {
  return canvasTex('spool' + color, 64, 256, (g, w, h) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3) { g.fillStyle = `rgba(0,0,0,${y % 6 ? .18 : .05})`; g.fillRect(0, y, w, 1); }
    for (let x = 0; x < w; x += 5) { g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(x, 0, 1, h); }
  }, true, [1, 3]);
}
export function knurlTex() {
  return canvasTex('knurl', 64, 64, (g, w, h) => {
    g.fillStyle = '#9aa3ab'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(30,35,40,.55)'; g.lineWidth = 1.5;
    for (let i = -w; i < w * 2; i += 6) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.stroke(); }
  }, true, [4, 1]);
}

const S = (c: string, r = .5, m = 0, x: any = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...x });
const steel = () => S('#d3d9de', .22, .95);

// 여분 로드 (난간 거치대에 꽂아 둔 낚싯대)
export function spareRod(color: string, reelColor: string, len = 2.0): THREE.Group {
  const g = new THREE.Group(); const blank = new THREE.MeshPhysicalMaterial({ color, roughness: .3, metalness: .2, clearcoat: 1, clearcoatRoughness: .15 });
  const parts: THREE.BufferGeometry[] = [];
  const shaft = new THREE.CylinderGeometry(.0035, .011, len, 8, 1, true); shaft.translate(0, len / 2 + .2, 0); parts.push(shaft);
  g.add(new THREE.Mesh(mergeGeometries(parts), blank));
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(.015, .016, .38, 10), S('#141518', .9, 0, { map: evaTex() })); grip.position.y = .05; g.add(grip);
  const reel = new THREE.Mesh(new THREE.CylinderGeometry(.036, .036, .06, 14), S(reelColor, .3, .7)); reel.rotation.z = Math.PI / 2; reel.position.set(0, .28, -.03); g.add(reel);
  const wraps = new THREE.MeshStandardMaterial({ color: '#c9a24a', roughness: .3, metalness: .8 });
  for (let i = 1; i <= 5; i++) { const y = .3 + len * i / 6; const r0 = .011 - (.0075 * (y - .2) / len); const gd = new THREE.Mesh(new THREE.TorusGeometry(r0 * 1.6 + .004, .0012, 4, 10), steel()); gd.position.set(0, y, -.012 - r0); g.add(gd); const w = new THREE.Mesh(new THREE.CylinderGeometry(r0 + .0012, r0 + .0012, .012, 8, 1, true), wraps); w.position.y = y; g.add(w); }
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(.0032, .0035, .1, 6), S('#ff6a2b', .4)); tip.position.y = len + .15; g.add(tip);
  return g;
}

export function addBoatDetails(group: THREE.Group, gunwaleAt: (z: number) => number, beamAt: (z: number) => number) {
  const add = (m: THREE.Object3D) => { group.add(m); return m; };
  // 고무 방현재 띠 (뱃전 바깥)
  const rub = S('#1d1f22', .8);
  for (const side of [-1, 1]) {
    const pts: THREE.Vector3[] = []; for (let z = 6.2; z >= -8.3; z -= .5) pts.push(new THREE.Vector3(side * (beamAt(z) + .045), gunwaleAt(z) - .16, z));
    add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, .045, 6), rub));
  }
  // 펜더 (선체 옆에 매단 공기 방현재) + 로프
  const fenderMat = S('#f2f3f0', .45), fenderCap = S('#2756a8', .5), rope = S('#d8c9a8', .9);
  for (const [z, side] of [[3.0, -1], [-.4, -1], [4.0, 1], [-2.6, 1]] as number[][]) {
    const f = new THREE.Group(); const top = gunwaleAt(z);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(.11, .38, 6, 14), fenderMat); body.position.y = -.55; f.add(body);
    for (const y of [-.29, -.81]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .05, 12), fenderCap); cap.position.y = y; f.add(cap); }
    const r = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .3, 5), rope); r.position.y = -.12; f.add(r);
    f.position.set(side * (beamAt(z) + .13), top, z); f.rotation.z = side * .08; add(f);
  }
  // 구명환 (조타실 뒷벽)
  const ring = new THREE.Group();
  const rmat = S('#ff5a1f', .55), wmat = S('#f6f6f2', .5);
  for (let i = 0; i < 8; i++) { const seg = new THREE.Mesh(new THREE.TorusGeometry(.26, .06, 10, 10, Math.PI / 4), i % 2 ? wmat : rmat); seg.rotation.z = i * Math.PI / 4; ring.add(seg); }
  const rl = new THREE.Mesh(new THREE.TorusGeometry(.32, .008, 4, 32), rope); ring.add(rl);
  ring.position.set(-.72, 2.15, -2.48); add(ring);
  // 조타실 부속: 창틀, 와이퍼, 사다리, 구명뗏목, 탐조등, 혼
  const frame = S('#2a2e33', .6);
  for (const x of [-.9, -.3, .3, .9]) { const fr = new THREE.Mesh(new THREE.BoxGeometry(.05, .74, .05), frame); fr.position.set(x, 2.7, -6.49); add(fr); }
  for (const z of [-5.8, -4.6, -3.4]) for (const s of [-1, 1]) { const fr = new THREE.Mesh(new THREE.BoxGeometry(.05, .74, .05), frame); fr.position.set(s * 1.37, 2.7, z); add(fr); }
  const wiper = new THREE.Mesh(new THREE.BoxGeometry(.5, .015, .015), frame); wiper.position.set(-.55, 2.5, -6.53); wiper.rotation.z = .5; add(wiper);
  const lad = new THREE.Group(); for (const x of [-.2, .2]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.016, .016, 2.2, 6), steel()); r.position.set(x, 0, 0); lad.add(r); }
  for (let i = 0; i < 6; i++) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.013, .013, .4, 6), steel()); r.rotation.z = Math.PI / 2; r.position.y = -.9 + i * .36; lad.add(r); }
  lad.position.set(-1.05, 2.15, -2.45); add(lad);
  const raft = new THREE.Mesh(new THREE.CapsuleGeometry(.24, .5, 6, 14), S('#f4f4f0', .4)); raft.rotation.z = Math.PI / 2; raft.position.set(.5, 3.6, -5.6); add(raft);
  const band = new THREE.Mesh(new THREE.TorusGeometry(.245, .012, 4, 18), S('#1e1e1e', .8)); band.rotation.y = Math.PI / 2; band.position.set(.5, 3.6, -5.6); add(band);
  const spot = new THREE.Mesh(new THREE.CylinderGeometry(.09, .12, .2, 12), S('#2b2f33', .4, .6)); spot.rotation.x = Math.PI / 2; spot.position.set(-.6, 3.5, -6.2); add(spot);
  const horn = new THREE.Mesh(new THREE.ConeGeometry(.07, .3, 12, 1, true), S('#e8e9e6', .3, .5)); horn.rotation.x = -Math.PI / 2; horn.position.set(.9, 3.45, -6.3); add(horn);
  // 갑판 위 소품: 감긴 로프, 태클박스, 밑밥통 손잡이, 미끼 트레이 내용물, 납 봉돌 더미, 물통
  const coil = new THREE.Group();
  for (let i = 0; i < 5; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(.2 - i * .012, .018, 6, 28), rope); t.rotation.x = Math.PI / 2; t.position.y = .02 + i * .03; coil.add(t); }
  coil.position.set(.9, 1.0, 5.4); add(coil);
  const tb = new THREE.Group(); const box = new THREE.Mesh(new THREE.BoxGeometry(.4, .14, .24), S('#d6e4ec', .15, 0, { transparent: true, opacity: .55 })); tb.add(box);
  const lureCols = ['#ff7a1a', '#e74c3c', '#2ecc71', '#f1c40f', '#5b7cfa', '#e9f5c9', '#c0392b', '#ff7a1a'];
  lureCols.forEach((c, i) => { const l = new THREE.Mesh(new THREE.CapsuleGeometry(.012, .05, 3, 6), S(c, .4, .1)); l.rotation.z = Math.PI / 2; l.position.set(-.14 + (i % 4) * .095, -.02, i < 4 ? -.05 : .05); tb.add(l); });
  tb.position.set(-.35, 1.08, 2.75); tb.rotation.y = .3; add(tb);
  const tray = new THREE.Group();
  for (let i = 0; i < 7; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(.07, .006, .018), S(i % 3 ? '#f1e4dc' : '#e8b4a8', .35)); s.position.set(-.12 + (i % 4) * .07, .035, -.06 + Math.floor(i / 4) * .06); s.rotation.y = (i * 1.7) % 1 - .5; tray.add(s); }
  tray.position.set(-1.7, gunwaleAt(1.0) + .06, 1.0); add(tray);
  const lead = S('#5a5f63', .5, .6);
  for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(.022, 8, 6), lead); b.scale.y = 1.7; b.position.set(-.2 + (i % 3) * .05, 1.04, 2.45 + Math.floor(i / 3) * .05); b.rotation.z = 1.3; add(b); }
  const jug = new THREE.Mesh(new THREE.CylinderGeometry(.09, .1, .3, 14), S('#5aa9d6', .1, 0, { transparent: true, opacity: .6 })); jug.position.set(.2, 1.15, 2.5); add(jug);
  // 여분 로드 (내 자리 옆 거치대, 앞자리)
  const r1 = spareRod('#4a2030', '#30343a', 1.9); r1.position.set(-1.86, gunwaleAt(2.15) - .1, 2.15); r1.rotation.set(0, 0, .55); add(r1);
  const r2 = spareRod('#20323a', '#c42b2b', 2.1); r2.position.set(-1.86, gunwaleAt(-1.6) - .1, -1.6); r2.rotation.set(-.12, 0, .48); add(r2);
  const r3 = spareRod('#283a20', '#30343a', 1.8); r3.position.set(1.86, gunwaleAt(1.9) - .1, 1.9); r3.rotation.set(0, 0, -.5); add(r3);
  // 쿨러 손잡이·잠금
  return { coil };
}

// ── 정적 메시 굽기: 같은 재질끼리 한 메시로 합쳐 드로우콜을 줄인다 ──
// userData.dynamic 이 붙은 노드(와 그 자식)는 건드리지 않는다. 재질에 userData.dyn 이 있으면 같은 인스턴스끼리만 합친다.
function matKey(m: any): string {
  if (m.userData?.dyn) return 'uuid:' + m.uuid;
  const c = (x: any) => (x && x.getHexString ? x.getHexString() : '');
  return [m.type, c(m.color), c(m.emissive), m.roughness, m.metalness, m.map?.uuid, m.alphaMap?.uuid, m.roughnessMap?.uuid, m.side, m.transparent, m.opacity, m.vertexColors, m.clearcoat, m.clearcoatRoughness, m.sheen, m.depthWrite, m.fog, m.toneMapped].join('|');
}
const vcMats = new Map<string, THREE.MeshStandardMaterial>();
function vcEligible(m: any) {
  return (m.type === 'MeshStandardMaterial' || m.type === 'MeshLambertMaterial') && !m.map && !m.alphaMap && !m.roughnessMap && !m.transparent && !m.userData?.dyn;
}
export function bakeStatic(root: THREE.Object3D, shadow = true, vc = false): number {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const groups = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; order: number }>();
  const victims: THREE.Mesh[] = [];
  root.traverse((o: any) => {
    if (o === root || !o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
    let p: THREE.Object3D | null = o; while (p && p !== root) { if (p.userData.dynamic) return; p = p.parent; }
    const m = o.material; if (!m || Array.isArray(m) || m.isShaderMaterial) return;
    let g: THREE.BufferGeometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (o.matrixWorld.determinant() < 0) { const pa = g.attributes.position.array as Float32Array; for (let i = 0; i < pa.length; i += 9) for (let k = 0; k < 3; k++) { const t = pa[i + 3 + k]; pa[i + 3 + k] = pa[i + 6 + k]; pa[i + 6 + k] = t; } }
    const useVC = vc && vcEligible(m);
    if (useVC) {
      // 재질 색을 정점 색으로 구워 넣고, 거칠기/금속성 묶음별 공용 재질로 합친다
      const cnt = g.attributes.position.count; const col = new Float32Array(cnt * 3); const ca = m.vertexColors ? g.attributes.color : null;
      for (let i = 0; i < cnt; i++) { col[i * 3] = (ca ? ca.getX(i) : 1) * m.color.r; col[i * 3 + 1] = (ca ? ca.getY(i) : 1) * m.color.g; col[i * 3 + 2] = (ca ? ca.getZ(i) : 1) * m.color.b; }
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    }
    const keep = ['position', 'normal', 'uv', ...(m.vertexColors || useVC ? ['color'] : [])];
    for (const a of Object.keys(g.attributes)) if (!keep.includes(a)) g.deleteAttribute(a);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if ((m.vertexColors || useVC) && !g.attributes.color) return;
    g.morphAttributes = {}; g.clearGroups();
    let mat = m, k = matKey(m);
    if (useVC) {
      const rb = Math.round((m.roughness ?? .8) * 3) / 3, mb = (m.metalness ?? 0) > .5 ? 1 : 0;
      k = `vc|${rb}|${mb}|${m.side}`;
      if (!vcMats.has(k)) vcMats.set(k, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: Math.max(.12, rb), metalness: mb ? .85 : .04, side: m.side }));
      mat = vcMats.get(k)!;
    }
    if (!groups.has(k)) groups.set(k, { mat, geos: [], order: o.renderOrder });
    groups.get(k)!.geos.push(g); victims.push(o);
  });
  let n = 0;
  for (const { mat, geos, order } of groups.values()) {
    if (geos.length < 2 && victims.filter(v => v.material === mat).length < 2) { /* 하나뿐이면 그대로 둠 */ }
    const merged = mergeGeometries(geos, false); if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat); mesh.name = 'baked'; mesh.renderOrder = order;
    mesh.castShadow = shadow && !(mat as any).transparent; mesh.receiveShadow = shadow; root.add(mesh); n++;
  }
  for (const v of victims) v.parent?.remove(v);
  return n;
}
