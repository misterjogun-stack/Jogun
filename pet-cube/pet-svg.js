// 기본 캐릭터: 코드로 그린 강아지.
// 몸의 값(몸 높이, 고개 기울기, 손 들기, 깡충 높이 …)을 시간에 따라 바꿔서 움직인다.
// 자세(서기·앉기·눕기)는 지금 모습에서 부드럽게 이어지므로, 동작 중간에 다른 말을 해도 튀지 않는다.
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const GROUND = 262, CX = 200;

  // 자세별 몸 모양
  const POSES = {
    stand: { bodyY: 186, bodyRx: 50, bodyRy: 46, legTop: 196, spread: 0, headY: 118, haunch: 0, tailY: 0 },
    sit:   { bodyY: 212, bodyRx: 56, bodyRy: 44, legTop: 218, spread: 0, headY: 146, haunch: 1, tailY: 26 },
    lie:   { bodyY: 243, bodyRx: 74, bodyRy: 24, legTop: 247, spread: 1, headY: 204, haunch: 0, tailY: 48 },
  };
  // 동작이 바꾸는 값의 기본
  const BASE = { x: 0, y: 0, scale: 1, flip: 1, opacity: 1, hop: 0, squash: 0, tilt: 0, turn: 0,
    earLift: 0, paw: 0, eyes: 0, happy: 0, wag: 1, walk: 0, stretch: 0 };

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = (u) => { u = clamp(u); return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; };
  const seg = (u, a, b) => clamp((u - a) / (b - a));            // u가 a→b 사이에서 0→1
  const hold = (u, a = 0.2, b = 0.8) => ease(seg(u, 0, a)) * (1 - ease(seg(u, b, 1)));  // 올라갔다 머물다 내려옴
  const lerp = (a, b, k) => a + (b - a) * k;

  // 동작: dur(초), poses(언제 어떤 자세로 몇 초 동안 바뀌는지), f(u: 0→1, t: 초) → 바꿀 값
  const ACTIONS = {
    tilt: { dur: 1.6, f: (u) => ({ tilt: 17 * hold(u, 0.22, 0.75), earLift: 0.7 * hold(u, 0.22, 0.75) }) },
    paw: { dur: 2.4, f: (u, t) => { const h = hold(u, 0.25, 0.75);
      return { paw: h + 0.05 * Math.sin(t * 18) * h, tilt: -7 * h, happy: 0.6 * h, earLift: 0.3 * h, wag: 1.6 }; } },
    lie_flat: { dur: 2.8, poses: [[0, 'lie', 0.7], [0.62, 'stand', 0.8]],
      f: (u) => ({ tilt: 6 * hold(u, 0.3, 0.6), happy: 0.3, earLift: -0.2 * hold(u) }) },
    jump: { dur: 1.5, f: (u) => {
      const air = seg(u, 0.2, 0.75);
      const hop = u > 0.2 && u < 0.75 ? 95 * Math.sin(Math.PI * air) : 0;
      const squash = u < 0.2 ? 0.12 * Math.sin(Math.PI * u / 0.2 * 0.5) : (u > 0.75 ? 0.12 * Math.sin(Math.PI * seg(u, 0.75, 1)) : -0.06);
      return { hop, squash, earLift: hop > 0 ? 1 : 0, happy: 1, wag: 2 }; } },
    greet: { dur: 2.8, fx: [[0.08, 'heart'], [0.38, 'heart'], [0.68, 'heart']], f: (u) => ({
      hop: u < 0.9 ? 28 * Math.abs(Math.sin(Math.PI * 3 * u / 0.9)) : 0,
      happy: 1, wag: 2.4, earLift: 0.5, tilt: 5 * Math.sin(u * 12) }) },
    sit_down: { dur: 1.0, poses: [[0, 'sit', 0.9]], f: () => ({ wag: 0.6 }) },
    stand_up: { dur: 1.0, poses: [[0, 'stand', 0.9]], f: (u) => ({ earLift: 0.3 * u }) },
    lie_down: { dur: 3.4, poses: [[0.58, 'lie', 1.1]], f: (u) => {
      const k = ease(seg(u, 0.04, 0.58));                        // 제자리에서 한 바퀴
      const c = Math.cos(2 * Math.PI * k);
      return { flip: (c < 0 ? -1 : 1) * Math.max(0.25, Math.abs(c)), turn: Math.sin(2 * Math.PI * k), walk: u < 0.58 ? 0.8 : 0,
        eyes: ease(seg(u, 0.72, 1)), wag: 1 - u }; } },
    wake_up: { dur: 2.8, poses: [[0.5, 'stand', 1.0]], f: (u) => ({
      eyes: 1 - ease(seg(u, 0, 0.22)), stretch: hold(seg(u, 0.18, 0.55), 0.4, 0.6),
      happy: 0.8 * hold(seg(u, 0.05, 0.3)), earLift: 0.4 * seg(u, 0.7, 1), wag: u }) },
    walk_out: { dur: 3.0, f: (u) => ({ turn: ease(seg(u, 0, 0.15)), walk: 1, x: 560 * Math.pow(seg(u, 0.12, 1), 1.4),
      opacity: u > 0.98 ? 0 : 1 }) },
    walk_in: { dur: 3.0, f: (u) => ({ opacity: 1, turn: 1 - ease(seg(u, 0.8, 1)), walk: 1 - seg(u, 0.78, 0.9),
      x: -560 * (1 - ease(seg(u, 0, 0.8))) }) },
    run_to_me: { dur: 4.6, flash: 0.84, f: (u, t) => {
      const run = seg(u, 0.08, 0.75), leap = seg(u, 0.75, 0.92);
      const scale = u < 0.75 ? lerp(0.16, 1.15, Math.pow(run, 2.2)) : lerp(1.15, 3.4, ease(leap));
      return { scale, y: lerp(-78, 0, Math.pow(run, 1.6)) - 40 * Math.sin(Math.PI * leap),
        opacity: u < 0.08 ? 0 : (u < 0.14 ? seg(u, 0.08, 0.14) : 1 - seg(u, 0.82, 0.9)),
        walk: 2, hop: u < 0.75 ? 6 * Math.abs(Math.sin(t * 9)) : 0, happy: 1, wag: 2.6,
        earLift: 0.5 + 0.5 * Math.sin(t * 20) }; } },
    stroll: { dur: 10, f: (u) => ({ opacity: 1, turn: 1, walk: 1, scale: 0.6, y: 6, x: lerp(-620, 620, u), wag: 1.4 }) },
    burst: { dur: 7, fx: [[0.2, 'heart'], [0.35, 'heart'], [0.5, 'heart'], [0.65, 'heart']], f: (u) => {
      const inn = ease(seg(u, 0, 0.14)), out = ease(seg(u, 0.86, 1));
      return { scale: lerp(0.4, 1.3, inn) + 0.15 * out, y: 18 - 120 * (1 - inn), opacity: inn * (1 - out),
        hop: u > 0.14 && u < 0.86 ? 26 * Math.abs(Math.sin(Math.PI * 5 * seg(u, 0.14, 0.86))) : 0,
        happy: 1, wag: 2.6, earLift: 0.6, tilt: 6 * Math.sin(u * 20) }; } },
  };

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  class SvgPet {
    constructor(container) {
      this.container = container;
      this.colors = { fur: '#e9b879', light: '#fff4e3', ear: '#b8773f' };
      this.pose = { ...POSES.stand };
      this.trans = null;          // 자세 바뀌는 중
      this.loopName = 'stand';
      this.action = null;         // 지금 하는 한 번짜리 동작
      this.nextBlink = 2; this.blinkAt = -1;
      this.nextIdleTilt = 7; this.idleTiltAt = -10;
      this.nextZ = 0;
      this.build();
      this.t0 = performance.now();
      const frame = () => { this.render((performance.now() - this.t0) / 1000); requestAnimationFrame(frame); };
      requestAnimationFrame(frame);
    }

    build() {
      const svg = el('svg', { viewBox: '0 0 400 300', preserveAspectRatio: 'xMidYMax meet', class: 'pet-svg', 'aria-hidden': 'true' });
      this.svg = svg;
      const defs = el('defs', {}, svg);
      const rg = el('radialGradient', { id: 'floorGlow' }, defs);
      el('stop', { offset: '0', 'stop-color': '#f3a85d', 'stop-opacity': '0.2' }, rg);
      el('stop', { offset: '1', 'stop-color': '#f3a85d', 'stop-opacity': '0' }, rg);
      el('ellipse', { cx: CX, cy: GROUND + 4, rx: 150, ry: 26, fill: 'url(#floorGlow)', class: 'floor-glow' }, svg);
      this.shadow = el('ellipse', { cx: CX, cy: GROUND + 3, rx: 60, ry: 9, class: 'pet-shadow' }, svg);
      const g = this.g = el('g', {}, svg);
      this.tail = el('path', { d: 'M0 0 C 14 -6 26 -20 30 -40', class: 'fur-stroke', 'stroke-width': 13, 'stroke-linecap': 'round', fill: 'none' }, g);
      this.hauL = el('ellipse', { rx: 24, ry: 18, class: 'fur' }, g);
      this.hauR = el('ellipse', { rx: 24, ry: 18, class: 'fur' }, g);
      this.body = el('ellipse', { cx: CX, class: 'fur' }, g);
      this.chest = el('ellipse', { cx: CX, class: 'light' }, g);
      this.legL = el('rect', { width: 22, rx: 11, class: 'fur' }, g);
      this.pawL = el('ellipse', { rx: 13, ry: 8, class: 'light' }, g);
      this.legRg = el('g', {}, g);
      this.legR = el('rect', { width: 22, rx: 11, class: 'fur' }, this.legRg);
      this.pawR = el('ellipse', { rx: 13, ry: 8, class: 'light' }, this.legRg);
      this.pad = el('ellipse', { rx: 6, ry: 5, class: 'pad' }, this.legRg);
      const h = this.head = el('g', {}, g);
      this.earL = el('ellipse', { rx: 21, ry: 40, class: 'ear' }, h);
      this.earR = el('ellipse', { rx: 21, ry: 40, class: 'ear' }, h);
      el('ellipse', { cx: 0, cy: 0, rx: 66, ry: 57, class: 'fur' }, h);
      this.face = el('g', {}, h);
      const f = this.face;
      this.blushL = el('ellipse', { cx: -42, cy: 20, rx: 11, ry: 7, class: 'blush' }, f);
      this.blushR = el('ellipse', { cx: 42, cy: 20, rx: 11, ry: 7, class: 'blush' }, f);
      el('ellipse', { cx: 0, cy: 24, rx: 31, ry: 23, class: 'light' }, f);
      this.eyeL = el('ellipse', { cx: -25, cy: -6, rx: 7.5, ry: 9.5, class: 'eye' }, f);
      this.eyeR = el('ellipse', { cx: 25, cy: -6, rx: 7.5, ry: 9.5, class: 'eye' }, f);
      this.shineL = el('circle', { cx: -22.5, cy: -9.5, r: 2.6, class: 'shine' }, f);
      this.shineR = el('circle', { cx: 27.5, cy: -9.5, r: 2.6, class: 'shine' }, f);
      this.lidL = el('path', { d: 'M -33 -5 Q -25 3 -17 -5', class: 'lid' }, f);
      this.lidR = el('path', { d: 'M 17 -5 Q 25 3 33 -5', class: 'lid' }, f);
      this.tongue = el('ellipse', { cx: 0, cy: 38, rx: 7, ry: 0, class: 'tongue' }, f);
      el('path', { d: 'M -11 27 Q -5 35 0 27 Q 5 35 11 27', class: 'mouth' }, f);
      el('ellipse', { cx: 0, cy: 14, rx: 10.5, ry: 7.5, class: 'nose' }, f);
      this.fx = el('g', {}, svg);
      this.container.appendChild(svg);
      this.applyColors();
      // 세로 화면에서는 아이 쪽을 크게 보이게
      const fit = () => {
        const r = this.container.getBoundingClientRect();
        const tall = r.height > r.width * 0.9;
        svg.setAttribute('viewBox', tall ? '85 40 230 250' : '0 0 400 300');
      };
      fit();
      if (window.ResizeObserver) new ResizeObserver(fit).observe(this.container);
      else window.addEventListener('resize', fit);
    }

    setColors(c) { Object.assign(this.colors, c || {}); this.applyColors(); }
    applyColors() {
      const s = this.svg.style;
      s.setProperty('--fur', this.colors.fur);
      s.setProperty('--light', this.colors.light);
      s.setProperty('--ear', this.colors.ear);
    }

    show(v) { this.svg.style.display = v ? '' : 'none'; }

    // 반복 동작: stand(서서 숨쉬기·꼬리·가끔 갸웃) / sit / sleep / empty(빈 화면)
    loop(name) {
      this.cancelAction();
      this.loopName = name;
      const want = name === 'sit' ? 'sit' : name === 'sleep' ? 'lie' : name === 'stand' ? 'stand' : null;
      if (want) this.toPose(want, 0.5);
    }

    // 한 번 하는 동작. 끝나거나 다른 동작에 밀리면 끝난다 (밀리면 false)
    once(name) {
      const a = ACTIONS[name];
      if (!a) return Promise.resolve(true);
      this.cancelAction();
      return new Promise((resolve) => {
        this.action = { name, a, start: this.now(), resolve, posesDone: 0, fxDone: 0, flashed: false };
      });
    }

    cancelAction() {
      if (this.action) { const r = this.action.resolve; this.action = null; r(false); }
    }

    now() { return (performance.now() - this.t0) / 1000; }

    toPose(name, dur) {
      this.trans = { from: { ...this.pose }, to: POSES[name], start: this.now(), dur: Math.max(0.05, dur) };
    }

    spawn(kind) {
      const t = el('text', { x: CX + (Math.random() * 70 - 35), y: 70 + Math.random() * 20, class: 'fx fx-' + kind }, this.fx);
      t.textContent = kind === 'heart' ? '♥' : 'z';
      setTimeout(() => t.remove(), 2200);
    }

    render(t) {
      // 1) 동작 진행
      let o = { ...BASE };
      const loop = this.loopName;
      if (loop === 'empty') o.opacity = 0;
      if (loop === 'sit') { o.wag = 0.5; }
      if (loop === 'sleep') { o.eyes = 1; o.wag = 0; }
      // 서 있을 때 가끔 고개 갸웃
      if (loop === 'stand' && !this.action) {
        if (t > this.nextIdleTilt) { this.idleTiltAt = t; this.nextIdleTilt = t + 6 + Math.random() * 6; this.idleDir = Math.random() < 0.5 ? -1 : 1; }
        const k = (t - this.idleTiltAt) / 1.4;
        if (k >= 0 && k <= 1) o.tilt = 11 * this.idleDir * hold(k, 0.25, 0.7);
      }
      if (loop === 'sleep' && !this.action && t > this.nextZ) { this.spawn('z'); this.nextZ = t + 1.6; }

      const ac = this.action;
      if (ac) {
        const el2 = t - ac.start, u = clamp(el2 / ac.a.dur);
        const poses = ac.a.poses || [];
        while (ac.posesDone < poses.length && u >= poses[ac.posesDone][0]) {
          const [, p, d] = poses[ac.posesDone++]; this.toPose(p, d);
        }
        const fx = ac.a.fx || [];
        while (ac.fxDone < fx.length && u >= fx[ac.fxDone][0]) this.spawn(fx[ac.fxDone++][1]);
        if (ac.a.flash && !ac.flashed && u >= ac.a.flash) { ac.flashed = true; this.container.dispatchEvent(new CustomEvent('flash')); }
        Object.assign(o, ac.a.f(u, el2));
        if (u >= 1) { this.action = null; ac.resolve(true); }
      }

      // 2) 자세 섞기
      if (this.trans) {
        const k = ease((t - this.trans.start) / this.trans.dur);
        for (const key in this.trans.to) this.pose[key] = lerp(this.trans.from[key], this.trans.to[key], k);
        if (k >= 1) this.trans = null;
      }
      const p = this.pose;

      // 3) 그리기
      // 숨쉬기
      const breathe = Math.sin(t * (loop === 'sleep' ? 1.6 : 2.6)) * (loop === 'sleep' ? 0.035 : 0.02);
      const bodyRy = p.bodyRy * (1 + breathe) * (1 - 0.25 * o.stretch);
      const bodyRx = p.bodyRx * (1 + 0.22 * o.stretch);
      const walkL = o.walk ? Math.max(0, Math.sin(t * 10 * o.walk)) * 7 : 0;
      const walkR = o.walk ? Math.max(0, -Math.sin(t * 10 * o.walk)) * 7 : 0;
      const bob = o.walk ? Math.abs(Math.sin(t * 10 * o.walk)) * 3 : 0;
      const by = p.bodyY - bob;
      const flip = o.flip;

      const sx = o.scale * (1 + o.squash) * flip, sy = o.scale * (1 - o.squash);
      this.g.setAttribute('transform',
        `translate(${CX + o.x} ${GROUND + o.y - o.hop * o.scale}) scale(${sx} ${sy}) translate(${-CX} ${-GROUND})`);
      this.g.setAttribute('opacity', o.opacity);
      const shadowK = 1 / (1 + o.hop / 80);
      this.shadow.setAttribute('cx', CX + o.x);
      this.shadow.setAttribute('cy', GROUND + 3 + o.y);
      this.shadow.setAttribute('rx', (p.bodyRx + 12) * o.scale * shadowK);
      this.shadow.setAttribute('ry', 9 * o.scale * shadowK);
      this.shadow.setAttribute('opacity', o.opacity * 0.9);

      // 꼬리
      const wagSpeed = 7 + 5 * o.wag, wagAmp = 6 + 12 * o.wag;
      const wagA = Math.sin(t * wagSpeed) * wagAmp;
      const tx = CX + bodyRx * 0.62, ty = by - bodyRy * 0.35 + p.tailY * 0.4;
      this.tail.setAttribute('transform', `translate(${tx} ${ty}) rotate(${wagA + p.tailY})`);

      // 뒷다리(앉았을 때)
      const hk = p.haunch;
      this.hauL.setAttribute('cx', CX - bodyRx + 10); this.hauR.setAttribute('cx', CX + bodyRx - 10);
      this.hauL.setAttribute('cy', GROUND - 16); this.hauR.setAttribute('cy', GROUND - 16);
      this.hauL.setAttribute('ry', 18 * hk + 0.01); this.hauR.setAttribute('ry', 18 * hk + 0.01);
      this.hauL.setAttribute('opacity', hk); this.hauR.setAttribute('opacity', hk);

      // 몸
      this.body.setAttribute('cy', by); this.body.setAttribute('rx', bodyRx); this.body.setAttribute('ry', bodyRy);
      this.chest.setAttribute('cy', by + 6); this.chest.setAttribute('rx', bodyRx * 0.52); this.chest.setAttribute('ry', bodyRy * 0.72);

      // 앞다리
      const spread = 34 * p.spread;
      const lxL = CX - 22 - spread, lxR = CX + spread;
      const top = p.legTop - bob;
      const lenL = Math.max(14, GROUND - top - walkL), lenR = Math.max(14, GROUND - top - walkR);
      this.legL.setAttribute('x', lxL); this.legL.setAttribute('y', top); this.legL.setAttribute('height', lenL);
      this.pawL.setAttribute('cx', lxL + 11); this.pawL.setAttribute('cy', top + lenL - 5);
      this.legR.setAttribute('x', lxR); this.legR.setAttribute('y', top); this.legR.setAttribute('height', lenR);
      this.pawR.setAttribute('cx', lxR + 11); this.pawR.setAttribute('cy', top + lenR - 5);
      this.pad.setAttribute('cx', lxR + 11); this.pad.setAttribute('cy', top + lenR - 5);
      this.pad.setAttribute('opacity', o.paw > 0.5 ? 1 : 0);
      this.legRg.setAttribute('transform', `rotate(${-150 * o.paw} ${lxR + 11} ${top + 4})`);

      // 머리
      const headY = p.headY - bob - 18 * o.stretch;
      const headLift = o.paw * 6;
      this.head.setAttribute('transform', `translate(${CX + o.turn * 8} ${headY - headLift}) rotate(${o.tilt})`);
      const earA = 18 - 40 * o.earLift;
      this.earL.setAttribute('transform', `translate(-52 -14) rotate(${earA}) translate(0 22)`);
      this.earR.setAttribute('transform', `translate(52 -14) rotate(${-earA}) translate(0 22)`);
      this.face.setAttribute('transform', `translate(${o.turn * 16} 0)`);

      // 눈: 감기, 깜빡임
      if (t > this.nextBlink) { this.blinkAt = t; this.nextBlink = t + 2.5 + Math.random() * 3; }
      const blink = t - this.blinkAt < 0.14 ? 1 : 0;
      const shut = Math.max(o.eyes, blink, o.happy > 0.9 ? 0.0 : 0);
      const ry = 9.5 * (1 - shut);
      const showOpen = shut < 0.85;
      for (const e of [this.eyeL, this.eyeR]) { e.setAttribute('ry', Math.max(0.5, ry)); e.setAttribute('opacity', showOpen ? 1 : 0); }
      for (const s of [this.shineL, this.shineR]) s.setAttribute('opacity', shut < 0.4 ? 1 : 0);
      for (const l of [this.lidL, this.lidR]) l.setAttribute('opacity', showOpen ? 0 : 1);
      this.tongue.setAttribute('ry', 10 * o.happy);
      const blushO = 0.35 + 0.45 * o.happy;
      this.blushL.setAttribute('opacity', blushO); this.blushR.setAttribute('opacity', blushO);
    }
  }

  SvgPet.ACTIONS = Object.keys(ACTIONS);
  window.SvgPet = SvgPet;
})();
