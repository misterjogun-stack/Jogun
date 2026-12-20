// 소품(등대·쿨러·배 등) GLB: 필요할 때 한 번만 불러와 복제해서 쓴다. 못 불러오면 null → 기존 그림 모델 그대로 사용
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder as any);
const cache: Record<string, Promise<THREE.Group | null>> = {};

// 원본을 한 번만 읽어 둔다 (바닥 y=0, 가운데 정렬)
function base(name: string): Promise<THREE.Group | null> {
  return cache[name] ||= (async () => {
    try {
      const g = await loader.loadAsync(`./models/${name}.glb`); const root = g.scene;
      root.traverse((o: any) => { if (o.isMesh) { o.castShadow = false; const m = o.material; if (m && 'metalness' in m) m.metalness = Math.min(m.metalness, .3); } });
      const box = new THREE.Box3().setFromObject(root); const c = box.getCenter(new THREE.Vector3());
      root.position.set(-c.x, -box.min.y, -c.z);
      const w = new THREE.Group(); w.add(root); return w;
    } catch { return null; }
  })();
}
export type PropAxis = 'x' | 'y' | 'z' | 'max';
// name 모델을 axis 방향 길이가 size가 되도록 키워서 돌려준다
export async function makeProp(name: string, size: number, axis: PropAxis = 'max'): Promise<THREE.Group | null> {
  const b = await base(name); if (!b) return null;
  const inst = b.clone(true); const bx = new THREE.Box3().setFromObject(inst); const s = bx.getSize(new THREE.Vector3());
  const L = axis === 'max' ? Math.max(s.x, s.y, s.z) : s[axis];
  const out = new THREE.Group(); out.add(inst); out.scale.setScalar(size / Math.max(L, 1e-4)); return out;
}
