// 인게임 HUD — 조작 패드 · 장력계 · 어군탐지기 · 알림 · 어획 카드
import { FishingSim } from '../sim/fishing';
import { Env, fmtHour, periodOf, PERIOD_LABEL, tideAt, mulTtae, surfaceTemp, activeSpecies, fishingIndex, tideKindLabel } from '../core/conditions';
import { Species, galchiJi } from '../data/species';
import { sfx, vibrate } from '../core/audio';
import { Underwater } from './underwater';
import { shareCatchCard } from './sharecard';

const $ = (id: string) => document.getElementById(id)!;
export interface Ctl {
  sim(): FishingSim | null; world(): any; assist(): boolean; lefty(): boolean; easy(): boolean; view(): void; lamp(): void; chum(): void; chumNext(): void; canSail(): boolean; sail(): void;
  look(dx: number, dy: number): void; hookset(): void; menu(): void; landing(m: 'net' | 'lift' | 'gaff'): void;
  netKind(): string; isCounter(): boolean; coolerInfo(): [number, number];
  speed(): { reelSpeed: number; sinkSpeed: number; stopAt: string }; setSpeed(k: string, v: number | string): void;
  screen(n: string): void; info(): { lv: number; best: string; spot: string };
}
export class Hud {
  el = $('hud'); ctl: Ctl;
  bMain = $('bMain') as HTMLButtonElement; sub = $('sub'); toastEl = $('toast'); cueEl = $('cue');
  tFill = $('tFill'); tDrag = $('tDrag'); tLbl = $('tLbl'); tBar = $('tBar'); dVal = $('dVal');
  mLine = $('mLine'); mDepth = $('mDepth'); mBottom = $('mBottom'); cLoc = $('cLoc'); cRow = $('cRow');
  sonar = $('sonar') as HTMLCanvasElement; sctx: CanvasRenderingContext2D;
  reelRing = $('reelRing'); reelArm = $('reelArm'); rodKnob = $('rodKnob');
  reelHeld = false; reelAng = 0; reelSpeed = 0; lastAng = 0; angVel = 0; reelVisual = 0;
  rodT0 = 0; rodHeld = false; rodStartY = 0; rodStart = .35; rodLastY = 0; rodLastT = 0; rodVel = 0; rodLastX = 0; rodGestT = 0;
  uw: Underwater; uwOn = true; simple = false; swY = 0; swT = 0; swOn = false; dangerT = 0; autoLand = 0;
  vet = false; drive = { steer: 0, thr: 0, wheelHeld: false, anchor: false };
  joy = { x: 0, y: 0 }; jumpQ = false; diveHeld = false; climbQ = false; swimming = false;
  mainHeld = false; lastKey = ''; uiT = 0; sonarT = 0; cueT = 0; tutStep = -1; tutEl: HTMLDivElement | null = null;
  constructor(ctl: Ctl) {
    this.ctl = ctl; this.sctx = this.sonar.getContext('2d')!;
    this.sctx.fillStyle = '#04122a'; this.sctx.fillRect(0, 0, 150, 190);
    this.uw = new Underwater($('uw') as HTMLCanvasElement);
    $('sonarBox').addEventListener('click', () => { if (this.simple) return; this.uwOn = !this.uwOn; $('sonarBox').classList.toggle('uw', this.uwOn); sfx.click(); });
    $('bMore').addEventListener('click', () => { sfx.click(); $('tools').classList.toggle('open'); });
    // v76 하단 탭바 (레퍼런스): 가방=도감, 지도=포인트 이동, 장비=채비, 설정
    document.querySelectorAll<HTMLButtonElement>('#tabBar button').forEach(b => b.addEventListener('click', () => { sfx.click(); const t = b.dataset.tab!;
      if (t === 'map') { if (this.ctl.canSail()) this.ctl.sail(); else this.toast('이 포인트는 걸어서 낚시해요 · 다른 포인트는 입항 후 지도에서 골라요', 'info', 2400); return; }
      this.ctl.screen(t); }));
    $('bSpd').addEventListener('click', e => { e.stopPropagation(); sfx.click(); const p = $('spdPop'); if (p.hidden) this.renderSpd(); p.hidden = !p.hidden; });
    $('spdPop').addEventListener('click', e => {
      e.stopPropagation(); const b = (e.target as HTMLElement).closest('button') as HTMLElement | null; if (!b) return;
      if (b.dataset.close) { $('spdPop').hidden = true; return; }
      const k = b.dataset.k!, v = b.dataset.v!; sfx.click(); this.ctl.setSpeed(k, k === 'stopAt' ? v : Number(v)); this.renderSpd();
    });
    $('spdPop').addEventListener('pointerdown', e => e.stopPropagation());
    this.bindJoy();
    this.bindPads(); this.bindMain(); this.bindDrive();
    $('bMenu').addEventListener('click', () => { sfx.click(); ctl.menu(); });
    $('bView').addEventListener('click', () => { sfx.click(); ctl.view(); });
    // 줌: 버튼은 1x → 1.5x → 2x → 0.7x 순서, 화면은 두 손가락으로 벌리기/오므리기
    const zb = $('bZoom'); const setZ = (z: number) => { const W = ctl.world(); W.zoom = Math.max(.6, Math.min(2.5, z)); (zb.querySelector('small') as HTMLElement).textContent = `줌 ${W.zoom.toFixed(1)}x`; };
    zb.addEventListener('click', () => { sfx.click(); const W = ctl.world(); const st = [1, 1.5, 2, .7]; const i = st.findIndex(v => Math.abs(v - W.zoom) < .05); setZ(st[(i + 1) % st.length]); });
    { const gl = $('gl'); const pts = new Map<number, { x: number; y: number }>(); let d0 = 0, z0 = 1;
      const dist = () => { const v = [...pts.values()]; return Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y); };
      gl.addEventListener('pointerdown', e => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) { d0 = dist(); z0 = ctl.world().zoom; } });
      gl.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2 && d0 > 20) setZ(z0 * dist() / d0); });
      const up = (e: PointerEvent) => { pts.delete(e.pointerId); }; gl.addEventListener('pointerup', up); gl.addEventListener('pointercancel', up); }
    $('bLamp').addEventListener('click', () => { sfx.click(); ctl.lamp(); });
    $('bChum').addEventListener('click', () => ctl.chum()); $('bChumT').addEventListener('click', () => ctl.chumNext());
    $('dMinus').addEventListener('click', () => this.adjDrag(-.5));
    $('dPlus').addEventListener('click', () => this.adjDrag(.5));
    this.sub.addEventListener('click', e => { const b = (e.target as HTMLElement).closest('button'); if (b) this.subAct(b.dataset.a!); });
    this.sub.addEventListener('pointerdown', e => { const b = (e.target as HTMLElement).closest('button'); if (b?.dataset.a === 'cast') { e.preventDefault(); this.ctl.sim()?.castStart(); } });
    window.addEventListener('pointerup', () => { const s = this.ctl.sim(); if (s?.phase === 'charging') s.castRelease(); });
    this.bindKeys();
  }
  show(on: boolean) { this.el.classList.toggle('off', !on); }
  adjDrag(d: number) {
    const s = this.ctl.sim(); if (!s) return; sfx.click();
    s.drag = Math.max(.5, Math.min(s.gear.reel.drag, Math.round((s.drag + d) * 2) / 2));
    this.toast(`드랙 ${s.drag.toFixed(1)}kg`, 'info', 1200);
  }
  rodStartX = 0;
  // 위·아래·좌우 어느 쪽으로 툭 쳐도: 입질이면 챔질, 아니면 고패질
  /** 조이스틱 가동 반경(대 로컬 px): 트랙 폭의 1/3 — 설정에서 크기를 바꿔도 같은 비율 */
  padR() { const w = ($('rodTrack') as HTMLElement).offsetWidth; return w > 0 ? w / 3 : 40; }
  rodGesture(s: FishingSim) {
    if (s.phase === 'biting' || (s.phase === 'fishing' && s.approach)) this.ctl.hookset();
    else if (s.phase === 'fishing') { s.rodTarget = Math.min(1, s.rodTarget + .4); s.action(); this.toast('고패질', 'info', 700); }
  }
  // 배 운전 조종석: 왼쪽 핸들(돌리면 방향), 오른쪽 스로틀(위=전진, 아래=후진, 놓은 자리에 그대로)
  bindDrive() {
    const ui = document.createElement('div'); ui.id = 'drvUI';
    ui.innerHTML = `<div id="wheel"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" fill="none" stroke="#c98b4a" stroke-width="10"/><circle cx="60" cy="60" r="52" fill="none" stroke="#7a4b22" stroke-width="2"/>${[0, 60, 120, 180, 240, 300].map(a => `<line x1="60" y1="60" x2="${60 + Math.sin(a * Math.PI / 180) * 50}" y2="${60 - Math.cos(a * Math.PI / 180) * 50}" stroke="#a86b35" stroke-width="5" stroke-linecap="round"/><circle cx="${60 + Math.sin(a * Math.PI / 180) * 60}" cy="${60 - Math.cos(a * Math.PI / 180) * 60}" r="6" fill="#c98b4a"/>`).join('')}<circle cx="60" cy="60" r="13" fill="#2b3a4a" stroke="#c98b4a" stroke-width="3"/><rect x="56" y="2" width="8" height="10" rx="2" fill="#ffd166"/></svg><span>핸들</span></div>
      <button id="anchorBtn">⚓ 여기서 낚시</button>
      <div id="throttle"><div id="thrTrack"><i class="f">전진</i><i class="n">중립</i><i class="r">후진</i><div id="thrKnob"></div></div><span>스로틀</span></div>`;
    document.body.appendChild(ui);
    const wheel = ui.querySelector('#wheel') as HTMLElement, svg = wheel.querySelector('svg') as SVGElement; let wa = 0, last = 0, wid = -1;
    const ang = (e: PointerEvent) => { const r = wheel.getBoundingClientRect(); return Math.atan2(e.clientX - (r.left + r.width / 2), -(e.clientY - (r.top + r.height / 2))); };
    wheel.addEventListener('pointerdown', e => { e.preventDefault(); wid = e.pointerId; wheel.setPointerCapture(wid); last = ang(e); this.drive.wheelHeld = true; sfx.init(); });
    wheel.addEventListener('pointermove', e => { if (e.pointerId !== wid) return; const a = ang(e); let d = a - last; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; last = a; wa = Math.max(-2.4, Math.min(2.4, wa + d)); });
    const wup = () => { wid = -1; this.drive.wheelHeld = false; }; wheel.addEventListener('pointerup', wup); wheel.addEventListener('pointercancel', wup);
    const trk = ui.querySelector('#thrTrack') as HTMLElement, knob = ui.querySelector('#thrKnob') as HTMLElement; let tid = -1;
    const setT = (e: PointerEvent) => { const r = trk.getBoundingClientRect(); const k = 1 - (e.clientY - r.top) / r.height; const mid = .32; let v = k >= mid ? (k - mid) / (1 - mid) : -(mid - k) / mid * .5; if (Math.abs(v) < .06) v = 0; this.drive.thr = Math.max(-.5, Math.min(1, v)); };
    trk.addEventListener('pointerdown', e => { e.preventDefault(); tid = e.pointerId; trk.setPointerCapture(tid); setT(e); sfx.init(); });
    trk.addEventListener('pointermove', e => { if (e.pointerId === tid) setT(e); });
    const tup = () => { tid = -1; }; trk.addEventListener('pointerup', tup); trk.addEventListener('pointercancel', tup);
    (ui.querySelector('#anchorBtn') as HTMLElement).addEventListener('click', () => { this.drive.thr = 0; this.drive.anchor = true; sfx.click(); });
    const tick = () => { // 손을 놓으면 핸들이 천천히 가운데로 돌아온다
      if (!this.drive.wheelHeld) wa *= .94; this.drive.steer = Math.max(-1, Math.min(1, wa / 2.4));
      svg.style.transform = `rotate(${wa * 57.3}deg)`; const mid = .32; const t = this.drive.thr; const k = t >= 0 ? mid + t * (1 - mid) : mid - (-t / .5) * mid; knob.style.bottom = `calc(${(k * 100).toFixed(1)}% - 14px)`;
      knob.className = t > .05 ? 'fw' : t < -.05 ? 'rv' : ''; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
  bindPads() {
    const rod = $('rodPad');
    rod.addEventListener('pointerdown', e => { e.preventDefault(); rod.setPointerCapture(e.pointerId); const s = this.ctl.sim(); this.rodHeld = true; (this.rodKnob as HTMLElement).style.transition = 'none'; this.rodStartY = e.clientY; this.rodStartX = e.clientX; this.rodStart = s ? s.rodTarget : .35; this.rodLastY = e.clientY; this.rodLastX = e.clientX; this.rodLastT = performance.now(); this.rodT0 = this.rodLastT; this.rodVel = 0; });
    rod.addEventListener('pointermove', e => {
      if (!this.rodHeld) return; const s = this.ctl.sim(); if (!s) return;
      const now = performance.now(); const dtm = Math.max(1, now - this.rodLastT);
      const dxm = e.clientX - this.rodLastX; const dym = e.clientY - this.rodLastY; const sp = Math.hypot(dxm, dym) / dtm * 1000;
      this.rodVel = this.rodVel * .5 + sp * .5; this.rodLastX = e.clientX; this.rodLastY = e.clientY; this.rodLastT = now;
      // 원형 조이스틱: 가운데 기준으로 가로·세로·사선 어디든 자유롭게. 위=로드 세우기, 아래=숙이기, 좌우=대를 옆으로 눕히기(사이드 프레셔)
      const trEl = $('rodTrack'); const tr = trEl.getBoundingClientRect(); const R = this.padR(); const k = trEl.offsetWidth ? tr.width / trEl.offsetWidth : 1; let dx = (e.clientX - (tr.left + tr.width / 2)) / k, dy = (e.clientY - (tr.top + tr.height / 2)) / k; const m = Math.hypot(dx, dy); if (m > R) { dx *= R / m; dy *= R / m; }
      const upv = -dy / R; const nt = Math.max(0, Math.min(1, upv >= 0 ? .35 + upv * .65 : .35 + upv * .35));
      if (nt - s.rodTarget > .12 && ['fishing', 'dropping'].includes(s.phase)) s.action();
      s.rodTarget = nt; s.rodSide = dx / R;
      (this.rodKnob as HTMLElement).style.transform = `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px)`;
      // 어느 방향이든(사선 포함) 빠르게 툭 치면 입질=챔질 / 아니면 고패질. 계속 흔들면 연속 고패질
      if (this.rodVel > 420 && now - this.rodGestT > 320 && ['biting', 'fishing'].includes(s.phase)) { this.rodGestT = now; this.rodGesture(s); this.rodVel = 0; }
    });
    const up = () => {
      (this.rodKnob as HTMLElement).style.transition = 'transform .22s cubic-bezier(.2,.9,.3,1.2)'; (this.rodKnob as HTMLElement).style.transform = '';
      if (!this.rodHeld) return; this.rodHeld = false; const s = this.ctl.sim(); if (!s) return; s.rodSide = 0;
      if (!['fight', 'surface', 'snag'].includes(s.phase)) s.rodTarget = .35;
    };
    rod.addEventListener('pointerup', up); rod.addEventListener('pointercancel', up);
    const reel = $('reelPad');
    const ang = (e: PointerEvent) => { const r = this.reelRing.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)); };
    reel.addEventListener('pointerdown', e => { e.preventDefault(); try { reel.setPointerCapture(e.pointerId); } catch { } this.reelHeld = true; this.burstT = .4; this.lastAng = ang(e); this.angVel = 0; sfx.init(); });
    reel.addEventListener('pointermove', e => {
      if (!this.reelHeld) return; const a = ang(e); let d = a - this.lastAng; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
      this.lastAng = a; this.angVel = this.angVel * .7 + Math.abs(d) * 60 * .3; this.reelAng += Math.abs(d);
    });
    const rup = () => { this.reelHeld = false; this.angVel = 0; };
    reel.addEventListener('pointerup', rup); reel.addEventListener('pointercancel', rup);
    // 화면 드래그 = 시선, 빠르게 위로 쓸기 = 챔질
    const gl = $('gl'); let lx = 0, ly = 0, sy = 0, sx = 0, st = 0, down = false, id = -1;
    gl.addEventListener('pointerdown', e => { down = true; id = e.pointerId; lx = e.clientX; ly = e.clientY; sy = e.clientY; sx = e.clientX; st = performance.now(); gl.setPointerCapture(e.pointerId); sfx.init(); });
    gl.addEventListener('pointermove', e => { if (!down || e.pointerId !== id) return; this.ctl.look(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; });
    const gup = (e: PointerEvent) => {
      if (!down) return; down = false; const dt = performance.now() - st; const dy = sy - e.clientY;
      const s0 = this.ctl.sim();
      if (this.simple && s0) {
        const mv = Math.hypot(e.clientX - sx, e.clientY - sy);
        if (dt < 320 && mv < 18 && ['biting', 'fishing'].includes(s0.phase) && (s0.phase === 'biting' || s0.approach)) { this.ctl.hookset(); return; }
        if (dt < 320 && mv < 18 && s0.phase === 'dropping') { sfx.click(); s0.actDrop(); return; } // 화면 탭 = 멈춤
        if (s0.phase === 'ready' && dy > 60 && dt < 600) { this.simpleCast(s0, dy, dt); return; }
      }
      if (this.simple && s0 && dt < 260 && Math.abs(e.clientX - sx) > 90 && Math.abs(e.clientX - sx) / dt > .5 && ['biting', 'fishing'].includes(s0.phase)) { this.rodGesture(s0); return; }
      if (dt < 260 && dy > 70 && dy / dt > .5) { const s = this.ctl.sim(); if (s && ['biting', 'fishing'].includes(s.phase)) { this.ctl.hookset(); this.ctl.look(-(e.clientX - sx), dy); } }
    };
    gl.addEventListener('pointerup', gup); gl.addEventListener('pointercancel', gup);
  }
  simpleCast(s: FishingSim, dy: number, dt: number) {
    if (s.reupT > 0) return; sfx.init();
    if (!s.isCastRig()) { s.actDrop(); return; }
    s.castStart(); if ((s.phase as string) !== 'charging') return;
    const flick = dy / Math.max(60, dt) * 1000; // px/s
    s.castPower = dy < 20 ? .72 : Math.max(.45, Math.min(1, .42 + dy / 380 + flick / 6000)); s.castRelease();
  }
  bindJoy() {
    const wrap = document.createElement('div'); wrap.id = 'move';
    wrap.innerHTML = `<div id="joy"><div id="joyK"></div><span>이동</span></div><button id="bJump" class="act">⤴<small>점프</small></button><button id="bDive" class="act">⬇<small>잠수</small></button><button id="bClimb" class="act">🪜<small>올라가기</small></button>`;
    this.el.appendChild(wrap);
    const joy = $('joy'), k = $('joyK'); let id = -1, cx = 0, cy = 0;
    const set = (e: PointerEvent) => { const R = 46; let dx = e.clientX - cx, dy = e.clientY - cy; const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; } k.style.transform = `translate(${dx}px,${dy}px)`; this.joy.x = dx / R; this.joy.y = -dy / R; };
    joy.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); id = e.pointerId; joy.setPointerCapture(id); const r = joy.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; set(e); sfx.init(); });
    joy.addEventListener('pointermove', e => { if (e.pointerId === id) set(e); });
    const up = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; this.joy.x = this.joy.y = 0; k.style.transform = ''; };
    joy.addEventListener('pointerup', up); joy.addEventListener('pointercancel', up);
    $('bJump').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.jumpQ = true; });
    const dv = $('bDive'); dv.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.diveHeld = true; }); ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => dv.addEventListener(t, () => { this.diveHeld = false; }));
    $('bClimb').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.climbQ = true; });
  }
  bindMain() {
    // 간단 모드: 위로 쓸어 던지기 · 꾹 눌러 감기
    this.bMain.addEventListener('pointerdown', e => {
      if (!this.simple) return; const s = this.ctl.sim(); if (!s) return; e.preventDefault(); sfx.init();
      try { this.bMain.setPointerCapture(e.pointerId); } catch { }
      this.swY = e.clientY; this.swT = performance.now(); this.swOn = true;
      if (s.phase === 'reup') this.reelHeld = true; if (s.phase === 'surface' || s.phase === 'fight' && s.lineOut < 4) this.burstT = .4;
      if (s.phase === 'biting' || (s.phase === 'fishing' && s.approach)) { this.ctl.hookset(); this.swOn = false; }
    });
    const sup = (e: PointerEvent) => {
      if (!this.simple) return; this.reelHeld = false; const s = this.ctl.sim(); if (!s || !this.swOn) return; this.swOn = false;
      if (s.phase === 'ready') this.simpleCast(s, Math.max(0, this.swY - e.clientY), performance.now() - this.swT);
      else if (s.phase === 'snag') { s.rodTarget = 1; s.liftVel = 4; s.action(); setTimeout(() => { s.rodTarget = .35; }, 220); }
      else if (s.phase === 'dropping') { sfx.click(); s.actDrop(); } // 내려가는 중 탭 = 멈춤
      else if (s.phase === 'fishing' && !s.isCastRig() && !s.approach && !s.onBottom) { sfx.click(); s.actDrop(); } // 멈춘 뒤 탭 = 더 내리기
    };
    this.bMain.addEventListener('pointerup', sup); this.bMain.addEventListener('pointercancel', sup);
    { let lx = 0, ly = 0, on = false; // v76: 큰 '릴 감기' 버튼 위에서 손가락을 돌리거나 문지르면 그만큼 감긴다 (원형 패드와 같은 손맛)
      this.bMain.addEventListener('pointerdown', e => { const s = this.ctl.sim(); if (!this.simple || !s || !['fight', 'surface'].includes(s.phase)) return; on = true; lx = e.clientX; ly = e.clientY; this.reelHeld = true; this.burstT = .4; });
      this.bMain.addEventListener('pointermove', e => { if (!on) return; const d = Math.hypot(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; this.angVel = this.angVel * .7 + d / 22 * 60 * .3; this.reelAng += d / 22; });
      const off = () => { if (on) { on = false; this.reelHeld = false; this.angVel = 0; } }; this.bMain.addEventListener('pointerup', off); this.bMain.addEventListener('pointercancel', off); }
    this.bMain.addEventListener('pointerdown', e => {
      if (this.simple) return;
      const s = this.ctl.sim(); if (!s) return; sfx.init();
      if (s.phase === 'ready' && s.isCastRig()) { e.preventDefault(); s.castStart(); this.mainHeld = true; if (this.ctl.easy() && (s.phase as string) === 'charging') { s.castPower = .72; s.castRelease(); } }
    });
    this.bMain.addEventListener('click', () => {
      if (this.simple) return;
      const s = this.ctl.sim(); if (!s) return;
      if (this.mainHeld) { this.mainHeld = false; if (['charging', 'flying', 'ready'].includes(s.phase)) return; }
      sfx.click();
      switch (s.phase) {
        case 'ready': case 'dropping': s.actDrop(); break;
        case 'fishing': case 'biting': this.ctl.hookset(); break;
        case 'fight': s.rodTarget = s.rodTarget > .5 ? .2 : .78; break;
        case 'surface': { const big = (s.fish[0]?.len || 0) > 35; this.ctl.landing(this.ctl.netKind() === 'gaff' ? 'gaff' : this.ctl.easy() && !big && this.ctl.netKind() !== 'net' ? 'lift' : 'net'); break; }
        case 'snag': s.rodTarget = 1; s.liftVel = 4; s.action(); setTimeout(() => { s.rodTarget = .35; }, 220); break;
      }
    });
  }
  subAct(a: string) {
    const s = this.ctl.sim(); if (!s) return; sfx.click();
    switch (a) {
      case 'drop': s.actDrop(); break;
      case 'reup': s.reup(); this.toast('채비를 회수합니다'); break;
      case 'lift': this.ctl.landing('lift'); break;
      case 'gaff': this.ctl.landing('gaff'); break;
      case 'net': this.ctl.landing('net'); break;
      case 'cut': s.cutLine(); break;
      case 'fdeep': s.adjFloat(1); break;
      case 'fshal': s.adjFloat(-1); break;
      case 'sail': this.ctl.sail(); break;
      case 'act': s.action(); s.rodTarget = .8; setTimeout(() => { if (!['fight', 'surface'].includes(s.phase)) s.rodTarget = .35; }, 260); break;
    }
  }
  bindKeys() {
    const keys = new Set<string>();
    window.addEventListener('keydown', e => {
      const s = this.ctl.sim(); if (!s || this.el.classList.contains('off')) return; if (keys.has(e.code)) return; keys.add(e.code);
      // v77: PC 키보드 챔질 — 입질 중엔 Space·Enter·↑·A·D·F 어느 것이든 챔질
      if (s.phase === 'biting' && ['Space', 'Enter', 'ArrowUp', 'KeyA', 'KeyD', 'KeyF'].includes(e.code)) { e.preventDefault(); this.ctl.hookset(); return; }
      if (e.code === 'Space') { e.preventDefault(); if (s.phase === 'ready' && s.isCastRig()) s.castStart(); else this.bMain.click(); }
      if (e.code === 'KeyF') this.ctl.hookset();
      if (e.code === 'KeyR' || e.code === 'Enter') { this.reelHeld = true; this.keyReel = true; }
      if (e.code === 'ArrowUp') { s.rodTarget = Math.min(1, s.rodTarget + .3); s.action(); }
      if (e.code === 'ArrowDown') s.rodTarget = Math.max(0, s.rodTarget - .3);
      if (e.code === 'BracketLeft') this.adjDrag(-.5); if (e.code === 'BracketRight') this.adjDrag(.5);
      if (e.code === 'Escape') this.ctl.menu();
    });
    window.addEventListener('keyup', e => {
      keys.delete(e.code); const s = this.ctl.sim();
      if (e.code === 'KeyR' || e.code === 'Enter') { this.reelHeld = false; this.keyReel = false; }
      if (e.code === 'Space' && s?.phase === 'charging') s.castRelease();
      if (e.code === 'ArrowUp' && s && !['fight', 'surface'].includes(s.phase)) s.rodTarget = .35;
    });
  }
  // 릴 입력 → 시뮬
  lastPct = 0; turnAcc = 0;
  lastBeh = ''; burstT = 0; fightCue = ''; keyReel = false;
  // 릴 입력: 원형 패드를 '돌려야' 감긴다(누르고만 있으면 안 감김). 끝자락(수면 근처)에서는 톡 눌러도 한 번 감긴다
  reelInput(dt: number): number {
    const sm = this.ctl.sim(); const near = !!sm && (sm.phase === 'surface' || sm.phase === 'fight' && sm.lineOut < 4);
    if (this.burstT > 0) { this.burstT -= dt; if (near) return 1.6; }
    if (this.keyReel) this.angVel = Math.max(this.angVel, 9); // 키보드: 누르고 있으면 일정 속도로 돌림
    if (!this.reelHeld) { this.reelSpeed = 0; this.angVel *= .8; return 0; }
    const load = Math.max(0, Math.min(1, (this.lastPct - 50) / 45)); // 고기가 당길수록 손잡이가 무겁다
    const turns = this.angVel / (Math.PI * 2) * (1 - load * .4); // 초당 바퀴 수
    this.turnAcc += this.angVel * dt;
    if (this.turnAcc > Math.PI) { this.turnAcc -= Math.PI; if (this.angVel > 2) { sfx.tick(.12 + load * .35); vibrate(true, load > .3 ? 14 : 6); } }
    this.reelSpeed = this.angVel > 1.2 ? Math.min(2.2, Math.max(.85, .35 + turns * 1.1)) : .85 * (1 - load * .35); // v77: 꾹 누르기 = 보통 속도로 감기, 돌리면 더 빠르게(최대 2.2)
    if (this.simple && this.lastPct > 86) this.reelSpeed *= Math.max(0, (96 - this.lastPct) / 10); // 한계 가까우면 릴이 헛돌아 줄을 지켜 준다
    this.angVel *= Math.pow(.15, dt);
    return this.reelSpeed;
  }
  toast(text: string, kind = 'info', ms = 3200) {
    if (this.simple && kind !== 'npc' && !/미션|도감|첫|괜찮|놓아|시간|일찍|레벨|열렸|포인트|손을|앞이|그림자|지느러미|물들기/.test(text)) return; // 간단 모드: 꼭 필요한 알림만
    if (this.simple) { while (this.toastEl.children.length) this.toastEl.lastChild!.remove(); }
    const d = document.createElement('div'); d.className = 'tm ' + kind; d.innerHTML = text; this.toastEl.prepend(d);
    while (this.toastEl.children.length > 3) this.toastEl.lastChild!.remove();
    setTimeout(() => { d.style.transition = 'opacity .4s'; d.style.opacity = '0'; setTimeout(() => d.remove(), 450); }, ms);
  }
  cue(text: string, kind = '', ms = 900) { this.cueEl.textContent = text; this.cueEl.className = 'on ' + kind; this.cueT = ms / 1000; }

  update(dt: number, sim: FishingSim, env: Env) {
    // v77: 챔질 창이 닫히면 '챔질!' 배너를 바로 지운다 (잔상 제거)
    if (this.cueT > 0 && /챔질/.test(this.cueEl.textContent || '') && !(sim.phase === 'biting' && sim.bite?.open)) { this.cueT = 0; this.cueEl.className = ''; }
    const simple = this.ctl.easy(); if (simple !== this.simple) { this.simple = simple; document.body.classList.toggle('simple', simple); this.lastKey = '?'; }
    if (simple) {
      document.body.classList.toggle('reeling', sim.phase !== 'moving' && sim.phase !== 'landed');
      document.body.classList.toggle('fighting', ['fight', 'surface'].includes(sim.phase));
      const rl = ({ ready: '던진 뒤에 돌려요', charging: '', flying: '', dropping: '내려가는 중…', fishing: '돌리면 채비 거두기', biting: '먼저 탭!', fight: '꾹 누르기 · 돌리면 빨리', surface: '거의 다 왔다!', reup: '돌리면 빨리 거두기', snag: '밑걸림', tangle: '' } as any)[sim.phase] ?? '';
      const rs = document.querySelector('#reelPad span') as HTMLElement; if (rs && rs.dataset.t !== rl) { rs.dataset.t = rl; rs.textContent = rl; }
      document.getElementById('reelPad')!.classList.toggle('idle', sim.phase === 'ready' || sim.phase === 'biting');
      document.getElementById('reelPad')!.classList.toggle('calm', !['fight', 'surface'].includes(sim.phase)); // 기다릴 땐 작고 흐리게
      // 물고기가 다가오면 물속 카메라를 크게
      $('sonarBox').classList.toggle('big', this.uwOn && (!!sim.approach || sim.phase === 'biting')); // 파이팅 땐 낚싯대가 보이게 원래 크기
      // 수면에 뜨면 자동으로 건져 올림
      if (sim.phase === 'surface') { this.autoLand += dt; if (this.autoLand > 1.3) { this.autoLand = -99; this.reelHeld = false; this.ctl.landing('lift'); } } else this.autoLand = 0;
      const lineStr = Math.min(sim.gear.line.str, sim.gear.leader.str);
      const danger = sim.phase === 'fight' && sim.tension / lineStr > .86 * (1 + ((sim as any).rodLv - 1) * .08) * 1.2;
      $('edge').classList.toggle('on', danger);
      this.dangerT -= dt; if (danger && this.dangerT <= 0) { this.dangerT = .45; sfx.warn(); try { navigator.vibrate?.(40); } catch { } }
    } else $('edge').classList.remove('on');
    this.cueT -= dt; if (this.cueT <= 0 && this.cueEl.classList.contains('on')) this.cueEl.className = '';
    // 릴 비주얼
    this.reelVisual += (this.reelHeld ? Math.max(this.angVel, 6 * (sim.reel > 0 ? 1 : 0)) : 0) * dt;
    if (this.reelHeld && this.angVel < 1) this.reelAng += 6 * dt;
    this.reelArm.style.transform = `rotate(${this.reelAng}rad)`;
    this.reelRing.classList.toggle('on', this.reelHeld);
    if (this.simple) {
      const p = sim.phase === 'fight' ? this.lastPct : 0; const lead: any = sim.fish[0];
      this.reelRing.style.borderColor = p > 86 ? '#ff4040' : p > 65 ? '#ffc23a' : this.reelHeld ? '#36d1c4' : '';
      this.reelRing.classList.toggle('shk', sim.phase === 'fight' && (p > 80 || lead?.behavior === 'run'));
    }
    if (!this.rodHeld) { const lf = sim.rodLift; this.rodKnob.style.transform = `translate(0px,${((lf >= .35 ? -(lf - .35) / .65 : (.35 - lf) / .35) * this.padR()).toFixed(1)}px)`; } // 손 뗀 동안엔 대 각도를 따라 세로로만
    this.uiT -= dt; if (this.uiT > 0) return; this.uiT = 1 / 12;
    { const inf = this.ctl.info(); const lv = 'Lv.' + inf.lv; const pl = document.querySelector('#pLv b')!; if (pl.textContent !== lv) pl.textContent = lv;
      const pc = document.querySelector('#pCatch b')!; const t = inf.best || '첫 고기 노리는 중'; if (pc.textContent !== t) pc.textContent = t; }
    const g = sim.gear; const lineStr = Math.min(g.line.str, g.leader.str);
    const T = sim.tension + sim.weightCue * .35 + sim.tapPulse * .25;
    const pct = this.lastPct = Math.min(100, T / (lineStr * (this.simple ? 1.2 * (1 + ((sim as any).rodLv - 1) * .08) : 1)) * 100);
    this.tFill.style.width = pct + '%';
    this.tDrag.style.left = Math.min(99, sim.drag / lineStr * 100) + '%';
    if (this.simple) this.tFill.style.background = pct > 86 ? '#ff4d5e' : pct > 65 ? '#ffd166' : pct < 22 && sim.phase === 'fight' ? '#7fa8c9' : '#2fd3a0'; // 초록=좋음 노랑=주의 빨강=위험
    this.tLbl.textContent = this.simple ? (sim.phase === 'fight' ? this.fightInstr(sim, pct) : '줄 긴장도') : `장력 ${T.toFixed(1)}kg · 한계 ${lineStr.toFixed(1)}kg`;
    this.tBar.classList.toggle('danger', pct > 86);
    // 공방 안내: 고기가 치고 나갈 땐 멈춰서 버티고, 힘이 빠지면 돌려서 감는다
    { const lead: any = sim.fish[0]; const fighting = sim.phase === 'fight' && !!lead; document.body.classList.toggle('fight2', fighting && !this.simple);
      if (fighting) { const run = ['run', 'dive', 'charge', 'jump', 'shake', 'jet'].includes(lead.behavior); const st = run ? 'run' : ['rest', 'tired'].includes(lead.behavior) ? 'rest' : 'mid';
        if (st !== this.lastBeh) { this.lastBeh = st; if (st !== 'mid') { vibrate(true, st === 'run' ? 40 : 12); sfx.tick(st === 'run' ? .5 : .2); } } this.fightCue = st; } else { this.lastBeh = ''; this.fightCue = ''; } }
    this.dVal.textContent = `드랙 ${sim.drag.toFixed(1)}kg`;
    const cnt = this.ctl.isCounter();
    const lo = sim.lineOut; const band = Math.floor(lo / 10) + 1;
    const fz = sim.fish[0]; const hd = (sim.phase === 'fight' || sim.phase === 'surface') && fz ? Math.hypot(fz.pos.x - sim.tipPos.x, fz.pos.z - sim.tipPos.z) : sim.rigH; /* 수평 거리 */
    const dtxt = hd >= 1 ? ` · 거리 ${Math.round(hd)}m` : '';
    this.mLine.textContent = (cnt ? `원줄 ${lo.toFixed(1)}m` : `원줄 약 ${Math.round(lo)}m`) + dtxt;
    this.mDepth.textContent = sim.phase === 'fight' || sim.phase === 'surface' ? `고기 수심 ${(-sim.fish[0]?.pos.y || 0).toFixed(1)}m` : `채비 ${sim.rigDepth.toFixed(1)}m`;
    this.mBottom.textContent = `바닥 ${sim.bottom.toFixed(1)}m`;
    const [kg, cap] = this.ctl.coolerInfo();
    // 상단 조건
    const h = env.hour; const p = periodOf(h, env.date.getMonth()); const td = tideAt(env.date, h, env.tideStrength); const fi = fishingIndex(env);
    this.cLoc.textContent = env.loc.name;
    this.cRow.innerHTML = `<span><b>${fmtHour(h)}</b> ${PERIOD_LABEL[p]}</span><span>${env.weather.label}</span><span>${env.weather.windLabel} <b>${env.weather.wind}</b>m/s</span><span>파고 ${env.weather.wave}m</span><span>수온 <b>${surfaceTemp(env.date, env.loc)}</b>℃</span><span>${mulTtae(env.moonAge).label} ${tideKindLabel(env.tideStrength)} · ${td.stage}</span><span>낚시지수 <b style="color:${fi.color}">${fi.label}</b></span><span>쿨러 <b>${kg.toFixed(1)}</b>/${cap}kg</span>`;
    this.updateButtons(sim);
    this.tutorial(sim);
  }
  updateButtons(sim: FishingSim) {
    if (this.simple) return this.simpleButtons(sim);
    const b = this.bMain; let label = '', cls = 'big', dis = false; let subs: [string, string, boolean?][] = [];
    const cast = sim.isCastRig(), both = sim.gear.rig.tech === 'both', easy = this.ctl.easy(), fl = sim.isFloat();
    switch (sim.phase) {
      case 'ready': label = cast ? (easy ? (fl ? '찌 던지기' : '던지기') : (fl ? '찌 던지기 (길게 눌렀다 떼기)' : '캐스팅 (길게 눌렀다 떼기)')) : '채비 내리기'; if (both) subs.push(['cast', '캐스팅 (길게)']); if (!this.swimming && this.ctl.canSail()) subs.push(['sail', '🚤 포인트 이동']); if (sim.reupT > 0) { dis = true; label = '채비 묶는 중…'; } break;
      case 'charging': label = `힘 ${Math.round(sim.castPower * 100)}% — 손을 떼면 던져요`; cls += ' alt'; break;
      case 'flying': label = '날아가는 중…'; dis = true; break;
      case 'dropping': label = `멈춤 (클러치) · ${sim.rigDepth.toFixed(0)}m`; cls += ' alt'; subs.push(['reup', '회수']); break;
      case 'fishing': label = '챔질'; subs = easy ? [['reup', '회수']] : fl ? [['fshal', '찌밑 −1m'], ['fdeep', '찌밑 +1m'], ['reup', '회수']] : cast ? [['act', '트위치'], ['reup', '회수']] : [['drop', '더 내리기'], ['act', sim.gear.rig.act === 'jerk' ? '저킹' : '고패질'], ['reup', '회수']]; break;
      case 'biting': label = '챔질!'; if (this.ctl.assist() && sim.bite?.open) cls += ' pulse'; subs = [['reup', '회수']]; break;
      case 'fight': label = easy ? '릴을 감으세요 →' : sim.rodTarget > .5 ? '로드 숙이기' : '로드 세우기'; cls += ' alt'; if (easy) dis = true; break;
      case 'surface': {
        const nk = this.ctl.netKind(); label = easy ? '건져 올리기!' : nk === 'gaff' ? '갸프로 찍기' : '뜰채 랜딩'; cls += ' pulse';
        subs = easy ? [] : [['lift', '들어뽕']]; break;
      }
      case 'snag': label = '털기 (툭툭)'; subs = [['cut', '줄 끊기']]; break;
      case 'tangle': label = '엉킨 줄 푸는 중…'; dis = true; break;
      case 'moving': label = '포인트 이동 중…'; dis = true; break;
      case 'reup': label = `회수 중… 남은 줄 ${sim.lineOut.toFixed(0)}m`; dis = true; break;
      case 'landing': case 'landed': label = '랜딩!'; dis = true; break;
    }
    if (b.textContent !== label) b.textContent = label;
    if (b.className !== cls) b.className = cls; b.disabled = dis;
    const key = subs.map(s => s[0] + s[1]).join('|');
    if (key !== this.lastKey) { this.lastKey = key; this.sub.innerHTML = subs.map(([a, l]) => `<button data-a="${a}" class="${a === 'cut' || a === 'lift' ? 'hot' : ''}">${l}</button>`).join(''); }
  }
  simpleButtons(sim: FishingSim) {
    const b = this.bMain; let label = '', cls = 'big', dis = false; const cast = sim.isCastRig();
    switch (sim.phase) {
      case 'ready': label = this.swimming ? '헤엄치는 중 · 사다리로 올라가기' : sim.reupT > 0 ? '채비 준비 중…' : cast ? '위로 쓸어서 던지기' : '탭해서 채비 내리기'; dis = sim.reupT > 0 || this.swimming; break;
      case 'charging': case 'flying': label = '휘익~'; cls += ' wait'; break;
      case 'dropping': label = `탭하면 멈춤 · ${sim.rigDepth.toFixed(0)}m`; cls += ' hot'; break;
      case 'fishing': label = sim.approach ? '물고기가 다가와요…' : !cast && !sim.onBottom ? `대기 중 ${sim.rigDepth.toFixed(0)}m · 탭하면 더 내려요` : '입질 기다리는 중'; cls += ' wait'; break;
      case 'biting': label = '지금! 탭!'; cls += ' hot'; break;
      case 'fight': if (sim.boss && sim.boss.moveT > 0) { label = sim.boss.move === 'ink' ? '잠깐 기다려요…' : '손 떼요!'; cls += ' hot'; break; }
        label = this.fightCue === 'run' ? '버티는 중 · 손 떼기' : this.reelHeld && this.reelSpeed > 0 ? (this.reelSpeed > 1.2 ? '릴 감기 ⟳⟳' : '릴 감기 ⟳') : '릴 감기 · 꾹/돌리기'; cls += ' hold reelbtn'; break;
      case 'surface': label = '건져 올린다!'; cls += ' hot reelbtn'; break;
      case 'snag': label = '밑걸림! 탭해서 털기'; cls += ' alt'; break;
      case 'tangle': label = '엉킨 줄 푸는 중…'; dis = true; break;
      case 'moving': label = '포인트로 이동 중…'; dis = true; break;
      case 'reup': label = `채비 거두는 중… 남은 줄 ${sim.lineOut.toFixed(0)}m`; cls += ' wait'; break;
      default: label = '잡았다!'; dis = true; cls += ' gone';
    }
    if (b.textContent !== label) b.textContent = label;
    if (b.className !== cls) b.className = cls; b.disabled = dis;
    const subs: [string, string][] = sim.phase === 'snag' ? [['cut', '줄 끊기']] : sim.phase === 'ready' && !this.swimming && this.ctl.canSail() ? [['sail', '🚤 포인트 이동']] : [];
    const key = subs.map(s => s.join()).join('|');
    if (key !== this.lastKey) { this.lastKey = key; this.sub.innerHTML = subs.map(([a, l]) => `<button data-a="${a}" class="hot">${l}</button>`).join(''); }
  }
  line(text: string) { const el = $('sLine'); if (el.innerHTML !== text) el.innerHTML = text; }
  // 정체 공개 카드 (간단 모드)
  reveal(o: { name: string; img: string; len: number; rank: 0 | 1 | 2; isNew: boolean; combo: number; points: number; legal: boolean }, done: (keep: boolean) => void) {
    const el = $('reveal'); const rk = (o as any).badge || ['일반', '⭐ 대물', '🌟 전설'][o.rank];
    el.innerHTML = `<div class="rv r${o.rank}"><span class="rk">${rk}</span>
      <div class="img sil">${o.img}</div>
      <div class="nm hide">${o.name}</div>${o.len ? `<div class="ln hide">${o.len}<small>cm</small></div>` : ''}
      <div class="tags hide">${o.isNew ? `<span class="new">${(o as any).newLbl || '📖 도감 신규!'}</span>` : ''}${o.combo > 1 ? `<span class="cb">🔥 콤보 x${o.combo}</span>` : ''}<span class="pt">+${o.points}점</span></div>
      ${(o as any).basis ? `<div class="basis">${(o as any).basis}</div>` : ''}
      <div class="ch">${(o as any).only ? `<button data-k="0" class="rel wide">${(o as any).only}</button>` : o.legal ? '<button data-k="0" class="rel">💙 놓아주기</button><button data-k="1" class="keep">🧊 가져가기</button><p class="kdesc">🧊 가져가기 = 돈 ₩' + ((o as any).reward || 0).toLocaleString('ko-KR') + ' + 경험치 · 💙 놓아주기 = 경험치 ×1.3 + 10점</p>' + ((o as any).rbasis ? '<p class="kdesc rb">' + (o as any).rbasis + '</p>' : '') : '<button data-k="0" class="rel wide">💙 아직 어려요, 놓아주기</button><p class="kdesc rb">금지체장 ' + ((o as any).limit || '') + 'cm 이하라 가져갈 수 없어요 → 수익 ₩0 (놓아주면 경험치 ×1.3)</p>'}</div></div>`;
    el.querySelector('.ch')?.insertAdjacentHTML('beforeend', '<button data-sh="1" class="shr">📣 자랑하기</button>');
    el.className = 'on';
    let closed = false; const close = (keep: boolean) => { if (closed) return; closed = true; el.className = ''; el.innerHTML = ''; done(keep); };
    setTimeout(() => { el.querySelector('.img')?.classList.remove('sil'); el.querySelectorAll('.hide').forEach(x => x.classList.replace('hide', 'show')); sfx.coin(); }, 650);
    setTimeout(() => { el.querySelectorAll('.ch button').forEach(b => b.addEventListener('click', ev => { ev.stopPropagation(); sfx.click(); if ((b as HTMLElement).dataset.sh) { const bt = b as HTMLElement; const cd = (o as any).card; const txt = `바다 손맛에서 ${o.len ? o.len + 'cm ' : ''}${o.name} 낚았어요! 🎣`;
          if (cd) { if (bt.dataset.busy) return; bt.dataset.busy = '1'; const old = bt.textContent; bt.textContent = '카드 만드는 중…';
            let src = ''; try { src = cd.big(); } catch { src = (/src="([^"]+)"/.exec(o.img) || [])[1] || ''; }
            shareCatchCard({ imgSrc: src, name: cd.name, len: o.len, place: cd.place, date: cd.date, rank: o.rank, isNew: o.isNew }, txt).then(r => { bt.dataset.busy = ''; bt.textContent = r === 'saved' ? '카드 저장됐어요!' : r === 'fail' ? '다시 눌러 주세요' : old; });
          } else { const url = location.origin; if (navigator.share) navigator.share({ title: '바다 손맛', text: txt, url }).catch(() => { }); else { try { navigator.clipboard?.writeText(`${txt} ${url}`).catch(() => { }); } catch { /* 무시 */ } bt.textContent = '복사됐어요!'; } }
          return; } close((b as HTMLElement).dataset.k === '1'); })); }, 600);
  }
  renderSpd() {
    const st = this.ctl.speed() as any;
    const row = (k: string, t: string, o: [number | string, string][]) => `<div class="sp-r"><span>${t}</span><div class="seg">${o.map(([v, l]) => `<button class="${st[k] === v ? 'on' : ''}" data-k="${k}" data-v="${v}">${l}</button>`).join('')}</div></div>`;
    (document.getElementById('spdPop') as HTMLElement).innerHTML = `<div class="sp-h"><b>⚡ 내 손맛 맞추기</b><button data-close="1" aria-label="닫기">✕</button></div>
      ${row('reelSpeed', '릴 감기', [[0.7, '천천히'], [1, '보통'], [1.4, '빠르게'], [1.8, '아주 빠르게']])}
      ${row('sinkSpeed', '채비 하강', [[0.6, '천천히'], [1, '보통'], [1.6, '빠르게'], [2.2, '아주 빠르게']])}
      ${row('stopAt', '멈추는 곳', [['bottom', '바닥까지'], ['mid', '중간 수심']])}
      <p>바로 적용돼요 · 내려가는 중 화면을 톡 누르면 그 자리에서 멈춰요</p>`;
  }
  // 첫 고기 잡을 때까지 손가락으로 어디를 누를지 보여 줌
  hand(sim: FishingSim) {
    const h = document.getElementById('tutHand') as HTMLElement; if (!h) return;
    if (this.tutStep < 0 || !this.simple) { h.hidden = true; return; }
    const ph = sim.phase; let mode = '', target: HTMLElement | null = this.bMain;
    if (ph === 'ready') mode = sim.isCastRig() ? 'swipe' : 'tap';
    else if (ph === 'dropping') mode = 'tap-soft';
    else if (ph === 'biting' || (ph === 'fishing' && sim.approach)) mode = 'tap';
    else if (ph === 'fight') { const r = document.getElementById('reelPad'); if (r && r.offsetParent) { target = r; mode = 'circle'; } else mode = 'hold'; }
    if (!mode || !target) { h.hidden = true; return; }
    const rc = target.getBoundingClientRect(); const pr = this.el.getBoundingClientRect();
    h.style.left = (rc.left - pr.left + rc.width * (mode === 'circle' ? .5 : .84)) + 'px'; h.style.top = (rc.top - pr.top + rc.height * .55) + 'px';
    if (h.dataset.m !== mode) { h.dataset.m = mode; h.className = 'th-' + mode; }
    h.hidden = false;
  }
  waitChip(sim: FishingSim) {
    if (!this.simple) return;
    if (!this.chipEl) { this.chipEl = document.createElement('div'); this.chipEl.className = 'waitchip'; this.el.appendChild(this.chipEl); }
    const on = sim.phase === 'fishing' && !sim.approach; const t = sim.jigT > 0 ? '✨ 고패질 효과! 입질이 빨라져요' : '🎣 조이스틱을 아무 방향으로 움직여 보세요 · 입질 ↑';
    this.chipEl.style.display = on ? '' : 'none'; if (on && this.chipEl.textContent !== t) { this.chipEl.textContent = t; this.chipEl.classList.toggle('hot', sim.jigT > 0); }
  }
  chipEl: HTMLElement | null = null; dirEl: HTMLElement | null = null;
  /* v79: 파이팅 중 안내는 이 한 줄만 쓴다(감기/버티기 모순 금지). 방향은 화면 기준(오른쪽=카메라 오른쪽) */
  fightInstr(sim: FishingSim, pct: number): string {
    if (pct > 86) return '⚠ 손 떼세요! 줄이 끊어져요';
    if (pct > 65) return '조심! 감기를 멈추고 줄을 풀어 주세요';
    const f = sim.fishSide;
    if (this.fightCue === 'run') return '🐟 치고 나가요 · 손 떼고 버티기' + (f > .3 ? ' · 로드는 왼쪽으로' : f < -.3 ? ' · 로드는 오른쪽으로' : '');
    if (this.fightCue === 'rest') return '지금! 릴 패드를 돌려 감기';
    if (pct < 22) return '줄이 느슨해요 · 더 감기';
    return '✔ 초록 구간 유지 · 계속 감기';
  }
  // 파이팅 중: 물고기가 가는 방향과 당길 방향(반대쪽)을 한 줄로 안내
  dirChip(sim: FishingSim) {
    if (!this.dirEl) { this.dirEl = document.createElement('div'); this.dirEl.className = 'dirchip'; this.el.appendChild(this.dirEl); }
    const on = false; /* 방향 안내는 게이지 라벨 한 줄로 합침 */
    this.dirEl.style.display = on ? '' : 'none'; if (!on) return;
    const f = sim.fishSide; let t: string, good = false;
    if (sim.sideGood > 0) { t = '👍 좋아요! 그대로 감기'; good = true; }
    else if (f > .3) t = '🐟 오른쪽 도망 → 로드 ⬅ 왼쪽';
    else if (f < -.3) t = '🐟 왼쪽 도망 → 로드 오른쪽 ➡';
    else t = '🐟 정면 버티기 · 계속 감기';
    if (this.dirEl.textContent !== t) this.dirEl.textContent = t; this.dirEl.classList.toggle('good', good);
  }
  tutorial(sim: FishingSim) {
    this.waitChip(sim); this.dirChip(sim);
    this.hand(sim);
    if (this.tutStep < 0) { if (this.tutEl) this.tutEl.style.display = 'none'; return; }
    const steps: Record<string, string> = {
      ready: sim.isCastRig() ? '① 가운데 버튼을 <b>길게 눌렀다 떼면</b> 캐스팅! 오래 누를수록 멀리 날아가요.' : '① <b>채비 내리기</b>를 누르세요. 봉돌이 바닥에 닿으면 "툭" 하고 멈춰요.',
      dropping: '줄이 풀리는 중… 중층 고기를 노린다면 원하는 수심에서 <b>멈춤</b>을 누르세요.',
      fishing: '② 왼쪽 <b>로드 패드</b>를 위로 쓸어 고패질하며 입질을 기다리세요. 초릿대가 "툭툭" 떨리면 집중!',
      biting: '입질! 끌고 들어가는 순간 로드 패드를 <b>빠르게 위로 툭</b> — 챔질!',
      fight: '③ 오른쪽 <b>릴 패드</b>를 눌러 감으세요. 장력이 빨개지면 감기를 멈추고, 드랙 −/+ 로 조절!',
      surface: '④ 수면에 떴어요! <b>뜰채</b>로 뜨거나 작은 고기는 <b>들어뽕</b>!',
    };
    if (this.simple) {
      const T = (n: number, name: string, body: string) => `<span class="tstep"><i class="${n >= 1 ? 'on' : ''}"></i><i class="${n >= 2 ? 'on' : ''}"></i><i class="${n >= 3 ? 'on' : ''}"></i><i class="${n >= 4 ? 'on' : ''}"></i><em>${n}/4 ${name}</em></span>${body}`;
      Object.assign(steps, {
        ready: T(1, '던지기', sim.isCastRig() ? '⬆ 버튼을 <b>위로 쓸어</b> 던져요' : '버튼을 <b>탭</b>해서 내려요'),
        dropping: T(1, '던지기', '🪝 바늘이 내려가는 중…'),
        fishing: T(2, '기다리기', sim.approach ? '👀 온다! <b>!!</b> 뜨면 탭' : sim.isFloat() ? '🎈 찌를 지켜보세요' : '🎣 입질을 기다려요 · 로드를 살살 들썩여 보세요'),
        biting: T(3, '챔질', '<b>지금 탭!</b> 놓치면 도망가요'),
        fight: T(4, '릴링', '🔄 <b>릴 돌리기</b> · 게이지를 <b>초록</b>으로 · 물고기가 가는 <b>반대쪽</b>으로 당기기'),
        surface: T(4, '릴링', '거의 다 왔어요! 뜰채로 떠요'),
      });
    }
    // 다섯 마리 넘게 잡아 본 사람에겐 안내 말풍선을 꼭 필요한 순간(입질)만
    const t = this.simple && (sim.phase === 'fight' || (this.vet && sim.phase !== 'biting')) ? '' : steps[sim.phase];
    if (!this.tutEl) { this.tutEl = document.createElement('div'); this.tutEl.className = 'tut'; this.el.appendChild(this.tutEl); }
    if (t) { this.tutEl.style.display = ''; if (this.tutEl.innerHTML !== t) this.tutEl.innerHTML = t; } else this.tutEl.style.display = 'none';
  }
  endTutorial() { this.tutStep = -1; this.tutEl?.remove(); this.tutEl = null; const h = document.getElementById('tutHand'); if (h) h.hidden = true; }

  // 어군탐지기
  drawSonar(dt: number, sim: FishingSim, env: Env) {
    if (this.uwOn) { this.uw.draw(dt, sim, env); return; }
    return; // 어군탐지기는 없앰
    this.sonarT -= dt; if (this.sonarT > 0) return; this.sonarT = .09;
    const c = this.sctx, W = 150, H = 190; const scroll = 2;
    c.drawImage(this.sonar, scroll, 0, W - scroll, H, 0, 0, W - scroll, H);
    const maxD = Math.max(12, sim.spotDepth * 1.2 + 4); const y = (d: number) => 14 + d / maxD * (H - 20);
    const x0 = W - scroll;
    const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#06244e'); gr.addColorStop(1, '#030c22');
    c.fillStyle = gr; c.fillRect(x0, 0, scroll, H);
    // 수면 잡음
    c.fillStyle = 'rgba(120,180,255,.5)'; c.fillRect(x0, 14, scroll, 2 + Math.random() * 3);
    // 어군
    const acts = activeSpecies({ ...env, lightBoost: sim.gear.lightBoost }).slice(0, 6);
    for (const { s, a } of acts) {
      if (Math.random() > a * .35) continue;
      let d: number;
      if (s.zone === 'bottom') d = sim.bottom - .5 - Math.random() * 3;
      else if (s.zone === 'surface') d = 1 + Math.random() * 6;
      else d = (sim.schoolDepth[s.id] ?? sim.bottom * .5) + (Math.random() - .5) * 10;
      const big = s.len[2] > 50 ? 1 : 0;
      c.fillStyle = big ? 'rgba(255,70,50,.95)' : 'rgba(255,220,70,.9)';
      c.fillRect(x0, y(Math.max(1, Math.min(sim.bottom - .3, d))) - 1, scroll, 2 + big);
    }
    // 바닥
    const by = y(sim.bottom);
    const bg = c.createLinearGradient(0, by, 0, by + 20); bg.addColorStop(0, '#ff4b2b'); bg.addColorStop(.25, '#ffcc33'); bg.addColorStop(1, env.loc.rocky > .6 ? '#6b2a12' : '#3a2410');
    c.fillStyle = bg; c.fillRect(x0, by, scroll, H - by);
    // 내 채비
    if (sim.phase !== 'ready' && sim.phase !== 'moving') {
      c.fillStyle = sim.phase === 'fight' || sim.phase === 'surface' ? '#ff5cf0' : '#7dff9a';
      const d = sim.phase === 'fight' || sim.phase === 'surface' ? -(sim.fish[0]?.pos.y || 0) : sim.rigDepth;
      c.fillRect(x0, y(d) - 1.5, scroll, 3);
    }
    // 눈금
    c.fillStyle = 'rgba(4,12,30,.75)'; c.fillRect(0, 0, 56, 13);
    c.fillStyle = '#cfe9ff'; c.font = 'bold 11px sans-serif'; c.fillText(`${sim.bottom.toFixed(1)}m`, 3, 10);
    c.fillStyle = 'rgba(255,255,255,.35)'; c.font = '9px sans-serif';
    for (let k = 1; k <= 3; k++) { const d = maxD * k / 4; c.fillText(`${Math.round(d)}`, 2, y(d) + 3); }
  }

  // 어획 카드
  showCatch(list: { sp: Species; len: number; w: number; legal: boolean; isNew: boolean; isRec: boolean; trophy: boolean; reward: number }[], coolerFull: boolean, onKeep: () => void, onRelease: () => void) {
    const sh = $('sheet'); const one = list.length === 1; const f = list[0];
    const allIll = list.every(x => !x.legal); const anyKeep = list.some(x => x.legal);
    const total = list.filter(x => x.legal).reduce((a, x) => a + x.reward, 0);
    const lenTxt = (x: typeof f) => x.sp.id === 'galchi' ? `${x.len}<small>cm</small>` : `${x.len}`;
    sh.innerHTML = `<div class="res">
      <div class="row" style="justify-content:space-between;align-items:flex-start"><div><div class="nm">${f.sp.name}${one ? '' : ` ×${list.length}`}</div><div class="al">${f.sp.alias} · ${f.sp.sci}</div></div>
      <div>${f.isNew ? '<span class="badge new">도감 신규!</span>' : ''}${list.some(x => x.isRec) ? '<span class="badge rec">개인 기록!</span>' : ''}${list.some(x => x.trophy) ? '<span class="badge tr">대물</span>' : ''}</div></div>
      ${one ? `<div class="stats"><div><b>${f.len}</b><small>${f.sp.lenLabel} cm</small></div><div><b>${f.w < 1 ? Math.round(f.w * 1000) + '<small>g</small>' : f.w.toFixed(2)}</b><small>${f.w < 1 ? '무게' : '무게 kg'}</small></div><div><b>${f.sp.id === 'galchi' ? galchiJi(f.len).toFixed(1) + '지' : (f.legal ? (f.reward / 1000).toFixed(1) + 'k' : '-')}</b><small>${f.sp.id === 'galchi' ? '손가락 폭' : '보상(원)'}</small></div></div>`
        : `<table class="rec" style="margin:10px 0">${list.map(x => `<tr><td>${x.sp.name}</td><td>${x.len}cm${x.sp.id === 'galchi' ? ` (${galchiJi(x.len).toFixed(1)}지)` : ''}</td><td>${x.w.toFixed(2)}kg</td><td>${x.legal ? '' : '<span class="badge ill">금지체장</span>'}</td></tr>`).join('')}</table>`}
      ${allIll ? `<div class="warnbox w">포획금지체장(${f.sp.legalNote || f.sp.legal + 'cm 이하'})이에요. 어린 고기는 바다로 돌려보내야 해요.</div>` : list.some(x => !x.legal) ? '<div class="warnbox w">금지체장 고기는 자동으로 방생됩니다.</div>' : ''}
      ${coolerFull && anyKeep ? '<div class="warnbox w">쿨러가 가득 찼어요! 큰 쿨러를 사거나 방생하세요.</div>' : ''}
      <div class="row" style="margin-top:8px"><button class="btn" style="flex:1" id="rKeep" ${allIll || coolerFull ? 'disabled' : ''}>쿨러에 담기${total ? ` (+${total.toLocaleString('ko-KR')}원)` : ''}</button><button class="btn g" style="flex:1" id="rRel">방생하기</button></div>
    </div>`;
    sh.className = 'on';
    $('rKeep').onclick = () => { sfx.click(); sh.className = ''; onKeep(); };
    $('rRel').onclick = () => { sfx.click(); sh.className = ''; onRelease(); };
  }
}
