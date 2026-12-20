// 사운드 — 녹음 효과음(sfx/*.mp3, ElevenLabs 생성) + 절차적 합성(파일 로딩 전/실패 시 대체)
type Manifest = Record<string, { loop?: boolean; gain?: number; grains?: [number, number][] }>;
interface LoopCh { src: AudioBufferSourceNode; g: GainNode; on: number }

export class Sound {
  ctx: AudioContext | null = null;
  master!: GainNode; amb!: GainNode; fx!: GainNode;
  white!: AudioBuffer; brown!: AudioBuffer;
  waveF!: BiquadFilterNode; waveG!: GainNode; windF!: BiquadFilterNode; windG!: GainNode;
  engG!: GainNode; engF!: BiquadFilterNode; engO: OscillatorNode[] = []; genG!: GainNode;
  rainG!: GainNode; spoolG!: GainNode; spoolF!: BiquadFilterNode;
  vol = .8; sfxV = 1; ambV = 1; muted = false; tens = 0; t = 0;
  reelRate = 0; reelLoad = 0; reelPh = 0; dragRate = 0; dragPh = 0; spoolRate = 0; electric = 0;
  wind = 4; wave = .6; engine = 0; night = 0; rain = 0; nextGull = 8; nextSlap = 1;
  // 녹음 효과음
  buf: Record<string, AudioBuffer> = {}; man: Manifest = {}; loops: Record<string, LoopCh> = {}; ready = false;
  base = './sfx/';

  init() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const ctx: AudioContext = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : this.vol;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 3.5; comp.attack.value = .004; comp.release.value = .2;
    this.master.connect(comp); comp.connect(ctx.destination);
    this.amb = ctx.createGain(); this.amb.gain.value = this.ambV; this.amb.connect(this.master);
    this.fx = ctx.createGain(); this.fx.gain.value = this.sfxV; this.fx.connect(this.master);
    const n = ctx.sampleRate * 2;
    this.white = ctx.createBuffer(1, n, ctx.sampleRate); this.brown = ctx.createBuffer(1, n, ctx.sampleRate);
    const w = this.white.getChannelData(0), b = this.brown.getChannelData(0); let last = 0;
    for (let i = 0; i < n; i++) { const r = Math.random() * 2 - 1; w[i] = r; last = (last + 0.02 * r) / 1.02; b[i] = last * 3.5; }
    // 절차적 환경음 (대체용)
    const ws = this.noiseLoop(this.brown); this.waveF = ctx.createBiquadFilter(); this.waveF.type = 'lowpass'; this.waveF.frequency.value = 500;
    this.waveG = ctx.createGain(); this.waveG.gain.value = 0; ws.connect(this.waveF).connect(this.waveG).connect(this.amb);
    const wn = this.noiseLoop(this.white); this.windF = ctx.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 700; this.windF.Q.value = .6;
    this.windG = ctx.createGain(); this.windG.gain.value = 0; wn.connect(this.windF).connect(this.windG).connect(this.amb);
    const rn = this.noiseLoop(this.white); const rf = ctx.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 2500;
    this.rainG = ctx.createGain(); this.rainG.gain.value = 0; rn.connect(rf).connect(this.rainG).connect(this.amb);
    this.engF = ctx.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.frequency.value = 260;
    this.engG = ctx.createGain(); this.engG.gain.value = 0; this.engF.connect(this.engG).connect(this.amb);
    for (const [f, type, g] of [[46, 'sawtooth', .5], [92, 'square', .18], [23, 'sine', .6]] as [number, OscillatorType, number][]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; const og = ctx.createGain(); og.gain.value = g;
      o.connect(og).connect(this.engF); o.start(); this.engO.push(o);
    }
    const go = ctx.createOscillator(); go.frequency.value = 118; this.genG = ctx.createGain(); this.genG.gain.value = 0;
    const gf = ctx.createBiquadFilter(); gf.type = 'lowpass'; gf.frequency.value = 400; go.type = 'triangle'; go.connect(gf).connect(this.genG).connect(this.amb); go.start();
    const sn = this.noiseLoop(this.white); this.spoolF = ctx.createBiquadFilter(); this.spoolF.type = 'bandpass'; this.spoolF.frequency.value = 3200; this.spoolF.Q.value = 2;
    this.spoolG = ctx.createGain(); this.spoolG.gain.value = 0; sn.connect(this.spoolF).connect(this.spoolG).connect(this.fx);
    this.load();
  }
  private noiseLoop(buf: AudioBuffer) { const s = this.ctx!.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, Math.random() * 1.5); return s; }

  // ── 녹음 효과음 로딩 ──
  async load() {
    const ctx = this.ctx!;
    try {
      const r = await fetch(this.base + 'manifest.json', { cache: 'no-cache' }); if (r.ok) this.man = await r.json();
    } catch { /* 합성음 사용 */ }
    const names = Object.keys(this.man);
    await Promise.all(names.map(async nm => {
      try {
        const r = await fetch(this.base + nm + '.mp3'); if (!r.ok) return;
        const ab = await r.arrayBuffer();
        this.buf[nm] = await new Promise<AudioBuffer>((res, rej) => ctx.decodeAudioData(ab, res, rej));
      } catch { /* 이 파일만 절차음으로 대체 */ }
    }));
    this.synthFallback();
    const REPL: Record<string, string> = { waves: 'el_waves', engine_idle: 'el_engine', engine_run: 'el_engine' };
    for (const nm of Object.keys(this.man)) if (this.man[nm].loop && this.buf[nm] && !(REPL[nm] && this.buf[REPL[nm]])) {
      const src = ctx.createBufferSource(); src.buffer = this.buf[nm]; src.loop = true;
      const g = ctx.createGain(); g.gain.value = 0;
      src.connect(g).connect(['waves', 'wind', 'rain', 'engine_idle', 'engine_run', 'gulls', 'el_waves', 'el_gulls', 'el_engine'].includes(nm) ? this.amb : this.fx);
      src.start(0, Math.random() * this.buf[nm].duration * .9);
      this.loops[nm] = { src, g, on: 0 };
    }
    this.ready = true;
  }
  // ── 녹음 파일이 없을 때: 실제 릴 구조를 흉내 낸 합성 샘플 ──
  // 드랙 클릭 = 금속 폴(pawl)이 기어 이빨을 튕기는 소리(비조화 공진 4개 + 짧은 노이즈)
  // 릴 감기 = 핸들 1회전(약 0.4초)에 기어 이빨 맞물림 + 베어링 휘잉
  synthFallback() {
    const ctx = this.ctx!; const sr = ctx.sampleRate;
    const mk = (sec: number, fn: (d: Float32Array) => void) => { const b = ctx.createBuffer(1, Math.floor(sr * sec), sr); fn(b.getChannelData(0)); return b; };
    const click = (d: Float32Array, at: number, amp: number, tune: number, seed: number) => {
      const F = [3150, 4720, 6310, 8850].map(f => f * tune), D = [.006, .0042, .003, .0018], A = [.5, .36, .25, .16];
      const n = Math.floor(.03 * sr); let s = seed;
      for (let i = 0; i < n && at + i < d.length; i++) {
        const t = i / sr; s = (s * 16807) % 2147483647; const r = s / 2147483647 * 2 - 1;
        let v = r * Math.exp(-t / .0012) * .55;
        for (let k = 0; k < 4; k++) v += A[k] * Math.sin(6.2832 * F[k] * t + k) * Math.exp(-t / D[k]);
        d[at + i] += v * amp;
      }
    };
    if (!this.buf.drag_tick) {
      const N = 10, seg = .045; const gr: [number, number][] = [];
      this.buf.drag_tick = mk(N * seg, d => { for (let i = 0; i < N; i++) { click(d, Math.floor(i * seg * sr), .55 + (i % 3) * .1, .94 + i * .013, 1234 + i * 97); gr.push([i * seg, .03]); } });
      this.man.drag_tick = { gain: .9, grains: gr };
    }
    if (!this.buf.drag_scream) {
      // 빠르게 미끄러질 때: 초당 ~45클릭이 겹치며 '지이이익'
      this.buf.drag_scream = mk(2, d => { let t = 0, i = 0; while (t < 1.97) { click(d, Math.floor(t * sr), .5 + Math.sin(i * 1.7) * .08, .97 + (i % 5) * .012, 99 + i); t += 1 / 45 * (.9 + ((i * 7919) % 100) / 500); i++; }
        for (let j = 0; j < d.length; j++) d[j] += Math.sin(6.2832 * 1180 * j / sr) * .03 * (1 + Math.sin(6.2832 * 45 * j / sr)); });
      this.man.drag_scream = { loop: true, gain: .8 };
    }
    if (!this.buf.reel_crank) {
      // 핸들 1회전 0.42초: 메인기어 이빨 18개 맞물림(부드러운 틱) + 피니언 휘잉(배음) + 레벨와인드 미세 클릭
      const rev = .42; this.buf.reel_crank = mk(rev * 4, d => {
        let s = 7; for (let j = 0; j < d.length; j++) {
          const t = j / sr; const ph = (t / rev) % 1; s = (s * 16807) % 2147483647; const r = s / 2147483647 * 2 - 1;
          const tooth = Math.pow(Math.abs(Math.sin(Math.PI * 18 * t / rev)), 18);
          d[j] = Math.sin(6.2832 * 18 / rev * 6 * t) * .06 * (.6 + .4 * Math.sin(6.2832 * ph)) + Math.sin(6.2832 * 18 / rev * 12 * t) * .03 + Math.sin(6.2832 * 18 / rev * 3 * t) * .025 + r * .012 * (.4 + tooth) + tooth * r * .045;
        }
        for (let k = 0; k < 16; k++) click(d, Math.floor(k * rev / 4 * sr), .1, .62, 500 + k);
      });
      this.man.reel_crank = { loop: true, gain: .9 };
    }
    if (!this.buf.reel_load) {
      // 큰 부하: 기어가 눌리며 낮게 '그르르' + 원줄 삐걱
      this.buf.reel_load = mk(1.6, d => { let s = 11; for (let j = 0; j < d.length; j++) { const t = j / sr; s = (s * 16807) % 2147483647; const r = s / 2147483647 * 2 - 1;
        d[j] = (Math.sin(6.2832 * 140 * t) * .12 + Math.sin(6.2832 * 283 * t + Math.sin(t * 40) * .6) * .08) * (.6 + .4 * Math.sin(6.2832 * 43 * t)) + r * .05 * (.5 + .5 * Math.sin(6.2832 * 21 * t)); } });
      this.man.reel_load = { loop: true, gain: .7 };
    }
  }
  has(nm: string) { return !!this.buf[nm]; }
  // 원샷 재생: 전체 또는 grains 중 하나
  play(nm: string, gain = 1, rate = 1, when = 0, grain?: number): boolean {
    const ctx = this.ctx, b = this.buf[nm]; if (!ctx || !b) return false;
    const t0 = ctx.currentTime + when;
    const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = gain * (this.man[nm]?.gain ?? 1);
    s.connect(g).connect(this.fx);
    const gr = this.man[nm]?.grains;
    if (grain !== undefined && gr && gr.length) {
      const [st, du] = gr[((grain % gr.length) + gr.length) % gr.length];
      g.gain.setValueAtTime(gain * (this.man[nm]?.gain ?? 1), t0); g.gain.setTargetAtTime(0, t0 + du / rate * .7, du / rate * .15);
      s.start(t0, st, du / rate * 1.4 + .01);
    } else s.start(t0);
    return true;
  }
  private loopTo(nm: string, gain: number, rate = 1, tc = .08) {
    const L = this.loops[nm]; const ctx = this.ctx; if (!L || !ctx) return;
    L.g.gain.setTargetAtTime(gain * (this.man[nm]?.gain ?? 1), ctx.currentTime, tc);
    L.src.playbackRate.setTargetAtTime(rate, ctx.currentTime, tc);
    L.on = gain;
  }
  setVolume(v: number) { this.vol = v; this.applyMix(); }
  // 전체 음량 · 효과음 · 배경음 · 음소거 (설정 화면)
  setMix(master: number, sfxV: number, ambV: number, muted: boolean) { this.vol = master; this.sfxV = sfxV; this.ambV = ambV; this.muted = muted; this.applyMix(); }
  private applyMix() {
    const c = this.ctx; if (!c || !this.master) return; const t = c.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.vol, t, .03);
    this.fx.gain.setTargetAtTime(this.sfxV, t, .03); this.amb.gain.setTargetAtTime(this.ambV, t, .03);
  }
  setTension(x: number) { this.tens = Math.max(0, Math.min(1, x)); }

  burst(freq: number, q: number, dur: number, gain: number, type: BiquadFilterType = 'bandpass', when = 0, buf?: AudioBuffer) {
    const ctx = this.ctx; if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const s = ctx.createBufferSource(); s.buffer = buf || this.white;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + Math.min(.005, dur * .2)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g).connect(this.fx); s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + .02);
  }
  tone(freq: number, dur: number, gain: number, type: OscillatorType = 'sine', when = 0, slide = 0) {
    const ctx = this.ctx; if (!ctx) return; const t0 = ctx.currentTime + when;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t0); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t0 + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + .01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.fx); o.start(t0); o.stop(t0 + dur + .05);
  }
  private rnd(a: number, b: number) { return a + Math.random() * (b - a); }
  // ── 효과음 ──
  click() { if (!this.play('el_click', .7, this.rnd(.95, 1.08)) && !this.play('ui_click', .6, this.rnd(.95, 1.08))) this.burst(2400, 3, .04, .18); }
  tick(str = 1) { this.burst(900, 4, .06, .5 * str); this.tone(160, .09, .35 * str, 'sine', 0, -60); }
  thump(str = 1) { if (str >= 1.2 && this.play('strike', Math.min(1, .5 * str), this.rnd(.92, 1.06))) { this.tone(70, .25, .35 * str, 'sine', 0, -30); return; } this.tone(90, .22, .6 * str, 'sine', 0, -40); this.burst(300, 1, .15, .3 * str, 'lowpass'); }
  bottom() { if (!this.play('sinker_bottom', .9, this.rnd(.92, 1.08))) { this.tone(120, .12, .5, 'triangle', 0, -50); this.burst(600, 2, .08, .25); } }
  clutch() { if (!this.play('clutch', .9, this.rnd(.95, 1.05))) this.burst(1800, 5, .05, .3); }
  cast() { if (!this.play('el_cast', .9, this.rnd(.97, 1.05)) && !this.play('cast', .9, this.rnd(.95, 1.05))) this.burst(1500, 1, .5, .25, 'bandpass'); }
  plop() { if (!this.play('el_splash', .85, this.rnd(.95, 1.08)) && !this.play('plop', .8, this.rnd(.9, 1.1))) this.splash(.4); }
  splash(size = 1) {
    if (size < .6 && this.play(Math.random() < .5 && this.has('splash_s') ? 'splash_s' : 'plop', .5 + size, this.rnd(.85, 1.1))) return;
    if (size >= .6 && size < 1.15 && Math.random() < .5 && this.play('splash_m', Math.min(1.1, .5 + size * .4), this.rnd(.9, 1.1))) return;
    if (size >= 1.15 && (this.play('el_jump', Math.min(1.1, .6 + size * .3), this.rnd(.95, 1.05)) || this.play('jump', Math.min(1.2, .6 + size * .35), this.rnd(.9, 1.05)))) return;
    if (this.play('thrash', Math.min(1.1, .45 + size * .4), this.rnd(.9, 1.1))) return;
    this.burst(900, .7, .35 + size * .3, .55 * Math.min(1.6, size), 'lowpass');
    this.burst(2600, 1, .25 + size * .2, .3 * Math.min(1.5, size), 'bandpass', .03);
  }
  flop() {
    if (this.has('flop')) { const n = this.man.flop?.grains?.length || 0; if (n) { for (let i = 0; i < 3; i++) this.play('flop', this.rnd(.6, 1), this.rnd(.9, 1.15), i * this.rnd(.1, .16), Math.floor(Math.random() * n)); } else this.play('flop', .8); return; }
    for (let i = 0; i < 4; i++) { this.burst(700 + Math.random() * 400, 1.5, .07, .35, 'bandpass', i * .11 + Math.random() * .05); this.tone(140, .06, .2, 'sine', i * .11); }
  }
  squish() { if (!this.play('squish', .9, this.rnd(.9, 1.1))) { this.burst(400, 6, .2, .35, 'bandpass'); this.burst(250, 4, .25, .25, 'bandpass', .12); } }
  snap() { if (!this.play('snap', 1)) { this.burst(5000, 1, .08, .8, 'highpass'); this.tone(1800, .12, .25, 'square', 0, -1500); } }
  net() { if (!this.play('net', .95)) { this.burst(1200, .8, .3, .4, 'lowpass'); this.splash(1.3); } }
  cooler() { if (!this.play('cooler', .9)) this.thump(.5); }
  coin() { if (this.play('el_coin', .8, this.rnd(.97, 1.04)) || this.play('coins', .8, this.rnd(.96, 1.04))) return; this.tone(1320, .12, .22, 'triangle'); this.tone(1760, .2, .2, 'triangle', .08); }
  fanfare() { if (!this.play('win_fanfare', .9)) this.mission(); }
  bossWarn() { if (!this.play('boss_warn', 1)) this.horn(2); }
  bigSplash(g = 1) { if (!this.play('big_splash', g, this.rnd(.9, 1.05))) this.splash(2); }
  lastRoar = 0;
  bossVoice(id: string, g = 1) { const c = this.ctx; if (!c || c.currentTime - this.lastRoar < 4) return; this.lastRoar = c.currentTime; if (id === 'bluewhale') this.play('whale_call', g, this.rnd(.92, 1.02)); else if (id === 'kraken') this.play('kraken_roar', g, this.rnd(.9, 1.05)); else this.play('big_splash', .5 * g, .8); }
  hookset() { if (!this.play('el_hookset', 1, this.rnd(.97, 1.06)) && !this.play('hookset', 1, this.rnd(.95, 1.08))) { this.burst(3500, 2, .12, .5, 'bandpass'); this.tone(240, .1, .3, 'sine', 0, -120); } }
  bite() { this.play('el_bite', .85, this.rnd(.97, 1.04)); }
  success() { this.play('el_success', .85); }
  fail() { this.play('el_fail', .85); }
  levelUp() { if (!this.play('el_levelup', .95)) this.mission(); }
  ink() { if (!this.play('ink', .9, this.rnd(.9, 1.1))) { this.burst(500, 3, .4, .45, 'bandpass'); this.burst(200, 2, .3, .3, 'lowpass', .1); } }
  horn(n = 1) {
    if (this.has('horn')) { for (let i = 0; i < n; i++) this.play('horn', .75, 1, i * 1.25, 0); return; }
    for (let i = 0; i < n; i++) { this.tone(392, .55, .28, 'square', i * .75); this.tone(196, .55, .2, 'sawtooth', i * .75); }
  }
  gullK = 1;
  rockCrash(gain: number) { if (!this.play('rock_crash', gain, this.rnd(.88, 1.1))) { this.tone(70, .5, .5 * gain, 'sine', 0, -30); this.burst(900, .5, 1.4, .45 * gain, 'lowpass'); } }
  drip() { if (!this.play('drip', .85, this.rnd(.95, 1.05))) { for (let i = 0; i < 6; i++) this.burst(2600 + Math.random() * 1500, 8, .03, .12, 'bandpass', i * .09 + Math.random() * .05); } }
  gull() {
    if (this.has('gulls')) { this.play('gulls', this.rnd(.25, .5), this.rnd(.92, 1.08)); return; }
    for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) this.tone(1900 + Math.random() * 400, .22, .05, 'triangle', i * .26, -900);
  }
  // 선장 확성기 음성 (파일이 있을 때만). 확성기처럼 중역만 살리고 살짝 찌그러뜨림
  lastVoice = 0; uw = false; bossOn = false;
  voice(nm: string, when = 0) {
    const ctx = this.ctx, b = this.buf[nm]; if (!ctx || !b) return;
    if (ctx.currentTime - this.lastVoice < 2.5) return; this.lastVoice = ctx.currentTime + when;
    const t0 = ctx.currentTime + when; const s = ctx.createBufferSource(); s.buffer = b;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 320;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3800;
    const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 1700; pk.gain.value = 5; pk.Q.value = 1;
    const ws = ctx.createWaveShaper(); const c = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; c[i] = Math.tanh(x * 1.8) / Math.tanh(1.8); } ws.curve = c;
    const g = ctx.createGain(); g.gain.value = .9 * (this.man[nm]?.gain ?? 1);
    s.connect(hp).connect(pk).connect(ws).connect(lp).connect(g).connect(this.fx); s.start(t0);
  }
  navStart() { [660, 880].forEach((f, i) => this.tone(f, .18, .16, 'sine', i * .1)); }
  arrive() { if (!this.play('ship_bell', .8)) [523, 659, 784].forEach((f, i) => this.tone(f, .28, .18, 'triangle', i * .12)); }
  lampOn() { this.play('lamp_on', .8); }
  warn() { if (!this.play('alert', .6)) { this.tone(980, .08, .12, 'square'); this.tone(980, .08, .12, 'square', .14); } }
  mission() { if (this.play('chime', .8)) return; [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, .25, .18, 'triangle', i * .09)); }

  setReel(rate: number, load = 0) { this.reelRate = rate; this.reelLoad = load; }   // rate: 초당 클릭(손잡이 속도), load: 0~1 원줄 부하
  setElectric(on: number) { this.electric = on; }
  setDrag(rate: number) { this.dragRate = rate; }
  setSpool(rate: number) { this.spoolRate = rate; }
  setEnv(wind: number, wave: number, engine: number, night: number, rain: number) { this.wind = wind; this.wave = wave; this.engine = engine; this.night = night; this.rain = rain; }

  update(dt: number) {
    const ctx = this.ctx; if (!ctx || ctx.state === 'closed' || (ctx.state !== 'running' && !(ctx as any).__offline)) return;
    this.t += dt; const t = this.t; const now = ctx.currentTime;
    const swell = 0.5 + 0.5 * Math.sin(t * 0.7) * Math.sin(t * 0.23 + 1);
    const gust = 0.6 + 0.4 * Math.sin(t * .37) * Math.sin(t * 1.3 + 2);
    const L = this.loops; const rec = (nm: string) => !!L[nm];
    // 환경음
    if (rec('uw_amb')) this.loopTo('uw_amb', this.uw ? .75 : 0, 1, .4);
    if (rec('boss_drums')) this.loopTo('boss_drums', this.bossOn ? .5 : 0, 1, .8);
    const wv = rec('el_waves') ? 'el_waves' : 'waves';
    if (rec(wv)) { this.loopTo(wv, (.45 + this.wave * .35) * (.7 + swell * .45), .92 + this.wave * .05, .5); this.waveG.gain.setTargetAtTime(0, now, .3); }
    else { this.waveG.gain.setTargetAtTime((0.22 + this.wave * 0.22) * (0.55 + swell * 0.6), now, .3); this.waveF.frequency.setTargetAtTime(280 + swell * 500 + this.wave * 120, now, .3); }
    if (rec('wind')) { this.loopTo('wind', Math.min(.75, Math.max(0, this.wind - 2) * .06 * gust), .9 + gust * .15, .6); this.windG.gain.setTargetAtTime(0, now, .3); }
    else { this.windG.gain.setTargetAtTime(Math.min(.3, this.wind * 0.012 * gust), now, .4); this.windF.frequency.setTargetAtTime(400 + this.wind * 60 * gust, now, .4); }
    if (rec('rain')) { this.loopTo('rain', this.rain * .7, 1, .8); this.rainG.gain.setTargetAtTime(0, now, .3); }
    else this.rainG.gain.setTargetAtTime(this.rain * .12, now, .5);
    if (rec('el_engine')) {
      const run = Math.max(0, Math.min(1, (this.engine - .2) / .8));
      this.loopTo('el_engine', this.engine > .05 ? .32 + run * .5 : 0, .9 + run * .3, .6);
      this.engG.gain.setTargetAtTime(0, now, .3);
    } else if (rec('engine_idle') && rec('engine_run')) {
      const run = Math.max(0, Math.min(1, (this.engine - .2) / .8));
      this.loopTo('engine_idle', this.engine > .05 ? (1 - run) * .55 + .12 : 0, 1, .6);
      this.loopTo('engine_run', run * .8, .9 + run * .12, .8);
      this.engG.gain.setTargetAtTime(0, now, .3);
    } else { this.engG.gain.setTargetAtTime(this.engine * .32, now, .5); for (const o of this.engO) o.detune.setTargetAtTime(this.engine * 300, now, .6); }
    this.genG.gain.setTargetAtTime(this.night * .03, now, .8);
    // 선체 철썩임 (절차음 보강)
    this.nextSlap -= dt; if (this.nextSlap < 0) { this.nextSlap = this.rnd(1.5, 5) / (.5 + this.wave); if (!rec('waves')) this.burst(500 + Math.random() * 300, .8, .4, .12 + this.wave * .06, 'lowpass'); }
    // 줄 풀림(스풀 프리)
    if (rec('freespool')) { this.loopTo('freespool', Math.min(.9, this.spoolRate * .3), .8 + Math.min(.5, this.spoolRate * .1), .05); this.spoolG.gain.setTargetAtTime(0, now, .05); }
    else { this.spoolG.gain.setTargetAtTime(Math.min(.12, this.spoolRate * .025), now, .05); this.spoolF.frequency.setTargetAtTime(1800 + this.spoolRate * 300, now, .05); }
    // ── 릴 감기 ── 손잡이 속도 → 재생 속도, 부하 → 기어 긁힘
    const crank = this.reelRate > 0 ? Math.min(1, (this.reelRate - 6) / 30) : 0;
    if (rec('reel_crank')) {
      const on = this.reelRate > 0 ? 1 : 0; const ld = Math.min(1, this.reelLoad);
      this.loopTo('reel_crank', on * (.55 + crank * .4) * (1 - ld * .45), .78 + crank * .55, .04);
      if (rec('reel_load')) this.loopTo('reel_load', on * ld * (.5 + crank * .4), .85 + crank * .3, .06);
    } else {
      this.reelPh += this.reelRate * dt;
      while (this.reelPh >= 1) { this.reelPh -= 1; this.burst(2600 + Math.random() * 400, 8, .025, .09); }
      if (this.reelRate > 0 && Math.random() < dt * 2) this.tone(620 + this.reelRate * 6, .12, .02, 'triangle');
    }
    if (rec('electric')) this.loopTo('electric', this.electric * .7, .85 + this.electric * .25, .08);
    else if (this.electric > 0 && Math.random() < dt * 8) this.tone(900, .1, .015, 'sawtooth');
    // ── 드랙 ── 느릴 땐 '딸깍'을 미끄러지는 만큼 정확히, 빠르면 '지이이익' 비명
    const dr = this.dragRate * (1 + this.tens * 1.1); const scream = Math.max(0, Math.min(1, (dr - 14) / 16));
    if (rec('drag_scream')) this.loopTo('drag_scream', scream * (.55 + Math.min(.45, (dr - 14) / 60)), .8 + Math.min(.5, dr / 90), .05);
    this.dragPh += dr * dt * (1 - scream);
    const tickGr = this.man.drag_tick?.grains?.length || 0;
    let k = 0; while (this.dragPh >= 1 && k++ < 8) {
      this.dragPh -= 1;
      if (this.has('el_dragclick')) this.play('el_dragclick', this.rnd(.45, .75) * (.8 + this.tens * .5), this.rnd(.95, 1.15) + this.tens * .2, k * .012 + Math.random() * .01);
      else if (tickGr) this.play('drag_tick', this.rnd(.95, 1.35), this.rnd(.92, 1.12), k * .012 + Math.random() * .01, Math.floor(Math.random() * tickGr));
      else this.burst(4200 + Math.random() * 800, 10, .02, .22);
    }
    if (dr <= 0) this.dragPh = 0;
    if (!rec('drag_scream') && scream > 0) { /* 녹음 없으면 위의 절차 클릭이 담당 */ this.dragPh += dr * dt * scream; }
    // 갈매기 (녹음 루프가 있으면 낮에 엔진이 꺼져 있을 때만 은은하게)
    if (rec('el_gulls')) this.loopTo('el_gulls', this.night < .5 && this.engine < .2 ? .34 : 0, 1, 1.2);
    // 줄 팽팽함 소리: 긴장도가 오르면 커지고 음이 높아짐
    if (rec('el_tension')) { const x = this.tens; this.loopTo('el_tension', x > .3 ? Math.min(.75, (x - .3) * 1.1) : 0, .85 + x * .45, .12); }
    if (!rec('el_gulls') && this.night < .5 && this.engine < .2) { this.nextGull -= dt; if (this.nextGull < 0) { this.nextGull = (12 + Math.random() * 25) / this.gullK; this.gull(); } }
  }
}
export const sfx = new Sound();

// 진동: 안드로이드는 navigator.vibrate, 아이폰(Safari 17.4+)은 숨은 스위치 체크박스를 눌러 시스템 햅틱을 낸다.
let hapLab: HTMLLabelElement | null = null; let hapT = 0;
function iosTick() {
  try {
    if (!hapLab) {
      const l = document.createElement('label'); l.setAttribute('aria-hidden', 'true'); l.style.cssText = 'position:fixed;left:-60px;top:0;width:40px;height:40px;opacity:0;pointer-events:none';
      const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1; l.appendChild(i); document.body.appendChild(l); hapLab = l;
    }
    hapLab.click();
  } catch { /* 무시 */ }
}
export function vibrate(on: boolean, p: number | number[]) {
  if (!on) return;
  const nv = (navigator as any).vibrate;
  const BOOST = 2.2;   // 진동 세기: 안드로이드는 길이를 늘려 더 세게
  if (typeof nv === 'function') {
    const q = Array.isArray(p) ? p.map((v, k) => k % 2 === 0 ? Math.round(v * BOOST) : v) : Math.round(p * BOOST);
    try { nv.call(navigator, q); } catch { /* 무시 */ } return;
  }
  const now = performance.now(); if (now - hapT < 30) return; hapT = now;
  // 아이폰은 세기 조절이 안 돼서, 짧은 틱을 연달아 눌러 강하게 느끼게 한다.
  const tot = Array.isArray(p) ? p.reduce((a, b, k) => a + (k % 2 === 0 ? b : 0), 0) : p;
  const n = tot < 20 ? 2 : tot < 50 ? 3 : tot < 120 ? 5 : 8;
  for (let i = 0; i < n; i++) setTimeout(iosTick, i * 45);
}
