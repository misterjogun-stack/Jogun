// 오늘의 미션 — 날짜마다 하나, 한 판(3분) 안에 달성
export interface RunStats { count: number; maxLen: number; legend: number; big: number; maxCombo: number; newDex: number; score: number; released?: number; }
interface Daily { id: string; label: string; goal: number; get: (r: RunStats) => number; }
const LIST: Daily[] = [
  { id: 'count5', label: '한 판에 5마리 잡기', goal: 5, get: r => r.count },
  { id: 'len30', label: '30cm 넘는 고기 잡기', goal: 30, get: r => r.maxLen > 30 ? r.maxLen : Math.min(r.maxLen, 29.9) }, // '넘는' = 30cm 초과만 달성
  { id: 'big1', label: '대물 이상 1마리 잡기', goal: 1, get: r => r.big + r.legend },
  { id: 'combo3', label: '콤보 x3 만들기', goal: 3, get: r => r.maxCombo },
  { id: 'score300', label: '한 판에 300점 넘기', goal: 300, get: r => r.score },
  { id: 'count3', label: '한 판에 3마리 잡기', goal: 3, get: r => r.count },
  { id: 'new1', label: '도감에 새 물고기 등록', goal: 1, get: r => r.newDex },
];
export const DAILY_REWARD = 30000;
export function dayKey(d = new Date()) { return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; }
export type DailyT = Daily;
export function todayMission(d = new Date()): Daily {
  const k = Number(dayKey(d)); let h = k * 2654435761 % 4294967296;
  return LIST[h % LIST.length];
}
export function emptyRun(): RunStats { return { count: 0, maxLen: 0, legend: 0, big: 0, maxCombo: 0, newDex: 0, score: 0 }; }
