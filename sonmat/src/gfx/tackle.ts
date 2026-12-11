// 1인칭 손 · 로드(휨) · 릴 · 원줄 · 채비 · 뜰채 · 계측자
import * as THREE from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';

const S = (c: string, r = .5, m = 0, x: any = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...x });
export const PE_COLORS = ['#ff6d1f', '#2f7bff', '#2fd36a', '#ff2f6d', '#ffd23a'];

function glovedHand(side: number, grip = .8): THREE.Group {
  const g = new THREE.Group();
  const glove = S('#2b2e34', .85), cuff = S('#ff6a2b', .7), sleeve = S('#33414f', .9);
  const palm = new THREE.Mesh(new THREE.BoxGeometry(.085, .03, .095), glove); palm.geometry.translate(0, 0, -.02); g.add(palm);
  const pg = palm.geometry as THREE.BufferGeometry; pg.computeVertexNormals();
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Group(); f.position.set(-.032 + i * .021, 0, -.07); g.add(f);
    const a = new THREE.Mesh(new THREE.CapsuleGeometry(.0095, .028, 3, 6), glove); a.rotation.x = Math.PI / 2; a.position.z = -.018; f.add(a);
    const j = new THREE.Group(); j.position.z = -.036; f.add(j); f.rotation.x = -grip * 1.1;
    const b = new THREE.Mesh(new THREE.CapsuleGeometry(.009, .024, 3, 6), glove); b.rotation.x = Math.PI / 2; b.position.z = -.014; j.add(b); j.rotation.x = -grip * 1.3;
  }
  const th = new THREE.Group(); th.position.set(.045 * side, 0, -.01); g.add(th);
  const tm = new THREE.Mesh(new THREE.CapsuleGeometry(.011, .04, 3, 6), glove); tm.rotation.set(Math.PI / 2, 0, 0); tm.position.z = -.025; th.add(tm); th.rotation.set(-.5, side * .7, 0);
  const c = new THREE.Mesh(new THREE.CylinderGeometry(.036, .038, .03, 12), cuff); c.rotation.x = Math.PI / 2; c.position.z = .045; c.scale.x = 1.1; g.add(c);
  const wr = new THREE.Object3D(); wr.position.z = .06; g.add(wr); g.userData.wrist = wr;
  return g;
}

export class Tackle {
  root = new THREE.Group();        // 몸 기준 (카메라 근처)
  rodRoot = new THREE.Group();     // 릴시트 위치, +Y = 로드 방향
  segs: THREE.Mesh[] = []; guides: THREE.Mesh[] = []; pts: THREE.Vector3[] = [];
  N = 16; rodLen = 1.9;
  reel = new THREE.Group(); handle = new THREE.Group(); spool!: THREE.Mesh;
  handL!: THREE.Group; handR!: THREE.Group;
  line: Line2; lineGeo: LineGeometry; lineMat: LineMaterial; NL = 40;
  rig = new THREE.Group(); sinker!: THREE.Mesh; lure!: THREE.Mesh; baitMesh!: THREE.Mesh; lureMat: THREE.MeshStandardMaterial;
  net = new THREE.Group(); board = new THREE.Group();
  tipWorld = new THREE.Vector3(); bendLocal = new THREE.Vector3(); bendAmt = 0;
  crank = 0; reelKind = 'bait';
  rodMat = S('#20262e', .35, .35); tipMat = S('#ff6a2b', .4, 0, { emissive: '#000' });
  vib = 0; pitch = .55; yaw = 0;
  armL: THREE.Mesh; armR: THREE.Mesh;

  constructor() {
    this.root.add(this.rodRoot);
    for (let i = 0; i < this.N; i++) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), i >= this.N - 2 ? this.tipMat : this.rodMat); this.segs.push(m); this.rodRoot.add(m);
      if (i % 3 === 2) { const gd = new THREE.Mesh(new THREE.TorusGeometry(.01, .0018, 4, 10), S('#c9d0d6', .2, .9)); this.guides.push(gd); this.rodRoot.add(gd); }
    }
    for (let i = 0; i <= this.N; i++) this.pts.push(new THREE.Vector3());
    // 손잡이
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(.016, .017, .42, 10), S('#1a1a1c', .95)); grip.position.y = -.24; this.rodRoot.add(grip);
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(.014, .015, .14, 10), S('#1a1a1c', .95)); fore.position.y = .1; this.rodRoot.add(fore);
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .09, 10), S('#9aa3ab', .3, .8)); this.rodRoot.add(seat);
    const butt = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .03, 10), S('#ff6a2b', .5)); butt.position.y = -.46; this.rodRoot.add(butt);
    this.rodRoot.add(this.reel);
    this.buildReel('bait');
    this.handL = glovedHand(-1, .9); this.handR = glovedHand(1, .7); this.handL.scale.setScalar(.86); this.handR.scale.setScalar(.86);
    this.rodRoot.add(this.handL); this.reel.add(this.handR);
    const slv = S('#2f3d4b', .9); const ag = new THREE.CylinderGeometry(.03, .042, 1, 12, 1, true); ag.translate(0, .5, 0);
    this.armL = new THREE.Mesh(ag, slv); this.armR = new THREE.Mesh(ag, slv); this.root.add(this.armL, this.armR);
    // 원줄
    this.lineGeo = new LineGeometry();
    const p = new Float32Array(this.NL * 3), c = new Float32Array(this.NL * 3).fill(1);
    this.lineGeo.setPositions(p); this.lineGeo.setColors(c);
    this.lineMat = new LineMaterial({ color: 0xffffff, linewidth: 2.2, vertexColors: true, transparent: true, depthWrite: false, worldUnits: false });
    this.line = new Line2(this.lineGeo, this.lineMat); this.line.frustumCulled = false; this.line.renderOrder = 2;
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
    const plank = new THREE.Mesh(new THREE.BoxGeometry(1.26, .02, .2), [S('#e7e2d2', .7), S('#e7e2d2', .7), S('#ffffff', .6, 0, { map: t }), S('#e7e2d2', .7), S('#e7e2d2', .7), S('#e7e2d2', .7)]);
    this.board.add(plank);
    const stop = new THREE.Mesh(new THREE.BoxGeometry(.03, .1, .22), S('#2d6fb8', .5)); stop.position.set(-.645, .04, 0); this.board.add(stop);
    this.board.visible = false;
  }

  buildReel(kind: string) {
    this.reelKind = kind;
    while (this.reel.children.length) this.reel.remove(this.reel.children[0]);
    const body = S(kind === 'electric' ? '#c42b2b' : kind === 'spin' ? '#3a4048' : '#2d3138', .32, .7), gold = S('#c9a24a', .3, .9);
    if (kind === 'spin') {
      this.reel.position.set(0, -.02, .0); this.reel.rotation.set(0, 0, 0);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(.012, .04, .07), body); foot.position.set(0, 0, .05); this.reel.add(foot);
      const housing = new THREE.Mesh(new THREE.SphereGeometry(.04, 14, 10), body); housing.scale.set(.85, 1.25, 1); housing.position.set(0, -.02, .11); this.reel.add(housing);
      this.spool = new THREE.Mesh(new THREE.CylinderGeometry(.034, .034, .03, 16), S('#c9ced4', .25, .9)); this.spool.position.set(0, .045, .11); this.reel.add(this.spool);
      const lineOn = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .022, 16), S('#ff6d1f', .7)); lineOn.position.copy(this.spool.position); this.reel.add(lineOn);
      this.handle.position.set(-.045, -.02, .11); this.handle.rotation.set(0, 0, Math.PI / 2);
    } else {
      this.reel.position.set(0, .02, -.02); this.reel.rotation.set(0, 0, 0);
      const side1 = new THREE.Mesh(new THREE.CylinderGeometry(.038, .038, .02, 18), body); side1.rotation.z = Math.PI / 2; side1.position.set(-.032, .03, -.035); this.reel.add(side1);
      const side2 = side1.clone(); side2.position.x = .032; this.reel.add(side2);
      this.spool = new THREE.Mesh(new THREE.CylinderGeometry(.028, .028, .05, 16), S('#ff6d1f', .7)); this.spool.rotation.z = Math.PI / 2; this.spool.position.set(0, .03, -.035); this.reel.add(this.spool);
      const top = new THREE.Mesh(new THREE.BoxGeometry(.07, .014, .06), body); top.position.set(0, .068, -.035); this.reel.add(top);
      if (kind === 'electric') {
        const box = new THREE.Mesh(new THREE.BoxGeometry(.085, .05, .09), body); box.position.set(0, .03, -.035); this.reel.add(box);
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(.05, .03), new THREE.MeshBasicMaterial({ color: '#7cf0a0' })); scr.position.set(0, .057, -.035); scr.rotation.x = -Math.PI / 2; this.reel.add(scr);
      }
      this.handle.position.set(.05, .03, -.035); this.handle.rotation.set(0, 0, -Math.PI / 2);
    }
    while (this.handle.children.length) this.handle.remove(this.handle.children[0]);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(.008, .085, .012), gold); arm.position.y = .0; this.handle.add(arm);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(.011, .011, .026, 10), S('#151515', .7)); knob.rotation.x = Math.PI / 2; knob.position.set(0, .04, .016); this.handle.add(knob);
    const knob2 = knob.clone(); knob2.position.y = -.04; this.handle.add(knob2);
    this.reel.add(this.handle);
    if (this.handR) this.reel.add(this.handR);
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
    this.rodRoot.position.set(.11, -.42, -.36);
    this.rodRoot.rotation.set(-(Math.PI / 2 - this.pitch), this.yaw, -.08);
    this.rodRoot.updateMatrixWorld(true);
    let dir = new THREE.Vector3(0, 0, -1);
    if (pullDirWorld) {
      const inv = new THREE.Matrix4().copy(this.rodRoot.matrixWorld).invert();
      dir = pullDirWorld.clone().transformDirection(inv);
    }
    const axis = new THREE.Vector3(0, 1, 0);
    const perp = dir.clone().sub(axis.clone().multiplyScalar(dir.dot(axis)));
    const amt = Math.min(1.25, load) * (0.55 + softness * .6);
    this.bendAmt += (amt - this.bendAmt) * Math.min(1, dt * 12);
    this.bendLocal.copy(perp).multiplyScalar(this.bendAmt * this.rodLen * .62);
    this.vib *= Math.pow(.02, dt);
    const vib = this.vib * Math.sin(t * 55) * .04;
    const L = this.rodLen;
    for (let i = 0; i <= this.N; i++) {
      const s = i / this.N; const def = s * s * (3 - s) / 2;
      const p = this.pts[i]; p.set(0, .15 + s * (L - .15), 0).addScaledVector(this.bendLocal, def);
      const along = p.clone().sub(new THREE.Vector3(0, .15, 0)); const len0 = s * (L - .15);
      if (along.length() > 1e-4 && len0 > 0) { along.setLength(len0 * (1 - this.bendAmt * .06 * s)); p.copy(along).add(new THREE.Vector3(0, .15, 0)); }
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
      if (i % 3 === 2) { const g = this.guides[gi++]; g.position.copy(b).add(new THREE.Vector3(.012, 0, 0).applyQuaternion(m.quaternion)); g.quaternion.copy(m.quaternion); g.rotateY(Math.PI / 2); }
    }
    this.rodRoot.localToWorld(this.tipWorld.copy(this.pts[this.N]));
    // 릴 핸들 회전
    this.crank += reelSpeed * dt * 9;
    this.handle.rotation.x = this.crank;
    if (this.spool) { if (this.reelKind === 'spin') this.spool.rotation.y = this.crank * 0.2; else this.spool.rotation.x = this.crank * 1.6; }
    // 손 위치
    this.handL.position.set(-.01, .1, .03); this.handL.rotation.set(-Math.PI / 2 + .2, 0, Math.PI / 2 + .2);
    const hp = new THREE.Vector3(0, .04, .016).applyEuler(this.handle.rotation).add(this.handle.position);
    this.handR.position.copy(hp).add(new THREE.Vector3(.04, -.02, .05));
    this.handR.rotation.set(-1.1 + Math.sin(this.crank) * .25, -.6, .3);
    // 전완: 손목 → 팔꿈치
    this.root.updateMatrixWorld(true);
    const arm = (m: THREE.Mesh, hand: THREE.Group, elbow: THREE.Vector3) => {
      const w = new THREE.Vector3(); (hand.userData.wrist as THREE.Object3D).getWorldPosition(w); this.root.worldToLocal(w);
      const d = elbow.clone().sub(w); const l = d.length(); m.position.copy(w); m.scale.set(1, l, 1); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    };
    arm(this.armL, this.handL, new THREE.Vector3(-.16, -.78, -.02)); arm(this.armR, this.handR, new THREE.Vector3(.3, -.74, .02));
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
        c.set(PE_COLORS[Math.floor((lineOut - (1 - s) * Math.min(lineOut, tip.distanceTo(end))) / 10 + 50) % 5] || '#fff');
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
