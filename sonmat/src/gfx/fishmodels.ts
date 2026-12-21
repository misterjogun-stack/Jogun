// 절차적 어류 모델 — 체형·무늬·헤엄 셰이더 (어종별)
import * as THREE from 'three';
import { Species } from '../data/species';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// 실사 3D 모델 (CC0) — 불러오면 해당 어종은 실사 모델로 보여 준다
const REAL_SRC: Record<string, string> = { nongeo: './models/nongeo_salmon.glb' };
const REAL: Record<string, THREE.Object3D> = {};
export let REAL_ROT = Math.PI / 2; // 모델의 머리를 +X로
const ROT: Record<string, number> = {}; const SY: Record<string, number> = {}; const TINT: Record<string, string> = {}; /* v78: manifest의 sy(몸 높이·두께 배율)·tint(색 곱) — 같은 스캔을 다른 어종으로 다듬을 때 */ const LOADING: Record<string, Promise<boolean>> = {};
const gltfLoader = new GLTFLoader(); gltfLoader.setMeshoptDecoder(MeshoptDecoder as any); // 압축(meshopt) 모델 해석
// 시작할 때는 목록(manifest.json)만 읽는다. 모델 파일은 그 어종이 입질하거나 도감에서 필요할 때 한 마리씩 불러온다
// manifest.json 형식: {"gwangeo": {"file": "gwangeo.glb", "rot": 90}} — 파일만 추가하면 자동으로 쓰임
export async function preloadRealFish(): Promise<string[]> {
  try { const mf = await (await fetch('./models/manifest.json', { cache: 'no-cache' })).json(); for (const [id, v] of Object.entries<any>(mf)) { REAL_SRC[id] = './models/' + v.file; if (typeof v.rot === 'number') ROT[id] = v.rot * Math.PI / 180; if (typeof v.sy === 'number') SY[id] = v.sy; if (typeof v.tint === 'string') TINT[id] = v.tint; } } catch { /* 목록 없으면 기본(농어)만 */ }
  return [];
}
export const hasModelFile = (id: string) => !!REAL_SRC[id];
function loadOne(id: string): Promise<boolean> {
  if (REAL[id]) return Promise.resolve(false);
  if (LOADING[id]) return LOADING[id];
  const url = REAL_SRC[id]; if (!url) return Promise.resolve(false);
  return LOADING[id] = (async () => {
    try {
      const g = await gltfLoader.loadAsync(url); const root = g.scene;
      const junk: any[] = []; root.traverse((o: any) => { if (o.isMesh && (o.geometry.index?.count ?? o.geometry.attributes.position.count) <= 36) junk.push(o); }); junk.forEach(o => o.parent?.remove(o)); // 스캔에 딸려온 작은 상자 제거
      root.traverse((o: any) => { if (o.isMesh && o.geometry.index) { const g2 = o.geometry, P = g2.attributes.position, ix = g2.index, bb = new THREE.Box3(), v = new THREE.Vector3(); for (let i = 0; i < ix.count; i++) { v.fromBufferAttribute(P, ix.getX(i)); bb.expandByPoint(v); } g2.boundingBox = bb; g2.boundingSphere = bb.getBoundingSphere(new THREE.Sphere()); } }); // 떠돌이 꼭짓점 무시
      root.traverse((o: any) => { if (o.isMesh) { o.userData.shared = true; o.castShadow = true; if (o.material) { const m = o.material; m.userData.shared = true; if ('metalness' in m) { m.metalness = Math.min(m.metalness, .25); m.roughness = Math.max(m.roughness ?? .5, .45); } if (m.color) m.color.multiplyScalar(1.25); } } });
      const pivot = new THREE.Group(); pivot.add(root); root.rotation.y = ROT[id] ?? REAL_ROT;
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root); const sz = box.getSize(new THREE.Vector3()); const c = box.getCenter(new THREE.Vector3());
      const L = Math.max(sz.x, .001); root.position.sub(c); pivot.scale.setScalar(1 / L); if (SY[id]) pivot.scale.set(1 / L, SY[id] / L, SY[id] / L);
      if (TINT[id]) root.traverse((o: any) => { if (o.isMesh && o.material) { const m2 = o.material.clone(); m2.userData.shared = true; if (m2.color) m2.color.multiply(new THREE.Color(TINT[id])); o.material = m2; } });
      const w = new THREE.Group(); w.add(pivot); REAL[id] = w;
      if (id === 'nongeo') buildRealBase(w);
      return true;
    } catch { return false; /* 실패하면 그림 모델 사용 */ }
  })();
}
// 어종 하나에 필요한 모델만 불러온다 (농어 몸을 공유하는 어종은 농어도 함께). 새로 불러왔으면 true
export async function ensureReal(id: string): Promise<boolean> {
  const ids = [id]; if (REAL_LIKE.has(id) && !REAL_SRC[id]) ids.push('nongeo');
  const r = await Promise.all(ids.map(loadOne)); return r.some(Boolean);
}
export function hasReal(id: string) { return !!REAL[id]; }
// ── 실사 체형 공유: 농어 실사 몸(스캔 같은 형태·비늘 질감)을 어종마다 몸 높이·두께·색·무늬만 바꿔 쓴다 ──
const REAL_LIKE = new Set(['gamseong', 'chamdom', 'bengeo', 'doldom', 'okdom', 'bollak', 'ureok', 'yeolgi', 'noraemi', 'sseobaengi', 'ssugimi',
  'daegu', 'godeungeo', 'jeongaeng', 'samchi', 'bangeo', 'busiri', 'sungeo', 'cheongeo', 'myeongtae', 'imyeonsu', 'borimyeolchi']);
let RB: { geo: THREE.BufferGeometry; map: THREE.Texture | null; hb: number; wr: number; lumK: number } | null = null;
function buildRealBase(w: THREE.Object3D) {
  try {
    w.updateMatrixWorld(true); const geos: THREE.BufferGeometry[] = []; let map: THREE.Texture | null = null;
    w.traverse((o: any) => { if (o.isMesh) { const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); geos.push(g.index ? g.toNonIndexed() : g); if (!map && o.material?.map) map = o.material.map; } });
    const geo = geos.length > 1 ? mergeGeometries(geos)! : geos[0]; geo.computeBoundingBox(); const bb = geo.boundingBox!; const c = bb.getCenter(new THREE.Vector3()); const L = bb.max.x - bb.min.x;
    geo.translate(-c.x, -c.y, -c.z); geo.scale(1 / L, 1 / L, 1 / L); geo.computeBoundingBox();
    // 높이 위치(aH): x 구간마다 가장 높은/낮은 점 기준 -1(배)~+1(등)
    const P = geo.attributes.position as THREE.BufferAttribute; const NB = 48; const top = new Float32Array(NB).fill(1e-4), bot = new Float32Array(NB).fill(1e-4);
    const bin = (x: number) => Math.max(0, Math.min(NB - 1, Math.floor((x + .5) * NB)));
    for (let i = 0; i < P.count; i++) { const b = bin(P.getX(i)), y = P.getY(i); if (y > top[b]) top[b] = y; if (-y > bot[b]) bot[b] = -y; }
    const aH = new Float32Array(P.count); for (let i = 0; i < P.count; i++) { const b = bin(P.getX(i)), y = P.getY(i); aH[i] = y >= 0 ? y / top[b] : y / bot[b]; }
    geo.setAttribute('aH', new THREE.BufferAttribute(aH, 1));
    const sz = geo.boundingBox!.getSize(new THREE.Vector3());
    let lumK = 1.6; try { const img: any = (map as any)?.image; if (img) { const cv = document.createElement('canvas'); cv.width = cv.height = 32; const x = cv.getContext('2d')!; x.drawImage(img, 0, 0, 32, 32); const d = x.getImageData(0, 0, 32, 32).data; let s2 = 0; for (let i = 0; i < d.length; i += 4) s2 += (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) / 255; lumK = 1 / Math.max(.15, s2 / (d.length / 4)); } } catch { /* 평균 밝기 추정 실패 → 기본값 */ }
    RB = { geo, map, hb: sz.y / 2, wr: sz.z / sz.y, lumK };
  } catch { RB = null; }
}
function buildRealLike(sp: Species, U: FU, g: THREE.Group): boolean {
  if (!RB) return false;
  const cfg: Cfg = { ...BASE[sp.body], ...(SPECIFIC[sp.id] || {}) } as Cfg; const hs = (SPECIFIC[sp.id] as any)?.hs || 1;
  const maxH = Math.max(...cfg.h.map(p => p[1])) * hs;
  const ky = THREE.MathUtils.clamp(maxH / .15, .6, 1.9); const kz = THREE.MathUtils.clamp(cfg.w * ky / Math.max(.3, RB.wr * 1.6), .5, 1.8);
  const geo = RB.geo; // 공유 (스케일은 메시에서)
  (U as any).uDetail = { value: 1 }; (U as any).uLumK = { value: RB.lumK }; U.uScaleK.value = 0; // 비늘은 실사 텍스처 것을 그대로
  const m = new THREE.Mesh(geo, fishMat(U, 0, { map: RB.map, roughness: sp.rough, metalness: Math.min(.35, sp.metal) }));
  m.scale.set(1, ky, kz); m.userData.sharedGeo = true; g.add(m); return true;
}


type P = number[][];
// 프로파일 보간: Catmull-Rom(곡선이 매끈하게 이어짐) — 각진 머리·계단 몸통 방지
const lerpProf = (pts: P, u: number) => {
  const n = pts.length;
  if (u <= pts[0][0]) return pts[0][1];
  if (u >= pts[n - 1][0]) return pts[n - 1][1];
  let i = 0; while (i < n - 2 && u > pts[i + 1][0]) i++;
  const [u0, v0] = pts[i], [u1, v1] = pts[i + 1]; const h = u1 - u0; const t = (u - u0) / h;
  const m = (k: number) => { // 점 k 의 기울기
    const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)]; const d = b[0] - a[0];
    return d > 1e-6 ? (b[1] - a[1]) / d : 0;
  };
  const m0 = m(i) * h, m1 = m(i + 1) * h; const t2 = t * t, t3 = t2 * t;
  const v = (2 * t3 - 3 * t2 + 1) * v0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * v1 + (t3 - t2) * m1;
  const lo = Math.min(v0, v1), hi = Math.max(v0, v1); // 과도한 출렁임 제한
  return Math.max(0, Math.min(hi + (hi - lo) * .12, Math.max(lo - (hi - lo) * .12, v)));
};

const VERT_HEAD = /* glsl */`
attribute float aH; attribute float aT; attribute vec3 aP1; attribute vec3 aP2; attribute float aArm;
uniform float uTime; uniform float uAmp; uniform float uFreq; uniform float uK; uniform float uCurl; uniform int uMode;
varying vec3 vPos; varying float vH;
`;
const VERT_DEFORM = /* glsl */`
vec3 transformed = vec3(position);
vPos = position; vH = aH;
if (uMode <= 2) {
  float u = clamp(0.5 - position.x, 0.0, 1.35);
  float env = uMode == 1 ? (0.22 + 0.78 * u) : (0.06 + 0.94 * u * u);
  float lat = uAmp * env * sin(uFreq * uTime - u * uK) + uCurl * (u - 0.32) * abs(u - 0.32) * 1.9;
  if (uMode == 2) transformed.y += lat; else transformed.z += lat;
} else {
  float t = aT;
  float ph = uFreq * uTime + aArm * 1.9 - t * 3.2;
  float k = pow(t, 1.4);
  transformed += aP1 * (sin(ph) * uAmp * k + uCurl * t * t) + aP2 * (cos(ph * 0.8 + aArm) * uAmp * 0.6 * k);
  if (uMode == 3 && t <= 0.001) transformed *= 1.0 + 0.035 * sin(uTime * 3.5);
}
`;
const FRAG_HEAD = /* glsl */`
uniform float uDetail; uniform float uLumK;
uniform vec3 uCA; uniform vec3 uCB; uniform vec3 uCC; uniform vec3 uCD; uniform int uPat; uniform float uUnder; uniform vec3 uWater; uniform int uKind; uniform float uScaleK; uniform float uBump; uniform float uTime;
varying vec3 vPos; varying float vH;
float fh(vec2 p){ p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
float fn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(fh(i), fh(i+vec2(1,0)), f.x), mix(fh(i+vec2(0,1)), fh(i+vec2(1,1)), f.x), f.y); }

// 겹쳐진 비늘: 줄마다 반 칸씩 어긋나고, 꼬리 쪽 가장자리가 살짝 솟은 활 모양
float scaleLayer(out float rnd, out float dk, out float edge){
  float u = 0.5 - vPos.x;
  vec2 g0 = vec2(u * 84.0, asin(clamp(vH, -0.97, 0.97)) * 22.0);
  float aa = max(fwidth(g0.x), fwidth(g0.y));
  dk = 1.0 - smoothstep(0.28, 0.7, aa);
  float row = floor(g0.y);
  float gx = g0.x + 0.5 * mod(row, 2.0);
  float fy = fract(g0.y) - 0.5;
  gx += 0.34 * fy * fy * 4.0;
  rnd = fh(vec2(floor(gx), row));
  float fx = fract(gx);
  edge = smoothstep(0.80, 0.97, fx);
  return smoothstep(0.0, 0.8, fx) * (1.0 - smoothstep(0.9, 1.0, fx)) * dk;
}
vec3 fishColor(){
  vec3 c = mix(uCB, uCA, smoothstep(-0.1, 0.75, vH));
  c = mix(uCC, c, smoothstep(-0.8, -0.2, vH));
  float u = 0.5 - vPos.x;
  vec2 q = vec2(u, vPos.y + vPos.z * 0.3);
  if (uPat == 1) { float n = fn(q * vec2(18.0, 26.0)) * 0.6 + fn(q * vec2(41.0, 52.0)) * 0.4; c = mix(c, uCD, smoothstep(0.52, 0.76, n) * 0.75 * smoothstep(-0.6, 0.2, vH)); c *= 0.88 + 0.22 * fn(q * 70.0); }
  else if (uPat == 2) { vec2 g = vec2(u * 46.0, vH * 9.0 + vPos.z * 18.0); float r = fh(floor(g)); float d = length(fract(g) - 0.5); c = mix(c, uCD, step(0.5, r) * smoothstep(0.32, 0.16, d) * smoothstep(-0.25, 0.3, vH)); }
  else if (uPat == 3) { float s = sin(u * 70.0 + sin(vH * 9.0 + u * 25.0) * 2.2 + vPos.z * 40.0); c = mix(c, uCD, smoothstep(0.15, 0.6, s) * smoothstep(0.12, 0.45, vH)); }
  else if (uPat == 4) { float s = sin(u * 24.0 + 0.5); c *= 1.0 - smoothstep(0.2, 0.9, s) * 0.3 * smoothstep(-0.5, 0.3, vH); }
  else if (uPat == 5) { vec2 g = vec2(u * 34.0, vH * 6.0); float d = length(fract(g) - 0.5); c = mix(c, uCD, smoothstep(0.3, 0.15, d) * step(0.0, vH) * step(0.35, fh(floor(g)))); }
  else if (uPat == 6) { c = mix(c, uCD, smoothstep(0.11, 0.0, abs(vH - 0.1)) * smoothstep(0.98, 0.7, u) * 0.85); }
  else if (uPat == 7) { vec2 g = vec2(u * 62.0, (vH - 0.12) * 7.0); float d = length(vec2(fract(g.x) - 0.5, g.y)); c = mix(c, uCD, smoothstep(0.3, 0.15, d) * step(0.05, u)); }
  else if (uPat == 8) { float s = sin(vPos.z * 95.0 + fn(vPos.xz * 30.0) * 4.0 + u * 8.0); c = mix(c, uCD, smoothstep(0.35, 0.8, s) * smoothstep(-0.1, 0.5, vH) * 0.85); }
  else if (uPat == 11) { float s = sin(u * 21.0 + 1.2); c = mix(c, uCD, smoothstep(0.25, 0.5, s) * 0.88); }
  else if (uPat == 9) { vec2 g = vec2(u * 90.0, vH * 22.0 + vPos.z * 60.0); float d = length(fract(g) - 0.5); c = mix(c, uCD, smoothstep(0.36, 0.1, d) * step(0.3, fh(floor(g))) * 0.75); }
  else if (uPat == 10) { float n = fn(vPos.xz * 42.0); float n2 = fh(floor(vPos.xz * 95.0)); float top = step(0.0, vH); c = mix(c, uCD, smoothstep(0.6, 0.8, n) * 0.7 * top); c = mix(c, vec3(0.88, 0.86, 0.8), step(0.94, n2) * 0.5 * top); }
  // 사실감: 겹친 비늘(비늘마다 밝기 차이·가장자리 그늘), 옆줄, 아가미뚜껑, 은빛 배
  if (uScaleK > 0.05) {
    float rnd, dk, edge; float hh = scaleLayer(rnd, dk, edge); float k = uScaleK * smoothstep(-0.9, -0.2, vH + 0.35);
    c *= 1.0 + (rnd - 0.5) * 0.2 * dk * k;
    c *= 1.0 - 0.22 * edge * dk * k;
    c *= 1.0 + 0.09 * hh * k;
    float gu = 0.185 + 0.05 * vH * vH;
    float gl = smoothstep(0.007, 0.0, abs(u - gu)) * step(-0.6, vH) * step(0.02, u);
    c = mix(c, c * 0.5, gl * 0.75);
    float plate = smoothstep(gu, gu - 0.012, u) * smoothstep(0.02, 0.06, u) * step(-0.55, vH) * step(0.5, uScaleK);
    c = mix(c, c * 1.12 + vec3(0.03), plate * 0.55);
    c = mix(c, c * 0.72, smoothstep(0.018, 0.0, abs(vH - 0.1 - sin(u * 3.0) * 0.03)) * 0.55 * step(0.06, u) * step(u, 0.92));
    float pore = smoothstep(0.1, 0.0, length(fract(vec2(u * 84.0, 0.0)) - 0.5)) * smoothstep(0.02, 0.0, abs(vH - 0.1 - sin(u * 3.0) * 0.03)) * step(0.12, u);
    c = mix(c, c * 0.6, pore * 0.5);
  } else {
    float sp = fn(vPos.xz * 55.0 + vPos.y * 20.0) * (0.6 + 0.4 * fn(vPos.xy * 90.0));
    float pulse = 0.5 + 0.5 * sin(uTime * 1.3 + vPos.x * 9.0);
    c = mix(c, c * 0.55 + uCD * 0.28, smoothstep(0.5, 0.82, sp) * (0.55 + 0.3 * pulse));
    c += vec3(0.05) * smoothstep(-0.4, -0.95, vH);
  }
  c += vec3(0.07) * smoothstep(-0.25, -0.65, vH);
  return c;
}
`;

interface FU { [k: string]: { value: any } }
function makeUniforms(sp: Species): FU {
  return {
    uTime: { value: 0 }, uAmp: { value: .02 }, uFreq: { value: 6 }, uK: { value: 4 }, uCurl: { value: 0 }, uMode: { value: 0 },
    uCA: { value: new THREE.Color(sp.col[0]) }, uCB: { value: new THREE.Color(sp.col[1]) }, uCC: { value: new THREE.Color(sp.col[2]) }, uCD: { value: new THREE.Color(sp.col[3]) },
    uPat: { value: sp.pattern }, uUnder: { value: 0 }, uWater: { value: new THREE.Color('#0e2f33') },
    uScaleK: { value: sp.body === 'octopus' || sp.body === 'whale' || sp.body === 'squid' || sp.body === 'cuttle' || sp.body === 'crab' ? 0 : sp.body === 'shark' ? .12 : sp.body === 'ribbon' ? .12 : sp.body === 'eel' ? .3 : sp.body === 'angler' ? .08 : sp.body === 'flat' ? .75 : 1 }, uBump: { value: .0006 },
  };
}
function fishMat(U: FU, kind: number, opts: THREE.MeshPhysicalMaterialParameters) {
  const wet: THREE.MeshPhysicalMaterialParameters = kind === 0 ? { clearcoat: .55, clearcoatRoughness: .2 } : kind === 2 ? { clearcoat: .8, clearcoatRoughness: .08 } : {};
  const m = new THREE.MeshPhysicalMaterial({ ...wet, ...opts });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U); sh.uniforms.uKind = { value: kind };
    sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <begin_vertex>', VERT_DEFORM);
    sh.fragmentShader = FRAG_HEAD + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
 vec3 texc = diffuseColor.rgb; if (uKind == 0) { diffuseColor.rgb = fishColor(); if (uDetail > 0.5) { float lu = dot(texc, vec3(0.3, 0.59, 0.11)) * uLumK; diffuseColor.rgb *= clamp(0.18 + 0.72 * lu, 0.15, 1.15); } }
 if (uKind == 1) { float ta = atan(vPos.y, -(vPos.x + 0.49)); float tail = step(vPos.x, -0.47); float ray = 0.5 + 0.5 * sin(mix(vPos.x * 900.0 + vPos.y * 160.0, ta * 95.0, tail)); float ray2 = 0.5 + 0.5 * sin(mix(vPos.x * 330.0 + vPos.y * 60.0, ta * 34.0, tail)); diffuseColor.rgb *= 0.9 + 0.12 * ray + 0.06 * ray2; diffuseColor.a *= 0.78 + 0.16 * ray + 0.06 * ray2; }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 if (uKind == 0 && uScaleK > 0.05) {
   float sr, sd, se; float sh0 = scaleLayer(sr, sd, se);
   vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
   float dhx = dFdx(sh0), dhy = dFdy(sh0);
   vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
   float det = dot(dpx, r1);
   vec3 grad = sign(det) * (dhx * r1 + dhy * r2);
   normal = normalize(abs(det) * normal - grad * uBump * 0.9 * uScaleK);
 }`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, uWater, uUnder);');
  };
  m.customProgramCacheKey = () => 'fish' + kind;
  return m;
}

// ── 몸통 격자 ──
function bodyGeo(hP: P, wP: P, nu = 40, nv = 22, belly = 1, yOffP?: P): THREE.BufferGeometry {
  const pos: number[] = [], aH: number[] = [], idx: number[] = [];
  for (let i = 0; i <= nu; i++) {
    const u = i / nu; const h = lerpProf(hP, u), w = lerpProf(wP, u), yo = yOffP ? lerpProf(yOffP, u) : 0;
    for (let j = 0; j < nv; j++) {
      const th = j / nv * Math.PI * 2; const s = Math.sin(th), c = Math.cos(th);
      const y = h * s * (s < 0 ? belly : 1) + yo; const z = w * c * (1 - .12 * s * s);
      pos.push(.5 - u, y, z); aH.push(s);
    }
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * nv + j, b = i * nv + (j + 1) % nv, c = (i + 1) * nv + j, d = (i + 1) * nv + (j + 1) % nv;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aH', new THREE.Float32BufferAttribute(aH, 1)); g.setIndex(idx);
  g.computeVertexNormals(); return g;
}
function finGeo(pts: number[][]): THREE.BufferGeometry {
  const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) s.lineTo(p[0], p[1]);
  const g = new THREE.ShapeGeometry(s); return g;
}
// 등지느러미: u0~u1 구간, 높이 h, 가시 여부
function dorsalPts(hP: P, u0: number, u1: number, fh: number, spiny: boolean, sign = 1, belly = 1): number[][] {
  const pts: number[][] = []; const n = spiny ? 14 : 8;
  for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * i / n; pts.push([.5 - u, (lerpProf(hP, u) * (sign < 0 ? belly : 1) - .004) * sign]); }
  for (let i = n; i >= 0; i--) {
    const u = u0 + (u1 - u0) * i / n; const t = i / n;
    let hh = fh * Math.sin(Math.min(1, t * 1.6 + .15) * Math.PI * .5) * (1 - Math.pow(t, 6) * .6);
    if (spiny && i % 2 === 1) hh *= .62;
    pts.push([.5 - u - fh * .25, (lerpProf(hP, u) * (sign < 0 ? belly : 1) + hh) * sign]);
  }
  return pts;
}
function tailPts(kind: string, x: number, s: number): number[][] {
  if (kind === 'fork') return [[x + .02, 0], [x - s * .55, s * .78], [x - s * .9, s * .95], [x - s * .45, s * .12], [x - s * .45, -s * .12], [x - s * .9, -s * .95], [x - s * .55, -s * .78]];
  if (kind === 'trunc') return [[x + .02, 0], [x - s * .5, s * .7], [x - s * .75, s * .72], [x - s * .7, 0], [x - s * .75, -s * .72], [x - s * .5, -s * .7]];
  return [[x + .02, 0], [x - s * .45, s * .62], [x - s * .72, s * .45], [x - s * .8, 0], [x - s * .72, -s * .45], [x - s * .45, -s * .62]];
}

export interface FishModel {
  group: THREE.Group; U: FU; sp: Species; len: number; mode: 'swim' | 'fight' | 'flop' | 'hold' | 'idle'; ink?: boolean;
  update(dt: number, t: number): void; setPose(m: FishModel['mode']): void; dispose(): void;
}

interface Cfg { h: P; w?: number; wP?: P; belly?: number; tail: string; tailS: number; dorsal: (number | boolean)[][]; anal: number[][]; eye: number; eyeU: number; eyeY?: number; pect: number; mode: number; k: number; extra?: string }
const BASE: Record<string, Cfg> = {
  fusiform: { h: [[0, 0], [.03, .05], [.1, .1], [.3, .135], [.55, .12], [.78, .075], [.9, .052], [1, .046]], w: .5, tail: 'fork', tailS: .2, dorsal: [[.25, .42, .07, false], [.55, .68, .04, false]], anal: [[.58, .7, .035]], eye: .026, eyeU: .07, pect: .06, mode: 0, k: 4.5 },
  deep: { h: [[0, 0], [.04, .09], [.12, .2], [.32, .25], [.55, .21], [.78, .115], [.9, .08], [1, .07]], w: .36, tail: 'fork', tailS: .2, dorsal: [[.16, .66, .075, true]], anal: [[.55, .72, .06]], eye: .036, eyeU: .1, eyeY: .05, pect: .09, mode: 0, k: 4 },
  rock: { h: [[0, 0], [.04, .1], [.15, .17], [.35, .18], [.62, .13], [.85, .085], [1, .075]], w: .5, tail: 'round', tailS: .17, dorsal: [[.15, .58, .085, true], [.6, .78, .06, false]], anal: [[.58, .74, .06]], eye: .045, eyeU: .11, eyeY: .05, pect: .1, mode: 0, k: 4 },
  ribbon: { h: [[0, 0], [.015, .03], [.06, .05], [.3, .055], [.7, .035], [.95, .006], [1, 0]], w: .22, tail: 'none', tailS: 0, dorsal: [[.06, .97, .022, false]], anal: [], eye: .018, eyeU: .045, eyeY: .012, pect: .025, mode: 1, k: 10 },
  shark: { h: [[0, 0], [.015, .018], [.06, .06], [.14, .105], [.3, .135], [.5, .125], [.74, .078], [.9, .045], [1, .035]], w: .9, tail: 'fork', tailS: .32, dorsal: [[.34, .5, .2, false], [.7, .78, .05, false]], anal: [[.72, .82, .035]], eye: .009, eyeU: .07, eyeY: .015, pect: .26, mode: 0, k: 3.4 },
  whale: { h: [[0, 0], [.015, .05], [.07, .125], [.3, .185], [.5, .195], [.75, .105], [.92, .04], [1, .02]], w: .8, tail: 'fork', tailS: .26, dorsal: [[.66, .76, .06, false]], anal: [], eye: .008, eyeU: .14, eyeY: -.01, pect: .24, mode: 0, k: 3 },
  eel: { h: [[0, 0], [.02, .028], [.08, .04], [.5, .042], [.85, .028], [1, .004]], w: .9, tail: 'none', tailS: 0, dorsal: [[.22, 1.0, .018, false]], anal: [[.42, 1.0, .016]], eye: .013, eyeU: .035, eyeY: .012, pect: .025, mode: 1, k: 9 },
};
const SPECIFIC: Record<string, Partial<Cfg> & { hs?: number }> = {
  // 흰수염고래: 혹등고래보다 훨씬 날씬하고 길며, 등지느러미는 아주 작고 꼬리 쪽, 가슴지느러미는 짧다. 꼬리는 넓은 수평 꼬리
  bluewhale: { h: [[0, 0], [.012, .035], [.06, .085], [.22, .12], [.42, .13], [.66, .1], [.84, .05], [.95, .025], [1, .018]], w: .85, tailS: .3, dorsal: [[.8, .84, .025, false]], pect: .1, eye: .006, eyeU: .17 },
  bangeo: { hs: 1.12 }, busiri: { hs: 1.02 }, samchi: { hs: .78, eye: .02 }, godeungeo: { hs: .95 }, jeongaeng: { hs: 1.02, eye: .032 },
  nongeo: { hs: 1.0, dorsal: [[.22, .42, .085, true], [.45, .62, .06, false]], tail: 'trunc' },
  daegu: { hs: 1.18, w: .65, tail: 'trunc', dorsal: [[.24, .36, .06, false], [.42, .56, .05, false], [.6, .72, .045, false]], anal: [[.42, .56, .04], [.6, .72, .035]], extra: 'barbel' },
  bollak: { eye: .06 }, yeolgi: { eye: .055 }, noraemi: { hs: .85, eye: .032, dorsal: [[.15, .8, .06, false]], tail: 'trunc' },
  ureok: { eye: .042, hs: 1.05 },
  gaebokchi: { hs: 1.5, w: .22, tail: 'trunc', tailS: .1, dorsal: [[.38, .62, .22, false]], anal: [[.4, .64, .2]], eye: .02 },
  mansaegi: { hs: 1.1, tail: 'fork', dorsal: [[.12, .92, .07, false]], anal: [[.55, .75, .05]] },
  chambok: { hs: 1.1, tail: 'round', dorsal: [[.72, .82, .04, false]], anal: [[.72, .82, .035]] },
  jwichi: { hs: 1.15, tail: 'trunc', dorsal: [[.18, .32, .05, true], [.4, .88, .06, false]], anal: [[.45, .88, .06]] },
};

function addEyes(g: THREE.Group, U: FU, x: number, y: number, z: number, r: number, iris = '#d9c27a', both = true, sideY = false) {
  const white = fishMat(U, 2, { color: iris, roughness: .22, metalness: .35 });
  const black = new THREE.MeshStandardMaterial({ color: '#030303', roughness: .35, metalness: 0 });
  const ringM = fishMat(U, 2, { color: '#1b1410', roughness: .7 });
  const cornea = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0, metalness: 0, transparent: true, opacity: .07, clearcoat: 1, clearcoatRoughness: 0, depthWrite: false });
  const spec = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  const eg = new THREE.SphereGeometry(r, 16, 12), pg = new THREE.SphereGeometry(r * .68, 14, 10), cg = new THREE.SphereGeometry(r * 1.06, 14, 10), sg = new THREE.SphereGeometry(r * .13, 6, 5);
  const rg = new THREE.TorusGeometry(r * 1.02, r * .16, 6, 20);
  for (const s of both ? [-1, 1] : [1]) {
    const e = new THREE.Mesh(eg, white); const p = new THREE.Mesh(pg, black); const c = new THREE.Mesh(cg, cornea); const hl = new THREE.Mesh(sg, spec); const ring = new THREE.Mesh(rg, ringM);
    if (sideY) {
      e.position.set(x, y, z * s); p.position.set(x, y + r * .5, z * s); c.position.copy(e.position); hl.position.set(x - r * .25, y + r * .98, z * s + r * .2); ring.position.set(x, y - r * .05, z * s); ring.rotation.x = Math.PI / 2;
    } else {
      e.position.set(x, y, z * s); p.position.set(x + r * .1, y, z * s + r * .5 * s); c.position.copy(e.position);
      hl.position.set(x + r * .38, y + r * .34, z * s + r * 1.0 * s); ring.position.set(x, y, z * s * 1.0);
    }
    g.add(e, p, ring, c, hl);
  }
}

function buildFish(sp: Species, U: FU, g: THREE.Group) {
  const base = BASE[sp.body]; const spec = SPECIFIC[sp.id] || {};
  const cfg: Cfg = { ...base, ...spec } as Cfg; const hs = spec.hs || 1;
  const hP = cfg.h.map(([u, v]) => [u, v * hs]); const wr = cfg.w ?? .5;
  const wP = hP.map(([u, v]) => [u, v * wr * (u < .25 ? 1.1 : 1)]);
  const body = fishMat(U, 0, { roughness: sp.rough, metalness: sp.metal, ...(sp.metal >= .3 ? { iridescence: .35, iridescenceIOR: 1.45, iridescenceThicknessRange: [180, 520] } : {}) });
  g.add(new THREE.Mesh(bodyGeo(hP, wP, sp.body === 'ribbon' || sp.body === 'eel' ? 90 : 64, 28, sp.body === 'deep' ? .9 : 1), body));
  const finCol = new THREE.Color(sp.col[3]).lerp(new THREE.Color(sp.col[1]), sp.body === 'deep' && sp.id === 'gamseong' ? 0 : .45);
  const fin = fishMat(U, 1, { color: finCol, roughness: .5, metalness: .1, transparent: true, opacity: sp.body === 'ribbon' ? .55 : .86, side: THREE.DoubleSide, depthWrite: false });
  for (const d of cfg.dorsal) g.add(new THREE.Mesh(finGeo(dorsalPts(hP, d[0] as number, d[1] as number, (d[2] as number) * hs, !!d[3])), fin));
  for (const a of cfg.anal) g.add(new THREE.Mesh(finGeo(dorsalPts(hP, a[0], a[1], a[2] * hs, false, -1)), fin));
  if (cfg.tail !== 'none') {
    const tx = .5 - 1 + .01; const ts = cfg.tailS * hs;
    const tcol = sp.pattern === 6 && sp.id === 'busiri' ? new THREE.Color(sp.col[3]) : finCol;
    const tf = fishMat(U, 1, { color: tcol, roughness: .5, transparent: true, opacity: .9, side: THREE.DoubleSide, depthWrite: false });
    { const tm = new THREE.Mesh(finGeo(tailPts(cfg.tail, tx, ts)), tf); if (sp.body === 'whale') tm.rotation.x = sp.id === 'bluewhale' ? Math.PI / 2 : 1.05; g.add(tm); }
  }
  // 가슴·배지느러미
  const pg = finGeo([[0, 0], [-cfg.pect * 1.4, cfg.pect * .35], [-cfg.pect * 1.2, -cfg.pect * .25]]);
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(pg, fin); const u = cfg.eyeU + .1;
    p.position.set(.5 - u, -lerpProf(hP, u) * .25, lerpProf(wP, u) * s * .95); p.rotation.set(s * .5, s * .5, -.3); g.add(p);
    if (sp.body !== 'ribbon' && sp.body !== 'eel') { const v = new THREE.Mesh(pg, fin); v.scale.setScalar(.7); v.position.set(.5 - u - .05, -lerpProf(hP, u + .05) * .9, s * .015); v.rotation.set(s * 1.2, 0, -.6); g.add(v); }
  }
  const eu = cfg.eyeU; const ey = cfg.eyeY ?? lerpProf(hP, eu) * .35;
  addEyes(g, U, .5 - eu, ey, lerpProf(wP, eu) * .82, cfg.eye * .8, sp.id === 'galchi' ? '#e8eef2' : sp.id === 'chamdom' ? '#e0b070' : '#c9b87a');
  // 아가미뚜껑 + 옆줄 (실제 물고기 느낌)
  if (sp.body !== 'ribbon' && sp.body !== 'eel' && sp.body !== 'flat') {
    const lineM = fishMat(U, 2, { color: new THREE.Color(sp.col[2]).multiplyScalar(.55), roughness: .6 });
    const gu = cfg.eyeU + .075;
    for (const side of [-1, 1]) {
      const gp: THREE.Vector3[] = []; for (let k = 0; k <= 8; k++) { const t = k / 8; const y = lerpProf(hP, gu) * (.55 - t * 1.1); gp.push(new THREE.Vector3(.5 - gu - Math.sin(t * Math.PI) * .012, y, side * lerpProf(wP, gu) * .985)); }
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(gp), 16, .0016, 5, false), lineM));
      const lp: THREE.Vector3[] = []; for (let k = 0; k <= 16; k++) { const u = gu + (.9 - gu) * k / 16; lp.push(new THREE.Vector3(.5 - u, lerpProf(hP, u) * (.12 - .1 * (k / 16)), side * lerpProf(wP, u) * .99)); }
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lp), 40, .0011, 4, false), lineM));
    }
  }
  // 입 (암초고기는 크게)
  const mouth = fishMat(U, 2, { color: '#2a1c1a', roughness: .8 });
  const mw = sp.body === 'rock' ? .07 : sp.body === 'ribbon' ? .045 : .035;
  { // 입: 주둥이 끝에서 눈 아래까지 이어지는 입선(양쪽, 끝으로 갈수록 살짝 내려감) + 입속 어둠
    const mu = sp.body === 'rock' ? .13 : sp.body === 'ribbon' ? .1 : .085; const my = (u: number) => -lerpProf(hP, .03) * .2 - Math.pow(u / mu, 2) * lerpProf(hP, u) * .13;
    for (const side of [-1, 1]) {
      const pts: THREE.Vector3[] = []; for (let k = 0; k <= 8; k++) { const u = .004 + (mu - .004) * k / 8; pts.push(new THREE.Vector3(.5 - u, my(u), side * lerpProf(wP, u) * .975)); }
      const tm = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, mw > .05 ? .0022 : .0016, 5, false), mouth); g.add(tm);
    }
    const inner = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), mouth); inner.scale.set(.006, .005 + mw * .08, lerpProf(wP, .02) * .55); inner.position.set(.5 - .004, my(.01), 0); g.add(inner);
  }
  if (sp.body === 'ribbon') { // 갈치 이빨
    const tm = fishMat(U, 2, { color: '#fff', roughness: .3 }); const tg = new THREE.ConeGeometry(.0025, .009, 4);
    for (let i = 0; i < 6; i++) { const t = new THREE.Mesh(tg, tm); t.position.set(.497 - i * .007, .002 - (i % 2) * .004, 0); t.rotation.z = Math.PI * (i % 2); g.add(t); }
  }
  if (cfg.extra === 'barbel') { const b = new THREE.Mesh(new THREE.CylinderGeometry(.002, .001, .04, 4), mouth); b.position.set(.47, -lerpProf(hP, .06) * .95 - .015, 0); g.add(b); }
  if (sp.id === 'jeongaeng') { // 모비늘 줄
    const sm = fishMat(U, 2, { color: '#d9d4b0', roughness: .4, metalness: .6 });
    for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(.4, .012, .004), sm); m.position.set(-.12, -.01, lerpProf(wP, .62) * s * 1.02); g.add(m); }
  }
  if (sp.id === 'godeungeo') { // 토막지느러미
    for (let i = 0; i < 5; i++) for (const s of [1, -1]) { const f = new THREE.Mesh(finGeo([[0, 0], [-.012, .012], [-.016, 0]]), fin); const u = .72 + i * .035; f.position.set(.5 - u, lerpProf(hP, u) * s, 0); f.scale.y = s; g.add(f); }
  }
  U.uMode.value = cfg.mode; U.uK.value = cfg.k;
}

function buildFlat(sp: Species, U: FU, g: THREE.Group) {
  const wP: P = [[0, 0], [.05, .14], [.12, .2], [.32, .25], [.6, .22], [.8, .1], [.86, .05], [1, .045]];
  const hP: P = [[0, 0], [.05, .03], [.2, .045], [.6, .04], [.86, .02], [1, .015]];
  // 윗면(갈색)과 아랫면(흰색) — aH 로 구분
  const body = fishMat(U, 0, { roughness: sp.rough, metalness: sp.metal });
  g.add(new THREE.Mesh(bodyGeo(hP, wP, 40, 24), body));
  const skirtPts: number[][] = [];
  for (let i = 0; i <= 20; i++) { const u = .1 + .74 * i / 20; skirtPts.push([.5 - u, lerpProf(wP, u)]); }
  for (let i = 20; i >= 0; i--) { const u = .1 + .74 * i / 20; skirtPts.push([.5 - u - .01, lerpProf(wP, u) + .05 * Math.sin(i / 20 * Math.PI) + .012]); }
  const fin = fishMat(U, 1, { color: new THREE.Color(sp.col[1]).multiplyScalar(.85), roughness: .6, transparent: true, opacity: .92, side: THREE.DoubleSide, depthWrite: false });
  for (const s of [1, -1]) { const m = new THREE.Mesh(finGeo(skirtPts), fin); m.rotation.x = s * Math.PI / 2; m.scale.y = 1; g.add(m); }
  const tail = new THREE.Mesh(finGeo(tailPts('round', -.49, .14)), fin); tail.rotation.x = Math.PI / 2; g.add(tail);
  addEyes(g, U, .4, .035, .045, .02, '#d8c070', false, true);
  const e2 = new THREE.Group(); addEyes(e2, U, .36, .033, .0, .018, '#d8c070', false, true); g.add(e2);
  U.uMode.value = 2; U.uK.value = 4;
}

function buildAngler(sp: Species, U: FU, g: THREE.Group) {
  const hP: P = [[0, 0], [.04, .08], [.18, .13], [.38, .11], [.7, .06], [1, .03]];
  const wP: P = [[0, 0], [.04, .2], [.18, .3], [.35, .22], [.6, .09], [1, .035]];
  const body = fishMat(U, 0, { roughness: sp.rough, metalness: 0 });
  g.add(new THREE.Mesh(bodyGeo(hP, wP, 40, 24, .55), body));
  const mouth = fishMat(U, 2, { color: '#1a1210', roughness: .9 });
  const mo = new THREE.Mesh(new THREE.TorusGeometry(.17, .012, 6, 24, Math.PI), mouth); mo.rotation.set(Math.PI / 2, 0, -Math.PI / 2); mo.position.set(.48, -.01, 0); mo.scale.set(1, 1.6, 1); g.add(mo);
  const tm = fishMat(U, 2, { color: '#f2efe6', roughness: .4 }); const tg = new THREE.ConeGeometry(.006, .03, 4);
  for (let i = 0; i < 14; i++) { const a = (i / 13 - .5) * 2.6; const t = new THREE.Mesh(tg, tm); t.position.set(.47 - Math.abs(Math.sin(a)) * .08, .005, Math.sin(a) * .26); t.rotation.z = Math.PI; g.add(t); }
  const fin = fishMat(U, 1, { color: sp.col[1], roughness: .7, transparent: true, opacity: .9, side: THREE.DoubleSide, depthWrite: false });
  for (const s of [-1, 1]) { const p = new THREE.Mesh(finGeo([[0, 0], [-.18, .12], [-.22, -.04], [-.05, -.05]]), fin); p.position.set(.22, -.02, s * .24); p.rotation.x = -Math.PI / 2 * s; g.add(p); }
  const tail = new THREE.Mesh(finGeo(tailPts('round', -.49, .1)), fin); g.add(tail);
  const ill = new THREE.Mesh(new THREE.CylinderGeometry(.003, .003, .14, 4), mouth); ill.position.set(.4, .14, 0); ill.rotation.z = -.4; g.add(ill);
  const lure = new THREE.Mesh(new THREE.SphereGeometry(.012, 8, 6), fishMat(U, 2, { color: '#e8d8c0', roughness: .5 })); lure.position.set(.43, .2, 0); g.add(lure);
  addEyes(g, U, .34, .1, .08, .016, '#9a8a60', true, true);
  U.uMode.value = 0; U.uK.value = 3;
}

// 두족류 팔(튜브) 생성
function armGeo(base: THREE.Vector3, dir: THREE.Vector3, len: number, r0: number, r1: number, armIdx: number, segs = 14, rad = 6, club = 0): THREE.BufferGeometry {
  const pos: number[] = [], aT: number[] = [], p1: number[] = [], p2: number[] = [], am: number[] = [], idx: number[] = [];
  const d = dir.clone().normalize();
  const up = Math.abs(d.y) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const P1 = new THREE.Vector3().crossVectors(d, up).normalize(), P2 = new THREE.Vector3().crossVectors(d, P1).normalize();
  const bendA = P2.clone().multiplyScalar(len * .55).add(P1.clone().multiplyScalar(len * .2 * Math.sin(armIdx * 2.1)));
  const bendB = P1.clone().multiplyScalar(len * .4);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs; let r = r0 + (r1 - r0) * t;
    if (club && t > .78) r *= 1 + club * Math.sin((t - .78) / .22 * Math.PI);
    const c = base.clone().addScaledVector(d, len * t);
    for (let j = 0; j < rad; j++) {
      const a = j / rad * Math.PI * 2; const off = P1.clone().multiplyScalar(Math.cos(a) * r).addScaledVector(P2, Math.sin(a) * r);
      pos.push(c.x + off.x, c.y + off.y, c.z + off.z); aT.push(t); p1.push(bendA.x, bendA.y, bendA.z); p2.push(bendB.x, bendB.y, bendB.z); am.push(armIdx);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < rad; j++) {
    const a = i * rad + j, b = i * rad + (j + 1) % rad, c = (i + 1) * rad + j, e = (i + 1) * rad + (j + 1) % rad; idx.push(a, c, b, b, c, e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(aT, 1));
  g.setAttribute('aP1', new THREE.Float32BufferAttribute(p1, 3)); g.setAttribute('aP2', new THREE.Float32BufferAttribute(p2, 3)); g.setAttribute('aArm', new THREE.Float32BufferAttribute(am, 1));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
function ellipsoid(rx: number, ry: number, rz: number, x: number) { const g = new THREE.SphereGeometry(1, 24, 16); g.scale(rx, ry, rz); g.translate(x, 0, 0); const n = g.attributes.position.count; const h: number[] = []; for (let i = 0; i < n; i++) h.push(g.attributes.position.getY(i) / ry); g.setAttribute('aH', new THREE.Float32BufferAttribute(h, 1)); return g; }

function buildOctopus(sp: Species, U: FU, g: THREE.Group) {
  const small = sp.id === 'jjukkumi';
  const body = fishMat(U, 0, { roughness: sp.rough, metalness: 0 });
  g.add(new THREE.Mesh(ellipsoid(.15, .12, .12, .37), body));
  g.add(new THREE.Mesh(ellipsoid(.08, .075, .09, .22), body));
  const armM = fishMat(U, 1, { color: new THREE.Color(sp.col[1]).multiplyScalar(.95), roughness: .55 });
  const arms: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i + .5) / 8 * Math.PI * 2;
    const dir = new THREE.Vector3(-1, Math.cos(a) * .55, Math.sin(a) * .55);
    const base = new THREE.Vector3(.16, Math.cos(a) * .05, Math.sin(a) * .05);
    arms.push(armGeo(base, dir, small ? .56 : .7, small ? .03 : .028, .003, i));
  }
  for (const a of arms) g.add(new THREE.Mesh(a, armM));
  addEyes(g, U, .24, .065, .06, .018, '#d9c070');
  if (small) { // 금테 무늬
    const gold = fishMat(U, 2, { color: '#e9c35a', roughness: .3, metalness: .5 });
    for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(.022, .005, 6, 14), gold); r.position.set(.2, .02, s * .085); r.rotation.y = Math.PI / 2; g.add(r); }
  }
  U.uMode.value = 3;
}
function buildSquid(sp: Species, U: FU, g: THREE.Group) {
  const cuttle = sp.body === 'cuttle';
  const body = fishMat(U, 0, { roughness: sp.rough, metalness: 0, transparent: sp.id === 'hanchi', opacity: sp.id === 'hanchi' ? .92 : 1 });
  if (cuttle) {
    const hP: P = [[0, .02], [.1, .065], [.5, .075], [.85, .06], [1, .02]], wP: P = [[0, .03], [.1, .13], [.5, .16], [.85, .12], [1, .03]];
    const m = new THREE.Mesh(bodyGeo(hP, wP, 30, 20), body); m.scale.x = .5; m.position.x = .25; g.add(m);
    const fin = fishMat(U, 1, { color: sp.col[2], roughness: .5, transparent: true, opacity: .8, side: THREE.DoubleSide, depthWrite: false });
    const fp: number[][] = []; for (let i = 0; i <= 16; i++) { const u = i / 16; fp.push([.5 - u * .5, lerpProf(wP, u) * .98]); }
    for (let i = 16; i >= 0; i--) { const u = i / 16; fp.push([.5 - u * .5, lerpProf(wP, u) + .035 * Math.sin(u * Math.PI) + .01]); }
    for (const s of [1, -1]) { const f = new THREE.Mesh(finGeo(fp), fin); f.rotation.x = s * Math.PI / 2; g.add(f); }
  } else {
    const hP: P = [[0, 0], [.08, .03], [.3, .06], [.75, .07], [1, .064]];
    const m = new THREE.Mesh(bodyGeo(hP, hP, 30, 18), body); m.scale.x = .55; m.position.x = .275 - .0; g.add(m);
    const fin = fishMat(U, 1, { color: sp.col[1], roughness: .5, transparent: true, opacity: .88, side: THREE.DoubleSide, depthWrite: false });
    const fl = sp.id === 'hanchi' ? .26 : .17;
    const pts = [[.55, 0], [.55 - fl * .35, .1], [.55 - fl, 0]];
    for (const s of [1, -1]) { const f = new THREE.Mesh(finGeo(pts), fin); f.rotation.x = s * Math.PI / 2; g.add(f); }
  }
  const head = new THREE.Mesh(ellipsoid(.045, .05, .055, -.03), body); g.add(head);
  const armM = fishMat(U, 1, { color: sp.col[1], roughness: .55, transparent: sp.id === 'hanchi', opacity: .92 });
  for (let i = 0; i < 8; i++) {
    const a = (i + .5) / 8 * Math.PI * 2; const dir = new THREE.Vector3(-1, Math.cos(a) * .18, Math.sin(a) * .18);
    g.add(new THREE.Mesh(armGeo(new THREE.Vector3(-.06, Math.cos(a) * .02, Math.sin(a) * .02), dir, cuttle ? .16 : .2, .012, .002, i, 10, 5), armM));
  }
  for (const s of [-1, 1]) g.add(new THREE.Mesh(armGeo(new THREE.Vector3(-.06, 0, s * .015), new THREE.Vector3(-1, 0, s * .08), cuttle ? .3 : .38, .006, .003, 9 + s, 16, 5, 1.6), armM));
  addEyes(g, U, -.03, .02, .05, .02, '#bfc8d0');
  U.uMode.value = 3;
}
function buildCrab(sp: Species, U: FU, g: THREE.Group) {
  const body = fishMat(U, 0, { roughness: sp.rough, metalness: sp.metal });
  const s = new THREE.Shape();
  s.moveTo(.18, 0); s.lineTo(.2, .2); s.lineTo(.12, .26); s.lineTo(.06, .5); s.lineTo(.02, .3); s.lineTo(-.1, .22); s.lineTo(-.18, .1); s.lineTo(-.2, 0);
  s.lineTo(-.18, -.1); s.lineTo(-.1, -.22); s.lineTo(.02, -.3); s.lineTo(.06, -.5); s.lineTo(.12, -.26); s.lineTo(.2, -.2); s.lineTo(.18, 0);
  const geo = new THREE.ExtrudeGeometry(s, { depth: .05, bevelEnabled: true, bevelSize: .02, bevelThickness: .04, bevelSegments: 3 });
  geo.rotateX(-Math.PI / 2); geo.translate(0, -.02, 0);
  const n = geo.attributes.position.count; const h: number[] = []; for (let i = 0; i < n; i++) h.push(geo.attributes.position.getY(i) > 0 ? 1 : -1);
  geo.setAttribute('aH', new THREE.Float32BufferAttribute(h, 1)); geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, body));
  const legM = fishMat(U, 1, { color: sp.col[3], roughness: .5 });
  const legs: [number, number, number, number][] = [[.08, .3, .05, 1], [-.02, .32, -.05, .9], [-.1, .3, -.15, .85], [-.17, .22, -.35, .6]];
  let k = 0;
  for (const side of [-1, 1]) {
    for (const [x, z, dz, l] of legs) g.add(new THREE.Mesh(armGeo(new THREE.Vector3(x, 0, z * side * .6), new THREE.Vector3(dz - .2, -.25, side), .3 * l, .016, .006, k++, 8, 5, x < -.15 ? 1.2 : 0), legM));
    const claw = new THREE.Group(); claw.position.set(.18, 0, .14 * side);
    const a1 = new THREE.Mesh(new THREE.CylinderGeometry(.02, .025, .22, 6), legM); a1.rotation.z = Math.PI / 2; a1.rotation.y = side * .5; a1.position.set(.08, 0, .05 * side); claw.add(a1);
    const pincer = new THREE.Mesh(new THREE.ConeGeometry(.035, .18, 6), legM); pincer.rotation.z = -Math.PI / 2; pincer.position.set(.22, 0, .12 * side); claw.add(pincer);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(.012, .08, 5), fishMat(U, 2, { color: '#2a3a8a', roughness: .4 })); tip.rotation.z = -Math.PI / 2; tip.position.set(.33, 0, .12 * side); claw.add(tip);
    g.add(claw);
  }
  addEyes(g, U, .2, .06, .04, .012, '#222');
  U.uMode.value = 4; U.uFreq.value = 5;
}

export function makeFishModel(sp: Species, lenCm: number): FishModel {
  const U = makeUniforms(sp); const inner = new THREE.Group(); const group = new THREE.Group(); group.add(inner);
  if (REAL[sp.id]) inner.add(REAL[sp.id].clone(true));
  else if (sp.body === 'flat') buildFlat(sp, U, inner);
  else if (sp.body === 'angler') buildAngler(sp, U, inner);
  else if (sp.body === 'octopus') buildOctopus(sp, U, inner);
  else if (sp.body === 'squid' || sp.body === 'cuttle') buildSquid(sp, U, inner);
  else if (sp.body === 'crab') buildCrab(sp, U, inner);
  else if (!(REAL_LIKE.has(sp.id) && buildRealLike(sp, U, inner))) buildFish(sp, U, inner);
  const isReal = !!REAL[sp.id];
  let scale = Math.min((sp as any).bossScale || 2.2, lenCm / 100);
  if ((sp as any).bossScale) scale = (sp as any).bossScale;
  else if (sp.body === 'squid') scale = lenCm / 100 / .55; else if (sp.body === 'cuttle') scale = lenCm / 100 / .5;
  inner.scale.setScalar(scale); U.uBump.value = Math.max(.0003, lenCm / 100 * .0011);
  inner.traverse(o => { o.frustumCulled = false; });
  const model: FishModel = {
    group, U, sp, len: lenCm / 100, mode: 'swim',
    setPose(m) {
      model.mode = m;
    },
    update(dt, t) {
      U.uTime.value = t;
      const m = model.mode; const ceph = sp.body === 'octopus' || sp.body === 'squid' || sp.body === 'cuttle' || sp.body === 'crab';
      const tgt = ceph
        ? ({ swim: [.12, 3, 0], fight: [.35, 7, 0], flop: [.45, 6, .25 * Math.sin(t * 2.2)], hold: [.25, 4, .1], idle: [.05, 2, 0] } as any)[m]
        : sp.body === 'ribbon' || sp.body === 'eel'
          ? ({ swim: [.03, 7, 0], fight: [.09, 13, 0], flop: [.07, 9, .45 * Math.sin(t * 3.4)], hold: [.06, 10, .2 * Math.sin(t * 2)], idle: [.012, 4, 0] } as any)[m]
          : ({ swim: [.025, 7, 0], fight: [.075, 17, 0], flop: [.05, 12, .5 * Math.sin(t * 5.5) * (Math.sin(t * 1.3) > -.3 ? 1 : .2)], hold: [.04, 11, .15 * Math.sin(t * 3)], idle: [.008, 4, 0] } as any)[m];
      const k = Math.min(1, dt * 6);
      U.uAmp.value += (tgt[0] - U.uAmp.value) * k; U.uFreq.value += (tgt[1] - U.uFreq.value) * k; U.uCurl.value += (tgt[2] - U.uCurl.value) * Math.min(1, dt * 10);
      if (isReal) { inner.rotation.y = Math.sin(t * U.uFreq.value) * U.uAmp.value * 2.4; inner.rotation.z = U.uCurl.value * .5; }
    },
    dispose() { group.traverse((o: any) => { if (o.userData?.shared) return; if (!o.userData?.sharedGeo) o.geometry?.dispose?.(); o.material?.dispose?.(); }); },
  };
  return model;
}

// 도감 썸네일 렌더링
export function renderThumb(renderer: THREE.WebGLRenderer, sp: Species, size = 160, silhouette = false): string {
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, 1.6, .01, 10);
  const L = sp.body === 'squid' ? .55 : 1;
  const m = makeFishModel(sp, 100 * L); m.setPose('idle'); m.update(1, 0);
  const sc = 1 / (sp.body === 'crab' ? 1.1 : sp.body === 'octopus' ? 1.1 : 1.05);
  m.group.scale.setScalar(sc);
  if (sp.body === 'flat' || sp.body === 'crab') m.group.rotation.x = .9; else if (sp.body === 'cuttle') m.group.rotation.x = .7; else m.group.rotation.set(0, .25, 0);
  if (sp.body === 'octopus') m.group.rotation.set(.4, .5, 0);
  scene.add(m.group);
  if (silhouette) { m.group.traverse((o: any) => { if (o.material) { o.material = new THREE.MeshBasicMaterial({ color: '#203040' }); } }); }
  scene.add(new THREE.HemisphereLight('#ffffff', '#4a5560', 2.2));
  const d = new THREE.DirectionalLight('#fff', 2.4); d.position.set(1, 2, 2); scene.add(d);
  const box = new THREE.Box3().setFromObject(m.group); const c = box.getCenter(new THREE.Vector3()); const sz = box.getSize(new THREE.Vector3());
  cam.position.set(c.x, c.y + sz.y * .1, c.z + Math.max(sz.x / 1.6, sz.y, sz.z * .6) * 2.1 + .1); cam.lookAt(c);
  const rt = new THREE.WebGLRenderTarget(size * 1.6, size, { samples: 4 }); rt.texture.colorSpace = THREE.SRGBColorSpace;
  renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null);
  const w = Math.floor(size * 1.6), h = size; const px = new Uint8Array(w * h * 4); renderer.readRenderTargetPixels(rt, 0, 0, w, h, px);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const ctx = cv.getContext('2d')!; const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
  ctx.putImageData(img, 0, 0); rt.dispose(); m.dispose();
  return cv.toDataURL('image/png');
}
