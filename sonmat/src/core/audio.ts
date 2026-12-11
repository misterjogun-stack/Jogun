// 절차적 사운드 — 파도·바람·엔진·릴·드랙·입질·물보라 (외부 파일 없음)
export class Sound {
  ctx: AudioContext | null = null;
  master!: GainNode; amb!: GainNode;
  white!: AudioBuffer; brown!: AudioBuffer;
  waveF!: BiquadFilterNode; waveG!: GainNode; windF!: BiquadFilterNode; windG!: GainNode;
  engG!: GainNode; engF!: BiquadFilterNode; engO: OscillatorNode[] = []; genG!: GainNode;
  rainG!: GainNode; spoolG!: GainNode; spoolF!: BiquadFilterNode;
  vol = .8; t = 0;
  reelRate = 0; reelPh = 0; dragRate = 0; dragPh = 0; spoolRate = 0;
  wind = 4; wave = .6; engine = 0; night = 0; rain = 0; nextGull = 8;

  init() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const ctx: AudioContext = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain(); this.master.gain.value = this.vol; this.master.connect(ctx.destination);
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.disconnect(); this.master.connect(comp); comp.connect(ctx.destination);
    this.amb = ctx.createGain(); this.amb.gain.value = 1; this.amb.connect(this.master);
    const n = ctx.sampleRate * 2;
    this.white = ctx.createBuffer(1, n, ctx.sampleRate); this.brown = ctx.createBuffer(1, n, ctx.sampleRate);
    const w = this.white.getChannelData(0), b = this.brown.getChannelData(0); let last = 0;
    for (let i = 0; i < n; i++) { const r = Math.random() * 2 - 1; w[i] = r; last = (last + 0.02 * r) / 1.02; b[i] = last * 3.5; }
    // 파도
    const ws = this.loop(this.brown); this.waveF = ctx.createBiquadFilter(); this.waveF.type = 'lowpass'; this.waveF.frequency.value = 500;
    this.waveG = ctx.createGain(); this.waveG.gain.value = .5; ws.connect(this.waveF).connect(this.waveG).connect(this.amb);
    // 바람
    const wn = this.loop(this.white); this.windF = ctx.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 700; this.windF.Q.value = .6;
    this.windG = ctx.createGain(); this.windG.gain.value = .05; wn.connect(this.windF).connect(this.windG).connect(this.amb);
    // 비
    const rn = this.loop(this.white); const rf = ctx.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 2500;
    this.rainG = ctx.createGain(); this.rainG.gain.value = 0; rn.connect(rf).connect(this.rainG).connect(this.amb);
    // 엔진 (디젤)
    this.engF = ctx.createBiquadFilter(); this.engF.type = 'lowpass'; this.engF.frequency.value = 260;
    this.engG = ctx.createGain(); this.engG.gain.value = 0; this.engF.connect(this.engG).connect(this.amb);
    for (const [f, type, g] of [[46, 'sawtooth', .5], [92, 'square', .18], [23, 'sine', .6]] as [number, OscillatorType, number][]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; const og = ctx.createGain(); og.gain.value = g;
      o.connect(og).connect(this.engF); o.start(); this.engO.push(o);
    }
    const lfo = ctx.createOscillator(); lfo.frequency.value = 11; const lg = ctx.createGain(); lg.gain.value = .25; lfo.connect(lg).connect(this.engG.gain); lfo.start();
    // 발전기 웅웅 (야간 집어등)
    const go = ctx.createOscillator(); go.frequency.value = 118; this.genG = ctx.createGain(); this.genG.gain.value = 0;
    const gf = ctx.createBiquadFilter(); gf.type = 'lowpass'; gf.frequency.value = 400; go.type = 'triangle'; go.connect(gf).connect(this.genG).connect(this.amb); go.start();
    // 줄 풀림 소리
    const sn = this.loop(this.white); this.spoolF = ctx.createBiquadFilter(); this.spoolF.type = 'bandpass'; this.spoolF.frequency.value = 3200; this.spoolF.Q.value = 2;
    this.spoolG = ctx.createGain(); this.spoolG.gain.value = 0; sn.connect(this.spoolF).connect(this.spoolG).connect(this.master);
  }
  private loop(buf: AudioBuffer) { const s = this.ctx!.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = Math.random(); s.start(0, Math.random() * 1.5); return s; }
  setVolume(v: number) { this.vol = v; if (this.master) this.master.gain.value = v; }

  burst(freq: number, q: number, dur: number, gain: number, type: BiquadFilterType = 'bandpass', when = 0, buf?: AudioBuffer) {
    const ctx = this.ctx; if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const s = ctx.createBufferSource(); s.buffer = buf || this.white;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + Math.min(.005, dur * .2)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f).connect(g).connect(this.master); s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + .02);
  }
  tone(freq: number, dur: number, gain: number, type: OscillatorType = 'sine', when = 0, slide = 0) {
    const ctx = this.ctx; if (!ctx) return; const t0 = ctx.currentTime + when;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t0); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t0 + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(gain, t0 + .01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(this.master); o.start(t0); o.stop(t0 + dur + .05);
  }
  // ── 효과음 ──
  click() { this.burst(2400, 3, .04, .18); }
  tick(str = 1) { this.burst(900, 4, .06, .5 * str); this.tone(160, .09, .35 * str, 'sine', 0, -60); }
  thump(str = 1) { this.tone(90, .22, .6 * str, 'sine', 0, -40); this.burst(300, 1, .15, .3 * str, 'lowpass'); }
  bottom() { this.tone(120, .12, .5, 'triangle', 0, -50); this.burst(600, 2, .08, .25); }
  splash(size = 1) {
    this.burst(900, .7, .35 + size * .3, .55 * Math.min(1.6, size), 'lowpass');
    this.burst(2600, 1, .25 + size * .2, .3 * Math.min(1.5, size), 'bandpass', .03);
  }
  flop() { for (let i = 0; i < 4; i++) { this.burst(700 + Math.random() * 400, 1.5, .07, .35, 'bandpass', i * .11 + Math.random() * .05); this.tone(140, .06, .2, 'sine', i * .11); } }
  squish() { this.burst(400, 6, .2, .35, 'bandpass'); this.burst(250, 4, .25, .25, 'bandpass', .12); }
  snap() { this.burst(5000, 1, .08, .8, 'highpass'); this.tone(1800, .12, .25, 'square', 0, -1500); }
  net() { this.burst(1200, .8, .3, .4, 'lowpass'); this.splash(1.3); }
  coin() { this.tone(1320, .12, .22, 'triangle'); this.tone(1760, .2, .2, 'triangle', .08); }
  hookset() { this.burst(3500, 2, .12, .5, 'bandpass'); this.tone(240, .1, .3, 'sine', 0, -120); }
  ink() { this.burst(500, 3, .4, .45, 'bandpass'); this.burst(200, 2, .3, .3, 'lowpass', .1); }
  horn(n = 1) { for (let i = 0; i < n; i++) { this.tone(392, .55, .28, 'square', i * .75); this.tone(196, .55, .2, 'sawtooth', i * .75); } }
  gull() {
    const ctx = this.ctx; if (!ctx) return;
    for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) this.tone(1900 + Math.random() * 400, .22, .05, 'triangle', i * .26, -900);
  }
  mission() { [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, .25, .18, 'triangle', i * .09)); }

  setReel(rate: number) { this.reelRate = rate; }   // 초당 클릭 수
  setDrag(rate: number) { this.dragRate = rate; }
  setSpool(rate: number) { this.spoolRate = rate; }
  setEnv(wind: number, wave: number, engine: number, night: number, rain: number) { this.wind = wind; this.wave = wave; this.engine = engine; this.night = night; this.rain = rain; }

  update(dt: number) {
    const ctx = this.ctx; if (!ctx || ctx.state !== 'running') return;
    this.t += dt; const t = this.t;
    const swell = 0.5 + 0.5 * Math.sin(t * 0.7) * Math.sin(t * 0.23 + 1);
    this.waveG.gain.setTargetAtTime((0.22 + this.wave * 0.22) * (0.55 + swell * 0.6), ctx.currentTime, .3);
    this.waveF.frequency.setTargetAtTime(280 + swell * 500 + this.wave * 120, ctx.currentTime, .3);
    const gust = 0.6 + 0.4 * Math.sin(t * .37) * Math.sin(t * 1.3 + 2);
    this.windG.gain.setTargetAtTime(Math.min(.3, this.wind * 0.012 * gust), ctx.currentTime, .4);
    this.windF.frequency.setTargetAtTime(400 + this.wind * 60 * gust, ctx.currentTime, .4);
    this.rainG.gain.setTargetAtTime(this.rain * .12, ctx.currentTime, .5);
    this.engG.gain.setTargetAtTime(this.engine * .32 + this.night * .0, ctx.currentTime, .5);
    for (const o of this.engO) o.detune.setTargetAtTime(this.engine * 300, ctx.currentTime, .6);
    this.genG.gain.setTargetAtTime(this.night * .035, ctx.currentTime, .8);
    this.spoolG.gain.setTargetAtTime(Math.min(.12, this.spoolRate * .025), ctx.currentTime, .05);
    this.spoolF.frequency.setTargetAtTime(1800 + this.spoolRate * 300, ctx.currentTime, .05);
    // 선체 철썩임
    if (Math.random() < dt * (0.25 + this.wave * .4)) this.burst(500 + Math.random() * 300, .8, .4, .12 + this.wave * .06, 'lowpass');
    // 릴 클릭
    this.reelPh += this.reelRate * dt;
    while (this.reelPh >= 1) { this.reelPh -= 1; this.burst(2600 + Math.random() * 400, 8, .025, .09); }
    if (this.reelRate > 0 && Math.random() < dt * 2) this.tone(620 + this.reelRate * 6, .12, .02, 'triangle');
    this.dragPh += this.dragRate * dt;
    let k = 0; while (this.dragPh >= 1 && k++ < 6) { this.dragPh -= 1; this.burst(4200 + Math.random() * 800, 10, .02, .22); }
    if (this.night < .5 && this.engine < .2) { this.nextGull -= dt; if (this.nextGull < 0) { this.nextGull = 10 + Math.random() * 25; this.gull(); } }
  }
}
export const sfx = new Sound();

export function vibrate(on: boolean, p: number | number[]) { if (!on) return; try { (navigator as any).vibrate?.(p); } catch { } }
