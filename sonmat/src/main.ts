// 바다 손맛 — 메인 게임 루프
import './style.css';
import * as THREE from 'three';
import { putX } from './gfx/extras';
import { bestChum } from './sim/fishing';
import { World } from './gfx/world3d';
import { FishingSim, resolveGear, Gear } from './sim/fishing';
import { Menus, GameAPI } from './ui/menus';
import { Hud } from './ui/hud';
import { load, save as persist, reset, SaveData } from './core/save';
import { sfx, vibrate } from './core/audio';
function tapPattern(st: string | undefined, str: number): number | number[] { switch (st) { case 'squid': return [10, 60, 28]; case 'ribbon': return [8, 40, 8, 40, 8]; case 'cautious': return 8 + str * 6; case 'eel': return [12, 30, 12, 30, 40]; case 'heavy': case 'weight': case 'flounder': return 28 + str * 18; case 'strike': case 'tairaba': return [30, 25, 30]; default: return 15 + str * 15; } }
import { LOC, RIGS, COOLERS, MISSIONS, Location, LOCATIONS, ALL_ITEMS, SINKER_PRICE } from './data/world';
import { SP, Species, legalMeasure, legalLimit, weightOf, BOSSES } from './data/species';
import { makeFishModel, FishModel, renderThumb , preloadRealFish, ensureReal, hasModelFile, hasReal } from './gfx/fishmodels';
import { josa } from './core/josa';
import { initPWA } from './core/pwa';
import { net, Peer } from './core/net';
import { weekKey, tourSpecies } from './core/tournament';
import type { ChumType } from './sim/fishing';
import { todayMission, dayKey, emptyRun, RunStats, DAILY_REWARD } from './core/daily';
import { weatherFor, lunarAge, mulTtae, DEPART_HOUR, Env, fmtDate, activeSpecies } from './core/conditions';

const isMobile = /iPhone|iPad|Android|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 900);
const won = (n: number) => n.toLocaleString('ko-KR') + '원';

interface Trip {
  loc: Location; date: Date; depart: string; hour: number; endHour: number; travel: number; travelLeft: number;
  stats: { count: number; kg: number; reward: number; bySp: Record<string, number>; best: any; lost: number; released: number; xp: number; locName: string; dateStr: string };
  pendingMove: boolean; ending: boolean; revealed: boolean; env: Env;
  simple: boolean; relax: boolean; boss: string; bossDone: boolean; left: number; run: RunStats; combo: number; lastCatch: number;
}
interface LandAnim { t: number; list: { sp: Species; len: number; w: number; trophy: boolean }[]; models: FishModel[]; from: THREE.Vector3[]; method: string; stage: number; to?: THREE.Vector3; kind?: 'keep' | 'release'; ink: boolean }

class Game implements GameAPI {
  save: SaveData = load();
  world: World; sim: FishingSim | null = null; menus: Menus; hud: Hud;
  trip: Trip | null = null; paused = false; inTrip = false;
  fishM: FishModel[] = []; land: LandAnim | null = null; kick = 0;
  splash: { pts: THREE.Points; pos: Float32Array; vel: Float32Array; life: Float32Array; n: number };
  peers: Peer[] = [];
  targetId = '';
  dragVibT = 0; fightVibT = 0;
  thumbs = new Map<string, string>(); frameT = 0; frames = 0; pr = 1; prMax = 1.5; timeAcc = 0;
  npc: { name?: string; st: number; t: number; fish: FishModel | null; seat: number; next: number; line?: THREE.Line; sp?: Species; len: number; dur: number; from?: THREE.Vector3; tag?: THREE.Sprite; tagName?: string }[] = [];
  lastT = performance.now(); setT = 0;

  constructor() {
    this.unlockAll();
    { const sv = this.save; for (const l of LOCATIONS) if (!sv.unlocked.includes(l.id)) sv.unlocked.push(l.id); for (const id of Object.keys(ALL_ITEMS)) if (!sv.owned.includes(id)) sv.owned.push(id); persist(sv); } // 모든 장소·장비 열기
    const q = this.qualityLevel();
    this.world = new World(document.getElementById('gl') as HTMLCanvasElement, q);
    this.applyPR();
    this.menus = new Menus(this); this.hud = new Hud({
      sim: () => (this.paused || this.land ? null : this.sim), world: () => this.world, assist: () => this.save.settings.assist || this.save.settings.mode === 'easy', easy: () => this.save.settings.mode === 'easy', view: () => this.cycleView(), lamp: () => this.toggleLamp(), chum: () => this.throwChum(), canSail: () => !!this.trip && !!this.sim && this.world.platform !== 'pier' && this.sim.phase === 'ready' && !this.land && !this.paused && !this.trip.ending, sail: () => { if (this.drv.manual || this.drv.auto) { this.drv.manual = false; this.drv.auto = false; this.hud.toast('배를 세웁니다', 'info', 1800); return; } this.drv.manual = true; this.hud.drive.thr = 0; this.hud.drive.anchor = false; sfx.navStart(); this.hud.toast('🚤 핸들로 방향, 오른쪽 스로틀을 올리면 전진·내리면 후진! 원하는 곳에서 스로틀을 가운데로 두고 멈추면 거기가 포인트예요', 'cap', 4200); }, chumNext: () => { const o: ChumType[] = ['krill', 'bread', 'sardine', 'worm']; this.chumType = o[(o.indexOf(this.chumType) + 1) % 4]; this.chumManual = true; this.refreshTools(); }, lefty: () => this.save.settings.lefty,
      look: (dx, dy) => { if (!this.land) this.world.look(dx, dy); }, hookset: () => this.hookset(), menu: () => this.openPause(),
      screen: n => { this.openPause(); if (n === 'gear' && this.trip) (this.menus as any).selLoc = this.trip.loc.id; this.menus.show(n === 'gear' ? 'gear' : n); },
      info: () => { const b = this.trip?.stats.best; return { lv: this.level(), best: b ? `${SP[b.sp]?.name || ''} ${b.len.toFixed(1)}cm` : '', spot: this.trip?.loc.name || '' }; },
      speed: () => ({ reelSpeed: this.save.settings.reelSpeed || 1, sinkSpeed: this.save.settings.sinkSpeed || 1, stopAt: this.save.settings.stopAt || 'bottom' }),
      setSpeed: (k, v) => { (this.save.settings as any)[k] = v; persist(this.save, true); this.applySimSettings(this.sim); },
      landing: m => this.sim?.land(m), netKind: () => this.sim?.gear.net.kind || 'net', isCounter: () => !!this.sim?.gear.reel.counter,
      coolerInfo: () => [this.trip?.stats.kg || 0, (COOLERS.find(c => c.id === this.save.equip.cooler) || COOLERS[0]).cap],
    });
    // 물보라 입자
    const n = 160; const pos = new Float32Array(n * 3).fill(-999); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    // 둥근 물방울 텍스처 (네모 점 대신)
    const dc = document.createElement('canvas'); dc.width = dc.height = 32; const dg = dc.getContext('2d')!; const rg = dg.createRadialGradient(13, 12, 1, 16, 16, 15);
    rg.addColorStop(0, 'rgba(255,255,255,1)'); rg.addColorStop(.45, 'rgba(225,240,248,.9)'); rg.addColorStop(1, 'rgba(200,230,245,0)'); dg.fillStyle = rg; dg.beginPath(); dg.arc(16, 16, 15, 0, 7); dg.fill();
    const dropTex = new THREE.CanvasTexture(dc);
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: '#e8f4f8', map: dropTex, size: .11, transparent: true, opacity: .9, depthWrite: false }));
    pts.frustumCulled = false; pts.renderOrder = 3; this.world.scene.add(pts);
    this.splash = { pts, pos, vel: new Float32Array(n * 3), life: new Float32Array(n), n };
    for (let i = 0; i < 4; i++) this.npc.push({ st: 0, t: 0, fish: null, seat: [6, 3, 2, 1][i], next: 20 + Math.random() * 40, len: 0, dur: 5 });
    this.applySettings();
    preloadRealFish(); // 목록만 읽음 — 모델은 필요할 때 어종별로 불러옴
    // 타이틀 장면
    this.titleScene();
    this.menus.show('title');
    window.addEventListener('resize', () => this.world.resize());
    document.addEventListener('visibilitychange', () => { if (document.hidden) { if (this.inTrip && !this.paused) this.openPause(); sfx.ctx?.suspend(); } else sfx.ctx?.resume(); });
    for (const ev of ['pointerdown', 'touchend', 'click']) window.addEventListener(ev, () => sfx.init(), { once: true });
    (window as any).__game = this; (window as any).__species = SP; (window as any).__THREE = THREE; (window as any).__putX = putX; (window as any).__sfx = sfx; (window as any).__mkFish = makeFishModel; (window as any).__ensureReal = ensureReal;
    const boot = document.getElementById('boot')!; (document.getElementById('bootBar') as HTMLElement).style.width = '100%';
    setTimeout(() => { boot.style.opacity = '0'; setTimeout(() => boot.remove(), 650); }, 250);
    requestAnimationFrame(() => this.loop());
  }
  slowN = 0; sprayT = 0; floatY = 0; chumLeft = 30; chumCd = 0; chumType: ChumType = 'krill'; chumManual = false; chumFor = ''; chumStock: Record<ChumType, number> = { krill: 30, bread: 20, sardine: 15, worm: 15 };
  chumFx: { pts: THREE.Points; vel: Float32Array; t: number; target: THREE.Vector3; landed: boolean }[] = []; chumCloud: THREE.Sprite[] = [];
  // ── 시점: 1인칭 → 3인칭 → 전경 ──
  cycleView() {
    const order: ('fp' | 'tp' | 'wide')[] = ['fp', 'tp', 'wide']; const v = order[(order.indexOf(this.save.settings.view || 'fp') + 1) % 3];
    this.save.settings.view = v; persist(this.save); this.world.setView(v); this.refreshTools();
    this.hud.toast({ fp: '1인칭 시점', tp: '3인칭 시점 (어깨 뒤)', wide: '전경 시점' }[v], 'info', 1200);
  }
  // ── 집어등 켜기/끄기 (배: 배 집어등, 방파제: 휴대용 집어등) ──
  toggleLamp() {
    const s = this.sim; if (!s) return; s.lampOn = !s.lampOn; if (s.lampOn) sfx.lampOn(); else sfx.click();
    if (this.world.platform === 'pier') this.world.pierLampOn = s.lampOn ? 1 : 0;
    this.setT = 0; this.refreshTools();
    this.hud.toast(s.lampOn ? (this.world.night > .3 ? '집어등을 켰어요. 밤 고기(갈치·볼락·오징어)가 모여요.' : '집어등을 켰어요. 효과는 밤에 커져요.') : '집어등을 껐어요.', 'info', 2200);
  }
  // ── 밑밥 던지기: 찌(또는 채비) 근처로 크릴 한 주걱 ──
  // 노리는 고기(없으면 지금 가장 잘 무는 고기)에 맞춰 밑밥 자동 선택 — 직접 바꾸면 그 판은 그대로
  autoChum() {
    const s = this.sim; if (!s || this.chumManual) return; let id = s.targetId;
    if (!id && this.trip) { const a = activeSpecies({ ...this.trip.env, lightBoost: 1 })[0]; id = a?.s.id || ''; }
    if (!id || id === this.chumFor) return; this.chumFor = id; const c = bestChum(id); if (this.chumStock[c] > 0 && c !== this.chumType) { this.chumType = c; this.refreshTools(); }
  }
  throwChum() {
    const s = this.sim; if (!s || this.chumCd > 0) return;
    if (this.chumStock[this.chumType] <= 0) { this.hud.toast('이 밑밥을 다 썼어요. 🔄로 다른 밑밥을 고르세요.', 'warn', 1800); return; }
    if (['moving', 'fight', 'surface'].includes(s.phase)) return;
    this.autoChum();
    this.chumStock[this.chumType]--; this.chumCd = 2.2; s.throwChum(this.chumType); sfx.cast();
    const W = this.world; const from = W.tackle.tipWorld.clone().lerp(new THREE.Vector3().setFromMatrixPosition(W.body.matrixWorld), .7);
    const target = (s.isCastRig() && s.rigH > 3 ? new THREE.Vector3(s.rigPos.x, 0, s.rigPos.z) : new THREE.Vector3(s.rigPos.x - 1.5, 0, s.rigPos.z)).add(new THREE.Vector3((Math.random() - .5) * 2, 0, (Math.random() - .5) * 2));
    const n = 40, pos = new Float32Array(n * 3), vel = new Float32Array(n * 3);
    const T = 1.1, d = target.clone().sub(from);
    for (let i = 0; i < n; i++) { pos[i * 3] = from.x; pos[i * 3 + 1] = from.y; pos[i * 3 + 2] = from.z;
      vel[i * 3] = d.x / T + (Math.random() - .5) * 1.6; vel[i * 3 + 1] = (d.y + 4.9 * T * T) / T + (Math.random() - .5) * 1.2; vel[i * 3 + 2] = d.z / T + (Math.random() - .5) * 1.6; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: { krill: '#d9784a', bread: '#e8d9b0', sardine: '#aab8c8', worm: '#8a4a4a' }[this.chumType], size: .09, sizeAttenuation: true })); pts.frustumCulled = false; W.scene.add(pts);
    this.chumFx.push({ pts, vel, t: 0, target, landed: false }); this.refreshTools();
  }
  updateChum(dt: number) {
    const W = this.world; this.chumCd = Math.max(0, this.chumCd - dt);
    for (const c of this.chumFx) {
      c.t += dt; const p = c.pts.geometry.attributes.position as THREE.BufferAttribute; let below = 0;
      for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < -.05) { below++; continue; }
        c.vel[i * 3 + 1] -= 9.8 * dt; p.setXYZ(i, p.getX(i) + c.vel[i * 3] * dt, y + c.vel[i * 3 + 1] * dt, p.getZ(i) + c.vel[i * 3 + 2] * dt); }
      p.needsUpdate = true;
      if (!c.landed && below > p.count * .3) { c.landed = true; sfx.splash(.35); this.spawnSplash(c.target, 8, .7);
        // 물속으로 퍼지는 크릴 구름
        for (let k = 0; k < 3; k++) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: (W.tackle.floatGlow.material as THREE.SpriteMaterial).map, color: '#c06a3a', transparent: true, opacity: .55, depthWrite: false }));
          m.position.copy(c.target).add(new THREE.Vector3((Math.random() - .5) * 1.5, -.4 - k * .5, (Math.random() - .5) * 1.5)); m.scale.setScalar(1.2); m.userData.t = 0; W.scene.add(m); this.chumCloud.push(m); } }
    }
    this.chumFx = this.chumFx.filter(c => { if (c.t > 3) { W.scene.remove(c.pts); c.pts.geometry.dispose(); return false; } return true; });
    for (const m of this.chumCloud) { m.userData.t += dt; const t = m.userData.t; m.position.y -= dt * .25; m.scale.setScalar(1.2 + t * .25); (m.material as THREE.SpriteMaterial).opacity = Math.max(0, .55 * (1 - t / 25)); }
    this.chumCloud = this.chumCloud.filter(m => { if (m.userData.t > 25) { W.scene.remove(m); return false; } return true; });
  }
  refreshTools() {
    const s = this.sim; const v = this.save.settings.view || 'fp';
    const bv = document.getElementById('bView')!; bv.querySelector('small')!.textContent = { fp: '1인칭', tp: '3인칭', wide: '전경' }[v];
    const bl = document.getElementById('bLamp')!; bl.classList.toggle('on', !!s?.lampOn);
    const bc = document.getElementById('bChum') as HTMLButtonElement; const cn = { krill: '크릴', bread: '떡밥', sardine: '정어리', worm: '지렁이' }, ci = { krill: '🦐', bread: '🍞', sardine: '🐟', worm: '🪱' }; bc.querySelector('small')!.textContent = `${cn[this.chumType]} ${this.chumStock[this.chumType]}`; bc.querySelector('span')!.textContent = ci[this.chumType]; bc.disabled = this.chumStock[this.chumType] <= 0; const bt = document.getElementById('bChumT'); if (bt) bt.querySelector('small')!.textContent = cn[this.chumType];
  }
  qualityLevel() { const q = this.save.settings.quality; return q === 'low' ? 0 : q === 'mid' ? 1 : q === 'high' ? 2 : isMobile ? 1 : 2; }
  applyPR() {
    const q = this.save.settings.quality; const dpr = window.devicePixelRatio || 1;
    this.prMax = q === 'low' ? Math.min(dpr, 1) : q === 'mid' ? Math.min(dpr, 1.5) : q === 'high' ? Math.min(dpr, 2) : Math.min(dpr, isMobile ? 1.6 : 1.75);
    this.pr = q === 'auto' ? Math.min(this.prMax, isMobile ? 1.25 : 1.5) : this.prMax;
    this.world.setPixelRatio(this.pr);
  }
  applySimSettings(sim: FishingSim | null) { if (!sim) return; const st = this.save.settings; const RM: any = { .7: .5, 1: 1, 1.4: 1.7, 1.8: 2.6 }, SM: any = { .6: .45, 1: 1, 1.6: 1.9, 2.2: 3 }; sim.reelMul = RM[st.reelSpeed] ?? (st.reelSpeed || 1); sim.sinkMul = SM[st.sinkSpeed] ?? (st.sinkSpeed || 1); sim.stopMid = st.stopAt === 'mid'; }
  applySettings() {
    const st = this.save.settings; this.applySimSettings(this.sim); sfx.setMix(st.volume, st.sfxVol ?? 1, st.ambVol ?? 1, !!st.muted); this.world.shake = st.shake;
    document.body.classList.toggle('lefty', st.lefty);
    document.documentElement.style.setProperty('--pad-s', String(st.padScale ?? 1)); document.documentElement.style.setProperty('--pad-a', String(st.padAlpha ?? 1));
    const q = this.qualityLevel(); if (q !== this.world.quality) { this.world.quality = q; this.world.buildOcean(); this.world.applyQuality(); if (this.world.loc) this.world.setLocation(this.world.loc, 3); }
    this.applyPR();
  }
  // 실사 모델 지연 로딩: 도감·결과 그림이나 입질 때 필요한 어종만 불러오고, 끝나면 그림을 다시 그린다
  private wanted = new Set<string>();
  wantReal(sp: Species) {
    if (!hasModelFile(sp.id) || this.wanted.has(sp.id)) return; this.wanted.add(sp.id);
    ensureReal(sp.id).then(ch => { if (!ch) return; for (const k of [...this.thumbs.keys()]) if (k.startsWith(sp.id)) this.thumbs.delete(k); if (this.menus.cur && this.menus.cur !== 'title' && !this.inTrip) this.menus.show(this.menus.cur); });
  }
  bigThumb(sp: Species) { this.wantReal(sp); return renderThumb(this.world.renderer, sp, 720, false); }
  thumb(sp: Species, sil: boolean) {
    if (!sil) this.wantReal(sp);
    const k = sp.id + (sil ? '_s' : ''); let v = this.thumbs.get(k);
    if (!v) { v = renderThumb(this.world.renderer, sp, 150, sil); this.thumbs.set(k, v); }
    return v;
  }
  tripEnv() { return this.trip ? this.trip.env : null; }
  tripStats() { return this.trip?.stats || { count: 0, kg: 0, reward: 0 }; }
  // ── 보스 도전 ──
  startBoss(id: string) {
    const B = BOSSES.find(b => b.id === id); if (!B) return;
    this.menus.hide(); this.startTrip('deep', new Date(), 'now');
    const tr = this.trip!; tr.simple = true; tr.relax = false; tr.boss = id; tr.left = B.time;
    { const s0 = this.sim!; if (s0.phase === 'moving') { s0.newSpot(); s0.phase = 'ready'; s0.moveT = 0; tr.travelLeft = 0; this.world.moving = 0; } }
    this.hud.endTutorial(); document.body.classList.remove('firstrun');
    sfx.bossWarn(); setTimeout(() => sfx.bossVoice(id, 1), 1200); vibrate(this.save.settings.vibrate, [80, 60, 120]);
    this.hud.cue(`⚠ 보스 출현! ${SP[id].name}`, 'warn', 2400); this.hud.toast(B.intro, 'cap', 3000);
    const go = () => {
      const s = this.sim; if (!s || this.trip !== tr) return;
      if (s.phase !== 'ready' && s.phase !== 'fishing') { setTimeout(go, 300); return; }
      const sp = { ...SP[id], bossScale: B.scale } as any;
      s.gear = { ...s.gear, reel: { ...s.gear.reel, cap: 400 } } as any;
      s.phase = 'fishing'; s.rigDepth = 6; s.lineOut = 24; s.rigPos.set(-16, -6, 4);
      s.hookFish({ sp, len: B.len, w: B.w } as any, 1);
      const f = s.fish[0]; const lineStr = Math.min(s.gear.line.str, s.gear.leader.str);
      f.fMax = lineStr * .7; f.staminaMax = B.hp; f.hold = 1;
      s.boss = { id, moves: B.moves, t: 0, next: 4, move: '', moveT: 0, base: f.fMax, strain: 0, jh: B.scale * .55 };
      const bb = document.getElementById('bossBar')!; bb.hidden = false; document.getElementById('bbName')!.textContent = `${'★'.repeat(B.stars)} ${SP[id].name}`;
    };
    setTimeout(go, 2200);
  }
  bossResult(win: boolean, id: string, sec: number, reward: number, first: boolean) {
    const B = BOSSES.find(b => b.id === id)!; const nm = SP[id].name;
    const body = win
      ? `<div style="text-align:center;font-size:44px">🏆</div><b>${nm}</b>를 ${sec}초 만에 이겼어요!<br>${first ? '첫 격파 보상' : '다시 격파 보상'} <b style="color:#c8ff3a">${reward.toLocaleString('ko-KR')}원</b><br><br>💙 ${nm}는 바다로 돌려보냈어요. 보스는 이기면 항상 놓아줘요.${id === 'bluewhale' ? '<br><small>흰수염고래는 실제로 멸종위기종이에요.</small>' : ''}`
      : `<div style="text-align:center;font-size:44px">🌊</div><b>${nm}</b>가 바다 깊이 사라졌어요.<br><br>💡 ${SP[id].tip}`;
    this.menus.confirm(win ? `보스 격파! ${B.title}` : '아깝다! 다시 도전?', body, [
      ['home', '나가기', () => { this.bossEnd(); }],
      ['again', '다시 도전', () => { this.bossEnd(true); this.startBoss(id); }],
    ]);
  }
  bossEnd(again = false) {
    const tr = this.trip; document.getElementById('bossBar')!.hidden = true;
    if (tr) { tr.bossDone = true; this.endTrip(); }
    if (!again) this.menus.show('boss');
  }
  // 모든 장비·채비·미끼·봉돌·장소를 처음부터 사용 가능 (보스도 전부 열림)
  unlockAll() {
    const sv = this.save;
    sv.owned = Array.from(new Set([...sv.owned, ...Object.keys(ALL_ITEMS)]));
    sv.sinkers = Array.from(new Set([...sv.sinkers, ...Object.keys(SINKER_PRICE).map(Number)])).sort((a, b) => a - b);
    sv.unlocked = Array.from(new Set([...sv.unlocked, ...LOCATIONS.map(l => l.id)]));
  }
  quickStart(locId: string) {
    const dep = this.menus.prepQuick(locId); const d = new Date(); d.setHours(12, 0, 0, 0);
    // 지금 시각이 그 포인트의 출항 시간이 아니면(예: 밤 전용 갈치 포인트) 그 포인트 시간으로 출항
    const h = new Date().getHours(); const pref = h >= 17 || h < 4 ? 'night' : h < 7 ? 'dawn' : h < 12 ? 'morning' : 'afternoon';
    { const l = LOC[locId]; const main = Object.entries(l.species || {}).sort((a: any, b: any) => b[1] - a[1])[0]; this.targetId = main && SP[main[0]] && (l.name + l.cat).includes(SP[main[0]].name) ? main[0] : ''; }
    this.startTrip(locId, d, dep === pref ? 'now' : dep, dep === 'afternoon' && h >= 15 && this.save.settings.golden !== false); /* v78: 하늘은 실제 시간대를 따름 — 노을 연출은 오후 3시 이후 출항일 때만 */
  }
  /* v79: 타이틀 배경 = 버튼에 적힌 '마지막 포인트'의 실제 풍경(방파제면 방파제, 배면 항구) */
  /* v81: 저장된 내 캐릭터·내 배를 월드에 적용 */
  applySkins() { const st: any = this.save.settings; if (this.world.charId !== (st.charSkin || 'man')) this.world.setChar(st.charSkin || 'man'); if (this.world.skinId !== (st.boatSkin || 'default')) this.world.setBoatSkin(st.boatSkin || 'default'); }
  titleScene() {
    const id = (this.save as any).lastSpot || 'pier_tip'; const loc = LOC[id] || LOC.pier_tip; const pier = loc.platform === 'pier';
    this.world.setLocation(loc, 3); this.world.setPlatform(pier ? 'pier' : 'boat'); this.world.scenery!.group.position.z = 0; this.world.setCam('title');
    const d = new Date(); const h = d.getHours() + d.getMinutes() / 60;
    this.world.setTime(d, h, { ...weatherFor(d, loc), kind: 'clear', cloud: .25, fog: .05, rain: 0, wave: .5 } as any, lunarAge(d));
  }
  resetAll() { this.save = reset(); this.unlockAll(); persist(this.save, true); this.menus.g = this; this.applySettings(); }

  // ── 출조 ──
  startTrip(locId: string, date: Date, depart: string, golden = false) {
    this.chumManual = false; this.chumFor = ''; setTimeout(() => this.autoChum(), 1800);
    sfx.init();
    const loc = LOC[locId]; let w = weatherFor(date, loc); const age = lunarAge(date);
    // v76 빠른 낚시: 레퍼런스처럼 맑은 노을 바다에서 시작 (바람·파도는 그대로)
    if (golden) w = { ...w, kind: w.kind === 'clear' ? 'clear' : 'cloudy', label: w.kind === 'clear' ? w.label : '구름 조금', cloud: Math.min(w.cloud, .45), fog: Math.min(w.fog, .08), rain: 0 };
    const nowD = new Date(); const h0 = golden ? this.world.goldenHour(date) - loc.travel / 60 : depart === 'now' || !DEPART_HOUR[depart] ? nowD.getHours() + nowD.getMinutes() / 60 : DEPART_HOUR[depart];
    const env: Env = { date, hour: h0, loc, weather: w, tideStrength: mulTtae(age).strength, moonAge: age, lightBoost: 1 };
    this.trip = {
      loc, date, depart, hour: h0, endHour: h0 + loc.travel / 60 + 6, travel: loc.travel / 60, travelLeft: loc.travel / 60, env,
      stats: { count: 0, kg: 0, reward: 0, bySp: {}, best: null, lost: 0, released: 0, xp: 0, locName: loc.name, dateStr: fmtDate(date) },
      pendingMove: false, ending: false, revealed: false,
      simple: this.save.settings.mode === 'easy', relax: !!this.save.settings.relax, boss: '', bossDone: false, left: 180, run: emptyRun(), combo: 0, lastCatch: -999,
    };
    if (this.trip.simple) this.trip.endHour = 999;
    (this.trip as any).golden = golden; this.world.sunYaw = 0; this.world.goldenMode = golden;
    const pier = loc.platform === 'pier';
    this.world.setLocation(loc, Math.floor(date.getTime() / 864e5) + locId.length);
    this.world.setPlatform(pier ? 'pier' : 'boat'); this.applySkins();
    this.world.scenery!.group.position.z = pier ? 0 : -260;
    this.world.decor.build(loc.id, loc.scene, pier, loc.depth[1]).catch(() => { }); /* 필요한 모델만 이 시점에 받음 */
    document.getElementById('dragRow')!.style.display = this.save.settings.mode === 'easy' ? 'none' : '';
    this.world.setCam('fp'); this.world.lookYaw = 0; this.world.lookPitch = -.12;
    const sim = new FishingSim(); sim.assist = this.save.settings.assist; sim.targetId = this.targetId; this.applySimSettings(sim);
    const gear = resolveGear(this.save.equip); sim.setup(env, gear); sim.skill = this.level();
    sim.easy = this.save.settings.mode === 'easy';
    sim.rodLv = this.save.counters.rodLv || 1;
    // 첫 고기는 꼭 잡히게, 간단 모드는 입질이 조금 더 잦게
    sim.boost = this.save.stats.fish === 0 ? 10 : sim.easy ? 10 : 1;
    sim.lampBoost = pier ? 1.35 : gear.lightBoost; sim.lampOn = !pier; this.world.pierLampOn = 0; this.chumLeft = 30; this.chumStock = { krill: 30, bread: 20, sardine: 15, worm: 15 }; this.chumCd = 0;
    this.world.view = this.save.settings.view || 'fp';
    if (pier) { sim.newSpot(); sim.phase = 'ready'; this.trip.travelLeft = 0; } else { sim.phase = 'moving'; sim.moveT = 6; }
    this.sim = sim; this.applyGearVisual(gear); this.refreshTools();
    this.inTrip = true; this.paused = false; this.hud.show(true);
    this.save.stats.trips++; persist(this.save);
    sfx.voice('v_jogun', .3);
    if (pier) this.hud.toast(`<b>${loc.name}</b> 도착! 앞 수심 약 ${sim.spotDepth.toFixed(0)}m. ${sim.isCastRig() ? '찌를 던져 보세요.' : '채비를 내려 보세요.'}`, 'info', 4200);
    else { setTimeout(() => sfx.voice('v_depart'), 2900); this.hud.toast(`🚤 조군선장과 함께 <b>${josa(loc.name, '으로/로')}</b> 출항! 이동 시간 약 ${loc.travel}분`, 'cap', 4200); }
    if (w.kind === 'fog') this.hud.toast('해무가 짙어요. 시야가 좁습니다.', 'warn');
    if (!this.save.tutorial || (this.trip.simple && !this.save.counters.simpleTut)) this.hud.tutStep = 0;
    document.body.classList.toggle('firstrun', this.hud.tutStep >= 0 && this.trip.simple);
    if (this.trip.simple) setTimeout(() => this.hud.toast(`🎯 오늘의 미션: <b>${todayMission().label}</b>`, 'info', 3600), 900);
    if (!this.landLight) { this.landLight = new THREE.PointLight('#fff1dc', 0, 4, 1.4); this.world.scene.add(this.landLight); } // 미리 만들어 둬서 랜딩 때 멈칫하지 않게
    // 갯바위: 파도가 바위에 부딪히는 소리, 갈매기 더 자주
    this.world.vivid = this.trip?.simple ? 1 : 0; this.initPlayer();
    if (this.world.platform === 'pier') this.world.placeShore(this.trip!.loc.scene); else this.world.shoreAnglers.forEach(a => a.g.visible = false);
    for (const n of this.npc) { n.next = 6 + Math.random() * 20; }
    this.joinNet(locId);
    const rockLoc = this.trip?.loc.scene === 'rock'; (this as any).lastCrash = 0; sfx.gullK = rockLoc ? 2.2 : 1;
    if (this.world.scenery) this.world.scenery.group.userData.onSpray = (p: THREE.Vector3, big: number) => {
      const d = p.distanceTo(this.world.camera.position); const g = Math.max(0, Math.min(1, 1.25 - d / 26)) * (.55 + big * .45);
      const now = performance.now(); if (g > .05 && this.trip && now - (this as any).lastCrash > 3000) { (this as any).lastCrash = now; sfx.rockCrash(g); }
    };
  }
  joinNet(locId: string) {
    const badge = document.getElementById('netBadge');
    void net.join(locId, {
      onPeers: ps => { this.peers = ps; if (badge) { badge.textContent = ps.length ? `👥 함께 낚시 ${ps.length + 1}명` : ''; badge.classList.toggle('on', ps.length > 0); } },
      onJoin: p => { if (this.inTrip) this.hud.toast(`👋 <b>${p.nick}</b>님이 같은 포인트에 왔어요!`, 'npc', 2600); },
      onCatch: (nick, sp, len) => { if (this.inTrip && !this.busyFish()) { this.hud.toast(`🐟 <b>${nick}</b>님 ${sp} ${len}cm!`, 'npc', 2800); sfx.thump(.3); } },
    });
  }
  lvSeen = -1; lvN = 0;
  level() { let lv = 1, need = 60, acc = 0; while (this.save.xp >= acc + need && lv < 30) { acc += need; lv++; need = Math.round(need * 1.35); } return lv; }
  applyGearVisual(g: Gear) {
    const t = this.world.tackle; t.setRod(g.rod.len, g.rod.color); t.buildReel(g.reel.kind); t.setLure(g.bait.cat, g.bait.color);
  }
  gearChanged() {
    if (!this.sim) return; const g = resolveGear(this.save.equip); this.sim.setGear(g); this.applyGearVisual(g);
    if (['fishing', 'dropping', 'biting', 'snag'].includes(this.sim.phase)) { this.sim.resetRig(); this.sim.reupT = 2; this.hud.toast('채비를 올려 새로 묶었습니다.'); }
  }
  openPause() { if (!this.inTrip) return; this.paused = true; this.hud.show(false); this.menus.show('pause'); }
  resume() { this.paused = false; this.hud.show(true); }
  endTrip() {
    void net.leave(); sfx.uw = false; sfx.bossOn = false;
    for (const m of this.school) { this.world.scene.remove(m.group); m.dispose(); } this.school = []; this.world.underwater = false; this.world.turn = 0; if (this.world.scenery) this.world.scenery.group.visible = true; document.getElementById('uwfx')!.className = '';
    if (this.land) { const L: any = this.land; this.resetBoard(); this.world.camera.fov = L.fov0; this.world.camera.updateProjectionMatrix(); (this.splash.pts.material as THREE.PointsMaterial).size = .11; }
    if (!this.trip) return;
    const st = this.trip.stats; this.save.counters.maxTripKg = Math.max(this.save.counters.maxTripKg || 0, st.kg);
    this.checkMissions(); persist(this.save, true);
    for (const c of this.chumFx) this.world.scene.remove(c.pts); for (const m of this.chumCloud) this.world.scene.remove(m); this.chumFx = []; this.chumCloud = [];
    this.world.setPlatform('boat'); this.clearFish(); for (const n of this.npc) { if (n.fish) { this.world.scene.remove(n.fish.group); n.fish.dispose(); n.fish = null; } n.st = 0; n.t = 0; if (n.line) n.line.visible = false; }
    this.land = null; this.inTrip = false; this.paused = false; this.sim = null; this.hud.show(false);
    document.getElementById('sheet')!.className = '';
    if (this.trip.simple) {
      const R = this.trip.run; const best = !this.trip.relax && R.score > (this.save.counters.bestScore || 0) && R.score > 0;
      if (best) this.save.counters.bestScore = R.score; persist(this.save, true);
      this.menus.show('result', { run: R, stats: st, best, dailyDone: !!this.save.counters['daily_' + dayKey()], dailyRun: todayMission().get(R) >= todayMission().goal });
    } else this.menus.show('summary', { stats: st });
    this.trip = null; document.getElementById('edge')!.className = ''; document.getElementById('reveal')!.className = '';
    this.titleScene(); this.world.moving = 0;
  }
  peteObj: THREE.Object3D | null = null; peteT = 0;
  thS = 1; sadT = 0; cheerT = 0; jc: { t: number; dur: number; D: number; side: number; in?: boolean } | null = null; jcRt: THREE.Vector3 | null = null;
  jcZoom = 0;
  // v77 입질 그림자: 메인 바다 화면에서 찌(줄 들어간 곳) 쪽으로 다가오는 검은 고기 그림자 + 파문. 크기만 짐작, 어종은 챔질 뒤 공개
  shadow: THREE.Mesh | null = null; shSt: { x: number; z: number; a: number; len: number; on: number; rT: number } | null = null;
  biteShadow(dt: number, s: FishingSim, at: THREE.Vector3) {
    const W = this.world;
    if (!this.shadow) {
      const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d')!; g.filter = 'blur(6px)'; g.fillStyle = '#000';
      g.beginPath(); g.ellipse(118, 48, 92, 26, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.moveTo(28, 48); g.lineTo(4, 22); g.lineTo(10, 48); g.lineTo(4, 74); g.closePath(); g.fill();
      const t = new THREE.CanvasTexture(c); const m = new THREE.Mesh(new THREE.PlaneGeometry(1, .375), new THREE.MeshBasicMaterial({ map: t, color: '#04121c', transparent: true, opacity: 0, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.renderOrder = 3; m.frustumCulled = false; W.scene.add(m); this.shadow = m;
    }
    const sh = this.shadow; const mat = sh.material as THREE.MeshBasicMaterial;
    const active = !this.land && (!!s.approach || s.phase === 'biting');
    if (active && !this.shSt) { const a = Math.random() * Math.PI * 2, d = 3.5 + Math.random() * 2; const len = s.approach ? (s.approach.sp.len[0] + s.approach.sp.len[2]) / 2 : 30; this.shSt = { x: at.x + Math.cos(a) * d, z: at.z + Math.sin(a) * d, a: 0, len, on: 0, rT: 0 }; }
    const st = this.shSt; if (!st) { mat.opacity = 0; sh.visible = false; return; }
    st.on += ((active ? 1 : 0) - st.on) * Math.min(1, dt * (active ? 2.5 : 6));
    if (!active && st.on < .02) { this.shSt = null; sh.visible = false; return; }
    const tx = at.x - st.x, tz = at.z - st.z; const dd = Math.hypot(tx, tz); const biting = s.phase === 'biting';
    const spd = biting ? .6 : Math.min(2.2, .6 + dd * .5); const want = Math.atan2(tz, tx) + Math.sin(W.t * (biting ? 9 : 3)) * (biting ? .6 : .25);
    st.a += Math.atan2(Math.sin(want - st.a), Math.cos(want - st.a)) * Math.min(1, dt * 4);
    if (dd > (biting ? .05 : .25)) { st.x += Math.cos(st.a) * spd * dt; st.z += Math.sin(st.a) * spd * dt; }
    if (biting) { st.x += Math.sin(W.t * 17) * .004; }
    st.rT -= dt; if (st.rT <= 0) { st.rT = biting ? .35 : .9; this.ripple(new THREE.Vector3(st.x, 0, st.z), biting ? .45 : .3); }
    const L = Math.max(.6, st.len / 100 * 2.2); sh.scale.set(L, L, 1); sh.visible = true; /* 멀리서도 보이게 실제보다 크게, 크기 비율은 유지 */
    sh.position.set(st.x, W.wf.height(st.x, st.z) + .03, st.z); sh.rotation.set(-Math.PI / 2, 0, -st.a); mat.opacity = st.on * (.55 + W.night * .2);
  }
  busyFish() { const p = this.sim?.phase; return p === 'biting' || p === 'fight' || p === 'surface' || !!this.sim?.approach; }
  hookset() {
    const s = this.sim; if (!s) return; this.kick = .55; s.hookset();
  }
  clearFish() { for (const m of this.fishM) { this.world.scene.remove(m.group); m.dispose(); } this.fishM = []; }

  // ── 이벤트 처리 ──
  handle(e: { type: string; text?: string; kind?: string; data?: any }) {
    const s = this.sim!; const hud = this.hud; const vib = this.save.settings.vibrate; const assist = this.save.settings.assist;
    switch (e.type) {
      case 'msg': hud.toast(e.text!, e.kind); break;
      case 'drop': sfx.clutch(); break;
      case 'clutch': sfx.clutch(); break;
      case 'bottom': sfx.bottom(); vibrate(vib, 25); hud.toast(`바닥! 수심 ${s.rigDepth.toFixed(1)}m — 살짝 감아 띄우세요`, 'info', 2200); this.world.tackle.vib = .5; break;
      case 'tap': { const str = e.data.str; if (!s.isFloat()) sfx.tick(Math.min(1.2, str)); vibrate(vib, tapPattern(s.bite?.sp.bite, str)); this.world.tackle.vib = Math.max(this.world.tackle.vib, (s.isFloat() ? .15 : .4) + str * (s.isFloat() ? .2 : .6)); if (assist) hud.cue(s.isFloat() ? '찌 깜빡…' : '툭', '', 350); if (s.isFloat()) this.ripple(this.world.tackle.float.position, .5 + str * .3); break; }
      case 'pull': sfx.bite(); if (s.isFloat()) { this.ripple(this.world.tackle.float.position, 1.4); setTimeout(() => this.ripple(this.world.tackle.float.position, 1), 180); } sfx.thump(1); vibrate(vib, 45); this.world.tackle.vib = 1.2; if (assist) hud.cue(s.isFloat() ? '찌가 쑥! 챔질!' : e.data?.squid ? '멈칫! 챔질!' : e.data?.strike ? '쾅! 챔질!' : '끌고 간다! 챔질!', 'warn', this.save.settings.mode === 'easy' ? 1800 : 900); if (s.isFloat()) this.spawnSplash(new THREE.Vector3(s.rigPos.x, 0, s.rigPos.z), 4, .6); break;
      case 'weight': vibrate(vib, 20); if (assist) hud.cue('묵직…', '', 900); break;
      case 'bitestart': break;
      case 'approach': if (this.trip?.simple) { sfx.tick(.35); vibrate(vib, 12); } { const id = e.data?.sp; if (id && hasModelFile(id) && !hasReal(id)) ensureReal(id); } break; /* v77: 다가올 때 미리 실사 모델을 불러 둬서, 걸린 뒤 그림 모델(길쭉한 임시 모양)이 보이지 않게 */
      case 'hookanim': this.kick = .55; sfx.hookset(); vibrate(vib, 60); break;
      case 'hookset': if (e.kind === 'miss') { hud.cue(e.data?.early ? '너무 빨랐어요!' : e.data?.late ? '늦었어요!' : '헛챔질', 'bad'); hud.toast(e.text!, 'warn', 2400); } break;
      case 'jig': hud.toast('고패질! 입질 확률 ↑', 'info', 1200); break;
      case 'hooked': {
        sfx.thump(1.3); vibrate(vib, [60, 40, 90]); hud.cue('히트!', 'good', 1100);
        const w = e.data.w; this.moment(w > 4 ? .75 : .45, w > 4 ? 1 : .7); if (w > 1.2 || Math.random() < .3) sfx.voice('v_hit', .5); hud.toast(w > 4 ? '엄청 무겁다! 대물 예감!' : w > 1.2 ? '묵직한 손맛! 드랙을 확인하세요' : '걸었다! 천천히 감아 올리세요', 'good');
        this.clearFish(); const f = s.fish[0]; const m = makeFishModel(f.sp, f.len); m.setPose('fight'); this.world.scene.add(m.group); this.fishM.push(m);
        if (hasModelFile(f.sp.id) && !hasReal(f.sp.id)) ensureReal(f.sp.id).then(ch => { const i = this.fishM.indexOf(m); if (ch && i >= 0) { const n2 = makeFishModel(f.sp, f.len); n2.setPose(m.mode); n2.group.position.copy(m.group.position); n2.group.quaternion.copy(m.group.quaternion); this.world.scene.remove(m.group); m.dispose(); this.world.scene.add(n2.group); this.fishM[i] = n2; } });
        this.trip!.revealed = false;
        if (this.hud.tutStep >= 0) this.hud.tutStep = 1; break;
      }
      case 'multi': { hud.toast(e.text!, 'good'); const f = s.fish[s.fish.length - 1]; const m = makeFishModel(f.sp, f.len); m.setPose('fight'); this.world.scene.add(m.group); this.fishM.push(m); sfx.thump(.7); break; }
      case 'run': vibrate(vib, [30, 20, 55]); break;
      case 'shake': vibrate(vib, [20, 30, 20]); break;
      case 'jump': vibrate(vib, [70, 30, 70]); hud.cue('점프!', 'warn'); hud.toast(e.text!, 'warn', 1800); sfx.splash(1.2); this.spawnSplash(s.fish[0].pos, 22, 3); break;
      case 'charge': vibrate(vib, [18, 18, 18, 18, 18, 18]); hud.toast(e.text!, 'warn', 1800); break;
      case 'spin': if (Math.random() < .5) hud.toast('몸을 비틀며 버틴다!', 'warn', 1400); break;
      case 'surface': {
        const f = s.fish[0]; sfx.splash(1); this.spawnSplash(f.pos, 18, 2);
        hud.cue(this.trip?.simple ? '떴다!' : f.sp.name, 'good', 1200); hud.toast(`${this.trip?.simple ? '물고기가' : josa(f.sp.name, '이/가')} 수면에 떴습니다! ${f.w > 2.5 ? '뜰채나 갸프로 안전하게!' : '들어뽕 해도 될 크기예요.'}`, 'good');
        if (this.hud.tutStep >= 0) this.hud.tutStep = 2; break;
      }
      case 'break': { this.sadT = 2.2;
        if (this.trip?.boss && !this.trip.bossDone) { this.trip.bossDone = true; document.getElementById('bossBar')!.hidden = true; const id = this.trip.boss; setTimeout(() => this.bossResult(false, id, 0, 0, false), 1800); }
        sfx.snap(); sfx.fail(); vibrate(vib, 220); if (this.trip?.simple) { hud.cue('아깝다!', 'warn', 1200); hud.toast(`${e.text ? '❗ 이유: ' + e.text + '<br>' : ''}괜찮아요! 다시 던져 봐요 🎣`, 'warn', 4200); } else { hud.cue('팅!', 'bad', 1100); hud.toast(e.text!, 'bad', 3600); }
        if (e.data?.sp) { this.save.stats.lost++; this.trip!.stats.lost++; }
        if (e.data?.rigLost) this.rigCost(); this.clearFish(); break;
      }
      case 'bossmove': {
        const mv = e.data?.move; if (mv === 'end') { hud.cue(e.text!, 'good', 1000); break; }
        hud.cue(e.text!, mv === 'ink' ? 'warn' : 'bad', 1800); hud.toast(mv === 'ink' ? '앞이 안 보여요! 잠깐 기다렸다 감으세요' : '손을 떼세요! 이때 감으면 줄이 끊어져요', mv === 'ink' ? 'warn' : 'bad', 1800); vibrate(vib, mv === 'ink' ? 60 : [120, 40, 160]); sfx.thump(1.6); if (this.trip?.boss) sfx.bossVoice(this.trip.boss, .9);
        this.moment(.35, .9); if (mv === 'jump' || mv === 'tail') { const f = s.fish[0]; if (f) this.spawnSplash(f.pos.clone().setY(0), 30, 4); sfx.splash(1.4); }
        if (mv === 'ink') { const el = document.getElementById('uwfx'); if (el) { el.classList.add('ink'); setTimeout(() => el.classList.remove('ink'), 2200); } }
        break;
      }
      case 'bosssplash': { const p = new THREE.Vector3(e.data.x, 0, e.data.z); this.spawnSplash(p, 60, 7); this.ripple(p, 4); sfx.bigSplash(1); sfx.thump(1.8); vibrate(vib, [160, 60, 220]); this.moment(.4, .8); break; }
      case 'bossstrain': hud.cue(e.text!, 'bad', 900); vibrate(vib, 200); break;
      case 'bosswin': {
        const tr = this.trip!; const id = e.data.sp; const B = BOSSES.find(b => b.id === id)!; const sec = Math.round(B.time - tr.left);
        const k = 'boss_' + id; const first = !this.save.counters[k]; const reward = first ? B.reward : Math.round(B.reward * .2);
        this.save.money += reward; this.save.counters[k] = first ? sec : Math.min(this.save.counters[k], sec); persist(this.save, true);
        { const wk = weekKey(), rk = 'wkb_' + wk + '_' + id; if (!this.save.counters[rk] || sec < this.save.counters[rk]) { this.save.counters[rk] = sec; net.submitRank(wk, 'boss_' + id, 400 - sec, this.save.counters.rodLv ? `낚싯대 Lv.${this.save.counters.rodLv}` : '보스 도전'); } }
        tr.bossDone = true; document.getElementById('bossBar')!.hidden = true;
        hud.cue('🏆 보스 격파!', 'good', 2600); sfx.fanfare(); vibrate(vib, [100, 60, 100, 60, 200]); this.moment(1.2, 1);
        this.bossWin = { id, sec, reward, first };
        const bf = s.bossFish; if (bf && this.fishM.length) { s.fish = [bf]; this.startBossLanding(bf.sp, B); s.fish = []; }
        else { this.clearFish(); setTimeout(() => this.bossResult(true, id, sec, reward, first), 2000); }
        break;
      }
      case 'escape': { this.sadT = 2.2;
        if (this.trip?.boss && !this.trip.bossDone) { this.trip.bossDone = true; document.getElementById('bossBar')!.hidden = true; const id = this.trip.boss; setTimeout(() => this.bossResult(false, id, 0, 0, false), 1800); }
        if (this.trip?.simple) { hud.cue('아깝다!', 'warn', 1200); hud.toast(`${e.text ? '❗ 이유: ' + e.text + '<br>' : ''}괜찮아요! 다음엔 꼭 잡아요 🎣`, 'warn', 4200); } else { hud.cue('빠졌다…', 'bad', 1100); hud.toast(e.text!, 'bad', 3200); } this.save.stats.lost++; this.trip!.stats.lost++; sfx.fail();
        if (e.data?.rigLost) this.rigCost();
        for (const m of this.fishM) { m.setPose('swim'); } setTimeout(() => this.clearFish(), 900); break;
      }
      case 'snag': sfx.thump(.6); vibrate(vib, 40); hud.cue('밑걸림!', 'warn'); hud.toast(e.text!, 'warn', 3200); break;
      case 'free': sfx.click(); break;
      case 'tangle': hud.toast(e.text!, 'npc', 3600); break;
      case 'baitgone': hud.toast('미끼가 따였어요. <b>회수</b>해서 새 미끼를 다세요.', 'warn', 3200); break;
      case 'rebait': hud.toast('새 미끼를 끼웠습니다.', 'info', 1500); break;
      case 'upready': if (this.trip?.pendingMove) this.startMove(); else if (this.trip?.ending) this.finishTrip(); break;
      case 'cast': sfx.cast(); sfx.setSpool(4); setTimeout(() => sfx.setSpool(0), 900); break;
      case 'splash': sfx.plop(); this.spawnSplash(s.rigPos.clone().setY(0), 10, 1.2); break;
      case 'captainmove': {
        if (this.trip!.ending) break;
        sfx.horn(2); sfx.voice('v_move', 1.6); hud.toast('포인트 이동합니다! 채비 올려 주세요~', 'cap', 3500); this.trip!.pendingMove = true;
        if (['fishing', 'dropping', 'biting'].includes(s.phase)) s.reup(); else if (s.phase === 'ready') this.startMove();
        break;
      }
      case 'arrived': {
        sfx.horn(1); sfx.voice(Math.random() < .5 ? 'v_drop' : 'v_drop2', .9); this.world.moving = 0;
        const rec = s.recSinker();
        hud.toast(`자, 내리세요! 수심 <b>${s.spotDepth.toFixed(0)}m</b>. ${this.trip!.travelLeft > 0 ? s.loc.captain : ''} (권장 봉돌 ${rec}호)`, 'cap', 5200);
        this.trip!.travelLeft = 0;
        if (s.gear.sinker < rec * .55 && !s.isCastRig()) hud.toast(`지금 봉돌(${s.gear.sinker}호)은 가벼워요. 메뉴 → 채비 변경에서 바꿔 보세요.`, 'warn', 4200);
        break;
      }
      case 'landed': this.cheerT = 2.4; sfx.success(); vibrate(vib, [40, 50, 90]); this.slowT = Math.max(this.slowT, .5); this.startLanding(e.data.fish, e.data.method); break;
    }
  }
  rigCost() {
    const s = this.sim!; const c = Math.round((s.gear.rig.price * .12 + s.gear.sinker * 60 + 800) / 100) * 100;
    this.save.money = Math.max(0, this.save.money - c); persist(this.save); this.hud.toast(`채비 손실 −${won(c)}`, 'bad', 2400);
  }
  startMove() { const s = this.sim!; this.trip!.pendingMove = false; s.phase = 'moving'; s.moveT = 7; this.world.moving = 1; this.clearFish(); }
  finishTrip() { sfx.voice('v_home'); this.hud.toast('입항합니다. 수고하셨습니다!', 'cap'); setTimeout(() => this.endTrip(), 1600); }

  // ── 랜딩 연출 ──
  startLanding(list: { sp: Species; len: number; w: number; trophy: boolean }[], method: string) {
    const s = this.sim!; sfx.splash(1.1); if (method === 'net') { sfx.net(); sfx.voice('v_net'); }
    const from = s.fish.map(f => f.pos.clone());
    const ceph = ['octopus', 'squid', 'cuttle'].includes(list[0].sp.body);
    this.land = { t: 0, list, models: this.fishM.slice(), from, method, stage: 0, ink: ceph && list[0].sp.fight.ink && Math.random() < .6 };
    this.fishM = [];
    if (method === 'net') { this.world.tackle.net.visible = true; }
    this.world.tackle.board.visible = true; (this.land as any).fov0 = this.world.camera.fov; (this.land as any).dripT = 0;
    { const W = this.world, B = W.tackle.board, L0 = list[0].len; const LA: any = this.land;
      LA.bx0 = B.position.x; LA.zk = 1;
      // 보이는 가로 폭이 고기 길이의 1.5배쯤 되도록 줄자까지의 거리를 정한다
      const sq0 = ['squid', 'cuttle'].includes(list[0].sp.body); const Ld = Math.min(L0, 220); const wantW = Math.max(.9, Ld / 100 * (sq0 ? 1.8 : 1.55)); const half = THREE.MathUtils.degToRad(W.camera.fov / 2); // 작은 고기도 줄자 0~80cm가 다 보이게
      // 줄자가 바닥(갯바위·갑판) 아래로 파묻히지 않게 거리는 1.3m 안쪽으로, 큰 고기는 대신 화각을 넓혀 전부 담는다
      const need = 1.2 * wantW / (2 * Math.tan(half) * W.camera.aspect); const maxBd = W.platform === 'boat' ? 1.9 : 1.65;
      LA.bd = THREE.MathUtils.clamp(need, .45, maxBd);
      if (need > maxBd) { const f = 2 * Math.atan(Math.tan(half) * need / maxBd); LA.zk = Math.min(1.95, THREE.MathUtils.radToDeg(f) / W.camera.fov); } LA.fc = -.63 + wantW * .47; W.scene.attach(B); }
    (this.splash.pts.material as THREE.PointsMaterial).size = .028;
    setTimeout(() => sfx.drip(), 350);
    document.body.classList.remove('firstrun');
    if (this.hud.tutStep >= 0) { this.hud.endTutorial(); this.save.tutorial = true; this.save.counters.simpleTut = 1; persist(this.save); }
  }
  // 보스는 줄자 판에 올리지 않고, 배 옆으로 실제 크기 그대로 끌어올려 세로로 매단다 + 몇 미터짜리 줄자를 이어 붙여 옆에 세운다
  startBossLanding(sp: Species, B: any) {
    const W = this.world; sfx.splash(1.4); sfx.bigSplash?.();
    const m = this.fishM[0]; this.fishM = [];
    W.scene.attach(m.group); m.group.visible = true; m.group.traverse(o => { o.visible = true; }); if ((m.U as any).uUnder) (m.U as any).uUnder.value = 0;
    m.group.scale.setScalar(1); m.group.quaternion.identity(); m.group.position.set(0, 0, 0); m.group.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(m.group); const size = bb.getSize(new THREE.Vector3()); const Lm = Math.max(size.x, size.y, size.z);
    // 세로 화각에 길이의 80%가 들어오는 거리
    const vf = THREE.MathUtils.degToRad(W.camera.fov * 1.15 / 2); const D = Math.max(4, Lm / (2 * Math.tan(vf) * .55));
    const cp = W.camera.getWorldPosition(new THREE.Vector3()); const f = W.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
    const right = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize();
    const base = cp.clone().addScaledVector(f, D); base.y = 0;
    // 테이프 자: 노란 줄자, 1m마다 눈금과 숫자
    const meters = Math.round(B.len / 100); const cv = document.createElement('canvas'); cv.width = 128; cv.height = 2048; const c = cv.getContext('2d')!;
    c.fillStyle = '#f5c518'; c.fillRect(0, 0, 128, 2048); c.fillStyle = '#111'; c.font = 'bold 44px sans-serif'; c.textAlign = 'center';
    for (let i = 0; i <= meters * 10; i++) { const y = 2048 - i / (meters * 10) * 2048; const big = i % 10 === 0; c.fillRect(0, y - (big ? 3 : 1), big ? 70 : i % 5 === 0 ? 46 : 28, big ? 6 : 2); if (big && i > 0 && (meters <= 12 || (i / 10) % 2 === 0)) { c.save(); c.translate(98, y + 8); c.fillText(String(i / 10), 0, 14); c.restore(); } }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const tape = new THREE.Mesh(new THREE.PlaneGeometry(Lm * .03 + .12, Lm), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    W.scene.add(tape);
    const lit = new THREE.PointLight('#d6e4ff', 0, D * 4, 1); W.scene.add(lit);
    this.land = { t: 0, list: [{ sp, len: B.len, w: B.w, trophy: true }], models: [m], from: [m.group.position.clone()], method: 'boss', stage: 0, ink: false } as any;
    const LA: any = this.land; LA.boss = { base, right, f, Lm, D, tape, size, scale: B.scale, fov0: W.camera.fov, lit }; LA.fov0 = W.camera.fov; LA.dripT = 0;
    this.hud.cue(`🐉 ${sp.name} 끌어올리기!`, 'good', 1800);
  }
  updateBossLanding(dt: number) {
    const L: any = this.land; const W = this.world; const Bo = L.boss; const m = L.models[0]; L.t += dt;
    W.camera.fov += (Bo.fov0 * 1.15 - W.camera.fov) * Math.min(1, dt * 3); W.camera.updateProjectionMatrix();
    { const cy = W.camera.getWorldPosition(new THREE.Vector3()).y; const pt = L.stage < 2 ? Math.atan2(Bo.Lm * .5 - cy, Bo.D) : .05; W.lookPitch += (pt - W.lookPitch) * Math.min(1, dt * 3); }
    Bo.lit.position.copy(W.camera.getWorldPosition(new THREE.Vector3())).addScaledVector(Bo.f, Bo.D * .4).add(new THREE.Vector3(0, Bo.Lm * .3, 0)); Bo.lit.intensity = (1 + W.night * 1.6) * Math.max(1, Bo.D / 4);
    const yawTo = Math.atan2(-Bo.f.x, -Bo.f.z); void yawTo;
    if (L.stage < 2) {
      const k = Math.min(1, L.t / 1.8); const e = 1 - Math.pow(1 - k, 3);
      // 머리를 위로, 몸 옆면이 카메라를 보게 세운다
      { const X = new THREE.Vector3(0, 1, 0), Z = Bo.f.clone().negate(), Y = new THREE.Vector3().crossVectors(Z, X); m.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); }
      m.group.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), Math.sin(L.t * 1.3) * .12);
      m.group.position.copy(Bo.base).addScaledVector(Bo.right, -Bo.Lm * .08); m.group.position.y = 0; m.group.updateMatrixWorld(true);
      { const bb = new THREE.Box3().setFromObject(m.group); const want = -Bo.Lm * 1.05 + Bo.Lm * 1.08 * e + Math.sin(L.t * 1.7) * Bo.Lm * .01; m.group.position.y += want - bb.min.y; }
      m.setPose(L.stage === 1 ? 'flop' : 'hold'); m.update(dt * (L.stage === 1 ? .35 : 1), W.t);
      // 줄자는 몸 옆에 같이 올라온다
      const tb = new THREE.Box3().setFromObject(m.group);
      Bo.tape.position.copy(Bo.base).addScaledVector(Bo.right, Bo.size.y * .42 + .15); Bo.tape.position.y = (tb.min.y + tb.max.y) / 2;
      Bo.tape.scale.y = Math.max(.01, (tb.max.y - tb.min.y) / Bo.Lm);
      Bo.tape.lookAt(W.camera.getWorldPosition(new THREE.Vector3()).setY(Bo.tape.position.y));
      L.dripT -= dt; if (L.dripT <= 0) { L.dripT = .06; const wp = Bo.base.clone().addScaledVector(Bo.right, (Math.random() - .5) * Bo.Lm * .25); wp.y = 0; this.spawnSplash(wp, 3, 1.2 + Bo.Lm * .05); }
      if (L.stage === 0 && L.t > 1.8) { L.stage = 1; L.t = 0; sfx.bigSplash?.(); vibrate(this.save.settings.vibrate, [60, 40, 120]); this.hud.cue(`📏 ${(L.list[0].len / 100).toFixed(1)}m!!`, 'good', 2200); }
      if (L.stage === 1 && !L.shown && L.t > 3.2) { L.shown = true; this.showResult(); }
    } else {
      // 놓아주기: 그대로 물속으로 미끄러져 들어간다
      const k = Math.min(1, L.t / 1.6); m.group.position.y -= dt * Bo.Lm * 1.1 * (0.3 + k); m.update(dt, W.t);
      Bo.tape.position.y -= dt * Bo.Lm * .6; if (Math.random() < dt * 20) { const wp = Bo.base.clone(); wp.y = 0; this.spawnSplash(wp, 6, 2); }
      if (k >= 1) {
        sfx.splash(1.3); W.scene.remove(m.group); m.dispose(); W.scene.remove(Bo.tape); W.scene.remove(Bo.lit); (Bo.tape.material as any).map.dispose(); Bo.tape.geometry.dispose();
        W.camera.fov = Bo.fov0; W.camera.updateProjectionMatrix(); this.land = null; W.lookPitch = -.12; this.sim!.resetRig(); this.checkMissions();
      }
    }
  }
  landLight: THREE.PointLight | null = null;
  // ── 자유 이동: 걷기 · 점프 · 물에 빠지기 · 헤엄 · 잠수 · 올라가기 / 배 운전 ──
  pl = { mode: 'stand' as 'stand' | 'air' | 'swim', vy: 0, spawn: new THREE.Vector3(), dive: 0, stepT: 0, bob: 0 };
  drv = { v: 0, dist: 0, idle: 0, head: 0, auto: false, manual: false, px: 0, pz: 0 }; school: FishModel[] = [];
  ground(x: number, z: number): number | null {
    const sc = this.trip?.loc.scene;
    if (sc === 'pier' || sc === 'pierin') return x > -1.9 && x < 6.0 && z > -60 && z < 360 ? 3.0 : null;
    if (sc === 'rock') return x > -1.9 && x < 7.5 && z > -6 && z < 46 ? 3.0 + Math.max(0, x - 4) * .5 : null;
    return null;
  }
  initPlayer() { const b = this.world.body; this.pl.mode = 'stand'; this.pl.vy = 0; this.pl.dive = 0; this.pl.spawn.copy(b.position); this.drv.v = this.drv.dist = this.drv.idle = 0; this.world.turn = 0; this.hud.swimming = false; }
  updatePlayer(dt: number) {
    const tr = this.trip, s = this.sim, W = this.world, H = this.hud, P = this.pl; const B = document.body.classList;
    if (!tr || !s) { B.remove('canwalk', 'candrive', 'swimming'); return; }
    const free = (tr.simple || this.drv.manual) && s.phase === 'ready' && !this.land && !this.paused;
    const pier = W.platform === 'pier';
    B.toggle('canwalk', free && pier && P.mode !== 'swim'); B.toggle('swimming', pier && P.mode === 'swim'); B.toggle('candrive', free && !pier && !tr.ending);
    // 카메라가 물 아래면 물속 화면
    const cp = W.camera.getWorldPosition(new THREE.Vector3()); const under = cp.y < W.wf.height(cp.x, cp.z) * .8 - .12; document.getElementById('uwfx')!.classList.toggle('on', under); W.underwater = under; if (W.scenery) W.scenery.group.visible = !under;
    // 잠수하면 주변에 물고기 떼가 헤엄친다
    if (under && !this.school.length) {
      const acts = activeSpecies({ ...tr.env, lightBoost: 1 }).filter(a => !['octopus', 'squid', 'cuttle', 'crab'].includes(a.s.body)).slice(0, 4);
      for (let i = 0; i < 7 && acts.length; i++) { const sp = acts[i % acts.length].s; const m = makeFishModel(sp, sp.len[2] * (.8 + Math.random() * .5)); m.setPose('swim'); W.scene.add(m.group); m.group.userData.a = Math.random() * 6.28; m.group.userData.r = 2.5 + Math.random() * 4; m.group.userData.d = -1.2 - Math.random() * 2.2; m.group.userData.w = (.25 + Math.random() * .3) * (Math.random() < .5 ? 1 : -1); this.school.push(m); }
    }
    if (!under && this.school.length && P.dive < .2) { for (const m of this.school) { W.scene.remove(m.group); m.dispose(); } this.school = []; }
    for (const m of this.school) { const u = m.group.userData; u.a += u.w * dt; const cx = W.body.position.x, cz = W.body.position.z;
      m.group.position.set(cx + Math.cos(u.a) * u.r, u.d + Math.sin(W.t * .7 + u.r) * .2, cz + Math.sin(u.a) * u.r);
      const dir = new THREE.Vector3(-Math.sin(u.a) * Math.sign(u.w), 0, Math.cos(u.a) * Math.sign(u.w)); m.group.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir); m.U.uUnder.value = .35; m.update(dt, W.t); }
    if (!pier) { // ── 배 운전 ──
      if (this.drv.auto && (s.phase !== 'ready' || this.land || this.paused)) this.drv.auto = false;
      if (this.drv.manual && (s.phase !== 'ready' || this.trip?.ending)) { this.drv.manual = false; this.hud.drive.thr = 0; }
      if (this.drv.auto && free && Math.hypot(H.joy.x, H.joy.y) > .3) this.drv.auto = false; // 조이스틱을 잡으면 수동으로
      // 직접 운전(조종석): 핸들·스로틀(전진/후진), 하늘 시점 / 간단 모드 조이스틱 / 자동 항해
      const cockpit = this.drv.manual && free;
      document.body.classList.toggle('driving', cockpit);
      if (cockpit && W.camMode !== 'drive') W.setCam('drive'); else if (!cockpit && W.camMode === 'drive') W.setCam(W.view);
      const thr = this.drv.auto ? (this.drv.dist < 19 ? 1 : 0) : cockpit ? H.drive.thr : free ? Math.max(0, H.joy.y) : 0, steer = this.drv.auto ? Math.sin(W.t * .35) * .25 : cockpit ? H.drive.steer : free ? H.joy.x : 0;
      this.drv.v += (thr - this.drv.v) * Math.min(1, dt * (Math.abs(thr) > Math.abs(this.drv.v) ? .7 : 1.3));
      W.turn = steer * .5 * Math.min(1, Math.abs(this.drv.v) * 3 + .12) * Math.sign(this.drv.v || 1) * (free ? 1 : 0);
      this.drv.dist += Math.abs(this.drv.v) * 9 * dt;
      void 0; { const hr = this.drv.head * Math.PI / 180; this.drv.px += Math.sin(hr) * this.drv.v * 9 * dt; this.drv.pz -= Math.cos(hr) * this.drv.v * 9 * dt; }
      if (Math.abs(thr) < .05) this.drv.idle += dt; else this.drv.idle = 0;
      // 아무 데나 멈추면 그 자리가 새 포인트: 배가 간 위치(px, pz)마다 수심·바닥이 다르다 (직접 몰 때는 8m만 가도 OK)
      const need = this.drv.auto ? 20 : H.drive.anchor ? 3 : 8;
      if (H.drive.anchor && this.drv.dist <= 3 && Math.abs(this.drv.v) < .08) { H.drive.anchor = false; this.drv.manual = false; this.hud.toast('제자리에서 계속 낚시해요', 'info', 1600); }
      if (this.drv.dist > need && this.drv.idle > (H.drive.anchor ? .3 : 1.2) && Math.abs(this.drv.v) < .08) { H.drive.anchor = false; H.drive.thr = 0; this.drv.dist = 0; this.drv.auto = false;
        s.newSpot(false, this.drv.px, this.drv.pz); this.drv.manual = false; sfx.arrive(); sfx.voice(Math.random() < .5 ? 'v_drop' : 'v_drop2', .9);
        const km = Math.hypot(this.drv.px, this.drv.pz) * 6; const dirs = ['북', '북동', '동', '남동', '남', '남서', '서', '북서']; const dn = dirs[Math.round(((Math.atan2(this.drv.px, -this.drv.pz) * 180 / Math.PI) + 360) % 360 / 45) % 8];
        this.hud.toast(`🚤 ${km < 50 ? '출발한 곳 근처' : `${dn}쪽 ${km >= 1000 ? (km / 1000).toFixed(1) + 'km' : Math.round(km) + 'm'}`} · 수심 ${s.spotDepth.toFixed(0)}m${s.spotRocky ? ' · 암초 바닥' : ' · 모래·펄 바닥'} — 여기서 낚시!`, 'good', 3000); }
      { // 항해 내비: 방위 · 속도(노트) · 새 포인트까지 남은 거리
        this.drv.head = (this.drv.head + W.turn * dt * 6 * 57.3 + 360) % 360;
        const nav = document.getElementById('nav'); const NEED = this.drv.auto ? 20 : 8; const on = this.drv.v > .03 || (this.drv.dist > .5 && this.drv.dist < NEED);
        if (nav) { nav.hidden = !on; if (on) {
          const hd = Math.round(this.drv.head); const names = ['북', '북동', '동', '남동', '남', '남서', '서', '북서']; const nm = names[Math.round(hd / 45) % 8];
          (document.getElementById('nvArrow') as HTMLElement).style.transform = `rotate(${hd}deg)`; document.getElementById('nvHd')!.textContent = nm;
          document.getElementById('nvSpd')!.textContent = `${(this.drv.v * 14).toFixed(1)} 노트`;
          const left = Math.max(0, NEED - this.drv.dist); const eta = this.drv.v > .05 ? Math.ceil(left / (this.drv.v * 9)) : 0;
          document.getElementById('nvDst')!.textContent = !this.drv.auto ? (left <= 0 ? '스로틀을 중립에 두면 그 자리에 멈춰요' : `조금만 더 (${Math.round(left * 60)}m)`) : left <= 0 ? '도착! 속도를 줄이세요' : `도착까지 ${Math.round(left * 60)}m${eta ? ' · 약 ' + eta + '초' : ''}`;
          (document.getElementById('nvBar') as HTMLElement).style.width = `${Math.min(100, this.drv.dist / NEED * 100)}%`; } }
      }
      H.jumpQ = H.climbQ = false; return;
    }
    // ── 걷기 / 점프 / 헤엄 ──
    const b = W.body; const f = W.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize(); const r = new THREE.Vector3(-f.z, 0, f.x);
    const jx = free || P.mode === 'swim' ? H.joy.x : 0, jy = free || P.mode === 'swim' ? H.joy.y : 0;
    const spd = P.mode === 'swim' ? 1.4 : 2.4; const mv = f.multiplyScalar(jy * spd).addScaledVector(r, jx * spd);
    const feet = () => b.position.y - 1.62;
    if (P.mode === 'stand') {
      const nx = b.position.x + mv.x * dt, nz = b.position.z + mv.z * dt; const g = this.ground(nx, nz);
      const blocked = (tr.loc.scene !== 'rock' && nx > 5.9) || (tr.loc.scene === 'rock' && nx > 7.3);
      if (!blocked) { b.position.x = nx; b.position.z = nz; }
      const g2 = this.ground(b.position.x, b.position.z);
      if (g2 === null) { P.mode = 'air'; P.vy = 0; }
      else { b.position.y += (g2 + 1.62 - b.position.y) * Math.min(1, dt * 12); if (mv.lengthSq() > .1) { P.stepT -= dt; if (P.stepT <= 0) { P.stepT = .38; sfx.tick(.08); } b.position.y += Math.sin(W.t * 14) * .012; } }
      if (H.jumpQ && free) { P.mode = 'air'; P.vy = 4.8; sfx.click(); }
    } else if (P.mode === 'air') {
      P.vy -= 9.8 * dt; b.position.x += mv.x * dt; b.position.z += mv.z * dt; b.position.y += P.vy * dt;
      const g = this.ground(b.position.x, b.position.z);
      if (g !== null && feet() <= g && P.vy <= 0) { P.mode = 'stand'; b.position.y = g + 1.62; sfx.thump(.35); vibrate(this.save.settings.vibrate, 20); }
      else if (b.position.y < .3) { P.mode = 'swim'; P.vy = 0; P.dive = .4; sfx.splash(1.3); this.spawnSplash(new THREE.Vector3(b.position.x, 0, b.position.z), 30, 2.6); vibrate(this.save.settings.vibrate, 60); this.hud.toast('풍덩! 🌊 헤엄쳐 보세요 · ⬇잠수 · 🪜올라가기', 'info', 3200); }
    } else {
      // 헤엄: 머리만 물 위, 잠수 버튼을 누르면 물속으로
      P.dive += ((H.diveHeld ? 1 : 0) - P.dive) * Math.min(1, dt * (H.diveHeld ? 1.6 : 2.4));
      b.position.x += mv.x * dt; b.position.z += mv.z * dt;
      const home = this.pl.spawn; const away = Math.hypot(b.position.x - home.x, b.position.z - home.z); if (away > 35) { b.position.x = home.x + (b.position.x - home.x) * 35 / away; b.position.z = home.z + (b.position.z - home.z) * 35 / away; }
      const wh = W.wf.height(b.position.x, b.position.z) * .8; b.position.y = wh + .5 - P.dive * 2.2 + Math.sin(W.t * 2) * .03;
      if (mv.lengthSq() > .1 && Math.random() < dt * 2.5) { sfx.splash(.15); this.spawnSplash(new THREE.Vector3(b.position.x, 0, b.position.z), 3, .8); }
      const nearEdge = this.ground(b.position.x + 1.1, b.position.z) !== null || this.ground(b.position.x + .6, b.position.z) !== null;
      if (H.climbQ || (H.jumpQ && nearEdge)) { b.position.copy(this.pl.spawn); P.mode = 'stand'; P.dive = 0; sfx.splash(.6); this.hud.toast('🪜 올라왔어요! 젖었지만 다시 낚시해요', 'info', 2200); }
    }
    H.swimming = P.mode === 'swim'; H.jumpQ = H.climbQ = false;
    W.tackle.root.visible = W.tackle.root.visible && P.mode !== 'swim';
  }
  ripples: { m: THREE.Mesh; t: number; s: number }[] = [];
  ripple(at: THREE.Vector3, str: number) {
    let r = this.ripples.find(x => x.t >= 1);
    if (!r) { if (this.ripples.length >= 8) return; const m = new THREE.Mesh(new THREE.RingGeometry(.86, 1, 48), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false })); m.rotation.x = -Math.PI / 2; this.world.scene.add(m); r = { m, t: 1, s: 1 }; this.ripples.push(r); }
    r.t = 0; r.s = str; r.m.position.set(at.x, .06, at.z);
  }
  updateRipples(dt: number) { for (const r of this.ripples) { if (r.t >= 1) { (r.m.material as THREE.MeshBasicMaterial).opacity = 0; continue; } r.t = Math.min(1, r.t + dt / 1.3); const k = r.t; r.m.scale.setScalar(.15 + k * 1.6 * r.s); (r.m.material as THREE.MeshBasicMaterial).opacity = (1 - k) * .75; } }
  resetBoard() { this.world.landDim = 1; if (this.landLight) this.landLight.intensity = 0; const B = this.world.tackle.board; this.world.body.add(B); B.position.set(.12, -1.56, -.24); B.quaternion.identity(); B.visible = false; }
  updateLanding(dt: number) {
    const L = this.land!; L.t += dt; const W = this.world; const board = W.tackle.board; W.landDim = L.stage < 2 ? .3 : 1;
    if (!this.landLight) { this.landLight = new THREE.PointLight('#fff1dc', 0, 4, 1.4); W.scene.add(this.landLight); }
    { const ll = this.landLight; ll.position.copy(W.camera.getWorldPosition(new THREE.Vector3())).add(new THREE.Vector3(0, .25, 0)); const bdk = Math.min(2.2, Math.max(1, ((L as any).bd || 1.5) / 1.6)); ll.distance = 4 * bdk; const want = L.stage < 2 ? (.18 + W.night * 1.1) * Math.pow(bdk, 1.2) : 0; ll.intensity += (want - ll.intensity) * Math.min(1, dt * 6); } /* v77: 배가 하얗게 날아가지 않게 보조등 약하게 */
    if (L.stage < 2) { // 줄자를 카메라 정면 아래에 수평으로 (몸 방향과 상관없이)
      const LA: any = L; const cp = W.camera.getWorldPosition(new THREE.Vector3()); const f = W.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
      const up = new THREE.Vector3(0, 1, 0); const right = new THREE.Vector3().crossVectors(f, up).normalize();
      const dir = W.camera.getWorldDirection(new THREE.Vector3()); // 지금 보고 있는 방향 정중앙, 화면 가운데보다 살짝 아래
      board.position.copy(cp).addScaledVector(dir, LA.bd).addScaledVector(right, -LA.fc).addScaledVector(f, (W.camera.aspect < 1 ? -.42 : -.08) * LA.bd); /* 세로 화면: 결과 카드 아래로 보이게 아래쪽에 */
      board.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, new THREE.Vector3().crossVectors(right, up)));
      // 줄자가 바닥 밑으로 파묻히거나 카메라가 줄자 안으로 들어가 화면이 깨지지 않게 높이를 제한
      const bwp = new THREE.Vector3(); W.body.getWorldPosition(bwp); const floorY = bwp.y - 1.52;
      if (board.position.y < floorY + .03) board.position.y = floorY + .03;
      if (cp.y - board.position.y < .35) board.position.y = cp.y - .35;
    }
    const bw = new THREE.Vector3(); board.getWorldPosition(bw); const bq = new THREE.Quaternion(); board.getWorldQuaternion(bq);
    const bx = new THREE.Vector3(1, 0, 0).applyQuaternion(bq);
    // 클로즈업: 줄자 쪽으로 화각을 좁혔다가, 쿨러로 갈 때 원래대로
    const fov0 = (L as any).fov0 as number; const zz = (L as any).zk as number; const zk = L.stage === 2 ? 1 : L.stage === 1 ? zz : L.t < 1.9 ? 1 : 1 - (1 - zz) * Math.min(1, (L.t - 1.9) / 1.0);
    W.camera.fov += (fov0 * zk - W.camera.fov) * Math.min(1, dt * 5); W.camera.updateProjectionMatrix();
    // 고기에서 떨어지는 물방울
    (L as any).dripT -= dt; const dripping = L.stage === 0 || (L.stage === 1 && L.t < 1.2);
    if (dripping && (L as any).dripT <= 0 && L.models[0]) { (L as any).dripT = L.stage === 0 ? .05 : .16; const wp = L.models[0].group.getWorldPosition(new THREE.Vector3()); this.spawnSplash(wp, L.stage === 0 ? 2 : 1, .35); }
    const LAny: any = L;
    const LIFT = 1.9; // 먼저 물 밖으로 들어 올려 눈앞에 매달린 모습을 보여 주고, 그다음 줄자로
    if (L.stage === 0 && L.t < LIFT) {
      board.visible = false;
      const cp = W.camera.getWorldPosition(new THREE.Vector3()); const fw = W.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
      const L0 = Math.min(L.list[0]?.len || 30, 220) / 100; const vf = THREE.MathUtils.degToRad(W.camera.fov / 2); const Dh = Math.max(1.1, L0 / (2 * Math.tan(vf) * .26)); /* v78: 화면의 26%만 차지하게 — 거대하게 보이지 않도록 */
      W.lookPitch += (-.12 - W.lookPitch) * Math.min(1, dt * 4); W.lookYaw += (0 - W.lookYaw) * Math.min(1, dt * 4);
      const k = Math.min(1, L.t / 1.0); const e = 1 - Math.pow(1 - k, 3);
      L.models.forEach((m, i) => {
        const hang = cp.clone().addScaledVector(fw, Dh).add(new THREE.Vector3(0, -.05 - L0 * .15, 0)).add(new THREE.Vector3(-fw.z, 0, fw.x).multiplyScalar((i - (L.models.length - 1) / 2) * L0 * .5));
        const p = L.from[i].clone().lerp(hang, e); p.y += Math.sin(e * Math.PI) * .6; m.group.position.copy(p);
        // 머리를 위로(입에 바늘), 옆모습이 보이게 매달기 + 대롱대롱 흔들림
        const rgt = new THREE.Vector3(-fw.z, 0, fw.x).negate(); const tilt = 1.0; /* v78: 수직이 아니라 약 60도 기울여 비스듬히 매달아 자연스럽게 */ const X = new THREE.Vector3(0, 1, 0).multiplyScalar(Math.cos(tilt)).addScaledVector(rgt, Math.sin(tilt)).normalize(), Z = fw.clone().negate(), Y = new THREE.Vector3().crossVectors(Z, X);
        const b = L.list[i].sp.body; if (['flat', 'octopus', 'squid', 'cuttle', 'crab'].includes(b)) m.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(Y.clone().negate(), X, Z));
        else m.group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
        m.group.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), Math.sin(L.t * 2.3 + i) * .35); m.group.rotateOnWorldAxis(fw, Math.sin(L.t * 3.1 + i) * .08);
        m.setPose(L.t > .6 ? 'flop' : 'hold'); m.update(dt, W.t);
        if (i === 0) LAny.hangPos = p.clone();
      });
      L.from = L.models.map(m => m.group.position.clone()); LAny.liftDone = true;
      W.tackle.net.visible = false; // 들어 올린 모습이 가려지지 않게 뜰채는 숨김
      if (Math.random() < .7) { const fp = L.models[0].group.position.clone().add(new THREE.Vector3((Math.random() - .5) * .1, -L0 * .4, 0)); this.spawnSplash(fp, 2, .35); }
      if (L.t > .35 && L.t - dt <= .35) { sfx.splash(.8); this.spawnSplash(L.from[0].clone().setY(0), 16, 1.6); }
      if (L.t > 1.1 && L.t - dt <= 1.1) { this.hud.cue(`${L.list[0].sp.name}!`, 'good', 1300); vibrate(this.save.settings.vibrate, [30, 40, 30]); }
      if (Math.random() < dt * 3) sfx.flop();
      if (L.t + dt >= LIFT) { board.visible = true; LAny.t0 = LIFT; }
    } else if (L.stage === 0) {
      const tt = L.t - LIFT;
      W.lookPitch += (-1.5 - W.lookPitch) * Math.min(1, dt * 4); W.lookYaw += (0 - W.lookYaw) * Math.min(1, dt * 4);
      const k = Math.min(1, tt / 1.0); const e = k * k * (3 - 2 * k);
      L.models.forEach((m, i) => {
        const L0 = L.list[i]?.len || 30; const target = bw.clone().addScaledVector(bx, -.60 + Math.min(L0, 220) / (['squid', 'cuttle'].includes(L.list[i]?.sp.body) ? 100 : 200)).add(new THREE.Vector3(0, .05 + i * .06, (i - (L.models.length - 1) / 2) * .12));
        const p = L.from[i].clone().lerp(target, e); p.y += Math.sin(e * Math.PI) * .3; m.group.position.copy(p);
        m.setPose('hold'); m.update(dt, W.t);
        if (k >= 1) {
          m.group.quaternion.copy(bq); m.group.rotateY(Math.PI);
          const b = L.list[i].sp.body; if (!['flat', 'octopus', 'squid', 'cuttle', 'crab'].includes(b)) m.group.rotateX(-Math.PI / 2);
          board.attach(m.group); m.U.uUnder.value = 0;
          { // v77: 계측판 위에서 고기 실제 전장 = 자 눈금이 되도록, 코끝을 0cm에 맞춘다
            m.setPose('idle'); m.update(0, 0); const inner = m.group.children[0]; if (inner) inner.rotation.set(0, 0, 0); m.group.updateMatrixWorld(true);
            const inv = new THREE.Matrix4().copy(board.matrixWorld).invert(); let mn = 1e9, mx = -1e9; const v = new THREE.Vector3();
            m.group.traverse((o: any) => { if (!o.isMesh) return; const P = o.geometry.attributes.position; for (let j = 0; j < P.count; j += 4) { v.fromBufferAttribute(P, j).applyMatrix4(o.matrixWorld).applyMatrix4(inv); mn = Math.min(mn, v.x); mx = Math.max(mx, v.x); } });
            const want = Math.min(L0, 220) / 100 * (['squid', 'cuttle'].includes(L.list[i]?.sp.body) ? .5 : 1); if (mx - mn > .01) { const f = want / (mx - mn); m.group.scale.multiplyScalar(f); m.group.position.x = -.6 + (m.group.position.x - mn) * f; }
            (m as any).onBoard = true;
          }
        }
      });
      if (false && L.method === 'net') { const N = W.tackle.net; N.position.copy(L.models[0]?.group.position || bw).add(new THREE.Vector3(-.2, -.2, 0));
        // 뜰채: 고기 무게만큼 그물이 처지고 흔들리며, 물에서 나올 때 물이 쏟아진다
        const wkg = L.list.reduce((a, f) => a + f.w, 0); const sag = Math.min(.6, .12 + wkg * .05);
        N.rotation.set(Math.sin(L.t * 9) * .08 * (1 - k), 0, -.5 - sag * .4 * (1 - k)); N.scale.set(1, 1 + sag * (1 - k * .5), 1);
        if (Math.random() < .6) { const np = N.position.clone().add(new THREE.Vector3((Math.random() - .5) * .3, -.15, (Math.random() - .5) * .3)); this.spawnSplash(np, 2, .25 + sag * .4); }
        if (k > .25 && !LAny.netOut) { LAny.netOut = true; sfx.splash(.6 + sag); this.spawnSplash(N.position.clone().setY(0), 14, 1.4); } }
      if (tt > 1.0) {
        L.stage = 1; L.t = 0; W.tackle.net.visible = false; W.tackle.net.scale.set(1, 1, 1); sfx.flop(); vibrate(this.save.settings.vibrate, 30);
        if (L.ink) { document.getElementById('ink')!.className = 'on'; sfx.ink(); this.hud.cue('먹물 세례!', 'bad', 1200); setTimeout(() => { document.getElementById('ink')!.className = ''; }, 1300); }
        if (L.list[0].sp.body === 'octopus' && Math.random() < .5) this.hud.toast('빨판이 손에 쩍쩍 달라붙는다!', 'info', 2000);
        this.showResult();
      }
    } else if (L.stage === 1) {
      L.models.forEach(m => { m.setPose('idle'); m.update(dt, W.t); const inner = m.group.children[0]; if (inner && (m as any).onBoard) { inner.rotation.set(0, 0, 0); inner.position.y = Math.max(0, Math.sin(L.t * 9)) * .012 * Math.max(0, 1 - L.t / 2); } }); /* 눈금이 정확히 읽히게 몸을 비틀지 않고 통통 튀기만 */
      if (Math.random() < dt * (L.t < 1.5 ? 2.2 : .8)) { sfx.flop(); if (L.t < 1.5) vibrate(this.save.settings.vibrate, 18); }
    } else if (L.stage === 2) {
      const k = Math.min(1, (L.t) / .8);
      L.models.forEach((m, i) => {
        if (m.group.parent !== W.scene) W.scene.attach(m.group);
        const p0 = m.group.userData.p0 as THREE.Vector3; const p = p0.clone().lerp(L.to!, k); p.y += Math.sin(k * Math.PI) * (L.kind === 'release' ? 1.5 : .4);
        m.group.position.copy(p); if (L.kind === 'keep') m.group.scale.setScalar(1 - k * .7); m.update(dt, W.t);
      });
      if (k >= 1) {
        if (L.kind === 'release') { sfx.splash(.9); this.spawnSplash(L.to!, 14, 1.4); } else sfx.cooler();
        for (const m of L.models) { W.scene.remove(m.group); m.dispose(); }
        W.camera.fov = (L as any).fov0; W.camera.updateProjectionMatrix(); this.resetBoard(); (this.splash.pts.material as THREE.PointsMaterial).size = .11;
        this.land = null; W.tackle.board.visible = false; W.lookPitch = -.12;
        this.sim!.resetRig(); this.checkMissions();
      }
    }
  }
  showResult() {
    if (this.trip?.simple) return this.simpleResult();
    const L = this.land!; const s = this.save; const cooler = (COOLERS.find(c => c.id === s.equip.cooler) || COOLERS[0]).cap;
    const items = L.list.map(f => {
      const lim = legalLimit(f.sp); const legal = lim === undefined || legalMeasure(f.sp, f.len) > lim;
      const d = s.dex[f.sp.id]; const isNew = !d; const isRec = !!d && f.w > d.bestW;
      const reward = Math.round(f.sp.value * f.w * (f.trophy ? 1.5 : 1) / 100) * 100 + 500;
      return { ...f, legal, isNew, isRec, reward };
    });
    const keepKg = items.filter(x => x.legal).reduce((a, x) => a + x.w, 0);
    const full = this.trip!.stats.kg + keepKg > cooler;
    this.hud.showCatch(items, full, () => this.resolveCatch(items, true), () => this.resolveCatch(items, false));
  }
  // ── 깜짝 손님: 장화·불가사리·조개·해초, 아주 드물게 바다거북 ──
  makeSurprise(kind: string): THREE.Group {
    const g = new THREE.Group(); const M = (c: string, r = .7) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
    if (kind === 'boot') { const leg = new THREE.Mesh(new THREE.CylinderGeometry(.06, .065, .28, 12), M('#2f5d3a', .5)); leg.position.y = .14; g.add(leg); const foot = new THREE.Mesh(new THREE.BoxGeometry(.11, .07, .2), M('#2f5d3a', .5)); foot.position.set(0, .03, .06); g.add(foot); const sea = new THREE.Mesh(new THREE.TorusGeometry(.05, .012, 6, 12), M('#6b8e23')); sea.position.set(0, .26, 0); sea.rotation.x = 1.4; g.add(sea); g.rotation.z = Math.PI / 2; }
    else if (kind === 'star') { for (let i = 0; i < 5; i++) { const a = new THREE.Mesh(new THREE.ConeGeometry(.035, .14, 8), M('#ff7a3d')); const ang = i / 5 * Math.PI * 2; a.position.set(Math.cos(ang) * .07, 0, Math.sin(ang) * .07); a.rotation.set(0, -ang, -Math.PI / 2); g.add(a); } g.add(new THREE.Mesh(new THREE.SphereGeometry(.05, 12, 8), M('#ff8f50'))); }
    else if (kind === 'shell') { const sh = new THREE.Mesh(new THREE.SphereGeometry(.08, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), M('#f3d9c4', .4)); sh.scale.set(1, .45, .85); g.add(sh); const lo = new THREE.Mesh(new THREE.SphereGeometry(.079, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M('#d9b9a0', .5)); lo.scale.set(1, .3, .85); g.add(lo); }
    else if (kind === 'weed') { for (let i = 0; i < 6; i++) { const w = new THREE.Mesh(new THREE.BoxGeometry(.04, .006, .3), M('#3b7a3a', .9)); w.rotation.y = (i - 3) * .3; w.position.x = (i - 3) * .015; g.add(w); } }
    else { // 바다거북
      const shell = new THREE.Mesh(new THREE.SphereGeometry(.2, 20, 12), M('#6b5a2e', .55)); shell.scale.set(1.25, .38, 1); g.add(shell);
      for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.CircleGeometry(.055, 6), M('#8a7440', .6)); p.rotation.x = -Math.PI / 2; p.position.set((i % 3 - 1) * .11, .078, (i < 3 ? -1 : 1) * .06); g.add(p); }
      const head = new THREE.Mesh(new THREE.SphereGeometry(.06, 12, 10), M('#8a9a5b')); head.position.set(.29, .01, 0); g.add(head);
      for (const [x, z] of [[.14, .17], [.14, -.17], [-.16, .13], [-.16, -.13]]) { const f = new THREE.Mesh(new THREE.SphereGeometry(.07, 10, 6), M('#8a9a5b')); f.scale.set(1, .2, .45); f.position.set(x, 0, z); f.rotation.y = z > 0 ? -.5 : .5; g.add(f); }
      const eye = new THREE.Mesh(new THREE.SphereGeometry(.01, 6, 6), M('#111', .2)); eye.position.set(.33, .03, .03); g.add(eye); const e2 = eye.clone(); e2.position.z = -.03; g.add(e2);
    }
    g.traverse(o => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = true; });
    return g;
  }
  surpriseCatch(kind: string): boolean {
    const L = this.land!; const tr = this.trip!; const R = tr.run; const W = this.world; const board = W.tackle.board;
    const INFO: Record<string, [string, string, string, number]> = { boot: ['🥾', '헌 장화', '바다를 깨끗하게! 🗑 버려 주기', 3], star: ['⭐', '불가사리', '💙 바다로 돌려보내기', 6], shell: ['🐚', '커다란 조개', '💙 바다로 돌려보내기', 8], weed: ['🌿', '해초 뭉치', '🗑 치우기', 2], turtle: ['🐢', '바다거북', '💙 소중한 친구, 바다로 보내 주기', 60] };
    const [emo, name, btn, pts] = INFO[kind];
    for (const m of L.models) { m.group.parent?.remove(m.group); m.dispose(); }
    const g = this.makeSurprise(kind); board.add(g); g.position.set((L as any).fc ?? 0, .06, 0); g.scale.setScalar(kind === 'turtle' ? .42 : kind === 'boot' ? .7 : .9);
    const fake: any = { group: g, update() { g.rotation.y += .002; }, dispose() { }, setPose() { }, U: { uUnder: { value: 0 } } };
    L.models = [fake]; L.list = L.list.slice(0, 1);
    R.score += pts; if (kind === 'turtle') { sfx.mission(); vibrate(this.save.settings.vibrate, [40, 30, 40] as any); } else sfx.flop();
    this.save.counters['surprise_' + kind] = (this.save.counters['surprise_' + kind] || 0) + 1;
    setTimeout(() => this.hud.reveal({ name, img: `<span style="font-size:58px">${emo}</span>`, len: 0, rank: kind === 'turtle' ? 2 : 0, isNew: (this.save.counters['surprise_' + kind] || 0) === 1, combo: 1, points: pts, legal: false, only: btn, basis: '깜짝 손님은 고정 점수예요 (물고기보다 낮게)', badge: kind === 'turtle' ? '🍀 행운' : '깜짝 손님', newLbl: '✨ 처음 만났어요' } as any, () => {
      const L2 = this.land; if (!L2) return; L2.stage = 2; L2.t = 0; L2.kind = 'release'; L2.to = W.tackle.tipWorld.clone().setY(0).add(new THREE.Vector3(-1.5, 0, 0));
      for (const m of L2.models) { W.scene.attach(m.group); m.group.userData.p0 = m.group.position.clone(); }
      this.hud.toast(kind === 'turtle' ? '🐢 거북이가 고맙대요! 행운 +200점' : kind === 'boot' || kind === 'weed' ? '🌊 바다가 깨끗해졌어요!' : '💙 바다로 돌아갔어요!', 'good', 2600);
    }), 1500);
    return true;
  }
  wideK = 0; thrashT = 0; autoTp = false; heavyT = 0;
  bossWin: { id: string; sec: number; reward: number; first: boolean } | null = null;
  bossMeasure() {
    const bw = this.bossWin!; this.bossWin = null; const B = BOSSES.find(b => b.id === bw.id)!; const sp = SP[bw.id]; const W = this.world;
    const n = Math.ceil(B.len / 100); setTimeout(() => this.hud.toast(`📏 1m 줄자를 ${n}개 이어 붙여서 쟀어요! ${(B.len / 100).toFixed(1)}m`, 'cap', 2600), 600);
    setTimeout(() => this.hud.reveal({ name: sp.name, img: `<img src="${this.thumb(sp, false)}" alt="">`, len: B.len, rank: 2, isNew: false, combo: 1, points: 0, legal: false, only: '💙 바다로 돌려보내기', badge: '🐉 보스 격파', card: { big: () => renderThumb(W.renderer, sp, 720, false), place: `보스 도전 · ${bw.sec}초 만에 격파`, date: fmtDate(new Date()), name: sp.name } } as any, () => {
      const L2 = this.land; if (L2 && (L2 as any).boss) { L2.stage = 2; L2.t = 0; } else if (L2) { L2.stage = 2; L2.t = 0; L2.kind = 'release'; L2.to = W.tackle.tipWorld.clone().setY(0).add(new THREE.Vector3(-1.5, 0, 0)); for (const m of L2.models) { W.scene.attach(m.group); m.group.userData.p0 = m.group.position.clone(); } }
      this.hud.toast(`💙 ${sp.name}가 바다로 돌아갔어요!`, 'good', 2400);
      setTimeout(() => this.bossResult(true, bw.id, bw.sec, bw.reward, bw.first), 2200);
    }), 1600);
  }
  simpleResult() {
    if (this.bossWin) return this.bossMeasure();
    const L = this.land!; const s = this.save; const tr = this.trip!; const R = tr.run;
    if ((this as any)._force) { const k = (this as any)._force; (this as any)._force = ''; this.surpriseCatch(k); return; } // 점검용
    if (s.stats.fish > 0 && R.count > 0) { const r = Math.random(); const k = r < .012 ? 'turtle' : r < .03 ? 'boot' : r < .05 ? 'star' : r < .065 ? 'shell' : r < .075 ? 'weed' : ''; if (k) { this.surpriseCatch(k); return; } }
    const items = L.list.map(f => {
      const lim = legalLimit(f.sp); const legal = lim === undefined || legalMeasure(f.sp, f.len) > lim;
      const reward = Math.round(f.sp.value * f.w * (f.trophy ? 1.5 : 1) / 100) * 100 + 500;
      return { ...f, legal, isNew: !s.dex[f.sp.id], isRec: false, reward };
    });
    const f = items[0]; const ratio = f.len / f.sp.len[2];
    const rank: 0 | 1 | 2 = f.trophy || ratio >= 1.35 ? 2 : ratio >= 1.15 ? 1 : 0;
    const now = performance.now() / 1000; tr.combo = now - tr.lastCatch < 75 ? tr.combo + 1 : 1; tr.lastCatch = now;
    const pts = Math.round(items.reduce((a, x) => a + x.len, 0) * [1, 2, 5][rank] * tr.combo) + (f.isNew ? 50 : 0);
    R.count += items.length; R.maxLen = Math.max(R.maxLen, ...items.map(x => x.len)); R.score += pts; R.maxCombo = Math.max(R.maxCombo, tr.combo);
    if (rank === 2) R.legend++; else if (rank === 1) R.big++; if (f.isNew) R.newDex++;
    if (rank === 2) { const fl = document.getElementById('flash')!; fl.className = 'gold'; fl.style.opacity = '1'; setTimeout(() => { fl.style.opacity = '0'; setTimeout(() => fl.className = '', 500); }, 450); sfx.fanfare(); vibrate(s.settings.vibrate, [60, 40, 60, 40, 120] as any); this.spawnSplash(this.world.tackle.tipWorld.clone().setY(0), 30, 2); }
    this.checkDaily();
    const sp = f.sp; const img = `<img src="${this.thumb(sp, false)}" alt="">`;
    // 먼저 줄자 위의 고기를 보여주고, 잠시 뒤 결과 카드 (카드는 위쪽에 작게)
    setTimeout(() => this.hud.reveal({ name: sp.name + (items.length > 1 ? ` ×${items.length}` : ''), img, len: f.len, rank, isNew: f.isNew, combo: tr.combo, points: pts, legal: f.legal, reward: f.reward, rbasis: `₩${f.reward.toLocaleString('ko-KR')} = 시세 ₩${Math.round(f.sp.value).toLocaleString('ko-KR')}/kg × ${f.w.toFixed(2)}kg${f.trophy ? ' × 대물 1.5' : ''} (100원 단위 반올림) + 기본 ₩500`, limit: legalLimit(f.sp) ?? 0, basis: `점수 = ${f.len}cm × ${['일반 ×1','대물 ×2','전설 ×5'][rank]}${tr.combo>1?` × 콤보 ${tr.combo}`:''}${f.isNew?' + 도감 신규 50':''}`, card: { big: () => renderThumb(this.world.renderer, sp, 720, false), place: this.trip!.loc.name, date: fmtDate(new Date()), name: sp.name } } as any, keep => {
      if (!keep || !f.legal) { R.released = (R.released || 0) + items.length; R.score += 10; this.save.counters.released = (this.save.counters.released || 0) + items.length; this.hud.toast('💙 놓아줬어요! 바다로 돌아갔어요 (+10점)', 'good', 2400); }
      this.resolveCatch(items, keep && f.legal);
    }), 1500);
  }
  checkDaily() {
    const tr = this.trip!; const k = 'daily_' + dayKey(); if (this.save.counters[k]) return;
    const m = todayMission(); if (m.get(tr.run) >= m.goal) {
      this.save.counters[k] = 1; this.save.money += DAILY_REWARD; persist(this.save, true);
      setTimeout(() => { sfx.mission(); this.hud.toast(`🎯 오늘의 미션 달성! <b>${m.label}</b> +${won(DAILY_REWARD)}`, 'good', 4200); }, 3200);
    }
  }
  resolveCatch(items: any[], keep: boolean) {
    const s = this.save; const tr = this.trip!.stats; const today = new Date();
    const ds = `${today.getFullYear()}.${today.getMonth() + 1}.${today.getDate()}`;
    let xpSum = 0, gain = 0;
    for (const f of items) {
      const kept = keep && f.legal; const d = s.dex[f.sp.id];
      if (!d) s.dex[f.sp.id] = { count: 1, bestLen: f.len, bestW: f.w, bestDate: ds, bestLoc: this.trip!.loc.id, first: ds };
      else { d.count++; if (f.w > d.bestW) { d.bestW = f.w; d.bestLen = f.len; d.bestDate = ds; d.bestLoc = this.trip!.loc.id; } }
      { const tk = 'tour_' + weekKey(); if (f.sp.id === tourSpecies().id && f.len > (s.counters[tk] || 0)) { s.counters[tk] = Math.round(f.len * 10) / 10; this.hud.toast(`🏁 주간 대회 기록 갱신! ${f.sp.name} ${s.counters[tk]}cm`, 'good', 3500); } }
      let xp = Math.round(f.sp.xp * (1 + f.w * .25));
      if (!f.legal) { xp = Math.round(xp * 1.5); s.counters.illegalRelease = (s.counters.illegalRelease || 0) + 1; }
      else if (!kept) xp = Math.round(xp * 1.3);
      s.xp += xp; tr.xp += xp; xpSum += xp; if (kept) gain += f.reward; s.stats.fish++; tr.count++; tr.bySp[f.sp.id] = (tr.bySp[f.sp.id] || 0) + 1;
      if (kept) { s.money += f.reward; tr.reward += f.reward; tr.kg += f.w; s.stats.kg += f.w; } else { s.stats.released++; tr.released++; }
      if (!tr.best || f.w > tr.best.w) tr.best = { sp: f.sp.id, len: f.len, w: f.w };
      net.sendCatch(f.sp.name, f.len);
      { const wk = weekKey(), rk = 'wk_' + wk + '_' + f.sp.id; if (f.len > (s.counters[rk] || 0)) { s.counters[rk] = f.len; net.submitRank(wk, f.sp.id, f.len, this.trip!.loc.name); } }
      s.catches.push({ sp: f.sp.id, len: f.len, w: Math.round(f.w * 1000) / 1000, loc: this.trip!.loc.id, date: ds, t: Date.now(), kept, legal: f.legal, reward: kept ? f.reward : 0 });
      if (s.catches.length > 400) s.catches.splice(0, s.catches.length - 400);
    }
    s.counters.maxTripKg = Math.max(s.counters.maxTripKg || 0, tr.kg);
    // 정산 한 줄: 가져가기 = 돈 + 경험치, 놓아주기 = 경험치(보너스)
    if (keep && gain > 0) { sfx.coin(); this.hud.toast(`🧊 가져가기 <b>+${won(gain)}</b> · 경험치 +${xpSum} · 이번 낚시 누계 ${won(this.trip!.stats.reward)}`, 'good', 3000); }
    else { this.hud.toast(`💙 놓아주기 · 경험치 +${xpSum} (돌려보내면 보너스 ×1.3) · 이번 낚시 누계 ${won(this.trip!.stats.reward)}`, 'info', 3000); }
    persist(this.save, true);
    const L = this.land!; L.stage = 2; L.t = 0; L.kind = keep && items.some(x => x.legal) ? 'keep' : 'release';
    const cw = new THREE.Vector3(); this.world.boat.seats.cooler.getWorldPosition(cw); cw.y += .4;
    if (this.world.platform === 'pier') { this.world.body.getWorldPosition(cw); cw.y -= 1.4; cw.x += .6; }
    L.to = L.kind === 'keep' ? cw : this.world.tackle.tipWorld.clone().setY(0).add(new THREE.Vector3(-1.5, 0, 0));
    for (const m of L.models) { this.world.scene.attach(m.group); m.group.userData.p0 = m.group.position.clone(); }
  }
  checkMissions() {
    for (const m of MISSIONS) {
      const [a, b] = this.menus.progress(m.id);
      if (a >= b && !this.save.missions[m.id]) { this.save.missions[m.id] = 1; if (this.inTrip) { this.hud.toast(`미션 달성! <b>${m.name}</b> — 메뉴에서 보상 ${won(m.reward)}`, 'good', 4200); sfx.mission(); } }
    }
    persist(this.save);
  }

  spawnSplash(at: THREE.Vector3, n: number, spd: number) {
    const S = this.splash;
    for (let k = 0; k < n; k++) {
      let i = 0; for (; i < S.n; i++) if (S.life[i] <= 0) break; if (i >= S.n) return;
      S.pos.set([at.x + (Math.random() - .5) * .4, Math.max(at.y, 0) + .05, at.z + (Math.random() - .5) * .4], i * 3);
      S.vel.set([(Math.random() - .5) * spd, 1 + Math.random() * spd * 1.3, (Math.random() - .5) * spd], i * 3); S.life[i] = .6 + Math.random() * .6;
    }
  }
  updateSplash(dt: number) {
    const S = this.splash;
    for (let i = 0; i < S.n; i++) {
      if (S.life[i] <= 0) continue; S.life[i] -= dt;
      S.vel[i * 3 + 1] -= 9.8 * dt; S.pos[i * 3] += S.vel[i * 3] * dt; S.pos[i * 3 + 1] += S.vel[i * 3 + 1] * dt; S.pos[i * 3 + 2] += S.vel[i * 3 + 2] * dt;
      if (S.life[i] <= 0 || S.pos[i * 3 + 1] < -.1) { S.life[i] = 0; S.pos[i * 3 + 1] = -999; }
    }
    (S.pts.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  // ── 동승객 ──
  // 동승객: 줄이 물에 들어가 있고 → 입질·펌핑 파이팅(몸 젖힘, 수면 물보라) → 들어올림 → 매달려 퍼덕 → 발밑 통에 담기
  updateNPC(dt: number) {
    const W = this.world; const tr = this.trip!; const s = this.sim!;
    const act = activeSpecies({ ...tr.env, lightBoost: 1.2 }).slice(0, 6); const sum = act.reduce((a, x) => a + x.a, 0);
    const tip = new THREE.Vector3(), base = new THREE.Vector3();
    const shore = W.platform === 'pier'; const NAMES = ['파란 조끼 조사님', '빨간 조끼 조사님', '노란 조끼 조사님', '보라 조끼 조사님'];
    (shore ? W.shoreAnglers : W.boat.anglers).forEach((a, i) => {
      const n = this.npc[i]; if (!n) return; n.t += dt; const pn = this.peers[i]?.nick; const who = pn ? `${pn}님` : shore ? NAMES[i] : `${n.seat}번 자리 조사님`;
      if (pn) { // 실제 접속한 사람: 머리 위 이름표
        if (!n.tag || n.tagName !== pn) {
          if (n.tag) { a.g.remove(n.tag); (n.tag.material as THREE.SpriteMaterial).map?.dispose(); (n.tag.material as THREE.SpriteMaterial).dispose(); }
          const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const cx = cv.getContext('2d')!;
          cx.fillStyle = 'rgba(8,24,38,.7)'; cx.beginPath(); cx.roundRect(4, 8, 248, 48, 24); cx.fill();
          cx.fillStyle = '#e6f6ff'; cx.font = '700 28px system-ui,sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(pn, 128, 33, 232);
          const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
          n.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, fog: false, depthWrite: false, depthTest: false })); n.tag.scale.set(1.5, .375, 1); n.tag.position.set(0, 2.3, 0); n.tagName = pn; a.g.add(n.tag);
        }
        n.tag.visible = true;
      } else if (n.tag) n.tag.visible = false;
      const segs: THREE.Object3D[] = []; a.rodPivot.traverse(o => { if (o !== a.rodPivot && o.type === 'Group') segs.push(o); });
      a.tip.getWorldPosition(tip); a.g.getWorldPosition(base);
      const out = Math.sign(base.x) || 1; // 바깥(바다) 방향
      if (!n.line) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3));
        n.line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: '#e8f2f0', transparent: true, opacity: .55 })); n.line.frustumCulled = false; W.scene.add(n.line); }
      let bend = 0, lean = 0; const moving = s.phase === 'moving';
      // 줄이 수면에 들어가는 지점: 파이팅 중엔 점점 배 쪽으로
      const pull = n.st === 1 ? Math.min(1, n.t / n.dur) : n.st >= 2 ? 1 : 0;
      const reach = shore ? 11 : 2.6; const entry = new THREE.Vector3(base.x + out * (reach - pull * (reach - .9)) + Math.sin(W.t * .3 + i) * .2, 0, tip.z + Math.sin(W.t * .5 + i) * .3);
      entry.y = W.wf.height(entry.x, entry.z);
      if (n.st === 0) {
        a.rodPivot.rotation.x = -1.05 + Math.max(0, Math.sin(n.t * .9 + i * 2)) * .25 * (moving ? 0 : 1);
        n.next -= dt;
        if (n.next < 0 && !moving && act.length) { n.next = 25 + Math.random() * 50 / Math.max(.2, sum);
          if (Math.random() < Math.min(.85, sum * .6)) {
            let x = Math.random() * sum; let sp = act[0].s; for (const q of act) { x -= q.a; if (x <= 0) { sp = q.s; break; } }
            n.sp = sp; n.len = Math.round(sp.len[2] * (.75 + Math.random() * .45)); n.dur = 4 + Math.min(10, n.len / 8) + Math.random() * 2;
            n.st = 1; n.t = 0; if (!this.busyFish()) this.hud.toast(`🎣 ${who} 히트!`, 'npc', 1500);
          } }
      } else if (n.st === 1) {
        const pump = Math.sin(n.t * 1.5); const big = Math.min(1, n.len / 70);
        bend = .45 + big * .4 + Math.sin(n.t * 7) * .08 * (1 + big); a.rodPivot.rotation.x = -.8 + pump * .2; lean = .22 + big * .16 + pump * .05;
        if (n.t > n.dur - 1.4 && Math.random() < dt * 6) { this.spawnSplash(entry, 3 + Math.floor(big * 5), 1 + big * 1.5); if (Math.random() < .35) sfx.splash(.35 + big * .4); }
        if (n.t > n.dur) {
          n.st = 2; n.t = 0; n.fish = makeFishModel(n.sp, n.len); n.fish.setPose('flop'); W.scene.add(n.fish.group);
          this.spawnSplash(entry, 10, 1.6); sfx.splash(.7);
        }
      } else if (n.st === 2 || n.st === 3) {
        // 2: 물에서 뽑아 올림(1초) / 3: 끝에 매달려 퍼덕(1.6초)
        a.rodPivot.rotation.x = n.st === 2 ? -.8 + Math.min(1, n.t) * .45 : -.35; bend = .35; lean = .05;
        const L = n.fish!.len > 3 ? n.fish!.len / 100 : n.fish!.len;
        const hang = tip.clone().add(new THREE.Vector3(0, -.25 - L * .5, 0));
        const k = n.st === 2 ? 1 - Math.pow(1 - Math.min(1, n.t), 3) : 1;
        n.fish!.group.position.lerpVectors(entry, hang, k);
        n.fish!.group.rotation.set(0, 0, Math.PI / 2 + Math.sin(W.t * 9) * .35); n.fish!.update(dt, W.t);
        if (n.st === 2 && n.t > 1) { n.st = 3; n.t = 0; }
        else if (n.st === 3 && n.t > 1.6) { n.st = 4; n.t = 0; n.from = n.fish!.group.position.clone(); sfx.flop(); }
      } else if (n.st === 4) {
        // 발밑 통으로
        a.rodPivot.rotation.x = -.6; const k = Math.min(1, n.t / .8);
        const bucket = base.clone().add(new THREE.Vector3(-out * .55, .15, .35));
        n.fish!.group.position.lerpVectors(n.from!, bucket, k).add(new THREE.Vector3(0, Math.sin(k * Math.PI) * .35, 0));
        n.fish!.group.scale.setScalar(1 - k * .5); n.fish!.update(dt, W.t);
        if (k >= 1) { if (!this.busyFish()) this.hud.toast(`🐟 ${who} ${n.sp!.name} ${n.len}cm!`, 'npc', 2600); sfx.thump(.35);
          W.scene.remove(n.fish!.group); n.fish!.dispose(); n.fish = null; n.st = 0; n.t = 0; }
      }
      segs.forEach((g, k) => { g.rotation.x = bend * .14 * (k / segs.length + .3); });
      // 팔이 낚싯대와 함께 움직이게: 대를 세우면 팔도 들리고, 감을 때는 손이 릴을 돌리듯 작게 흔들린다 (최종 대 각도는 그대로)
      { const want = a.rodPivot.rotation.x; const armX = (want + 1.05) * .55; a.arm.rotation.x = armX; a.rodPivot.rotation.x = want - armX;
        a.arm.rotation.z = n.st === 1 ? Math.sin(n.t * 10) * .035 : 0; a.arm.position.y = 1.32 + (n.st === 1 ? Math.sin(n.t * 1.5) * .02 : 0); }
      a.g.position.y = shore ? 3.0 : 1.0; a.g.rotation.z = Math.sin(W.t * .8 + i) * .02 + lean * -out * .4; a.g.rotation.x = 0;
      // 낚싯줄: 초릿대 → (처짐) → 수면 → 물속
      const pa = n.line.geometry.attributes.position as THREE.BufferAttribute;
      const showLine = !moving && n.st !== 3 && n.st !== 4;
      n.line.visible = showLine;
      if (showLine) {
        const end = n.st === 2 ? n.fish!.group.position : entry;
        const mid = tip.clone().lerp(end, .5); mid.y -= n.st === 0 ? .35 : .05;
        pa.setXYZ(0, tip.x, tip.y, tip.z); pa.setXYZ(1, mid.x, mid.y, mid.z); pa.setXYZ(2, end.x, end.y, end.z); pa.setXYZ(3, end.x - out * .3, end.y - 3, end.z);
        pa.needsUpdate = true;
      }
    });
  }


  // ── 메인 루프 ──
  slowT = 0; rdt = 0;
  moment(sec: number, punch = 1) { this.slowT = Math.max(this.slowT, sec); this.world.punch = Math.max(this.world.punch, punch); }
  loop() {
    requestAnimationFrame(() => this.loop());
    const now = performance.now(); let dt = (now - this.lastT) / 1000; this.lastT = now; this.rdt = Math.min(dt, .5); /* v79: 제한시간은 실제 시간 기준(프레임·슬로모션 영향 X) */ dt = Math.min(dt, .05);
    { const bt = this.sim?.bite; if (bt) this.wantReal(bt.sp); } // 입질 오는 어종 모델을 미리 불러옴
    // 걸리는 순간·잡는 순간: 잠깐 느리게 + 화면 당김
    { const W = this.world; if (this.slowT > 0) { this.slowT -= dt; dt *= .38; }
      if (W.punch > 0) W.punch = Math.max(0, W.punch - dt * 1.6);
      // 큰 고기와 버틸 때: 화각을 넓혀(카메라가 한 발 물러난 느낌) 반원으로 휜 대 전체가 보이게
      { const ph = this.sim?.phase; const heavy = (ph === 'fight' || ph === 'surface') ? Math.max(0, Math.min(1, (W.tackle.bendAmt - .3) / .6)) : 0;
        this.wideK = (this.wideK || 0) + (heavy - (this.wideK || 0)) * Math.min(1, dt * (heavy > (this.wideK || 0) ? 1.5 : .8));
        W.fightLean += (heavy * (.5 + .5 * this.wideK) - W.fightLean) * Math.min(1, dt * 3);
        // 큰 고기: 대가 크게 휜 채 1.2초 넘게 버티면 3인칭으로 (끝나면 원래 시점)
        { const fighting = ph === 'fight' || ph === 'surface';
          if (false && fighting && this.save.settings.fightCam !== false && W.view === 'fp' && !this.autoTp) { /* v76: 레퍼런스처럼 파이팅도 1인칭 유지 */ this.heavyT = this.wideK > .42 ? (this.heavyT || 0) + dt : 0; if (this.heavyT > 1) { this.autoTp = true; W.setCam('tp'); this.hud.toast('🎥 버티는 모습 보기 — 다 끌어올리면 돌아와요', 'info', 1600); } }
          if (this.autoTp && (!fighting || W.view !== 'fp')) { this.autoTp = false; this.heavyT = 0; if (W.view === 'fp') W.setCam('fp'); } }
        if (!this.land) { const fv = W.fovBase * (1 + this.wideK * (W.camMode === 'fp' ? .08 : 0)) * (1 - W.punch * .1) * (1 - this.jcZoom * .0) / (W.camMode === 'fp' ? W.zoom : 1); if (Math.abs(W.camera.fov - fv) > .01) { W.camera.fov = fv; W.camera.updateProjectionMatrix(); } } } }
    // 적응형 해상도
    this.frameT += dt; this.frames++;
    if (this.frameT > 2.5) {
      const fps = this.frames / this.frameT; this.frameT = 0; this.frames = 0;
      if (this.save.settings.quality === 'auto') {
        if (fps < 40 && this.pr > .7) { this.pr = Math.max(.7, this.pr - .15); this.world.setPixelRatio(this.pr); }
        else if (fps < 28 && this.world.quality > 0 && document.visibilityState === 'visible' && now > 12000) {
          // 해상도를 최저로 내려도 느리면(2회 연속) 후처리·그림자 단계를 낮춘다
          if (++this.slowN >= 2) { this.slowN = 0; const W = this.world; const a = W.oceanU.uAlpha.value; W.quality--; W.buildOcean(); W.oceanU.uAlpha.value = a; W.applyQuality(); this.pr = Math.min(this.prMax, 1.1); W.setPixelRatio(this.pr); }
        } else if (fps > 57 && this.pr < this.prMax) { this.slowN = 0; this.pr = Math.min(this.prMax, this.pr + .1); this.world.setPixelRatio(this.pr); }
        else this.slowN = 0;
      }
      (window as any).__fps = Math.round(fps);
    }
    const W = this.world; sfx.update(dt);
    if (this.inTrip && this.trip && this.sim) this.updateTrip(dt);
    else { W.moving = 0; sfx.setEnv(3, .5, 0, 0, 0); sfx.setReel(0); sfx.setDrag(0); sfx.setSpool(0); }
    W.update(dt); this.updateSplash(dt);
    W.render();
  }
  updateTrip(dt: number) {
    const W = this.world, s = this.sim!, tr = this.trip!, T = W.tackle;
    const run = !this.paused;
    if (run) {
      if (s.phase === 'moving' && tr.travelLeft > 0) tr.hour += tr.travel / 6 * dt; else tr.hour += dt * this.save.settings.timeSpeed / 3600;
      tr.env.hour = tr.hour; W.moving = s.phase === 'moving' ? 1 : this.drv.v;
    }
    { if (!this.peteObj && (this.peteT = (this.peteT || 0) - dt) <= 0) { this.peteT = 2; this.peteObj = W.scene.getObjectByName('peteDeck') || null; } const pete = this.peteObj; if (pete) pete.visible = !(['surface', 'landed'].includes(s.phase) || this.land); } // 건져 올릴 때 옆 사람이 화면을 가리지 않게
    if ((tr as any).golden && !(tr as any).sunOk && s.phase !== 'moving') { (tr as any).sunOk = true; W.alignSun(tr.date, tr.hour + .3, W.camera.getWorldDirection(new THREE.Vector3()), .17); this.setT = 0; }
    this.setT -= dt; if (this.setT <= 0) { this.setT = .25; W.setTime(tr.date, tr.hour, tr.env.weather, tr.env.moonAge); W.setLamps(s.lampOn ? W.night : 0, s.gear.lightBoost > 1.2); }
    // 입력 → 시뮬
    const reelIn = run && !this.land ? this.hud.reelInput(dt) : 0;
    const canReel = ['fishing', 'biting', 'fight', 'surface', 'snag'].includes(s.phase);
    s.reel = canReel ? reelIn : 0;
    // 로드 자세
    this.kick *= Math.pow(.02, dt);
    let pitch = .12 + s.rodLift * .95 + this.kick;
    if (s.phase === 'charging') pitch = .95 + s.castPower * .22;
    if (s.phase === 'flying') pitch = .15;
    if (this.jc) { pitch = Math.max(pitch, .45); this.world.rodSide *= .8; this.world.fishSide *= .8; } // 점프 순간: 대를 세워 들고(레퍼런스처럼 위로 휜 대) 고기는 그 아래로 보이게
    /* v78 몸 동작: 단계별로 허리·몸통·팔 목표값을 정한다 (world.act가 부드럽게 따라감)
       대기=로드 들고 찌를 봄 / 챔질=허리 뒤로 젖히며 로드 팍 / 캐스팅=뒤로 감았다 앞으로 휘두름 / 파이팅=장력만큼 버팀 / 뜰채=몸 숙여 뜨기 / 성공=환호 / 실패=아쉬움 */
    { const A = this.world.actT as any; let lean = 0, twist = 0, dip = 0, hop = 0, cheer = 0, slump = 0, scoop = 0; const ph = s.phase;
      this.sadT = Math.max(0, this.sadT - dt); this.cheerT = Math.max(0, this.cheerT - dt);
      if (ph === 'charging') { lean = .25 + s.castPower * .75; twist = -(.35 + s.castPower * .6); dip = .1; pitch = Math.max(pitch, 1.0 + s.castPower * .25); }
      else if (ph === 'flying') { lean = -.45; twist = .95; dip = .2; pitch = .12; }
      else if (ph === 'fight') { const tn = Math.max(0, Math.min(1, T.bendAmt)); lean = .15 + tn * .55; dip = tn * .5; twist = this.world.rodSide * .25; }
      else if (ph === 'surface') { scoop = this.land ? 0 : .8 + Math.sin(this.world.t * 3) * .08; lean = .2; }
      else if (ph === 'fishing' || ph === 'dropping') { dip = .05; slump = 0; }
      if (this.kick > .04) { lean = Math.max(lean, Math.min(1, this.kick * 1.8)); dip = Math.max(dip, .1); }
      if (this.cheerT > 0) { cheer = 1; hop = Math.max(0, Math.sin(this.cheerT * 9)) * .5; lean = .2; pitch = Math.max(pitch, .95 + Math.sin(this.cheerT * 7) * .12); }
      if (this.sadT > 0) { slump = 1; dip = .35; lean = 0; twist = 0; pitch = Math.min(pitch, .05); hop = 0; cheer = 0; }
      A.lean = lean; A.twist = twist; A.dip = dip; A.hop = hop; A.cheer = cheer; A.slump = slump; A.scoop = scoop; }
    T.pitch += (pitch - T.pitch) * Math.min(1, dt * (s.phase === 'flying' ? 20 : 10));
    const lead = s.fish[0];
    // v76 점프 연출: 고기가 뛰면 카메라 앞 가까이에서 크게 보여 준다 (시뮬 위치는 그대로, 보이는 위치만 당김)
    let jcPos: THREE.Vector3 | null = null; let jcK = 0;
    if (lead && s.phase === 'fight' && lead.jumpT > 0 && !s.boss && !this.land && !this.jc) {
      const D = THREE.MathUtils.clamp(lead.len / 100 * 3.5 + 2.5, 3.5, 7.5); this.jc = { t: 0, dur: Math.max(.85, lead.jumpT), D, side: -1 }; // 왼쪽: 오른쪽은 릴·손이 가린다
    }
    if (this.jc) { const J = this.jc; J.t += dt; const k = J.t / J.dur;
      const cam = W.camera; const cp = cam.getWorldPosition(new THREE.Vector3()); const fw = cam.getWorldDirection(new THREE.Vector3()).setY(0).normalize(); const rt = new THREE.Vector3(-fw.z, 0, fw.x);
      const base = cp.clone().addScaledVector(fw, J.D).addScaledVector(rt, J.side * J.D * .2); base.y = W.wf.height(base.x, base.z);
      if (!J.in) { J.in = true; this.spawnSplash(base, 40, 3.2); this.ripple(base, 1.6); sfx.splash(1.3); sfx.thump(.8); vibrate(this.save.settings.vibrate, [40, 30, 60]); W.punch = Math.max(W.punch, .8); }
      if (k >= 1 || !lead || s.phase !== 'fight') { this.spawnSplash(base, 46, 3.6); this.ripple(base, 2); sfx.splash(1.4); this.jc = null; }
      else { const jh = Math.max(Math.min(1.8, .8 + (lead.len || 40) / 70), (cp.y - base.y) * .78); jcK = k; jcPos = base.clone().addScaledVector(rt, -J.side * (k - .5) * J.D * .25); jcPos.y += Math.sin(k * Math.PI) * jh; this.jcRt = rt.multiplyScalar(-J.side); }
    }
    { const want = jcPos ? 1 : 0; this.jcZoom += (want - this.jcZoom) * Math.min(1, dt * (want ? 9 : 3));
      if (false && jcPos) { const cp = W.camera.getWorldPosition(new THREE.Vector3()); const d = Math.hypot(jcPos.x - cp.x, jcPos.z - cp.z); const pt = Math.atan2(jcPos.y + .2 - cp.y, Math.max(.5, d)); W.lookPitch += (pt - W.lookPitch) * Math.min(1, dt * 6); } }
    // v77: 가까이 끌려온 고기는 수면에서 몸부림 — 손·릴에 가리지 않게 화면 왼쪽 앞 수면에 보이도록 보이는 위치만 당긴다 (시뮬 위치·장력은 그대로)
    let thPos: THREE.Vector3 | null = null; let thrash = -1;
    if (lead && s.phase === 'fight' && lead.jumpT <= 0 && !jcPos && !this.land) {
      const ff: any = lead; const near = THREE.MathUtils.clamp((22 - s.lineOut) / 12, 0, 1); ff.thT = (ff.thT ?? 1) - dt;
      const cam = W.camera; const cp = cam.getWorldPosition(new THREE.Vector3()); const fw = cam.getWorldDirection(new THREE.Vector3()).setY(0).normalize(); const rt = new THREE.Vector3(-fw.z, 0, fw.x);
      const wy0 = W.wf.height(cp.x, cp.z); const rd = new THREE.Vector3(-.55, -.1, .5).unproject(cam).sub(cp).normalize(); const tt = rd.y < -.02 ? (wy0 - cp.y) / rd.y : 10; const vis = cp.clone().addScaledVector(rd, THREE.MathUtils.clamp(tt, 3, 25)); const dist = cp.distanceTo(vis); /* 멀어서 점처럼 안 보이지 않게, 보이는 크기를 화면 기준으로 키움 */ this.thS = THREE.MathUtils.lerp(1, Math.min(7, Math.max(1, dist / 1.7 * Math.max(.7, 40 / Math.max(15, lead.len)))), 0); void fw; void rt; /* v77: 손·릴이 없는 화면 왼쪽 위 빈 수면(NDC -0.42, 0.02)에 보이게 */
      if (near > .2 && ff.thT <= 0) { ff.thT = 1.2 + Math.random() * 1.8; ff.thOn = .9; const sp = vis.clone(); sp.y = W.wf.height(sp.x, sp.z); this.spawnSplash(sp, 18, 1.2 + lead.len / 120); this.ripple(sp, .9); sfx.splash(.5); }
      ff.thOn = Math.max(0, (ff.thOn || 0) - dt); thrash = Math.min(1, ff.thOn * 1.6) * near;
      const k = THREE.MathUtils.smoothstep(near, .15, .7); if (k > 0) { this.thS = 1 + (Math.min(7, Math.max(1, dist / 1.7 * Math.max(.7, 40 / Math.max(15, lead.len)))) - 1) * k; thPos = lead.pos.clone().lerp(vis, Math.min(1, k * 1.6)); const surfY = W.wf.height(thPos.x, thPos.z) + (thrash > 0 ? .06 + Math.abs(Math.sin(W.t * 9)) * .12 : -.02) * this.thS; thPos.y = THREE.MathUtils.lerp(Math.max(lead.pos.y, -2), surfY + .05, Math.max(Math.min(1, k * 1.6), thrash > 0 ? 1 : 0)); }
      else thrash = -1;
    }
    const end = new THREE.Vector3();
    const tip = T.tipWorld;
    if (this.land) { const m = this.land.models[0]; end.copy(m ? m.group.position : tip).add(new THREE.Vector3(0, .02, 0)); }
    else if ((s.phase === 'fight' || s.phase === 'surface') && lead) end.copy(jcPos || thPos || lead.pos);
    else if (['ready', 'charging', 'moving'].includes(s.phase)) end.copy(tip).add(new THREE.Vector3(0, -.55, 0));
    else if (s.phase === 'flying') { const k = Math.min(1, s.rigH / Math.max(1, s.castDist)); end.set(tip.x + s.currentDir.x * s.rigH, tip.y * (1 - k) + Math.sin(k * Math.PI) * (3 + s.castDist * .12), tip.z + s.currentDir.z * s.rigH); }
    else end.copy(s.rigPos);
    // 찌: 수면에서 파도 따라 출렁, 예신엔 깜빡, 본신엔 쑥 잠김
    const fl = s.isFloat() && ['fishing', 'biting', 'reup'].includes(s.phase) && !this.land;
    T.float.visible = s.isFloat() && !this.land && (fl || s.phase === 'flying');
    T.floatLeader.visible = fl;
    if (fl) {
      const fx = s.rigPos.x, fz = s.rigPos.z; const wy = W.wf.height(fx, fz);
      const sunk = s.phase === 'biting' && s.bite?.open ? .38 : 0;
      this.floatY += ((wy - s.tapPulse * .1 - sunk) - this.floatY) * Math.min(1, dt * 9);
      T.float.position.set(fx, this.floatY, fz); T.float.scale.setScalar(this.trip?.simple ? 1.7 + T.tipWorld.distanceTo(T.float.position) * .08 : 1.3 + T.tipWorld.distanceTo(T.float.position) * .055); // 간단 모드: 찌를 잘 보이게
      T.float.rotation.set(Math.sin(W.t * 1.3) * .12 + s.tapPulse * .35, 0, Math.cos(W.t * 1.1) * .12);
      end.copy(T.float.position).add(new THREE.Vector3(0, .33, 0));
      const lp = T.floatLeader.geometry.attributes.position as THREE.BufferAttribute; lp.setXYZ(0, fx, this.floatY - .15, fz); lp.setXYZ(1, s.rigPos.x, s.rigPos.y, s.rigPos.z); lp.needsUpdate = true;
    } else if (s.phase === 'flying' && s.isFloat()) { T.float.position.copy(end); this.floatY = 0; }
    T.floatGlow.visible = s.gear.rig.id === 'float_led' && W.night > .3;
    // 점프 연출 중엔 대가 실제 고기 쪽을 향하게(보이는 고기를 가리지 않게)
    const pull = (jcPos && lead ? lead.pos.clone() : end.clone()).sub(tip); const pd = pull.length() > .01 ? pull.normalize() : null;
    const load = (s.tension + s.weightCue * .4 + s.tapPulse * .35) / s.gear.rod.power;
    const fightVis = s.phase === 'fight' || s.phase === 'surface' ? 1.8 + (this.jc ? .8 : 0) : 1; // v76: 파이팅 중 낚싯대가 레퍼런스처럼 크게 휘게(보이는 휨만)
    T.update(dt, W.t, Math.min(2.6, load * fightVis + (fightVis > 1 ? .25 : 0)), pd, s.gear.rod.soft, s.reel * s.gear.reel.speed);
    if (run && !this.land) {
      { const q = this.world.camera.getWorldQuaternion(new THREE.Quaternion()); const r = new THREE.Vector3(1, 0, 0).applyQuaternion(q); r.y = 0; if (r.lengthSq() > .01) (s as any).viewRight = r.normalize(); } /* 안내 좌우 = 지금 보는 화면 기준 */
      s.update(dt, T.tipWorld); this.hud.vet = this.save.stats.fish >= 5;
      { const fighting = s.phase === 'fight' || s.phase === 'surface'; /* rodSide: 조이스틱 좌우를 그대로 반영(대기 중에도 대가 옆으로 눕는다) */
        this.world.rodSide += (s.rodSide - this.world.rodSide) * Math.min(1, dt * 8);
        this.world.fishSide += ((fighting ? s.fishSide : 0) - this.world.fishSide) * Math.min(1, dt * 3);
        // 사이드 프레셔 안내: 고기가 옆으로 차고 나가면 반대쪽으로 대를 눕히라고 알려 준다
        if (fighting && !s.boss) { s.sideHintT -= dt;
          if (Math.abs(s.fishSide) > .55 && s.sideGood <= 0 && s.sideHintT <= 0) { s.sideHintT = 5; this.hud.toast(s.fishSide > 0 ? '고기가 오른쪽으로! ⬅ 로드는 왼쪽으로' : '고기가 왼쪽으로! 로드는 오른쪽으로 ➡', 'warn', 1500); }
          if (s.sideGood > 0 && s.sideHintT < 3.5 && s.sideHintT > -100) { s.sideHintT = -200; this.hud.toast('👍 사이드 프레셔! 고기 머리가 돌아가요 — 힘이 빨리 빠져요', 'good', 1800); setTimeout(() => { if (this.sim) this.sim.sideHintT = 0; }, 6000); } } }
      const evs = s.events.splice(0); for (const e of evs) this.handle(e);
    }
    // 원줄·채비
    const slack = s.phase === 'fight' || s.phase === 'surface' ? Math.min(2, s.slack * .6) : ['ready', 'charging', 'moving'].includes(s.phase) ? 0 : Math.min(1.5, s.slackLen * .4 + (s.tension < .1 ? .25 : .04));
    const vis = this.visibility();
    T.setLine(T.tipWorld, end, slack, Math.max(s.lineOut, tip.distanceTo(end)), new THREE.Color(W.oceanU.uDeep.value), s.currentDir.clone().multiplyScalar(Math.min(1.5, s.lineAngle * 2)), vis);
    T.rig.position.copy(fl ? s.rigPos : end); T.rig.visible = !this.land && !(s.phase === 'fight' || s.phase === 'surface') && (fl ? s.rigPos.y : end.y) > -2.5;
    T.rig.rotation.set(0, 0, Math.sin(W.t * 3) * .2);
    T.root.visible = T.line.visible = !this.land;
    this.biteShadow(dt, s, fl ? s.rigPos : end);
    // 물고기 모델
    s.fish.forEach((f, i) => {
      const m = this.fishM[i]; if (!m || this.land) return;
      m.group.position.copy(f.pos); if (m.group.scale.x !== 1 && !jcPos && !(i === 0 && thPos)) m.group.scale.setScalar(1);
      if ((s.phase === 'surface' || f.jumpT > 0) && i < 4) { const wh = W.wf.height(f.pos.x, f.pos.z) * .9; m.group.position.y = Math.max(f.pos.y, wh - .02) + (f.jumpT > 0 ? Math.max(0, f.pos.y) : 0); }
      let dir = f.vel.clone(); if (f.behavior === 'tired' || s.phase === 'surface' || dir.length() < .25) dir = tip.clone().sub(f.pos).setY(0).normalize().multiplyScalar(-1).negate();
      if (dir.lengthSq() < 1e-4) dir.set(1, 0, 0); dir.normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir);
      m.group.quaternion.slerp(q, Math.min(1, dt * 5));
      if (f.jumpT > 0) m.group.rotateZ(Math.sin(W.t * 18) * .4);
      if (i === 0 && thPos && thrash >= 0) { m.group.position.copy(thPos); m.group.scale.setScalar(this.thS); { const cr = new THREE.Vector3(1, 0, 0).applyQuaternion(W.camera.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize(); if (Math.sin(W.t * .7) < 0) cr.negate(); m.group.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), cr); } if (thrash > 0) { m.group.rotateX(Math.sin(W.t * 21) * .7 * thrash); m.group.rotateZ(Math.sin(W.t * 13) * .35 * thrash); } }
      if (i === 0 && jcPos && this.jcRt) { m.group.position.copy(jcPos); m.group.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), this.jcRt); m.group.rotateZ((.5 - jcK) * 1.5 + Math.sin(W.t * 22) * .18); m.group.rotateX(Math.sin(W.t * 15) * .25); m.U.uUnder.value = 0; m.group.visible = true; m.group.scale.setScalar(2.3); /* 점프 연출 중에만 보이는 크기 강조 */ m.setPose('fight'); m.update(dt, W.t); return; }
      const depth = Math.max(0, -m.group.position.y);
      m.U.uUnder.value = (i === 0 && thPos) ? .12 : Math.min(.93, depth / vis * .9); m.U.uWater.value.copy(W.oceanU.uDeep.value).lerp(W.oceanU.uShallow.value, .3);
      m.group.visible = depth < vis * 1.5 || s.phase === 'surface' || (i === 0 && thrash > 0);
      m.setPose(s.phase === 'surface' || (i === 0 && thrash > 0) ? 'fight' : f.behavior === 'tired' || f.behavior === 'rest' ? 'swim' : 'fight'); m.update(dt, W.t);
      if (i === 0 && !tr.revealed && depth < vis * .7) { tr.revealed = true; this.hud.toast(`보인다… <b>${f.sp.name}</b>!`, 'good', 2000); }
    });
    // 간단 모드: 수면에 뜬 고기 쪽으로 시선을 내려 준다
    if (tr.simple && s.phase === 'surface' && lead && !this.land) { const cp = W.camera.position; const d = Math.hypot(lead.pos.x - cp.x, lead.pos.z - cp.z); const want = Math.max(-1.2, Math.atan2(lead.pos.y - cp.y, Math.max(.5, d)) + .06); W.lookPitch += (want - W.lookPitch) * Math.min(1, dt * 3); }
    // 수면 몸부림: 고기가 수면 가까이 오면 크기에 맞춰 "첨벙첨벙" 물보라 + 물결 + 소리 (지칠수록 약해짐)
    if (lead && !s.boss && (s.phase === 'surface' || (s.phase === 'fight' && lead.pos.y > -.6))) {
      this.thrashT = (this.thrashT || 0) - dt;
      if (this.thrashT <= 0) { const sz = Math.min(1.6, lead.len / 60); const pep = .35 + .65 * Math.min(1, lead.stamina * 1.6 + .2);
        this.thrashT = (.35 + Math.random() * .55) / pep;
        const p0 = lead.pos.clone().setY(0); this.spawnSplash(p0, Math.round((8 + sz * 16) * pep), (1.2 + sz * 1.6) * pep); this.ripple(p0, .8 + sz * 1.2);
        sfx.splash((.35 + sz * .45) * pep); if (sz > .9 && Math.random() < .35) vibrate(this.save.settings.vibrate, 25); }
    }
    if (this.land) { if ((this.land as any).boss) this.updateBossLanding(dt); else this.updateLanding(dt); }
    // 물보라: 달릴 때 뱃머리, 멈춰 있을 땐 파도가 선체를 칠 때
    this.sprayT -= dt;
    if (this.sprayT < 0) {
      const wave = tr.env.weather.wave;
      if (W.moving) { this.sprayT = .07; for (const sx of [-1, 1]) this.spawnSplash(new THREE.Vector3(sx * (.9 + Math.random() * .5), .1, -7.4 + Math.random() * 1.5), 2, 2.4); }
      else { this.sprayT = (1.2 + Math.random() * 2.5) / (.4 + wave); if (wave > .5) { const z = -6 + Math.random() * 11; this.spawnSplash(new THREE.Vector3((Math.random() < .5 ? -1 : 1) * 2.05, .05, z), 3 + Math.floor(wave * 4), .8 + wave); } }
    }
    // 드랙이 풀리면 초릿대가 부르르
    if (s.dragSlip > .05) W.tackle.vib = Math.max(W.tackle.vib, Math.min(.9, .25 + s.dragSlip * .35));
    // 파이팅 중 묵직한 떨림: 고기 무게와 줄 장력에 비례
    if (s.phase === 'fight' && s.fish[0]) { this.fightVibT -= dt; if (this.fightVibT <= 0) { const k = Math.min(1, s.tension / Math.max(.1, Math.min(s.gear.line.str, s.gear.leader.str))); this.fightVibT = .5 - k * .22; if (k > .3) vibrate(this.save.settings.vibrate, 8 + k * 16 + Math.min(14, s.fish[0].w * 1.4)); } }
    if (s.dragSlip > .05) { this.dragVibT -= dt; if (this.dragVibT <= 0) { this.dragVibT = .28; vibrate(this.save.settings.vibrate, 12 + Math.min(20, s.dragSlip * 20)); } }
    // 소리
    const night = W.night;
    sfx.setEnv(tr.env.weather.wind, tr.env.weather.wave, W.platform === 'pier' ? 0 : W.moving ? .2 + Math.min(.8, Math.abs(W.moving)) : .12, night, tr.env.weather.rain);
    // 릴: 손잡이 속도 + 원줄 부하(드랙 대비 장력) → 감는 소리가 무거워짐
    const elec = s.gear.reel.kind === 'electric';
    const rload = ['fight', 'surface', 'snag'].includes(s.phase) ? Math.min(1, s.tension / Math.max(.8, s.drag)) : Math.min(.35, s.tension * .15);
    { const turnRate = this.hud.reelHeld ? this.hud.angVel / (Math.PI * 2) : 0; // 초당 바퀴
      sfx.setReel(s.reel > 0 && !elec ? (turnRate > .25 ? Math.max(9, turnRate * 16) : 10 + s.reel * 14) * (.55 + .45 * s.reelMul) : 0, rload); }
    sfx.setElectric(elec && s.reel > 0 ? Math.min(1, .35 + s.reel * .45 + rload * .25) : 0);
    // 드랙: 실제로 미끄러진 원줄 속도(m/s) → 딸깍 수 (스풀 한 바퀴 ≈ 0.25m, 바퀴당 약 10클릭)
    sfx.setTension(['fight', 'surface', 'snag'].includes(s.phase) ? Math.min(1, s.tension / Math.max(.8, s.drag)) : 0);
    if ((this.lvN = (this.lvN + 1) % 20) === 0) { const lv = this.level(); if (this.lvSeen < 0) this.lvSeen = lv; else if (lv > this.lvSeen) { this.lvSeen = lv; sfx.levelUp(); this.hud.toast(`🎉 레벨 업! Lv.${lv}`, 'good', 3000); } }
    sfx.setDrag(s.dragSlip > .03 ? Math.min(80, s.dragSlip * 40) : 0);
    // 스풀 프리: 봉돌 무게만큼 빨리 풀림
    sfx.setSpool(s.phase === 'dropping' && s.spoolFree ? Math.min(3.6, .9 + s.gear.sinker * .028) : 0);
    // 동승객 · 시간
    if (run) this.updateNPC(dt);
    this.updatePlayer(dt); this.updateRipples(dt); this.updateChum(dt);
    // 초보: 드랙·로드 각도 자동
    if (s.easy) { s.drag = Math.max(1, Math.round(Math.min(s.gear.line.str, s.gear.leader.str, s.gear.reel.drag) * .38 * 2) / 2); if ((s.phase === 'fight' || s.phase === 'surface') && !this.hud.rodHeld) s.rodTarget = s.fish[0] && s.fish[0].jumpT > 0 && !s.boss ? .3 : .72; /* v89: 조이스틱을 잡고 있으면 내 입력 우선. 손을 뗀 동안엔 보조가 로드를 올려 두고, 고기가 점프하면 알아서 숙여 바늘털이를 피해 줌 */ }
    if (run && !tr.ending && tr.hour >= tr.endHour && !['fight', 'surface', 'landed', 'biting'].includes(s.phase) && !this.land) {
      tr.ending = true; sfx.horn(3); sfx.voice('v_end', 2.4); this.hud.toast('오늘 낚시는 여기까지! 철수합니다~ 채비 올려 주세요.', 'cap', 4500);
      if (['fishing', 'dropping'].includes(s.phase)) s.reup(); else if (s.phase === 'ready' || s.phase === 'moving') this.finishTrip();
    }
    if (tr.simple) {
      const busy = ['fight', 'surface', 'landed', 'biting'].includes(s.phase) || !!this.land || !!document.querySelector('#reveal.on');
      if (run && s.phase !== 'moving' && !tr.ending && !this.land && !tr.relax) tr.left = Math.max(0, tr.left - this.rdt);
      const m = Math.floor(tr.left / 60), sec = Math.floor(tr.left % 60);
      this.hud.line(`${tr.relax ? '<span>🌊 느긋하게</span>' : `<span style="color:${tr.left < 30 ? '#ff6b5b' : '#fff'}">⏱ ${m}:${String(sec).padStart(2, '0')}</span>`} · 🐟 ${tr.run.count} · ${tr.combo > 1 && performance.now() / 1000 - tr.lastCatch < 75 ? `🔥x${tr.combo} · ` : ''}⭐ ${tr.run.score}`);
      if (tr.boss) {
        if (!tr.bossDone) {
          if (run && !this.land) tr.left = Math.max(0, tr.left - this.rdt);
          const f = s.fish[0]; const B = s.boss;
          (document.getElementById('bbFill') as HTMLElement).style.width = (f && B ? Math.max(0, f.stamina) * 100 : 100).toFixed(1) + '%';
          (document.getElementById('bbStrain') as HTMLElement).style.width = (B ? Math.min(1, B.strain / 2.2) * 100 : 0).toFixed(1) + '%';
          document.getElementById('bbTime')!.textContent = `⏱ ${m}:${String(sec).padStart(2, '0')}`;
          if (tr.left <= 0 && s.boss) { tr.bossDone = true; s.boss = null; s.afterLose(); document.getElementById('bossBar')!.hidden = true; this.clearFish(); setTimeout(() => this.bossResult(false, tr.boss, 0, 0, false), 800); }
        }
      } else if (run && tr.left <= 0 && !tr.ending && !busy) {
        tr.ending = true; sfx.horn(1); this.hud.toast('⏱ 시간 끝! 결과를 볼까요?', 'cap', 2000);
        if (['fishing', 'dropping'].includes(s.phase)) s.reup();
        setTimeout(() => this.endTrip(), 1500);
      }
    }
    sfx.uw = this.world.underwater; sfx.bossOn = !!(tr.boss && !tr.bossDone && s.boss) && !this.paused;
    if (!this.paused) { this.hud.update(dt, s, tr.env); this.hud.drawSonar(dt, s, tr.env); }
  }
  visibility() { const W = this.world; const c = this.trip!.loc.clarity; const lamp = this.sim!.gear.lightBoost > 1.2 ? .55 : .2; return Math.max(1.5, c * (W.day * .85 + .15 + W.night * lamp)); }
}

initPWA();
new Game();
