// 저장 — localStorage (버전 관리·이전 데이터 보존)
export interface CatchRec {
  sp: string; len: number; w: number; loc: string; date: string; t: number; kept: boolean; legal: boolean; reward: number;
}
export interface DexEntry { count: number; bestLen: number; bestW: number; bestDate: string; bestLoc: string; first: string; }
export interface Settings {
  boatSkin?: string; charSkin?: string; quality: 'auto' | 'low' | 'mid' | 'high'; mode: 'easy' | 'pro'; view: 'fp' | 'tp' | 'wide'; shake: number; volume: number; sfxVol?: number; ambVol?: number; muted?: boolean; golden?: boolean; vibrate: boolean; timeSpeed: number; assist: boolean; lefty: boolean; reelSpeed: number; sinkSpeed: number; stopAt: 'bottom' | 'mid'; relax: boolean; fightCam: boolean; padScale?: number; padAlpha?: number;
}
export interface Equip {
  rod: string; reel: string; line: string; leader: string; rig: string; bait: string; hook: string; sinker: number; net: string; cooler: string; light: string;
}
export interface SaveData {
  v: number; money: number; xp: number;
  owned: string[]; sinkers: number[];
  equip: Equip; unlocked: string[];
  catches: CatchRec[]; dex: Record<string, DexEntry>;
  missions: Record<string, number>; // 1=달성 2=보상 수령
  counters: Record<string, number>;
  settings: Settings; tutorial: boolean;
  stats: { trips: number; fish: number; kg: number; released: number; lost: number; };
}
const KEY = 'sonmat_sea_save';
export const DEFAULT: SaveData = {
  v: 1, money: 150000, xp: 0,
  owned: ['r_iso', 'l_spin_25', 'float_bando', 'r_multi', 'l_bait_s', 'pe15', 'cb5', 'downshot', 'sabiki', 'jjukku', 'galchi', 'kkongchi', 'krill', 'worm', 'squidstrip', 'grub', 'worm2', 'egiglow', 'ikared', 'tairaba80', 'jigblue', 'minnow12', 'octoegi', 'h1', 'h2', 'n_s', 'c25', 'none'],
  sinkers: [3, 8, 12, 15, 20, 30],
  equip: { rod: 'r_multi', reel: 'l_bait_s', line: 'pe15', leader: 'cb5', rig: 'downshot', bait: 'grub', hook: 'h2', sinker: 20, net: 'n_s', cooler: 'c25', light: 'none' },
  unlocked: ['pier_in', 'pier_tip', 'harbor', 'west', 'jjukku'],
  catches: [], dex: {}, missions: {}, counters: {},
  settings: { quality: 'auto', mode: 'easy', view: 'fp', shake: 1, volume: .8, sfxVol: 1, ambVol: 1, muted: false, vibrate: true, timeSpeed: 30, assist: true, lefty: false, reelSpeed: 1, sinkSpeed: 1, stopAt: 'bottom', relax: false, fightCam: true, padScale: 1, padAlpha: 1 },
  tutorial: false,
  stats: { trips: 0, fish: 0, kg: 0, released: 0, lost: 0 },
};

function clone<T>(o: T): T { return JSON.parse(JSON.stringify(o)); }

export function load(): SaveData {
  let d: any = null;
  try { const raw = localStorage.getItem(KEY); if (raw) d = JSON.parse(raw); } catch { d = null; }
  const base = clone(DEFAULT);
  if (!d || typeof d !== 'object') return base;
  // 누락된 키 채우기(업데이트 때 기존 기록 보존)
  const out: any = { ...base, ...d };
  out.equip = { ...base.equip, ...(d.equip || {}) };
  out.settings = { ...base.settings, ...(d.settings || {}), mode: 'easy', assist: true };
  out.stats = { ...base.stats, ...(d.stats || {}) };
  out.owned = Array.from(new Set([...(base.owned), ...(d.owned || [])]));
  out.sinkers = Array.from(new Set([...(base.sinkers), ...(d.sinkers || [])])).sort((a: number, b: number) => a - b);
  out.unlocked = Array.from(new Set([...(base.unlocked), ...(d.unlocked || [])]));
  out.v = 1;
  return out as SaveData;
}
let timer: any = 0;
export function save(d: SaveData, now = false) {
  const w = () => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* 저장 공간 없음 */ } };
  clearTimeout(timer);
  if (now) w(); else timer = setTimeout(w, 400);
}
export function rawSave(): string { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } }
export function restoreRaw(json: string): boolean { try { const d = JSON.parse(json); if (!d || typeof d !== 'object' || !d.settings) return false; localStorage.setItem(KEY, JSON.stringify(d)); return true; } catch { return false; } }
export function reset(): SaveData { try { localStorage.removeItem(KEY); } catch { } return clone(DEFAULT); }

export function level(xp: number): { lv: number; cur: number; next: number } {
  let lv = 1, need = 60, acc = 0;
  while (xp >= acc + need && lv < 30) { acc += need; lv++; need = Math.round(need * 1.35); }
  return { lv, cur: xp - acc, next: need };
}
