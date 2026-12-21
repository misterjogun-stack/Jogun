// 낚시 시뮬레이션 — 채비 운용 · 입질 · 챔질 · 파이팅 물리 · 랜딩
import * as THREE from 'three';
import { SPECIES, Species, SP, weightOf } from '../data/species';
import { Rod, Reel, Line, Leader, Rig, Bait, Hook, Net, Location, RODS, REELS, LINES, LEADERS, RIGS, BAITS, HOOKS, NETS, LIGHTS } from '../data/world';
import { josa } from '../core/josa';
import { Env, speciesActivity, tideAt, recommendedSinker, activeSpecies } from '../core/conditions';

export type Phase = 'ready' | 'dropping' | 'fishing' | 'charging' | 'flying' | 'biting' | 'fight' | 'surface' | 'landing' | 'landed' | 'snag' | 'tangle' | 'moving' | 'reup';
export interface Gear { rod: Rod; reel: Reel; line: Line; leader: Leader; rig: Rig; bait: Bait; hook: Hook; sinker: number; net: Net; lightBoost: number; }
export function resolveGear(e: any): Gear {
  const f = <T extends { id: string }>(a: T[], id: string) => a.find(x => x.id === id) || a[0];
  return {
    rod: f(RODS, e.rod), reel: f(REELS, e.reel), line: f(LINES, e.line), leader: f(LEADERS, e.leader), rig: f(RIGS, e.rig), bait: f(BAITS, e.bait), hook: f(HOOKS, e.hook),
    sinker: e.sinker, net: f(NETS, e.net), lightBoost: (LIGHTS.find(l => l.id === e.light) || LIGHTS[0]).boost,
  };
}
export function rigAccepts(rig: Rig, bait: Bait) { return rig.cat === bait.cat || (rig.cat === 'soft' && bait.cat === 'natural') || (rig.id === 'lightjig' && bait.cat === 'natural'); }
const baitKey = (b: Bait) => b.id === 'worm2' ? 'worm' : b.id;

export interface FishInst {
  sp: Species; len: number; w: number; trophy: boolean;
  pos: THREE.Vector3; vel: THREE.Vector3; stamina: number; staminaMax: number;
  hold: number; behavior: string; bt: number; dir: THREE.Vector3; fMax: number; vMax: number; mass: number;
  jumpT: number; stuck: number; clingOn: boolean; slackT: number; heading: THREE.Vector3; shakeT: number;
}
interface Bite { sp: Species; len: number; w: number; stage: number; t: number; next: number; windowT: number; open: boolean; taps: number; strength: number; hooked: boolean; }

export interface SimEvent { type: string; text?: string; kind?: string; data?: any; }

function gauss() { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

export type ChumType = 'krill' | 'bread' | 'sardine' | 'worm';
// 밑밥 종류별로 잘 듣는 어종 (없으면 .08)
const CHUM_T: Record<string, Record<string, number>> = {
  bread: { sungeo: 1.8, hakkongchi: 1.6, borimyeolchi: 1.2, jwichi: 1.2, bengeo: 1.0, doldom: .8, gamseong: .7, cheongeo: .9, dodari: .5 },
  sardine: { bangeo: 1.5, busiri: 1.5, samchi: 1.5, godeungeo: 1.2, galchi: 1.0, gadarang: 1.6, chamchi: 1.4, hwangdarang: 1.4, cheongsaechi: 1.2, hwangsaechi: 1.0, mansaegi: 1.2, kkongchifish: 1.0, cheongsang: .9, heunbsang: .9, gopsang: .7, dolphin: .5, nongeo: .8, ojing: .3 },
  worm: { gajami: 1.6, seodae: 1.5, noraemi: 1.5, gwangeo: 1.0, bungjang: 1.5, gaetjangeo: 1.5, hongeo: .7, noransgaori: .9, dodari: 1.0, nakji: .8, ssugimi: .9, gomchi: .8, sseobaengi: .8, ureok: .7 },
};
const CHUM_K: Record<string, number> = { gamseong: 1.4, bengeo: 1.6, doldom: .35, bollak: 1, jeongaeng: 1.3, godeungeo: 1.3, noraemi: .8, chamdom: .9, ureok: .5, nongeo: .5, galchi: .4, gapo: .3, muneo: .1, jjukkumi: 0, hongeo: 0 };
// 노리는 고기에 가장 잘 듣는 밑밥 (크릴·떡밥·정어리·지렁이)
export function bestChum(id: string): 'krill' | 'bread' | 'sardine' | 'worm' {
  const sc: [any, number][] = [['krill', CHUM_K[id] ?? .25], ['bread', CHUM_T.bread[id] ?? 0], ['sardine', CHUM_T.sardine[id] ?? 0], ['worm', CHUM_T.worm[id] ?? 0]];
  return sc.sort((a, b) => b[1] - a[1])[0][0];
}

export class FishingSim {
  targetId = '';
  boss: { id: string; moves: string[]; t: number; next: number; move: string; moveT: number; base: number; strain: number; jh: number } | null = null;
  bossFish: FishInst | null = null;
  reelMul = 1; sinkMul = 1; stopMid = false; // 사용자 설정: 릴 속도·하강 속도·중간 수심 자동 멈춤
  phase: Phase = 'ready'; env!: Env; gear!: Gear; loc!: Location;
  events: SimEvent[] = [];
  // 지형·채비
  spotIdx = 0; spotDepth = 20; bottom = 20; drift = 0; driftSpeed = .35; seedB = Math.random() * 100;
  reupRate = 0; lineOut = 0; rigDepth = 0; rigH = 0; onBottom = false; slackLen = 0; lineAngle = 0; spoolFree = false;
  baitOk = true; lastAction = -99; lastJerk = -99; lastReel = -99; reelHist: number[] = []; t = 0;
  schoolDepth: Record<string, number> = {};
  // 입력
  rodSide = 0; fishSide = 0; sideHintT = 0; sideGood = 0;
  reel = 0; rodLift = .35; rodTarget = .35; drag = 3; liftVel = 0; prevLift = .35;
  // 파이팅
  fish: FishInst[] = []; bite: Bite | null = null; tension = 0; tensionN = 0; dragSlip = 0; stress = 0; hookHold = .8;
  slack = 0; fightT = 0; castPower = 0; castDist = 0; castT = 0;
  tipPos = new THREE.Vector3(-3, 2.6, 1.5); rigPos = new THREE.Vector3(); currentDir = new THREE.Vector3(-1, 0, .3).normalize();
  snagT = 0; tangleT = 0; moveT = 0; nextMove = 200; arrivedBoost = 0; reupT = 0; weightCue = 0; tapPulse = 0; biteCooldown = 1;
  skill = 1; assist = true;
  catchLog: { sp: string; t: number }[] = [];

  emit(type: string, text?: string, kind?: string, data?: any) { this.events.push({ type, text, kind, data }); }
  msg(text: string, kind = 'info') { this.emit('msg', text, kind); }

  setup(env: Env, gear: Gear) {
    this.env = env; this.loc = env.loc; this.gear = gear;
    this.drag = Math.min(gear.reel.drag, Math.max(1, Math.round(Math.min(gear.line.str, gear.leader.str) * .3 * 2) / 2));
    this.newSpot(true);
  }
  setGear(gear: Gear) {
    this.gear = gear; this.drag = Math.min(this.drag, gear.reel.drag);
  }
  spotRocky = false;
  newSpot(first = false, px?: number, pz?: number) {
    const [a, b] = this.loc.depth;
    // 배를 직접 몰아 멈춘 위치: 위치마다 정해진 바다 지형(같은 곳에 다시 오면 같은 수심)
    if (px !== undefined && pz !== undefined) { const n = .5 + .3 * Math.sin(px * .045 + 1.3) * Math.cos(pz * .038 - .7) + .2 * Math.sin((px + pz) * .021); this.spotDepth = a + (b - a) * Math.max(.05, Math.min(1, n)); this.spotRocky = Math.sin(px * .07) * Math.cos(pz * .06) > .1; }
    else { /* v79: 장소마다 수심 고정. 방파제는 한 값, 배는 '몇 번째 포인트'마다 정해진 값(같은 장소·같은 순서면 항상 같은 수심) */
      if (first) this.spotIdx = 0; else this.spotIdx++;
      let hh = 0; for (const ch of this.loc.id) hh = (hh * 31 + ch.charCodeAt(0)) % 9973;
      const fr = (k: number) => { const v = Math.sin(hh * 12.9898 + (this.spotIdx + k) * 78.233) * 43758.5453; return v - Math.floor(v); };
      const n = this.loc.platform === 'pier' ? .55 : .3 + fr(0) * .55;
      this.spotDepth = a + (b - a) * n; this.spotRocky = this.loc.platform === 'pier' ? this.loc.rocky > .5 : fr(7) < this.loc.rocky; } if (this.spotDepth > 18) this.spotDepth = 18 + (this.spotDepth - 18) * .4; // 너무 깊지 않게 압축
    this.seedB = Math.random() * 100; this.drift = 0; this.updateBottom(0);
    // 어군 수심층
    this.schoolDepth = {};
    for (const s of SPECIES) {
      if (s.zone === 'mid') {
        const lo = Math.max(s.depth[0], 4), hi = Math.min(s.depth[1], this.spotDepth - 3);
        let d = lo + (hi - lo) * (.3 + Math.random() * .5);
        if (s.id === 'galchi' && this.env) { const night = this.isNight(); d = night ? this.spotDepth * (.4 + Math.random() * .2) : this.spotDepth * .85; }
        this.schoolDepth[s.id] = Math.max(3, Math.min(this.spotDepth - 2, d));
      }
    }
    if (!first) this.arrivedBoost = 60;
  }
  isNight() { const h = ((this.env.hour % 24) + 24) % 24; return h < 6 || h > 18.6; }
  updateBottom(dt: number) {
    this.drift += this.driftSpeed * dt;
    if (this.loc.platform === 'pier') { this.bottom = this.spotDepth; return; } /* 방파제는 바닥이 움직이지 않는다 */
    const x = this.drift * .06 + this.seedB; const r = this.loc.rocky;
    this.bottom = this.spotDepth + Math.sin(x) * (1 + r * 3) + Math.sin(x * 2.7 + 1) * (r * 1.8) + Math.sin(x * 7.3) * r * .7;
  }
  currentSpeed() { const td = tideAt(this.env.date, this.env.hour, this.env.tideStrength); return td.speed * this.loc.current; }
  recSinker() { return recommendedSinker(this.loc, this.spotDepth, this.currentSpeed()); }
  isCastRig() { return this.gear.rig.tech === 'cast' || this.gear.rig.tech === 'float'; }
  isFloat() { return this.gear.rig.tech === 'float'; }
  easy = false; floatDepth = 0; floatSet = false;
  // 집어등(켜짐/세기) · 밑밥(농도 0~1, 90초에 걸쳐 흩어짐)
  waitT = 0; jigT = 0; approach: { sp: Species; t: number; dur: number } | null = null; rodLv = 1; boost = 1;
  lampOn = true; lampBoost = 1; chum = 0; chumOther: Record<string, number> = { bread: 0, sardine: 0, worm: 0 };
  chumN = 0; chumKind: ChumType = 'krill';
  throwChum(type: ChumType = 'krill') { this.chumN++; this.chumKind = type; if (type === 'krill') this.chum = Math.min(1, this.chum + .45); else this.chumOther[type] = Math.min(1, this.chumOther[type] + .5); }
  // 찌밑수심 자동: 바닥 고기는 바닥 바로 위, 그 외엔 중층
  autoFloatDepth() { return Math.max(1.5, this.bottom - .7); }
  adjFloat(d: number) { this.floatDepth = Math.max(1, Math.min(this.bottom - .2, (this.floatDepth || this.autoFloatDepth()) + d)); this.floatSet = true; this.msg(`찌밑수심 ${this.floatDepth.toFixed(1)}m`); }

  // ── 플레이어 동작 ──
  actDrop() {
    if (this.phase === 'ready') {
      if (this.isCastRig()) { this.msg('이 채비는 던져야 해요. 캐스팅 버튼을 길게 눌렀다 떼세요.', 'warn'); return; }
      this.phase = 'dropping'; this.spoolFree = true; this.onBottom = false;
      if (this.lineOut < 1) { this.lineOut = 1; this.rigDepth = 0; }
      this.emit('drop');
    } else if (this.phase === 'fishing' && !this.isCastRig()) { this.phase = 'dropping'; this.spoolFree = true; this.emit('drop'); }
    else if (this.phase === 'dropping') { this.spoolFree = false; this.phase = 'fishing'; this.emit('clutch'); this.msg(`클러치 잠금 — 수심 ${this.rigDepth.toFixed(1)}m`); }
  }
  castStart() { if (this.phase !== 'ready') return; if (this.gear.rig.tech === 'vertical') { this.msg('이 채비는 배 밑으로 내리는 채비예요.', 'warn'); return; } this.phase = 'charging'; this.castPower = 0; this.castT = 0; }
  castRelease() {
    if (this.phase !== 'charging') return;
    const p = Math.max(.15, this.castPower);
    const rodK = this.gear.rod.cast ? 1 : .45; const reelK = this.gear.reel.kind === 'spin' ? 1 : .8;
    this.castDist = this.isFloat() ? (6 + p * 30) * (this.gear.rod.cast ? 1 : .6) : (10 + p * (this.gear.rod.len * 16 + 6)) * rodK * reelK;
    if (this.isFloat() && !this.floatSet) this.floatDepth = this.autoFloatDepth();
    this.phase = 'flying'; this.castT = 0; this.emit('cast', undefined, undefined, { dist: this.castDist });
  }
  lateUntil = 0;
  hookset() {
    this.emit('hookanim');
    if (this.phase === 'biting' && this.bite) return this.resolveHookset();
    if (this.phase === 'fight' || this.phase === 'surface') return;
    if (this.phase === 'fishing' || this.phase === 'dropping') {
      if (this.approach) { this.approach = null; this.biteCooldown = 1.5; this.msg('너무 빨랐어요! 찌가 쑥 들어갈 때까지 기다려요', 'warn'); this.emit('hookset', '너무 빨랐어요', 'miss', { early: true }); }
      else if (this.t < this.lateUntil) { this.emit('hookset', '늦었어요 — 입질이 지나갔어요', 'miss', { late: true }); }
      else this.emit('hookset', '헛챔질', 'miss');
      if (this.gear.bait.cat === 'natural' && Math.random() < .25) { this.baitOk = false; }
      this.lastAction = this.t;
    }
  }
  action() { // 고패질/저킹 — 로드를 짧게 들어 올림
    this.lastAction = this.t; if (this.gear.rig.act === 'jerk' || this.gear.rig.act === 'twitch') this.lastJerk = this.t;
  }
  cutLine() {
    if (this.phase !== 'snag') return;
    this.emit('break', '줄을 끊었습니다. 새 채비를 묶는 중…', 'bad', { rigLost: true });
    this.resetRig(true);
  }
  reup() { this.approach = null; if (['fishing', 'dropping', 'biting'].includes(this.phase)) { this.phase = 'reup'; this.bite = null; this.spoolFree = false; this.reupRate = Math.max(this.lineOut, this.rigH + this.rigDepth) / 5; } }
  resetRig(lost = false) {
    this.approach = null;
    this.phase = 'ready'; this.lineOut = 0; this.rigDepth = 0; this.rigH = 0; this.fish = []; this.bite = null; this.onBottom = false;
    this.tension = 0; this.stress = 0; this.spoolFree = false; this.baitOk = true; this.reupT = lost ? 3 : 0;
  }
  land(method: 'net' | 'lift' | 'gaff') {
    if (this.phase !== 'surface') return;
    const total = this.fish.reduce((a, f) => a + f.w, 0); const big = this.fish[0];
    const lineStr = Math.min(this.gear.line.str, this.gear.leader.str);
    let ok = true; let why = '';
    if (method === 'net') {
      if (this.gear.net.kind !== 'net') { ok = false; why = '뜰채가 없어요!'; }
      else if (big.len > this.gear.net.max) { ok = Math.random() < .25; why = '고기가 뜰채보다 커요!'; }
      else ok = Math.random() < (big.stamina < .25 ? .96 : .62);
    } else if (method === 'gaff') {
      if (this.gear.net.kind !== 'gaff') { ok = false; why = '갸프가 없어요!'; }
      else ok = Math.random() < (big.len > 50 ? .93 : .55);
    } else {
      const load = total * 1.7 + (big.stamina * big.fMax * .4);
      const lim = Math.min(lineStr * .75, this.gear.rod.power * 1.6);
      const r = load / lim;
      ok = r < .6 ? true : r > 1.4 ? Math.random() < .1 : Math.random() < 1.3 - r;
      if (!ok) why = total > 2.5 ? '너무 무거워 들어뽕하다 줄이 터졌어요!' : '들어 올리다 바늘이 빠졌어요!';
      if (big.sp.fight.barbless && Math.random() < .08) { ok = false; why = '미늘 없는 에기에서 빠졌어요!'; }
    }
    if (ok) {
      this.phase = 'landed'; this.emit('landed', undefined, undefined, { fish: this.fish.map(f => ({ sp: f.sp, len: f.len, w: f.w, trophy: f.trophy })), method });
    } else {
      if (method === 'lift' && why.includes('터졌')) { this.emit('break', why, 'bad', { rigLost: true }); this.resetRig(true); return; }
      if (why === '뜰채가 없어요!' || why === '갸프가 없어요!') { this.msg(why + ' 다른 방법으로 랜딩하세요.', 'warn'); return; }
      if (Math.random() < .45 || method === 'lift') { this.emit('escape', why || '랜딩 실패! 고기가 빠져나갔습니다.', 'bad'); this.afterLose(); return; }
      this.msg((why || '뜰채를 피했다!') + ' 다시 차고 나갑니다!', 'warn');
      for (const f of this.fish) { f.stamina = Math.min(1, f.stamina + .25); f.behavior = 'run'; f.bt = 1.5; }
      this.phase = 'fight';
    }
  }
  afterLose() { this.fish = []; this.bite = null; this.phase = 'reup'; this.tension = 0; }

  // ── 입질 확률 ──
  zoneFactor(s: Species): number {
    const hab = this.bottom - this.rigDepth; // 바닥으로부터 높이
    const g = this.gear.rig;
    if (this.isCastRig() && !this.isFloat()) return s.zone === 'surface' ? 1 : s.zone === 'mid' ? (this.rigDepth < 12 ? .55 : .3) : .05;
    if (s.zone === 'bottom') {
      if (s.body === 'octopus' || s.body === 'crab' || s.body === 'cuttle') return hab < .5 ? 1 : hab < 1.5 ? .35 : .06;
      if (s.id === 'gwangeo') return hab < .8 ? 1 : Math.exp(-(hab - .8) / 1.2);
      return Math.exp(-Math.max(0, hab - .3) / 2.2);
    }
    if (s.zone === 'mid') {
      const sd = this.schoolDepth[s.id] ?? (s.depth[0] + s.depth[1]) / 2;
      const w = s.id === 'galchi' ? 9 : 7;
      let f = Math.exp(-Math.pow((this.rigDepth - sd) / w, 2));
      if (g.id === 'sabiki' || g.id === 'galchi') f = Math.max(f, Math.exp(-Math.pow((this.rigDepth - 3 - sd) / w, 2)));
      return f;
    }
    return this.rigDepth < 8 ? 1 : Math.exp(-(this.rigDepth - 8) / 6);
  }
  techFactor(s: Species): number {
    const act = this.gear.rig.act; const since = this.t - this.lastAction; const sinceJ = this.t - this.lastJerk;
    const reeling = this.t - this.lastReel < .4;
    const steady = this.reelHist.length > 20 ? this.reelHist.filter(v => v > 0).length / this.reelHist.length : 0;
    switch (act) {
      case 'steady': return reeling ? (.5 + steady * .7) : this.onBottom ? .35 : .25;
      case 'shake': case 'drag': return !this.onBottom && this.bottom - this.rigDepth > .6 ? .2 : since < 1.2 ? .7 : since < 5 ? 1.1 : since < 10 ? .65 : .4;
      case 'jerk':
        if (s.bite === 'squid') return sinceJ > .25 && sinceJ < 3 ? 1.4 : sinceJ < 6 ? .55 : .25;
        return reeling || sinceJ < 1.5 ? 1.2 : .45;
      case 'slow': return reeling || since < 3 ? 1.1 : .65;
      case 'still': return since > 4 && !reeling ? 1 : .7;
      case 'twitch': return reeling ? (sinceJ < 1.5 ? 1.25 : .9) : .3;
      default: return since < 6 ? 1.05 : .85;
    }
  }
  biteRate(s: Species): number {
    const g = this.gear; if (!this.baitOk && (g.bait.cat === 'natural')) return 0;
    const rigE = s.rigs[g.rig.id] || 0; if (!rigE) return 0;
    if (!rigAccepts(g.rig, g.bait)) return 0;
    const baitE = s.baits[baitKey(g.bait)] ?? .25;
    const act = speciesActivity({ ...this.env, lightBoost: this.lampOn ? this.lampBoost : 1 }, s); if (act <= 0) return 0;
    let f = act * rigE * baitE * this.zoneFactor(s) * this.techFactor(s);
    // 목줄 시인성
    const clar = Math.min(1, this.loc.clarity / 18);
    if (g.leader.wire && s.fight.teeth < .5) f *= .45;
    else f *= 1 - g.leader.vis * clar * (s.bite === 'cautious' ? .9 : .35);
    // 봉돌 감도·조류
    const rec = this.recSinker();
    if (!this.isCastRig() && g.rig.tech !== 'cast') {
      if (g.sinker > rec * 2.2) f *= .75;
      if (g.sinker < rec * .55) f *= .7;
    }
    if (this.slackLen > 2.5) f *= .6;
    if (this.arrivedBoost > 0) f *= 1.3;
    // 밑밥: 크릴 냄새에 모이는 고기일수록 효과 큼 (찌낚시와 궁합)
    if (this.chum > 0) f *= 1 + this.chum * (CHUM_K[s.id] ?? .25) * (this.isFloat() ? 1.3 : .8);
    for (const t of ['bread', 'sardine', 'worm']) { const lv = this.chumOther[t]; if (lv > 0) f *= 1 + lv * (CHUM_T[t][s.id] ?? .08) * (this.isFloat() ? 1.3 : .9); }
    return f * .26 * (1 + this.skill * .02);
  }

  startBite(s: Species) {
    const mode = s.len[2]; let L = mode * Math.exp(gauss() * .2);
    let trophy = false;
    if (Math.random() < .045 + (this.loc.id === 'deep' ? .03 : 0)) { L = mode + (s.len[1] - mode) * (.55 + Math.random() * .45); trophy = true; }
    L = Math.max(s.len[0], Math.min(s.len[1], L));
    if (this.gear.rig.usesHook) { // 바늘 크기
      const hs = this.gear.hook.size; const cls = L < 28 ? 1 : L < 45 ? 2 : L < 75 ? 3 : 4;
      if (hs - cls >= 2 && Math.random() < .55) return; // 바늘이 너무 커서 못 문다
    }
    L = Math.round(L * 10) / 10;
    const w = weightOf(s, L);
    this.bite = { sp: s, len: L, w, stage: 0, t: 0, next: .2 + Math.random() * .6, windowT: 0, open: false, taps: 0, strength: Math.min(1.6, .4 + Math.pow(w, .35) * .5), hooked: false };
    this.phase = 'biting';
    this.emit('bitestart', undefined, undefined, { sp: s.id });
  }
  tap(str: number) { this.tapPulse = Math.max(this.tapPulse, str); this.emit('tap', undefined, undefined, { str }); }
  updateBite(dt: number) {
    const b = this.bite!; b.t += dt; const s = b.sp; const style = s.bite;
    const sens = this.gear.rod.sens * (this.gear.sinker > this.recSinker() * 2.2 ? .8 : 1);
    const reeling = this.reel > 0;
    if (b.open && this.easy && !(b as any).ez) { (b as any).ez = true; b.windowT *= 1.35; }
    if (b.open && !(b as any).nw) { (b as any).nw = true; b.windowT = Math.max(b.windowT * 1.7, 1.4); } /* v78: 챔질 창 70% 넓힘 (최소 1.4초) */
    if (b.open) {
      b.windowT -= dt;
      if (b.windowT <= 0) {
        b.open = false; this.lateUntil = this.t + 1.3; /* 창이 닫힌 직후 누르면 '늦었어요' 피드백 */
        // 자동 걸림: 입력 없이 놓친 타이밍은 헛챔질. 스스로 박히는 채비(타이라바·사비키 등)만 예외
        const self = style === 'tairaba' ? (reeling ? .85 : .25) : style === 'sabiki' ? .7 : style === 'strike' ? .5 : s.id === 'ureok' ? .35 : style === 'ribbon' ? (reeling ? .35 : .15) : .08;
        if (self >= .5 && Math.random() < self) { this.hookFish(b, .62 + Math.random() * .15); return; }
        if (this.gear.bait.cat === 'natural' && Math.random() < .55) { this.baitOk = false; this.emit('baitgone'); }
        this.endBite(); return;
      }
    }
    if (b.t < b.next) { if (style === 'weight' || style === 'flounder' && b.stage === 1 || style === 'heavy') this.weightCue = Math.min(1, this.weightCue + dt * 2); return; }
    switch (style) {
      case 'tap': case 'eel': case 'cautious': {
        const maxT = style === 'cautious' ? 3 + Math.floor(Math.random() * 2) : 1 + Math.floor(Math.random() * 3);
        if (b.taps < maxT) { b.taps++; this.tap((style === 'cautious' ? .35 : .8) * b.strength * sens); b.next = b.t + .35 + Math.random() * (style === 'cautious' ? 1.2 : .6); }
        else if (!b.open && b.stage === 0) { b.stage = 1; b.open = true; b.windowT = s.window * (1 + this.skill * .03); this.tap(1.4 * b.strength); this.emit('pull'); b.next = b.t + 99; }
        break;
      }
      case 'flounder': {
        if (b.stage === 0) { this.tap(.9 * b.strength * sens); b.stage = 1; b.next = b.t + 3 + Math.random() * 4; }
        else if (b.stage === 1) { b.stage = 2; b.open = true; b.windowT = s.window; this.tap(1.5 * b.strength); this.emit('pull'); b.next = b.t + 99; }
        else if (Math.random() < .5) this.tap(.25);
        break;
      }
      case 'weight': {
        if (b.stage === 0) { b.stage = 1; b.open = true; b.windowT = s.window + Math.random() * 1.5; this.emit('weight'); b.next = b.t + 99; }
        break;
      }
      case 'squid': {
        if (b.stage === 0) { b.stage = 1; b.open = true; b.windowT = s.window; this.tap(.55 * sens); this.emit('pull', undefined, undefined, { squid: true }); b.next = b.t + 99; }
        break;
      }
      case 'ribbon': {
        if (b.taps < 2 + Math.floor(Math.random() * 3)) { b.taps++; this.tap(.6 * sens); b.next = b.t + .4 + Math.random() * .8; }
        else if (b.stage === 0) { b.stage = 1; b.open = true; b.windowT = s.window * (reeling || this.t - this.lastAction < 2 ? 1.25 : 1); this.tap(1.2 * b.strength); this.emit('pull'); b.next = b.t + 99; }
        break;
      }
      case 'tairaba': {
        if (b.stage === 0) {
          if (!reeling && b.taps > 1 && Math.random() < .45) { this.msg('입질이 끊겼어요. 타이라바는 멈추지 말고 계속 감으세요!', 'warn'); this.endBite(); return; }
          if (b.taps < 3 + Math.floor(Math.random() * 3)) { b.taps++; this.tap(.6 * sens); b.next = b.t + .3 + Math.random() * .5; }
          else { b.stage = 1; if (reeling) { this.tap(1.6 * b.strength); this.hookFish(b, .8 + Math.random() * .15); this.msg('꾹! 스스로 박혔습니다 — 타이라바 성공!', 'good'); return; } b.open = true; b.windowT = 1.0; b.next = b.t + 99; }
        }
        break;
      }
      case 'strike': {
        if (b.stage === 0) { b.stage = 1; this.tap(1.8 * b.strength); b.open = true; b.windowT = s.window; this.emit('pull', undefined, undefined, { strike: true }); b.next = b.t + 99; }
        break;
      }
      case 'heavy': {
        if (b.stage === 0) { this.tap(.5 * b.strength * sens); b.stage = 1; b.next = b.t + 1.5 + Math.random() * 1.5; this.emit('weight'); }
        else if (b.stage === 1) { b.stage = 2; b.open = true; b.windowT = s.window; this.tap(1.3 * b.strength); this.emit('pull'); b.next = b.t + 99; }
        break;
      }
      case 'sabiki': {
        if (b.taps < 6) { b.taps++; this.tap(.7 * sens); b.next = b.t + .2 + Math.random() * .35; if (b.taps === 2) { b.open = true; b.windowT = s.window + 1.5; } }
        break;
      }
    }
  }
  resolveHookset() {
    const b = this.bite!; const s = b.sp; let p: number;
    if (b.open) {
      p = s.bite === 'weight' ? .86 : s.bite === 'squid' ? .78 : .9;
      p = Math.max(p * (.85 + this.gear.rod.sens * .15), .93);
    } else {
      p = s.bite === 'flounder' ? .18 : s.bite === 'cautious' ? .15 : s.bite === 'tairaba' ? .2 : s.bite === 'ribbon' ? .3 : s.bite === 'sabiki' ? .55 : .4;
    }
    p = Math.min(.97, p + this.skill * .006);
    if (this.easy) p = b.open ? .95 : Math.min(.15, p); else if (!b.open) p *= .5; // 입질 신호 전·후에 누르면 거의 실패
    if (Math.random() < p) { this.hookFish(b, b.open ? .78 + Math.random() * .2 : .5 + Math.random() * .2); this.emit('hookset', '챔질 성공!', 'good'); }
    else {
      this.emit('hookset', b.open ? '아깝다! 헛챔질' : '너무 빨랐어요 — 신호를 보고 당겨요', 'miss');
      if (this.gear.bait.cat === 'natural' && Math.random() < .4) { this.baitOk = false; this.emit('baitgone'); }
      this.endBite();
    }
  }
  endBite() { this.bite = null; this.phase = this.spoolFree ? 'dropping' : 'fishing'; this.weightCue = 0; this.biteCooldown = .5 + Math.random() * 1.2; }

  hookFish(b: Bite, hold: number) {
    const f = this.makeFish(b.sp, b.len, b.w, this.rigPos.clone().setY(-Math.max(.3, this.rigDepth)));
    f.hold = hold; this.hookHold = hold;
    this.fish = [f]; this.bite = null; this.phase = 'fight'; this.fightT = 0; this.stress = 0; this.weightCue = 0;
    this.spoolFree = false;
    this.emit('hooked', undefined, undefined, { sp: b.sp.id, w: b.w });
    // 다수확 채비 추가 입질
    const multi = Math.min(b.sp.multi || 1, this.gear.rig.hooks);
    if (multi > 1) this.multiLeft = multi - 1; else this.multiLeft = 0;
  }
  multiLeft = 0;
  makeFish(sp: Species, len: number, w: number, pos: THREE.Vector3): FishInst {
    const we = w < 25 ? w : 25 + Math.pow(w - 25, .6); // 대형 고래·상어는 무게에 비례해 힘이 폭증하지 않게 완화
    const fMax = sp.fight.power * Math.pow(Math.max(we, .05), .68) * (w > 100 ? .8 : 1) + .25;
    const staminaMax = sp.fight.stamina * Math.pow(Math.max(we, .1), .22);
    return {
      sp, len, w, trophy: len > sp.len[2] + (sp.len[1] - sp.len[2]) * .5, pos, vel: new THREE.Vector3(), stamina: 1, staminaMax,
      hold: .8, behavior: 'run', bt: .8 + Math.random(), dir: new THREE.Vector3(-1, -.5, 0).normalize(), fMax, vMax: sp.fight.speed * Math.pow(Math.max(w, .1), .12),
      mass: w * 1.6 + .2, jumpT: 0, stuck: 0, clingOn: sp.fight.cling > .6, slackT: 0, heading: new THREE.Vector3(-1, 0, 0), shakeT: 0,
    };
  }

  // ── 메인 업데이트 ──
  update(dt: number, tipWorld: THREE.Vector3) {
    this.chum = Math.max(0, this.chum - dt / 90); for (const t in this.chumOther) this.chumOther[t] = Math.max(0, this.chumOther[t] - dt / 90);
    this.t += dt; this.tipPos.copy(tipWorld); this.events.length = this.events.length; // keep
    this.updateBottom(dt);
    if (this.arrivedBoost > 0) this.arrivedBoost -= dt;
    // 로드 각도 (부드럽게)
    const prev = this.rodLift;
    this.rodLift += (this.rodTarget - this.rodLift) * Math.min(1, dt * 9);
    this.liftVel = (this.rodLift - prev) / Math.max(dt, 1e-3);
    if (this.reel > 0) this.lastReel = this.t;
    this.reelHist.push(this.reel > 0 ? 1 : 0); if (this.reelHist.length > 90) this.reelHist.shift();
    this.tapPulse *= Math.pow(.02, dt);
    if (this.weightCue > 0 && this.phase !== 'biting') this.weightCue = Math.max(0, this.weightCue - dt * 2);
    const cur = this.currentSpeed();
    const sinkKg = this.gear.sinker * .00375;
    const reelV = this.gear.reel.speed * this.reel * this.reelMul;
    this.dragSlip = 0;
    switch (this.phase) {
      case 'ready': {
        this.lineOut = 0; this.rigDepth = 0; this.tension = 0; this.reupT = Math.max(0, this.reupT - dt);
        break;
      }
      case 'charging': this.castT += dt; this.castPower = .5 - .5 * Math.cos(this.castT * 2.6); break;
      case 'flying': {
        this.castT += dt; const T = .4 + this.castDist / 30;
        this.rigH = this.castDist * Math.min(1, this.castT / T); this.rigDepth = 0; this.lineOut = this.rigH + 3;
        if (this.castT >= T) { this.phase = 'fishing'; this.emit('splash', undefined, undefined, { size: .4, at: 'rig' }); this.rigDepth = .3; this.lastReel = this.t; }
        break;
      }
      case 'dropping': case 'fishing': case 'biting': case 'reup': this.updateRig(dt, cur, sinkKg, reelV); break;
      case 'fight': case 'surface': this.updateFight(dt, reelV); break;
      case 'snag': {
        this.snagT += dt; this.tension = Math.min(this.gear.reel.drag, this.reel > 0 ? this.drag : .3 + this.rodLift * 2);
        if (this.liftVel > 2.5 && Math.random() < .3) { this.phase = 'fishing'; this.msg('밑걸림에서 빠졌습니다!', 'good'); this.emit('free'); this.rigDepth -= .8; this.onBottom = false; }
        if (this.reel > 0 && this.drag > Math.min(this.gear.line.str, this.gear.leader.str) * .8) { this.emit('break', '무리하게 당기다 줄이 끊어졌어요.', 'bad', { rigLost: true }); this.resetRig(true); }
        break;
      }
      case 'tangle': {
        this.tangleT -= dt; this.tension = .2;
        if (this.tangleT <= 0) { this.phase = 'fishing'; this.msg('엉킨 줄을 풀었습니다. 다시 낚시 시작!', 'good'); }
        break;
      }
      case 'moving': {
        this.moveT -= dt; this.tension = 0;
        if (this.moveT <= 0) { this.newSpot(); this.phase = 'ready'; this.emit('arrived', undefined, undefined, { depth: this.spotDepth }); }
        break;
      }
    }
    // 동승객 이동 신호
    if (!['moving'].includes(this.phase) && this.loc.platform !== 'pier') {
      this.nextMove -= dt;
      if (this.nextMove < 0 && ['ready', 'fishing', 'dropping'].includes(this.phase)) {
        this.nextMove = 170 + Math.random() * 120;
        this.emit('captainmove');
      }
    }
    // 채비 위치(월드)
    const out = this.isCastRig() || this.gear.rig.tech === 'both' && this.castDist > 0 && this.rigH > 4 ? this.rigH : this.rigH;
    this.rigPos.set(this.tipPos.x + this.currentDir.x * out, -this.rigDepth, this.tipPos.z + this.currentDir.z * out);
    if (this.phase === 'ready' || this.phase === 'charging') this.rigPos.set(this.tipPos.x, this.tipPos.y - .5, this.tipPos.z);
  }

  updateRig(dt: number, cur: number, sinkKg: number, reelV: number) {
    const g = this.gear; const cast = this.isCastRig() || (g.rig.tech === 'both' && this.rigH > 3 && this.castDist > 0);
    // 조류에 의한 원줄 각도
    const dragF = cur * (.25 + g.line.ho * .12) * (.4 + this.lineOut * .015);
    this.lineAngle = Math.min(1.05, Math.atan2(dragF, Math.max(.02, sinkKg * 2.2 + .02)));
    if (this.phase === 'reup') {
      const v = Math.max(g.reel.speed * 1.6 * this.reelMul, 1.2, this.reupRate); /* 회수는 거리와 관계없이 약 5초 */
      this.lineOut = Math.max(0, this.lineOut - v * dt); this.rigDepth = Math.max(0, this.rigDepth - v * dt * .95); this.rigH = Math.max(0, this.rigH - v * dt);
      this.tension = .3; this.reupT = 0;
      if (this.lineOut <= .5 || this.rigDepth <= .2 && this.rigH < 1) {
        this.resetRig(); this.castDist = 0;
        if (!this.baitOk || g.bait.cat === 'natural') { this.baitOk = true; this.emit('rebait'); }
        this.emit('upready');
      }
      return;
    }
    if (cast) {
      // 캐스팅 채비 회수
      const sinkRate = g.bait.cat === 'jig' ? 2.2 : g.bait.id === 'pencil' ? 0 : .25;
      if (this.reel > 0) {
        this.rigH = Math.max(0, this.rigH - reelV * dt * 1.05);
        this.rigDepth = Math.max(g.bait.id === 'pencil' ? 0 : .3, this.rigDepth - reelV * dt * (g.bait.cat === 'jig' ? .6 : .25));
      } else this.rigDepth = Math.min(this.bottom - .3, this.rigDepth + sinkRate * dt * this.sinkMul);
      if (this.t - this.lastJerk < .2) this.rigDepth = Math.max(0, this.rigDepth - .02);
      this.lineOut = Math.hypot(this.rigH, this.rigDepth + 2.5);
      this.onBottom = this.rigDepth >= this.bottom - .35;
      this.tension = this.reel > 0 ? .15 + reelV * .3 : .05;
      if (this.rigH < 2.5) { this.msg('채비를 다 감았습니다.'); this.resetRig(); this.castDist = 0; return; }
    } else if (this.isFloat()) {
      // 찌낚시: 찌는 수면에서 조류 따라 흐르고, 미끼는 찌밑수심까지 천천히 내려간다
      const target = Math.min(this.floatDepth || this.autoFloatDepth(), this.bottom - .2);
      if (this.reel > 0) { this.rigH = Math.max(0, this.rigH - reelV * dt * 1.05); this.rigDepth = Math.max(.4, this.rigDepth - reelV * dt * .25); }
      else { this.rigDepth = Math.min(target, this.rigDepth + 1.1 * dt * this.sinkMul); this.rigH = Math.min(this.castDist + 18, this.rigH + cur * .1 * dt); }
      this.lineOut = this.rigH + 3; this.onBottom = false; this.slackLen = 0;
      this.tension = this.reel > 0 ? .08 + reelV * .22 : .03;
      if (this.rigH < 2.5) { this.msg('채비를 다 감았습니다.'); this.resetRig(); this.castDist = 0; return; }
    } else {
      const fall = Math.min(6.5, 2.4 + g.sinker * .055) * (1 - this.lineAngle * .4) * this.sinkMul;
      if (this.phase === 'dropping' && this.spoolFree) {
        this.lineOut += fall * dt;
        if (this.lineOut > g.reel.cap) { this.lineOut = g.reel.cap; this.spoolFree = false; this.phase = 'fishing'; this.msg('릴의 원줄을 모두 풀었습니다! 더 깊은 곳은 원줄이 긴 릴이 필요해요.', 'warn'); }
      }
      if (this.reel > 0 && this.phase !== 'dropping') this.lineOut = Math.max(0, this.lineOut - reelV * dt);
      const lift = (this.rodLift - .35) * 1.3;
      const lineDepth = this.lineOut * Math.cos(this.lineAngle);
      this.rigH = this.lineOut * Math.sin(this.lineAngle);
      let d = lineDepth - lift;
      const wasBottom = this.onBottom;
      this.slackLen = Math.max(0, d - this.bottom); d = Math.min(d, this.bottom);
      // 채비 하강 속도 제한(줄을 풀어도 추는 천천히 가라앉음)
      if (d > this.rigDepth) this.rigDepth = Math.min(d, this.rigDepth + fall * dt * 1.15); else this.rigDepth = d;
      this.onBottom = this.rigDepth >= this.bottom - .06;
      if (this.stopMid && this.phase === 'dropping' && !this.onBottom && this.rigDepth >= this.bottom * .5) { this.spoolFree = false; this.phase = 'fishing'; this.emit('midstop'); this.msg(`중간 수심 ${this.rigDepth.toFixed(0)}m에서 멈췄어요`); }
      if (this.onBottom && !wasBottom) {
        this.emit('bottom');
        if (this.phase === 'dropping') { this.spoolFree = false; this.phase = 'fishing'; }
      }
      this.spoolFree = this.phase === 'dropping';
      this.tension = this.onBottom ? Math.max(.02, sinkKg * .3 - this.slackLen * .2) : sinkKg + .05 + (this.reel > 0 ? reelV * .2 : 0);
      if (this.liftVel > 0) this.tension += this.liftVel * sinkKg * .4;
      if (this.rigDepth <= .4 && this.lineOut <= .6 && this.phase !== 'dropping') { this.resetRig(); this.emit('upready'); return; }
      // 밑걸림
      if (this.onBottom && this.phase === 'fishing' && ['downshot', 'pyeondae', 'octo', 'jjukku', 'bigbait', 'bottom', 'tairaba', 'jig'].includes(g.rig.id)) {
        const since = this.t - this.lastAction; const r = this.loc.rocky * (g.rig.id === 'jjukku' ? .3 : 1) * (g.rig.id === 'tairaba' || g.rig.id === 'jig' ? .5 : 1);
        const p = r * .005 * (since > 8 ? 2.2 : 1) * (this.slackLen > 1.5 ? 1.8 : 1);
        if (Math.random() < p * dt) { this.phase = 'snag'; this.snagT = 0; this.emit('snag', '밑걸림! 로드를 툭툭 쳐서 빼거나, 줄을 끊으세요.', 'warn'); return; }
      }
      // 오마쯔리
      const rec = this.recSinker();
      if (this.phase === 'fishing' && g.sinker < rec * .55 && Math.random() < dt * .004 * (rec / Math.max(1, g.sinker))) {
        this.phase = 'tangle'; this.tangleT = 5 + Math.random() * 3; this.emit('tangle', '옆 조사님과 줄이 엉켰어요! (오마쯔리) — 봉돌을 더 무겁게 쓰세요.', 'warn'); return;
      }
    }
    // 입질
    if (this.phase === 'biting' && this.bite) { this.updateBite(dt); return; }
    if (this.phase === 'fishing' && this.multiLeft === 0) {
      this.biteCooldown -= dt; if (this.biteCooldown > 0) return;
      let total = 0; const rates: [Species, number][] = [];
      for (const s of SPECIES) { const r = this.biteRate(s); if (r > 0) { rates.push([s, r]); total += r; } }
      if (this.approach) { // 물고기가 다가오는 중 → 잠시 뒤 입질
        this.approach.t += dt; if (this.approach.t >= this.approach.dur) { const sp = this.approach.sp; this.approach = null; this.startBite(sp); }
        return;
      }
      // 대상어: 선택한 어종은 입질 확률을 크게 높여 준다 (활성 어종이면 채비가 조금 안 맞아도 물어줌)
      if (this.targetId) {
        const ti = rates.findIndex(q => q[0].id === this.targetId);
        if (ti >= 0) { const add = Math.max(rates[ti][1] * 7, .07); rates[ti][1] += add; total += add; }
        else { const ta = activeSpecies({ ...this.env, lightBoost: this.lampOn ? this.lampBoost : 1 }).find(q => q.s.id === this.targetId); if (ta) { const r = .05 + ta.a * .08; rates.push([ta.s, r]); total += r; } }
      }
      if (Math.abs(this.liftVel) > .9) { if (this.jigT <= 0) this.emit('jig'); this.jigT = 3; } else this.jigT = Math.max(0, this.jigT - dt); // 대 고패질하면 3초간 입질 ↑
      this.waitT += dt; // 기다린 시간이 길수록 입질 확률을 점점 올려 지루하지 않게 (8초마다 +100%, 최대 ×2.5)
      total *= this.boost * (1 + (this.rodLv - 1) * .04) * (1 + Math.min(2.5, this.waitT / 4)) * (this.jigT > 0 ? 2.2 : 1);
      // 간단 모드: 채비·미끼가 그 포인트와 안 맞아도 최소한 10초 안팎엔 한 번은 물어준다 (그 포인트·시간대 고기 중에서)
      if (this.easy && total < .32) {
        const act = activeSpecies({ ...this.env, lightBoost: this.lampOn ? this.lampBoost : 1 }).slice(0, 6); const sa = act.reduce((a, q) => a + q.a, 0);
        if (sa > 0) { rates.length = 0; for (const q of act) rates.push([q.s, q.a / sa * .32 * (q.s.id === this.targetId ? 8 : 1)]); total = rates.reduce((a, q) => a + q[1], 0); }
      }
      if (total > 0 && Math.random() < 1 - Math.exp(-total * dt)) {
        let x = Math.random() * total; for (const [s, r] of rates) { x -= r; if (x <= 0) { this.waitT = 0; this.approach = { sp: s, t: 0, dur: 1.8 + Math.random() * 1.2 }; this.emit('approach', undefined, undefined, { sp: s.id }); break; } }
      }
    }
  }

  updateFight(dt: number, reelV: number) {
    if (this.boss && this.fish[0]) {
      const B = this.boss, L = this.fish[0]; B.t += dt;
      if (B.moveT > 0) {
        B.moveT -= dt;
        if (this.reel > 0 && B.move !== 'ink') { B.strain += dt * (B.move === 'yank' ? 1.6 : 1); if (B.strain > .35 && Math.floor((B.strain - dt) * 4) !== Math.floor(B.strain * 4)) this.emit('bossstrain', '손 떼요!', 'bad'); }
        if (B.strain > 2.2) { this.boss = null; this.breakLine('보스의 힘을 버티지 못하고 줄이 끊어졌어요… 큰 동작 때는 손을 떼야 해요!', true); return; }
        if (B.moveT <= 0) { L.fMax = B.base; B.move = ''; this.emit('bossmove', '지금 감아요!', 'good', { move: 'end' }); }
      } else {
        B.strain = Math.max(0, B.strain - dt * .5); B.next -= dt;
        if (B.next <= 0 && L.stamina > .06) {
          const mv = B.moves[Math.floor(Math.random() * B.moves.length)]; B.move = mv; B.moveT = mv === 'ink' ? 2.2 : mv === 'yank' ? 1.6 : 2.6;
          L.fMax = B.base * (mv === 'ink' ? .6 : mv === 'yank' ? 2.1 : 1.7); L.stamina = Math.min(1, L.stamina + .03);
          L.behavior = mv === 'dive' ? 'dive' : 'run'; L.bt = B.moveT; if (mv === 'jump' || mv === 'tail' || mv === 'yank') L.jumpT = 1.8;
          B.next = 5 + Math.random() * 3.5;
          const lbl: any = { charge: '⚠ 돌진!', jump: '⚠ 점프!', dive: '⚠ 잠수!', tail: '⚠ 꼬리치기!', yank: '⚠ 촉수!', ink: '🖤 먹물!' };
          this.emit('bossmove', lbl[mv], 'warn', { move: mv });
        }
      }
      if (L.stamina < .03) { const id = L.sp.id; this.boss = null; this.bossFish = L; this.fish = []; this.phase = 'reup'; this.tension = 0; this.emit('bosswin', '', 'good', { sp: id }); return; }
    }
    if (this.easy) reelV *= 2.3; // 간단 모드: 한 판 3분에 맞게 빠른 파이팅
    this.fightT += dt; const g = this.gear;
    const lineStr = Math.min(g.line.str, g.leader.str) * .92;
    // 자동 드랙: 고기가 지칠수록 드랙을 조여 끌어올린다 (줄 한계의 60%까지)
    { const st = this.fish[0]?.stamina ?? 1; const goal = Math.min(g.reel.drag, lineStr * (.34 + .26 * (1 - st)));
      this.drag += (goal - this.drag) * Math.min(1, dt * 2);
      // 지친 고기는 더 빨리 감긴다
      reelV *= 1 + (1 - st) * .7; if (!this.easy) reelV *= 1.25; }
    const N = 4; const h = dt / N;
    const rodSoft = .6 + this.rodLift * 1.1 + g.rod.soft * .5;
    const kRod = (g.rod.power * 2.2) / rodSoft;
    let slip = 0;
    for (let k = 0; k < N; k++) {
      const tip = this.tipPos; const lead = this.fish[0];
      let fx = 0, fy = 0, fz = 0; let mass = 0; const P = lead.pos;
      // 다수확(여러 마리)은 합력
      for (const f of this.fish) {
        this.fishBrain(f, h);
        const thrust = f.dir.clone().multiplyScalar(f.fMax * this.behaviorMul(f) * (.35 + .65 * f.stamina));
        fx += thrust.x; fy += thrust.y; fz += thrust.z; mass += f.mass;
      }
      const toTip = tip.clone().sub(P); const D = toTip.length(); const u = toTip.divideScalar(Math.max(D, .01));
      const kLine = 2600 / Math.max(5, this.lineOut);
      const kEff = 1 / (1 / kLine + 1 / kRod);
      let stretch = D - this.lineOut;
      let T = stretch > 0 ? kEff * stretch : 0;
      // 드랙
      if (T > this.drag) { const ex = stretch - this.drag / kEff; this.lineOut += ex; slip += ex; T = this.drag; }
      // 릴
      const tiredEz = (this.fish[0]?.stamina ?? 1) < (this.easy ? .24 : .2);
      if (this.reel > 0 && (T < this.drag * .97 || tiredEz)) this.lineOut = Math.max(.8, this.lineOut - reelV * (tiredEz ? 4 : 1) * h);
      // 물고기 운동
      const v = lead.vel;
      // 사이드 프레셔: 화면 기준 고기가 옆으로 차고 나가는 방향(fishSide)과 반대로 대를 눕히면(rodSide) 고기 머리가 돌아가고 힘이 빨리 빠진다
      const dh = new THREE.Vector3(P.x, 0, P.z); if (dh.lengthSq() < .01) dh.set(0, 0, -1); dh.normalize();
      const right = (this as any).viewRight ? ((this as any).viewRight as THREE.Vector3).clone() : new THREE.Vector3(-dh.z, 0, dh.x); const vl = v.length();
      this.fishSide += ((vl > .15 ? v.dot(right) / vl : 0) - this.fishSide) * Math.min(1, h * 4);
      const sp2 = this.rodSide * this.fishSide; this.sideGood = Math.abs(this.rodSide) > .35 && Math.abs(this.fishSide) > .3 ? (sp2 < 0 ? 1 : -1) : 0;
      if (this.sideGood > 0) v.addScaledVector(right, Math.sign(this.rodSide) * h * 2.4 * Math.min(1.5, T / Math.max(.3, lead.fMax)));
      const cw = lead.fMax / (lead.vMax * lead.vMax);
      const drag = v.clone().multiplyScalar(-cw * v.length());
      let ax = (fx + T * u.x + drag.x) / mass, ay = (fy + T * u.y + drag.y) / mass, az = (fz + T * u.z + drag.z) / mass;
      // 문어 달라붙기
      if (lead.clingOn && P.y <= -this.bottom + .4) { if (T < lead.fMax * 2.4) { ax *= .05; ay = Math.max(ay, 0) * .05; az *= .05; v.multiplyScalar(.5); } else { lead.stuck += h; if (lead.stuck > 1.2) { lead.clingOn = false; this.msg('바닥에서 떨어졌다! 계속 감으세요!', 'good'); } } }
      v.x += ax * 9.8 * h; v.y += ay * 9.8 * h; v.z += az * 9.8 * h;
      P.addScaledVector(v, h);
      // 경계: 바닥, 수면
      if (P.y < -this.bottom + .2) { P.y = -this.bottom + .2; v.y = Math.max(0, v.y); }
      if (P.y > -.15 && lead.jumpT <= 0) { P.y = -.15; v.y = Math.min(0, v.y); }
      if (lead.jumpT > 0) { const jd = this.boss ? 1.8 : .9, jh = this.boss ? this.boss.jh : Math.min(1.4, .5 + lead.len / 90); lead.jumpT -= h; P.y = Math.max(-.1, .2 + Math.sin((1 - Math.max(0, lead.jumpT) / jd) * Math.PI) * jh); if (this.boss && lead.jumpT <= 0) this.emit('bosssplash', '', 'info', { x: P.x, z: P.z }); }
      if (Math.hypot(P.x, P.z * .3) < 2.3 && P.y > -1.6) { P.x = Math.min(P.x, -2.3); } // 선체 회피(좌현)
      this.tension = T * (this.sideGood < 0 ? 1.12 : this.sideGood > 0 ? .92 : 1);
      for (const f of this.fish) { if (f !== lead) { f.pos.copy(P).add(new THREE.Vector3(0, .25 * (this.fish.indexOf(f)), .1)); } }
      // 체력
      for (const f of this.fish) {
        const exert = this.behaviorMul(f) * (.5 + .5 * Math.min(1.5, T / f.fMax)) + (T >= this.drag * .97 ? .35 : 0) + Math.min(.4, T / f.fMax * .25);
        const sideK = this.sideGood > 0 ? 1.9 : this.sideGood < 0 ? .8 : 1;
        f.stamina = Math.max(0, Math.min(1, f.stamina - h * exert * sideK * Math.pow(this.reelMul, 1.3) / (f.staminaMax * (this.easy ? .5 : 1)) + (f.behavior === 'rest' && T < f.fMax * .3 ? h * .01 : 0)));
      }
      stretch = D - this.lineOut;
      this.slack = Math.max(0, -stretch);
    }
    this.dragSlip = slip / dt;
    const lead = this.fish[0];
    // 원줄 소진
    if (this.lineOut > g.reel.cap) { if (this.boss) this.lineOut = g.reel.cap; else return this.breakLine('릴의 원줄이 바닥나 터졌습니다! 드랙을 조금 더 조이세요.'); }
    // 줄 터짐
    const lvK = 1 + (this.rodLv - 1) * .08;
    if (this.tension > lineStr * lvK * (this.easy ? 1.7 : 1.12)) return this.breakLine('원줄이 터졌습니다! 드랙이 너무 강했어요.');
    if (!this.boss && this.tension > lineStr * lvK * (this.easy ? 1.3 : .93)) { this.stress += dt * (this.tension / lineStr - .9) * (this.easy ? 3 : 9); if (this.stress > 1) return this.breakLine('줄이 버티지 못하고 끊어졌습니다…'); }
    else this.stress = Math.max(0, this.stress - dt * .4);
    // 이빨에 목줄 절단
    if (!this.boss && lead.sp.fight.teeth > 0 && !g.leader.wire) {
      const p = lead.sp.fight.teeth * .03 * Math.max(0, 1 - g.leader.str / 26) * (lead.behavior === 'shake' || lead.behavior === 'run' ? 1.4 : .6);
      if (Math.random() < p * dt) return this.breakLine(`${lead.sp.name}의 이빨에 목줄이 잘렸어요! 굵은 리더나 와이어를 쓰세요.`, true);
    }
    // 바위 박힘
    if (!this.boss && lead.sp.fight.dive > .6 && this.loc.rocky > .6 && lead.pos.y < -this.bottom + .6 && lead.behavior === 'dive') {
      if (this.tension < lead.fMax * .5 && Math.random() < dt * .25 * this.loc.rocky) return this.escape('바위 틈으로 파고들어 줄이 쓸려 끊어졌어요. 입질 직후 빠르게 띄워야 해요!', true);
    }
    // 느슨한 줄 → 바늘 빠짐
    const effSlack = this.slack - this.rodLift * .9;
    if (effSlack > .4 || this.tension < .03) { lead.slackT += dt; } else lead.slackT = Math.max(0, lead.slackT - dt * 2);
    const barb = lead.sp.fight.barbless ? 3.2 : 1;
    const shaking = lead.behavior === 'shake' || lead.jumpT > 0 ? 2.2 : 1;
    if (!this.boss && lead.slackT > (lead.sp.fight.barbless ? .8 : 1.5)) {
      const calm = lead.behavior === 'tired' || lead.behavior === 'rest' ? .2 : 1;
      const p = (1 - lead.hold * .9) * .6 * barb * shaking * calm * (this.easy ? .35 : 1);
      if (Math.random() < p * dt) return this.escape(lead.sp.fight.barbless ? '줄이 늘어져 에기에서 빠졌어요! 일정하게 감아야 해요.' : '줄이 늘어진 사이 바늘이 빠졌습니다!');
    }
    // 점프 중 로드를 높이 세우면 바늘털이
    if (!this.boss && lead.jumpT > 0 && this.rodLift > .6 && this.tension > lead.fMax * .6 && Math.random() < dt * 1.4 * (1 - lead.hold * .7)) return this.escape('바늘털이! 점프할 때는 로드를 숙여야 해요.');
    // 다수확: 고기가 걸린 채로 기다리면 추가 입질
    if (this.multiLeft > 0 && this.reel === 0 && lead.pos.y < -5 && Math.random() < dt * .22) {
      const s = lead.sp; const L = Math.max(s.len[0], Math.min(s.len[1], s.len[2] * Math.exp(gauss() * .18)));
      const nf = this.makeFish(s, Math.round(L * 10) / 10, weightOf(s, L), lead.pos.clone()); nf.hold = .7;
      this.fish.push(nf); this.multiLeft--; this.emit('multi', `한 마리 더! (${this.fish.length}마리)`, 'good');
    }
    // 간단 모드: 지친 고기는 감는 만큼 곧장 끌려온다
    if (this.phase === 'fight' && this.reel > 0 && lead.stamina < (this.easy ? .24 : .2)) {
      const v = new THREE.Vector3(this.tipPos.x - lead.pos.x, 0, this.tipPos.z - lead.pos.z); const d = v.length();
      if (d > 1) { v.multiplyScalar(Math.min(d - 1, 2.6 * dt * this.reelMul) / d); for (const f of this.fish) f.pos.add(v); }
      for (const f of this.fish) f.pos.y += (-.6 - f.pos.y) * Math.min(1, dt * .8);
      this.lineOut = Math.min(this.lineOut, Math.hypot(lead.pos.x - this.tipPos.x, lead.pos.z - this.tipPos.z, lead.pos.y - this.tipPos.y) + 1);
    }
    // v76 히어로 점프: 파이팅 중 한 번, 가까이 끌려온 고기가 수면을 박차고 뛰어오른다 (몸통형 물고기만)
    if (!this.boss && this.phase === 'fight' && !(lead as any)._hero && lead.jumpT <= 0 && this.fightT > 2.5 && this.lineOut < 26 && lead.len >= 18
      && ['fusiform', 'deep', 'shark', 'rock'].includes(lead.sp.body)) {
      (lead as any)._hero = 1; lead.pos.y = Math.max(lead.pos.y, -.4); lead.behavior = 'jump'; lead.jumpT = .95; lead.bt = 1.1; this.emit('jump', '점프! 로드를 숙이세요!', 'warn', { hero: true });
    }
    // 수면 직전 사전 힌트: 곧 '건져 올리기' 버튼이 나온다고 미리 알림 (물고기별 1회)
    if (this.phase === 'fight' && !(lead as any)._nh && Math.hypot(lead.pos.x - this.tipPos.x, lead.pos.z - this.tipPos.z, lead.pos.y - this.tipPos.y) < 2.5) { (lead as any)._nh = 1; this.msg('거의 다 왔어요! 곧 <b>건져 올리기</b> 버튼이 나와요 — 계속 감기', 'info'); }
    // 수면 도달
    const horiz = Math.hypot(lead.pos.x - this.tipPos.x, lead.pos.z - this.tipPos.z);
    if (!this.boss && this.phase === 'fight' && lead.pos.y > -2.2 && horiz < 6 && this.lineOut < (this.easy ? 12 : 9) && (lead.stamina < .38 || lead.w < .6 && lead.stamina < .7)) {
      this.phase = 'surface'; this.emit('surface');
    }
    if (this.phase === 'surface') {
      // 수면에서 퍼덕임 — 배 옆으로 끌려옴
      lead.pos.y = Math.max(lead.pos.y, -.25);
      if (lead.stamina > .55 && Math.random() < dt * .4) { this.phase = 'fight'; lead.behavior = 'dive'; lead.bt = 1.5; this.msg('다시 차고 들어갑니다!', 'warn'); }
    }
  }
  behaviorMul(f: FishInst) { return ({ run: 1, dive: 1, shake: .7, rest: .15, charge: .8, spin: .45, jet: 1.2, tired: .06, jump: .9 } as any)[f.behavior] ?? .5; }
  fishBrain(f: FishInst, h: number) {
    f.bt -= h; const s = f.sp.fight; const P = f.pos;
    const away = new THREE.Vector3(P.x - this.tipPos.x, 0, P.z - this.tipPos.z); if (away.lengthSq() < .01) away.set(-1, 0, 0); away.normalize();
    if (f.behavior === 'shake') { f.shakeT += h; const lat = new THREE.Vector3(-away.z, 0, away.x); f.dir.copy(away).multiplyScalar(.3).addScaledVector(lat, Math.sin(f.shakeT * 26) * 1.2).add(new THREE.Vector3(0, -.2, 0)).normalize(); }
    if (f.behavior === 'spin') { f.shakeT += h; f.dir.set(Math.sin(f.shakeT * 9), -.4, Math.cos(f.shakeT * 9)).normalize(); }
    if (f.bt > 0) return;
    if (f.stamina < .12) { f.behavior = 'tired'; f.bt = 1 + Math.random(); f.dir.copy(away).multiplyScalar(.7).add(new THREE.Vector3((Math.random() - .5) * .3, -.05, (Math.random() - .5) * .3)).normalize(); return; }
    const r = Math.random(); const fresh = f.stamina;
    const opts: [string, number][] = [
      ['run', s.run * (.5 + fresh)], ['dive', s.dive * (.6 + fresh) * (P.y > -this.bottom + 2 ? 1 : .2) * (f.sp.zone === 'surface' && P.y < -5 ? .2 : 1)], ['shake', s.shake * .8], ['rest', .3 + (1 - fresh) * .5],
      ['jump', s.jump * (P.y > -4 ? 1.4 : 0) * fresh], ['spin', s.spin * .9], ['charge', (s.run > .5 ? .18 : 0) * fresh], ['jet', f.sp.body === 'squid' || f.sp.body === 'cuttle' ? .6 : 0],
    ];
    let tot = opts.reduce((a, o) => a + o[1], 0); let x = r * tot; let pick = 'rest';
    for (const [n, w] of opts) { x -= w; if (x <= 0) { pick = n; break; } }
    f.behavior = pick; f.shakeT = 0;
    const lat = new THREE.Vector3(-away.z, 0, away.x).multiplyScalar((Math.random() - .5) * 1.6);
    switch (pick) {
      case 'run': f.dir.copy(away).add(lat).add(new THREE.Vector3(0, f.sp.zone === 'surface' ? (P.y < -6 ? .25 : -.08 - Math.random() * .12) : -.25 - Math.random() * .4, 0)).normalize(); f.bt = 1 + Math.random() * 3 * s.run; this.emit('run', undefined, undefined, { power: f.fMax }); break;
      case 'dive': f.dir.set(away.x * .3, -1, away.z * .3).normalize(); f.bt = 1 + Math.random() * 2; break;
      case 'shake': f.bt = .6 + Math.random() * 1.2; this.emit('shake'); break;
      case 'rest': f.dir.copy(away).multiplyScalar(.6).add(new THREE.Vector3(0, -.2, 0)).normalize(); f.bt = .8 + Math.random() * 1.5; break;
      case 'jump': f.dir.set(away.x, .9, away.z).normalize(); f.jumpT = .9; f.bt = 1; this.emit('jump', '점프! 로드를 숙이세요!', 'warn'); break;
      case 'spin': f.bt = 1 + Math.random() * 2; this.emit('spin'); break;
      case 'charge': f.dir.copy(away).multiplyScalar(-1).add(new THREE.Vector3(0, .3, 0)).normalize(); f.bt = .8 + Math.random(); this.emit('charge', '배 쪽으로 돌진! 빠르게 감아 줄을 팽팽히!', 'warn'); break;
      case 'jet': f.dir.copy(away).add(new THREE.Vector3(0, -.1, 0)).normalize(); f.bt = .4 + Math.random() * .4; break;
    }
  }
  breakLine(text: string, leaderOnly = false) {
    this.emit('break', text, 'bad', { rigLost: true, sp: this.fish[0]?.sp.id });
    this.resetRig(true); return;
  }
  escape(text: string, rigLost = false) {
    this.emit('escape', text, 'bad', { sp: this.fish[0]?.sp.id, rigLost });
    if (rigLost) this.resetRig(true); else this.afterLose();
  }
}

export function previewTension(sim: FishingSim) { return sim.tension; }
export { SP };
