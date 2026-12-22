import { CHARS, SKINS } from '../gfx/world3d';
// 3D 모델이 실제 종이 아니라 근연·외형 대체인 어종 — 도감에서 실제 종처럼 보이지 않게 표기
const MODEL_STANDIN: Record<string, string> = { ureok: '볼락', ojing: '훔볼트오징어', hanchi: '훔볼트오징어', nongeo: '대서양연어', samchi: '고등어', busiri: '잿방어', yeolgi: '볼락', gopsang: '별상어', heunbsang: '흉상어속 다른 종', dolphin: '큰돌고래', hongeo: '노랑가오리류', bluewhale: '긴수염고래', kkachisang: '흑기흉상어', cheongeo: '대서양청어', sseobaengi: '노르웨이볼락', ssugimi: '스톤피시', myeongtae: '대서양대구', okdom: '레드스내퍼', noraemi: '임연수어 — 같은 쥐노래미과' };
// 메뉴 화면 — 타이틀 · 포인트 · 채비 · 상점 · 도감 · 기록 · 미션 · 설정 · 결과
import { CCBY_GROUPS, CC0_THANKS, CC_BY_LICENSE_URL } from '../data/credits';
import { SPECIES, SP, Species, isClosed, legalLimit, BOSSES } from '../data/species';
import { LOCATIONS, LOC, RODS, REELS, LINES, LEADERS, RIGS, BAITS, HOOKS, NETS, COOLERS, LIGHTS, SINKERS, SINKER_PRICE, MISSIONS, ALL_ITEMS, CAT_LABEL, Location, Item, Rig } from '../data/world';
import { SaveData, level, save as persist } from '../core/save';
import { livesAt } from '../core/conditions';
import { fishingIndex, tideKindLabel, weatherFor, surfaceTemp, lunarAge, mulTtae, moonPhaseLabel, activeSpecies, DEPART_HOUR, DEPART_LABEL, fmtDate, closedList, recommendedSinker, tideAt, Env } from '../core/conditions';
import { rigAccepts, resolveGear } from '../sim/fishing';
import { sfx } from '../core/audio';
import { josa } from '../core/josa';
import { iconFor, methodIcon } from './icons';
import { isInstalled, platform, canPrompt, promptInstall } from '../core/pwa';
import { weekKey, tourSpecies, standings, TOUR_REWARD } from '../core/tournament';
import { todayMission, dayKey, DAILY_REWARD } from '../core/daily';
import { net } from '../core/net';
import { rawSave, restoreRaw } from '../core/save';
import { shareCatchCard } from './sharecard';
import { RIG_GUIDE, RG, rigSvg } from '../data/rigguide';

// 간단 모드 장소: 잡은 마릿수로 열림
export const SPOTS = [
  { id: 'pier_tip', icon: '🗼', name: '빨간등대 방파제', sub: '걸어서 바로 · 찌낚시', need: 0, grad: 'linear-gradient(160deg,#ff8a4f,#c2410c)' },
  { id: 'rock_shore', icon: '🪨', name: '거북바위 갯바위', sub: '걸어서 · 깊은 물 · 큰 고기', need: 0, grad: 'linear-gradient(160deg,#64748b,#1e293b)' },
  { id: 'harbor', icon: '🚤', name: '등대항 앞바다', sub: '작은 배 · 바닥 낚시', need: 0, grad: 'linear-gradient(160deg,#38bdf8,#1e40af)' },
  { id: 'reef', icon: '⚓', name: '검은여 암초', sub: '배 낚시 · 대물', need: 0, grad: 'linear-gradient(160deg,#a78bfa,#4c1d95)' },
];
export const rodCost = (lv: number) => 20000 * lv;

export interface GameAPI {
  startBoss(id: string): void;
  save: SaveData; inTrip: boolean;
  startTrip(locId: string, date: Date, depart: string, golden?: boolean): void;
  thumb(sp: Species, sil: boolean): string;
  bigThumb(sp: Species): string;
  gearChanged(): void; resume(): void; endTrip(): void; applySettings(): void; resetAll(): void;
  tripEnv(): Env | null; tripStats(): any;
  quickStart(locId: string): void;
}
export const nowHour = () => { const n = new Date(); return n.getHours() + n.getMinutes() / 60; };
const clockLabel = () => { const n = new Date(); return `${n.getHours() < 12 ? '오전' : '오후'} ${n.getHours() % 12 || 12}:${String(n.getMinutes()).padStart(2, '0')}`; };
const inApp = (): string => { const u = navigator.userAgent; return /Instagram/i.test(u) ? '인스타' : /KAKAOTALK/i.test(u) ? '카카오톡' : /FBAN|FBAV/i.test(u) ? '페이스북' : /NAVER\(inapp/i.test(u) ? '네이버' : /\bLine\//i.test(u) ? '라인' : ''; };
const won = (n: number) => n.toLocaleString('ko-KR') + '원';
const DEX_GOALS: [number, number][] = [[5, 30000], [10, 60000], [20, 120000], [30, 200000], [40, 300000], [50, 500000]];
const dexGoals = (): [number, number][] => [...DEX_GOALS.filter(g => g[0] < SPECIES.length), [SPECIES.length, 1000000]];
const SLOT: { key: string; label: string; list: Item[] }[] = [
  { key: 'rod', label: '로드', list: RODS }, { key: 'reel', label: '릴', list: REELS }, { key: 'line', label: '원줄', list: LINES }, { key: 'leader', label: '목줄·리더', list: LEADERS },
  { key: 'rig', label: '채비', list: RIGS }, { key: 'bait', label: '미끼·루어', list: BAITS }, { key: 'hook', label: '바늘', list: HOOKS },
  { key: 'net', label: '뜰채·갸프', list: NETS }, { key: 'cooler', label: '쿨러', list: COOLERS }, { key: 'light', label: '집어등', list: LIGHTS },
];
const SHOP_TABS = [['rod', '로드'], ['reel', '릴'], ['line', '원줄'], ['leader', '목줄'], ['rig', '채비'], ['bait', '미끼·루어'], ['hook', '바늘'], ['sinker', '봉돌'], ['net', '뜰채'], ['cooler', '쿨러'], ['light', '집어등']];

// 장비를 고르는 대신 '낚시 방법'만 고른다
const METHODS = [
  { key: 'float', icon: '🎈', label: '찌낚시', desc: '던져 두고 찌가 잠기면 챔질', test: (r: Rig) => r.tech === 'float' },
  { key: 'bottom', icon: '⬇️', label: '바닥 낚시', desc: '미끼 달아 바닥에 내리고 기다리기', test: (r: Rig) => r.tech === 'vertical' && r.cat === 'natural' },
  { key: 'lure', icon: '🎯', label: '루어·에기', desc: '가짜 미끼를 움직여 유혹하기', test: (r: Rig) => !(r.tech === 'float') && !(r.tech === 'vertical' && r.cat === 'natural') },
];

export class Menus {
  el = document.getElementById('screen')!; modal = document.getElementById('modal')!;
  autoKey = ''; method = ''; detail = false; g: GameAPI; dateOff = 0; depart = 'dawn'; selLoc = ''; target = ''; slot = 'rig'; shopTab = 'rod'; dexSel = ''; cur = ''; back = 'title';
  constructor(g: GameAPI) {
    this.g = g;
    this.el.addEventListener('click', e => this.onClick(e));
    this.el.addEventListener('input', e => {
      const t = e.target as HTMLInputElement; const k = t?.dataset?.mix; if (!k) return;
      const v = Number(t.value) / 100; (this.s.settings as any)[k] = v;
      const lab = document.getElementById(k === 'volume' ? 'vMaster' : k === 'sfxVol' ? 'vSfx' : 'vAmb'); if (lab) lab.textContent = Math.round(v * 100) + '%';
      this.g.applySettings();
    });
    this.el.addEventListener('change', e => { const t = e.target as HTMLInputElement; if (t?.dataset?.mix) { persist(this.s, true); sfx.coin(); } });
    this.modal.addEventListener('click', e => { const t = (e.target as HTMLElement).closest('[data-m]') as HTMLElement; if (t) { sfx.click(); const f = (this.modal as any)._cb[t.dataset.m!]; this.closeModal(); f && f(); } });
  }
  get s() { return this.g.save; }
  date(): Date { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + this.dateOff); return d; }
  hide() { this.el.className = ''; this.el.innerHTML = ''; this.cur = ''; }
  confirm(title: string, text: string, btns: [string, string, () => void][]) {
    (this.modal as any)._cb = Object.fromEntries(btns.map(([k, , f]) => [k, f]));
    this.modal.innerHTML = `<div class="box"><h3>${title}</h3><p>${text}</p><div class="row" style="justify-content:flex-end">${btns.map(([k, l], i) => `<button class="btn ${i < btns.length - 1 ? 'g' : ''}" data-m="${k}">${l}</button>`).join('')}</div></div>`;
    this.modal.className = 'on';
  }
  closeModal() { this.modal.className = ''; this.modal.innerHTML = ''; }
  show(name: string, opt: any = {}) {
    this.cur = name; if (opt.back) this.back = opt.back;
    const fn = (this as any)['r_' + name]; this.el.className = 'on' + (name === 'title' ? '' : ' dim');
    this.el.innerHTML = fn.call(this, opt); this.el.scrollTop = 0;
    if (name === 'dex') this.fillThumbs();
    if (name === 'tank') this.runTank(); else this.tankOn = false;
  }
  head(t: string, back = 'title') { return `<div class="hd"><button class="ib" data-go="${back}" aria-label="뒤로"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><h2>${t}</h2><div class="pbar" style="margin:0"><b>${won(this.s.money)}</b></div></div>`; }

  // ── 타이틀 ──
  r_title() {
    return this.r_simpleTitle();
  }
  r_proTitle() {
    const lv = level(this.s.xp); const dexN = Object.keys(this.s.dex).length;
    return `<div class="wrap title">
      <div><div class="logo">바다 손맛<small>한국 바다낚시 시뮬레이터 · 선상 · 방파제</small></div></div>
      <div>
        <div class="pbar"><span>낚시 레벨 <b>Lv.${lv.lv}</b></span><span>보유 <b>${won(this.s.money)}</b></span><span>도감 <b>${dexN}/${SPECIES.length}</b></span></div>
        <div class="tmenu">
          <div class="seg mode"><button class="${(this.s.settings.mode as string) === 'easy' ? 'on' : ''}" data-act="mode_easy">🎣 초보 모드<small>채비 자동 · 쉬운 조작</small></button><button class="${this.s.settings.mode === 'pro' ? 'on' : ''}" data-act="mode_pro">🏆 선수 모드<small>채비·드랙 직접</small></button></div>
          <button class="big" data-go="map">낚시 시작</button>
          ${this.monthCard()}
          <div class="tgrid">
            <button class="tile" data-go="dex">어종 도감<small>${dexN}종 등록</small></button>
            <button class="tile" data-go="shop">장비 상점<small>로드·릴·채비</small></button>
            <button class="tile" data-go="missions">미션<small>${this.missionReady()}개 보상 대기</small></button>
            <button class="tile" data-go="tour">🏁 주간 대회<small>${tourSpecies().name} 대어전</small></button>
            <button class="tile" data-go="records">어획 기록<small>${this.s.stats.fish}마리</small></button>
            <button class="tile" data-go="rigs">📘 채비 교실<small>실제 채비 17가지</small></button>
            <button class="tile" data-go="settings">설정<small>그래픽·소리</small></button>
            <button class="tile" data-act="howto">조작법<small>처음이라면</small></button>
          </div>
          <div class="credit"><span>만든 사람 <b>조군</b></span><button data-go="feedback">💬 건의·개선 보내기</button><a href="https://instagram.com/soowan_jg" target="_blank" rel="noopener">@soowan_jg</a></div>
          ${isInstalled() ? '' : `<button class="install" data-act="install"><img src="./icon-192.png" alt=""><span><b>홈 화면에 앱으로 설치</b><small>전체 화면 · 아이콘으로 바로 실행 · 한 번 열면 오프라인으로도 실행</small></span></button>`}
        </div>
      </div></div>`;
  }
  r_simpleTitle() {
    const s = this.s; const last = SPOTS.find(p => p.id === (s as any).lastSpot) || SPOTS[0];
    if (!isInstalled() && platform() !== 'other' && !inApp() && s.stats.trips >= 3 && !s.counters.instShown) { s.counters.instShown = 1; persist(s, true); setTimeout(() => { if (this.cur === 'title') this.install(); }, 700); }
    const first = !s.stats.trips;
    return `<div class="wrap title simple">
      <div><div class="logo">바다 손맛<small>던지고 · 기다리고 · 낚아올리기</small></div></div>
      <div>
        ${inApp() && !this.s.counters.inappX ? `<div class="inapp">📱 <b>${inApp()} 앱 안</b>에서 열렸어요. 오른쪽 위 <b>⋯</b> → <b>"${platform() === 'ios' ? 'Safari로 열기' : '다른 브라우저로 열기'}"</b>를 누르면 소리·진동·카드 공유가 잘 돼요 <button data-act="inappX" aria-label="닫기">✕</button></div>` : ''}
        <div class="tmenu">
          <button class="big go" data-act="quick">🎣 바로 낚시하기<small>${first ? '처음이면 30초 안내가 나와요' : `${last.name} · ${s.settings.relax ? '시간 제한 없음' : '3분'}`}</small></button>
        </div>
        <nav class="tabbar" aria-label="메뉴">
          <button data-go="spots"><i>📍</i>장소</button>
          <button data-go="dex"><i>📖</i>도감</button>
          <button data-go="shop"><i>🎒</i>장비</button>
          <button data-go="more"><i>☰</i>더보기</button>
          <button data-go="settings"><i>⚙</i>설정</button>
        </nav>
      </div></div>`;
  }
  r_more() {
    const s = this.s; const dexN = Object.keys(s.dex).length; const lv = s.counters.rodLv || 1; const cost = rodCost(lv);
    const m = todayMission(); const done = !!s.counters['daily_' + dayKey()];
    return `<div class="wrap">${this.head('더보기')}
      <div class="daily ${done ? 'done' : ''}"><span>🎯 오늘의 미션</span><b>${m.label}</b><em>${done ? '달성 완료!' : `보상 ${won(DAILY_REWARD)}`}</em></div>
      <div class="seg relaxseg" style="max-width:420px;margin:0 auto 10px"><button class="${s.settings.relax ? '' : 'on'}" data-act="relax0">⏱ 3분 도전</button><button class="${s.settings.relax ? 'on' : ''}" data-act="relax1">🌊 느긋하게</button></div>
      <div class="tmenu" style="margin:0 auto 10px"><button class="big boss" data-go="boss">🐉 보스 도전<small>백상아리 · 흰수염고래 · 크라켄</small></button></div>
      <div class="tgrid" style="max-width:420px;margin:0 auto">
        <button class="tile" data-act="rodup" ${lv >= 10 || s.money < cost ? 'disabled' : ''}>🎣 낚싯대 Lv.${lv}<small>${lv >= 10 ? '최고 레벨!' : `강화 ${won(cost)}`}</small></button>
        <button class="tile" data-go="tank">🐠 내 수족관<small>${Math.min(14, s.catches.filter(c => c.kept).length)}마리 헤엄 중</small></button>
        <button class="tile" data-go="rank">🏁 이번 주 랭킹<small>${tourSpecies().name} 대어전</small></button>
        <button class="tile" data-go="rigs">📘 채비 교실<small>실제 채비 17가지</small></button>
        <button class="tile" data-go="records">🏆 기록<small>최고 ${s.counters.bestScore || 0}점</small></button>
        <button class="tile" data-act="howto">❓ 조작법<small>처음이라면</small></button>
        <button class="tile" data-act="replayTut">🎓 안내 다시 보기<small>30초 가이드</small></button>
        <button class="tile" data-go="credits">📜 크레딧<small>모델 원작자</small></button>
        <button class="tile" data-go="feedback">💬 건의<small>개선 보내기</small></button>
      </div>
      <div class="pbar" style="max-width:420px;margin:12px auto 0"><span>보유 <b>${won(s.money)}</b></span><span>도감 <b>${dexN}/${SPECIES.length}</b></span><span>잡은 고기 <b>${s.stats.fish}</b></span></div>
      <div class="credit" style="justify-content:center"><span>만든 사람 <b>조군</b></span><a href="https://instagram.com/soowan_jg" target="_blank" rel="noopener">@soowan_jg</a></div></div>`;
  }
  r_credits() {
    const a = (u: string, t: string) => `<a href="${u}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin:6px 6px 0 0;padding:6px 12px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.07);color:inherit;text-decoration:none;font-size:13px">${t}</a>`;
    const by = CCBY_GROUPS.map(g => `<div class="card"><b>${g.works.join(' · ')}</b><br><small class="muted">만든 사람 ${g.author} · ${g.license}</small><div>${g.links.slice(0, 3).map((u, n) => a(u, g.links.length > 1 ? `원작 ${n + 1}` : '원작 보기')).join('')}${a(CC_BY_LICENSE_URL, '라이선스')}</div></div>`).join('');
    const c0 = `<div class="card"><b>자유롭게 쓸 수 있게 공개된 모델 (CC0)</b><br><small class="muted">${CC0_THANKS.map(t => `${t.who} — ${t.what}`).join('<br>')}</small><div>${CC0_THANKS.filter(t => t.url).map(t => a(t.url!, t.who.split(' ')[0])).join('')}</div></div>`;
    const snd = `<div class="card"><b>효과음</b><br><small class="muted">던지기·입질·릴·파도 소리는 이 게임을 위해 직접 만들었어요.</small></div>`;
    return `<div class="wrap">${this.head('크레딧', 'more')}<p class="muted">3D 모델과 동작을 만들어 주신 분들께 감사드려요.</p>
      <h3 style="font-size:14px;margin:14px 0 6px">원작자 표기 (CC BY 4.0)</h3>
      <p class="muted" style="font-size:12px;margin:0 0 6px">아래 작품은 게임에 맞게 크기·색·움직임을 손봐서 사용했어요.</p>${by}
      <h3 style="font-size:14px;margin:18px 0 6px">감사 표기</h3>${c0}${snd}</div>`;
  }
  tankOn = false;
  r_tank() {
    const kept = this.s.catches.filter(c => c.kept).slice(-14); const rel = this.s.counters.released || 0;
    return `<div class="wrap" style="max-width:560px">${this.head('🐠 내 수족관')}
      <div class="tank"><canvas id="tankC"></canvas>${kept.length ? '' : '<div class="tempty">아직 비어 있어요<br><small>잡은 고기를 🧊 가져가면 여기서 헤엄쳐요</small></div>'}</div>
      <div class="card" style="margin-top:10px;display:flex;justify-content:space-around;text-align:center"><div><b style="font-size:22px">${kept.length}</b><br><small class="muted">헤엄치는 고기</small></div><div><b style="font-size:22px">${Object.keys(this.s.dex).length}</b><br><small class="muted">도감</small></div><div><b style="font-size:22px">💙 ${rel}</b><br><small class="muted">바다로 보낸 고기</small></div></div>
      <p class="muted" style="text-align:center">고기를 톡 건드려 보세요 · 최근에 가져간 14마리까지 살아요</p></div>`;
  }
  runTank() {
    const cv = document.getElementById('tankC') as HTMLCanvasElement | null; if (!cv) return; this.tankOn = true;
    const dpr = Math.min(2, devicePixelRatio || 1); const W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; const c = cv.getContext('2d')!; c.scale(dpr, dpr);
    const kept = this.s.catches.filter(x => x.kept).slice(-14);
    const fish = kept.map((k, i) => { const sp = SP[k.sp]; const img = new Image(); img.src = this.g.thumb(sp, false); const sz = Math.max(80, Math.min(180, k.len * 4));
      return { img, sp, len: k.len, w: sz, x: Math.random() * W, y: 40 + Math.random() * (H - 110), vx: (Math.random() < .5 ? -1 : 1) * (14 + Math.random() * 18), ph: Math.random() * 6, scare: 0, deep: ['flat', 'octopus', 'crab'].includes(sp.body) }; });
    const bub: { x: number; y: number; r: number }[] = []; let t0 = performance.now();
    cv.onpointerdown = e => { const r = cv.getBoundingClientRect(); const px = e.clientX - r.left, py = e.clientY - r.top; for (const f of fish) if (Math.hypot(f.x - px, f.y - py) < f.w * .6) { f.scare = 1.2; f.vx = (f.x < px ? -1 : 1) * 90; sfx.click(); } };
    const step = (now: number) => {
      if (!this.tankOn || !document.body.contains(cv)) return; const dt = Math.min(.05, (now - t0) / 1000); t0 = now;
      const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#5fd3f0'); g.addColorStop(.55, '#1d7fb0'); g.addColorStop(1, '#0b3d63'); c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.save(); c.globalCompositeOperation = 'lighter'; for (let i = 0; i < 5; i++) { const x0 = (i * 97 + now * .012) % (W + 80) - 40; c.fillStyle = 'rgba(255,255,255,.06)'; c.beginPath(); c.moveTo(x0, 0); c.lineTo(x0 + 30, 0); c.lineTo(x0 + 90, H); c.lineTo(x0 + 50, H); c.fill(); } c.restore();
      // 모래·돌·수초
      c.fillStyle = '#e2c48a'; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 10) c.lineTo(x, H - 30 - Math.sin(x * .03) * 8); c.lineTo(W, H); c.fill();
      c.fillStyle = '#7a7268'; [[.18, 26], [.7, 34], [.86, 18]].forEach(([fx, r]) => { c.beginPath(); c.ellipse(W * fx, H - 30, r, r * .7, 0, Math.PI, 0); c.fill(); });
      c.strokeStyle = '#3fa45a'; c.lineWidth = 4; c.lineCap = 'round'; for (let i = 0; i < 9; i++) { const x = (i * 71 + 23) % W; c.beginPath(); c.moveTo(x, H - 30); c.quadraticCurveTo(x + Math.sin(now * .0012 + i) * 14, H - 80, x + Math.sin(now * .001 + i) * 10, H - 120 - (i % 3) * 20); c.stroke(); }
      // 물고기
      for (const f of fish) {
        f.ph += dt * 3; f.scare = Math.max(0, f.scare - dt); const sp = Math.abs(f.vx) > 30 && f.scare <= 0 ? Math.sign(f.vx) * Math.max(Math.abs(f.vx) - dt * 60, 20) : f.vx; f.vx = sp;
        f.x += f.vx * dt; f.y += Math.sin(f.ph * .5) * 6 * dt; if (f.deep) f.y += (H - 70 - f.y) * dt;
        if (f.x < f.w * .5) { f.x = f.w * .5; f.vx = Math.abs(f.vx); } if (f.x > W - f.w * .5) { f.x = W - f.w * .5; f.vx = -Math.abs(f.vx); }
        if (Math.random() < dt * .08) f.vx *= -1;
        const h = f.w * (f.img.naturalHeight / Math.max(1, f.img.naturalWidth) || .5);
        c.save(); c.translate(f.x, f.y); c.scale(f.vx > 0 ? -1 : 1, 1); c.rotate(Math.sin(f.ph) * .05); if (f.img.complete) c.drawImage(f.img, -f.w / 2, -h / 2, f.w, h); c.restore();
      }
      if (Math.random() < dt * 4) bub.push({ x: W * (.15 + Math.random() * .7), y: H - 30, r: 1.5 + Math.random() * 3 });
      c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 1; for (const b of bub) { b.y -= dt * 40; b.x += Math.sin(b.y * .05) * .3; c.beginPath(); c.arc(b.x, b.y, b.r, 0, 7); c.stroke(); }
      while (bub.length && bub[0].y < 0) bub.shift();
      c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(0, 0, W, 6);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  spotNow(id: string): string {
    const l = LOC[id]; if (!l) return '';
    try {
      const env = this.envFor(l, new Date(), this.depart); const fi = fishingIndex(env);
      const top = activeSpecies(env).slice(0, 3).map(a => a.s.name).join('·');
      return `<small class="now"><b style="color:${fi.color}">지금 ${fi.label}</b>${top ? ' · ' + top : ''}</small>`;
    } catch { return ''; }
  }
  r_spots() {
    const n = this.s.stats.fish;
    const ICON: Record<string, [string, string]> = { pier: ['🗼', '#c2410c'], pierin: ['⚓', '#0f766e'], rock: ['🪨', '#334155'], harbor: ['🚤', '#1e40af'], reef: ['⚓', '#4c1d95'], west: ['🌅', '#9a3412'], flat: ['🦑', '#7c2d12'], south: ['🏝', '#0e7490'], fleet: ['🎣', '#1e3a8a'], east: ['🏔', '#164e63'], ocean: ['🌊', '#0c4a6e'] };
    const extra = LOCATIONS.filter(l => !SPOTS.find(p => p.id === l.id)).map(l => { const [ic, c] = ICON[l.scene] || ['🎣', '#334155']; return { id: l.id, icon: ic, name: l.name, sub: (l.platform === 'pier' ? '걸어서 · ' : '배 낚시 · ') + l.cat.split('·')[0].trim(), need: 0, grad: `linear-gradient(160deg,${c}cc,${c})` }; });
    const ALL = [...SPOTS, ...extra];
    return `<div class="wrap">${this.head('어디서 낚을까요?')}
      ${ALL.map(p => { const lock = n < p.need; return `<button class="spotc ${lock ? 'locked' : ''}" style="background:${p.grad}" ${lock ? 'disabled' : `data-spot="${p.id}"`}>
        <span class="si">${p.icon}</span><span class="st"><b>${p.name}</b><small>${lock ? `🔒 물고기 ${p.need}마리 잡으면 열려요 (${n}/${p.need})` : p.sub}</small>${lock ? '' : this.spotNow(p.id)}</span><span class="sg">${lock ? '' : '▶'}</span></button>`; }).join('')}
      <p class="muted" style="text-align:center">잡을수록 새 낚시터가 열려요</p></div>`;
  }
  r_result(o: any) {
    const r = o.run; const st = o.stats; const best = o.best;
    const m = todayMission(); const dDone = o.dailyDone;
    return `<div class="wrap" style="max-width:460px;padding-top:6vh"><div class="hd"><h2>${r.count ? '오늘의 손맛!' : '오늘은 꽝…'}</h2></div>
      <div class="card resultc">
        <div class="score"><small>점수</small><b>${r.score}</b>${best ? '<span class="badge rec">최고 기록!</span>' : ''}</div>
        <div class="big3"><div><b>${r.count}</b><small>마리</small></div><div><b>${r.maxLen ? r.maxLen.toFixed(1) : '-'}</b><small>최대 cm</small></div><div><b>${r.newDex}</b><small>새 도감</small></div></div>
        <div class="big3" style="margin-top:6px"><div><b>${won(st.reward)}</b><small>🧊 가져간 보상 (정산)</small></div><div><b>${st.xp}</b><small>경험치</small></div><div><b>${st.released}</b><small>💙 놓아준 수</small></div></div>
        ${st.best ? `<p style="margin:8px 0 0;text-align:center">오늘의 대표: <b>${SP[st.best.sp].name} ${st.best.len}cm</b></p>` : '<p class="muted" style="text-align:center">물속 카메라에서 물고기가 다가오면 준비했다가, <b>!!</b> 가 뜰 때 탭!</p>'}
        <p style="text-align:center;margin:8px 0 0">${r.legend ? `🌟 전설 ${r.legend} · ` : ''}${r.big ? `⭐ 대물 ${r.big} · ` : ''}🔥 최대 콤보 x${r.maxCombo || 0}${r.released ? ` · 💙 놓아준 고기 ${r.released}` : ''}</p>
        <div class="daily ${dDone ? 'done' : ''}" style="margin-top:10px"><span>🎯 오늘의 미션</span><b>${m.label}</b><em>${o.dailyRun ? '이번 판 달성! +' + won(DAILY_REWARD) : dDone ? '오늘 이전 판에서 이미 달성' : '이번 판 ' + (m.id === 'len30' ? r.maxLen.toFixed(1) : m.get(r)) + ' / ' + m.goal}</em></div>
      </div>
      <div class="tmenu" style="max-width:none"><button class="big go" data-act="again">🎣 한 판 더!</button><button class="big alt" data-go="title">처음으로</button></div></div>`;
  }
  // ── 포인트 선택 ──
  r_map() {
    const d = this.date();
    const age = lunarAge(d); const mt = mulTtae(age);
    const cards = LOCATIONS.map(l => this.locCard(l, d)).join('');
    const departs = ['dawn', 'morning', 'afternoon', 'night'];
    return `<div class="wrap">${this.head('포인트 선택')}
      <div class="card">
        <div class="row" style="justify-content:space-between">
          <button class="sb" data-act="dprev" aria-label="이전 날">‹</button>
          <div style="text-align:center"><b style="font-size:17px">${fmtDate(d)}</b><div class="muted">${this.dateOff === 0 ? '오늘' : this.dateOff > 0 ? this.dateOff + '일 뒤' : -this.dateOff + '일 전'} · ${mt.label} · ${moonPhaseLabel(age)}</div></div>
          <button class="sb" data-act="dnext" aria-label="다음 날">›</button>
        </div>
        <details class="more" ${this.dateOff || this.depart !== 'dawn' ? 'open' : ''}><summary>다른 날짜·출항 시간 고르기</summary>
        <div class="seg" style="justify-content:center;margin-top:8px"><button data-act="dm-30">-1달</button><button data-act="dm0">오늘</button><button data-act="dm30">+1달</button></div>
        <div class="seg" style="margin-top:10px;justify-content:center">${departs.map(k => `<button class="${this.depart === k ? 'on' : ''}" data-dep="${k}">${DEPART_LABEL[k]}</button>`).join('')}</div>
        </details>
      </div>${cards}</div>`;
  }
  envFor(l: Location, d: Date, depart: string): Env {
    return { date: d, hour: nowHour(), loc: l, weather: weatherFor(d, l), tideStrength: mulTtae(lunarAge(d)).strength, moonAge: lunarAge(d), lightBoost: 1 };
  }
  // 오늘의 입질 시간대 (24시간 막대 + 추천 3시간)
  bitePlan(l: Location, d: Date): string {
    const base = this.envFor(l, d, this.depart); const v: number[] = [];
    for (let h = 0; h < 24; h++) { const e = { ...base, hour: h }; v.push(activeSpecies(e).slice(0, 5).reduce((a, x) => a + x.a, 0)); }
    const mx = Math.max(.01, ...v); let bi = 0, bs = -1;
    for (let h = 0; h < 24; h++) { const sc = v[h] + v[(h + 1) % 24] + v[(h + 2) % 24]; if (sc > bs) { bs = sc; bi = h; } }
    const inBest = (h: number) => ((h - bi + 24) % 24) < 3;
    const nowH = Math.floor(base.hour);
    const bars = v.map((x, h) => { const pc = Math.max(6, Math.round(x / mx * 100)); return `<i style="flex:1;height:${pc}%;border-radius:2px;background:${inBest(h) ? '#c8ff3a' : 'rgba(125,211,252,.55)'};${h === nowH ? 'outline:1.5px solid #fff;' : ''}"></i>`; }).join('');
    const rng = `${String(bi).padStart(2, '0')}~${String((bi + 3) % 24).padStart(2, '0')}시`;
    return `<div style="margin-top:8px"><div class="muted">오늘 입질 시간대 · 추천 <b style="color:#c8ff3a">${rng}</b></div><div style="display:flex;gap:2px;align-items:flex-end;height:34px;margin-top:4px">${bars}</div><div style="display:flex;justify-content:space-between;font-size:10px;opacity:.6;margin-top:2px"><span>0시</span><span>6시</span><span>12시</span><span>18시</span><span>24시</span></div></div>`;
  }
  locCard(l: Location, d: Date) {
    const w = weatherFor(d, l); const temp = surfaceTemp(d, l); const env = this.envFor(l, d, this.depart);
    const act = activeSpecies(env).slice(0, 9); const mx = Math.max(.01, ...act.map(a => a.a));
    const closed = closedList(d, l.id).filter(s => l.species[s.id]);
    const locked = !this.s.unlocked.includes(l.id);
    const canDepart = l.departures.includes(this.depart as any);
    const warn = w.warn && l.id !== 'harbor';
    const td = tideAt(d, env.hour, env.tideStrength);
    return `<div class="card loc">
      <div class="cat">${l.cat} · ${l.platform === 'pier' ? '걸어서 · 무료' : `배 이동 ${l.travel}분`}</div>
      <h3>${l.name}</h3>
      <div class="desc">${l.desc}</div>
      <div class="kv"><span>낚시지수 <b style="color:${fishingIndex(env).color}">${fishingIndex(env).label}</b></span><span>${w.label}</span><span>수온 ${temp}℃</span></div>
      ${this.bitePlan(l, d)}
      <div class="muted" style="margin-top:6px">잘 나오는 어종: <b style="color:#fff">${act.slice(0, 3).map(a => a.s.name).join(' · ') || '입질 적음'}</b></div>
      <details class="more"><summary>자세히 보기 (날씨·물때·전체 어종)</summary>
      <div class="kv"><span>${w.label}</span><span>${w.windLabel} ${w.wind}m/s</span><span>파고 ${w.wave}m</span><span>수온 ${temp}℃</span><span>수심 ${l.depth[0]}~${l.depth[1]}m</span><span>조류 ${td.stage}</span><span>${tideKindLabel(env.tideStrength)}</span><span>물때 ${mulTtae(env.moonAge).label}</span></div>
      <div class="muted" style="margin-top:6px">출현 예상 어종 <small>(🆕 도감 미등록 · ⭐ 희귀)</small> · 이 포인트 전체 ${SPECIES.filter(x => livesAt(l, x)).length}종</div>
      <div class="sp">${act.length ? act.map(a => `<div class="spb">${this.s.dex[a.s.id] ? '' : '🆕 '}${a.s.rarity >= 4 ? '⭐' : ''}${a.s.name}<i style="--w:${Math.round(a.a / mx * 100)}%"></i></div>`).join('') : '<span class="muted">이 시기엔 입질이 거의 없어요</span>'}</div>
      </details>
      ${closed.length ? `<div class="muted" style="margin-top:6px;color:#ffb3a0">금어기: ${closed.map(s => s.name).join(', ')}</div>` : ''}
      <div class="row" style="margin-top:10px;justify-content:space-between"><span class="muted">추천: ${l.hint}</span>
      ${warn ? `<button class="btn g" disabled>풍랑주의보 · 출항 통제</button>` : !canDepart ? `<button class="btn g" disabled>${l.departures.includes('night') && l.departures.length === 1 ? '야간 출항만 가능' : '이 시간 출항 없음'}</button>` : `<button class="btn" data-loc="${l.id}">채비 준비</button>`}</div>
      ${locked ? `<div class="lock"><b style="font-size:17px">${l.name}</b><span class="muted">${l.cat}</span><button class="btn" data-unlock="${l.id}" ${this.s.money < l.unlock ? 'disabled' : ''}>${won(l.unlock)}에 해금</button></div>` : ''}
    </div>`;
  }
  // ── 채비 ──
  r_gear(opt: any) {
    const inTrip = this.g.inTrip;
    const l = (inTrip && this.g.tripEnv()?.loc) || LOC[this.selLoc] || LOC[(this.s as any).lastSpot] || LOC.pier_tip; const d = this.date();
    const env = inTrip ? this.g.tripEnv()! : this.envFor(l, d, this.depart);
    const act = activeSpecies(env).slice(0, 10);
    // 어종 이름이 붙은 포인트(갈치 선단·쭈꾸미 밭)는 그 어종을 항상 목록에 넣는다
    { const mainE = Object.entries(l.species || {}).sort((a: any, b: any) => b[1] - a[1])[0]; const mid = mainE && SP[mainE[0]] && (l.name + l.cat).includes(SP[mainE[0]].name) ? mainE[0] : '';
      if (mid && !act.find(a => a.s.id === mid)) act.unshift({ ...(act[0] || {}), s: SP[mid], a: Math.max(.5, act[0]?.a || .5) } as any); }
    if (!this.target || (!act.find(a => a.s.id === this.target) && !((l.species || {} as any)[this.target] >= 1))) this.target = act[0]?.s.id || '';
    const own = (id: string) => this.s.owned.includes(id); const pier = l.platform === 'pier';
    const mInfo = METHODS.map(m => {
      const rigs = RIGS.filter(r => own(r.id) && m.test(r));
      const fish = act.map(a => ({ s: a.s, sc: a.a * Math.max(0, ...rigs.map(r => a.s.rigs[r.id] || 0)) * (pier && m.key === 'float' ? 1.3 : 1) })).filter(x => x.sc > .02).sort((a, b) => b.sc - a.sc);
      return { ...m, ready: rigs.length > 0, fish, score: fish.slice(0, 3).reduce((a, x) => a + x.sc, 0) };
    });
    if (!this.method || !mInfo.find(m => m.key === this.method && m.ready && m.fish.length)) { const withT = this.target ? mInfo.filter(m => m.ready && m.fish.find(f => f.s.id === this.target)).sort((a, b) => (b.fish.find(f => f.s.id === this.target)!.sc) - (a.fish.find(f => f.s.id === this.target)!.sc))[0] : null; this.method = withT?.key || [...mInfo].filter(m => m.ready && m.fish.length).sort((a, b) => b.score - a.score)[0]?.key || 'bottom'; }
    const curM = mInfo.find(m => m.key === this.method)!;
    if (!curM.fish.find(f => f.s.id === this.target)) this.target = curM.fish[0]?.s.id || this.target;
    if (!inTrip && this.autoKey !== this.selLoc + this.method + this.target) { this.autoKey = this.selLoc + this.method + this.target; this.autoGear(true); }
    const e = this.s.equip as any;
    const kit = [['rod', '낚싯대'], ['reel', '릴'], ['rig', '채비'], ['bait', '미끼']].map(([k, nm]) => { const it: any = ALL_ITEMS[e[k]] || { name: '-' }; return `<div><span class="ico">${iconFor(k, it, 40)}</span><span><small>${nm}</small><b>${it.name}</b></span></div>`; }).join('');
    const line2 = `<div><span class="ico">${iconFor('sinker', {}, 40)}</span><span><small>봉돌</small><b>${e.sinker}호 (${Math.round(e.sinker * 3.75)}g)</b></span></div>`;
    const tgs = curM.fish.slice(0, 9).map(f => `<button class="tgt ${this.target === f.s.id ? 'on' : ''}" data-tg="${f.s.id}"><img src="${this.g.thumb(f.s, false)}" alt=""><b>${f.s.name}</b></button>`).join('') || '<span class="muted">이 방법으로 노릴 고기가 없어요.</span>';
    return `<div class="wrap">${this.head(inTrip ? '낚시 방법 바꾸기' : '낚시 준비', inTrip ? 'pause' : 'title')}
      <div class="card"><div class="cat" style="color:var(--sea);font-weight:800;font-size:12px">${l.cat}</div><h3>${l.name}</h3>
        <div class="muted">${inTrip ? '지금 조건 기준' : (!this.depart || this.depart === 'now') ? `🕒 지금 시각 ${clockLabel()} 출항 · 바다 하늘도 이 시각 기준` : `🕒 ${(DEPART_LABEL as any)[this.depart] || this.depart} 출항 (이 포인트는 이 시간대만 열려요) · 하늘도 그 시각`}</div>
        ${inTrip ? '' : '<button class="linkbtn" data-go="spots" style="margin:2px 0 0">📍 장소 바꾸기</button>'}
      </div>
      ${inTrip ? '' : `<div class="skinrow"><div><div class="muted" style="margin:12px 2px 6px;font-weight:800">🧑 내 캐릭터</div><div class="skins">${Object.entries(CHARS).map(([k, c]) => `<button class="chip ${((this.s.settings as any).charSkin || 'man') === k ? 'on' : ''}" data-skin="char:${k}">${c.name}</button>`).join('')}</div></div>${pier ? '' : `<div><div class="muted" style="margin:12px 2px 6px;font-weight:800">🚤 내 배</div><div class="skins">${[['default', '기본 어선'], ...Object.entries(SKINS).map(([k, c]) => [k, c.name])].map(([k, nm]) => `<button class="chip ${((this.s.settings as any).boatSkin || 'default') === k ? 'on' : ''}" data-skin="boat:${k}">${nm}</button>`).join('')}</div></div>`}</div>`}
      <div class="muted" style="margin:12px 2px 6px;font-weight:800">어떤 낚시를 할까요? <span style="font-weight:600">(이것만 고르면 돼요)</span></div>
      <div class="mgrid">${mInfo.map(m => `<button class="mcard ${this.method === m.key ? 'on' : ''}" data-meth="${m.key}" ${m.ready ? '' : 'disabled'}>
        <span class="mi">${methodIcon(m.key)}</span><b>${m.label}</b><small>${m.ready ? (m.fish.length ? m.fish.slice(0, 3).map(f => f.s.name).join('·') : '지금은 입질 적음') : '상점에서 채비 구입'}</small></button>`).join('')}</div>
      <div class="muted" style="margin:12px 2px 6px;font-weight:800">노릴 고기 <span style="font-weight:600">(자동으로 골라져 있어요)</span></div>
      <div class="tgts">${tgs}</div>
      <div class="card" style="margin-top:12px"><div class="muted" style="font-weight:800;margin-bottom:6px">✅ 장비·드랙·봉돌은 자동으로 맞췄어요</div>
        <div class="kit">${kit}${line2}</div>
        <button class="linkbtn" data-rigview="${e.rig}" style="margin:8px 0 0">📘 이 채비 그림으로 보기 · 채비 교실</button></div>
      <div style="position:sticky;bottom:0;padding:10px 0 4px;background:linear-gradient(transparent,rgba(4,12,20,.95) 30%)"><button class="big" style="width:100%" data-act="${inTrip ? 'applyGear' : 'depart'}">${inTrip ? '적용하고 계속 낚시' : '출항하기'}</button></div>
    </div>`;
  }
  itemSpec(slot: string, i: any): string {
    switch (slot) {
      case 'rod': return `권장 ${i.power}kg · 감도 ${Math.round(i.sens * 100)} · ${i.len}m${i.cast ? ' · 캐스팅' : ''}`;
      case 'reel': return `드랙 ${i.drag}kg · 권사량 ${i.cap}m${i.counter ? ' · 카운터' : ''}${i.kind === 'electric' ? ' · 전동' : ''}`;
      case 'line': return `강도 ${i.str}kg`;
      case 'leader': return `강도 ${i.str}kg`;
      case 'rig': return `${i.tech === 'cast' ? '캐스팅' : i.tech === 'both' ? '수직·캐스팅' : '수직 채비'} · 바늘 ${i.hooks}개 · ${CAT_LABEL[i.cat] || ''}`;
      case 'bait': return CAT_LABEL[i.cat] || '';
      case 'net': return `최대 ${i.max}cm`;
      case 'cooler': return `${i.cap}kg`;
      default: return '';
    }
  }
  gearWarnings(env: Env): string {
    const g = resolveGear(this.s.equip); const l = env.loc; const out: string[] = []; const ok: string[] = [];
    const t = this.target ? SP[this.target] : null;
    if (!rigAccepts(g.rig, g.bait)) out.push(`'${g.rig.name}'에 '${josa(g.bait.name, '은/는')}' 맞지 않아요. 미끼·루어를 바꿔 주세요.`);
    if (t) {
      const re = t.rigs[g.rig.id] || 0;
      if (!re) out.push(`${josa(t.name, '은/는')} '${josa(g.rig.name, '으로/로')}'는 거의 잡히지 않아요.`);
      else if (re >= .9) ok.push(`${t.name}에 딱 맞는 채비예요.`);
      const be = t.baits[g.bait.id === 'worm2' ? 'worm' : g.bait.id];
      if (re && be === undefined) out.push(`${josa(t.name, '이/가')} '${josa(g.bait.name, '은/는')}' 잘 안 먹어요.`);
      const w = t.a * Math.pow(t.len[2], t.b) / 1000;
      if (g.rod.power < w * .8) out.push(`로드가 ${t.name} 평균 크기(${w.toFixed(1)}kg)에 비해 약해요.`);
      if (Math.min(g.line.str, g.leader.str) < w * 1.4 + 1) out.push(`원줄·목줄이 약해 큰 ${t.name}에 터질 수 있어요.`);
      if (t.fight.teeth > .5 && !g.leader.wire && g.leader.str < 19) out.push(`${josa(t.name, '은/는')} 이빨이 날카로워 가는 목줄을 잘라요.`);
      if (g.net.kind === 'net' && t.len[2] > g.net.max * .8) out.push(`뜰채가 작아요. ${t.name} 대물은 큰 뜰채·갸프가 필요해요.`);
      if ((t.id === 'galchi' || t.id === 'ojing' || t.id === 'hanchi') && g.lightBoost < 1.2) out.push('밤낚시 대상어예요. 수중 집어등이 있으면 훨씬 잘 모여요.');
    }
    if (g.rig.tech !== 'cast') {
      if (g.reel.cap < l.depth[1] * 1.3) out.push(`릴 권사량(${g.reel.cap}m)이 이 포인트 수심에 비해 부족할 수 있어요.`);
      const rec = recommendedSinker(l, (l.depth[0] + l.depth[1]) / 2, tideAt(env.date, env.hour, env.tideStrength).speed);
      const sk = this.s.equip.sinker;
      if (sk < rec * .55) out.push(`봉돌(${sk}호)이 가벼워요. 조류에 밀려 옆 사람과 엉킬 수 있어요 (권장 ${rec}호 안팎).`);
      else if (sk > rec * 2.2) out.push(`봉돌(${sk}호)이 너무 무거워 입질 감도가 떨어져요 (권장 ${rec}호 안팎).`);
    } else if (!g.rod.cast) out.push('캐스팅 채비는 캐스팅이 되는 로드(볼락 로드·시바스 로드 등)를 쓰세요.');
    return out.map(t => `<div class="warnbox w">${t}</div>`).join('') + (out.length ? '' : ok.map(t => `<div class="warnbox o">${t}</div>`).join('') || '<div class="warnbox o">채비 점검 완료!</div>');
  }
  autoGear(quiet = false) {
    const t = SP[this.target]; if (!t) return; const e = this.s.equip as any; const own = (id: string) => this.s.owned.includes(id);
    const l = (this.g.inTrip && this.g.tripEnv()?.loc) || LOC[this.selLoc] || LOC[(this.s as any).lastSpot] || LOC.pier_tip;
    const pier = l.platform === 'pier'; const rs = (r: typeof RIGS[0]) => (t.rigs[r.id] || 0) * (pier ? (r.tech === 'float' ? 1.25 : r.tech === 'vertical' ? .7 : 1) : (r.tech === 'float' ? .8 : 1));
    const mt = METHODS.find(m => m.key === this.method);
    const rigs = RIGS.filter(r => own(r.id) && t.rigs[r.id] && (!mt || mt.test(r))).sort((a, b) => rs(b) - rs(a));
    const best = RIGS.filter(r => t.rigs[r.id]).sort((a, b) => t.rigs[b.id] - t.rigs[a.id])[0];
    const missing: string[] = [];
    if (rigs[0]) e.rig = rigs[0].id; if (best && !own(best.id)) missing.push(best.name);
    const rig = RIGS.find(r => r.id === e.rig)!;
    const baits = BAITS.filter(b => own(b.id) && rigAccepts(rig, b)).sort((a, b) => (t.baits[b.id === 'worm2' ? 'worm' : b.id] ?? 0) - (t.baits[a.id === 'worm2' ? 'worm' : a.id] ?? 0));
    if (baits[0]) e.bait = baits[0].id;
    const bestBait = BAITS.filter(b => rigAccepts(rig, b) && t.baits[b.id]).sort((a, b) => t.baits[b.id] - t.baits[a.id])[0];
    if (bestBait && !own(bestBait.id) && (t.baits[bestBait.id] - (t.baits[e.bait] ?? 0)) > .15) missing.push(bestBait.name);
    const w = t.a * Math.pow(t.len[2] * 1.2, t.b) / 1000;
    const rods = RODS.filter(r => own(r.id) && (rig.tech !== 'cast' || r.cast) && (rig.tech !== 'float' || r.cast) && (rig.tech === 'float' || r.id !== 'r_iso')).map(r => ({ r, sc: -Math.abs(r.power - Math.max(1.5, w * 1.6)) + r.sens * 3 + (r.id === 'r_iso' && rig.tech === 'float' ? 6 : 0) + (r.id === 'r_jjukku' && rig.id === 'jjukku' ? 3 : 0) + (r.id === 'r_tai' && rig.id === 'tairaba' ? 3 : 0) + (r.id === 'r_galchi' && rig.id === 'galchi' ? 3 : 0) + (r.id === 'r_egi' && rig.id === 'ikametal' ? 3 : 0) + (r.id === 'r_octo' && rig.id === 'octo' ? 3 : 0) })).sort((a, b) => b.sc - a.sc);
    if (rods[0]) e.rod = rods[0].r.id;
    const depthNeed = l.depth[1] * 1.3;
    const reels = REELS.filter(r => own(r.id) && ((rig.tech !== 'cast' && rig.tech !== 'float') || r.kind === 'spin')).map(r => ({ r, sc: (r.cap >= depthNeed ? 10 : 0) + (r.drag >= w * .8 ? 5 : 0) - Math.abs(r.drag - w * 1.2) * .2 + (r.counter ? 1 : 0) + (l.depth[1] > 60 && r.kind === 'electric' ? 3 : 0) })).sort((a, b) => b.sc - a.sc);
    if (reels[0]) e.reel = reels[0].r.id;
    const needStr = w * 1.6 + 2;
    const lines = LINES.filter(x => own(x.id)).sort((a, b) => Math.abs(a.str - needStr * 1.2) - Math.abs(b.str - needStr * 1.2)); if (lines[0]) e.line = lines[0].id;
    let leaders = LEADERS.filter(x => own(x.id)).sort((a, b) => Math.abs(a.str - needStr) - Math.abs(b.str - needStr));
    if (t.fight.teeth > .5) { const wl = leaders.find(x => x.id === 'wire' || x.str >= 19); if (wl) leaders = [wl]; }
    if (leaders[0]) e.leader = leaders[0].id;
    const cls = t.len[2] < 28 ? 1 : t.len[2] < 45 ? 2 : t.len[2] < 75 ? 3 : 4;
    const hooks = HOOKS.filter(x => own(x.id)).sort((a, b) => Math.abs(a.size - cls) - Math.abs(b.size - cls)); if (hooks[0]) e.hook = hooks[0].id;
    const env = this.g.inTrip ? this.g.tripEnv()! : this.envFor(l, this.date(), this.depart);
    const rec = rig.tech === 'cast' ? 8 : rig.tech === 'float' ? 2 : recommendedSinker(l, (l.depth[0] + l.depth[1]) / 2, tideAt(env.date, env.hour, env.tideStrength).speed);
    const target = Math.max(rig.sink[0], Math.min(rig.sink[1], rec));
    const sk = [...this.s.sinkers].sort((a, b) => Math.abs(a - target) - Math.abs(b - target)); if (sk[0]) e.sinker = sk[0];
    const big = t.len[2] > 70 || ['daegu', 'agwi', 'bangeo', 'busiri'].includes(t.id); const nets = NETS.filter(x => own(x.id)).sort((a, b) => big ? (b.kind === 'gaff' ? 1 : 0) - (a.kind === 'gaff' ? 1 : 0) || b.max - a.max : (b.kind === 'net' ? 1 : 0) - (a.kind === 'net' ? 1 : 0) || b.max - a.max); if (nets[0]) e.net = nets[0].id;
    const cool = COOLERS.filter(x => own(x.id)).sort((a, b) => b.cap - a.cap); if (cool[0]) e.cooler = cool[0].id;
    const li = LIGHTS.filter(x => own(x.id)).sort((a, b) => b.boost - a.boost); if (li[0]) e.light = li[0].id;
    persist(this.s);
    if (missing.length && !quiet) this.confirm('추천 장비 안내', `${t.name}에는 <b>${josa(missing.join(', '), '이/가')}</b> 가장 좋아요. 지금 가진 장비 중 가장 맞는 것으로 골랐습니다. 상점에서 구입할 수 있어요.`, [['ok', '확인', () => { }]]);
  }
  // ── 상점 ──
  r_shop() {
    const tab = this.shopTab;
    let list = '';
    if (tab === 'sinker') list = SINKERS.map(h => { const own = this.s.sinkers.includes(h); return `<div class="item"><span class="ico">${iconFor('sinker', {}, 46)}</span><div><div class="nm">${h}호 봉돌 세트</div><div class="ds">${Math.round(h * 3.75)}g</div></div><span class="pr">${own ? '보유' : won(SINKER_PRICE[h])}</span>${own ? '' : `<button class="btn" data-buys="${h}" ${this.s.money < SINKER_PRICE[h] ? 'disabled' : ''}>구입</button>`}</div>`; }).join('');
    else {
      const sl = SLOT.find(x => x.key === tab)!;
      list = sl.list.filter(i => i.id !== 'none').map(i => { const own = this.s.owned.includes(i.id); return `<div class="item"><span class="ico">${iconFor(tab, i, 46)}</span><div><div class="nm">${i.name}</div><div class="ds">${this.itemSpec(tab, i)}${i.desc ? ' · ' + i.desc : ''}</div></div><span class="pr">${own ? '보유' : won(i.price)}</span>${own ? '' : `<button class="btn" data-buy="${i.id}" ${this.s.money < i.price ? 'disabled' : ''}>구입</button>`}</div>`; }).join('');
    }
    return `<div class="wrap">${this.head('장비 상점', this.g.inTrip ? 'pause' : this.back === 'gear' ? 'gear' : 'title')}
      <div class="tabs">${SHOP_TABS.map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-shop="${k}">${l}</button>`).join('')}</div>
      <div class="card">${list}</div><p class="muted">장비는 한 번 사면 계속 쓸 수 있어요. 밑걸림이나 줄 터짐으로 채비를 잃으면 소모품 값이 조금 듭니다.</p></div>`;
  }
  // ── 도감 ──
  r_dex() {
    const n = Object.keys(this.s.dex).length;
    if (this.dexSel) return this.dexDetail(SP[this.dexSel]);
    const goals = dexGoals(); const ready = goals.find(([g]) => n >= g && !this.s.counters['dexr_' + g]); const next = goals.find(([g]) => n < g);
    const rw = ready ? `<button class="big go" data-act="dexclaim" data-g="${ready[0]}" style="margin-top:8px">🎁 ${ready[0]}종 달성 보상 받기 · ${won(ready[1])}</button>` : '';
    const bar = next ? `<div class="muted">다음 보상까지 <b>${next[0] - n}종</b> · ${next[0]}종 모으면 ${won(next[1])}</div><div style="height:10px;border-radius:6px;background:rgba(255,255,255,.12);margin-top:6px;overflow:hidden"><i style="display:block;height:100%;width:${Math.round(n / next[0] * 100)}%;background:#c8ff3a"></i></div>` : '<div class="muted">🏆 모든 어종을 모았어요!</div>';
    return `<div class="wrap">${this.head(`어종 도감 ${n}/${SPECIES.length}`, this.g.inTrip ? 'pause' : 'title')}
      <div class="card">${bar}${rw}</div>
      ${[4, 3, 2, 1].map(r => { const L = SPECIES.filter(s => s.rarity === r); if (!L.length) return ''; const got = L.filter(s => this.s.dex[s.id]).length; const nm = ['', '흔함', '보통', '귀함', '희귀'][r]; return `<h3 class="dxh">${'★'.repeat(r)} ${nm} <small>${got}/${L.length}</small></h3><div class="dex">${L.map(s => { const d = this.s.dex[s.id]; return `<button class="dx ${d ? '' : 'no'}" data-dex="${s.id}"><img data-th="${s.id}" alt="${d ? s.name : '미발견'}"><b>${d ? s.name : '???'}</b><small>${d ? `최대 ${d.bestLen}cm · ${d.count}마리` : '아직 못 잡았어요'}</small></button>`; }).join('')}</div>`; }).join('')}</div>`;
  }
  dexDetail(s: Species) {
    const d = this.s.dex[s.id]; const mx = Math.max(...s.months);
    const nowM = this.date().getMonth() + 1;
    const lim = legalLimit(s);
    const months = s.months.map((v, i) => `<i class="${isClosed(s, i + 1, 15) ? 'x' : ''}" style="height:${Math.max(4, v / mx * 100)}%"></i>`).join('');
    const where = LOCATIONS.filter(l => livesAt(l, s)).map(l => l.name).join(', ');
    const closed = s.closed ? s.closed.map(([a, b, c, e]) => `${a}/${b}~${c}/${e}`).join(', ') : '';
    return `<div class="wrap"><div class="hd"><button class="ib" data-act="dexback" aria-label="뒤로"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><h2>${d ? s.name : '???'}</h2></div>
      <div class="card" style="text-align:center"><img data-th="${s.id}" style="width:100%;max-width:420px;aspect-ratio:1.6;object-fit:contain"></div>
      <div class="card"><div class="muted">${s.alias} · <i>${s.sci}</i></div>${MODEL_STANDIN[s.id] ? `<div class="muted" style="font-size:12px;margin-top:4px">※ 3D 모습은 근연종(${MODEL_STANDIN[s.id]}) 모델로 대신 보여 줘요</div>` : ''}<p style="line-height:1.6;margin:8px 0">${d ? s.desc : '아직 잡지 못한 어종이에요. 아래 정보를 참고해 도전해 보세요.'}</p>
        <div class="kv"><span>서식 수심 ${s.depth[0]}~${s.depth[1]}m</span><span>${{ bottom: '바닥층', mid: '중층', surface: '표층' }[s.zone]}</span><span>적정 수온 ${s.temp[2]}℃</span><span>크기 ${s.len[0]}~${s.len[1]}cm</span></div>
        <div class="muted" style="margin-top:8px">계절별 출현 (빗금 = 금어기) · 이번 달 ${nowM}월</div><div class="months">${months}</div><div class="mlab">${Array.from({ length: 12 }, (_, i) => `<span>${i + 1}</span>`).join('')}</div>
        ${lim ? `<div class="warnbox w" style="margin-top:10px">포획금지체장: ${s.legalNote || lim + 'cm 이하'} — 이보다 작으면 반드시 방생${closed ? `<br>금어기: ${closed}` : ''}<br><small>2024년 수산자원관리법 시행령 기준. 실제 출조 전에는 최신 규정을 확인하세요.</small></div>` : closed ? `<div class="warnbox w" style="margin-top:10px">금어기: ${closed}</div>` : ''}
        <div class="muted" style="margin-top:8px">잡히는 곳: ${where}</div>
      </div>
      <div class="card"><h3 style="font-size:15px">공략법</h3><p style="line-height:1.6;margin:6px 0 0;font-size:14px">${s.tip}</p></div>
      ${d ? `<button class="big go" data-act="dexcard" style="margin:10px 0">📣 내 최고 기록 카드 만들기 · ${d.bestLen}cm</button>` : ''}
      ${d ? `<div class="card"><h3 style="font-size:15px">나의 기록</h3><div class="big3"><div><b>${d.count}</b><small>마리</small></div><div><b>${d.bestLen}</b><small>최대 cm</small></div><div><b>${d.bestW.toFixed(2)}</b><small>최대 kg</small></div></div><div class="muted">최고 기록: ${d.bestDate} · ${LOC[d.bestLoc]?.name || ''}</div></div>` : ''}
    </div>`;
  }
  fillThumbs() {
    const imgs = Array.from(this.el.querySelectorAll('img[data-th]')) as HTMLImageElement[];
    let i = 0; const step = () => {
      const t0 = performance.now();
      while (i < imgs.length && performance.now() - t0 < 24) { const im = imgs[i++]; const sp = SP[im.dataset.th!]; im.src = this.g.thumb(sp, !this.s.dex[sp.id]); }
      if (i < imgs.length) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  // ── 기록 ──
  r_records() {
    const st = this.s.stats; const rows = this.s.catches.slice(-60).reverse();
    const bests = Object.entries(this.s.dex).sort((a, b) => b[1].bestW - a[1].bestW).slice(0, 10);
    return `<div class="wrap">${this.head('어획 기록', this.g.inTrip ? 'pause' : 'title')}
      <div class="card"><div class="big3"><div><b>${st.trips}</b><small>출조</small></div><div><b>${st.fish}</b><small>마리</small></div><div><b>${st.kg.toFixed(1)}</b><small>kg</small></div></div>
      <div class="big3"><div><b>${st.released}</b><small>방생</small></div><div><b>${st.lost}</b><small>놓친 고기</small></div><div><b>Lv.${level(this.s.xp).lv}</b><small>낚시 레벨</small></div></div></div>
      ${bests.length ? `<div class="card"><h3 style="font-size:15px">어종별 최고 기록</h3><table class="rec"><tr><th>어종</th><th>길이</th><th>무게</th><th>날짜</th></tr>${bests.map(([id, d]) => `<tr><td>${SP[id].name}</td><td>${d.bestLen}cm</td><td>${d.bestW.toFixed(2)}kg</td><td>${d.bestDate}</td></tr>`).join('')}</table></div>` : ''}
      <div class="card"><h3 style="font-size:15px">최근 어획</h3>${rows.length ? `<table class="rec"><tr><th>어종</th><th>길이</th><th>무게</th><th>처리</th></tr>${rows.map(r => `<tr><td>${SP[r.sp]?.name}</td><td>${r.len}cm</td><td>${r.w.toFixed(2)}kg</td><td>${r.kept ? '보관' : r.legal ? '방생' : '방생(금지체장)'}</td></tr>`).join('')}</table>` : '<p class="muted">아직 기록이 없어요. 바다로 나가 볼까요?</p>'}</div></div>`;
  }
  // ── 미션 ──
  progress(id: string): [number, number] {
    const d = this.s.dex, c = this.s.counters; const cnt = (k: string) => d[k]?.count || 0; const bl = (k: string) => d[k]?.bestLen || 0;
    const n = Object.keys(d).length;
    switch (id) {
      case 'm_first': return [this.s.stats.fish, 1]; case 'm_ureok3': return [cnt('ureok'), 3]; case 'm_jjuk10': return [cnt('jjukkumi'), 10];
      case 'm_species5': return [n, 5]; case 'm_release3': return [c.illegalRelease || 0, 3]; case 'm_galchi4': return [bl('galchi') >= 105 ? 1 : 0, 1];
      case 'm_chamdom50': return [bl('chamdom') >= 50 ? 1 : 0, 1]; case 'm_squid10': return [cnt('ojing') + cnt('hanchi'), 10]; case 'm_cooler20': return [Math.floor(c.maxTripKg || 0), 20];
      case 'm_gamseong40': return [bl('gamseong') >= 40 ? 1 : 0, 1]; case 'm_daegu70': return [bl('daegu') >= 70 ? 1 : 0, 1]; case 'm_muneo3': return [(d.muneo?.bestW || 0) >= 3 ? 1 : 0, 1];
      case 'm_blue80': return [Math.max(bl('bangeo'), bl('busiri')) >= 80 ? 1 : 0, 1]; case 'm_species15': return [n, 15]; case 'm_species23': return [n, 40]; case 'm_species63': return [n, 63];
    }
    return [0, 1];
  }
  missionReady() { return MISSIONS.filter(m => { const [a, b] = this.progress(m.id); return a >= b && this.s.missions[m.id] !== 2; }).length; }
  rankSp = '';
  async loadBossRank() {
    const wk = weekKey(); const md = ['🥇', '🥈', '🥉'];
    for (const B of BOSSES) {
      const el = document.getElementById('br_' + B.id); if (!el) continue;
      const L = await net.topRank(wk, 'boss_' + B.id, 5); const e2 = document.getElementById('br_' + B.id); if (!e2 || this.cur !== 'boss') return;
      if (!L) { e2.innerHTML = '<span class="muted">인터넷이 연결되지 않아 순위를 못 불러왔어요</span>'; continue; }
      if (!L.length) { e2.innerHTML = '<span class="muted">🏁 이번 주 아직 아무도 못 이겼어요. 1등의 기회!</span>'; continue; }
      e2.innerHTML = '<b style="font-size:12px;opacity:.8">🏁 이번 주 최단 기록</b>' + L.map((x, i) => `<div class="brr ${x.me ? 'me' : ''}"><span>${md[i] || (i + 1) + '위'} ${x.nick.replace(/[<>&]/g, '')}${x.me ? ' (나)' : ''}</span><b>${Math.round(400 - x.len)}초</b></div>`).join('');
    }
  }
  r_boss() {
    const s = this.s; const fishN = s.catches.length;
    const cards = BOSSES.map(B => {
      const sp = SP[B.id]; const rec = s.counters['boss_' + B.id];
      const open = true; void fishN;
      const need = B.need.fish ? `물고기 ${B.need.fish}마리 잡으면 열려요 (${Math.min(fishN, B.need.fish)}/${B.need.fish})` : `${SP[B.need.boss!].name}를 이기면 열려요`;
      return `<div class="card bosscard ${open ? '' : 'blocked'}">
        <div class="bimg">${open ? `<img src="${this.g.thumb(sp, false)}" alt="">` : '🔒'}</div>
        <div class="binfo"><small>${'★'.repeat(B.stars)}${'☆'.repeat(3 - B.stars)} · ${B.title}</small><b>${sp.name}</b>
          <span class="muted">${open ? (rec ? `🏆 최고 기록 ${rec}초` : `처음 이기면 ${won(B.reward)}`) : need}</span></div>
        ${open ? `<button class="btn go" data-bossgo="${B.id}">도전</button>` : ''}</div>
        ${open ? `<div class="brank" id="br_${B.id}"><span class="muted">이번 주 최단 기록 불러오는 중…</span></div>` : ''}`;
    }).join('');
    setTimeout(() => this.loadBossRank(), 0);
    return `<div class="wrap">${this.head('🐉 보스 도전')}
      <div class="card"><b>보스 싸우는 법</b><p class="muted" style="margin-top:4px">평소엔 릴을 감다가, <b style="color:#ff8a7a">⚠ 경고가 뜨면 손을 떼세요.</b> 그때 감으면 아래 "줄 버팀"이 차오르고, 다 차면 줄이 끊어져요. 보스 체력을 0으로 만들면 이겨요. 이긴 보스는 항상 바다로 돌려보내요.</p></div>
      ${cards}</div>`;
  }
  // 이번 달 추천 포인트: 오늘 날짜로 포인트마다 가장 잘 무는 시간대의 활성도를 비교
  monthPicks(): { id: string; name: string; fish: string; when: string; score: number }[] {
    const d = new Date(); d.setHours(12, 0, 0, 0); const out: any[] = [];
    for (const l of LOCATIONS) {
      let best = { sc: 0, h: 10, top: '' };
      for (const h of [5, 9, 14, 18, 21]) { const env: any = { date: d, hour: h, loc: l, weather: weatherFor(d, l), tideStrength: mulTtae(lunarAge(d)).strength, moonAge: lunarAge(d), lightBoost: 1 };
        const act = activeSpecies(env); const sc = act.slice(0, 5).reduce((a, x) => a + x.a, 0); if (sc > best.sc) best = { sc, h, top: act.slice(0, 2).map(a => a.s.name).join('·') }; }
      out.push({ id: l.id, name: l.name, fish: best.top, when: best.h < 7 ? '새벽' : best.h < 12 ? '오전' : best.h < 17 ? '오후' : '밤', score: best.sc });
    }
    return out.sort((a, b) => b.score - a.score).slice(0, 3);
  }
  monthCard(): string {
    const mo = new Date().getMonth() + 1; const p = this.monthPicks();
    return `<div class="mpick"><div class="mph">📅 ${mo}월 추천 포인트 <small>지금 철에 제일 잘 무는 곳</small></div>${p.map((x, i) => `<button data-spot="${x.id}"><b>${['🥇', '🥈', '🥉'][i]} ${x.name}</b><small>${x.fish} · ${x.when}에 좋아요</small></button>`).join('')}</div>`;
  }
  rigSel = ''; rigBack = 'title';
  r_rigs() {
    const back = this.rigSel && this.cur === 'rigs' ? 'rigs' : this.rigBack;
    const g = RG[this.rigSel];
    if (!g) {
      const list = RIG_GUIDE.map(r => `<button class="rigrow" data-rigview="${r.id}"><span class="rt">${r.type}</span><b>${r.title}</b><small>${r.targets}</small></button>`).join('');
      return `<div class="wrap">${this.head('📘 채비 교실', this.rigBack)}
        <p class="muted" style="margin:4px 2px 10px">게임 속 채비 17가지를 실제 낚시인들이 쓰는 구성으로 그려 뒀어요. 호수·무게는 대표적인 예라서 지역·계절·배마다 달라요.</p>
        <div class="riglist">${list}</div></div>`;
    }
    const specs = g.specs.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('');
    const how = g.how.map(h => `<li>${h}</li>`).join('');
    const has = this.s.owned.includes(g.id);
    return `<div class="wrap">${this.head(g.title, back === 'rigs' ? 'rigs' : this.rigBack)}
      <div class="card"><div class="muted" style="font-weight:800;color:var(--sea)">${g.type} · ${g.where}</div><div style="margin-top:4px">🎯 <b>${g.targets}</b></div></div>
      <div class="card rigpic"><div class="muted" style="font-weight:800;margin-bottom:6px">위에서 아래로 이렇게 묶어요</div>${rigSvg(g)}</div>
      <div class="card"><h3 style="font-size:15px">실제 많이 쓰는 구성</h3><table class="rigspec">${specs}</table></div>
      <div class="card"><h3 style="font-size:15px">이렇게 낚아요</h3><ol class="righow">${how}</ol><p class="rigtip">💡 ${g.tip}</p></div>
      ${has && !this.g.inTrip ? `<button class="big" style="width:100%" data-equiprig="${g.id}">🎣 이 채비로 낚시 준비</button>` : ''}
      <button class="linkbtn" data-rigview="" style="margin:10px 0 0">← 채비 목록</button>
    </div>`;
  }
  r_backup() {
    const c = net.backupCode();
    return `<div class="wrap">${this.head('💾 기록 백업', this.g.inTrip ? 'pause' : 'title')}
      <div class="card"><h3 style="font-size:15px">내 백업 코드</h3>
        ${c ? `<div class="bkcode">${c}</div><p class="muted">이 코드를 캡처하거나 적어 두세요. 다른 폰이나, 기록이 지워졌을 때 이 코드로 불러올 수 있어요. 다시 저장해도 같은 코드로 덮어써요.</p>` : '<p class="muted">아직 백업하지 않았어요. 저장하면 6자리 코드가 생겨요.</p>'}
        <button class="big go" data-act="bkSave">${c ? '지금 기록으로 다시 저장' : '백업 코드 만들기'}</button></div>
      <div class="card"><h3 style="font-size:15px">다른 기기 기록 불러오기</h3><p class="muted">받은 백업 코드를 넣으면 그 기록으로 바뀌어요.</p><button class="btn" data-act="bkLoad">코드로 불러오기</button></div>
      <p class="muted" style="text-align:center">코드를 아는 사람은 누구나 이 기록을 불러갈 수 있어요. 코드는 나만 보관하세요.</p></div>`;
  }
  r_rank() {
    const wk = weekKey(); const tsp = tourSpecies();
    const mine = SPECIES.filter(x => (this.s.counters['wk_' + wk + '_' + x.id] || 0) > 0);
    const opts = [tsp, ...mine.filter(x => x.id !== tsp.id)];
    if (!this.rankSp || !opts.find(x => x.id === this.rankSp)) this.rankSp = tsp.id;
    const sp = SP[this.rankSp]; const my = this.s.counters['wk_' + wk + '_' + sp.id] || 0;
    setTimeout(() => this.loadRank(wk, sp.id), 0);
    return `<div class="wrap">${this.head('🏁 이번 주 랭킹')}
      <div class="card"><div class="muted">이번 주 어종별 최대어 · 다른 사람들과 실제 기록으로 겨뤄요 · 매주 새로 시작</div>
      <div class="tabs" style="margin-top:8px;flex-wrap:wrap">${opts.map(x => `<button class="${x.id === sp.id ? 'on' : ''}" data-rsp="${x.id}">${x.id === tsp.id ? '⭐ ' : ''}${x.name}</button>`).join('')}</div></div>
      <div class="card" style="margin-top:10px"><div style="display:flex;justify-content:space-between"><b>${sp.name} TOP 10</b><span class="muted">내 기록 ${my ? my + 'cm' : '없음'}</span></div><div id="rankList" style="margin-top:6px"><div class="muted" style="padding:8px 0">불러오는 중…</div></div></div>
      <p class="muted" style="text-align:center">내 이름: <b>${net.myNick().replace(/[<>&]/g, '')}</b> <button class="btn g" data-act="nick" style="padding:4px 10px;margin-left:6px">✏️ 이름 바꾸기</button><br>낚을 때마다 이번 주 최고 기록이 자동으로 올라가요</p></div>`;
  }
  async loadRank(wk: number, id: string) {
    const L = await net.topRank(wk, id, 10); const el = document.getElementById('rankList'); if (!el || this.cur !== 'rank' || this.rankSp !== id) return;
    if (!L) { el.innerHTML = '<div class="muted" style="padding:8px 0">인터넷이 연결되지 않아 순위를 못 불러왔어요</div>'; return; }
    if (!L.length) { el.innerHTML = '<div class="muted" style="padding:8px 0">아직 아무도 못 잡았어요. 1등의 기회!</div>'; return; }
    const md = ['🥇', '🥈', '🥉'];
    el.innerHTML = L.map((x, i) => `<div style="display:flex;justify-content:space-between;padding:7px 2px;border-top:1px solid rgba(255,255,255,.06);${x.me ? 'color:#c8ff3a;font-weight:800' : ''}"><span>${md[i] || (i + 1) + '위'} ${x.nick.replace(/[<>&]/g, '')}${x.me ? ' (나)' : ''}<small class="muted" style="margin-left:6px">${x.loc.replace(/[<>&]/g, '')}</small></span><b>${x.len}cm</b></div>`).join('');
  }
  r_tour() {
    const sp = tourSpecies(); const k = 'tour_' + weekKey(); const mine = this.s.counters[k] || 0; const st = standings(mine); const rank = mine ? st.findIndex(x => x.me) + 1 : 0; const claimed = !!this.s.counters['tourc_' + weekKey()];
    return `<div class="wrap">${this.head('🏁 주간 대어 대회')}
      <div class="card" style="text-align:center"><div class="muted">이번 주 대상어</div><b style="font-size:26px">${sp.name}</b><br><small class="muted">가장 길게 낚은 사람이 1등 · 어디서든 OK · 매주 월요일 바뀌어요</small></div>
      <div class="card" style="margin-top:10px">${st.map((x, i) => `<div style="display:flex;justify-content:space-between;padding:6px 2px;${x.me ? 'color:var(--org);font-weight:700' : ''}"><span>${i + 1}위 ${x.name}</span><span>${x.len}cm</span></div>`).join('')}${mine ? '' : '<div class="muted" style="text-align:center;padding:6px">아직 기록이 없어요. 대상어를 낚아 보세요!</div>'}</div>
      <button class="big" style="margin-top:10px" data-act="tourclaim" ${rank && rank <= 3 && !claimed ? '' : 'disabled'}>${claimed ? '이번 주 보상 받음' : rank && rank <= 3 ? `${rank}위 보상 받기 ${won(TOUR_REWARD[rank - 1])}` : '3위 안에 들면 보상!'}</button></div>`;
  }
  r_missions() {
    return `<div class="wrap">${this.head('미션', this.g.inTrip ? 'pause' : 'title')}${MISSIONS.map(m => {
      const [a, b] = this.progress(m.id); const done = a >= b; const claimed = this.s.missions[m.id] === 2;
      return `<div class="card"><div class="row" style="justify-content:space-between"><div><h3 style="font-size:16px">${m.name}</h3><div class="muted">${m.desc}</div></div><div style="text-align:right"><div class="pr" style="color:var(--gold);font-weight:800">${won(m.reward)}</div>${claimed ? '<span class="badge ok">완료</span>' : done ? `<button class="btn" data-claim="${m.id}">보상 받기</button>` : ''}</div></div><div class="prog"><i style="width:${Math.min(100, a / b * 100)}%"></i></div><div class="muted" style="margin-top:4px">${Math.min(a, b)} / ${b}</div></div>`;
    }).join('')}</div>`;
  }
  r_feedback() {
    const kinds: [string, string][] = [['개선', '👍 개선했으면 해요'], ['오류', '🐞 오류 신고'], ['아이디어', '💡 이런 기능 넣어줘요']];
    return `<div class="wrap" style="max-width:520px">${this.head('건의·개선 보내기', 'settings')}
      <div class="card"><p class="muted">적어서 보내기를 누르면 내용이 복사되고 인스타그램 <b>@soowan_jg</b> DM 창이 열려요. 붙여넣기만 하면 돼요.</p>
      <div class="seg" id="fbKind">${kinds.map(([k, l], i) => `<button class="${i === 0 ? 'on' : ''}" data-fbk="${k}">${l}</button>`).join('')}</div>
      <textarea id="fbText" rows="6" maxlength="800" placeholder="예) 대구가 너무 안 물어요 / 찌낚시 화면이 어두워요" style="width:100%;margin-top:10px;border-radius:12px;padding:10px;background:rgba(255,255,255,.08);color:inherit;border:1px solid var(--line);font:inherit"></textarea>
      <button class="big" data-act="fbsend" style="margin-top:10px">📨 복사하고 DM 열기</button></div></div>`;
  }
  // ── 설정 ──
  r_settings() {
    const st = this.s.settings;
    const seg = (k: string, opts: [any, string][]) => `<div class="seg">${opts.map(([v, l]) => `<button class="${(st as any)[k] === v ? 'on' : ''}" data-set="${k}" data-v="${v}">${l}</button>`).join('')}</div>`;
    return `<div class="wrap">${this.head('설정', this.g.inTrip ? 'pause' : 'title')}
      <div class="card"><h3 style="font-size:15px">🎣 내 손맛 맞추기</h3>
        <div class="muted" style="margin-top:4px">릴 감는 속도</div>${seg('reelSpeed', [[0.7, '천천히'], [1, '보통'], [1.4, '빠르게'], [1.8, '아주 빠르게']])}
        <div class="muted" style="margin-top:8px">채비 내려가는 속도</div>${seg('sinkSpeed', [[0.6, '천천히'], [1, '보통'], [1.6, '빠르게'], [2.2, '아주 빠르게']])}
        <div class="muted" style="margin-top:8px">채비 멈추는 곳</div>${seg('stopAt', [['bottom', '바닥까지'], ['mid', '중간 수심']])}
        <p class="muted">내려가는 중에 화면을 톡 누르면 언제든 그 자리에서 멈춰요. 릴이 빠를수록 고기가 빨리 지쳐서 빨리 올라오고, 천천히 하면 손맛을 오래 즐길 수 있어요.</p></div>
      <div class="card"><h3 style="font-size:15px">그래픽 품질</h3>${seg('quality', [['auto', '자동'], ['low', '낮음'], ['mid', '보통'], ['high', '높음']])}<p class="muted">자동은 기기 성능에 맞춰 해상도를 조절해 프레임을 지켜요.</p></div>
      <div class="card"><h3 style="font-size:15px">화면 흔들림 (배 멀미 방지)</h3>${seg('shake', [[0.3, '약하게'], [0.65, '조금'], [1, '보통']])}</div>
      <div class="card"><h3 style="font-size:15px">🔊 소리</h3>
        <div class="muted">음소거</div>${seg('muted', [[false, '소리 켜기'], [true, '음소거']])}
        <div class="muted" style="margin-top:8px">전체 음량 <b id="vMaster">${Math.round(st.volume * 100)}%</b></div><input type="range" min="0" max="100" step="5" value="${Math.round(st.volume * 100)}" data-mix="volume" style="width:100%">
        <div class="muted" style="margin-top:8px">효과음 (던지기·입질·릴·드랙) <b id="vSfx">${Math.round((st.sfxVol ?? 1) * 100)}%</b></div><input type="range" min="0" max="100" step="5" value="${Math.round((st.sfxVol ?? 1) * 100)}" data-mix="sfxVol" style="width:100%">
        <div class="muted" style="margin-top:8px">배경음 (파도·갈매기·배 엔진) <b id="vAmb">${Math.round((st.ambVol ?? 1) * 100)}%</b></div><input type="range" min="0" max="100" step="5" value="${Math.round((st.ambVol ?? 1) * 100)}" data-mix="ambVol" style="width:100%">
        <p class="muted">슬라이더를 놓으면 확인 소리가 나요.</p></div>
      <div class="card"><h3 style="font-size:15px">🎥 큰 고기와 버틸 때 3인칭으로</h3>${seg('fightCam', [[true, '켜기'], [false, '끄기']])}<p class="muted">대가 크게 휘면 잠깐 뒤에서 보는 화면으로 바뀌어, 몸을 젖혀 버티는 모습이 보여요. 다 끌어올리면 원래 화면으로 돌아와요.</p></div>
      <div class="card"><h3 style="font-size:15px">진동</h3>${seg('vibrate', [[true, '켜기'], [false, '끄기']])}<p class="muted">입질·챔질·릴 감기·고기 잡힘을 진동으로 알려요 (안드로이드, 아이폰 Safari 17.4 이상).</p></div>
      <div class="card"><h3 style="font-size:15px">시간 흐름</h3>${seg('timeSpeed', [[15, '느리게'], [30, '보통'], [60, '빠르게']])}<p class="muted">보통: 실제 2분 = 게임 1시간</p></div>
      <div class="card"><h3 style="font-size:15px">입질 도우미</h3>${seg('assist', [[true, '켜기'], [false, '끄기 (실전)']])}<p class="muted">켜면 입질·챔질 타이밍을 글자로도 알려 줘요. 끄면 초릿대·소리·장력만으로 읽어야 해요.</p></div>
      <div class="card"><h3 style="font-size:15px">🕹 낚싯대 조이스틱</h3>
        <div class="muted" style="margin-top:4px">크기</div>${seg('padScale', [[0.8, '작게'], [1, '보통'], [1.25, '크게'], [1.5, '아주 크게']])}
        <div class="muted" style="margin-top:8px">진하기 (낮을수록 투명)</div>${seg('padAlpha', [[0.45, '연하게'], [0.7, '보통'], [1, '진하게']])}
        <p class="muted">손가락에 맞게 바꿔 보세요. 바꾸면 바로 화면에 적용돼요.</p></div>
      <div class="card"><h3 style="font-size:15px">조작 위치</h3>${seg('lefty', [[false, '오른손 릴'], [true, '왼손 릴']])}</div>
      <div class="card"><h3 style="font-size:15px">만든 사람</h3><p class="muted">바다 손맛은 미용실 원장 조군이 만들었어요. 불편한 점이나 바라는 점을 인스타 DM으로 보내 주세요.</p><button class="btn" data-go="feedback">💬 건의·개선 보내기</button></div>
      <div class="card"><h3 style="font-size:15px">기록 백업</h3><p class="muted">6자리 코드로 다른 폰에서도 이어서 할 수 있어요.</p><button class="btn" data-go="backup">💾 기록 백업·불러오기</button></div>
      <div class="card"><button class="btn g" data-act="reset">모든 기록 초기화</button></div></div>`;
  }
  // ── 일시정지 ──
  r_pause() {
    const st = this.g.tripStats();
    return `<div class="wrap" style="max-width:460px;padding-top:6vh"><div class="hd"><h2>일시정지</h2></div>
      <div class="card"><div class="big3"><div><b>${st.count}</b><small>마리</small></div><div><b>${st.kg.toFixed(1)}</b><small>쿨러 kg</small></div><div><b>${won(st.reward)}</b><small>보상</small></div></div></div>
      <div class="tmenu" style="max-width:none"><button class="big" data-act="resume">계속 낚시</button>
      <div class="tgrid"><button class="tile" data-act="gearTrip">채비 변경</button><button class="tile" data-go="dex">도감</button><button class="tile" data-go="missions">미션</button>
      <button class="tile" data-go="shop">상점</button><button class="tile" data-go="settings">설정</button><button class="tile" data-act="howto">조작법</button></div>
      <button class="big alt" data-act="endTrip">입항하기 (낚시 종료)</button></div></div>`;
  }
  r_summary(o: any) {
    const st = o.stats; const by = Object.entries(st.bySp as Record<string, number>).sort((a, b) => b[1] - a[1]);
    return `<div class="wrap" style="max-width:520px;padding-top:5vh"><div class="hd"><h2>낚시 결과</h2></div>
      <div class="card"><div class="muted">${st.locName} · ${st.dateStr}</div>
      <div class="big3"><div><b>${st.count}</b><small>마리</small></div><div><b>${st.kg.toFixed(1)}</b><small>kg</small></div><div><b>${won(st.reward)}</b><small>보상</small></div></div>
      ${by.length ? `<table class="rec">${by.map(([id, n]) => `<tr><td>${SP[id].name}</td><td>${n}마리</td></tr>`).join('')}</table>` : '<p class="muted">오늘은 꽝… 그래도 바다는 좋았어요. 다음엔 채비와 물때를 바꿔 보세요!</p>'}
      ${st.best ? `<p style="margin:10px 0 0">오늘의 대물: <b>${SP[st.best.sp].name} ${st.best.len}cm (${st.best.w.toFixed(2)}kg)</b></p>` : ''}
      <p class="muted">놓친 고기 ${st.lost}마리 · 방생 ${st.released}마리 · 경험치 +${st.xp}</p></div>
      <div class="tmenu" style="max-width:none"><button class="big" data-go="map">다시 출항</button><button class="big alt" data-go="title">메인으로</button></div></div>`;
  }
  quickFlow = false;
  prepQuickShow(locId: string) {
    this.quickFlow = true;
    const s = this.s; if (!s.unlocked.includes(locId)) s.unlocked.push(locId); this.dateOff = 0; if (this.selLoc !== locId) { this.method = ''; this.target = ''; this.autoKey = ''; } this.selLoc = locId; (s as any).lastSpot = locId;
    { const l = LOC[locId]; const h = new Date().getHours(); const pref = h >= 17 || h < 4 ? 'night' : h < 7 ? 'dawn' : h < 12 ? 'morning' : 'afternoon';
      this.depart = !l || l.departures.includes(pref as any) ? 'now' : l.departures[0]; // 밤 전용 포인트(갈치)는 밤에 출항
      const main = l ? Object.entries(l.species || {}).sort((a: any, b: any) => b[1] - a[1])[0] : null;
      if (main && SP[main[0]] && (l.name + l.cat).includes(SP[main[0]].name)) { this.target = main[0]; this.method = ''; this.autoKey = ''; } }
    persist(s); this.show('gear');
  }
  prepQuick(locId: string): string {
    const s = this.s; const l = LOC[locId];
    if (!s.unlocked.includes(locId)) s.unlocked.push(locId);
    const h = new Date().getHours(); const pref = h >= 17 || h < 4 ? 'night' : h < 7 ? 'dawn' : h < 12 ? 'morning' : 'afternoon';
    this.depart = l.departures.includes(pref as any) ? pref : l.departures[0];
    this.dateOff = 0; if (this.selLoc !== locId) { this.method = ''; this.target = ''; this.autoKey = ''; } this.selLoc = locId;
    { const main = Object.entries(l.species || {}).sort((a: any, b: any) => b[1] - a[1])[0]; if (main && SP[main[0]] && (l.name + l.cat).includes(SP[main[0]].name)) { this.target = main[0]; this.method = ''; this.autoKey = ''; } } // 어종 이름이 붙은 포인트(갈치·쭈꾸미)는 그 어종을 목표로
    const mode = s.settings.mode; s.settings.mode = 'easy';
    this.el.style.visibility = 'hidden'; this.show('gear'); this.hide(); this.el.style.visibility = '';
    s.settings.mode = mode; (s as any).lastSpot = locId; persist(s);
    return this.depart;
  }
  async install() {
    if (canPrompt()) { const ok = await promptInstall(); if (ok) this.show('title'); return; }
    const p = platform();
    const ios = '<b>① Safari</b>로 이 페이지를 여세요 (카카오톡·인스타 안의 브라우저에서는 설치가 안 돼요. 오른쪽 아래 ⋯ → "Safari로 열기").<br><b>② 아래쪽 공유 버튼</b>(네모에서 화살표가 위로 나온 모양)을 누르세요.<br><b>③ "홈 화면에 추가"</b>를 누르고 오른쪽 위 <b>추가</b>.<br>홈 화면의 참돔 아이콘으로 열면 주소창 없이 전체 화면으로 실행돼요.';
    const and = '<b>① Chrome</b>으로 이 페이지를 여세요.<br><b>② 오른쪽 위 ⋮ 메뉴</b> → <b>"홈 화면에 추가"</b> 또는 <b>"앱 설치"</b>.<br>설치하면 홈 화면 아이콘으로 전체 화면 실행돼요.';
    const other = '브라우저 주소창 오른쪽의 <b>설치 아이콘</b>(⊕ 또는 모니터 모양)을 누르거나, 메뉴에서 <b>"앱 설치"</b>를 고르세요. 휴대폰에서는 Safari(아이폰)나 Chrome(안드로이드)에서 홈 화면에 추가하세요.';
    this.confirm('홈 화면에 앱으로 설치', p === 'ios' ? ios : p === 'android' ? and : other, [['ok', '알겠어요', () => { }]]);
  }
  howto() {
    this.confirm('조작법', document.body.classList.contains('simple') ? `<b>① 던지기·채비 내리기</b> — 화면 가운데 아래의 큰 버튼을 눌러요.<br><b>② 입질</b> — <b>!!</b> 가 뜨면 같은 큰 버튼(챔질)을 바로 탭!<br><b>③ 릴 감기</b> — <b>왼쪽 아래 둥근 릴 패드</b>를 꾹 누르거나 원을 그리며 돌려요. 가운데 \"릴 돌리기\" 버튼도 같은 역할이에요.<br><b>④ 파이팅</b> — 아래 <b>줄 긴장도</b> 막대를 초록에 두세요. 노랑이면 릴에서 손을 떼고, 빨강이면 줄이 터져요. 화면 안내 칩이 물고기가 도망가는 방향을 알려줘요.<br><b>⑤ 건져 올리기</b> — 물고기가 가까이 오면 힌트가 먼저 뜨고, 수면에 뜨면 가운데 큰 버튼이 \"건져 올린다!\"로 바뀌어요.` : `<b>① 채비 내리기</b> — 봉돌이 바닥에 닿으면 "툭" 소리와 함께 멈춰요. 중층 고기는 원하는 수심에서 <b>멈춤</b>.<br><b>② 로드 패드</b>(왼쪽) — 위로 쓸어 올리면 고패질·저킹. 입질 때 <b>빠르게 툭 올리면 챔질!</b> (화면을 위로 빠르게 쓸어도 챔질)<br><b>③ 릴 패드</b>(오른쪽) — 누르면 감기, 원을 그리며 돌리면 더 빠르게.<br><b>④ 파이팅</b> — 장력 막대가 빨갛게 되면 줄이 터져요. 드랙(−/+)으로 풀려 나갈 힘을 조절하고, 고기가 차고 나갈 땐 감기를 멈추세요. 줄이 늘어지면 바늘이 빠져요.<br><b>⑤ 랜딩</b> — 수면에 뜨면 뜰채·들어뽕·갸프 중 알맞은 방법으로!`, [['ok', '알겠어요', () => { }]]);
  }

  onClick(e: Event) {
    const t = (e.target as HTMLElement).closest('button') as HTMLButtonElement; if (!t || t.disabled) return; sfx.click();
    const d = t.dataset; const s = this.s;
    if (d.bossgo) { this.g.startBoss(d.bossgo); return; }
    if (d.rsp) { this.rankSp = d.rsp; return this.show('rank'); }
    if (d.equiprig) { (s.equip as any).rig = d.equiprig; this.autoKey = ''; persist(s); this.rigSel = ''; return this.show('gear'); }
    if (d.rigview !== undefined) { this.rigSel = d.rigview; if (this.cur === 'gear' || this.cur === 'pause') this.rigBack = this.cur; else if (this.cur !== 'rigs') this.rigBack = 'title'; return this.show('rigs'); }
    if (d.go) {
      if (d.go === 'pause' && this.g.inTrip) return this.show('pause');
      if (d.go === 'shop' && this.cur === 'gear') this.back = 'gear'; else if (d.go === 'shop') this.back = 'title';
      if (d.go === 'dex') this.dexSel = '';
      return this.show(d.go);
    }
    if (d.spot) { this.prepQuickShow(d.spot); return; }
    if (d.dep) { this.depart = d.dep; this.quickFlow = false; return this.show('map'); }
    if (d.loc) { this.selLoc = d.loc; this.target = ''; return this.show('gear'); }
    if (d.unlock) { const l = LOC[d.unlock]; if (s.money >= l.unlock) { s.money -= l.unlock; s.unlocked.push(l.id); persist(s, true); sfx.coin(); } return this.show('map'); }
    if (d.skin) { const [k, v] = String(d.skin).split(':'); (s.settings as any)[k === 'boat' ? 'boatSkin' : 'charSkin'] = v; persist(s); (this.g as any).applySkins?.(); return this.show('gear'); }
    if (d.tg) { this.target = d.tg; return this.show('gear'); }
    if (d.meth) { this.method = d.meth; this.target = ''; return this.show('gear'); }
    if (d.slot) { this.slot = d.slot; return this.show('gear'); }
    if (d.eq) {
      const e = s.equip as any; e[d.eq] = d.eq === 'sinker' ? Number(d.id) : d.id;
      if (d.eq === 'rig') { const rig = RIGS.find(r => r.id === d.id)!; const bait = BAITS.find(b => b.id === e.bait)!; if (!rigAccepts(rig, bait)) { const nb = BAITS.find(b => s.owned.includes(b.id) && rigAccepts(rig, b)); if (nb) e.bait = nb.id; } }
      persist(s); return this.show('gear');
    }
    if (d.shop) { this.shopTab = d.shop; return this.show('shop'); }
    if (d.buy) { const it = ALL_ITEMS[d.buy]; if (it && s.money >= it.price) { s.money -= it.price; s.owned.push(it.id); persist(s, true); sfx.coin(); } return this.show('shop'); }
    if (d.buys) { const h = Number(d.buys); if (s.money >= SINKER_PRICE[h]) { s.money -= SINKER_PRICE[h]; s.sinkers.push(h); s.sinkers.sort((a, b) => a - b); persist(s, true); sfx.coin(); } return this.show('shop'); }
    if (d.dex) { this.dexSel = d.dex; return this.show('dex'); }
    if (d.claim) { const m = MISSIONS.find(x => x.id === d.claim)!; if (s.missions[m.id] !== 2) { s.missions[m.id] = 2; s.money += m.reward; persist(s, true); sfx.mission(); } return this.show('missions'); }
    if ((d as any).fbk) { this.el.querySelectorAll('#fbKind button').forEach(b => b.classList.toggle('on', b === (e.target as HTMLElement).closest('button'))); return; }
    if (d.set) {
      const v = d.v === 'true' ? true : d.v === 'false' ? false : isNaN(Number(d.v)) ? d.v : Number(d.v);
      (s.settings as any)[d.set] = v; persist(s, true); this.g.applySettings(); return this.show('settings');
    }
    switch (d.act) {
      case 'relax0': case 'relax1': s.settings.relax = d.act === 'relax1'; persist(s, true); return this.show('title');
      case 'inappX': s.counters.inappX = 1; persist(s, true); return this.show('title');
      case 'bkSave': {
        t.textContent = '저장 중…'; net.backupSave(rawSave()).then(c => { if (c) { this.show('backup'); } else { t.textContent = '실패 · 인터넷 확인 후 다시'; } }); return;
      }
      case 'bkLoad': {
        const v = window.prompt('백업 코드 6자리를 입력하세요'); if (!v) return;
        t.textContent = '불러오는 중…';
        net.backupLoad(v).then(r => {
          if (r === 'none') { t.textContent = '없는 코드예요'; return; } if (!r) { t.textContent = '실패 · 인터넷 확인 후 다시'; return; }
          this.confirm('기록 불러오기', '지금 이 기기의 기록이 <b>백업 코드의 기록으로 바뀝니다</b>. 계속할까요?', [['no', '취소', () => this.show('backup')], ['ok', '불러오기', () => { if (restoreRaw(r)) location.reload(); }]]);
        }); return;
      }
      case 'quick': { const id = (s as any).lastSpot || 'pier_tip'; this.prepQuickShow(id); return; }
      case 'again': { const id = (s as any).lastSpot || 'pier_tip'; this.hide(); this.g.quickStart(id); return; }
      case 'rodup': { const lv = s.counters.rodLv || 1; const c = rodCost(lv); if (lv < 10 && s.money >= c) { s.money -= c; s.counters.rodLv = lv + 1; persist(s, true); sfx.coin(); } return this.show('title'); }
      case 'detail': this.detail = !this.detail; return this.show('gear');
      case 'mode_easy': return;
      case 'mode_pro': return;
      case 'dprev': this.dateOff--; return this.show('map');
      case 'dnext': this.dateOff++; return this.show('map');
      case 'dm-30': this.dateOff -= 30; return this.show('map');
      case 'dm30': this.dateOff += 30; return this.show('map');
      case 'dm0': this.dateOff = 0; return this.show('map');
      case 'auto': this.autoGear(); return this.show('gear');
      case 'depart': { const l = LOC[this.selLoc]; this.hide(); (this.g as any).targetId = this.target; const dp = this.depart && this.depart !== 'now' && !l.departures.includes(this.depart as any) ? l.departures[0] : (this.depart || 'now'); this.g.startTrip(l.id, this.date(), dp, this.quickFlow && (dp === 'afternoon' || dp === 'now') && new Date().getHours() >= 15 && new Date().getHours() < 17 && this.s.settings.golden !== false && this.s.settings.mode === 'easy'); /* v78: 노을 연출은 오후 3~5시에만 — 아침 하늘이 노을로 보이던 문제 */ this.quickFlow = false; return; }
      case 'applyGear': (this.g as any).targetId = this.target; this.hide(); this.g.gearChanged(); this.g.resume(); return;
      case 'resume': this.hide(); this.g.resume(); return;
      case 'gearTrip': this.selLoc = this.g.tripEnv()!.loc.id; return this.show('gear');
      case 'endTrip': return this.confirm('입항할까요?', '오늘 낚시를 마치고 항구로 돌아갑니다. 쿨러에 담은 고기는 모두 기록돼요.', [['no', '더 낚을래요', () => { }], ['yes', '입항하기', () => this.g.endTrip()]]);
      case 'dexclaim': { const g = Number(d.g || 0); const goal = dexGoals().find(x => x[0] === g); if (goal && Object.keys(this.s.dex).length >= g && !this.s.counters['dexr_' + g]) { this.s.counters['dexr_' + g] = 1; this.s.money += goal[1]; persist(this.s, true); sfx.mission(); } return this.show('dex'); }
      case 'tourclaim': { const wk = weekKey(), mine = this.s.counters['tour_' + wk] || 0; const rk = standings(mine).findIndex(x => x.me); if (mine && rk >= 0 && rk < 3 && !this.s.counters['tourc_' + wk]) { this.s.counters['tourc_' + wk] = 1; this.s.money += TOUR_REWARD[rk]; persist(this.s, true); sfx.mission(); } return this.show('tour'); }
      case 'nick': {
        const v = window.prompt('랭킹에 보일 이름 (2~10자, 한글·영문·숫자)', net.myNick()); if (v === null) return;
        const r = net.setNick(v); if (r !== true) window.alert(r); return this.show('rank');
      }
      case 'dexcard': {
        const sp = SP[this.dexSel]; const dd = this.s.dex[this.dexSel]; if (!sp || !dd || t.dataset.busy) return;
        t.dataset.busy = '1'; const old = t.textContent; t.textContent = '카드 만드는 중…';
        let src = ''; try { src = this.g.bigThumb(sp); } catch { src = this.g.thumb(sp, false); }
        shareCatchCard({ imgSrc: src, name: sp.name, len: dd.bestLen, place: (LOC[dd.bestLoc]?.name || '바다') + ' · 내 최고 기록', date: dd.bestDate, rank: sp.rarity >= 4 ? 1 : 0, isNew: false }, `바다 손맛 ${sp.name} 내 최고 기록 ${dd.bestLen}cm! 🎣`)
          .then(r => { t.dataset.busy = ''; t.textContent = r === 'saved' ? '카드 저장됐어요!' : r === 'fail' ? '다시 눌러 주세요' : old; });
        return;
      }
      case 'dexback': this.dexSel = ''; return this.show('dex');
      case 'fbsend': {
        const kind = (this.el.querySelector('#fbKind .on') as HTMLElement | null)?.dataset.fbk || '개선';
        const t = ((this.el.querySelector('#fbText') as HTMLTextAreaElement | null)?.value || '').trim();
        const msg = `[바다 손맛 ${kind}]\n${t || '(내용을 적어 주세요)'}\n— ${navigator.userAgent.includes('iPhone') ? 'iPhone' : '기기'} · v40`;
        try { navigator.clipboard?.writeText(msg).catch(() => { }); } catch { /* 복사 실패해도 DM은 연다 */ }
        window.open('https://ig.me/m/soowan_jg', '_blank', 'noopener');
        return;
      }
      case 'howto': return this.howto();
      case 'replayTut': s.counters.simpleTut = 0; s.tutorial = false; persist(s, true); this.hide(); this.g.quickStart((s as any).lastSpot || 'pier_tip'); return;
      case 'install': return this.install();
      case 'reset': return this.confirm('정말 초기화할까요?', '보유 금액, 장비, 도감, 기록이 모두 지워지고 되돌릴 수 없어요.', [['no', '취소', () => { }], ['yes', '초기화', () => { this.g.resetAll(); this.show('title'); }]]);
    }
  }
}
