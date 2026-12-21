// 한국형 낚시어선 · 동승 낚시인
import * as THREE from 'three';
import { makeProp } from './props';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { glowSprite } from './sea';
import { addBoatDetails, deckMaps, fabricTex, bakeStatic } from './details';

const STATIONS = [ // z, 반폭, 뱃전 높이, 용골 깊이
  [6.3, 1.72, 1.88, -.38], [5.2, 1.8, 1.86, -.5], [3.5, 1.86, 1.86, -.62], [1.2, 1.9, 1.88, -.7], [-1.2, 1.9, 1.92, -.72],
  [-3.4, 1.84, 2.0, -.7], [-5.2, 1.66, 2.12, -.62], [-6.6, 1.36, 2.28, -.48], [-7.7, .92, 2.45, -.2], [-8.4, .42, 2.58, .25], [-8.8, .02, 2.7, .9],
];
export function hullGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const NP = 7; const white = new THREE.Color('#f1f2ef'), blue = new THREE.Color('#1d4f9c'), red = new THREE.Color('#8f2b22'), cap = new THREE.Color('#2a5fae');
  const prof = (b: number, sh: number, k: number) => [[0, k], [b * .45, k * .85], [b * .82, k * .35], [b * .98, .12], [b, .55], [b * 1.02, sh - .25], [b * 1.03, sh]];
  for (let side = -1; side <= 1; side += 2) {
    const base = pos.length / 3;
    for (const [z, b, sh, k] of STATIONS) {
      for (const [x, y] of prof(b, sh, k)) {
        pos.push(x * side, y, z);
        const c = y < .06 ? red : y < .32 ? blue : y > sh - .2 ? cap : white; col.push(c.r, c.g, c.b);
      }
    }
    for (let s = 0; s < STATIONS.length - 1; s++) for (let p = 0; p < NP - 1; p++) {
      const a = base + s * NP + p, b2 = a + 1, c = a + NP, d = c + 1;
      if (side > 0) idx.push(a, c, b2, b2, c, d); else idx.push(a, b2, c, b2, d, c);
    }
  }
  // 선미 트랜섬
  const st = STATIONS[0]; const tb = pos.length / 3; const tp = prof(st[1], st[2], st[3]);
  for (const s of [-1, 1]) for (const [x, y] of tp) { pos.push(x * s, y, st[0]); const c = y < .06 ? red : y < .32 ? blue : white; col.push(c.r, c.g, c.b); }
  for (let p = 0; p < NP - 1; p++) { const a = tb + p, b2 = tb + p + 1, c = tb + NP + p, d = tb + NP + p + 1; idx.push(a, c, b2, b2, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  g.computeVertexNormals(); return g;
}
function halfBeamAt(z: number, y = 1.0): number {
  for (let i = 0; i < STATIONS.length - 1; i++) {
    const a = STATIONS[i], b = STATIONS[i + 1];
    if (z <= a[0] && z >= b[0]) { const t = (a[0] - z) / (a[0] - b[0]); return (a[1] + (b[1] - a[1]) * t) * .99; }
  }
  return 0;
}
export function gunwaleAt(z: number): number {
  for (let i = 0; i < STATIONS.length - 1; i++) {
    const a = STATIONS[i], b = STATIONS[i + 1];
    if (z <= a[0] && z >= b[0]) { const t = (a[0] - z) / (a[0] - b[0]); return a[2] + (b[2] - a[2]) * t; }
  }
  return 1.9;
}

function deckTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
  g.fillStyle = '#bfc4c6'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '60,66,70'},${Math.random() * .25})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  g.strokeStyle = 'rgba(70,76,80,.35)'; g.lineWidth = 2;
  for (let y = 0; y < 256; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  // 물 얼룩
  for (let i = 0; i < 6; i++) { const gr = g.createRadialGradient(Math.random() * 256, Math.random() * 256, 0, 128, 128, 90); gr.addColorStop(0, 'rgba(90,100,105,.18)'); gr.addColorStop(1, 'rgba(90,100,105,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 7); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function flagTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 192; c.height = 128; const g = c.getContext('2d')!;
  g.fillStyle = '#fbfbfb'; g.fillRect(0, 0, 192, 128);
  g.save(); g.translate(96, 64); g.rotate(Math.atan2(2, 3));
  g.fillStyle = '#c60c30'; g.beginPath(); g.arc(0, 0, 24, Math.PI, 0); g.fill();
  g.fillStyle = '#003478'; g.beginPath(); g.arc(0, 0, 24, 0, Math.PI); g.fill();
  g.fillStyle = '#c60c30'; g.beginPath(); g.arc(-12, 0, 12, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#003478'; g.beginPath(); g.arc(12, 0, 12, 0, Math.PI * 2); g.fill();
  g.restore();
  g.fillStyle = '#111';
  const bars = (x: number, y: number, rot: number, pat: number[]) => { g.save(); g.translate(x, y); g.rotate(rot); pat.forEach((b, i) => { const yy = -10 + i * 8; if (b) g.fillRect(-12, yy, 24, 5); else { g.fillRect(-12, yy, 10, 5); g.fillRect(2, yy, 10, 5); } }); g.restore(); };
  const a = Math.atan2(2, 3);
  bars(34, 24, -a + Math.PI / 2 - Math.PI / 2 - a * 0 + a, [1, 1, 1]); bars(158, 104, a, [0, 0, 0]);
  bars(158, 24, -a, [0, 1, 0]); bars(34, 104, -a, [1, 0, 1]);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const L = (c: string, extra: any = {}) => new THREE.MeshLambertMaterial({ color: c, ...extra });
const S = (c: string, r = .5, m = 0, extra: any = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...extra });

export interface Angler { g: THREE.Group; rodPivot: THREE.Group; tip: THREE.Object3D; arm: THREE.Group; facing: number; state: number; t: number; fish?: THREE.Object3D | null; catchT: number; }


// 얼굴 텍스처(적도투영): 구 머리의 -z(앞) 가 u=.75 에 오도록. 눈(홍채·동공·하이라이트)·눈썹·코그늘·입술·볼 홍조
const faceTexCache = new Map<string, THREE.Texture>();
function faceTexture(skinHex: string, seed: number): THREE.Texture {
  const key = skinHex + seed; const hit = faceTexCache.get(key); if (hit) return hit;
  const W = 512, H = 256; const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  g.fillStyle = skinHex; g.fillRect(0, 0, W, H);
  const cx = W * .75; const px = (deg: number) => deg / 360 * W; const py = (lat: number) => (90 - lat) / 180 * H;
  // 피부 결: 얼룩과 미세 노이즈
  for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '255,235,220' : '120,70,50'},${Math.random() * .05})`; g.fillRect(Math.random() * W, Math.random() * H, 2 + Math.random() * 3, 2 + Math.random() * 3); }
  const soft = (x: number, y: number, rx: number, ry: number, col: string, a: number) => { g.save(); g.translate(x, y); g.scale(rx, ry); const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, col.replace('A', String(a))); gr.addColorStop(1, col.replace('A', '0')); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore(); };
  for (const s of [-1, 1]) {
    const ex = cx + s * px(21), ey = py(6);
    soft(ex + s * px(2), py(-6), px(15), 20, 'rgba(225,120,110,A)', .22);              // 볼 홍조
    soft(ex, ey - 3, px(14), 10, 'rgba(90,50,40,A)', .22);                               // 눈두덩 그늘
    // 눈: 흰자 → 홍채 → 동공 → 하이라이트 → 위 눈꺼풀 선
    g.fillStyle = '#efe9e2'; g.beginPath(); g.ellipse(ex, ey, px(9.5), 5.4, 0, 0, 7); g.fill();
    g.fillStyle = '#4a3320'; g.beginPath(); g.arc(ex + s * -1, ey + .5, 4.6, 0, 7); g.fill();
    g.fillStyle = '#17110c'; g.beginPath(); g.arc(ex + s * -1, ey + .5, 2.4, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(ex + s * -1 - 1.4, ey - 1.5, 1.2, 0, 7); g.fill();
    g.strokeStyle = 'rgba(30,18,12,.85)'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(ex, ey, px(9.5), 5.4, 0, Math.PI * 1.02, Math.PI * 1.98); g.stroke();
    g.strokeStyle = 'rgba(120,70,55,.5)'; g.lineWidth = 1; g.beginPath(); g.ellipse(ex, ey + 1, px(9.5), 5.6, 0, .1, Math.PI - .1); g.stroke();
    // 눈썹
    g.strokeStyle = `rgba(35,24,18,.9)`; g.lineWidth = 3.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(ex - s * px(10), py(17.5) + 1); g.quadraticCurveTo(ex, py(19.5) - 2, ex + s * px(10), py(16) + 3); g.stroke();
  }
  soft(cx, py(-4), px(6), 22, 'rgba(110,60,45,A)', .28);                                 // 콧대 그늘
  soft(cx, py(-14), px(8), 6, 'rgba(100,50,40,A)', .35);                                 // 코밑 그늘
  // 입술
  g.fillStyle = '#a5594c'; g.beginPath(); g.ellipse(cx, py(-24), px(8.5), 4, 0, 0, 7); g.fill();
  g.fillStyle = '#c4756a'; g.beginPath(); g.ellipse(cx, py(-25), px(7), 2.4, 0, 0, Math.PI); g.fill();
  g.strokeStyle = 'rgba(60,25,20,.9)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx - px(8), py(-23.5)); g.quadraticCurveTo(cx, py(-25.5), cx + px(8), py(-23.5)); g.stroke();
  soft(cx, py(-34), px(8), 7, 'rgba(90,50,40,A)', .18);                                 // 턱 그늘
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; faceTexCache.set(key, tex); return tex;
}

export function makeAngler(vest: string, cap: string, jacket: string, pants = '#2b2f36'): Angler {
  const g = new THREE.Group();
  const skinHex = ['#d6a585', '#c99673', '#e0b595', '#bd8864'][Math.floor(Math.random() * 4)]; const skin = S(skinHex, .62);
  // 두 점 사이를 잇는 팔다리 (캡슐)
  const limb = (par: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material) => {
    const d = b.clone().sub(a); const L = d.length(); const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(.01, L - r), 4, 10), mat);
    m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); par.add(m); return m;
  };
  const pantM = S(pants, .85), bootM = S('#1d2024', .55);
  for (const x of [-.1, .1]) {
    limb(g, new THREE.Vector3(x, .98, 0), new THREE.Vector3(x * 1.05, .55, -.03), .085, pantM);       // 허벅지
    limb(g, new THREE.Vector3(x * 1.05, .55, -.03), new THREE.Vector3(x * 1.05, .16, .0), .07, pantM); // 정강이
    const boot = new THREE.Mesh(new THREE.CapsuleGeometry(.07, .12, 4, 10), bootM); boot.rotation.x = Math.PI / 2; boot.position.set(x * 1.05, .07, -.05); boot.scale.set(1, 1, .8); g.add(boot);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(.078, .074, .2, 12), bootM); cuff.position.set(x * 1.05, .2, 0); g.add(cuff);
  }
  const hip = new THREE.Mesh(new THREE.CapsuleGeometry(.15, .14, 4, 10), pantM); hip.rotation.z = Math.PI / 2; hip.position.y = 1.0; hip.scale.set(1, 1, .8); g.add(hip);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.19, .38, 6, 12), S('#ffffff', .9, 0, { color: jacket, map: fabricTex('#c8c8c8', 'jk') })); torso.position.y = 1.3; torso.scale.set(1.1, 1, .72); g.add(torso);
  const v = new THREE.Mesh(new THREE.CapsuleGeometry(.205, .26, 6, 12), S(vest, .55, 0, { map: fabricTex('#e0e0e0', 'vest') })); v.position.y = 1.33; v.scale.set(1.13, 1, .8); g.add(v); // 구명조끼
  for (const y of [1.2, 1.36]) { const strip = new THREE.Mesh(new THREE.CylinderGeometry(.233, .233, .025, 18, 1, true), S('#e6eaec', .25, .4, { emissive: '#333', side: THREE.DoubleSide })); strip.position.y = y; strip.scale.set(1.0, 1, .72); g.add(strip); }
  { const jm2 = S(jacket, .85);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(.085, .026, 8, 20), jm2); collar.rotation.x = Math.PI / 2; collar.position.y = 1.585; collar.scale.set(1, 1.1, 1); g.add(collar);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(.1, 14, 10, 0, Math.PI * 2, Math.PI * .35, Math.PI * .5), jm2); hood.position.set(0, 1.55, .085); hood.scale.set(1.05, .8, .6); g.add(hood);
    const zip = new THREE.Mesh(new THREE.BoxGeometry(.01, .26, .006), S('#7a1f18', .5, .2)); zip.position.set(0, 1.35, -.17); g.add(zip);
    for (const x of [-1, 1]) { const pk = new THREE.Mesh(new THREE.BoxGeometry(.1, .075, .02), S(vest, .6, 0, { color: new THREE.Color(vest).multiplyScalar(.82) })); pk.position.set(x * .105, 1.17, -.162); pk.rotation.x = .12; g.add(pk); } }
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.05, .058, .1, 10), skin); neck.position.y = 1.6; g.add(neck);
  // 얼굴: 머리·귀·코·눈·눈썹·입
  const headG = new THREE.Group(); headG.position.y = 1.73; g.add(headG);
  const faceM = S('#ffffff', .55, 0, { map: faceTexture(skinHex, 0) });
  const head = new THREE.Mesh(new THREE.SphereGeometry(.112, 40, 28), faceM); head.scale.set(.9, 1.08, 1); headG.add(head);
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(.082, 20, 14), skin); jaw.position.set(0, -.058, -.012); jaw.scale.set(.9, .72, .9); headG.add(jaw); // 턱선
  const hair = new THREE.Mesh(new THREE.SphereGeometry(.118, 24, 14, 0, Math.PI * 1.1, 0, Math.PI * .62), S(['#15110e', '#2a1f18', '#3a2a1e', '#6b6b6b'][Math.floor(Math.random() * 4)], .9)); hair.scale.set(.93, 1.06, 1.02); hair.position.y = .004; hair.rotation.y = -Math.PI * .05; headG.add(hair); // 모자 아래 머리카락
  for (const x of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(.026, 8, 6), skin); ear.scale.set(.5, 1, .8); ear.position.set(x * .1, -.005, .005); headG.add(ear);
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(.016, .04, 8), skin); nose.rotation.x = -Math.PI / 2; nose.position.set(0, -.012, -.112); nose.scale.set(1, 1.1, .8); headG.add(nose);
    const capM = new THREE.Mesh(new THREE.SphereGeometry(.118, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), S(cap, .7)); capM.position.y = .03; capM.scale.set(.95, .9, 1.02); headG.add(capM);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, .016, 16, 1, false, 0, Math.PI), S(cap, .7)); brim.position.set(0, .035, -.07); brim.rotation.y = Math.PI / 2; brim.scale.set(1, 1, 1.35); headG.add(brim);
  const head0 = head; void head0;
  // 팔 + 로드
  const arm = new THREE.Group(); arm.position.set(0, 1.32, -.1); g.add(arm);
  { const jm = S(jacket, .85);
    const hands: [THREE.Vector3, THREE.Vector3, THREE.Vector3][] = [
      [new THREE.Vector3(-.21, .17, .1), new THREE.Vector3(-.2, -.06, -.1), new THREE.Vector3(.02, -.2, -.34)],
      [new THREE.Vector3(.21, .17, .1), new THREE.Vector3(.22, -.08, -.08), new THREE.Vector3(.08, -.13, -.28)]];
    for (const [sh, el, hd] of hands) {
      limb(arm, sh, el, .055, jm); limb(arm, el, hd, .048, jm);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(.04, 12, 10), skin); hand.position.copy(hd); hand.scale.set(1, .85, 1.2); arm.add(hand);
      for (let k = 0; k < 4; k++) { const fg = new THREE.Mesh(new THREE.CapsuleGeometry(.0085, .028, 3, 6), skin); fg.position.set(hd.x + (k - 1.5) * .0165, hd.y - .018, hd.z - .036); fg.rotation.x = Math.PI / 2 - .5; arm.add(fg); }
      const th = new THREE.Mesh(new THREE.CapsuleGeometry(.0095, .03, 3, 6), skin); th.position.set(hd.x + (hd.x < 0 ? 1 : -1) * .032, hd.y + .004, hd.z - .012); th.rotation.z = (hd.x < 0 ? -1 : 1) * .7; arm.add(th);
      const cuffW = new THREE.Mesh(new THREE.CylinderGeometry(.05, .052, .03, 12), jm); cuffW.position.copy(hd).lerp(el, .12); cuffW.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), hd.clone().sub(el).normalize()); arm.add(cuffW);
      const sJ = new THREE.Mesh(new THREE.SphereGeometry(.07, 10, 8), jm); sJ.position.copy(sh); arm.add(sJ);
    } }
  const rodPivot = new THREE.Group(); rodPivot.position.set(.05, -.18, -.38); arm.add(rodPivot);
  const segs = 6; let parent: THREE.Object3D = rodPivot; let tip: THREE.Object3D = rodPivot;
  for (let i = 0; i < segs; i++) {
    const seg = new THREE.Group(); seg.position.y = i === 0 ? 0 : .34; parent.add(seg);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(.008 - i * .0011, .013 - i * .0011, .34, 6), S(i < 1 ? '#111' : '#262a30', .4, .2)); m.position.y = .17; seg.add(m);
    parent = seg; tip = seg;
  }
  const tipEnd = new THREE.Object3D(); tipEnd.position.y = .34; tip.add(tipEnd);
  rodPivot.rotation.x = -1.05;
  const reel = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .07, 12), S('#30343a', .35, .6)); reel.rotation.z = Math.PI / 2; reel.position.set(0, .08, .03); rodPivot.add(reel);
  rodPivot.userData.dynamic = true;
  bakeStatic(arm, true, true); arm.userData.dynamic = true; bakeStatic(g, true, true); arm.userData.dynamic = false;
  return { g, rodPivot, tip: tipEnd, arm, facing: 0, state: 0, t: Math.random() * 10, catchT: 0 };
}


// pbrSpecularGlossiness(구 확장)로 저장된 구명조끼사람 모델의 색 그림을 되살리는 보조 플러그인
class SpecGlossFix { name = 'KHR_materials_pbrSpecularGlossiness'; parser: any; constructor(p: any) { this.parser = p; }
  getMaterialType() { return THREE.MeshStandardMaterial; }
  extendMaterialParams(i: number, params: any) { const d = this.parser.json.materials[i]?.extensions?.[this.name]; if (!d) return Promise.resolve();
    const jobs: Promise<any>[] = []; if (d.diffuseFactor) params.color = new THREE.Color().setRGB(d.diffuseFactor[0], d.diffuseFactor[1], d.diffuseFactor[2], THREE.LinearSRGBColorSpace); if (d.diffuseFactor && d.diffuseFactor[3] < 1) { params.opacity = d.diffuseFactor[3]; params.transparent = true; }
    if (d.diffuseTexture) jobs.push(this.parser.assignTexture(params, 'map', d.diffuseTexture, THREE.SRGBColorSpace)); params.metalness = 0; params.roughness = .85; return Promise.all(jobs); } }
export interface Boat {
  group: THREE.Group; anglers: Angler[]; lampL: THREE.PointLight[]; lampSprites: THREE.Sprite[]; bulbs: THREE.Mesh[]; radar: THREE.Object3D; flag: THREE.Mesh;
  cabinGlow: THREE.MeshStandardMaterial; deckMat: THREE.MeshStandardMaterial; lampWorld: THREE.Vector3[]; update(t: number, night: number, wind: number): void;
  deckY: number; seats: { cooler: THREE.Object3D };
}

export function makeBoat(): Boat {
  const group = new THREE.Group();
  const hg = hullGeometry();
  const hull = new THREE.Mesh(hg, S('#c9ced2', .45, .05, { vertexColors: true, side: THREE.FrontSide }));
  const lining = new THREE.Mesh(hg, S('#dfe3e4', .7, 0, { side: THREE.BackSide }));
  hull.name = 'hullOuter'; lining.name = 'hullInner';
  group.add(hull, lining);
  // 갑판
  const shape = new THREE.Shape();
  const zs = STATIONS.map(s => s[0]).filter(z => z > -8.4);
  shape.moveTo(-halfBeamAt(zs[0]), -zs[0]);
  for (const z of zs) shape.lineTo(-halfBeamAt(z) * 1.025, -z);
  for (const z of [...zs].reverse()) shape.lineTo(halfBeamAt(z) * 1.025, -z);
  const deckG = new THREE.ShapeGeometry(shape); deckG.rotateX(-Math.PI / 2);
  const uv = deckG.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3.8, uv.getY(i) / 15);
  const dm = deckMaps(); dm.map.repeat.set(1.2, 4.5); dm.rough.repeat.set(1, 3);
  const deckMat = S('#b8bdc2', .92, 0, { map: dm.map, roughnessMap: dm.rough }); deckMat.userData.dyn = true;
  const deck = new THREE.Mesh(deckG, deckMat); deck.position.y = 1.0; deck.name = 'deck'; group.add(deck);
  // 뱃전 캡 + 난간
  const capPts = (side: number, dy: number) => STATIONS.filter(s => s[0] > -8.6).map(([z, b, sh]) => new THREE.Vector3(b * 1.03 * side, sh + dy, z));
  const stain = S('#cfd6db', .25, .9);
  const parts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const cap = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(capPts(side, .02)), 40, .07, 6); parts.push(cap);
    const rail = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(capPts(side, .42).slice(0, 8)), 30, .025, 6); parts.push(rail);
    for (const [z, b, sh] of STATIONS.slice(0, 8)) { const p = new THREE.CylinderGeometry(.02, .02, .42, 6); p.translate(b * 1.03 * side, sh + .21, z); parts.push(p); }
  }
  const sternRail = new THREE.TubeGeometry(new THREE.LineCurve3(new THREE.Vector3(-1.75, 2.28, 6.3), new THREE.Vector3(1.75, 2.28, 6.3)), 4, .025, 6); parts.push(sternRail);
  group.add(new THREE.Mesh(mergeGeometries(parts), stain));
  // 조타실
  const cab = new THREE.Group(); group.add(cab);
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.2, 3.9), S('#d3d6d6', .55)); cabBody.position.set(0, 2.1, -4.5); cab.add(cabBody);
  const glass = S('#1a2630', .1, .4, { emissive: '#000000' });
  const cabinGlow = glass;
  for (const [w, h, d, x, y, z] of [[2.72, .7, 3.2, 0, 2.7, -4.6], [2.4, .7, .05, 0, 2.7, -6.47]] as number[][]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glass); m.position.set(x, y, z); cab.add(m); }
  const door = new THREE.Mesh(new THREE.BoxGeometry(.8, 1.7, .06), S('#d9dcde', .5)); door.position.set(.5, 1.9, -2.53); cab.add(door);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.0, .14, 4.3), S('#c6c9c8', .65)); roof.position.set(0, 3.27, -4.5); cab.add(roof);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.74, .16, 3.94), S('#1d4f9c', .5)); stripe.position.set(0, 1.55, -4.5); cab.add(stripe);
  // 선명 판
  const nc = document.createElement('canvas'); nc.width = 256; nc.height = 64; const ng = nc.getContext('2d')!;
  ng.fillStyle = '#f4f5f3'; ng.fillRect(0, 0, 256, 64); ng.fillStyle = '#1d4f9c'; ng.font = 'bold 40px sans-serif'; ng.textAlign = 'center'; ng.fillText('바다손맛호', 128, 46);
  const nt = new THREE.CanvasTexture(nc); nt.colorSpace = THREE.SRGBColorSpace;
  const nameP = new THREE.Mesh(new THREE.PlaneGeometry(1.6, .4), new THREE.MeshBasicMaterial({ map: nt })); nameP.position.set(0, 2.05, -2.52); cab.add(nameP);
  // 마스트·레이더·안테나
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(.06, .08, 3.4, 8), stain); mast.position.set(0, 4.9, -4.2); group.add(mast);
  const radar = new THREE.Group(); radar.position.set(0, 5.4, -4.2); group.add(radar);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.3, .12, .16), S('#eeeeea', .5)); radar.add(bar);
  for (const x of [-.9, .9]) { const a = new THREE.Mesh(new THREE.CylinderGeometry(.015, .02, 2.2, 5), S('#f5f5f5', .5)); a.position.set(x, 4.4, -5.6); a.rotation.z = x * -.08; group.add(a); }
  // 깃발
  const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(.025, .03, 2.6, 6), stain); flagPole.position.set(-1.2, 3.3, 6.15); group.add(flagPole);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(.9, .6, 10, 4), new THREE.MeshLambertMaterial({ map: flagTexture(), side: THREE.DoubleSide }));
  flag.position.set(-1.2 - .02, 4.25, 6.15 + .45); flag.rotation.y = Math.PI / 2; group.add(flag);
  flag.userData.base = (flag.geometry.attributes.position.array as Float32Array).slice();
  // 집어등 라인
  const bulbs: THREE.Mesh[] = []; const lampSprites: THREE.Sprite[] = [];
  const bulbMat = new THREE.MeshStandardMaterial({ color: '#f2fff4', emissive: '#000000', roughness: .3 });
  const wireParts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const z = -1.8 + i * 1.2; const x = side * 1.35; const y = 3.55;
      const housing = new THREE.CylinderGeometry(.08, .12, .16, 8); housing.translate(x, y + .08, z); wireParts.push(housing);
      const b = new THREE.Mesh(new THREE.SphereGeometry(.09, 10, 8), bulbMat); b.position.set(x, y - .02, z); group.add(b); bulbs.push(b);
      const s = glowSprite('#e8fff0', 1.25, 0); s.position.set(x, y - .05, z); group.add(s); lampSprites.push(s);
    }
    const wire = new THREE.CylinderGeometry(.012, .012, 8.4, 4); wire.rotateX(Math.PI / 2); wire.translate(side * 1.35, 3.75, 1.8); wireParts.push(wire);
    for (const z of [-2.2, 6.0]) { const p = new THREE.CylinderGeometry(.03, .03, 1.9, 6); p.translate(side * 1.45, 2.85, z); wireParts.push(p); }
  }
  group.add(new THREE.Mesh(mergeGeometries(wireParts), S('#9aa4aa', .4, .6)));
  const lampL: THREE.PointLight[] = [];
  for (const [x, z] of [[-1.1, 1.2], [1.1, 1.2]]) { const pl = new THREE.PointLight('#e6fff0', 0, 16, 1.8); pl.position.set(x, 3.3, z); group.add(pl); lampL.push(pl); }
  // 갑판 소품: 쿨러, 밑밥통, 로드 거치대, 미끼통
  const cooler = new THREE.Group(); cooler.position.set(-.65, 1.0, 2.15); group.add(cooler);
  const cb = new THREE.Mesh(new THREE.BoxGeometry(.62, .42, .4), S('#2d6fb8', .5)); cb.position.y = .21; cooler.add(cb);
  const cl = new THREE.Mesh(new THREE.BoxGeometry(.66, .08, .44), S('#f2f2ee', .5)); cl.position.y = .46; cooler.add(cl);
  for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.TorusGeometry(.06, .012, 6, 12, Math.PI), S('#e9eae6', .5)); h.position.set(s * .33, .3, 0); h.rotation.y = Math.PI / 2; h.rotation.z = Math.PI; cooler.add(h); const lt = new THREE.Mesh(new THREE.BoxGeometry(.06, .08, .03), S('#1e3f73', .5)); lt.position.set(s * .2, .38, .215); cooler.add(lt); }
  const lbl = new THREE.Mesh(new THREE.PlaneGeometry(.4, .07), S('#ffd23a', .6)); lbl.position.set(0, .2, .201); cooler.add(lbl);
  makeProp('cooler', .72, 'x').then(m => { if (!m) return; cooler.children.slice().forEach(c => cooler.remove(c)); cooler.add(m); });
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(.2, .17, .36, 14, 1, true), S('#e8b020', .6, 0, { side: THREE.DoubleSide })); bucket.position.set(-.9, 1.18, .55); group.add(bucket);
  const water = new THREE.Mesh(new THREE.CircleGeometry(.18, 14), S('#4a5a40', .2)); water.rotation.x = -Math.PI / 2; water.position.set(-.9, 1.3, .55); group.add(water);
  const tray = new THREE.Mesh(new THREE.BoxGeometry(.34, .06, .24), S('#e04a2a', .6)); tray.position.set(-1.7, gunwaleAt(1.0) + .06, 1.0); group.add(tray);
  for (const [x, z] of [[-1.82, 1.85], [-1.82, -1.3], [1.82, .4], [1.82, 3.4], [-1.82, 4.4]]) {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .3, 8, 1, true), stain); h.position.set(x, gunwaleAt(z) + .05, z); h.rotation.z = x < 0 ? .5 : -.5; group.add(h);
  }
  // 좌석 번호판
  for (const [x, z, n] of [[-1.86, 1.55, 7], [-1.86, -1.0, 6], [1.86, .4, 3], [1.86, 3.4, 2]] as number[][]) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g2 = c.getContext('2d')!; g2.fillStyle = '#ffd400'; g2.fillRect(0, 0, 64, 64); g2.fillStyle = '#111'; g2.font = 'bold 44px sans-serif'; g2.textAlign = 'center'; g2.fillText(String(n), 32, 48);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(.18, .18), new THREE.MeshLambertMaterial({ map: t }));
    p.position.set(x * .985, gunwaleAt(z) - .18, z); p.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2; group.add(p);
  }
  addBoatDetails(group, gunwaleAt, z => halfBeamAt(z) / .99 * 1.028);
  // 동승 낚시인
  const anglers: Angler[] = [];
  const spots: [number, number, number, string, string, string][] = [
    [-1.3, -1.1, Math.PI / 2, '#ff6a1f', '#2b2d30', '#3b4a5a'], [1.3, .4, -Math.PI / 2, '#e8352b', '#f0f0ec', '#2c3a2c'],
    [1.3, 3.4, -Math.PI / 2, '#ff8a1f', '#1e3f7a', '#4a3a30'], [.4, 5.6, Math.PI, '#d9e021', '#8a2b2b', '#2a2a30'],
  ];
  for (const [x, z, f, vest, cap, jk] of spots) {
    const a = makeAngler(vest, cap, jk); a.g.position.set(x, 1.0, z); a.g.rotation.y = f; a.facing = f; group.add(a.g); anglers.push(a);
  }
  const lampWorld = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const tmp = new THREE.Vector3();
  // 정적 부품 굽기 (움직이는 것 제외)
  glass.userData.dyn = true; bulbMat.userData.dyn = true;
  // 구명조끼(CC0): 쿨러 뚜껑 위에 올려 둔다
  const vestProp = new THREE.Group(); vestProp.name = 'vestProp'; vestProp.position.set(-.65, 1.5, 2.15); vestProp.userData.dynamic = true; group.add(vestProp);
  makeProp('lifejacket', .5, 'max').then(m => { if (m) { m.rotation.y = .4; vestProp.add(m); } });
  // 구명조끼사람(CC BY, drifter33): 갑판 선원으로 서 있는다
  const hand = new THREE.Group(); hand.name = 'peteDeck'; hand.position.set(1.3, 1.0, 3.6); hand.rotation.y = 1.9; hand.userData.dynamic = true; group.add(hand); // 우현 뒤쪽: 좌현으로 끌려오는 고기를 가리지 않게
  (() => { const ld = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder as any); ld.register((p: any) => new SpecGlossFix(p) as any); return ld.loadAsync('./models/lifevestman.glb'); })().then(gl => {
    try {
      const m = SkeletonUtils.clone(gl.scene) as THREE.Object3D; m.updateMatrixWorld(true);
      m.traverse((o: any) => { if (o.isMesh || o.isSkinnedMesh) { o.frustumCulled = false; o.castShadow = false; } });
      const bx = new THREE.Box3().setFromObject(m); const h = bx.getSize(new THREE.Vector3()).y || 1;
      const w = new THREE.Group(); w.add(m); const k = 1.7 / h; w.scale.setScalar(k); w.position.y = -bx.min.y * k; hand.add(w);
      // T자 자세를 팔을 내린 자세로 바꾼다(원본 클립은 쓰지 않는다)
      const arm = (re: RegExp, a: number) => m.traverse((o: any) => { if (o.isBone && re.test(o.name)) o.rotateZ(a); });
      arm(/LeftArm_\d+$/, (window as any).__armA ?? 1.15); arm(/RightArm_\d+$/, -((window as any).__armA ?? 1.15));
    } catch (e) { console.warn('PETE', String(e)); }
  }).catch(e => console.warn('PETE load', String(e)));
  radar.userData.dynamic = true; flag.userData.dynamic = true; cooler.userData.dynamic = true;
  for (const b of bulbs) b.userData.dynamic = true; for (const a of anglers) a.g.userData.dynamic = true;
  bakeStatic(group, true, true);
  const boat: Boat = {
    group, anglers, lampL, lampSprites, bulbs, radar, flag, cabinGlow, deckMat, lampWorld, deckY: 1.0, seats: { cooler },
    update(t: number, night: number, wind: number) {
      radar.rotation.y = t * 2.2;
      const on = night;
      bulbMat.emissive.setRGB(on * .9, on * 1.0, on * .92);
      for (const s of lampSprites) s.material.opacity = on * .38;
      for (const l of lampL) l.intensity = on * 2.1;
      glass.emissive.setRGB(.05 * on, .09 * on, .08 * on);
      // 깃발 펄럭임
      const pa = flag.geometry.attributes.position as THREE.BufferAttribute; const base = flag.userData.base as Float32Array;
      for (let i = 0; i < pa.count; i++) { const x = base[i * 3] + .45; pa.setZ(i, Math.sin(x * 6 - t * (4 + wind * .5)) * .06 * x * (.5 + wind * .08)); }
      pa.needsUpdate = true;
      for (let i = 0; i < 4; i++) {
        const b = bulbs[[1, 4, 8, 11][i]]; b.getWorldPosition(tmp); lampWorld[i].copy(tmp);
      }
    },
  };
  return boat;
}
