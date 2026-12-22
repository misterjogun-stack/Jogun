/* 1인칭 손: 관절이 있는 실제 손 모델(WebXR Input Profiles generic-hand, MIT © 2019 Amazon)을 낚시 자세로 굽혀 쓴다.
   손 로컬 좌표: x = 손가락이 늘어선 방향(엄지: 오른손 -x, 왼손 +x), y = 손등, z = 손목 쪽 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const X = new THREE.Vector3(1, 0, 0);
const CHAIN = (f: string) => ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map(s => `${f}-finger-${s}`);
const THUMB = ['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip'];
export type Pose = 'rod' | 'knob';

export async function loadHand(side: 'r' | 'l', pose: Pose) {
  const gltf = await new GLTFLoader().loadAsync(`/models/hand_${side}.glb`);
  const root = gltf.scene; root.updateMatrixWorld(true);
  let mesh!: THREE.SkinnedMesh; root.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh; });
  const B: Record<string, THREE.Object3D> = {}; for (const b of mesh.skeleton.bones) B[b.name] = b;
  const R = new THREE.Matrix4();
  if (side === 'r') R.set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1); else R.set(0, 0, -1, 0, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1);
  const Rq = new THREE.Quaternion().setFromRotationMatrix(R);
  for (const b of mesh.skeleton.bones) { b.position.applyMatrix4(R); b.quaternion.premultiply(Rq); }
  /* 관절 i 를 축으로 그 아래 마디를 모두 돌린다(모델의 관절은 부모-자식이 아니라 형제라서 직접 계산) */
  const turn = (names: string[], i: number, q: THREE.Quaternion) => {
    const c = B[names[i]].position.clone();
    for (let k = i; k < names.length; k++) { const b = B[names[k]]; b.quaternion.premultiply(q); if (k > i) b.position.sub(c).applyQuaternion(q).add(c); }
  };
  const curl = (f: string, a: number[]) => { const n = CHAIN(f); for (let i = 3; i >= 1; i--) turn(n, i, new THREE.Quaternion().setFromAxisAngle(X, -a[i - 1])); };
  const P = (n: string) => B[n].position;
  /* 엄지: 끝이 목표점에 닿도록 관절마다 조금씩 돌린다 */
  const reach = (names: string[], target: THREE.Vector3, limit: number[]) => {
    const used = limit.map(() => 0);
    for (let it = 0; it < 12; it++) for (let i = limit.length - 1; i >= 0; i--) {
      const c = P(names[i]), a = P(names[names.length - 1]).clone().sub(c).normalize(), t = target.clone().sub(c).normalize();
      const ang = Math.min(a.angleTo(t), limit[i] - used[i], .2); if (ang <= 1e-3) continue;
      const ax = a.cross(t); if (ax.lengthSq() < 1e-10) continue; used[i] += ang;
      turn(names, i, new THREE.Quaternion().setFromAxisAngle(ax.normalize(), ang));
    }
  };
  const grip = new THREE.Vector3();
  if (pose === 'rod') {
    curl('index', [1.15, 1.45, .8]); curl('middle', [1.3, 1.5, .8]); curl('ring', [1.35, 1.5, .8]); curl('pinky', [1.4, 1.5, .85]);
    /* 쥔 대의 중심 = 검지·중지·약지가 만드는 고리의 가운데 */
    for (const f of ['index', 'middle', 'ring']) for (const n of CHAIN(f).slice(1)) grip.add(P(n));
    grip.divideScalar(12); grip.y -= .0045;
    reach(THUMB, new THREE.Vector3(P('index-finger-phalanx-proximal').x - .012, grip.y - .018, grip.z - .004), [.7, .7, .7]);
  } else {
    curl('index', [.75, 1.0, .5]); curl('middle', [1.15, 1.45, .8]); curl('ring', [1.3, 1.5, .85]); curl('pinky', [1.4, 1.5, .85]);
    const t = P('index-finger-tip').clone(); t.y -= .006; reach(THUMB, t, [.9, .8, .8]);
    grip.copy(P('index-finger-tip')).add(P('thumb-tip')).multiplyScalar(.5);
  }
  mesh.material = new THREE.MeshPhysicalMaterial({ color: '#c6906e', roughness: .56, sheen: .45, sheenColor: new THREE.Color('#ffb592'), sheenRoughness: .6, clearcoat: .08, clearcoatRoughness: .5 });
  mesh.frustumCulled = false; mesh.castShadow = false;
  root.userData.dynamic = true;
  return { model: root, grip, wrist: P('wrist').clone() };
}
