// 물속 카메라 — 어탐 + 내 바늘 위치 + 다가오는 물고기를 한 화면에
import { FishingSim } from '../sim/fishing';
import { Env, activeSpecies } from '../core/conditions';
import { Species, SPECIES } from '../data/species';

interface Agent { sp: Species; x: number; d: number; vx: number; size: number; dir: number; t: number; role: 'amb' | 'app' | 'hook'; fade: number; td: number; }

export class Underwater {
  c: HTMLCanvasElement; x: CanvasRenderingContext2D; W = 150; H = 130; hookLbl: { d: number; x: number; y: number } | null = null; zoom = 1; zc = { x: 75, y: 65 }; dpr = 2;
  agents: Agent[] = []; spawnT = 0; t = 0; bubbles: { x: number; y: number; r: number; v: number }[] = [];
  drawT = 0; lastCnt = 0; swing = 0; dayF = 1; botD = 10;
  /* 해저 장식 스프라이트(CC0 3D 모델을 작은 그림으로 구운 것) */
  spr: Record<string, HTMLImageElement> = {};
  // 밑밥: 수면에서 퍼지며 천천히 가라앉는 크릴 알갱이 + 번지는 구름
  chum: { x: number; y: number; vx: number; vy: number; r: number; a: number; t: number; c: string }[] = []; chumHaze: { x: number; y: number; t: number; c: string }[] = []; chumSeen = 0;
  constructor(c: HTMLCanvasElement) {
    this.c = c; this.x = c.getContext('2d')!;
    this.dpr = Math.min(2, window.devicePixelRatio || 1) * 1.9; // 크게 볼 때도 선명하게
    c.width = this.W * this.dpr; c.height = this.H * this.dpr;
    for (const n of ['clam', 'coral1', 'coral2', 'kelp', 'scallop', 'starfish', 'urchin']) { const im = new Image(); im.src = `./models/x/spr/${n}.png`; this.spr[n] = im; }
  }
  // 루어 계열(캐스팅·지깅·에기·타이라바…): 줄이 로드 끝(왼쪽)에서 비스듬히 내려오고, 바늘이 사용자 쪽으로 다가온다
  isLureRig(sim: FishingSim) { const r = sim.gear.rig; return r.tech !== 'float' && !(r.tech === 'vertical' && r.cat === 'natural'); }
  castMode(sim: FishingSim) { return !sim.isFloat() && (sim.isCastRig() || (sim.gear.rig.tech === 'both' && sim.rigH > 3 && sim.castDist > 0)); }
  lure(sim: FishingSim) { return this.castMode(sim) || this.isLureRig(sim); }
  rgba(hex: string, a: number) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a.toFixed(3)})`; }
  hxOf(sim: FishingSim) {
    if (this.castMode(sim)) { const k = Math.max(0, Math.min(1, sim.rigH / Math.max(10, sim.castDist || sim.rigH))); return 22 + k * (this.W - 50); }
    if (this.isLureRig(sim)) return this.W * .5 + 14 + this.swing; // 지깅·타이라바: 오른쪽으로 흘러갔다가 고패질·감기에 맞춰 사용자 쪽으로 끌려온다
    return this.W * .5;
  }
  // 고패질(저킹) 뒤 사용자 쪽으로 쓱 끌려오고, 멈추면 다시 흘러간다 / 감는 동안엔 꾸준히 다가온다
  updateSwing(dt: number, sim: FishingSim) {
    if (!this.isLureRig(sim) || this.castMode(sim) || !['fishing', 'dropping', 'reup', 'biting'].includes(sim.phase)) { this.swing += (0 - this.swing) * Math.min(1, dt * 3); return; }
    const since = sim.t - sim.lastAction; const pulse = since >= 0 && since < 1.6 ? Math.sin(Math.min(1, since / 1.6) * Math.PI) * Math.exp(-since * .35) : 0;
    const reeling = sim.t - sim.lastReel < .35 ? 1 : 0;
    const tgt = 8 - 34 * pulse - 12 * reeling + Math.sin(this.t * 1.1) * 2.2;
    this.swing += (tgt - this.swing) * Math.min(1, dt * 5);
  }
  baitShape(c: CanvasRenderingContext2D, cat: string, col: string, x: number, y: number, jig: number) {
    c.save(); c.translate(x, y); c.rotate(jig > .05 ? Math.sin(this.t * 30) * .25 : Math.sin(this.t * 2) * .06); c.lineJoin = 'round';
    c.fillStyle = col; c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = .8;
    if (cat === 'natural') { c.beginPath(); c.moveTo(-4, -3); c.quadraticCurveTo(-7, 4, 0, 9); c.quadraticCurveTo(6, 5, 3, -3); c.closePath(); c.fill(); c.stroke(); c.strokeStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.moveTo(-3, 0); c.lineTo(3, 0); c.moveTo(-3, 3); c.lineTo(3, 3); c.stroke(); }
    else if (cat === 'soft') { c.beginPath(); c.ellipse(0, 3, 3, 4, 0, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.moveTo(-2, 6); c.lineTo(0, 15 + Math.sin(this.t * 14) * 2); c.lineTo(2, 6); c.fill(); }
    else if (cat === 'jig' || cat === 'plug') { c.beginPath(); c.ellipse(0, 4, 3.4, 8.5, 0, 0, 7); c.fill(); c.stroke(); c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(-1, -1, 1.3, 11); }
    else { c.beginPath(); c.ellipse(0, 3, 4.6, 6, 0, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.arc(-1.8, 1.4, 1.5, 0, 7); c.arc(1.8, 1.4, 1.5, 0, 7); c.fill(); c.strokeStyle = col; c.lineWidth = 1.6; c.beginPath(); for (let i = -2; i <= 2; i++) { c.moveTo(i * 1.5, 8); c.lineTo(i * 1.8 + Math.sin(this.t * 8 + i) * 1.4, 15); } c.stroke(); }
    c.restore();
  }
  maxD(sim: FishingSim) { return Math.max(8, sim.bottom + 1.2); }
  y(d: number, sim: FishingSim) { return 14 + Math.max(0, d) / this.maxD(sim) * (this.H - 30); }
  hookDepth(sim: FishingSim): number | null {
    const ph = sim.phase;
    if (ph === 'fight' || ph === 'surface') return Math.max(0, -(sim.fish[0]?.pos.y || 0));
    if (['dropping', 'fishing', 'biting', 'snag'].includes(ph)) return sim.rigDepth;
    if (ph === 'reup' && sim.lineOut > .5) return Math.min(sim.rigDepth, sim.lineOut);
    return null;
  }
  spawn(sim: FishingSim, env: Env, sp?: Species) {
    let s = sp;
    if (!s) {
      const acts = activeSpecies({ ...env, lightBoost: sim.lampOn ? sim.lampBoost : 1 }).filter(a => a.s.rigs && a.a > 0).slice(0, 6);
      if (!acts.length) return;
      const tot = acts.reduce((a, b) => a + b.a, 0); let r = Math.random() * tot;
      for (const a of acts) { r -= a.a; if (r <= 0) { s = a.s; break; } }
      s = s || acts[0].s;
    }
    let d: number;
    if (s.zone === 'bottom') d = sim.bottom - .3 - Math.random() * 2.2;
    else if (s.zone === 'surface') d = 1 + Math.random() * 4;
    else d = (sim.schoolDepth[s.id] ?? sim.bottom * .5) + (Math.random() - .5) * 5;
    d = Math.max(.8, Math.min(sim.bottom - .25, d));
    const dir = Math.random() < .5 ? 1 : -1;
    const size = Math.max(16, Math.min(44, s.len[2] * .7));
    this.agents.push({ sp: s, x: dir > 0 ? -size : this.W + size, d, vx: dir * (10 + Math.random() * 14), size, dir, t: Math.random() * 10, role: 'amb', fade: 0, td: d });
  }
  update(dt: number, sim: FishingSim, env: Env) {
    if (sim.chumN !== this.chumSeen) {
      const n = sim.chumN - this.chumSeen; this.chumSeen = sim.chumN;
      if (n > 0 && n < 5) { const col = ({ krill: '#ff8a55', bread: '#f2e4bf', sardine: '#c9d6e3', worm: '#b0605a' } as any)[sim.chumKind] || '#ff8a55';
        const cx = this.hxOf(sim) + (Math.random() - .5) * 20;
        for (let i = 0; i < 110; i++) { const a = Math.random() * Math.PI * 2, sp = Math.random() * 16;
          this.chum.push({ x: cx + (Math.random() - .5) * 8, y: 13 + Math.random() * 3, vx: Math.cos(a) * sp, vy: 2 + Math.random() * 9 + Math.abs(Math.sin(a)) * 4, r: .5 + Math.random() * 1.2, a: .9, t: 0, c: col }); }
        this.chumHaze.push({ x: cx, y: 16, t: 0, c: col }); }
    }
    for (const p of this.chum) { p.t += dt; p.vx *= Math.pow(.55, dt); p.vy = p.vy * Math.pow(.7, dt) + 1.2 * dt; p.x += (p.vx + Math.sin(this.t * 1.3 + p.r * 9) * 1.5 + .8) * dt; p.y += p.vy * dt; p.a = Math.max(0, .9 * (1 - p.t / 30)); }
    this.chum = this.chum.filter(p => p.a > .02 && p.y < this.H + 4);
    for (const h of this.chumHaze) { h.t += dt; h.y += dt * 2.2; h.x += dt * .8; }
    this.chumHaze = this.chumHaze.filter(h => h.t < 30);
    this.t += dt; this.updateSwing(dt, sim);
    const hd = this.hookDepth(sim); const hx = this.hxOf(sim);
    // 주변 물고기 유지
    this.spawnT -= dt;
    if (!this.agents.length) for (let i = 0; i < 3; i++) { this.spawn(sim, env); const a = this.agents[i]; if (a) { a.x = 25 + i * 45 + Math.random() * 20; a.fade = 1; } } // 처음부터 화면 안에 그림자가 보이게
    const amb = this.agents.filter(a => a.role === 'amb').length;
    if (this.spawnT <= 0 && amb < 5) { this.spawnT = .9 + Math.random() * 1.5; this.spawn(sim, env); }
    // 다가오는 물고기 / 입질 / 파이팅
    const ap = sim.approach; const fighting = sim.phase === 'fight' || sim.phase === 'surface';
    const want = ap ? ap.sp : sim.phase === 'biting' && sim.bite ? sim.bite.sp : fighting && sim.fish[0] ? (sim.fish[0] as any).sp as Species : null;
    let star = this.agents.find(a => a.role !== 'amb');
    if (want && hd !== null) {
      if (!star || star.sp.id !== want.id) {
        if (star) star.role = 'amb';
        star = this.agents.find(a => a.role === 'amb' && a.sp.id === want.id);
        if (!star) { this.spawn(sim, env, want); star = this.agents[this.agents.length - 1]; star.d = hd + (Math.random() - .5) * 3; }
        star.role = 'app';
      }
      if (sim.phase === 'biting' || fighting) star.role = 'hook';
    } else if (star) { star.role = 'amb'; star.vx = (star.x < this.W / 2 ? -1 : 1) * 30; star.dir = Math.sign(star.vx); }
    for (const a of this.agents) {
      a.t += dt; a.fade = Math.min(1, a.fade + dt * 2);
      if (a.role === 'amb') {
        // 파이팅 중엔 주변 고기가 흩어진다
        if (fighting && hd !== null && Math.abs(this.y(a.d, sim) - this.y(hd, sim)) < 40 && Math.abs(a.x - hx) < 50) { a.vx = (a.x < hx ? -1 : 1) * 45; a.dir = Math.sign(a.vx); }
        a.x += a.vx * dt; a.d += Math.sin(a.t * 1.3) * .15 * dt;
      } else if (a.role === 'app' && hd !== null) {
        // 바늘 쪽으로 슬금슬금 → 가까우면 툭툭 건드림
        const side = a.x < hx ? -1 : 1; const k = ap ? Math.min(1, ap.t / ap.dur) : 1;
        const tx = Math.max(a.size * .6, Math.min(this.W - a.size * .6, hx + side * (a.size * .55 + 4 + (1 - k) * 30))); const near = k > .6;
        const peck = near ? Math.max(0, Math.sin(a.t * 9)) * 5 : 0;
        a.x += (tx - side * peck - a.x) * Math.min(1, dt * 2.2); a.d += (hd - a.d) * Math.min(1, dt * 2.2);
        a.dir = side > 0 ? -1 : 1;
      } else if (a.role === 'hook' && hd !== null) {
        const side = a.dir > 0 ? -1 : 1; const open = sim.bite?.open;
        if (fighting) {
          if (Math.random() < dt * 1.5) a.dir *= -1;
          a.x += (hx + Math.sin(a.t * 7) * 10 - a.x) * Math.min(1, dt * 8); a.d = hd + Math.sin(a.t * 11) * .15;
        } else {
          const jerk = open ? Math.sin(a.t * 18) * 3 : Math.sin(a.t * 6) * 1.5;
          a.x += (hx + side * (a.size * .45) + jerk - a.x) * Math.min(1, dt * 6); a.d += (hd - a.d) * Math.min(1, dt * 6);
        }
      }
    }
    this.agents = this.agents.filter(a => a.role !== 'amb' || (a.x > -60 && a.x < this.W + 60));
    if (this.agents.length > 9) this.agents.splice(0, this.agents.length - 9);
    // 공기방울
    if (Math.random() < dt * 2.5) this.bubbles.push({ x: Math.random() * this.W, y: this.H - 14, r: .8 + Math.random() * 1.8, v: 10 + Math.random() * 14 });
    if (fighting && hd !== null && Math.random() < dt * 12) this.bubbles.push({ x: hx + (Math.random() - .5) * 16, y: this.y(hd, sim), r: 1 + Math.random() * 2, v: 25 + Math.random() * 20 });
    for (const b of this.bubbles) { b.y -= b.v * dt; b.x += Math.sin(b.y * .1) * .2; }
    this.bubbles = this.bubbles.filter(b => b.y > 12);
  }
  draw(dt: number, sim: FishingSim, env: Env) {
    this.update(dt, sim, env);
    this.drawT -= dt; if (this.drawT > 0) return; this.drawT = 1 / 30;
    const c = this.x, W = this.W, H = this.H; c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const h = env.hour % 24; const day = h > 6 && h < 18.5 ? Math.min(1, Math.min(h - 6, 18.5 - h) / 1.2) : 0;
    const lamp = sim.lampOn && day < .5 ? 1 - day : 0; this.dayF = day; this.botD = this.maxD(sim);
    // 물
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, day > .3 ? '#2f8fc4' : '#0d2c4d'); g.addColorStop(.55, day > .3 ? '#0f4f7d' : '#06182e'); g.addColorStop(1, '#041021');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // 빛 내림 / 집어등
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const x0 = (i * 41 + this.t * 6) % (W + 40) - 20; c.fillStyle = `rgba(160,220,255,${.05 * day})`;
      c.beginPath(); c.moveTo(x0, 12); c.lineTo(x0 + 14, 12); c.lineTo(x0 + 40, H); c.lineTo(x0 + 18, H); c.fill();
    }
    if (lamp > 0) { const rg = c.createRadialGradient(W * .5, 10, 2, W * .5, 10, H * .8); rg.addColorStop(0, `rgba(150,255,190,${.35 * lamp})`); rg.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = rg; c.fillRect(0, 0, W, H); }
    c.restore();
    // 수면
    c.fillStyle = 'rgba(200,235,255,.55)'; c.beginPath(); c.moveTo(0, 12);
    for (let x = 0; x <= W; x += 6) c.lineTo(x, 12 + Math.sin(x * .15 + this.t * 2.2) * 1.4);
    c.lineTo(W, 0); c.lineTo(0, 0); c.fill();
    // 바닥
    const by = this.y(sim.bottom, sim); const rocky = env.loc.rocky > .55;
    c.fillStyle = rocky ? '#3b2a20' : '#6b5a3c'; c.beginPath(); c.moveTo(0, H);
    for (let x = 0; x <= W; x += 6) c.lineTo(x, by + Math.sin(x * .11 + 1.3) * 2.5 + (rocky ? Math.abs(Math.sin(x * .07)) * -5 : 0));
    c.lineTo(W, H); c.fill();
    if (rocky) { c.fillStyle = '#2a1e18'; for (let i = 0; i < 5; i++) { const rx = (i * 31 + 9) % W; c.beginPath(); c.ellipse(rx, by + 2, 9, 5, 0, Math.PI, 0); c.fill(); } }
    /* 바닥 장식: 포인트마다 같은 자리에 같은 것이 놓인다(바위 바닥엔 성게·불가사리·켈프, 모래엔 조개·불가사리, 따뜻한 바다엔 산호) */
    { const idn = env.loc.id; let hs = 0; for (let i = 0; i < idn.length; i++) hs = (hs * 31 + idn.charCodeAt(i)) >>> 0; const rnd = () => { hs = (hs * 1664525 + 1013904223) >>> 0; return hs / 4294967296; };
      const warm = env.loc.sea === 'south' || env.loc.sea === 'jeju' || env.loc.sea === 'far';
      const kinds: string[] = rocky ? ['urchin', 'starfish', 'kelp', 'urchin', 'kelp'] : warm ? ['scallop', 'coral2', 'clam', 'starfish', 'coral1'] : ['scallop', 'clam', 'starfish', 'scallop'];
      const deepSea = sim.bottom >= 40, reefy = env.loc.id === 'reef'; /* 암초는 산호·켈프를 빽빽하게, 깊은 바다는 듬성하게 */
      if (reefy) kinds.splice(0, kinds.length, 'coral1', 'kelp', 'coral2', 'urchin', 'coral1', 'starfish', 'coral2'); else if (deepSea) kinds.splice(0, kinds.length, 'scallop', 'starfish', 'clam');
      const n = reefy ? kinds.length : deepSea ? 3 : Math.min(kinds.length, 4 + (rnd() * 2 | 0)); c.globalAlpha = .92;
      for (let i = 0; i < n; i++) { const k = kinds[i % kinds.length], im = this.spr[k]; const sx = 10 + (i + rnd() * .8) * ((W - 20) / n);
        if (im && im.complete && im.naturalWidth) { const w = k === 'kelp' ? 9 : k === 'coral2' ? 15 : 13 + rnd() * 4; const h = w * im.naturalHeight / im.naturalWidth; const sink = k === 'coral2' || k === 'urchin' ? h * .28 : h * .12;
          c.drawImage(im, sx - w / 2, by + 2 + Math.sin(sx * .11 + 1.3) * 2.5 - h + sink, w, h); } }
      c.globalAlpha = 1; }
    c.strokeStyle = 'rgba(70,140,70,.8)'; c.lineWidth = 1.6;
    for (let i = 0; i < 6; i++) { const sx = (i * 23 + 7) % W; c.beginPath(); c.moveTo(sx, by + 2); c.quadraticCurveTo(sx + Math.sin(this.t * 1.5 + i) * 5, by - 9, sx + Math.sin(this.t * 1.2 + i) * 4, by - 16); c.stroke(); }
    // 수심 눈금
    c.fillStyle = 'rgba(220,240,255,.55)'; c.font = '9px sans-serif'; const md = this.maxD(sim);
    for (let k = 1; k <= 3; k++) { const d = Math.round(md * k / 4); c.fillRect(0, this.y(d, sim), 4, 1); c.fillText(`${d}m`, 5, this.y(d, sim) + 3); }
    // 물고기
    let hd = this.hookDepth(sim); const hx = this.hxOf(sim); this.hookLbl = null;
    // 고패질·트위치: 로드를 툭 칠 때마다 바늘이 위로 튀었다가 가라앉음
    const since = sim.t - sim.lastAction; let jig = 0; if (hd !== null && ['fishing', 'dropping'].includes(sim.phase) && since >= 0 && since < 1.1) { jig = Math.sin(Math.min(1, since / 1.1) * Math.PI) * (sim.isCastRig() ? 2.4 : 1.8) * Math.exp(-since * .6); hd = Math.max(0, hd - jig); }
    // 다가오면 바늘 쪽으로 확대
    const zt = hd !== null && (sim.approach || sim.phase === 'biting') ? 1.75 : hd !== null && sim.phase === 'fight' ? 1.3 : 1;
    this.zoom += (zt - this.zoom) * Math.min(1, dt * 3);
    if (hd !== null) { this.zc.x += (hx - this.zc.x) * .2; this.zc.y += (this.y(hd, sim) - this.zc.y) * .2; }
    const z = this.zoom; const cx = this.zc.x, cy = Math.max(H * .5 / z, Math.min(H - H * .5 / z, this.zc.y));
    c.save(); if (z > 1.01) { c.translate(W / 2, H / 2); c.scale(z, z); c.translate(-cx, -cy); }
    // 밑밥 구름 (번짐 + 알갱이)
    for (const h of this.chumHaze) { const R = 8 + h.t * 2.6; const al = .32 * Math.min(1, h.t * 2) * (1 - h.t / 30);
      const rg = c.createRadialGradient(h.x, h.y, 0, h.x, h.y, R); rg.addColorStop(0, this.rgba(h.c, al)); rg.addColorStop(1, this.rgba(h.c, 0)); c.fillStyle = rg; c.beginPath(); c.ellipse(h.x, h.y, R, R * .75, 0, 0, Math.PI * 2); c.fill(); }
    for (const p of this.chum) { c.fillStyle = this.rgba(p.c, p.a); c.beginPath(); c.arc(p.x, p.y, p.r, 0, Math.PI * 2); c.fill(); }
    for (const a of this.agents) this.fish(c, a, sim);
    // 줄 · 찌 · 바늘
    if (hd !== null) {
      const hy = this.y(hd, sim); const fl = sim.isFloat();
      c.strokeStyle = sim.phase === 'fight' ? 'rgba(255,240,200,.95)' : 'rgba(255,255,255,.7)'; c.lineWidth = sim.phase === 'fight' ? 1.4 : 1;
      const lu = this.lure(sim); c.beginPath(); c.moveTo(lu ? 6 : hx + (sim.phase === 'fight' ? Math.sin(this.t * 20) * 1.5 : 0), lu ? 4 : 12);
      if (lu) c.quadraticCurveTo((6 + hx) / 2, Math.min(hy, 14) + 6 + Math.max(0, hy - 14) * .35, hx, hy); else c.lineTo(hx, hy); c.stroke();
      if (lu) { c.fillStyle = '#e9c27a'; c.fillRect(0, 0, 8, 6); }
      if (fl) { c.fillStyle = '#ff4a2a'; c.beginPath(); c.ellipse(hx, 10 + (sim.phase === 'biting' && sim.bite?.open ? 5 : 0), 3, 5, 0, 0, Math.PI * 2); c.fill(); }
      // 미끼
      const wig = sim.phase === 'biting' ? Math.sin(this.t * (sim.bite?.open ? 30 : 12)) * 2 : 0;
      if (sim.phase !== 'fight' && sim.phase !== 'surface') {
        const glow = c.createRadialGradient(hx, hy + 4, 0, hx, hy + 4, 12); glow.addColorStop(0, 'rgba(255,190,120,.55)'); glow.addColorStop(1, 'rgba(255,190,120,0)');
        c.fillStyle = glow; c.fillRect(hx - 12, hy - 8, 24, 24);
        this.baitShape(c, sim.gear.bait.cat, sim.gear.bait.color || '#ff9a7a', hx + wig + (jig > .05 ? Math.sin(this.t * 40) * 1.2 : 0), hy + 5, jig);
      }
      // 바늘
      c.strokeStyle = '#e8eef5'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(hx + wig, hy - 2); c.lineTo(hx + wig, hy + 5); c.arc(hx + wig - 2.5, hy + 5, 2.5, 0, Math.PI); c.stroke();
      // 라벨
      this.hookLbl = { d: hd, x: hx, y: hy };
    } else {
      c.fillStyle = 'rgba(255,255,255,.75)'; c.font = 'bold 11px sans-serif'; c.textAlign = 'center'; c.fillText('채비를 던지면', W / 2, H * .42); c.fillText('바늘이 보여요', W / 2, H * .42 + 14); c.textAlign = 'left';
    }
    // 다가옴 / 입질 표시
    const star = this.agents.find(a => a.role !== 'amb');
    if (star && hd !== null && (sim.approach || sim.phase === 'biting')) {
      const sy = this.y(star.d, sim) - star.size * .4 - 10; const pop = 1 + Math.sin(this.t * 10) * .12;
      c.font = `900 ${Math.round(15 * pop)}px sans-serif`; c.textAlign = 'center';
      c.fillStyle = sim.phase === 'biting' ? '#ffde3b' : '#fff'; c.fillText(sim.phase === 'biting' ? '!!' : '?', star.x, sy); c.textAlign = 'left';
    }
    c.restore();
    if (this.hookLbl) { // 바늘 수심 라벨 (확대와 상관없이 화면 안에)
      const L = this.hookLbl; const sx = z > 1.01 ? (L.x - cx) * z + W / 2 : L.x; const sy = z > 1.01 ? (L.y - cy) * z + H / 2 : L.y;
      c.font = 'bold 11px sans-serif'; const lbl = `🪝 ${L.d.toFixed(1)}m`; const lw = c.measureText(lbl).width + 8;
      const lx = Math.max(3, Math.min(W - lw - 3, sx + 10)); const ly = Math.max(16, Math.min(H - 30, sy - 26));
      c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(lx, ly, lw, 15); c.fillStyle = '#fff'; c.fillText(lbl, lx + 4, ly + 11);
    }
    // 공기방울
    c.strokeStyle = 'rgba(210,240,255,.55)'; c.lineWidth = .8;
    for (const b of this.bubbles) { c.beginPath(); c.arc(b.x, b.y, b.r, 0, Math.PI * 2); c.stroke(); }
    // 바닥 라벨
    c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(0, H - 13, W, 13); c.fillStyle = '#bfe6ff'; c.font = '10px sans-serif'; c.textAlign = 'center';
    c.fillText(`물속 카메라 · 바닥 ${sim.bottom.toFixed(0)}m`, W / 2, H - 3); c.textAlign = 'left';
  }
  fish(c: CanvasRenderingContext2D, a: Agent, sim: FishingSim) {
    const s = a.sp; const L = a.size; const x = a.x, y = this.y(a.d, sim); const dir = a.dir; const sw = Math.sin(a.t * (a.role === 'hook' ? 16 : 6)) * .25;
    const hooked = sim.phase === 'fight' || sim.phase === 'surface';
    const shadow = sim.phase !== 'landing' && sim.phase !== 'landed'; // v79: 잡아서 정체 카드가 나올 때까지 어종은 실루엣만(색·이름 비공개)
    c.save(); c.globalAlpha = a.fade * (shadow ? (a.role === 'amb' ? .62 : sim.phase === 'biting' ? .85 : .7) : 1); c.translate(x, y); c.scale(dir, 1);
    const [back0, side0, belly0, fin0] = s.col; /* 어두운 물(밤·깊은 곳)에선 검은 그림자가 안 보여서 밝은 청회색 실루엣 + 테두리로 그린다 */ const dk = this.dayF <= .35 || a.d / this.botD > .45; const SH = dk ? '#4d7ba8' : '#061a30';
    const back = shadow ? SH : back0, side = shadow ? SH : side0, belly = shadow ? SH : belly0, fin = shadow ? SH : fin0;
    if (['octopus', 'squid', 'cuttle'].includes(s.body)) {
      c.fillStyle = side; c.beginPath(); c.ellipse(-L * .15, 0, L * .32, L * .2, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = back; c.lineWidth = 1.5;
      for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(L * .12, (i - 2) * 2); c.quadraticCurveTo(L * .35, (i - 2) * 3 + Math.sin(a.t * 5 + i) * 3, L * .55, (i - 2) * 4); c.stroke(); }
    } else {
      const ry = s.body === 'flat' ? L * .32 : s.body === 'ribbon' ? L * .07 : L * .2; const rx = s.body === 'ribbon' ? L * .75 : L * .5;
      c.fillStyle = fin; c.beginPath(); c.moveTo(-rx * .85, 0); c.lineTo(-rx * 1.3, -ry * .9 + sw * ry); c.lineTo(-rx * 1.3, ry * .9 + sw * ry); c.fill();
      if (shadow) c.fillStyle = SH; else { const gr = c.createLinearGradient(0, -ry, 0, ry); gr.addColorStop(0, back); gr.addColorStop(.5, side); gr.addColorStop(1, belly); c.fillStyle = gr; }
      c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); c.fill();
      if (shadow && dk) { c.strokeStyle = 'rgba(190,225,255,.7)'; c.lineWidth = .8; c.stroke(); }
      c.fillStyle = fin; c.beginPath(); c.moveTo(-rx * .3, -ry * .9); c.lineTo(rx * .1, -ry * 1.45); c.lineTo(rx * .3, -ry * .85); c.fill();
      if (!shadow) { c.fillStyle = '#fff'; c.beginPath(); c.arc(rx * .62, -ry * .2, Math.max(1.3, L * .06), 0, Math.PI * 2); c.fill();
        c.fillStyle = '#111'; c.beginPath(); c.arc(rx * .64, -ry * .2, Math.max(.8, L * .035), 0, Math.PI * 2); c.fill(); }
    }
    c.restore();
    if (a.role !== 'amb' && hooked) { c.fillStyle = 'rgba(255,255,255,.9)'; c.font = 'bold 9px sans-serif'; c.textAlign = 'center'; c.fillText('???', x, y + L * .3 + 10); c.textAlign = 'left'; }
  }
}
export const ALL_SPECIES = SPECIES;
