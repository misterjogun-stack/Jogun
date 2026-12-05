/*
 * 디지털 어항 3D 화면
 *
 * index.html 의 일반 스크립트가 계산한 상태(물고기 위치, 먹이, 기포, 수초, 기울기)를
 * 그대로 읽어서 Three.js 로 그린다. 시뮬레이션은 2D 와 같고, 그림만 3D 다.
 * 읽는 전역 값: S, fish, pellets, bubbles, plants, zone, W, H, L, floorY, surfY,
 *              tiltSm, slosh, time, fatness, baseSpeed, isAxo, mouthPos, HUNGRY,
 *              COLORS, AXO_COLORS
 * 빌드: fishtank/tools 에서 npm run build → fishtank/aquarium3d.js
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const R3D = { ok: false, error: '' };
window.R3D = R3D;

/* ---------- 작은 도우미 ---------- */
const WORLD_H = 10;                       // 화면 높이를 월드 단위 10 으로 본다
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rnd = (a, b) => a + Math.random() * (b - a);
function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return mix(mix(hash(xi, yi), hash(xi + 1, yi), u), mix(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}
// [s, a, b, ...] 키프레임을 부드럽게 잇는다. 첫 구간은 둥근 코끝처럼 빠르게 부푼다.
function keys(table, s) {
  for (let i = 1; i < table.length; i++) {
    if (s <= table[i][0]) {
      const a = table[i - 1], b = table[i];
      const h = b[0] - a[0], t = (s - a[0]) / h;
      const out = [];
      if (i === 1) {                                   // 코끝: 둥글게
        const k = Math.sqrt(Math.sin(t * Math.PI / 2));
        for (let j = 1; j < a.length; j++) out.push(a[j] + (b[j] - a[j]) * k);
        return out;
      }
      // 단조 3차 보간: 마디마다 울퉁불퉁한 띠가 생기지 않게 기울기를 이어 준다
      const p = table[i - 2], q = table[i + 1];
      const t2 = t * t, t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
      for (let j = 1; j < a.length; j++) {
        const d = (b[j] - a[j]) / h;
        const dp = (a[j] - p[j]) / (a[0] - p[0]);
        const dq = q ? (q[j] - b[j]) / (q[0] - b[0]) : d;
        const m0 = dp * d <= 0 ? 0 : 2 / (1 / dp + 1 / d);
        const m1 = dq * d <= 0 ? 0 : 2 / (1 / dq + 1 / d);
        out.push(h00 * a[j] + h10 * h * m0 + h01 * b[j] + h11 * h * m1);
      }
      return out;
    }
  }
  return table[table.length - 1].slice(1);
}
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
const tmpS = new THREE.Vector3(1, 1, 1);
function col(hex) { return new THREE.Color(hex); }
function colA(str) {                       // 'rgba(r,g,b,a)' 또는 '#hex'
  const m = /rgba?\(([^)]+)\)/.exec(str);
  if (!m) return col(str);
  const [r, g, b] = m[1].split(',').map(Number);
  return new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
}

/* ---------- 물결 빛(코스틱): 위에서 비친 빛 무늬를 재질에 더한다 ---------- */
const causticTime = { value: 0 };
const CAUSTIC_GLSL = `
float causticF(vec2 p, float t){
  p = p - 250.0;
  vec2 i = p; float c = 1.0; float inten = 0.005;
  for (int n = 0; n < 4; n++) {
    float tt = t * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
  }
  c /= 4.0;
  c = 1.17 - pow(c, 1.4);
  return pow(abs(c), 8.0);
}`;
function withCaustics(mat, strength) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCTime = causticTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCW;\nvarying vec3 vCN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          vec4 cw = vec4(transformed, 1.0);
          vec3 cn = objectNormal;
          #ifdef USE_INSTANCING
            cw = instanceMatrix * cw;
            cn = mat3(instanceMatrix) * cn;
          #endif
          vCW = (modelMatrix * cw).xyz;
          vCN = normalize(mat3(modelMatrix) * cn);
        }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uCTime;\nvarying vec3 vCW;\nvarying vec3 vCN;\n' + CAUSTIC_GLSL)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.directDiffuse += diffuseColor.rgb * causticF(vCW.xz * 1.1, uCTime * 0.9) * ${strength.toFixed(2)} * (0.3 + 0.7 * max(vCN.y, 0.0));`);
  };
  mat.customProgramCacheKey = () => 'caustic' + strength;
  return mat;
}

/* ---------- 몸통: 등뼈를 따라 단면을 이어 붙인 살 ---------- */
class Loft {
  constructor(nS, nR, len, headX) {
    this.nS = nS; this.nR = nR; this.len = len; this.headX = headX;
    const nv = (nS + 1) * nR;
    this.pos = new Float32Array(nv * 3);
    this.colors = new Float32Array(nv * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    const idx = [];
    for (let i = 0; i < nS; i++) for (let j = 0; j < nR; j++) {
      const a = i * nR + j, b = i * nR + (j + 1) % nR, c = (i + 1) * nR + j, d = (i + 1) * nR + (j + 1) % nR;
      idx.push(a, b, c, b, d, c);
    }
    g.setIndex(idx);
    this.geo = g;
    this.th = []; for (let j = 0; j < nR; j++) this.th.push(-Math.PI / 2 + j / nR * Math.PI * 2); // 이음매는 배 쪽
    this.P = []; this.T = []; this.U = []; this.Sd = [];
    for (let i = 0; i <= nS; i++) { this.P.push(new THREE.Vector3()); this.T.push(new THREE.Vector3()); this.U.push(new THREE.Vector3()); this.Sd.push(new THREE.Vector3()); }
    this.rz = new Float32Array(nS + 1); this.ry = new Float32Array(nS + 1); this.belly = new Float32Array(nS + 1);
  }
  // bend(s) → {y, z}, prof(s) → [rz, ry, belly]
  update(bend, prof) {
    const { nS, nR, P, T, U, Sd } = this;
    for (let i = 0; i <= nS; i++) {
      const s = i / nS, b = bend(s);
      P[i].set(this.headX - s * this.len, b.y, b.z);
      const r = prof(s);
      this.rz[i] = r[0]; this.ry[i] = r[1]; this.belly[i] = r[2];
    }
    for (let i = 0; i <= nS; i++) {
      T[i].subVectors(P[Math.max(0, i - 1)], P[Math.min(nS, i + 1)]).normalize();
      Sd[i].crossVectors(T[i], Y).normalize();
      U[i].crossVectors(Sd[i], T[i]);
    }
    const pos = this.pos;
    for (let i = 0; i <= nS; i++) {
      const p = P[i], sd = Sd[i], u = U[i], rz = this.rz[i], ry = this.ry[i], bl = this.belly[i];
      for (let j = 0; j < nR; j++) {
        const c = Math.cos(this.th[j]), s = Math.sin(this.th[j]);
        const yy = s * ry * (s < 0 ? bl : 1), zz = c * rz;
        const k = (i * nR + j) * 3;
        pos[k] = p.x + sd.x * zz + u.x * yy;
        pos[k + 1] = p.y + sd.y * zz + u.y * yy;
        pos[k + 2] = p.z + sd.z * zz + u.z * yy;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.computeVertexNormals();
    this.geo.computeBoundingSphere();
  }
  paint(fn) {                                  // fn(s, theta) → THREE.Color
    for (let i = 0; i <= this.nS; i++) for (let j = 0; j < this.nR; j++) {
      const c = fn(i / this.nS, this.th[j]), k = (i * this.nR + j) * 3;
      this.colors[k] = c.r; this.colors[k + 1] = c.g; this.colors[k + 2] = c.b;
    }
    this.geo.attributes.color.needsUpdate = true;
  }
  idx(s) { return clamp(Math.round(s * this.nS), 0, this.nS); }
  surf(s, th, k, out) {                          // 살갗 위의 한 점 (k 배 만큼 바깥으로)
    const i = this.idx(s), c = Math.cos(th), sn = Math.sin(th);
    const yy = sn * this.ry[i] * (sn < 0 ? this.belly[i] : 1) * k, zz = c * this.rz[i] * k;
    return out.copy(this.P[i]).addScaledVector(this.Sd[i], zz).addScaledVector(this.U[i], yy);
  }
  // 몸 위의 한 점에 붙은 물건(눈, 아가미, 다리)을 놓기 위한 좌표계
  place(obj, s, along, up, side) {
    const i = this.idx(s);
    obj.position.copy(this.P[i]).addScaledVector(this.T[i], along).addScaledVector(this.U[i], up).addScaledVector(this.Sd[i], side);
    tmpM.makeBasis(this.T[i], this.U[i], this.Sd[i]);
    obj.quaternion.setFromRotationMatrix(tmpM);
  }
  toWorldDir(s, dx, dy, dz, out) {
    const i = this.idx(s);
    return out.set(0, 0, 0).addScaledVector(this.T[i], dx).addScaledVector(this.U[i], dy).addScaledVector(this.Sd[i], dz).normalize();
  }
}

// 지느러미처럼 얇은 막 (격자, 매 프레임 꼭짓점을 새로 계산)
class Sheet {
  constructor(nu, nv, material) {
    this.nu = nu; this.nv = nv;
    const n = (nu + 1) * (nv + 1);
    this.pos = new Float32Array(n * 3);
    this.colors = new Float32Array(n * 4);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.colors, 4));
    const idx = [];
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    g.setIndex(idx);
    this.geo = g;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
  }
  set(i, j, v) { const k = (i * (this.nv + 1) + j) * 3; this.pos[k] = v.x; this.pos[k + 1] = v.y; this.pos[k + 2] = v.z; }
  paint(fn) {                                  // fn(u, v) → [Color, alpha]
    for (let i = 0; i <= this.nu; i++) for (let j = 0; j <= this.nv; j++) {
      const [c, a] = fn(i / this.nu, j / this.nv), k = (i * (this.nv + 1) + j) * 4;
      this.colors[k] = c.r; this.colors[k + 1] = c.g; this.colors[k + 2] = c.b; this.colors[k + 3] = a;
    }
    this.geo.attributes.color.needsUpdate = true;
  }
  done() { this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals(); }
}

function finMaterial() {
  return new THREE.MeshPhysicalMaterial({
    vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false,
    roughness: 0.45, sheen: 0.6, sheenRoughness: 0.5, clearcoat: 0.3
  });
}
function placeSeg(mesh, a, b) {               // 캡슐(세로축 y)을 a→b 사이에 놓기
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  tmpV.subVectors(b, a);
  const len = tmpV.length() || 1e-6;
  mesh.quaternion.setFromUnitVectors(Y, tmpV.multiplyScalar(1 / len));
  mesh.scale.set(1, len / mesh.userData.len, 1);
}

/* ---------- 우파루파 ---------- */
const AXO_PROFILE = [
  // s,    폭(rz), 높이(ry)
  [0.00, 0.000, 0.000],
  [0.035, 0.110, 0.092],
  [0.09, 0.172, 0.135],
  [0.15, 0.196, 0.150],
  [0.21, 0.184, 0.146],
  [0.26, 0.140, 0.132],
  [0.31, 0.148, 0.142],
  [0.42, 0.156, 0.150],
  [0.52, 0.134, 0.138],
  [0.62, 0.078, 0.115],
  [0.76, 0.042, 0.090],
  [0.90, 0.020, 0.058],
  [1.00, 0.003, 0.004]
];

class Axolotl {
  constructor(c) {
    this.kind = 'axo';
    this.group = new THREE.Group();
    this.c = c;
    this.loft = new Loft(56, 26, 1.25, 0.47);
    const skin = withCaustics(new THREE.MeshPhysicalMaterial({
      vertexColors: true, roughness: 0.38, clearcoat: 0.65, clearcoatRoughness: 0.28,
      sheen: 0.4, sheenRoughness: 0.55, sheenColor: col(c.light),
      emissive: col(c.gill), emissiveIntensity: 0.05
    }), 0.9);
    this.skinMat = skin;
    this.body = new THREE.Mesh(this.loft.geo, skin);
    this.body.castShadow = true; this.body.frustumCulled = false;
    this.group.add(this.body);
    this.paintSkin();

    // 지느러미: 등에서 꼬리 끝까지, 배 쪽은 꼬리에만
    const fm = finMaterial();
    this.dorsal = new Sheet(40, 4, fm);
    this.ventral = new Sheet(26, 4, fm);
    const finCol = colA(c.fin), edge = col(c.light).lerp(col('#ffffff'), 0.35);
    const paintFin = (u, v) => [finCol.clone().lerp(edge, v), mix(0.82, 0.3, v) * (0.9 + 0.1 * Math.abs(Math.sin(u * 46)))];
    this.dorsal.paint(paintFin); this.ventral.paint(paintFin);
    this.group.add(this.dorsal.mesh, this.ventral.mesh);

    // 아가미: 양쪽에 세 가닥, 깃털 같은 실
    const gillMat = new THREE.MeshPhysicalMaterial({
      color: col(c.gill), roughness: 0.55, sheen: 1, sheenColor: col(c.gill).lerp(col('#ffffff'), 0.4), sheenRoughness: 0.35,
      emissive: col(c.gill), emissiveIntensity: 0.18
    });
    this.gills = [];
    const lens = [0.2, 0.22, 0.17];
    for (const side of [1, -1]) for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      const len = lens[i];
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0), new THREE.Vector3(len * 0.35, len * 0.07, 0),
        new THREE.Vector3(len * 0.7, len * 0.09, 0), new THREE.Vector3(len, len * 0.04, 0)]);
      const tube = new THREE.TubeGeometry(curve, 14, 0.014, 7, false);
      const tp = tube.attributes.position, rs = 8;
      for (let a = 0; a <= 14; a++) {
        const ctr = curve.getPointAt(a / 14), f = 1 - (a / 14) * 0.65;
        for (let b = 0; b < rs; b++) {
          const k = a * rs + b;
          tp.setXYZ(k, ctr.x + (tp.getX(k) - ctr.x) * f, ctr.y + (tp.getY(k) - ctr.y) * f, ctr.z + (tp.getZ(k) - ctr.z) * f);
        }
      }
      tube.computeVertexNormals();
      const stalk = new THREE.Mesh(tube, gillMat);
      stalk.castShadow = true;
      g.add(stalk);
      const fil = new THREE.CylinderGeometry(0.0045, 0.0016, 1, 5, 1).translate(0, 0.5, 0);
      const count = 34;
      const inst = new THREE.InstancedMesh(fil, gillMat, count);
      let n = 0;
      for (let k = 0; k < count / 2; k++) {
        const u = 0.12 + k / (count / 2) * 0.86;
        const p = curve.getPointAt(u), t = curve.getTangentAt(u);
        for (const sg of [1, -1]) {
          tmpV2.set(t.x * 0.45, sg * 0.9, (k % 2 ? 0.35 : -0.35)).normalize();
          tmpQ.setFromUnitVectors(Y, tmpV2);
          tmpS.set(1, 0.05 * (1 - u * 0.45), 1);
          tmpM.compose(p, tmpQ, tmpS);
          inst.setMatrixAt(n++, tmpM);
        }
      }
      tmpS.set(1, 1, 1);
      inst.castShadow = true;
      g.add(inst);
      g.userData = { side, i };
      this.gills.push(g);
      this.group.add(g);
    }

    // 눈: 머리 위쪽 옆에 작고 반짝이는 점
    const eyeGeo = new THREE.SphereGeometry(0.028, 16, 12);
    const eyeMat = new THREE.MeshPhysicalMaterial({ color: col(c.eye), roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05 });
    this.eyes = [new THREE.Mesh(eyeGeo, eyeMat), new THREE.Mesh(eyeGeo, eyeMat)];
    this.group.add(...this.eyes);

    // 입: 코끝을 감싸는 긴 웃음선과, 먹을 때 벌어지는 입
    this.mouthLine = new Sheet(32, 1, new THREE.MeshStandardMaterial({ color: col(c.mouth), roughness: 0.6, side: THREE.DoubleSide }));
    this.mouthLine.paint(() => [col('#ffffff'), 1]);
    this.mouthLine.mesh.material.vertexColors = false;
    this.mouthOpen = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 10), new THREE.MeshStandardMaterial({ color: 0x3a0d1c, roughness: 0.7 }));
    this.mouthPivot = new THREE.Group();
    this.mouthPivot.add(this.mouthOpen);
    this.mouthOpen.position.set(0.035, -0.04, 0);
    this.group.add(this.mouthPivot, this.mouthLine.mesh);

    // 다리: 가늘고 짧은 네 다리, 앞발가락 4개 뒷발가락 5개
    const legMat = withCaustics(new THREE.MeshPhysicalMaterial({
      color: col(c.light).lerp(col(c.belly), 0.3), roughness: 0.4, clearcoat: 0.5, sheen: 0.3, sheenColor: col(c.light)
    }), 0.7);
    const capsule = (r, h) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, h, 4, 8), legMat); m.userData.len = h + 2 * r; m.castShadow = true; return m; };
    this.legs = [];
    for (const [s, side, off, toes] of [[0.3, 1, 0, 4], [0.3, -1, Math.PI, 4], [0.57, 1, Math.PI, 5], [0.57, -1, 0, 5]]) {
      const leg = { s, side, off, upper: capsule(0.03, 0.045), lower: capsule(0.025, 0.04), toes: [] };
      for (let k = 0; k < toes; k++) leg.toes.push(capsule(0.011, 0.02));
      this.group.add(leg.upper, leg.lower, ...leg.toes);
      this.legs.push(leg);
    }
    this.floorBlend = 1;
    this.minFoot = -0.2;
    this.smile = 1;                                // 1 웃음, 음수면 입꼬리가 내려간다
  }

  paintSkin() {
    const c = this.c;
    const light = col(c.light), dark = col(c.dark), belly = col(c.belly), gill = col(c.gill);
    const spot = c.spot ? colA(c.spot) : null;
    this.loft.paint((s, th) => {
      const up = Math.sin(th);
      const out = belly.clone().lerp(light, smooth(-0.95, -0.15, up)).lerp(dark, smooth(0.1, 1, up) * 0.55);
      out.lerp(gill, 0.12 * smooth(0.12, 0.2, s) * (1 - smooth(0.22, 0.3, s)));      // 아가미 뿌리 쪽은 조금 더 붉게
      out.lerp(light, smooth(0.75, 1, s) * 0.5);                                      // 꼬리 끝은 맑게
      const n = vnoise(s * 26 + 3, th * 2.6 + 7);
      if (spot && n > 0.6) out.lerp(spot, smooth(0.6, 0.72, n) * 0.85);
      else if (!spot && n > 0.82) out.lerp(col('#ffffff'), 0.25);                     // 반짝이는 점
      out.multiplyScalar(0.94 + 0.08 * vnoise(s * 60, th * 9));
      return out;
    });
  }

  profile(fat) {
    const fh = 1 + (fat - 1) * 0.35, fb = fat, ft = 1 + (fat - 1) * 0.3;
    return (s) => {
      const [rz, ry] = keys(AXO_PROFILE, s);
      // 머리는 조금, 몸통은 많이, 꼬리는 조금 통통해진다
      const f = s < 0.22 ? fh : s < 0.3 ? mix(fh, fb, smooth(0.22, 0.3, s)) : s < 0.5 ? fb : mix(fb, ft, smooth(0.5, 0.65, s));
      return [rz * f, ry * f, s < 0.25 ? 0.82 : 0.9];
    };
  }

  update(st) {
    const { ph, move, onFloor, eye, mouth, fat, t } = st;
    this.floorBlend = mix(this.floorBlend, onFloor ? 1 : 0, 0.12);
    this.smile = mix(this.smile, st.sad ? -0.7 : 1, 0.05);
    const fb = this.floorBlend;
    const walk = clamp(move * 1.4, 0, 1) * fb;
    const swimA = (1 - fb) * (0.05 + 0.1 * clamp(move, 0, 1.5));
    const gait = ph * 2.2;
    this.loft.update((s) => {
      // 헤엄: 꼬리로 갈수록 커지는 옆 물결 / 걷기: 몸통이 S 자로 좌우로 흔들림
      const swim = swimA * Math.sin(ph * 1.6 - s * 5.5) * smooth(0.12, 1, s);
      const stride = 0.05 * walk * Math.sin(gait) * Math.sin(Math.PI * (s - 0.1) * 1.4);
      const tailIdle = 0.03 * Math.sin(t * 0.9) * smooth(0.5, 1, s) * fb;
      return { y: 0.012 * Math.sin(t * 1.1) * smooth(0.6, 1, s), z: swim + stride + tailIdle };
    }, this.profile(fat));
    const L = this.loft;

    // 지느러미
    const upd = (sheet, s0, s1, top, hmax) => {
      for (let i = 0; i <= sheet.nu; i++) {
        const u = i / sheet.nu, s = mix(s0, s1, u), k = L.idx(s);
        const h = hmax * Math.pow(Math.sin(Math.PI * clamp(u * 1.08, 0, 1)), 0.6) + (s > 0.95 ? 0.01 : 0);
        for (let j = 0; j <= sheet.nv; j++) {
          const v = j / sheet.nv;
          const off = top ? L.ry[k] * 0.85 + h * v : -(L.ry[k] * 0.8 * L.belly[k] + h * v);
          tmpV.copy(L.P[k]).addScaledVector(L.U[k], off)
            .addScaledVector(L.Sd[k], Math.sin(ph * 1.6 - s * 6 + v) * 0.006 * v);
          if (s >= 0.995) tmpV.addScaledVector(L.T[k], -h * v * 0.4);
          sheet.set(i, j, tmpV);
        }
      }
      sheet.done();
    };
    upd(this.dorsal, 0.34, 1, true, 0.085);
    upd(this.ventral, 0.62, 1, false, 0.06);

    // 아가미
    const flare = clamp(eye - 1, 0, 1);
    const base = [[-0.42, 0.82, 0.42], [-0.7, 0.36, 0.62], [-0.8, -0.06, 0.56]];
    const yoff = [0.05, 0.0, -0.045];
    for (const g of this.gills) {
      const { side, i } = g.userData;
      const k = L.idx(0.2);
      g.position.copy(L.P[k]).addScaledVector(L.U[k], 0.03 + yoff[i]).addScaledVector(L.Sd[k], side * L.rz[k] * 0.82).addScaledVector(L.T[k], -0.01);
      const b = base[i];
      const sway = Math.sin(t * 2.1 + i * 1.3 + (side > 0 ? 0 : 0.8)) * 0.09;
      L.toWorldDir(0.2, b[0] - move * 0.25, b[1] + sway + (i - 1) * 0.4 * flare, side * (b[2] + 0.25 * flare), tmpV);
      tmpV2.copy(L.U[k]).addScaledVector(tmpV, -tmpV.dot(L.U[k])).normalize();
      const z = new THREE.Vector3().crossVectors(tmpV, tmpV2);
      tmpM.makeBasis(tmpV, tmpV2, z);
      g.quaternion.setFromRotationMatrix(tmpM);
      g.scale.setScalar(1 + flare * 0.15);
    }

    // 눈과 입
    const ke = L.idx(0.085);
    for (const [m, sd] of [[this.eyes[0], 1], [this.eyes[1], -1]]) {
      L.surf(0.085, sd > 0 ? 0.55 : Math.PI - 0.55, 0.93, m.position);
      m.scale.setScalar(eye);
    }
    // 웃는 입: 코끝을 지나 양 볼까지 살갗 위에 그린 선, 입꼬리가 올라간다
    const ml = this.mouthLine, a = new THREE.Vector3(), up = new THREE.Vector3();
    for (let i = 0; i <= ml.nu; i++) {
      const w = i / ml.nu * 2 - 1, aw = Math.abs(w);
      const sM = 0.008 + Math.pow(aw, 1.15) * 0.135;
      const th0 = -0.5 + 0.26 * w * w * this.smile;
      const th = w >= 0 ? th0 : Math.PI - th0;
      L.surf(sM, th, 1.025, a);
      up.copy(L.U[L.idx(sM)]).multiplyScalar(0.0055 * (1 - aw * 0.35));
      tmpV.copy(a).add(up); ml.set(i, 0, tmpV);
      tmpV.copy(a).sub(up); ml.set(i, 1, tmpV);
    }
    ml.done();
    L.place(this.mouthPivot, 0.03, 0, 0, 0);
    const mf = (1 + (fat - 1) * 0.35);
    this.mouthPivot.scale.setScalar(mf);
    this.mouthOpen.scale.set(0.6 + mouth * 0.6, mouth * 1.1 + 0.001, 0.4 + mouth * 1.2);
    this.mouthOpen.visible = mouth > 0.05;

    // 다리
    let minY = 1;
    const hip = new THREE.Vector3(), knee = new THREE.Vector3(), foot = new THREE.Vector3(), d = new THREE.Vector3(), tip = new THREE.Vector3();
    for (const leg of this.legs) {
      const k = L.idx(leg.s), sg = leg.side;
      const g = gait + leg.off;
      const swing = Math.sin(g) * 0.6 * walk;
      const lift = Math.max(0, Math.cos(g)) * 0.45 * walk;
      hip.copy(L.P[k]).addScaledVector(L.U[k], -L.ry[k] * 0.4).addScaledVector(L.Sd[k], sg * L.rz[k] * 0.72);
      const wx = Math.sin(swing) * 0.85, wz = Math.cos(swing) * 0.85;
      L.toWorldDir(leg.s, mix(-0.85, wx, fb), mix(-0.15, -0.5 + lift, fb), sg * mix(0.42, wz, fb), d);
      knee.copy(hip).addScaledVector(d, 0.085);
      L.toWorldDir(leg.s, mix(-1, swing * 0.4, fb), mix(-0.05, -1, fb), sg * mix(0.15, 0.3, fb), d);
      foot.copy(knee).addScaledVector(d, 0.075);
      placeSeg(leg.upper, hip, knee);
      placeSeg(leg.lower, knee, foot);
      const n = leg.toes.length;
      for (let q = 0; q < n; q++) {
        const a = mix(0.25, 1.35, n === 1 ? 0.5 : q / (n - 1)) + swing * 0.5;
        L.toWorldDir(leg.s, mix(-1, Math.cos(a), fb), mix(0, -0.12, fb), sg * mix(0.3 + q * 0.12, Math.sin(a), fb), d);
        tip.copy(foot).addScaledVector(d, 0.036);
        placeSeg(leg.toes[q], foot, tip);
        minY = Math.min(minY, tip.y - 0.009);
      }
      minY = Math.min(minY, foot.y - 0.017);
    }
    this.minFoot = minY;
  }
  dispose() { this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
}

/* ---------- 금붕어 ---------- */
const FISH_PROFILE = [
  // s,   폭(rz), 높이(ry)
  [0.00, 0.000, 0.000],
  [0.04, 0.050, 0.070],
  [0.12, 0.090, 0.150],
  [0.25, 0.115, 0.205],
  [0.40, 0.120, 0.225],
  [0.55, 0.102, 0.198],
  [0.70, 0.066, 0.132],
  [0.85, 0.036, 0.074],
  [1.00, 0.020, 0.052]
];

class Goldfish {
  constructor(c) {
    this.kind = 'fish';
    this.group = new THREE.Group();
    this.c = c;
    this.loft = new Loft(48, 28, 0.74, 0.38);
    this.skinMat = withCaustics(new THREE.MeshPhysicalMaterial({
      vertexColors: true, roughness: 0.3, metalness: 0.15, clearcoat: 0.8, clearcoatRoughness: 0.15,
      iridescence: 0.35, iridescenceIOR: 1.6, sheen: 0.3, sheenColor: col(c.light)
    }), 0.8);
    this.body = new THREE.Mesh(this.loft.geo, this.skinMat);
    this.body.castShadow = true; this.body.frustumCulled = false;
    this.group.add(this.body);
    this.paintSkin();

    const fm = finMaterial();
    const finC = col(c.fin), finD = col(c.dark).lerp(col(c.fin), 0.6);
    this.caudal = new Sheet(14, 26, fm);
    this.caudal.paint((u, v) => [finD.clone().lerp(finC, u), mix(0.85, 0.3, u) * (0.6 + 0.4 * Math.abs(Math.sin(v * 40)))]);
    this.dorsalF = new Sheet(14, 6, fm);
    this.dorsalF.paint((u, v) => [finD.clone().lerp(finC, v), mix(0.85, 0.35, v) * (0.6 + 0.4 * Math.abs(Math.sin(u * 30)))]);
    this.anal = new Sheet(8, 4, fm);
    this.anal.paint((u, v) => [finD.clone().lerp(finC, v), mix(0.8, 0.3, v)]);
    this.pects = [new Sheet(6, 5, fm), new Sheet(6, 5, fm), new Sheet(5, 4, fm), new Sheet(5, 4, fm)];
    for (const p of this.pects) p.paint((u, v) => [finC.clone(), mix(0.75, 0.3, u)]);
    this.group.add(this.caudal.mesh, this.dorsalF.mesh, this.anal.mesh, ...this.pects.map(p => p.mesh));

    // 눈: 금빛 홍채 + 검은 동공 + 반짝이는 각막
    const iris = new THREE.MeshPhysicalMaterial({ color: 0xa8742a, metalness: 0.35, roughness: 0.3 });
    const pupil = new THREE.MeshPhysicalMaterial({ color: 0x050505, roughness: 0.05, clearcoat: 1 });
    this.eyes = [];
    for (const sd of [1, -1]) {
      const g = new THREE.Group();
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.046, 20, 14), iris);
      const pp = new THREE.Mesh(new THREE.SphereGeometry(0.034, 16, 12), pupil);
      pp.position.z = sd * 0.024; pp.scale.set(1, 1, 0.6);
      g.add(ball, pp); g.userData.sd = sd; g.userData.pupil = pp;
      this.eyes.push(g); this.group.add(g);
    }
    // 입
    this.mouth = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.009, 8, 16), new THREE.MeshStandardMaterial({ color: col(c.dark).multiplyScalar(0.7), roughness: 0.5 }));
    this.mouthHole = new THREE.Mesh(new THREE.CircleGeometry(0.02, 16), new THREE.MeshBasicMaterial({ color: 0x1a0805 }));
    this.mouthPivot = new THREE.Group();
    this.mouthPivot.add(this.mouth, this.mouthHole);
    this.mouth.rotation.y = Math.PI / 2; this.mouthHole.rotation.y = Math.PI / 2; this.mouthHole.position.x = 0.002;
    this.group.add(this.mouthPivot);
  }
  paintSkin() {
    const c = this.c, light = col(c.light), dark = col(c.dark), belly = col(c.belly);
    this.loft.paint((s, th) => {
      const up = Math.sin(th);
      const out = belly.clone().lerp(light, smooth(-0.95, -0.35, up)).lerp(dark, 0.35 + smooth(-0.4, 0.9, up) * 0.55);
      if (s > 0.2 && s < 0.25 && up > -0.5) out.multiplyScalar(0.86);               // 아가미 뚜껑 선
      if (c.spot) {                                                                  // 하양: 머리에 붉은 혹
        const k = smooth(0.18, 0.05, s) * smooth(0.2, 0.7, up);
        out.lerp(col(c.spot), k);
      }
      const sc = Math.abs(Math.sin(s * 70 + Math.cos(th) * 3) * Math.sin(th * 9));   // 비늘 결
      out.multiplyScalar(0.93 + 0.09 * sc);
      return out;
    });
  }
  profile(fat) {
    return (s) => {
      const [rz, ry] = keys(FISH_PROFILE, s);
      const f = 1 + (fat - 1) * (s < 0.15 ? 0.3 : s < 0.75 ? 1 : 0.4);
      return [rz * f, ry * f, 0.95];
    };
  }
  update(st) {
    const { ph, move, eye, mouth, fat, t } = st;
    const A = 0.03 + 0.07 * clamp(move, 0, 1.6);
    this.loft.update((s) => ({ y: 0, z: A * Math.sin(ph - s * 4.2) * smooth(0.2, 1, s) * s }), this.profile(fat));
    const L = this.loft, n = L.nS;
    const e = L.P[n], T = L.T[n], U = L.U[n], Sd = L.Sd[n];

    // 꼬리지느러미: 가운데가 파인 두 갈래, 하늘하늘
    const cd = this.caudal;
    for (let i = 0; i <= cd.nu; i++) {
      const u = i / cd.nu;
      for (let j = 0; j <= cd.nv; j++) {
        const v = j / cd.nv * 2 - 1;
        const fork = 1 - 0.38 * Math.exp(-v * v * 7);
        const len = 0.44 * u * fork;
        const spread = v * (0.05 + u * 0.3);
        const flut = Math.sin(ph * 1.1 - u * 3.5 + v * 1.5) * 0.09 * u * u + Math.sin(t * 1.7 + v * 3) * 0.015 * u;
        tmpV.copy(e).addScaledVector(T, -len).addScaledVector(U, spread - u * u * 0.04).addScaledVector(Sd, flut);
        cd.set(i, j, tmpV);
      }
    }
    cd.done();
    // 등지느러미
    const df = this.dorsalF;
    for (let i = 0; i <= df.nu; i++) {
      const u = i / df.nu, s = mix(0.28, 0.66, u), k = L.idx(s);
      const h = 0.19 * Math.pow(Math.sin(Math.PI * clamp(u * 0.85 + 0.12, 0, 1)), 0.7) * (1 - u * 0.3);
      for (let j = 0; j <= df.nv; j++) {
        const v = j / df.nv;
        tmpV.copy(L.P[k]).addScaledVector(L.U[k], L.ry[k] * 0.95 + h * v).addScaledVector(L.T[k], -h * v * 0.45)
          .addScaledVector(L.Sd[k], Math.sin(t * 2.3 - u * 3) * 0.012 * v);
        df.set(i, j, tmpV);
      }
    }
    df.done();
    // 뒷지느러미
    const af = this.anal;
    for (let i = 0; i <= af.nu; i++) {
      const u = i / af.nu, s = mix(0.66, 0.84, u), k = L.idx(s), h = 0.08 * Math.sin(Math.PI * u);
      for (let j = 0; j <= af.nv; j++) {
        const v = j / af.nv;
        tmpV.copy(L.P[k]).addScaledVector(L.U[k], -(L.ry[k] * 0.9 + h * v)).addScaledVector(L.T[k], -h * v * 0.5)
          .addScaledVector(L.Sd[k], Math.sin(ph - u * 2) * 0.01 * v);
        af.set(i, j, tmpV);
      }
    }
    af.done();
    // 가슴·배 지느러미 (부채꼴, 파닥파닥)
    const fan = (sheet, s, sg, up, size, flap) => {
      const k = L.idx(s);
      const root = new THREE.Vector3().copy(L.P[k]).addScaledVector(L.U[k], up * L.ry[k]).addScaledVector(L.Sd[k], sg * L.rz[k] * 0.85);
      for (let i = 0; i <= sheet.nu; i++) {
        const u = i / sheet.nu;
        for (let j = 0; j <= sheet.nv; j++) {
          const v = j / sheet.nv - 0.5;
          const a = v * 1.1 - 0.5;
          L.toWorldDir(s, -Math.cos(a) * 0.9, -0.35 + Math.sin(a) * 0.6, sg * (0.35 + flap), tmpV2);
          tmpV.copy(root).addScaledVector(tmpV2, size * u * (1 - Math.abs(v) * 0.35));
          sheet.set(i, j, tmpV);
        }
      }
      sheet.done();
    };
    const flap = Math.sin(t * 5 + ph * 0.3) * 0.35;
    fan(this.pects[0], 0.24, 1, -0.45, 0.12, flap);
    fan(this.pects[1], 0.24, -1, -0.45, 0.12, -flap);
    fan(this.pects[2], 0.5, 1, -0.85, 0.08, flap * 0.5);
    fan(this.pects[3], 0.5, -1, -0.85, 0.08, -flap * 0.5);

    // 눈과 입
    const ke = L.idx(0.14);
    for (const g of this.eyes) {
      const sd = g.userData.sd;
      g.position.copy(L.P[ke]).addScaledVector(L.U[ke], L.ry[ke] * 0.28).addScaledVector(L.Sd[ke], sd * L.rz[ke] * 0.82);
      g.quaternion.setFromRotationMatrix(tmpM.makeBasis(L.T[ke], L.U[ke], L.Sd[ke]));
      g.scale.setScalar(eye);
      g.userData.pupil.scale.set(eye > 1.2 ? 0.6 : 1, eye > 1.2 ? 0.6 : 1, 0.55);
    }
    L.place(this.mouthPivot, 0.012, 0.0, -0.01, 0);
    this.mouthPivot.scale.setScalar(0.8 + mouth * 0.8);
  }
  dispose() { this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
}

/* ---------- 장면 ---------- */
let renderer, scene, camera, sun;
let creature = null, creatureKey = '';
let lastW = -1, lastH = -1, lastPlants = null;
let gravel, sand, surface, airstone;
let pelletMesh, bubbleMesh, rays = [];
const blades = [];
let cz = 0, zT = 0, lastTx = null, lastFrame = 0;
const plantMats = [];

try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  R3D.error = String(e && e.message || e);
}
if (renderer) {
  try { init(); R3D.ok = true; } catch (e) { R3D.error = String(e && e.message || e); console.error(e); }
}

function init() {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const el = renderer.domElement;
  el.id = 'tank3d';
  el.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;display:none;';
  document.body.insertBefore(el, document.getElementById('tank'));

  scene = new THREE.Scene();
  // 물속 배경: 위는 맑은 청록, 아래로 갈수록 깊은 색
  const bg = document.createElement('canvas'); bg.width = 2; bg.height = 256;
  const bx = bg.getContext('2d'), gr = bx.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#0f4456'); gr.addColorStop(0.45, '#08283a'); gr.addColorStop(1, '#03111a');
  bx.fillStyle = gr; bx.fillRect(0, 0, 2, 256);
  const bgTex = new THREE.CanvasTexture(bg); bgTex.colorSpace = THREE.SRGBColorSpace;
  scene.background = bgTex;
  scene.fog = new THREE.Fog(0x061f2c, 18, 34);
  const pm = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pm.fromScene(room, 0.04).texture;
  scene.environmentIntensity = 0.45;
  room.dispose(); pm.dispose();

  camera = new THREE.PerspectiveCamera(32, 1, 0.1, 80);

  scene.add(new THREE.HemisphereLight(0x9ad8ff, 0x1a1408, 0.9));
  sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight(0x6fb6ff, 0.5);
  fill.position.set(-4, 2, 6);
  scene.add(fill);

  // 자갈 바닥
  const stone = new THREE.IcosahedronGeometry(1, 2);
  const sp = stone.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i);
    const f = 1 + (vnoise(x * 2.1 + 5, y * 2.1 + z * 1.3) - 0.5) * 0.35;
    sp.setXYZ(i, x * f, y * f, z * f);
  }
  stone.computeVertexNormals();
  gravel = new THREE.InstancedMesh(stone, withCaustics(new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.02 }), 1.4), 420);
  gravel.receiveShadow = true; gravel.castShadow = true;
  scene.add(gravel);
  sand = new THREE.Mesh(new THREE.PlaneGeometry(60, 20),
    withCaustics(new THREE.MeshStandardMaterial({ color: 0x3b3328, roughness: 1 }), 1.6));
  sand.rotation.x = -Math.PI / 2; sand.receiveShadow = true;
  scene.add(sand);

  // 기포기 돌
  airstone = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.16, 20),
    withCaustics(new THREE.MeshStandardMaterial({ color: 0x55606a, roughness: 0.95 }), 1));
  airstone.castShadow = true; airstone.receiveShadow = true;
  scene.add(airstone);

  // 먹이
  pelletMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2),
    withCaustics(new THREE.MeshStandardMaterial({ color: 0xa8662e, roughness: 0.72 }), 1), 80);
  pelletMesh.castShadow = true; pelletMesh.count = 0;
  scene.add(pelletMesh);

  // 기포: 가장자리만 빛나는 투명한 공
  const bubbleMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 p = vec4(position, 1.0); vec3 n = normal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
        #endif
        vec4 mv = modelViewMatrix * p;
        vN = normalize(normalMatrix * n); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec3 vN; varying vec3 vV;
      void main() {
        float f = 1.0 - max(dot(vN, vV), 0.0);
        float rim = pow(f, 2.2);
        vec3 Ld = normalize(vec3(-0.35, 0.85, 0.45));
        float spec = pow(max(dot(vN, normalize(Ld + vV)), 0.0), 70.0);
        vec3 c = vec3(0.7, 0.88, 1.0) * rim * 0.85 + vec3(1.0) * spec * 1.4;
        gl_FragColor = vec4(c, 1.0);
      }`
  });
  bubbleMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 18, 12), bubbleMat, 140);
  bubbleMesh.count = 0; bubbleMesh.frustumCulled = false;
  scene.add(bubbleMesh);

  // 수면: 아래에서 올려다본 물결
  const sg = new THREE.PlaneGeometry(1, 1, 48, 14);
  surface = new THREE.Mesh(sg, new THREE.MeshPhysicalMaterial({
    color: 0x5fb2d8, transparent: true, opacity: 0.22, roughness: 0.12, metalness: 0.05,
    side: THREE.DoubleSide, depthWrite: false
  }));
  surface.frustumCulled = false;
  surface.userData.base = Float32Array.from(sg.attributes.position.array);
  scene.add(surface);

  // 위에서 내려오는 빛줄기
  const rayMat = (seed) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uT: causticTime, uSeed: { value: seed } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec2 vUv; uniform float uT; uniform float uSeed;
      void main(){
        float edge = smoothstep(0.0, 0.35, vUv.x) * smoothstep(1.0, 0.65, vUv.x);
        float a = edge * pow(vUv.y, 1.6) * (0.55 + 0.45 * sin(uT * 0.7 + uSeed * 6.0 + vUv.x * 3.0));
        gl_FragColor = vec4(vec3(0.55, 0.8, 1.0) * a * 0.09, 1.0);
      }`
  });
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), rayMat(i * 0.37));
    m.userData.seed = i;
    rays.push(m); scene.add(m);
  }

  R3D.render = render;
}

/* 화면 px ↔ 월드 단위 */
const U = () => H / WORLD_H;
const wx = (x) => (x - W / 2) / U();
const wy = (y) => (H / 2 - y) / U();

function resize() {
  lastW = W; lastH = H;
  renderer.setSize(Math.max(1, Math.round(W)), Math.max(1, Math.round(H)));
  camera.aspect = W / H;
  const D = (WORLD_H / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.set(0, 0, D);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();

  const Ww = W / U(), Yf = wy(floorY), Ys = wy(surfY);
  sand.position.set(0, Yf - 0.16, -4);
  sun.position.set(1.6, Ys + 7, 5);
  sun.target.position.set(0, Yf, -0.5);
  const sc = sun.shadow.camera;
  sc.left = -(Ww / 2 + 3); sc.right = Ww / 2 + 3; sc.top = 8; sc.bottom = -8; sc.near = 0.5; sc.far = 30;
  sc.updateProjectionMatrix();

  // 자갈: 앞은 작게, 뒤로 갈수록 넓게
  const cols = ['#4a4f55', '#5c5a52', '#3f4a4f', '#6a6256', '#545b60', '#3b3f46', '#7a7266'].map(col);
  let n = 0;
  const half = Ww / 2 * 1.35 + 0.6;
  for (let i = 0; i < gravel.count; i++) {
    const z = rnd(-6, 2.2), x = rnd(-half, half) * (1 + Math.max(0, -z) * 0.08);
    const r = rnd(0.09, 0.26) * (z < -3 ? 1.3 : 1);
    tmpS.set(r * rnd(0.9, 1.4), r * rnd(0.45, 0.7), r * rnd(0.9, 1.3));
    tmpQ.setFromEuler(new THREE.Euler(rnd(-0.3, 0.3), rnd(0, 6.28), rnd(-0.3, 0.3)));
    tmpV.set(x, Yf - 0.1 + rnd(-0.04, 0.05), z);
    tmpM.compose(tmpV, tmpQ, tmpS);
    gravel.setMatrixAt(n, tmpM);
    gravel.setColorAt(n, cols[n % cols.length].clone().multiplyScalar(rnd(0.75, 1.15)));
    n++;
  }
  tmpS.set(1, 1, 1);
  gravel.instanceMatrix.needsUpdate = true;
  if (gravel.instanceColor) gravel.instanceColor.needsUpdate = true;
  airstone.position.set(wx(W * 0.66), Yf + 0.02, -1.2);

  for (let i = 0; i < rays.length; i++) {
    const r = rays[i];
    r.scale.set(rnd(0.6, 1.4), Ys - Yf + 1, 1);
    r.position.set(mix(-Ww * 0.4, Ww * 0.4, (i + 0.5) / rays.length) + rnd(-0.3, 0.3), (Ys + Yf) / 2, rnd(-3, -0.5));
    r.rotation.z = rnd(-0.25, -0.1);
  }
  lastPlants = null;
}

function buildPlants() {
  for (const b of blades) { scene.remove(b.mesh); b.mesh.geometry.dispose(); }
  blades.length = 0;
  lastPlants = plants;
  const segs = 18;
  for (const p of plants) {
    const n = p.front ? 2 : 3;
    for (let k = 0; k < n; k++) {
      const g = new THREE.BufferGeometry();
      const pos = new Float32Array((segs + 1) * 2 * 3), cl = new Float32Array((segs + 1) * 2 * 3);
      const c1 = col(p.c1), c2 = col(p.c2);
      for (let i = 0; i <= segs; i++) {
        const c = c1.clone().lerp(c2, i / segs);
        for (let s = 0; s < 2; s++) { const q = (i * 2 + s) * 3; cl[q] = c.r; cl[q + 1] = c.g; cl[q + 2] = c.b; }
      }
      const idx = [];
      for (let i = 0; i < segs; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('color', new THREE.BufferAttribute(cl, 3));
      g.setIndex(idx);
      if (!plantMats.length) plantMats.push(withCaustics(new THREE.MeshStandardMaterial({
        vertexColors: true, side: THREE.DoubleSide, roughness: 0.55, emissive: 0x0a3a1a, emissiveIntensity: 0.35
      }), 1.1));
      const mesh = new THREE.Mesh(g, plantMats[0]);
      mesh.frustumCulled = false; mesh.receiveShadow = true;
      scene.add(mesh);
      blades.push({
        mesh, p, segs, k,
        len: [1, 0.78, 0.62][k], z: (p.front ? 0.9 : -1.6) + k * 0.45 + rnd(-0.2, 0.2),
        dx: rnd(-0.25, 0.25), yaw: rnd(-1.2, 1.2), twist: rnd(-0.8, 0.8), seed: p.seed + k * 2.3
      });
    }
  }
}

function updatePlants() {
  const u = U(), Yf = wy(floorY);
  const fx = wx(fish.x), fy = wy(fish.y);
  for (const b of blades) {
    const p = b.p, pos = b.mesh.geometry.attributes.position.array;
    const total = p.len / u * b.len, seg = total / b.segs, wdt = p.w / u * 1.15;
    let x = wx(p.x) + b.dx, y = Yf - 0.08, z = b.z;
    const near = Math.hypot(fx - x, (fy - (Yf + total / 2)) / 2);
    const push = near < 1.6 ? clamp(fish.vx / (L * 2), -0.4, 0.4) * (1 - near / 1.6) : 0;
    for (let i = 0; i <= b.segs; i++) {
      const t = i / b.segs;
      if (i > 0) {
        const sway = Math.sin(time * 1.1 + i * 0.55 + b.seed) * 0.16 * t + push * t;
        const ang = tiltSm * Math.min(1, t * 2.5) + sway;
        x += Math.sin(ang) * seg; y += Math.cos(ang) * seg;
        z += Math.sin(time * 0.8 + i * 0.4 + b.seed) * 0.012 * t;
      }
      const w = wdt * (1 - t * 0.8) * (0.85 + 0.15 * Math.sin(i * 1.3 + b.seed)) / 2;
      const yaw = b.yaw + b.twist * t + Math.sin(time * 0.6 + b.seed) * 0.15 * t;
      const cx = Math.cos(yaw) * w, cz2 = Math.sin(yaw) * w;
      const q = i * 6;
      pos[q] = x - cx; pos[q + 1] = y; pos[q + 2] = z - cz2;
      pos[q + 3] = x + cx; pos[q + 4] = y; pos[q + 5] = z + cz2;
    }
    b.mesh.geometry.attributes.position.needsUpdate = true;
    b.mesh.geometry.computeVertexNormals();
  }
}

function ensureCreature() {
  const pet = isAxo() ? 'axo' : 'fish';
  const key = pet + ':' + (pet === 'axo' ? S.set.axoColor : S.set.color);
  if (key === creatureKey) return;
  if (creature) { scene.remove(creature.group); creature.dispose(); }
  creature = pet === 'axo' ? new Axolotl(AXO_COLORS[S.set.axoColor] || AXO_COLORS.pink) : new Goldfish(COLORS[S.set.color] || COLORS.gold);
  creature.group.rotation.order = 'YZX';
  scene.add(creature.group);
  creatureKey = key;
}

function updateCreature(dt) {
  const u = U(), Lw = L / u;
  const base = baseSpeed() + 1;
  const spd = Math.hypot(fish.vx, fish.vy);
  const st = {
    ph: fish.phase, move: spd / base, onFloor: !!fish.onFloor, eye: fish.eye, mouth: fish.mouth,
    fat: fatness(), t: time, sad: S.fullness < HUNGRY
  };
  creature.update(st);

  // 깊이(z): 돌아다닐 때는 앞뒤로도 천천히, 먹이를 쫓을 때는 먹이 깊이로
  if (fish.tx !== lastTx) { lastTx = fish.tx; zT = rnd(-1.5, 0.6); }
  let chase = false;
  if (pellets.length && fish.startle <= 0) {
    let best = null, bd = 1e9;
    for (const p of pellets) { const d = Math.hypot(p.x - fish.x, p.y - fish.y); if (d < bd) { bd = d; best = p; } }
    if (best && best.z3 != null) { zT = best.z3; chase = true; }
  }
  cz += (zT - cz) * Math.min(1, dt * (chase ? 2.2 : 0.35));

  const g = creature.group;
  g.scale.setScalar(Lw);
  let y = wy(fish.y);
  if (creature.kind === 'axo') {
    const rest = wy(floorY) - 0.02 - creature.minFoot * Lw;   // 발이 자갈 위에 닿게
    if (fish.onFloor || y < rest) y = mix(y, rest, fish.onFloor ? 1 : 0.5);
    y = Math.max(y, rest);
  }
  g.position.set(wx(fish.x), y, cz);
  const face = clamp(fish.face, -1, 1);
  g.rotation.y = -(1 - face) / 2 * Math.PI;              // 돌 때는 화면 쪽으로 몸을 돌린다
  const pitch = fish.onFloor ? 0 : -clamp(fish.vy / (base * 2), -0.5, 0.5) * 0.6;
  g.rotation.z = mix(g.rotation.z, pitch, 0.15);
}

function updatePellets() {
  const u = U();
  let n = 0;
  for (const p of pellets) {
    if (p.z3 == null) p.z3 = rnd(-0.8, 0.5);
    if (n >= pelletMesh.instanceMatrix.count) break;
    const r = p.r / u * 1.15 * Math.max(0.05, p.alpha);
    tmpV.set(wx(p.x), wy(p.y), p.z3);
    tmpS.set(r, r * 0.8, r);
    tmpQ.setFromAxisAngle(Y, p.ph || 0);
    tmpM.compose(tmpV, tmpQ, tmpS);
    pelletMesh.setMatrixAt(n++, tmpM);
  }
  tmpS.set(1, 1, 1);
  pelletMesh.count = n;
  pelletMesh.instanceMatrix.needsUpdate = true;
}

function updateBubbles() {
  const u = U();
  const m = mouthPos();
  let n = 0;
  for (const q of bubbles) {
    if (q.z3 == null) q.z3 = Math.hypot(q.x - m.x, q.y - m.y) < L * 0.6 ? cz + rnd(-0.05, 0.05) : -1.2 + rnd(-0.08, 0.08);
    if (n >= 140) break;
    const r = q.r / u * 1.1;
    tmpV.set(wx(q.x), wy(q.y), q.z3);
    tmpS.set(r * (1 + Math.sin(q.ph) * 0.08), r * (1 - Math.sin(q.ph) * 0.08), r);
    tmpM.compose(tmpV, tmpQ.identity(), tmpS);
    bubbleMesh.setMatrixAt(n++, tmpM);
  }
  tmpS.set(1, 1, 1);
  bubbleMesh.count = n;
  bubbleMesh.instanceMatrix.needsUpdate = true;
}

function updateSurface() {
  const Ww = W / U(), Ys = wy(surfY);
  const width = Ww * 2.2 + 6, depth = 6;
  const pos = surface.geometry.attributes.position, base = surface.userData.base;
  for (let i = 0; i < pos.count; i++) {
    const bx = base[i * 3] * width, by = base[i * 3 + 1];
    const z = -by * depth - 1.5;         // 평면의 y 를 깊이로 쓴다
    const h = Math.sin(bx * 2.1 + time * 1.8) * 0.035 + Math.sin(z * 1.7 - time * 1.3 + bx) * 0.03;
    pos.setXYZ(i, bx, h, z);
  }
  pos.needsUpdate = true;
  surface.geometry.computeVertexNormals();
  surface.position.set(0, Ys, 0);
  surface.rotation.z = -slosh;
}

function render() {
  const now = performance.now();
  const dt = Math.min(0.05, lastFrame ? (now - lastFrame) / 1000 : 0.016);
  lastFrame = now;
  const el = renderer.domElement;
  el.style.display = 'block';
  if (W !== lastW || H !== lastH) resize();
  el.style.left = zone.x + 'px'; el.style.top = zone.y + 'px';
  el.style.width = W + 'px'; el.style.height = H + 'px';
  el.style.transform = (S.set.mirror ? 'scaleX(-1) ' : '') + (S.set.rot180 ? 'rotate(180deg)' : '');
  if (plants !== lastPlants) buildPlants();
  ensureCreature();
  causticTime.value = time;

  updateCreature(dt);
  updatePlants();
  updatePellets();
  updateBubbles();
  updateSurface();
  for (const r of rays) r.position.x += Math.sin(time * 0.3 + r.userData.seed) * 0.0015;

  renderer.render(scene, camera);
}
R3D.hide = () => { if (renderer) renderer.domElement.style.display = 'none'; };
