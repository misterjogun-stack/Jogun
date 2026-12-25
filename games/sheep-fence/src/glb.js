// Licensed models (assets/glb/*.glb, made by tools/import_models.mjs from assets/licensed/**): loading,
// size and facing normalisation, and animated rigs for the animals.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as skClone } from 'three/examples/jsm/utils/SkeletonUtils.js';

export const GLB_NAMES = ['husky', 'fox', 'shiba', 'corgi', 'wolf', 'sheep', 'butterfly',
  'barn', 'hay', 'fence', 'gate', 'tree_round', 'pine', 'apple_tree', 'palm', 'bush', 'hedge', 'rock_0', 'rock_1', 'rock_2',
  'islet_0', 'islet_1', 'islet_2', 'fern', 'flower_bush', 'grass', 'lily',
  'bone', 'cowbell', 'scarecrow', 'hat', 'bow', 'shades', 'crown',
  'post', 'rail', 'tree_b', 'tree_c', 'birch', 'palm_b', 'palm_c', 'bush_b', 'plant_big', 'flower_group', 'flower_bushes', 'grass_b', 'tall_grass', 'mushroom', 'shelf_mushroom'];

export async function loadGLBs(base, onEach) {
  const loader = new GLTFLoader(), out = {};
  let n = 0;
  await Promise.all(GLB_NAMES.map(async (name) => {
    out[name] = await loader.loadAsync(base + name + '.glb');
    onEach?.(++n, GLB_NAMES.length);
  }));
  return out;
}

const V = new THREE.Vector3(), V2 = new THREE.Vector3();
// the box of what is drawn, skinned meshes in their rest pose
function boxOf(root) {
  root.updateMatrixWorld(true);
  const b = new THREE.Box3();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) { o.getVertexPosition(i, V); b.expandByPoint(V.applyMatrix4(o.matrixWorld)); }
  });
  return b;
}

/* ------------------------------------------------------------ static models: geometry baked into game units */
// fit: which size to match ('h' height, 'w' widest footprint side, 'len' along z, 'x' along x), size: that size.
// yaw turns the model first; sy stretches height afterwards; sink lowers it into the ground (in game units).
export function staticParts(gltf, { fit = 'h', size = 1, yaw = 0, sy = 1, sink = 0 } = {}) {
  const root = gltf.scene;
  root.updateMatrixWorld(true);
  const R = new THREE.Matrix4().makeRotationY(yaw), parts = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (g.attributes[k].isInterleavedBufferAttribute) g.setAttribute(k, g.attributes[k].clone());
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(R, o.matrixWorld));
    parts.push({ geo: g, mat: o.material });
  });
  const b = new THREE.Box3();
  for (const p of parts) { p.geo.computeBoundingBox(); b.union(p.geo.boundingBox); }
  const s = b.getSize(V), c = b.getCenter(V2);
  const have = fit === 'h' ? s.y : fit === 'len' ? s.z : fit === 'x' ? s.x : Math.max(s.x, s.z);
  const k = size / have;
  const M = new THREE.Matrix4().makeScale(k, k * sy, k).multiply(new THREE.Matrix4().makeTranslation(-c.x, -b.min.y - sink / k / sy, -c.z));
  for (const p of parts) { p.geo.applyMatrix4(M); p.geo.computeBoundingSphere(); p.geo.computeBoundingBox(); p.m = new THREE.Matrix4(); }
  return parts;
}

/* ------------------------------------------------------------ animated animals */
const isUnder = (bone, name) => { for (let b = bone; b; b = b.parent) if (b.name === name) return true; return false; };
// every vertex the head carries, in world space: skinned ones by their strongest bone,
// and whole meshes hung under the head bone (some chibi models keep the head rigid)
function headVerts(src, cb, face = false) {
  let n = 0;
  const put = cb; cb = (v) => { n++; put(v); };
  src.traverse((o) => {
    if (!o.isMesh) return;
    if (!o.isSkinnedMesh) {
      if (!isUnder(o, 'Head')) return;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) cb(V.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld));
      return;
    }
    const inHead = o.skeleton.bones.map((b) => isUnder(b, 'Head') || (face && /Ear|Eye|Mouth|Jaw/.test(b.name)));
    const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
    for (let i = 0; i < si.count; i++) {
      let best = 0, bw = -1;
      for (let j = 0; j < 4; j++) { const w = sw.getComponent(i, j); if (w > bw) { bw = w; best = si.getComponent(i, j); } }
      if (inHead[best]) { o.getVertexPosition(i, V); cb(V.applyMatrix4(o.matrixWorld)); }
    }
  });
  if (!n && !face) headVerts(src, put, true); // some rigs keep the face parts beside the head bone, not under it
}
// measured once per model: how to turn it to face +z, stand on y=0 and match the game's size,
// where its head is, and how the head bone sits so things can be worn on it
export function rigTemplate(gltf, { fit = 'len', size = 1, clips = {}, walkV = 1, runV = 2.6, runFromWalk = 0, yaw: yawFix = null, eye = 0.6 }) {
  const src = gltf.scene;
  src.updateMatrixWorld(true);
  const all = boxOf(src), headBox = new THREE.Box3();
  headVerts(src, (v) => headBox.expandByPoint(v));
  const hc = headBox.getCenter(new THREE.Vector3()), bc = all.getCenter(new THREE.Vector3());
  const yaw = yawFix ?? (headBox.isEmpty() ? 0 : Math.atan2(hc.x - bc.x, hc.z - bc.z));
  // the same wrapping every rig gets: outer (the game moves this) > inner (turn + scale) > the model
  const wrap = (model) => {
    const inner = new THREE.Group();
    inner.add(model);
    model.position.set(-bc.x, -all.min.y, -bc.z);
    inner.rotation.y = -yaw;
    const outer = new THREE.Group();
    outer.add(inner);
    return { outer, inner };
  };
  const { outer, inner } = wrap(src);
  const rb = boxOf(outer), rs = rb.getSize(new THREE.Vector3());
  const k = size / (fit === 'h' ? rs.y : fit === 'len' ? rs.z : Math.max(rs.x, rs.z));
  inner.scale.setScalar(k);
  outer.updateMatrixWorld(true);
  const fb = boxOf(outer);
  // head box in game units (taken again after scaling), and the head bone's rest matrix in the same space
  const hb = new THREE.Box3(), hv = [];
  headVerts(src, (v) => { hb.expandByPoint(v); hv.push(v.clone()); });
  // the front of the face at eye height (a share of the way up the head, near the middle): where glasses sit
  const eyeY = hb.min.y + (hb.max.y - hb.min.y) * eye, band = (hb.max.y - hb.min.y) * 0.08, mid = (hb.max.x - hb.min.x) * 0.2, cx = (hb.min.x + hb.max.x) / 2;
  let eyeZ = -Infinity;
  for (const v of hv) if (Math.abs(v.y - eyeY) < band && Math.abs(v.x - cx) < mid) eyeZ = Math.max(eyeZ, v.z);
  if (!isFinite(eyeZ)) eyeZ = hb.max.z;
  const tailBone = src.getObjectByName('Tail1') || src.getObjectByName('Tail');
  const tq = new THREE.Quaternion(); if (tailBone) tailBone.matrixWorld.decompose(V, tq, V2);
  const tailUp = new THREE.Vector3(0, 1, 0).applyQuaternion(tq.invert()).normalize();
  const headBone = src.getObjectByName('Head');
  const B = headBone ? headBone.matrixWorld.clone() : new THREE.Matrix4();
  const q = new THREE.Quaternion(); B.decompose(V, q, V2);
  const qi = q.clone().invert();
  // the mesh's own units, for the surface-detail shaders (fur clumps, spots) that read raw positions
  const gb = new THREE.Box3();
  src.traverse((o) => { if (o.isSkinnedMesh) { o.geometry.computeBoundingBox(); gb.union(o.geometry.boundingBox); } });
  const geoK = gb.isEmpty() ? 1 : fb.getSize(V).length() / gb.getSize(V2).length();
  // put the source back as it came
  inner.remove(src); src.position.set(0, 0, 0); src.updateMatrixWorld(true);
  const byName = (n) => n && gltf.animations.find((a) => a.name === n);
  const tracks = (clip) => clip && clip.clone(); // the clips run in place (checked): no root travel to strip
  return {
    gltf, yaw, k, bc, minY: all.min.y, size: fb.getSize(new THREE.Vector3()), headBox: hb, eyeY, eyeZ, headBind: B, headInv: B.clone().invert(),
    latAxis: new THREE.Vector3(1, 0, 0).applyQuaternion(qi).normalize(), upAxis: new THREE.Vector3(0, 1, 0).applyQuaternion(qi).normalize(),
    geoK, walkV, runV, runFromWalk, tailUp, tailName: tailBone ? tailBone.name : null,
    clips: { idle: tracks(byName(clips.idle)), walk: tracks(byName(clips.walk)), run: tracks(byName(clips.run)), eat: tracks(byName(clips.eat)), fly: tracks(byName(clips.fly)) },
  };
}

const QA = new THREE.Quaternion(), QB = new THREE.Quaternion();
export class Rig {
  // mats(material) -> the material this rig should draw with (breed colours, game shading)
  constructor(T, mats) {
    this.T = T;
    this.model = skClone(T.gltf.scene);
    this.inner = new THREE.Group();
    this.inner.add(this.model);
    this.model.position.set(-T.bc.x, -T.minY, -T.bc.z);
    this.inner.rotation.y = -T.yaw;
    this.inner.scale.setScalar(T.k);
    this.obj = new THREE.Group();
    this.obj.add(this.inner);
    this.model.traverse((o) => {
      if (!o.isMesh) return;
      o.material = mats(o.material);
      o.castShadow = true; o.receiveShadow = true;
      o.frustumCulled = false; // the rest-pose bounds don't follow the legs
    });
    this.head = this.model.getObjectByName('Head');
    this.headQ = this.head ? this.head.quaternion.clone() : null;
    this.tail = T.tailName ? this.model.getObjectByName(T.tailName) : null;
    this.tailQ = this.tail ? this.tail.quaternion.clone() : null;
    this.mixer = new THREE.AnimationMixer(this.model);
    this.acts = {};
    for (const [k, c] of Object.entries(T.clips)) if (c) { const a = this.mixer.clipAction(c); a.play(); a.setEffectiveWeight(0); this.acts[k] = a; }
    if (!this.acts.run && this.acts.walk && T.runFromWalk) { // no running clip: the walk, sped up
      const a = this.mixer.clipAction(T.clips.walk.clone()); a.play(); a.setEffectiveWeight(0); this.acts.run = a;
    }
    this.w = { idle: 1, walk: 0, run: 0, eat: 0, fly: 0 };
    this.mixer.update(Math.random() * 3);
  }
  // v: ground speed in game units per second; s: the rig's scale in the world; eat: head down grazing
  update(dt, v, s = 1, { eat = false, fly = false, rate = 1 } = {}) {
    const T = this.T, A = this.acts;
    if (this.head) this.head.quaternion.copy(this.headQ); // a bone no clip moves must not keep last frame's nod
    if (this.tail) this.tail.quaternion.copy(this.tailQ);
    const u = v / Math.max(0.01, s); // speed in the model's own lengths
    const run = A.run ? THREE.MathUtils.smoothstep(u, T.walkV * 1.15, T.runV * 0.85) : 0;
    const move = THREE.MathUtils.smoothstep(u, 0.04, 0.35);
    const want = { idle: (1 - move) * (eat && A.eat ? 0 : 1), eat: (1 - move) * (eat && A.eat ? 1 : 0), walk: move * (1 - run), run: move * run, fly: fly ? 1 : 0 };
    if (fly) { want.idle = 0; want.eat = 0; want.walk = 0; want.run = 0; }
    const kk = Math.min(1, dt * 8);
    for (const k in A) {
      this.w[k] += ((want[k] || 0) - this.w[k]) * kk;
      A[k].setEffectiveWeight(this.w[k]);
    }
    if (A.walk) A.walk.timeScale = THREE.MathUtils.clamp(u / T.walkV, 0.55, 2.2) * rate;
    if (A.run) A.run.timeScale = THREE.MathUtils.clamp(u / T.runV, 0.6, 2.0) * (T.runFromWalk || 1) * rate;
    if (A.fly) A.fly.timeScale = rate;
    this.mixer.update(dt);
  }
  // after update: wag (radians side to side) on top of the clip's tail
  wag(a) { if (this.tail && a) this.tail.quaternion.multiply(QA.setFromAxisAngle(this.T.tailUp, a)); }
  // nod (positive: nose down) and turn the head on top of whatever the clip is doing
  look(pitch = 0, yaw = 0) {
    if (!this.head) return;
    QA.setFromAxisAngle(this.T.upAxis, yaw); QB.setFromAxisAngle(this.T.latAxis, pitch);
    this.head.quaternion.multiply(QA).multiply(QB);
  }
  // something to wear: placed in the rig's own space (game units, model facing +z), carried by the head bone
  wear(obj) {
    if (!this.head) return null;
    const h = new THREE.Group();
    h.matrixAutoUpdate = false;
    h.matrix.copy(this.T.headInv); // the head bone's rest matrix, measured in the rig's space, undone
    h.add(obj);
    this.head.add(h);
    return h;
  }
  dispose() { this.mixer.stopAllAction(); this.mixer.uncacheRoot(this.model); }
}
