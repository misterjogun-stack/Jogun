// v79: 장소별 추가 모델(배·부두·소품·해변생물·NPC·상어/고래)을 출항 뒤에 필요한 것만 불러온다.
// 시작 화면에서는 아무것도 받지 않는다(manifest 없음, 이 모듈의 로더는 build() 호출 때만 동작).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder as any);
type Loaded = { scene: THREE.Group; animations: THREE.AnimationClip[] };
const cache = new Map<string, Promise<Loaded | null>>();
export const xBytes = { n: 0 };
export function loadX(name: string): Promise<Loaded | null> {
  let p = cache.get(name);
  if (!p) { xBytes.n++; p = loader.loadAsync(`./models/x/${name}.glb`).then(g => ({ scene: g.scene, animations: g.animations })).catch(() => null); cache.set(name, p); }
  return p;
}
export type Axis = 'x' | 'y' | 'z' | 'max';
export interface Placed { g: THREE.Group; inner: THREE.Object3D; clips: THREE.AnimationClip[]; mixer?: THREE.AnimationMixer; }
/* name 모델을 axis 방향 길이가 size가 되도록 키워 바닥(y=0)·가운데 정렬로 돌려준다 */
export async function putX(name: string, size: number, axis: Axis = 'max', opt: { shadow?: boolean; tint?: string; only?: (o: THREE.Object3D) => boolean } = {}): Promise<Placed | null> {
  const L = await loadX(name); if (!L) return null;
  const inner = SkeletonUtils.clone(L.scene) as THREE.Group;
  if (opt.only) { const drop: THREE.Object3D[] = []; inner.traverse((o: any) => { if (o.isMesh && !opt.only!(o)) drop.push(o); }); for (const o of drop) o.removeFromParent(); }
  inner.traverse((o: any) => {
    if (o.isMesh) {
      o.castShadow = !!opt.shadow; o.receiveShadow = false; o.frustumCulled = true; /* v91: 화면 밖 모델은 그리지 않음(아이폰 부담 절감) */
      const m = o.material; if (m && 'metalness' in m) { m.metalness = Math.min(m.metalness, .3); m.envMapIntensity = .7; }
    }
  });
  inner.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(inner); const c = box.getCenter(new THREE.Vector3()); const s = box.getSize(new THREE.Vector3());
  inner.position.set(-c.x, -box.min.y, -c.z);
  const g = new THREE.Group(); g.add(inner);
  const len = axis === 'max' ? Math.max(s.x, s.y, s.z) : s[axis];
  g.scale.setScalar(size / Math.max(len, 1e-4));
  return { g, inner, clips: L.animations };
}
