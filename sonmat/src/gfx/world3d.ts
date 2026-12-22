// 3D 월드 — 렌더러 · 하늘/바다 · 배 · 조명(시간·날씨) · 배 흔들림
import * as THREE from 'three';
import { makeSky, makeOcean, skyUniforms, syncWaves, WaveField, skyPalette, glowSprite } from './sea';
import { makeBoat, Boat, makeAngler } from './boat';
import { makeScenery, Scenery, makeGulls, makeRain, makeSnow } from './scenery';
import { Tackle } from './tackle';
import { Location } from '../data/world';
import { Weather } from '../core/conditions';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { Decor } from './decor';
import { putX } from './extras';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

// 컬러 그레이딩 — 채도·대비·스플릿 톤·비네팅 (톤매핑 전, 선형 HDR)
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uSat: { value: 1.12 }, uCon: { value: 1.06 }, uVig: { value: .32 }, uLift: { value: new THREE.Vector3(.97, 1.0, 1.04) }, uGain: { value: new THREE.Vector3(1.04, 1.0, .96) }, uRes: { value: new THREE.Vector2(1024, 1024) }, uSharp: { value: .35 }, uGrain: { value: .018 }, uTime: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uSat; uniform float uCon; uniform float uVig; uniform vec3 uLift; uniform vec3 uGain; uniform vec2 uRes; uniform float uSharp; uniform float uGrain; uniform float uTime; varying vec2 vUv;
  void main(){
    vec2 px = 1.0 / uRes; vec2 cd = (vUv - 0.5);
    vec3 c = max(texture2D(tDiffuse, vUv).rgb, 0.0);
    // 가장자리로 갈수록 아주 약한 색번짐(렌즈 느낌)
    float ca = dot(cd, cd) * 1.6; c.r = max(texture2D(tDiffuse, vUv + cd * ca * 0.004).r, 0.0); c.b = max(texture2D(tDiffuse, vUv - cd * ca * 0.004).b, 0.0);
    // 선명도(언샤프 마스크)
    vec3 bl = (texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb + texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb) * 0.25;
    c += clamp(c - max(bl, 0.0), -0.25, 0.25) * uSharp;
    c = max(c, 0.0);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = max(mix(vec3(l), c, uSat), 0.0);
    c = 0.18 * pow(c / 0.18 + 1e-5, vec3(uCon));
    c *= mix(uLift, uGain, smoothstep(0.02, 0.9, l));
    vec2 d = (vUv - 0.5) * vec2(1.0, 1.15);
    c *= clamp(1.0 - uVig * dot(d, d) * 2.4, 0.0, 1.0);
    // 필름 입자: 색 띠(밴딩)를 없애고 사진 같은 질감을 준다
    float gn = fract(sin(dot(vUv * uRes + uTime, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    c *= 1.0 + gn * uGrain * (0.4 + 1.2 * (1.0 - clamp(l * 3.0, 0.0, 1.0)));
    if (!(c.r == c.r && c.g == c.g && c.b == c.b)) c = vec3(0.0);
    gl_FragColor = vec4(min(c, vec3(64.0)), 1.0);
  }`,
};

const FACING: Record<string, number> = { west: 265, south: 200, far: 210, jeju: 195, east: 95 };
const D2R = Math.PI / 180;
function dayOfYear(d: Date) { return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 864e5); }
function celestial(date: Date, hour: number, offsetDeg = 0, decOverride?: number) {
  const dec = (decOverride ?? 23.44 * Math.sin(2 * Math.PI * (284 + dayOfYear(date)) / 365)) * D2R;
  const lat = 35 * D2R; const H = ((hour - 12.5) * 15 - offsetDeg) * D2R;
  const sinEl = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H);
  const el = Math.asin(sinEl);
  const az = Math.atan2(-Math.cos(dec) * Math.sin(H), Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(H));
  return { el, az };
}


export const CHARS: Record<string, { name: string; vest: string; cap: string; jk: string; scale: number; eye: number; hair?: number; hairCol?: string }> = {
  man: { name: '남자', vest: '#ff6a2b', cap: '#1b2a3a', jk: '#34485c', scale: 1, eye: 0 },
  woman: { name: '여자', vest: '#ffd23f', cap: '#7a2f4a', jk: '#5a3d6e', scale: .95, eye: -.08, hair: .3, hairCol: '#2a1a14' },
  kid: { name: '어린이', vest: '#35c4ff', cap: '#ff5c8a', jk: '#3a8f4e', scale: .8, eye: -.3 },
  elder: { name: '어르신', vest: '#ff8a2b', cap: '#e8e4d8', jk: '#6b6f74', scale: .97, eye: -.05 },
};
/* 배 모양: model=GLB, size=길이(m), ry=방향, dx/dy/dz=배치, sx/sz=서는 자리, deck=예비 갑판 높이 */
export const SKINS: Record<string, { name: string; model: string; size: number; ry: number; dx: number; dy: number; dz: number; sx: number; sz: number; deck: number }> = {
  schooner: { name: '돛단어선', model: 'boat_schooner', size: 12, ry: 0, dx: 0, dy: -.4, dz: 0, sx: -.8, sz: 1.5, deck: 1 },
  dinghy: { name: '고무보트', model: 'boat_dinghy', size: 5, ry: 0, dx: 0, dy: -.3, dz: 0, sx: -.5, sz: .8, deck: .3 },
};
export class World {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera: THREE.PerspectiveCamera;
  skyU = skyUniforms(); sky: THREE.Mesh; ocean!: THREE.Mesh; oceanU: any; wf = new WaveField();
  boat: Boat; scenery: Scenery | null = null; gulls = makeGulls(4); rain = makeRain(); snow = makeSnow();
  sun = new THREE.DirectionalLight('#fff', 2); hemi = new THREE.HemisphereLight('#bcd', '#123', .8);
  body = new THREE.Object3D(); head = new THREE.Object3D(); tackle = new Tackle(); rodSide = 0; fightLean = 0; fishSide = 0; zoom = 1; playerArm: THREE.Group | null = null;
  pmrem: THREE.PMREMGenerator; envScene = new THREE.Scene(); envRT: THREE.WebGLRenderTarget | null = null; envTimer = 0;
  roll = 0; pitch = 0; heave = 0; rollV = 0; pitchV = 0;
  shoreAnglers: ReturnType<typeof makeAngler>[] = []; underwater = false; turn = 0; vivid = 0; facing = 0; night = 0; day = 1; sunEl = 0; quality = 1; loc: Location | null = null;
  lookYaw = 0; lookPitch = -.12; yawS = 0; pitchS = -.12; camMode: 'title' | 'fp' | 'tp' | 'wide' | 'drive' = 'title'; view: 'fp' | 'tp' | 'wide' = 'fp'; playerModel!: THREE.Group; pierLamp!: THREE.Group; pierLampOn = 0; camPos = new THREE.Vector3(); titleT = 0;
  moving = 0; shake = 1; weather: Weather | null = null; t = 0;
  horizon = new THREE.Color(); deepCol = new THREE.Color(); waterCol = new THREE.Color();
  landDim = 1; fovBase = 66; punch = 0; composer: EffectComposer | null = null; bloom: UnrealBloomPass | null = null; grade: ShaderPass | null = null; pr = 1; postOK = false; shT = 0; mist: THREE.Sprite[] = []; platform: 'boat' | 'pier' = 'boat'; pierRoot = new THREE.Object3D();

  constructor(canvas: HTMLCanvasElement, quality: number) {
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality >= 2, powerPreference: 'high-performance', alpha: false });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    const ex = this.renderer.extensions; this.postOK = this.renderer.capabilities.isWebGL2 && (ex.has('EXT_color_buffer_float') || ex.has('EXT_color_buffer_half_float'));
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const sc = this.sun.shadow.camera as THREE.OrthographicCamera; sc.left = -8.5; sc.right = 8.5; sc.top = 8.5; sc.bottom = -8.5; sc.near = 1; sc.far = 90;
    this.sun.shadow.bias = -.0004; this.sun.shadow.normalBias = .03;
    this.camera = new THREE.PerspectiveCamera(65, 1, .03, 14000);
    this.scene.fog = new THREE.FogExp2('#9fb6c8', .00025);
    this.sky = makeSky(this.skyU); this.scene.add(this.sky);
    const envSky = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), this.sky.material as THREE.Material); this.envScene.add(envSky);
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.buildOcean();
    this.boat = makeBoat(); this.scene.add(this.boat.group);
    this.scene.add(this.sun, this.sun.target, this.hemi, this.gulls.group, this.rain.mesh, this.snow.mesh);
    // 1인칭 몸 — 좌현 7번 자리
    this.body.position.set(-1.22, 2.62, 1.55); this.body.rotation.y = Math.PI / 2;
    this.boat.group.add(this.body); this.body.add(this.head); this.body.add(this.tackle.root);
    // 3인칭용 내 몸 (팔·낚싯대는 1인칭 장비를 그대로 씀)
    { const a = makeAngler('#ff6a2b', '#1b2a3a', '#34485c'); a.rodPivot.visible = false; this.playerArm = a.arm; this.playerModel = a.g; /* 팔은 남기고(내 낚싯대 손잡이를 잡는 위치), 모델 자체 낚싯대만 숨김 */ a.g.position.set(0, -1.62, .12); a.g.visible = false; this.body.add(a.g); }
    // 방파제 휴대용 집어등 (삼각대 + LED 헤드 + 스포트라이트)
    { const g = new THREE.Group(); const metal = new THREE.MeshStandardMaterial({ color: '#2a2d31', metalness: .6, roughness: .4 });
      for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, 1.5, 6), metal); const a = i / 3 * Math.PI * 2; l.position.set(Math.cos(a) * .25, .7, Math.sin(a) * .25); l.rotation.set(Math.sin(a) * .35, 0, -Math.cos(a) * .35); g.add(l); }
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .8, 8), metal); pole.position.y = 1.7; g.add(pole);
      const head = new THREE.Mesh(new THREE.BoxGeometry(.32, .2, .12), metal); head.position.set(-.05, 2.1, 0); head.rotation.z = -.7; g.add(head);
      const led = new THREE.Mesh(new THREE.PlaneGeometry(.28, .16), new THREE.MeshBasicMaterial({ color: '#d8ffe8' })); led.position.set(-.1, 2.06, 0); led.rotation.set(0, -Math.PI / 2, -.7); g.add(led); g.userData.led = led;
      const sp = new THREE.SpotLight('#c8ffe0', 0, 40, .55, .5, 1.2); sp.position.set(-.1, 2.06, 0); sp.target.position.set(-7, -3, 0); g.add(sp, sp.target); g.userData.sp = sp;
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: (this.tackle.floatGlow.material as THREE.SpriteMaterial).map, color: '#c8ffe0', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 })); gl.scale.setScalar(1.4); gl.position.copy(led.position); g.add(gl); g.userData.gl = gl;
      g.position.set(-1.3, 3.0, -1.6); g.visible = false; this.pierRoot.add(g); this.pierLamp = g; }
    this.scene.add(this.tackle.line, this.tackle.rig, this.tackle.net, this.tackle.float, this.tackle.floatLeader);
    this.body.add(this.tackle.board); this.tackle.board.position.set(.12, -1.56, -.24);
    this.scene.add(this.pierRoot); this.decor = new Decor(this.scene, this.pierRoot);
    this.wf.set(.6, 0);
    // 해무: 배 주변을 흘러가는 큰 안개 덩어리
    for (let i = 0; i < 16; i++) { const m = glowSprite('#dfe6ea', 1, 0); const a = Math.random() * 6.28, r = 18 + Math.random() * 140;
      const sc = 40 + Math.random() * 80; m.scale.set(sc * 1.8, sc * .5, 1); m.position.set(Math.cos(a) * r, sc * .25 + .3 + Math.random() * 3, Math.sin(a) * r);
      (m.material as THREE.SpriteMaterial).blending = THREE.NormalBlending; (m.material as THREE.SpriteMaterial).depthWrite = false; m.renderOrder = 3; this.scene.add(m); this.mist.push(m); }
    this.shadowize();
    this.applyQuality();
  }
  // 그림자 받기/드리우기 지정 (발광·스프라이트·투명 유리 제외)
  shadowize(root: THREE.Object3D = this.boat.group) {
    root.traverse((o: any) => {
      if (!o.isMesh || o.isSprite) return; const m = o.material; if (!m || m.isMeshBasicMaterial || m.isShaderMaterial || m.isLineMaterial) return;
      o.receiveShadow = true; o.castShadow = o.name !== 'hullInner' && !(m.transparent && m.opacity < .5);
    });
  }
  applyQuality() {
    const q = this.quality;
    const sh = q >= 1; const sz = q >= 2 ? 2048 : 1024;
    if (this.renderer.shadowMap.enabled !== sh || this.sun.shadow.mapSize.x !== sz) {
      this.renderer.shadowMap.enabled = sh; this.sun.castShadow = sh; this.sun.shadow.mapSize.set(sz, sz);
      this.sun.shadow.map?.dispose(); (this.sun.shadow as any).map = null;
      this.scene.traverse((o: any) => { const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach((x: any) => x.needsUpdate = true); });
    }
    this.composer?.dispose(); this.composer = null; this.bloom = null; this.grade = null;
    if (q >= 1 && this.postOK) {
      const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: q >= 2 ? 4 : 2 });
      const c = new EffectComposer(this.renderer, rt);
      c.addPass(new RenderPass(this.scene, this.camera));
      this.grade = new ShaderPass(GradeShader); c.addPass(this.grade);
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .32, .55, 1.0); c.addPass(this.bloom);
      c.addPass(new OutputPass());
      this.composer = c;
    }
    this.resize();
  }
  // 배 위 ↔ 방파제 위
  // 방파제·갯바위의 다른 낚시꾼들 (내 자리 양옆, 바다를 보고 선다)
  placeShore(scene: string) {
    if (!this.shoreAnglers.length) {
      const looks: [string, string, string][] = [['#1e88e5', '#f2f2ee', '#37474f'], ['#e53935', '#263238', '#4e342e'], ['#fdd835', '#1b5e20', '#455a64'], ['#8e24aa', '#ffffff', '#3e2723']];
      for (const [v, c, j] of looks) { const a = makeAngler(v, c, j); a.g.rotation.y = Math.PI / 2; a.facing = Math.PI / 2; a.g.userData.dynamic = true; this.pierRoot.add(a.g); this.shoreAnglers.push(a); }
    }
    const zs = scene === 'rock' ? [7, 13, 21, 30] : scene === 'pierin' ? [-12, 9, 17, 26] : [-15, -8, 9, 17];
    this.shoreAnglers.forEach((a, i) => { a.g.position.set(scene === 'rock' ? -1.45 + (i % 2) * .3 : -1.4, 3.0 - 1.62 + 1.62, zs[i]); a.g.visible = true; });
  }
  setPlatform(p: 'boat' | 'pier') {
    this.platform = p; const pier = p === 'pier';
    this.boat.group.visible = !pier;
    const parent = pier ? this.pierRoot : this.boat.group;
    if (this.body.parent !== parent) parent.add(this.body);
    if (pier) this.body.position.set(-1.05, 3.0 + 1.62, 0); else this.body.position.set(this.skinStand.x, this.skinStand.y, this.skinStand.z);
    this.pierLamp.visible = pier;
    this.body.rotation.set(0, Math.PI / 2, 0);
  }
  buildOcean() {
    if (this.ocean) { this.scene.remove(this.ocean); this.ocean.geometry.dispose(); (this.ocean.material as THREE.Material).dispose(); }
    const o = makeOcean(this.skyU, this.quality); this.ocean = o.mesh; this.oceanU = o.U; this.scene.add(this.ocean);
  }

  /* v81: 내 캐릭터·내 배 고르기 */
  eyeDy = 0; charId = 'man'; skinId = 'default'; skinG: THREE.Group | null = null; skinSeq = 0; skinHidden: THREE.Object3D[] = []; skinStand = new THREE.Vector3(-1.22, 2.62, 1.55); skinDbg = '';
  setChar(id: string) {
    const C = CHARS[id] || CHARS.man; this.charId = CHARS[id] ? id : 'man'; this.eyeDy = C.eye;
    const old = this.playerModel; const vis = old ? old.visible : false; if (old) { this.body.remove(old); old.traverse((o: any) => { o.geometry?.dispose?.(); }); }
    const a = makeAngler(C.vest, C.cap, C.jk); a.rodPivot.visible = false; this.playerArm = a.arm; this.playerModel = a.g; a.g.position.set(0, -1.62, .12); a.g.visible = vis; a.g.scale.setScalar(C.scale);
    if (C.hair) { const h = new THREE.Mesh(new THREE.CapsuleGeometry(.075, C.hair, 4, 10), new THREE.MeshStandardMaterial({ color: C.hairCol, roughness: .9 })); h.position.set(0, 1.62 - C.hair * .3, .085); h.scale.set(1.1, 1, .7); a.g.add(h); }
    this.body.add(a.g);
  }
  async setBoatSkin(id: string) {
    const seq = ++this.skinSeq; this.skinId = id;
    if (this.skinG) { this.boat.group.remove(this.skinG); this.skinG = null; }
    for (const c of this.skinHidden) c.visible = true; this.skinHidden = [];
    const S = SKINS[id];
    if (!S) { this.skinStand.set(-1.22, 2.62, 1.55); if (this.platform === 'boat') this.setPlatform('boat'); return; }
    const p = await putX(S.model, S.size, 'max', { shadow: true }); if (!p || seq !== this.skinSeq) return;
    p.g.rotation.y = S.ry; p.g.position.set(S.dx, S.dy, S.dz); const root = new THREE.Group(); root.add(p.g); root.updateMatrixWorld(true);
    const rc = new THREE.Raycaster(); rc.set(new THREE.Vector3(S.sx, 30, S.sz), new THREE.Vector3(0, -1, 0)); const hit = rc.intersectObject(root, true)[0];
    const deck = hit ? hit.point.y : S.deck; this.skinDbg = `${id} hit=${hit ? hit.point.y.toFixed(2) : 'none'}`;
    for (const c of this.boat.group.children) if (c !== this.body && c.visible) { c.visible = false; this.skinHidden.push(c); }
    this.boat.group.add(root); this.skinG = root; this.shadowize(root);
    this.skinStand.set(S.sx, deck + 1.62, S.sz); if (this.platform === 'boat') this.setPlatform('boat');
  }
  decor!: Decor;
  setLocation(loc: Location, seed: number) {
    this.decor?.clear(); this.loc = loc; this.facing = (FACING[loc.sea] ?? 200);
    if (this.scenery) { this.scene.remove(this.scenery.group); this.scenery.group.traverse((o: any) => { o.geometry?.dispose?.(); }); }
    this.scenery = makeScenery(loc.scene, seed); this.scene.add(this.scenery.group);
    this.waterCol.set(loc.water); this.deepCol.set(loc.deep);
    this.oceanU.uAlpha.value = THREE.MathUtils.clamp(1 - loc.clarity * .018, .52, .96);
  }
  // 오후에 해 높이가 약 11°가 되는 시각 (빠른 낚시 3분 동안 노을로 넘어간다)
  goldenHour(date: Date) { for (let h = 13; h < 20; h += .05) if (celestial(date, h).el / D2R < 11) return h; return 16.5; }
  goldenMode = false; goldK = 0;
  /* v78 몸 동작 레이어: main이 목표값(actT)을 넣으면 부드럽게 따라가 1·3인칭 몸/머리/팔에 같이 적용 */
  actT = { lean: 0, twist: 0, dip: 0, hop: 0, cheer: 0, slump: 0, scoop: 0 }; act = { lean: 0, twist: 0, dip: 0, hop: 0, cheer: 0, slump: 0, scoop: 0 };
  stepAct(dt: number) { const a: any = this.act, T: any = this.actT; for (const k in a) a[k] += (T[k] - a[k]) * Math.min(1, dt * (k === 'hop' ? 16 : k === 'lean' || k === 'twist' ? 10 : 7)); }
  sunYaw = 0; // v76: 빠른 낚시는 해가 화면 왼쪽 앞에 오도록 하늘 전체를 돌린다
  alignSun(date: Date, hour: number, viewDir: THREE.Vector3, leftRad = .5) {
    this.sunYaw = 0; const s = celestial(date, hour); const d = this.geoDir(s.az, s.el); d.y = 0; d.normalize();
    const v = viewDir.clone().setY(0).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), leftRad);
    this.sunYaw = Math.atan2(d.x, d.z) - Math.atan2(v.x, v.z); this.sunYaw = -this.sunYaw;
  }
  geoDir(az: number, el: number): THREE.Vector3 {
    const v = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    return v.applyAxisAngle(new THREE.Vector3(0, 1, 0), (this.facing - 270) * D2R + this.sunYaw);
  }
  setTime(date: Date, hour: number, w: Weather, moonAge: number) {
    this.weather = w;
    const s = celestial(date, hour); const m = celestial(date, hour, moonAge / 29.53 * 360, 0);
    const sunDir = this.geoDir(s.az, s.el), moonDir = this.geoDir(m.az, m.el);
    const elDeg = s.el / D2R; this.sunEl = elDeg;
    const pal = skyPalette(elDeg);
    const full = 1 - Math.abs(moonAge - 14.77) / 14.77; const moonUp = THREE.MathUtils.clamp(m.el / D2R / 8, 0, 1);
    const moonLight = full * moonUp;
    this.day = THREE.MathUtils.clamp((elDeg + 6) / 16, 0, 1); this.night = 1 - THREE.MathUtils.clamp((elDeg + 3) / 8, 0, 1);
    // 달빛 하늘
    pal.zen.lerp(new THREE.Color('#0c1a33'), this.night * moonLight * .5); pal.hor.lerp(new THREE.Color('#1c2c48'), this.night * moonLight * .5);
    pal.zen.lerp(new THREE.Color('#1b3763'), this.night * .55); pal.hor.lerp(new THREE.Color('#3a5686'), this.night * .55); // 밤 하늘·수평선을 푸르게 밝혀 산·방파제 윤곽이 보이게
    // 날씨: 흐림·비·해무
    const gray = w.kind === 'overcast' || w.kind === 'rain' || w.kind === 'snow' ? .75 : w.kind === 'fog' ? .65 : w.cloud * .35;
    const lum = (c: THREE.Color) => c.r * .3 + c.g * .59 + c.b * .11;
    for (const c of [pal.zen, pal.hor]) { const l = lum(c); c.lerp(new THREE.Color(l, l * 1.02, l * 1.06).multiplyScalar(w.kind === 'rain' ? .75 : .95), gray); }
    pal.glow.multiplyScalar(1 - gray * .8);
    const U = this.skyU;
    U.uSunDir.value.copy(sunDir); U.uMoonDir.value.copy(moonDir); U.uZenith.value.copy(pal.zen); U.uHorizon.value.copy(pal.hor); U.uSunGlow.value.copy(pal.glow);
    U.uSunCol.value.setRGB(1, .85 + this.day * .1, .7 + this.day * .25).multiplyScalar(elDeg > -1 ? 1 : 0);
    U.uMoonVis.value = moonUp * (.25 + full * .75) * this.night; U.uCloud.value = w.cloud; U.uStars.value = this.night * (1 - w.fog);
    U.uHaze.value = .08 + w.fog * .8; U.uCloudCol.value.copy(pal.hor).lerp(new THREE.Color(1, 1, 1), this.day * .7).add(pal.glow.clone().multiplyScalar(.3));
    U.uCloudShade.value.copy(pal.zen).lerp(pal.hor, .5).multiplyScalar(.75 + this.day * .2);
    U.uWindV.value.set(Math.sin(w.windDir * D2R) * .002 * (1 + w.wind * .15), Math.cos(w.windDir * D2R) * .002 * (1 + w.wind * .15));
    const goldK = Math.max(0, 1 - Math.abs(elDeg - 7) / 13) * (1 - gray) * (this.goldenMode ? 1 : .6); this.goldK = goldK; // v76: 골든아워 — 수평선·구름을 주황빛으로
    U.uHorizon.value.lerp(new THREE.Color('#ffa860'), goldK * .7); U.uSunGlow.value.lerp(new THREE.Color('#ff8a30'), goldK * .8); U.uCloudCol.value.lerp(new THREE.Color('#ffb878'), goldK * .75);
    U.uZenith.value.lerp(new THREE.Color('#3f6fa8'), goldK * .5); U.uCloudShade.value.lerp(new THREE.Color('#6a5a78'), goldK * .5);
    if (this.goldenMode) U.uHaze.value = .03;
    this.horizon.copy(pal.hor);
    // 조명
    const sunI = Math.pow(THREE.MathUtils.clamp(elDeg / 12, 0, 1), .7) * 2.7 * (1 - w.cloud * .55);
    const moonI = Math.max(moonLight, .6) * .55 * this.night * (1 - w.cloud * .4); // 달이 없어도 은은한 푸른 달빛 바탕
    if (sunI > moonI) { this.sun.position.copy(sunDir).multiplyScalar(100); this.sun.color.setRGB(1, .72 + this.day * .25, .5 + this.day * .45); this.sun.intensity = sunI; }
    else { this.sun.position.copy(moonDir).multiplyScalar(100); this.sun.color.set('#9fb4e0'); this.sun.intensity = moonI; }
    this.hemi.color.copy(pal.zen).lerp(new THREE.Color('#ffffff'), .3); this.hemi.groundColor.copy(this.deepCol).multiplyScalar(.6 + this.day * .4);
    this.hemi.intensity = .12 + this.day * 1.15 + moonLight * this.night * .15 + this.night * 1.0; // 밤에도 방파제·등대 실루엣이 보이게 기본 밝기
    (this.scene.fog as THREE.FogExp2).color.copy(pal.hor).lerp(new THREE.Color('#22345a'), this.night * .6); (this.scene.fog as THREE.FogExp2).density = (.00028 + w.fog * .0019 + (w.kind === 'rain' || w.kind === 'snow' ? .0004 : 0)) * (this.goldenMode ? .35 : 1);
    if (this.underwater) { (this.scene.fog as THREE.FogExp2).color.set(this.night > .5 ? '#04182a' : '#145a78'); (this.scene.fog as THREE.FogExp2).density = .085; } // 물속: 10m 앞이 뿌옇게
    this.renderer.toneMappingExposure = (.9 + this.night * .95 - this.goldK * .12) * (this.landDim < 1 ? .82 : 1);
    if (this.bloom) { const hi = this.quality >= 2 ? 1 : 0; this.bloom.strength = (.2 + this.night * .14 + hi * this.day * .1 + this.punch * .25) * this.landDim; this.bloom.threshold = this.landDim < 1 ? 1.0 : this.night > .5 ? .9 : 1.15 - hi * .12; }
    if (this.grade) { const g = this.grade.uniforms; g.uTime.value = (performance.now() % 1e5) * .001; g.uSat.value = 1.12 - gray * .12 + this.night * .05 + this.vivid * .14 + this.goldK * .12; g.uCon.value = 1.06 + this.vivid * .04; g.uVig.value = .3 + this.night * .15; const gold = Math.max(0, 1 - Math.abs(elDeg - 6) / 14) * (1 - w.cloud * .5); g.uGain.value.set(1.04 * (1 + gold * .1), 1.0 * (1 + gold * .02), 0.96 * (1 - gold * .1)); }
    // 바다
    const O = this.oceanU;
    O.uDeep.value.copy(this.deepCol).multiplyScalar(.2 + .8 * this.day); O.uShallow.value.copy(this.waterCol);
    O.uDayLight.value = Math.max(.22, this.day); O.uFogCol.value.copy(pal.hor).lerp(new THREE.Color('#22345a'), this.night * .6); O.uFogD.value = (.00012 + w.fog * .0016 + (w.kind === 'rain' || w.kind === 'snow' ? .0003 : 0)) * (this.goldenMode ? .4 : 1);
    O.uDetail.value = .7 + Math.min(1, w.wind / 8) * .6;
    if (Math.abs(this.wf.h - w.wave) > .01 || this.wf.dir !== w.windDir) this.wf.set(w.wave, w.windDir);
    this.rain.U.uOp.value = w.rain; this.oceanU.uRain.value = w.rain; this.snow.U.uOp.value = w.snow || 0; this.snow.U.uPx.value = Math.max(1, (this.renderer?.getPixelRatio?.() || 1));
    // 젖은 갑판: 비 오면 더 매끈하고 어둡게(물막)
    const dm = this.boat.deckMat; dm.roughness = .9 - w.rain * .55; dm.color.setScalar(1 - w.rain * .22); /* 눈: 갑판이 하얗게 덮인다 */ if ((w.snow || 0) > 0) { dm.color.setRGB(1, 1, 1).lerp(new THREE.Color(2.2, 2.3, 2.5), Math.min(1, (w.snow || 0) * .9)); dm.roughness = .95; }
    // 해무 색·농도
    const mistA = Math.max(0, w.fog - .15) * .3 + (w.kind === 'rain' || w.kind === 'snow' ? .08 : 0);
    for (const m of this.mist) { const mm = m.material as THREE.SpriteMaterial; mm.color.copy(pal.hor).lerp(new THREE.Color(1, 1, 1), .25 * this.day); m.userData.a = mistA; }
  }
  setLamps(on: number, uw: boolean) {
    const O = this.oceanU; const lw = this.boat.lampWorld;
    if (this.platform === 'pier') { // 휴대용 집어등: 발 앞 수면 한 점만 밝힘
      const L = this.pierLamp; const k = this.pierLampOn * Math.max(.15, this.night); L.visible = this.pierLampOn > 0 || this.night > .35; // 낮에 꺼져 있으면 치움
      (L.userData.sp as THREE.SpotLight).intensity = k * 60; (L.userData.gl as THREE.Sprite).material.opacity = k; (L.userData.led.material as THREE.MeshBasicMaterial).color.setScalar(.3 + this.pierLampOn * .7);
      for (let i = 0; i < 4; i++) { O.uLampP.value[i].set(-5 - i * 1.5, 1.6, -1.6 + (i % 2) * 1.2); O.uLampC.value[i].setRGB(.75 * k, 1 * k, .85 * k).multiplyScalar(i === 0 ? 1.4 : .5); }
      return;
    }
    for (let i = 0; i < 4; i++) { O.uLampP.value[i].copy(lw[i]); O.uLampC.value[i].setRGB(.85 * on, 1 * on, .9 * on).multiplyScalar(uw ? 1.6 : 1.1); }
  }
  resize() {
    const el = this.renderer.domElement, w = el.clientWidth || window.innerWidth, h = el.clientHeight || window.innerHeight; /* v91: 화면에 실제로 그려지는 크기 기준 */
    this.renderer.setSize(w, h, false);
    if (this.composer) { this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(w, h); }
    if (this.grade) { const sz = this.renderer.getDrawingBufferSize(new THREE.Vector2()); (this.grade.uniforms.uRes.value as THREE.Vector2).copy(sz); }
    this.camera.aspect = w / h;
    this.camera.fov = this.fovBase = w < h ? Math.min(86, 66 + (1 - w / h) * 34) : 58;
    this.camera.updateProjectionMatrix();
  }
  setPixelRatio(pr: number) { this.renderer.setPixelRatio(pr); this.resize(); }
  look(dx: number, dy: number) {
    this.lookYaw = THREE.MathUtils.clamp(this.lookYaw - dx * .0055, -1.9, 1.9);
    this.lookPitch = THREE.MathUtils.clamp(this.lookPitch - dy * .0045, -1.25, .55);
  }
  setView(v: 'fp' | 'tp' | 'wide') { this.view = v; if (this.camMode !== 'title') this.setCam(v); }
  setCam(mode: 'title' | 'fp' | 'tp' | 'wide' | 'drive') {
    if (mode !== 'title' && mode !== 'drive' && mode !== this.view && this.camMode === 'title') mode = this.view;
    this.camMode = mode; this.playerModel.visible = mode === 'tp' || mode === 'wide' || mode === 'drive'; this.camPos.set(0, 0, 0);
    this.tackle.root.visible = mode !== 'drive'; this.tackle.tpTilt = (mode === 'tp' || mode === 'wide') ? .8 : 0; { const own = mode === 'tp' || mode === 'wide'; for (const o of [this.tackle.armL, this.tackle.armR, this.tackle.handL, this.tackle.handR]) o.visible = !own; if (!own) this.tackle.root.position.set(0, 0, 0); }
    if (mode === 'fp') { this.head.add(this.camera); this.camera.position.set(0, 0, 0); this.camera.rotation.set(0, 0, 0); }
    else { this.scene.add(this.camera); }
  }
  update(dt: number) {
    this.t += dt; const t = this.t;
    this.wf.t = t;
    // 표류·이동
    const dr = .25 + (this.weather?.wind || 3) * .04;
    this.wf.drift.x += Math.sin(this.facing * D2R) * dr * dt * .2; this.wf.drift.y -= this.moving * 9 * dt;
    if (this.scenery && this.moving > 0) this.scenery.group.position.z += this.moving * 9 * dt;
    if (this.scenery && Math.abs(this.turn) > .001) { const a = -this.turn * dt; this.scenery.group.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), a); this.scenery.group.rotation.y += a; } // 배 운전: 배가 돌면 바깥 세상이 반대로 돈다
    syncWaves(this.oceanU, this.wf);
    this.oceanU.uTime.value = t; this.skyU.uTime.value = t;
    this.oceanU.uFoamBoat.value = .45 + Math.abs(this.moving) * .6 + (this.weather?.wave || .5) * .2;
    this.oceanU.uMove.value += (Math.abs(this.moving) - this.oceanU.uMove.value) * Math.min(1, dt * .5);
    // 배 흔들림 (선체 4점 파고)
    const h = (x: number, z: number) => this.wf.height(x, z);
    const hb = h(0, -7), hs = h(0, 5.5), hp = h(-1.9, 0), hst = h(1.9, 0);
    const tp = Math.atan2(hb - hs, 12.5) * .9 - this.moving * .04, tr = Math.atan2(hp - hst, 3.8) * .75 + (this.weather ? Math.sin(this.weather.windDir * D2R) * Math.min(.03, this.weather.wind * .003) : 0);
    const th = (hb + hs + hp + hst) / 4 * .8;
    const k = 6, c = 2 * Math.sqrt(k) * .7;
    this.pitchV += (k * (tp - this.pitch) - c * this.pitchV) * dt; this.pitch += this.pitchV * dt;
    this.rollV += (k * (tr - this.roll) - c * this.rollV) * dt; this.roll += this.rollV * dt;
    this.heave += (th - this.heave) * Math.min(1, dt * 3);
    const bg = this.boat.group; bg.rotation.set(this.pitch, Math.sin(t * .05) * .02 + this.moving * Math.sin(t * .3) * .01, this.roll); bg.position.y = this.heave;
    // 카메라
    if (this.camMode === 'fp') {
      this.yawS += (this.lookYaw - this.yawS) * Math.min(1, dt * 12); this.pitchS += (this.lookPitch - this.pitchS) * Math.min(1, dt * 12);
      const stab = 1 - this.shake;
      this.head.rotation.set(0, 0, 0);
      this.head.rotateY(this.yawS); this.head.rotateX(this.pitchS - this.pitch * stab * .8);
      this.head.rotation.z += -this.roll * stab * .8;
      // 1인칭에서도 버티는 느낌: 큰 고기면 상체를 뒤로 젖히며(시선 살짝 위, 몸 뒤로) 고기 당김에 흔들린다
      { const L = this.fightLean; this.head.rotateX(L * .14); this.head.rotation.z += this.rodSide * L * .06 - this.fishSide * L * .05;
        this.head.position.set(Math.sin(t * .9) * .006 + Math.sin(t * 6.5) * L * .012, Math.sin(t * 1.3) * .006 - L * .1 + this.eyeDy, L * .22); }
      { this.stepAct(dt); const A = this.act; this.head.rotateX(A.lean * .16 - A.slump * .22 - A.scoop * .18); this.head.rotateY(A.twist * .3); this.head.rotation.z += A.twist * .04; this.head.position.y += A.hop * .22 - A.dip * .2 - A.slump * .1 - A.scoop * .12; this.head.position.z += -A.lean * .1 + A.scoop * .12 + A.twist * 0; this.head.position.x += A.twist * .06; }
      this.tackle.yaw = THREE.MathUtils.clamp(this.yawS * .55, -.5, .5); this.tackle.side = THREE.MathUtils.clamp(this.rodSide + this.fishSide * .35, -1, 1);
    } else if (this.camMode === 'drive') {
      // 배 운전: 하늘에서 비스듬히 내려다보는 시점 (배는 항상 화면 위쪽(-z)을 향함, 바다·섬이 움직인다)
      this.playerModel.rotation.set(0, 0, 0); this.playerModel.position.set(0, -1.62, .12);
      const want = new THREE.Vector3(0, 21, 13).multiplyScalar(1 / this.zoom); this.camPos.lerp(want, this.camPos.lengthSq() < 1 ? 1 : Math.min(1, dt * 3));
      this.camera.position.copy(this.camPos); this.camera.lookAt(0, 0, -5);
    } else if (this.camMode === 'tp' || this.camMode === 'wide') {
      // 3인칭: 머리(시선)는 그대로 돌리고 카메라는 어깨 뒤 / 전경은 멀리 위에서
      this.yawS += (this.lookYaw - this.yawS) * Math.min(1, dt * 8); this.pitchS += (this.lookPitch - this.pitchS) * Math.min(1, dt * 8);
      this.head.rotation.set(0, 0, 0); this.head.rotateY(this.yawS); this.head.rotateX(this.pitchS);
      this.tackle.yaw = THREE.MathUtils.clamp(this.yawS * .55, -.5, .5); this.tackle.side = THREE.MathUtils.clamp(this.rodSide + this.fishSide * .35, -1, 1);
      this.playerModel.rotation.y = this.yawS * .6 - this.rodSide * .35;
      // 버티는 자세: 대가 휠수록 몸을 뒤로 젖히고 무릎을 굽혀 낮춘다 (+ 고기 당김에 살짝 흔들림)
      { const L = this.fightLean; this.playerModel.rotation.x = -L * .32 + Math.sin(this.t * 7) * L * .02; if (this.playerArm) { this.playerArm.rotation.x = L * .35 + this.tackle.bendAmt * .08; this.playerArm.rotation.z = -this.tackle.side * .35 + Math.sin(this.t * 9) * .03 * L; } this.playerModel.rotation.z = this.rodSide * L * .12; this.playerModel.position.y = -1.62 - L * .16; this.playerModel.position.z = .12 + L * .12; }
      { this.stepAct(dt); const A = this.act; this.playerModel.rotation.x += -A.lean * .4 + A.slump * .3 + A.scoop * .5; this.playerModel.rotation.y += A.twist * .5; this.playerModel.position.y += A.hop * .35 - A.dip * .2 - A.slump * .06; this.playerModel.position.z += -A.lean * .08 + A.scoop * .18; if (this.playerArm) this.playerArm.rotation.x += -A.cheer * 1.5 - A.lean * .25 + A.scoop * .6; this.head.rotateX(A.lean * .12 - A.slump * .2); }
      // 3인칭: 대 손잡이를 캐릭터의 오른손 위치로 옮긴다(1인칭 장갑·팔은 숨김) — 대가 허공에 뜨지 않고 손에 쥐어진다
      if (this.playerArm) { const T = this.tackle; T.root.position.set(0, 0, 0); this.body.updateWorldMatrix(true, true);
        const tgt = new THREE.Vector3(.07, -.12, -.3); this.playerArm.localToWorld(tgt); const cur = new THREE.Vector3(); T.handR.getWorldPosition(cur);
        T.root.position.copy(this.body.worldToLocal(tgt)).sub(this.body.worldToLocal(cur)); }
      this.head.updateWorldMatrix(true, false);
      const hp = new THREE.Vector3(); this.head.getWorldPosition(hp);
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.head.getWorldQuaternion(new THREE.Quaternion())); const flat = new THREE.Vector3(fwd.x, 0, fwd.z).normalize();
      const wide = this.camMode === 'wide';
      const zk = 1 / this.zoom; const want = hp.clone().addScaledVector(flat, (wide ? -9 : -2.6) * zk).add(new THREE.Vector3(0, (wide ? 5.5 : .9) * zk, 0)).addScaledVector(new THREE.Vector3(-flat.z, 0, flat.x), (wide ? 3 : .55) * zk);
      const right = new THREE.Vector3(-flat.z, 0, flat.x);
      if (!wide) want.copy(hp).addScaledVector(flat, -2.4 * Math.cos(.9) * zk).addScaledVector(right, 2.4 * Math.sin(.9) * zk).add(new THREE.Vector3(0, .9 * zk, 0)); /* v91: 3인칭은 오른쪽 옆에서 — 손과 릴이 몸에 가리지 않게 */
      this.camPos.lerp(want, this.camPos.lengthSq() < 1 ? 1 : Math.min(1, dt * 6));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(hp.clone().addScaledVector(fwd, wide ? 14 : 1).add(new THREE.Vector3(0, wide ? -2 : -.7, 0)));
    } else {
      this.titleT += dt * .05;
      const a = this.titleT + 2.4; const r = 23;
      this.camera.position.set(Math.cos(a) * r, 6.5 + Math.sin(this.titleT * 1.3) * 1.2, Math.sin(a) * r);
      this.camera.lookAt(0, 2.2, 0);
    }
    // 집어등 · 경관
    if (this.platform === 'boat') this.boat.update(t, this.night, this.weather?.wind || 3);
    this.scenery?.update(t, this.night, (x, z) => this.wf.height(x, z)); this.decor?.update(dt, (x, z) => this.wf.height(x, z));
    this.gulls.update(t, this.day * (this.weather?.kind === 'rain' || this.weather?.kind === 'snow' ? 0 : 1));
    this.rain.U.uT.value = t; const cp = new THREE.Vector3(); this.camera.getWorldPosition(cp); this.rain.mesh.position.set(cp.x, cp.y - 6, cp.z);
    this.rain.mesh.visible = (this.weather?.rain || 0) > 0;
    this.snow.U.uT.value = t; this.snow.mesh.position.set(cp.x, cp.y - 6, cp.z); this.snow.mesh.visible = (this.weather?.snow || 0) > 0;
    // 해무 흐름 (바람 방향, 배가 달리면 뒤로 밀려남)
    const wd = ((this.weather?.windDir || 0) - (this.facing - 270)) * D2R; const ws = .6 + (this.weather?.wind || 3) * .25;
    for (const m of this.mist) {
      m.position.x += Math.sin(wd) * ws * dt; m.position.z += -Math.cos(wd) * ws * dt + this.moving * 9 * dt;
      if (m.position.length() > 170) { const a = Math.random() * 6.28; m.position.set(Math.cos(a) * 160, m.position.y, Math.sin(a) * 160); }
      const near = Math.min(1, Math.hypot(m.position.x, m.position.z) / 25);
      (m.material as THREE.SpriteMaterial).opacity = (m.userData.a || 0) * near;
      m.visible = (m.userData.a || 0) > .01;
    }
    if (this.platform === 'pier') { this.oceanU.uBoat.value.set(0, 0, -9000); this.oceanU.uMove.value = 0; } else this.oceanU.uBoat.value.set(0, 0, -1.2);
    this.shT -= dt; if (this.shT <= 0) { this.shT = 1.2; this.shadowize(this.tackle.root); this.shadowize(this.tackle.board); }
    // 환경맵 (반사)
    this.envTimer -= dt;
    if (this.envTimer <= 0) { this.envTimer = 6; this.envRT?.dispose(); this.envRT = this.pmrem.fromScene(this.envScene, .04); this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = .25 + this.day * .75; }
  }
  render() {
    // 태양 그림자 — 배 중심을 따라감
    if (this.sun.castShadow) {
      const d = this.sun.position.clone().sub(this.sun.target.position).normalize();
      if (this.platform === 'pier') this.sun.target.position.set(-1, 3.4, 0); else this.sun.target.position.set(-.4, this.heave + 1.4, -.2); this.sun.position.copy(this.sun.target.position).addScaledVector(d, 45);
      this.sun.target.updateMatrixWorld();
    }
    this.renderer.info.autoReset = false; this.renderer.info.reset();
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }
}
