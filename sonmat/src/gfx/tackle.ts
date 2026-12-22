// 1인칭 손 · 로드(휨) · 릴 · 원줄 · 채비 · 뜰채 · 계측자
import * as THREE from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { loadHand } from './hands';
import { fabricTex, corkTex, evaTex, knurlTex, lineSpoolTex, bakeStatic } from './details';

const S = (c: string, r = .5, m = 0, x: any = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...x });
export const PE_COLORS = ['#ff6d1f', '#2f7bff', '#2fd36a', '#ff2f6d', '#ffd23a'];

function glovedHand(side: number, grip = .8): THREE.Group {
  const g = new THREE.Group();
  // v76: 레퍼런스처럼 맨손 + 남색 소매
  const glove = new THREE.MeshPhysicalMaterial({ color: '#c98f6c', roughness: .55, sheen: .5, sheenColor: new THREE.Color('#ffb592'), sheenRoughness: .6 }), skin = glove, cuff = S('#ffffff', .9, 0, { color: '#26303d', map: fabricTex('#a8a8a8', 'cuff') });
  const pad = S('#1b1d21', .7);
  const palm = new THREE.Mesh(new THREE.SphereGeometry(.05, 16, 12), glove); palm.scale.set(.92, .38, 1.05); palm.position.z = -.022; g.add(palm);
  const grip2 = new THREE.Mesh(new THREE.SphereGeometry(.03, 10, 8), pad); grip2.scale.set(1.2, .25, 1); grip2.position.set(0, -.016, -.03); g.add(grip2);
  for (let i = 0; i < 4; i++) {
    const cut = i < 2; // 검지·중지 끝 노출
    const f = new THREE.Group(); f.position.set(-.03 + i * .02, .002, -.068); g.add(f);
    const L1 = [.026, .03, .028, .022][i], L2 = [.02, .023, .021, .017][i];
    const a = new THREE.Mesh(new THREE.CapsuleGeometry(.0092, L1, 4, 8), glove); a.rotation.x = Math.PI / 2; a.position.z = -L1 / 2 - .004; f.add(a);
    const kn = new THREE.Mesh(new THREE.SphereGeometry(.0098, 8, 6), glove); kn.position.z = -.002; f.add(kn);
    const j = new THREE.Group(); j.position.z = -L1 - .008; f.add(j); f.rotation.x = -grip * 1.05 - i * .04;
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(.0086, L2, 4, 8), cut ? skin : glove); b.rotation.x = Math.PI / 2; b.position.z = -L2 / 2 - .003; j.add(b); j.rotation.x = -grip * 1.25;
    if (cut) { const hem = new THREE.Mesh(new THREE.TorusGeometry(.0092, .0022, 4, 10), glove); hem.position.z = -.001; j.add(hem); const nail = new THREE.Mesh(new THREE.SphereGeometry(.005, 6, 4), S('#f0c8b8', .3)); nail.scale.set(1, .4, 1.3); nail.position.set(0, .007, -L2 - .002); j.add(nail); }
  }
  const th = new THREE.Group(); th.position.set(.044 * side, -.004, -.012); g.add(th);
  const tm = new THREE.Mesh(new THREE.CapsuleGeometry(.0105, .03, 4, 8), glove); tm.rotation.set(Math.PI / 2, 0, 0); tm.position.z = -.02; th.add(tm);
  const tt = new THREE.Mesh(new THREE.CapsuleGeometry(.0098, .016, 4, 8), skin); tt.rotation.set(Math.PI / 2, 0, 0); tt.position.z = -.046; th.add(tt);
  th.rotation.set(-.5, side * .7, 0);
  const c = new THREE.Mesh(new THREE.CylinderGeometry(.034, .037, .034, 16), cuff); c.rotation.x = Math.PI / 2; c.position.z = .042; c.scale.x = 1.12; g.add(c);
  const strap = new THREE.Mesh(new THREE.BoxGeometry(.03, .012, .03), S('#1b1d21', .8)); strap.position.set(.02 * side, .036, .042); g.add(strap);
  const wr = new THREE.Object3D(); wr.position.z = .06; g.add(wr); g.userData.wrist = wr;
  bakeStatic(g);
  return g;
}


// ── CC BY 모델(낚싯대: Ergin ERYILDIR, 스피닝릴: SiBeRiEIIIkA)을 1인칭 손에 쥐여 준다. 못 불러오면 기존 그림 모델 그대로 ──
const GLB = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder as any);
// 낚싯대 원본 좌표: 손잡이→끝 방향 U, 릴이 달린 쪽 +Z. 게임 로드 좌표(+Y=끝, 릴은 -Z 아래쪽)로 옮기는 회전
const R_U = new THREE.Vector3(-.768, .640, 0).normalize(), R_E2 = new THREE.Vector3(-.640, -.768, 0), R_E3 = new THREE.Vector3(0, 0, 1);
// 2026-12-21: 원본 릴은 E2 쪽에 달려 있어 화면 오른쪽으로 튀어나왔다 → 대 축으로 90° 돌려 릴이 대 아래(-Z)로 매달리게
const R_Q: THREE.Quaternion = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().set(-R_E3.x, -R_E3.y, -R_E3.z, 0, R_U.x, R_U.y, R_U.z, 0, -R_E2.x, -R_E2.y, -R_E2.z, 0, 0, 0, 0, 1));
// v77: 비틀기 제거 — 릴이 대 바로 아래에 매달린다
const R_QI = R_Q.clone().invert();
/* 손 자세: 손 로컬 x(손가락 늘어선 방향)=쥔 축, y=손등 쪽, z=손가락 반대 방향 */
const basis = (z: THREE.Vector3, up: THREE.Vector3, alongX: boolean) => { const Z = z.clone().normalize(); const u = up.clone().addScaledVector(Z, -up.dot(Z)).normalize(); const Xv = alongX ? u : u.clone().cross(Z); const Yv = alongX ? Z.clone().cross(u) : u; return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(Xv, Yv, Z)); };
/* 오른손: 손바닥이 대 뒤, 네 손가락이 앞으로 감겨 보이고 검지·엄지가 대 끝 쪽. z=손목 방향 */
const HQ_R = basis(new THREE.Vector3(.72, -.45, .5), new THREE.Vector3(0, -1, 0), true);
/* 왼손: 릴 아래 몸 쪽에서 올라와 노브를 집는다(손등이 보임). z=손목 방향, 둘째 값=손등 */
const HQ_L = basis(new THREE.Vector3(.6, -.7, .4), new THREE.Vector3(-1, -.2, .5), false);
const ROD_ROLL = .9; const RLN = 26; // 대 위 줄 점 수
const HAND_Y = .17, BEND_Y = .6, SEAT_SHIFT = .36; // 대를 뒤로 밀어 대 모델의 릴 시트가 손 위치에 오게
const SPOOL = new THREE.Vector3(0, .83, -.36), SEAT_Y = .5, KNOB_HUB = new THREE.Vector3(-.235, .35, -.37); // 대 모델 내장 릴 (대 로컬)
const R_A = new THREE.Vector3(1.274, .261, 0); const R_SA = R_A.dot(R_U); // 대 중심선 위의 기준점(Bone001)
const R_LEN = 7.757; // 원본에서 손잡이 끝 ~ 대 끝 길이
interface GlbRod { g: THREE.Group; bones: THREE.Bone[]; restQ: THREE.Quaternion[]; restDir: THREE.Vector3[]; restY: number[]; tmp: THREE.Quaternion }

export class Tackle {
  root = new THREE.Group();        // 몸 기준 (카메라 근처)
  rodRoot = new THREE.Group();     // 릴시트 위치, +Y = 로드 방향
  segs: THREE.Mesh[] = []; guides: THREE.Object3D[] = []; pts: THREE.Vector3[] = []; lcd: { c: HTMLCanvasElement; t: THREE.CanvasTexture; v: string } | null = null;
  N = 16; rodLen = 1.9;
  reel = new THREE.Group(); handle = new THREE.Group(); spool!: THREE.Mesh;
  handL!: THREE.Group; handR!: THREE.Group; gripL = new THREE.Vector3(0, .063, .0135); gripR = new THREE.Vector3(0, -.02, -.04); bend = [0, 0]; /* 손목 꺾임 각도(도) 디버그 */
  line: Line2; lineGeo: LineGeometry; lineMat: LineMaterial; NL = 40; rodLine!: Line2; rodLineGeo!: LineGeometry;
  reelFix_tip: THREE.Vector3 | null = null;
  reelFix: { crankP: THREE.Group; hub: THREE.Vector3; knob: THREE.Vector3; spool: THREE.Vector3 } | null = null;
  // v77: 대 모델에 붙은 릴이 실물보다 2배 이상 커서 → 대 발 위치 기준으로 줄이고, 손잡이는 따로 돌 수 있게 분리
  fixGlbReel() {
    const r = this.glbRod!; this.noThick = true; this.poseGlbRod(); this.noThick = false; if (this.rodThick) this.rodThick.scale.set(1, 1, 1); r.g.updateMatrixWorld(true); this.rodRoot.updateMatrixWorld(true);
    const find = (re: RegExp) => { let n: THREE.Object3D | null = null; r.g.traverse(o => { if (!n && re.test(o.name) && !(o as any).isMesh) n = o; }); return n as THREE.Object3D | null; };
    const body = [find(/^Object001$/), find(/^Rod02$/), find(/^Object002$/)].filter(Boolean) as THREE.Object3D[]; const handle = find(/^rod03$/);
    const grp = new THREE.Group(); grp.position.set(0, SEAT_Y - .02, -.05); this.rodRoot.add(grp); grp.updateMatrixWorld(true); grp.userData.dynamic = true;
    for (const n of body) grp.attach(n); if (handle) grp.attach(handle);
    grp.scale.setScalar(.45); grp.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(this.rodRoot.matrixWorld).invert(); const pts = (o: THREE.Object3D | null) => { const out: THREE.Vector3[] = []; o?.traverse(m => { const g = (m as any).geometry; if (!(m as any).isMesh || !g) return; const P = g.attributes.position; for (let i = 0; i < P.count; i += 2) out.push(new THREE.Vector3().fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).applyMatrix4(inv)); }); return out; };
    const avg = (a: THREE.Vector3[]) => a.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, a.length));
    const hp = pts(handle).sort((a, b) => a.x - b.x); const knob = avg(hp.slice(0, 16)), hub = avg(hp.slice(-16));
    const tp = pts(find(/^Object002$/)); const spool = tp.length ? avg(tp) : new THREE.Vector3(0, SEAT_Y + .12, -.2); spool.y += .03;
    const crankP = new THREE.Group(); crankP.position.copy(hub); this.rodRoot.add(crankP); crankP.updateMatrixWorld(true); if (handle) crankP.attach(handle); crankP.userData.dynamic = true;
    { const arm = body[0]; if (arm) crankP.attach(arm); } // v90: 팔(T자 부분)이 고정돼 있던 것을 손잡이와 같이 돌게 한다
    // v90: 모델의 손잡이는 얇은 판 모양이라 잡는 둥근 손잡이(코르크 노브)가 없어서, 자유단에 직접 달아 같이 돌게 한다
    { // 회전축(crankP의 x축)에서 가장 먼 꼭짓점들의 평균 = 팔 끝. 거기에 둥근 손잡이를 단다
      const invC = new THREE.Matrix4().copy(crankP.matrixWorld).invert(); const vv = new THREE.Vector3(); const far: { r: number; p: THREE.Vector3 }[] = [];
      crankP.traverse(m => { const g = (m as any).geometry; if (!(m as any).isMesh || !g) return; m.updateWorldMatrix(true, false); const pa = g.attributes.position; for (let i = 0; i < pa.count; i++) { vv.fromBufferAttribute(pa, i).applyMatrix4(m.matrixWorld).applyMatrix4(invC); far.push({ r: Math.hypot(vv.y, vv.z), p: vv.clone() }); } });
      far.sort((a, b) => b.r - a.r); const tip = far.slice(0, 24).reduce((q, o) => q.add(o.p), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, Math.min(24, far.length)));
      this.reelFix_tip = tip.clone(); const grip = new THREE.Group(); grip.position.copy(tip);
      const cork = new THREE.Mesh(new THREE.CapsuleGeometry(.0092, .014, 6, 14), S('#ffffff', .75, 0, { map: corkTex() })); cork.rotation.z = Math.PI / 2; grip.add(cork);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(.011, .011, .003, 18), S('#c9a24a', .35, .85)); cap.rotation.z = Math.PI / 2; cap.position.x = -.0135; grip.add(cap);
      const cap2 = cap.clone(); cap2.position.x = .0135; grip.add(cap2);
      grip.userData.dynamic = true; crankP.add(grip); }
    /* v91: 손잡이 축을 릴 옆(대 반대쪽)으로 빼서, 대를 쥔 손과 감는 손이 겹치지 않게 한다 */
    const kx = -.065; const hub0 = hub.clone(); crankP.position.x += kx; hub.x += kx; knob.x += kx;
    { const axle = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, Math.abs(kx), 10), S('#8b929c', .35, .85)); axle.rotation.z = Math.PI / 2; axle.position.set(hub0.x + kx / 2, hub0.y, hub0.z); axle.userData.dynamic = true; this.rodRoot.add(axle); }
    { /* v91: 릴 다리(대에 붙는 발판 + 기둥) — 릴이 대에서 떨어져 떠 보이지 않게 */
      const mat = S('#20252c', .4, .7); const end = new THREE.Vector3(hub0.x, hub0.y, hub0.z), start = new THREE.Vector3(0, hub0.y, 0); const d = end.clone().sub(start);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(.007, .009, d.length(), 10), mat); stem.position.copy(start).addScaledVector(d, .5); stem.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
      const foot = new THREE.Mesh(new THREE.CapsuleGeometry(.008, .075, 4, 10), mat); foot.position.set(0, hub0.y, -.012);
      stem.userData.dynamic = foot.userData.dynamic = true; this.rodRoot.add(stem, foot); }
    this.reelFix = { crankP, hub, knob, spool };
  }
  rig = new THREE.Group(); sinker!: THREE.Mesh; lure!: THREE.Mesh; baitMesh!: THREE.Mesh; lureMat: THREE.MeshStandardMaterial;
  net = new THREE.Group(); board = new THREE.Group();
  // 찌 (구멍찌: 주황 머리 + 흰 몸통 + 안테나) / 전자찌 발광 / 찌→미끼 목줄
  float = new THREE.Group(); floatGlow!: THREE.Sprite; floatLeader!: THREE.Line;
  thr: THREE.SkinnedMesh | null = null; thrGrp: number[][] = []; thrP: THREE.Vector3[] = []; tipWorld = new THREE.Vector3(); bendLocal = new THREE.Vector3(); bendAmt = 0; side = 0;
  crank = Math.PI; reelKind = 'bait';
  rodMat: THREE.MeshPhysicalMaterial = new THREE.MeshPhysicalMaterial({ color: '#20262e', roughness: .32, metalness: .25, clearcoat: 1, clearcoatRoughness: .12 }); tipMat = S('#ff6a2b', .4, 0, { emissive: '#000' });
  vib = 0; pitch = .55; yaw = 0; tpTilt = 0;
  armL: THREE.Object3D; armR: THREE.Object3D;
  gripG = new THREE.Group(); rodThick: THREE.Group | null = null; noThick = false; glbRod: GlbRod | null = null; glbReel: THREE.Group | null = null;

  constructor() {
    this.root.add(this.rodRoot);
    for (let i = 0; i < this.N; i++) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 12, 1, true), i >= this.N - 2 ? this.tipMat : this.rodMat); this.segs.push(m); this.rodRoot.add(m);
      if (i % 3 === 2) {
        const k = 1 - i / this.N; const gd = new THREE.Group();
        const fr = new THREE.Mesh(new THREE.TorusGeometry(.006 + k * .01, .0014 + k * .0008, 6, 16), S('#c9d0d6', .18, .95)); fr.position.y = .014 + k * .012; gd.add(fr);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(.0045 + k * .0085, .0011 + k * .0006, 6, 16), S('#15171a', .15, .3)); ring.position.y = fr.position.y; gd.add(ring);
        const foot = new THREE.Mesh(new THREE.BoxGeometry(.0016, .014 + k * .012, .01), S('#c9d0d6', .2, .95)); foot.position.y = (.014 + k * .012) / 2 - .003; gd.add(foot);
        const wrap = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 12, 1, true), new THREE.MeshPhysicalMaterial({ color: '#b8923a', roughness: .35, metalness: .6, clearcoat: 1 }));
        gd.add(wrap); gd.userData.wrap = wrap; wrap.userData.dynamic = true; bakeStatic(gd, true, true); this.guides.push(gd); this.rodRoot.add(gd);
      }
    }
    for (let i = 0; i <= this.N; i++) this.pts.push(new THREE.Vector3());
    {
      const top = new THREE.Mesh(new THREE.SphereGeometry(.065, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#ff5a14', roughness: .35, emissive: '#3a0e00' }));
      const bot = new THREE.Mesh(new THREE.ConeGeometry(.065, .13, 18), new THREE.MeshStandardMaterial({ color: '#f4f2ea', roughness: .4 })); bot.rotation.x = Math.PI; bot.position.y = -.065;
      const band = new THREE.Mesh(new THREE.TorusGeometry(.064, .006, 6, 20), new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: .5 })); band.rotation.x = Math.PI / 2;
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(.006, .008, .22, 6), new THREE.MeshStandardMaterial({ color: '#ffd23a', roughness: .4 })); ant.position.y = .14;
      const tipm = new THREE.Mesh(new THREE.SphereGeometry(.012, 8, 6), new THREE.MeshStandardMaterial({ color: '#ff2a2a', emissive: '#ff2a2a', emissiveIntensity: .6 })); tipm.position.y = .255;
      this.float.add(top, bot, band, ant, tipm);
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      this.floatGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color: '#ff3020', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      this.floatGlow.scale.setScalar(.9); this.floatGlow.position.y = .26; this.float.add(this.floatGlow);
      this.float.visible = false; this.float.scale.setScalar(1.3);
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3));
      this.floatLeader = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: '#d8e8e4', transparent: true, opacity: .35 })); this.floatLeader.frustumCulled = false; this.floatLeader.visible = false;
    }
    // 손잡이
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(.0165, .0175, .4, 16), S('#ffffff', .92, 0, { map: evaTex() })); grip.position.y = -.25; this.gripG.add(grip);
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(.0145, .0155, .14, 16), S('#ffffff', .85, 0, { map: corkTex() })); fore.position.y = .11; this.gripG.add(fore);
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(.0185, .0185, .1, 16), S('#ffffff', .3, .85, { map: knurlTex() })); this.gripG.add(seat);
    for (const y of [-.055, .055]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .012, 16), S('#c9a24a', .25, .95)); r.position.y = y; this.gripG.add(r); }
    const check = new THREE.Mesh(new THREE.CylinderGeometry(.009, .0145, .018, 16), S('#c9a24a', .25, .95)); check.position.y = .19; this.gripG.add(check);
    const keeper = new THREE.Mesh(new THREE.TorusGeometry(.006, .0012, 4, 10, Math.PI), S('#d0d6dc', .2, .95)); keeper.position.set(0, .23, -.012); keeper.rotation.y = Math.PI / 2; this.gripG.add(keeper);
    const butt = new THREE.Mesh(new THREE.CylinderGeometry(.02, .019, .028, 16), S('#ff6a2b', .45)); butt.position.y = -.464; this.gripG.add(butt);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(.019, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), S('#151719', .6)); cap.position.y = -.478; this.gripG.add(cap);
    this.gripG.userData.dynamic = true; this.rodRoot.add(this.gripG);
    this.rodRoot.add(this.reel);
    this.buildReel('bait');
    this.handL = glovedHand(-1, .9); this.handR = glovedHand(1, .7); this.handL.scale.setScalar(.86); this.handR.scale.setScalar(.86);
    this.rodRoot.add(this.handL); this.reel.add(this.handR);
    for (const o of [...this.segs, ...this.guides, this.reel, this.handL]) o.userData.dynamic = true;
    bakeStatic(this.rodRoot);
    this.loadGlb();
    // 전완: 맨살(손목~중간) + 걷어 올린 소매 + 접힌 소맷단
    const skin = new THREE.MeshPhysicalMaterial({ color: '#c08a68', roughness: .58, sheen: .4, sheenColor: new THREE.Color('#ffb08a'), sheenRoughness: .6 });
    const slv = S('#ffffff', .95, 0, { color: '#1f2a38', map: fabricTex('#a8a8a8', 'sleeve') });
    const mkArm = () => {
      const g = new THREE.Group();
      const sg = new THREE.CylinderGeometry(.027, .028, .04, 16, 1, true); sg.translate(0, .016, 0); g.add(new THREE.Mesh(sg, skin));
      const cuffG = new THREE.CylinderGeometry(.038, .034, .05, 16, 1, false); cuffG.translate(0, .058, 0);
      g.add(new THREE.Mesh(cuffG, slv));
      const sl = new THREE.CylinderGeometry(.043, .066, .9, 16, 1, true); sl.translate(0, .52, 0); g.add(new THREE.Mesh(sl, slv)); // 점퍼 소매
      return g;
    };
    this.armL = mkArm(); this.armR = mkArm(); this.root.add(this.armL, this.armR);
    // 관절 손 모델로 교체(못 불러오면 기존 손 그대로)
    for (const [side, hand] of [['r', this.handR], ['l', this.handL]] as const) {
      loadHand(side, side === 'r' ? 'rod' : 'knob').then(h => {
        const wr = hand.userData.wrist as THREE.Object3D;
        for (const o of [...hand.children]) if (o !== wr) hand.remove(o);
        hand.add(h.model); wr.position.copy(h.wrist);
        if (side === 'r') this.gripR.copy(h.grip); else this.gripL.copy(h.grip);
      }).catch(() => { });
    }
    // 원줄
    this.lineGeo = new LineGeometry();
    const p = new Float32Array(this.NL * 3), c = new Float32Array(this.NL * 3).fill(1);
    this.lineGeo.setPositions(p); this.lineGeo.setColors(c);
    this.lineMat = new LineMaterial({ color: 0xffffff, linewidth: 1.15, vertexColors: true, transparent: true, depthWrite: false, worldUnits: false });
    this.line = new Line2(this.lineGeo, this.lineMat); this.line.frustumCulled = false; this.line.renderOrder = 2;
    // v77: 릴 스풀 → 가이드 → 대 끝까지 이어지는 원줄 (대 로컬 좌표, 대와 같이 움직인다)
    this.rodLineGeo = new LineGeometry(); this.rodLineGeo.setPositions(new Float32Array(RLN * 3));
    this.rodLine = new Line2(this.rodLineGeo, new LineMaterial({ color: 0xeef4f6, linewidth: 1.0, transparent: true, opacity: .9, depthWrite: false, worldUnits: false }));
    this.rodLine.frustumCulled = false; this.rodLine.renderOrder = 2; this.rodLine.visible = false; this.rodLine.userData.dynamic = true; this.rodRoot.add(this.rodLine);
    // 채비
    this.sinker = new THREE.Mesh(new THREE.SphereGeometry(.022, 10, 8), S('#3a3d40', .4, .7)); this.sinker.scale.y = 1.6; this.rig.add(this.sinker);
    this.lureMat = S('#ff7a1a', .35, .3);
    this.lure = new THREE.Mesh(new THREE.SphereGeometry(.028, 12, 10), this.lureMat); this.lure.position.y = .1; this.rig.add(this.lure);
    this.baitMesh = new THREE.Mesh(new THREE.CapsuleGeometry(.008, .04, 3, 6), S('#e07a5f', .6)); this.baitMesh.position.set(.03, .25, 0); this.rig.add(this.baitMesh);
    // 뜰채
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.015, .018, 2.4, 8), S('#d9dde0', .3, .7)); pole.rotation.z = Math.PI / 2; pole.position.x = 1.2; this.net.add(pole);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(.32, .01, 6, 24), S('#c0c4c8', .3, .8)); hoop.rotation.x = Math.PI / 2; hoop.position.x = 2.7; this.net.add(hoop);
    const mesh = new THREE.Mesh(new THREE.ConeGeometry(.32, .45, 16, 3, true), new THREE.MeshStandardMaterial({ color: '#2a5a3a', wireframe: true, transparent: true, opacity: .7 }));
    mesh.rotation.x = Math.PI; mesh.position.set(2.7, -.22, 0); this.net.add(mesh); this.net.visible = false;
    // 계측자
    const c2 = document.createElement('canvas'); c2.width = 1024; c2.height = 96; const g = c2.getContext('2d')!;
    g.fillStyle = '#f6f3e6'; g.fillRect(0, 0, 1024, 96); g.fillStyle = '#ffcf2e'; g.fillRect(0, 0, 1024, 14);
    g.fillStyle = '#1b1b1b'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center';
    for (let i = 0; i <= 120; i++) { const x = 8 + i * (1008 / 120); const h = i % 10 === 0 ? 34 : i % 5 === 0 ? 24 : 14; g.fillRect(x - 1, 14, 2, h); if (i % 10 === 0) g.fillText(String(i), x, 76); }
    g.fillStyle = '#c0392b'; g.font = 'bold 16px sans-serif'; g.fillText('cm', 1000, 92);
    const t = new THREE.CanvasTexture(c2); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    // v77: 눈금 1cm = 실제 1cm (예전엔 120cm가 1.24m에 그려져 3% 어긋남). 0cm 눈금이 x=-0.60
    const plank = new THREE.Mesh(new THREE.BoxGeometry(1.2190, .02, .2), [S('#e7e2d2', .7), S('#e7e2d2', .7), S('#ffffff', .6, 0, { map: t }), S('#e7e2d2', .7), S('#e7e2d2', .7), S('#e7e2d2', .7)]);
    this.board.add(plank);
    const stop = new THREE.Mesh(new THREE.BoxGeometry(.03, .1, .22), S('#2d6fb8', .5)); stop.position.set(-.616, .04, 0); this.board.add(stop);
    this.board.visible = false;
  }

  buildReel(kind: string) {
    this.reelKind = kind; this.lcd = null;
    while (this.reel.children.length) this.reel.remove(this.reel.children[0]);
    const bodyCol = kind === 'electric' ? '#b8262a' : kind === 'spin' ? '#2f343a' : '#262a30';
    const body = new THREE.MeshPhysicalMaterial({ color: bodyCol, roughness: .28, metalness: .75, clearcoat: .8, clearcoatRoughness: .2 });
    const gold = S('#c9a24a', .25, .95), steelM = S('#cfd5da', .18, .95), dark = S('#141518', .6, .2);
    const lineM = S('#ffffff', .7, 0, { map: lineSpoolTex('#ff6d1f') });
    const lathe = (pts: number[][], seg = 32) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
    if (kind === 'spin') {
      this.reel.position.set(0, -.02, 0); this.reel.rotation.set(0, 0, 0);
      if (this.glbReel) { // CC BY 스피닝릴 모델: 발이 대 쪽(+Z), 스풀 축이 대 끝(+Y)을 향하게 대 아래에 매단다
        const gr = this.glbReel.clone(true); gr.position.set(0, .03, -.05); this.reel.add(gr);
        this.spool = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()); this.spool.visible = false; this.reel.add(this.spool);
        this.handle.position.set(-.06, .03, -.05); this.handle.rotation.set(0, 0, Math.PI / 2);
        // 모델에 손잡이가 있으므로 그림 손잡이는 숨기고, 오른손만 다시 붙인다 (예전엔 손이 빠져 팔이 길게 늘어났다)
        while (this.handle.children.length) this.handle.remove(this.handle.children[0]); this.reel.add(this.handle); this.handle.userData.dynamic = true;
        if (this.handR) { this.handR.userData.dynamic = true; this.reel.add(this.handR); }
        return;
      }
      const stem = new THREE.Mesh(new THREE.BoxGeometry(.01, .045, .016), body); stem.position.set(0, -.02, .0); this.reel.add(stem);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(.012, .006, .07), body); foot.position.set(0, .002, 0); this.reel.add(foot);
      // 본체: 축이 로드 방향(+Y)과 평행
      const housing = new THREE.Mesh(lathe([[0, -.035], [.022, -.033], [.03, -.02], [.031, .0], [.027, .018], [.016, .028], [0, .03]]), body);
      housing.position.set(0, -.05, .0); this.reel.add(housing);
      const rotor = new THREE.Mesh(lathe([[.012, -.012], [.026, -.008], [.028, .008], [.02, .014], [.012, .016]]), body); rotor.position.set(0, -.012, 0); this.reel.add(rotor);
      this.spool = new THREE.Mesh(lathe([[.017, -.014], [.024, -.014], [.024, .012], [.028, .014], [.028, .018], [.012, .02]]), steelM); this.spool.position.set(0, .006, 0); this.reel.add(this.spool);
      const lineOn = new THREE.Mesh(new THREE.CylinderGeometry(.0225, .0225, .024, 24, 1, true), lineM); lineOn.position.set(0, .005, 0); this.reel.add(lineOn);
      const knobT = new THREE.Mesh(new THREE.CylinderGeometry(.009, .011, .008, 12), dark); knobT.position.set(0, .026, 0); this.reel.add(knobT);
      const bail = new THREE.Mesh(new THREE.TorusGeometry(.03, .0016, 6, 24, Math.PI), steelM); bail.rotation.set(0, Math.PI / 2, 0); bail.position.set(0, -.006, 0); this.reel.add(bail);
      const roller = new THREE.Mesh(new THREE.CylinderGeometry(.003, .003, .008, 8), gold); roller.position.set(.03, -.006, 0); this.reel.add(roller);
      this.handle.position.set(-.034, -.05, 0); this.handle.rotation.set(0, 0, Math.PI / 2);
    } else {
      this.reel.position.set(0, .02, -.02); this.reel.rotation.set(0, 0, 0);
      const plate = lathe([[0, -.011], [.036, -.011], [.04, -.007], [.041, .0], [.039, .007], [.032, .011], [0, .011]], 36);
      const sp = new THREE.Mesh(plate, body); sp.rotation.z = Math.PI / 2; sp.position.set(-.034, .03, -.035); this.reel.add(sp);
      const sp2 = new THREE.Mesh(plate, body); sp2.rotation.z = Math.PI / 2; sp2.position.set(.034, .03, -.035); this.reel.add(sp2);
      for (const x of [-.046, .046]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(.012, .014, .006, 20), x > 0 ? gold : steelM); cap.rotation.z = Math.PI / 2; cap.position.set(x, .03, -.035); this.reel.add(cap); }
      this.spool = new THREE.Mesh(new THREE.CylinderGeometry(.027, .027, .052, 28, 1, true), lineM); this.spool.rotation.z = Math.PI / 2; this.spool.position.set(0, .03, -.035); this.reel.add(this.spool);
      for (const x of [-.026, .026]) { const fl = new THREE.Mesh(new THREE.CylinderGeometry(.031, .031, .003, 28), steelM); fl.rotation.z = Math.PI / 2; fl.position.set(x, .03, -.035); this.reel.add(fl); }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(.064, .012, .014), body); bar.position.set(0, .03, -.075); this.reel.add(bar);
      const lw = new THREE.Mesh(new THREE.BoxGeometry(.012, .016, .01), steelM); lw.position.set(0, .03, -.082); this.reel.add(lw); this.reel.userData.lw = lw;
      const thumb = new THREE.Mesh(new THREE.BoxGeometry(.06, .008, .022), dark); thumb.position.set(0, .052, -.005); thumb.rotation.x = -.35; this.reel.add(thumb);
      for (const z of [-.06, -.01]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(.004, .004, .066, 8), body); post.rotation.z = Math.PI / 2; post.position.set(0, .058, z); this.reel.add(post); }
      if (kind === 'electric' || this.reelKind === 'electric') {
        const box = new THREE.Mesh(new THREE.BoxGeometry(.088, .034, .086), body); box.position.set(0, .07, -.035); this.reel.add(box);
        const btn = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .006, 12), S('#ffd23a', .4)); btn.position.set(.03, .089, -.07); this.reel.add(btn);
        const jog = new THREE.Mesh(new THREE.CylinderGeometry(.011, .011, .012, 16), dark); jog.rotation.z = Math.PI / 2; jog.position.set(.05, .07, -.05); this.reel.add(jog);
      }
      // 카운터·전동릴 액정
      if (kind === 'electric' || this.counter) {
        const c = document.createElement('canvas'); c.width = 128; c.height = 64; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
        const y = kind === 'electric' ? .0875 : .068;
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(.046, .023), new THREE.MeshBasicMaterial({ map: t, toneMapped: false })); scr.position.set(-.008, y, -.04); scr.rotation.x = -Math.PI / 2 + .25; this.reel.add(scr);
        const bez = new THREE.Mesh(new THREE.BoxGeometry(.052, .004, .029), dark); bez.position.set(-.008, y - .0025, -.04); bez.rotation.x = .25; this.reel.add(bez);
        this.lcd = { c, t, v: '' }; this.setCounter(0);
      }
      // 스타 드랙
      const star = new THREE.Shape(); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, r = i % 2 ? .009 : .018; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
      const sg = new THREE.ExtrudeGeometry(star, { depth: .005, bevelEnabled: false }); const sm = new THREE.Mesh(sg, gold); sm.rotation.y = Math.PI / 2; sm.position.set(.049, .03, -.035); this.reel.add(sm);
      this.handle.position.set(.056, .03, -.035); this.handle.rotation.set(0, 0, -Math.PI / 2);
    }
    while (this.handle.children.length) this.handle.remove(this.handle.children[0]);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(.008, .09, .01), new THREE.MeshPhysicalMaterial({ color: '#2a2d32', roughness: .25, metalness: .9, clearcoat: 1 })); this.handle.add(arm);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .012, 16), gold); hub.rotation.x = Math.PI / 2; this.handle.add(hub);
    for (const sgn of [1, -1]) {
      const knob = new THREE.Mesh(new THREE.CapsuleGeometry(.0085, .016, 4, 12), S('#ffffff', .7, 0, { map: corkTex() })); knob.rotation.x = Math.PI / 2; knob.scale.set(1, 1, 1.35); knob.position.set(0, .044 * sgn, .016); this.handle.add(knob);
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(.003, .003, .012, 8), gold); pin.rotation.x = Math.PI / 2; pin.position.set(0, .044 * sgn, .005); this.handle.add(pin);
    }
    bakeStatic(this.handle, true, true);
    this.reel.add(this.handle);
    this.handle.userData.dynamic = true; if (this.spool) this.spool.userData.dynamic = true; if (this.reel.userData.lw) this.reel.userData.lw.userData.dynamic = true;
    if (this.handR) { this.handR.userData.dynamic = true; this.reel.remove(this.handR); }
    bakeStatic(this.reel);
    if (this.handR) this.reel.add(this.handR);
  }
  counter = false;
  setCounter(m: number) {
    if (!this.lcd) return; const v = m.toFixed(1); if (v === this.lcd.v) return; this.lcd.v = v;
    const g = this.lcd.c.getContext('2d')!; g.fillStyle = '#9fd8a6'; g.fillRect(0, 0, 128, 64);
    g.fillStyle = 'rgba(0,40,10,.12)'; for (let x = 0; x < 128; x += 4) g.fillRect(x, 0, 1, 64);
    g.fillStyle = '#10261a'; g.font = 'bold 40px monospace'; g.textAlign = 'right'; g.fillText(v, 112, 48);
    g.font = 'bold 14px sans-serif'; g.textAlign = 'left'; g.fillText('m', 113, 48); g.fillText(this.reelKind === 'electric' ? 'AUTO' : 'DEPTH', 6, 16);
    this.lcd.t.needsUpdate = true;
  }

  loadGlb() {
    GLB.loadAsync('./models/rod.glb').then(gl => {
      const root = gl.scene; root.updateMatrixWorld(true);
      const bones: THREE.Bone[] = []; root.traverse((o: any) => { if (o.isBone && /^Bone\d+_/.test(o.name)) bones.push(o); });
      bones.sort((a, b) => a.name.localeCompare(b.name)); if (bones.length < 4) return;
      const restQ = bones.map(b => b.getWorldQuaternion(new THREE.Quaternion())); const pos = bones.map(b => b.getWorldPosition(new THREE.Vector3()));
      const restDir = bones.map((_, i) => (i < bones.length - 1 ? pos[i + 1].clone().sub(pos[i]) : pos[i].clone().sub(pos[i - 1])).normalize());
      const restY = pos.map(p => p.dot(R_U) - R_SA); // 기준점에서 대 방향으로 잰 거리(원본 단위)
      root.traverse((o: any) => {
        if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; o.userData.dynamic = true; if (o.material && 'metalness' in o.material) o.material.metalness = Math.min(o.material.metalness, .5); }
        if (o.name === 'rod03_rod06_0' || o.name === 'Object_7') o.visible = false; // 원본에 붙은 릴·줄은 쓰지 않는다(릴은 아래 스피닝릴 모델/기존 릴, 줄은 게임 원줄)
      });
      const g = new THREE.Group(); g.add(root); g.quaternion.copy(R_Q); const gw = new THREE.Group(); gw.add(g); this.rodRoot.add(gw); this.rodThick = gw; /* v85: 굵기만 따로 줄이는 겉 그룹 */
      this.glbRod = { g, bones, restQ, restDir, restY, tmp: new THREE.Quaternion() };
      /* v83: 원본 모델의 줄(Object_7)은 가이드 링을 하나씩 통과해 대 끝까지 간다 → 숨겨 두고, 그 경로를 대가 휘는 대로 따라 게임 줄을 그린다 */
      let thr: THREE.SkinnedMesh | null = null; root.traverse((o: any) => { if (o.name === 'Object_7' && o.isSkinnedMesh) thr = o; });
      if (thr) { const t = thr as THREE.SkinnedMesh; t.updateMatrixWorld(true); t.skeleton.update(); const v = new THREE.Vector3(); const n = t.geometry.attributes.position.count; const L: { i: number; h: number }[] = [];
        for (let i = 0; i < n; i++) { t.getVertexPosition(i, v); v.applyMatrix4(t.matrixWorld); L.push({ i, h: v.dot(R_U) }); }
        L.sort((a, b) => a.h - b.h); const grp: number[][] = []; for (let k = 0; k < L.length; k += 3) grp.push(L.slice(k, k + 3).map(x => x.i)); this.thr = t; this.thrGrp = grp; }
      for (const m of this.segs) m.visible = false; for (const m of this.guides) m.visible = false; this.gripG.visible = false;
      /* 손에 쥐는 부분: 코르크 그립 + 검은 릴 시트(레퍼런스) */
      const cork = new THREE.MeshPhysicalMaterial({ color: '#c9a273', roughness: .9, map: corkTex() });
      const seat = new THREE.MeshPhysicalMaterial({ color: '#141518', roughness: .3, metalness: .6, clearcoat: 1 });
      const part = (y0: number, y1: number, r: number, m: THREE.Material) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, y1 - y0, 20), m); c.position.y = (y0 + y1) / 2; c.userData.dynamic = true; this.rodRoot.add(c); };
      part(HAND_Y - .17, HAND_Y - .065, .0145, cork); part(HAND_Y - .065, HAND_Y + .058, .0134, seat); part(HAND_Y + .058, HAND_Y + .17, .0138, cork); part(HAND_Y - .178, HAND_Y - .17, .0152, seat); part(HAND_Y + .17, HAND_Y + .182, .0128, seat);
    }).catch(() => { /* 실패하면 그림 로드 그대로 */ });
    GLB.loadAsync('./models/reel.glb').then(gl => {
      const root = gl.scene; root.traverse((o: any) => { if (o.isMesh) { o.castShadow = false; o.userData.dynamic = true; } });
      const b = new THREE.Box3().setFromObject(root); const c = b.getCenter(new THREE.Vector3()); root.position.sub(c);
      const w = new THREE.Group(); w.add(root); w.rotation.x = Math.PI / 2; w.scale.setScalar(.07); // 릴 축(원본 -Z)을 대 끝(+Y)으로, 발(원본 +Y)을 대 쪽(+Z)으로
      const out = new THREE.Group(); out.add(w); this.glbReel = out;
      if (this.reelKind === 'spin') this.buildReel('spin');
    }).catch(() => { });
  }
  /* 원본 줄의 각 단면(3점)을 지금 뼈대 자세로 변형해 대 좌표로 가져온다 */
  thrPath() {
    const t = this.thr; if (!t || !this.thrGrp.length) { this.thrP = []; return; }
    t.skeleton.update(); const M = new THREE.Matrix4().copy(this.rodRoot.matrixWorld).invert().multiply(t.matrixWorld); const v = new THREE.Vector3();
    if (this.thrP.length !== this.thrGrp.length) this.thrP = this.thrGrp.map(() => new THREE.Vector3());
    this.thrGrp.forEach((gr, k) => { const a = this.thrP[k].set(0, 0, 0); for (const i of gr) { t.getVertexPosition(i, v); a.add(v.applyMatrix4(M)); } a.multiplyScalar(1 / gr.length); });
  }
  // 휜 곡선(pts)에 맞춰 낚싯대 뼈대를 굽힌다
  poseGlbRod() {
    const r = this.glbRod; if (!r) return; const L = this.rodLen, k = (L + .478) / R_LEN, yA = -.478 + k * .089;
    r.g.scale.setScalar(k); if (this.rodThick) { const kt = Math.max(.3, .307 + (k - .307) * .2); const tr = this.noThick ? 1 : kt / k; this.rodThick.scale.set(tr, 1, tr); } /* 긴 대도 굵기는 1.9m 대 수준 (길이만 늘어난다) */ r.g.position.copy(R_A).applyQuaternion(R_Q).multiplyScalar(-k); r.g.position.y += yA; // 기준점이 대 중심선(x=0, 아래로 y=yA)에 오도록
    const nb = r.bones.length; let parentQ = new THREE.Quaternion(); r.bones[0].parent!.getWorldQuaternion(parentQ); parentQ.identity();
    const Y = new THREE.Vector3(0, 1, 0), tg = new THREE.Vector3(), qb = new THREE.Quaternion(), nq = new THREE.Quaternion();
    const frac = (y: number) => Math.max(0, Math.min(1, (y - .15) / (L - .15)));
    for (let j = 0; j < nb; j++) {
      const y0 = yA + k * r.restY[j], y1 = yA + k * (j < nb - 1 ? r.restY[j + 1] : r.restY[j] + .5);
      const f = (frac(y0) + frac(y1)) / 2 * this.N; const i = Math.min(this.N - 1, Math.floor(f));
      tg.copy(this.pts[i + 1]).sub(this.pts[i]).normalize();
      qb.setFromUnitVectors(Y, tg); qb.premultiply(R_QI).multiply(R_Q); // 게임 좌표의 굽힘을 원본 좌표로 옮김
      nq.copy(qb).multiply(r.restQ[j]);
      r.bones[j].quaternion.copy(parentQ).invert().multiply(nq); parentQ.copy(nq);
    }
  }

  setRod(len: number, color: string) { this.rodLen = len; this.rodMat.color.set(color); }
  setLure(kind: string, color: string) {
    const show = (l: boolean, b: boolean) => { this.lure.visible = l; this.baitMesh.visible = b; };
    this.lureMat.color.set(color);
    if (kind === 'natural' || kind === 'soft') { show(false, true); (this.baitMesh.material as any).color.set(color); }
    else show(true, false);
    const s = kind === 'jig' ? [.6, 2.6, .6] : kind === 'egi' || kind === 'squid' ? [.7, 1.8, .7] : kind === 'plug' ? [.6, 2.4, .7] : kind === 'tairaba' ? [1.1, 1.1, 1.1] : [1, 1, 1];
    this.lure.scale.set(s[0], s[1], s[2]);
  }

  // pull: 로드 로컬 좌표계 기준 당김 방향(정규화) * 하중비
  update(dt: number, t: number, load: number, pullDirWorld: THREE.Vector3 | null, softness: number, reelSpeed: number) {
    // 로드 자세
    const portrait = typeof window !== 'undefined' && window.innerWidth < window.innerHeight;
    this.rodRoot.position.set(portrait ? .082 : .13, this.glbRod ? (portrait ? -.035 : -.3) : -.42, this.glbRod ? -.5 : -.36); // v77: 대 모델의 릴·손이 화면 아래쪽 가운데에 보이게
    this.rodRoot.rotation.set(-(Math.PI / 2 - this.pitch) + this.tpTilt, this.yaw, -.08); /* 3인칭: 대 뒷부분이 몸 뒤로 삐져나오지 않게 앞으로 눕힌다 */
    // 로드 좌우 눕히기: 대가 거의 서 있어서 Y축 회전은 제자리에서 돌기만 하므로, 앞쪽 축(Z) 기준으로 옆으로 기울인다
    if (Math.abs(this.side) > .001) { this.rodRoot.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -this.side * 1.0)); this.rodRoot.position.x += this.side * .2; }
    if (this.glbRod) { this.rodRoot.position.addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(this.rodRoot.quaternion), -SEAT_SHIFT); this.rodRoot.rotateY(+ROD_ROLL); } // 대를 제 축으로 굴려 릴이 오른손 왼쪽 아래로 보이게
    this.rodRoot.updateMatrixWorld(true);
    let dir = new THREE.Vector3(0, 0, -1);
    if (pullDirWorld) {
      const inv = new THREE.Matrix4().copy(this.rodRoot.matrixWorld).invert();
      dir = pullDirWorld.clone().transformDirection(inv);
    }
    const axis = new THREE.Vector3(0, 1, 0);
    const perp = dir.clone().sub(axis.clone().multiplyScalar(dir.dot(axis)));
    const amt = Math.min(1.7, load) * (0.6 + softness * .65);
    this.bendAmt += (amt - this.bendAmt) * Math.min(1, dt * 12);
    this.bendLocal.copy(perp).multiplyScalar(this.bendAmt * this.rodLen * .72);
    const heavy = Math.max(0, Math.min(1, (this.bendAmt - .45) / .8)); // 큰 고기일수록 끝만이 아니라 대 전체가 반원으로 휜다
    this.vib *= Math.pow(.02, dt);
    const vib = this.vib * Math.sin(t * 55) * .04;
    const L = this.rodLen;
    for (let i = 0; i <= this.N; i++) {
      const s = i / this.N; /* v91: 릴 시트와 손잡이 구간은 곧게 두고 그 위부터 휜다(휘면서 대가 릴·손에서 떨어져 보이던 문제) */
      const y0 = this.glbRod ? BEND_Y : .15; const u = Math.max(0, (.15 + s * (L - .15) - y0) / (L - y0)); const def = (u * u * (3 - u) / 2) * (1 - heavy) + Math.pow(u, 1.3) * heavy;
      const p = this.pts[i]; p.set(0, .15 + s * (L - .15), 0).addScaledVector(this.bendLocal, def);
      const along = p.clone().sub(new THREE.Vector3(0, .15, 0)); const len0 = s * (L - .15);
      if (along.length() > 1e-4 && len0 > 0) { along.setLength(len0 * (1 - this.bendAmt * (.06 + heavy * .12) * s)); p.copy(along).add(new THREE.Vector3(0, .15, 0)); }
      p.z += vib * s * s; p.x += vib * .5 * s * s;
    }
    const up = new THREE.Vector3(0, 1, 0); let gi = 0;
    for (let i = 0; i < this.N; i++) {
      const a = this.pts[i], b = this.pts[i + 1]; const m = this.segs[i];
      const d = b.clone().sub(a); const l = d.length();
      m.position.copy(a).add(b).multiplyScalar(.5);
      m.quaternion.setFromUnitVectors(up, d.normalize());
      const r0 = .0105 * (1 - i / this.N) + .0022, r1 = .0105 * (1 - (i + 1) / this.N) + .0022;
      m.scale.set((r0 + r1) / 2, l, (r0 + r1) / 2);
      if (i % 3 === 2) {
        const g = this.guides[gi++]; g.position.copy(b); g.quaternion.copy(m.quaternion); g.rotateX(-Math.PI / 2);
        const w = g.userData.wrap as THREE.Mesh; const rr = r1 + .0012; w.scale.set(rr, .022, rr); w.rotation.x = Math.PI / 2; w.position.set(0, 0, 0);
      }
    }
    if (this.glbRod) {
      this.poseGlbRod(); this.glbRod.g.updateMatrixWorld(true);
      this.thrPath();
      const bt = this.glbRod.bones[this.glbRod.bones.length - 1]; bt.getWorldPosition(this.tipWorld);
      const dir = new THREE.Vector3(0, 1, 0).applyQuaternion(bt.getWorldQuaternion(new THREE.Quaternion())); dir.copy(this.pts[this.N]).sub(this.pts[this.N - 1]).normalize(); // 끝 방향
      this.tipWorld.addScaledVector(this.rodRoot.localToWorld(dir.clone()).sub(this.rodRoot.localToWorld(new THREE.Vector3())), .02);
      if (this.thrP.length) this.rodRoot.localToWorld(this.tipWorld.copy(this.thrP[this.thrP.length - 1])); /* 줄이 대 끝 가이드에서 나간다 */
    } else
    this.rodRoot.localToWorld(this.tipWorld.copy(this.pts[this.N]));
    // 릴 핸들 회전
    this.crank += reelSpeed * dt * 9;
    if (Math.abs(reelSpeed) < .02) { const P = Math.PI; const rest = Math.round((this.crank - P) / (Math.PI * 2)) * Math.PI * 2 + P; this.crank += (rest - this.crank) * Math.min(1, dt * 4); } /* v85: 감기를 멈추면 손잡이(와 왼손)가 원래 자리(아래)로 돌아온다 */
    this.handle.rotation.x = this.crank;
    if (this.spool) { if (this.reelKind === 'spin') this.spool.rotation.y = this.crank * 0.2; else this.spool.rotation.x = this.crank * 1.6; }
    // 손 위치
    this.handL.position.set(-.01, .1, .03); this.handL.rotation.set(-Math.PI / 2 + .2, 0, Math.PI / 2 + .2);
    const hp = new THREE.Vector3(0, .04, .016).applyEuler(this.handle.rotation).add(this.handle.position);
    this.handR.position.copy(hp).add(new THREE.Vector3(.04, -.02, .05));
    this.handR.rotation.set(-1.1 + Math.sin(this.crank) * .25, -.6, .3);
    if (this.glbRod && !this.reelFix) this.fixGlbReel();
    if (this.glbRod) {
      this.reel.visible = false; // 대 모델에 릴이 붙어 있으므로 따로 붙이던 릴(떠 보이던 스풀)은 숨긴다
      if (this.handR.parent !== this.rodRoot) this.rodRoot.add(this.handR); if (this.handL.parent !== this.rodRoot) this.rodRoot.add(this.handL);
      this.handR.quaternion.copy(HQ_R); /* 오른손: 손가락이 대를 옆에서 감싸 쥔다(엄지는 대 끝 쪽) */
      const F = this.reelFix!; F.crankP.rotation.x = -this.crank; // 대 모델의 실제 릴 손잡이가 감는 속도대로 돈다
      const knob = (this.reelFix_tip || F.knob.clone().sub(F.hub)).clone().applyAxisAngle(new THREE.Vector3(1, 0, 0), -this.crank).add(F.hub); /* 화면에 보이는 코르크 손잡이 위치를 왼손이 따라간다 */
      this.handL.scale.setScalar(.82); this.handR.scale.setScalar(.92);
      this.handR.position.set(0, HAND_Y, 0).sub(this.gripR.clone().multiplyScalar(.92).applyQuaternion(HQ_R));
      this.handL.quaternion.copy(HQ_L); this.handL.position.copy(knob).sub(this.gripL.clone().multiplyScalar(.82).applyQuaternion(HQ_L)); /* 왼손: 노브 아래에서 손가락을 위로 감아 쥐고, 노브를 따라 돈다 */
      // 원줄: 스풀 앞 → 가이드(대 아래쪽) → 대 끝
      const arr = (this.rodLineGeo.attributes.instanceStart as any).data.array as Float32Array; let P: THREE.Vector3[] = [this.reelFix!.spool.clone()];
      const tipL = this.rodRoot.worldToLocal(this.tipWorld.clone());
      if (this.thrP.length) P = this.thrP.map(q => q.clone()); /* 원본 줄 경로: 릴 → 가이드 링들 → 대 끝 */
      else { for (let i = 0; i <= this.N; i++) { const q = this.pts[i]; if (q.y < this.reelFix!.spool.y + .2) continue; P.push(q.clone().add(new THREE.Vector3(0, 0, -.022 * (1 - i / this.N) - .004))); } P.push(tipL); }
      const pts: THREE.Vector3[] = []; for (let k = 0; k < RLN; k++) { const f = k / (RLN - 1) * (P.length - 1); const i0 = Math.floor(f), i1 = Math.min(P.length - 1, i0 + 1); pts.push(P[i0].clone().lerp(P[i1], f - i0)); }
      for (let k = 0; k < RLN - 1; k++) arr.set([pts[k].x, pts[k].y, pts[k].z, pts[k + 1].x, pts[k + 1].y, pts[k + 1].z], k * 6);
      (this.rodLineGeo.attributes.instanceStart as any).data.needsUpdate = true; this.rodLine.visible = true;
    }
    // 전완: 손목 → 팔꿈치
    this.root.updateMatrixWorld(true);
    const arm = (m: THREE.Object3D, hand: THREE.Group, elbow: THREE.Vector3, bi: number) => {
      /* 손은 쥔 자세 그대로 두고, 팔뚝이 손목 축(손 방향)을 따라 이어지게 한다 → 손목이 꺾이지 않고, 챔질로 대가 크게 움직여도 손이 대에서 떨어지지 않는다 */
      const wp = new THREE.Vector3(); (hand.userData.wrist as THREE.Object3D).getWorldPosition(wp); this.root.worldToLocal(wp);
      const hq = new THREE.Quaternion(); hand.getWorldQuaternion(hq); const rq = new THREE.Quaternion(); this.root.getWorldQuaternion(rq);
      const hz = new THREE.Vector3(0, 0, 1).applyQuaternion(hq).applyQuaternion(rq.invert()).normalize();
      const dn = elbow.clone().sub(wp); const l = dn.length(); dn.normalize();
      const dot = hz.dot(dn); this.bend[bi] = Math.acos(Math.min(1, Math.max(-1, dot))) * 57.3;
      const ax = dot < 0 ? hz.clone().negate() : hz; /* 어느 쪽이든 팔꿈치 쪽을 향하는 방향 */
      /* 팔뚝은 팔꿈치 쪽(dn)을 향하되, 손 축(ax)에서 35° 넘게 꺾이지 않게 제한 */
      const ang = Math.acos(Math.min(1, Math.max(-1, ax.dot(dn)))); const MAXB = bi === 0 ? 1.15 : .61; /* 왼팔은 감을 때 오른손을 가리지 않게 팔꿈치를 왼쪽 아래로 */
      const df = ang <= MAXB ? dn.clone() : ax.clone().lerp(dn, Math.sin(MAXB) / Math.max(1e-3, Math.sin(ang)) * 0 + MAXB / ang).normalize();
      m.position.copy(wp); m.scale.set(1, l / .92, 1); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), df);
    };
    arm(this.armL, this.handL, new THREE.Vector3(-.3, -.74, .12), 0); arm(this.armR, this.handR, new THREE.Vector3(.3, -.74, .02), 1);
  }

  // 원줄: 끝 → 수면 진입 → 채비/고기
  setLine(tip: THREE.Vector3, end: THREE.Vector3, slack: number, lineOut: number, underTint: THREE.Color, current: THREE.Vector3, visibleDepth: number) {
    const arr = (this.lineGeo.attributes.instanceStart as any).data.array as Float32Array;
    const col = (this.lineGeo.attributes.instanceColorStart as any).data.array as Float32Array;
    const n = this.NL; const P: THREE.Vector3[] = [];
    const dy = tip.y - end.y; const surfaceT = dy > 0 ? Math.min(1, Math.max(0, tip.y / dy)) : 1;
    for (let i = 0; i < n; i++) {
      const s = i / (n - 1);
      const p = tip.clone().lerp(end, s);
      const sag = Math.sin(s * Math.PI) * slack;
      p.y -= sag;
      if (s > surfaceT) { const u = (s - surfaceT) / Math.max(.001, 1 - surfaceT); p.addScaledVector(current, Math.sin(u * Math.PI) * .6); }
      if (s < surfaceT && p.y < 0.02) p.y = 0.02 + (1 - s) * 0;
      P.push(p);
    }
    const c = new THREE.Color();
    for (let i = 0; i < n - 1; i++) {
      const a = P[i], b = P[i + 1];
      arr.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6);
      for (let k = 0; k < 2; k++) {
        const p = k ? b : a; const s = (i + k) / (n - 1);
        const distFromEnd = (1 - s) * lineOut; // 채비부터의 거리
        c.set('#e8f0f3'); // 원줄은 한 가지 색(10m 색 띠는 무지개처럼 보여서 제거)
        if (s < .02 || distFromEnd < 2.5) c.set('#d8e8ee'); // 쇼크리더/목줄
        if (p.y < 0) { const dk = Math.min(1, -p.y / Math.max(1, visibleDepth)); c.lerp(underTint, .35 + dk * .65); }
        col.set([c.r, c.g, c.b], i * 6 + k * 3);
      }
    }
    (this.lineGeo.attributes.instanceStart as any).data.needsUpdate = true;
    (this.lineGeo.attributes.instanceColorStart as any).data.needsUpdate = true;
    this.lineGeo.computeBoundingSphere();
  }
}
