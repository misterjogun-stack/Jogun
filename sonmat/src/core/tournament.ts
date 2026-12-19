// 주간 낚시 대회 — 한 주마다 대상 어종이 정해지고, 그 어종을 가장 크게 낚은 사람이 1등
import { SPECIES, Species } from '../data/species';
export const TOUR_REWARD = [200000, 100000, 50000];
const NAMES = ['갈매기선장', '바다사나이', '파도타기', '새벽낚시꾼', '등대지기', '민수네배', '청아아빠', '제주할망'];
export function weekKey(d = new Date()): number { return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000 / 7); }
function rnd(seed: number) { let s = seed * 2654435761 % 4294967296 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
export function tourSpecies(d = new Date()): Species {
  const pool = SPECIES.filter(s => s.rarity <= 3 && !['whale', 'shark'].includes(s.body) && s.len[1] >= 20);
  return pool[Math.floor(rnd(weekKey(d) + 7)() * pool.length) % pool.length];
}
export function rivals(d = new Date()): { name: string; len: number }[] {
  const sp = tourSpecies(d); const r = rnd(weekKey(d) * 31 + 5); const top = sp.len[1];
  return NAMES.slice().sort(() => r() - .5).slice(0, 5).map(name => ({ name, len: Math.round(top * (.4 + r() * .5) * 10) / 10 }));
}
export function standings(mine: number, d = new Date()) {
  const list = rivals(d).map(x => ({ ...x, me: false })); if (mine > 0) list.push({ name: '나', len: mine, me: true });
  return list.sort((a, b) => b.len - a.len);
}
