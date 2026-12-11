// 3D 월드 — 렌더러 · 하늘/바다 · 배 · 조명(시간·날씨) · 배 흔들림
import * as THREE from 'three';
import { makeSky, makeOcean, skyUniforms, syncWaves, WaveField, skyPalette } from './sea';
import { makeBoat, Boat } from './boat';
import { makeScenery, Scenery, makeGulls, makeRain } from './scenery';
import { Tackle } from './tackle';
import { Location } from '../data/world';
import { Weather } from '../core/conditions';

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

export class World {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera: THREE.PerspectiveCamera;
  skyU = skyUniforms(); sky: THREE.Mesh; ocean!: THREE.Mesh; oceanU: any; wf = new WaveField();
  boat: Boat; scenery: Scenery | null = null; gulls = makeGulls(4); rain = makeRain();
  sun = new THREE.DirectionalLight('#fff', 2); hemi = new THREE.HemisphereLight('#bcd', '#123', .8);
  body = new THREE.Object3D(); head = new THREE.Object3D(); tackle = new Tackle();
  pmrem: THREE.PMREMGenerator; envScene = new THREE.Scene(); envRT: THREE.WebGLRenderTarget | null = null; envTimer = 0;
  roll = 0; pitch = 0; heave = 0; rollV = 0; pitchV = 0;
  facing = 0; night = 0; day = 1; sunEl = 0; quality = 1; loc: Location | null = null;
  lookYaw = 0; lookPitch = -.12; yawS = 0; pitchS = -.12; camMode: 'title' | 'fp' = 'title'; titleT = 0;
  moving = 0; shake = 1; weather: Weather | null = null; t = 0;
  horizon = new THREE.Color(); deepCol = new THREE.Color(); waterCol = new THREE.Color();

  constructor(canvas: HTMLCanvasElement, quality: number) {
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality >= 2, powerPreference: 'high-performance', alpha: false });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.camera = new THREE.PerspectiveCamera(65, 1, .03, 14000);
    this.scene.fog = new THREE.FogExp2('#9fb6c8', .00025);
    this.sky = makeSky(this.skyU); this.scene.add(this.sky);
    const envSky = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), this.sky.material as THREE.Material); this.envScene.add(envSky);
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.buildOcean();
    this.boat = makeBoat(); this.scene.add(this.boat.group);
    this.scene.add(this.sun, this.sun.target, this.hemi, this.gulls.group, this.rain.mesh);
    // 1인칭 몸 — 좌현 7번 자리
    this.body.position.set(-1.22, 2.62, 1.55); this.body.rotation.y = Math.PI / 2;
    this.boat.group.add(this.body); this.body.add(this.head); this.body.add(this.tackle.root);
    this.scene.add(this.tackle.line, this.tackle.rig, this.tackle.net);
    this.body.add(this.tackle.board); this.tackle.board.position.set(.12, -1.56, -.24);
    this.wf.set(.6, 0);
    this.resize();
  }
  buildOcean() {
    if (this.ocean) { this.scene.remove(this.ocean); this.ocean.geometry.dispose(); (this.ocean.material as THREE.Material).dispose(); }
    const o = makeOcean(this.skyU, this.quality); this.ocean = o.mesh; this.oceanU = o.U; this.scene.add(this.ocean);
  }
  setLocation(loc: Location, seed: number) {
    this.loc = loc; this.facing = (FACING[loc.sea] ?? 200);
    if (this.scenery) { this.scene.remove(this.scenery.group); this.scenery.group.traverse((o: any) => { o.geometry?.dispose?.(); }); }
    this.scenery = makeScenery(loc.scene, seed); this.scene.add(this.scenery.group);
    this.waterCol.set(loc.water); this.deepCol.set(loc.deep);
    this.oceanU.uAlpha.value = THREE.MathUtils.clamp(1 - loc.clarity * .018, .52, .96);
  }
  geoDir(az: number, el: number): THREE.Vector3 {
    const v = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    return v.applyAxisAngle(new THREE.Vector3(0, 1, 0), (this.facing - 270) * D2R);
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
    // 날씨: 흐림·비·해무
    const gray = w.kind === 'overcast' || w.kind === 'rain' ? .75 : w.kind === 'fog' ? .65 : w.cloud * .35;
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
    this.horizon.copy(pal.hor);
    // 조명
    const sunI = Math.pow(THREE.MathUtils.clamp(elDeg / 12, 0, 1), .7) * 2.7 * (1 - w.cloud * .55);
    const moonI = moonLight * .35 * this.night * (1 - w.cloud * .6);
    if (sunI > moonI) { this.sun.position.copy(sunDir).multiplyScalar(100); this.sun.color.setRGB(1, .72 + this.day * .25, .5 + this.day * .45); this.sun.intensity = sunI; }
    else { this.sun.position.copy(moonDir).multiplyScalar(100); this.sun.color.set('#9fb4e0'); this.sun.intensity = moonI; }
    this.hemi.color.copy(pal.zen).lerp(new THREE.Color('#ffffff'), .3); this.hemi.groundColor.copy(this.deepCol).multiplyScalar(.6 + this.day * .4);
    this.hemi.intensity = .12 + this.day * 1.15 + moonLight * this.night * .15;
    (this.scene.fog as THREE.FogExp2).color.copy(pal.hor); (this.scene.fog as THREE.FogExp2).density = .00011 + w.fog * .0019 + (w.kind === 'rain' ? .0004 : 0);
    this.renderer.toneMappingExposure = .92 + this.night * .5;
    // 바다
    const O = this.oceanU;
    O.uDeep.value.copy(this.deepCol).multiplyScalar(.2 + .8 * this.day); O.uShallow.value.copy(this.waterCol);
    O.uDayLight.value = Math.max(.03, this.day); O.uFogCol.value.copy(pal.hor); O.uFogD.value = .00016 + w.fog * .0016 + (w.kind === 'rain' ? .0003 : 0);
    O.uDetail.value = .7 + Math.min(1, w.wind / 8) * .6;
    if (Math.abs(this.wf.h - w.wave) > .01 || this.wf.dir !== w.windDir) this.wf.set(w.wave, w.windDir);
    this.rain.U.uOp.value = w.rain;
  }
  setLamps(on: number, uw: boolean) {
    const O = this.oceanU; const lw = this.boat.lampWorld;
    for (let i = 0; i < 4; i++) { O.uLampP.value[i].copy(lw[i]); O.uLampC.value[i].setRGB(.85 * on, 1 * on, .9 * on).multiplyScalar(uw ? 1.6 : 1.1); }
  }
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? Math.min(86, 66 + (1 - w / h) * 34) : 58;
    this.camera.updateProjectionMatrix();
  }
  setPixelRatio(pr: number) { this.renderer.setPixelRatio(pr); this.resize(); }
  look(dx: number, dy: number) {
    this.lookYaw = THREE.MathUtils.clamp(this.lookYaw - dx * .0055, -1.9, 1.9);
    this.lookPitch = THREE.MathUtils.clamp(this.lookPitch - dy * .0045, -1.25, .55);
  }
  setCam(mode: 'title' | 'fp') {
    this.camMode = mode;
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
    syncWaves(this.oceanU, this.wf);
    this.oceanU.uTime.value = t; this.skyU.uTime.value = t;
    this.oceanU.uFoamBoat.value = .45 + this.moving * .6 + (this.weather?.wave || .5) * .2;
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
      this.head.position.set(Math.sin(t * .9) * .006, Math.sin(t * 1.3) * .006, 0);
      this.tackle.yaw = THREE.MathUtils.clamp(this.yawS * .55, -.5, .5);
    } else {
      this.titleT += dt * .05;
      const a = this.titleT + 2.4; const r = 23;
      this.camera.position.set(Math.cos(a) * r, 6.5 + Math.sin(this.titleT * 1.3) * 1.2, Math.sin(a) * r);
      this.camera.lookAt(0, 2.2, 0);
    }
    // 집어등 · 경관
    this.boat.update(t, this.night, this.weather?.wind || 3);
    this.scenery?.update(t, this.night, (x, z) => this.wf.height(x, z));
    this.gulls.update(t, this.day * (this.weather?.kind === 'rain' ? 0 : 1));
    this.rain.U.uT.value = t; const cp = new THREE.Vector3(); this.camera.getWorldPosition(cp); this.rain.mesh.position.set(cp.x, cp.y - 6, cp.z);
    this.rain.mesh.visible = (this.weather?.rain || 0) > 0;
    this.oceanU.uBoat.value.set(0, 0, -1.2);
    // 환경맵 (반사)
    this.envTimer -= dt;
    if (this.envTimer <= 0) { this.envTimer = 6; this.envRT?.dispose(); this.envRT = this.pmrem.fromScene(this.envScene, .04); this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = .25 + this.day * .75; }
  }
  render() { this.renderer.render(this.scene, this.camera); }
}
