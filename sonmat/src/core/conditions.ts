// 날짜·시간·물때·날씨·수온·출현 확률 계산
import { Location } from '../data/world';
import { SPECIES, Species, isClosed } from '../data/species';

export interface Weather {
  kind: 'clear' | 'cloudy' | 'overcast' | 'rain' | 'fog' | 'snow';
  label: string; wind: number; windDir: number; windLabel: string;
  wave: number; cloud: number; fog: number; rain: number; snow?: number; airTemp: number; warn: boolean;
}

export const SEA_TEMP: Record<string, number[]> = {
  west: [5, 4, 6, 10, 14, 19, 23, 26, 23, 19, 14, 9],
  south: [12, 11, 12, 14, 17, 20, 22, 25, 24, 20, 17, 14],
  far: [14, 13, 14, 16, 18, 21, 24, 27, 25, 22, 19, 16],
  east: [10, 9, 10, 12, 15, 18, 21, 24, 22, 19, 16, 13],
  jeju: [15, 14, 14, 16, 18, 21, 25, 27, 26, 23, 20, 17],
};

function hash(n: number): number { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
export function seeded(seed: number) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

export function dayIndex(d: Date): number { return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); }

// 월령(음력 나이, 0=그믐/삭)
export function lunarAge(d: Date, hour = 12): number {
  const ref = Date.UTC(2000, 0, 6, 18, 14);
  const t = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), hour) - 9 * 3600e3;
  const syn = 29.530588853;
  let a = ((t - ref) / 86400000) % syn; if (a < 0) a += syn; return a;
}
export function moonPhaseLabel(age: number): string {
  if (age < 1.5 || age > 28) return '그믐(삭)';
  if (age < 6.5) return '초승달'; if (age < 9) return '상현달'; if (age < 13.5) return '차오르는 달';
  if (age < 16.5) return '보름달'; if (age < 21) return '기우는 달'; if (age < 24) return '하현달'; return '그믐달';
}
// 물때 (8물때식 근사): 무시·1물~13물·조금
export function mulTtae(age: number): { label: string; strength: number } {
  const d = Math.floor(age + 0.5) % 15; // 0..14
  const n = (d + 7) % 15; // 음력 9일·24일 = 무시(0), 8일·23일 = 조금(14)
  const label = n === 0 ? '무시' : n === 14 ? '조금' : `${n}물`;
  const strength = 0.32 + 0.68 * (0.5 + 0.5 * Math.cos(2 * Math.PI * age / 14.765));
  return { label, strength };
}
// 조석 — 반일주조 (12.42시간)
export function tideAt(date: Date, hour: number, strength: number) {
  const age = lunarAge(date);
  const hw = (age * 0.8 + 3.2) % 12.42; // 만조 시각 근사 (월령에 따라 하루 48분씩 늦어짐)
  const ph = ((hour - hw) / 12.42) * Math.PI * 2;
  const level = Math.cos(ph);
  const flow = -Math.sin(ph);               // +들물 / -날물
  const speed = Math.abs(flow) * strength;
  let stage: string;
  if (Math.abs(flow) < 0.28) stage = level > 0 ? '만조 물돌이' : '간조 물돌이';
  else stage = flow > 0 ? '들물' : '날물';
  return { level, flow, speed, stage, slack: Math.abs(flow) < 0.28 };
}

const DIRS = ['북풍', '북동풍', '동풍', '남동풍', '남풍', '남서풍', '서풍', '북서풍'];
export function weatherFor(date: Date, loc: Location): Weather {
  const di = dayIndex(date);
  const r = seeded(di * 7919 + loc.id.length * 131 + loc.id.charCodeAt(0) * 17);
  r(); r();
  const m = date.getMonth();
  const winter = m <= 1 || m === 11, summer = m >= 5 && m <= 8, spring = m >= 2 && m <= 4;
  let roll = r();
  let kind: Weather['kind'] = roll < 0.42 ? 'clear' : roll < 0.68 ? 'cloudy' : roll < 0.84 ? 'overcast' : roll < 0.94 ? 'rain' : 'fog';
  if (spring && r() < 0.18) kind = 'fog'; // 봄 해무
  if (summer && kind === 'cloudy' && r() < .3) kind = 'rain';
  let wind = 1.5 + r() * 6 + (winter ? 3 : 0) + (kind === 'rain' ? 2.5 : 0) + (loc.sea === 'east' || loc.sea === 'jeju' ? 1 : 0);
  if (r() < 0.07) wind += 5; // 가끔 강풍
  wind = Math.round(wind * 10) / 10;
  const dirIdx = winter ? (r() < .7 ? 7 : 0) : summer ? (r() < .6 ? 4 : 5) : Math.floor(r() * 8);
  const wave = Math.round((0.2 + wind * 0.1 + r() * 0.25) * 10) / 10;
  const cloud = kind === 'clear' ? 0.1 + r() * .15 : kind === 'cloudy' ? .45 + r() * .2 : kind === 'fog' ? .5 : .85;
  const fog = kind === 'fog' ? 0.75 + r() * .25 : kind === 'rain' ? .35 : kind === 'overcast' ? .15 : .03;
  const rain = kind === 'rain' ? .5 + r() * .5 : 0;
  const airTemp = Math.round((SEA_TEMP[loc.sea][m] + (summer ? 4 : winter ? -6 : 0) + (r() - .5) * 4) * 10) / 10;
  /* 겨울에 기온이 영하 근처인 날 비 예보는 눈이 된다 */
  let snow = 0, rain2 = rain, fog2 = fog, cloud2 = cloud;
  if (kind === 'rain' && winter && airTemp <= 1.5) { kind = 'snow'; snow = .5 + (rain - .5) * .9; rain2 = 0; fog2 = .3; cloud2 = .9; }
  const label = { clear: '맑음', cloudy: '구름 조금', overcast: '흐림', rain: '비', fog: '해무(안개)', snow: '눈' }[kind];
  const out = { kind, label, wind, windDir: dirIdx * 45, windLabel: DIRS[dirIdx], wave, cloud: cloud2, fog: fog2, rain: rain2, snow, airTemp, warn: wind >= 12 } as Weather;
  /* 확인용: 주소 끝에 ?snow 를 붙이면 눈 날씨로 강제 (계절·기온과 상관없이) */
  try { if (typeof location !== 'undefined' && /[?&]snow\b/.test(location.search)) { out.kind = 'snow'; out.label = '눈'; out.snow = .8; out.rain = 0; out.cloud = .9; out.fog = .3; out.airTemp = Math.min(out.airTemp, 0); } } catch { /* 무시 */ }
  return out;
}

export function surfaceTemp(date: Date, loc: Location): number {
  const t = SEA_TEMP[loc.sea]; const v = midMonth(t, date);
  const jitter = (hash(dayIndex(date) + loc.id.length) - .5) * 1.6;
  return Math.round((v + jitter) * 10) / 10;
}
// 수심별 수온 (여름엔 성층으로 깊을수록 차가움)
export function tempAtDepth(date: Date, loc: Location, depth: number): number {
  const s = surfaceTemp(date, loc); const m = date.getMonth();
  const strat = [1.5, 1, 1, 2.5, 5, 8, 11, 12, 10, 6, 3, 2][m] * (loc.sea === 'east' ? 1.6 : 1);
  const floor = loc.sea === 'east' ? 3 : loc.sea === 'west' ? s - 2 : 10;
  const k = Math.min(1, depth / 110);
  return Math.max(Math.min(s, floor + 3), s - strat * k * 1.4);
}

export type Period = 'dawn' | 'day' | 'dusk' | 'night';
export function periodOf(hour: number, month: number): Period {
  hour = ((hour % 24) + 24) % 24;
  const rise = 6.6 + Math.cos((month - 5.7) / 12 * Math.PI * 2) * -1.0 + 0.0;
  const set = 18.4 + Math.cos((month - 5.7) / 12 * Math.PI * 2) * 1.2;
  if (hour >= rise - 1 && hour < rise + 1.2) return 'dawn';
  if (hour >= rise + 1.2 && hour < set - 0.8) return 'day';
  if (hour >= set - 0.8 && hour < set + 0.9) return 'dusk';
  return 'night';
}
export function sunTimes(month: number) {
  const rise = 6.6 - Math.cos((month - 5.7) / 12 * Math.PI * 2) * 1.0;
  const set = 18.4 + Math.cos((month - 5.7) / 12 * Math.PI * 2) * 1.2;
  return { rise, set };
}
export const PERIOD_LABEL: Record<Period, string> = { dawn: '새벽', day: '낮', dusk: '해질녘', night: '밤' };
export const DEPART_HOUR: Record<string, number> = { dawn: 4.5, morning: 7, afternoon: 13, night: 18 };
export const DEPART_LABEL: Record<string, string> = { dawn: '새벽 출항 04:30', morning: '오전 출항 07:00', afternoon: '오후 출항 13:00', night: '야간 출항 18:00' };

export interface Env {
  date: Date; hour: number; loc: Location; weather: Weather; tideStrength: number; moonAge: number;
  lightBoost: number; // 집어등 등
}

function tempFactor(s: Species, t: number): number {
  if (t < s.temp[0] - 2 || t > s.temp[1] + 2) return 0.03;
  if (t < s.temp[0]) return 0.25; if (t > s.temp[1]) return 0.25;
  const d = Math.abs(t - s.temp[2]) / Math.max(2, (s.temp[1] - s.temp[0]) / 2);
  return Math.max(0.3, 1 - d * 0.55);
}
// 월별 표는 '그 달 평균(15일 기준)'이라, 15일을 중심으로 앞뒤 달과 섞는다 (예전엔 반 달 앞당겨져 12월 20일이 1월처럼 계산됐음)
export function midMonth(t: number[], date: Date): number {
  const m = date.getMonth(); const f = (date.getDate() - 15) / 30.4;
  return f >= 0 ? t[m] * (1 - f) + t[(m + 1) % 12] * f : t[m] * (1 + f) + t[(m + 11) % 12] * -f;
}
function monthFactor(s: Species, date: Date): number { return midMonth(s.months, date); }
// 이름에 어종이 붙은 포인트(갈치 선단·쭈꾸미 밭·볼락 포인트)의 대표 어종
export function mainSpeciesOf(loc: Location): string {
  const e = Object.entries(loc.species || {}).sort((a: any, b: any) => b[1] - a[1]);
  for (const [id] of e.slice(0, 3)) { const sp = SPECIES.find(x => x.id === id); if (sp && (loc.name + loc.cat).includes(sp.name)) return id; }
  return '';
}
// 이 포인트 수심에서 실제로 살 수 있는 어종인지
export function livesAt(loc: Location, s: Species): boolean {
  return !!loc.species[s.id] && !(s.depth[0] > loc.depth[1] + 10 || s.depth[1] < loc.depth[0] * 0.3);
}


// ── 실제 바다낚시 지수(물때·수온·파고·풍속)를 근거로 한 보정 ──
// 파고 1m 이상이면 선상낚시 자제 권고, 1.5m 이상은 '매우 나쁨'. 입질은 완전히 끊기지 않게 하한을 둔다.
export function seaFactor(w: Weather): number {
  const wv = w.wave;
  const fw = wv <= .6 ? 1 : wv <= 1 ? 1 - (wv - .6) * .375 : wv <= 1.5 ? .85 - (wv - 1) * .5 : Math.max(.4, .6 - (wv - 1.5) * .3);
  const fd = w.wind <= 8 ? 1 : w.wind <= 12 ? 1 - (w.wind - 8) * .0375 : .7;
  return Math.max(.4, fw * fd);
}
const WEAK_CURRENT = ['jjukkumi', 'gapo', 'muneo', 'nakji', 'ojing', 'hanchi'];       // 두족류: 조류가 약한 소조기에 유리
const STRONG_CURRENT = ['chamdom', 'gamseong', 'nongeo', 'bangeo', 'doldom', 'gwangeo']; // 조류 센 사리(대조기)에 활발
export function tideKindFactor(id: string, strength: number): number {
  const k = Math.max(0, Math.min(1, (strength - .32) / .68)); // 0=조금 · 1=사리
  if (WEAK_CURRENT.includes(id)) return 1.1 - k * .2;
  if (STRONG_CURRENT.includes(id)) return .9 + k * .3;
  return .95 + k * .1;
}
export function tideKindLabel(strength: number): string {
  return strength > .8 ? '사리(대조기)' : strength < .5 ? '조금(소조기)' : '중물';
}
// 낚시지수 0~100: 물때 · 수온 · 파고 · 풍속 종합
export function fishingIndex(env: Env): { score: number; label: string; color: string } {
  const t = surfaceTemp(env.date, env.loc);
  const tideS = .3 + (env.tideStrength - .32) / .68 * .7;
  const tempS = t >= 15 && t <= 22 ? 1 : t < 15 ? Math.max(0, (t - 5) / 10) : Math.max(0, (30 - t) / 8);
  const wv = env.weather.wave, wd = env.weather.wind;
  const waveS = wv <= .5 ? 1 : wv <= 1 ? 1 - (wv - .5) * .8 : wv <= 1.5 ? .6 - (wv - 1) * 1.0 : Math.max(0, .1 - (wv - 1.5) * .1);
  const windS = wd <= 5 ? 1 : wd <= 10 ? 1 - (wd - 5) * .08 : wd <= 14 ? .6 - (wd - 10) * .14 : 0;
  const score = Math.round(100 * (.25 * tideS + .2 * tempS + .4 * waveS + .15 * windS));
  const [label, color] = score >= 80 ? ['매우좋음', '#7dffb0'] : score >= 65 ? ['좋음', '#b6f07a'] : score >= 52 ? ['보통', '#ffe48a'] : score >= 38 ? ['나쁨', '#ffb070'] : ['매우나쁨', '#ff7a6a'];
  return { score, label, color };
}

// 포인트 · 시간에 따른 어종별 활성도 (0~1.5)
export function speciesActivity(env: Env, s: Species): number {
  const base = env.loc.species[s.id] || 0;
  if (!base) return 0;
  if (isClosed(s, env.date.getMonth() + 1, env.date.getDate(), env.loc.id)) return 0;
  const mid = (Math.max(env.loc.depth[0], s.depth[0]) + Math.min(env.loc.depth[1], s.depth[1])) / 2;
  if (!livesAt(env.loc, s)) return 0;
  const temp = tempAtDepth(env.date, env.loc, s.zone === 'surface' ? 2 : mid);
  const p = periodOf(env.hour, env.date.getMonth());
  const tf = s.time[{ dawn: 0, day: 1, dusk: 2, night: 3 }[p]];
  let w = 1;
  const wk = env.weather.kind;
  if (wk === 'overcast' || wk === 'rain' || wk === 'snow') w *= s.murky > 0 ? 1.15 : 0.9;
  if (wk === 'clear' && p === 'day') w *= s.murky < 0 ? 1.05 : 0.92;
  w *= seaFactor(env.weather);
  // 물때: 적당한 조류가 최고, 물돌이 때 입질 상승
  const tide = tideAt(env.date, env.hour, env.tideStrength);
  const c = tide.speed * env.loc.current;
  let tf2 = 0.75 + 0.45 * Math.exp(-Math.pow((c - 0.55) / 0.35, 2));
  tf2 *= tideKindFactor(s.id, env.tideStrength);
  if (tide.slack && (s.id === 'chamdom' || s.id === 'gamseong' || s.id === 'nongeo' || s.id === 'bangeo')) tf2 += 0.25;
  // 달빛: 오징어·갈치는 어두운 밤에 집어등 효과 ↑
  let moon = 1;
  if (p === 'night' && (s.id === 'ojing' || s.id === 'hanchi' || s.id === 'galchi')) {
    const bright = 1 - Math.abs(env.moonAge - 14.8) / 14.8; // 1=보름
    moon = 1.15 - bright * 0.35;
    moon *= env.lightBoost;
  } else if (p === 'night' && s.id === 'bollak') moon *= (env.lightBoost > 1 ? 1 + (env.lightBoost - 1) * .6 : 1);
  let mf = monthFactor(s, env.date), tpf = tempFactor(s, temp);
  // 대표 어종은 철이 조금 지나도 그 포인트에선 꾸준히 나온다 (선단·배가 그 고기를 쫓아 나가는 곳)
  if (s.id === mainSpeciesOf(env.loc)) { mf = Math.max(mf, .6); tpf = Math.max(tpf, .7); }
  return base * mf * tpf * tf * w * tf2 * moon;
}

export function activeSpecies(env: Env): { s: Species; a: number }[] {
  return SPECIES.map(s => ({ s, a: speciesActivity(env, s) })).filter(x => x.a > 0.02).sort((x, y) => y.a - x.a);
}

// 권장 봉돌 (호) — 수심 · 조류
export function recommendedSinker(loc: Location, depth: number, tideSpeed: number): number {
  const v = depth * (0.55 + tideSpeed * loc.current * 0.9) + 4;
  const opts = [8, 12, 15, 20, 30, 40, 60, 80, 100, 120];
  return opts.find(o => o >= v) || 120;
}

export function fmtHour(h: number): string {
  const hh = Math.floor(((h % 24) + 24) % 24), mm = Math.floor((h - Math.floor(h)) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
export function fmtDate(d: Date): string { return `${d.getMonth() + 1}월 ${d.getDate()}일 (${'일월화수목금토'[d.getDay()]})`; }
export function closedList(date: Date, locId: string): Species[] {
  return SPECIES.filter(s => isClosed(s, date.getMonth() + 1, date.getDate(), locId));
}
