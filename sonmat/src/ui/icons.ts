// 장비 그림 — 인라인 SVG (48x48). 어떤 장비인지 한눈에 알 수 있게 직접 그린 아이콘
import type { Item } from '../data/world';
const W = (inner: string, s = 48) => `<svg class="gi" viewBox="0 0 48 48" width="${s}" height="${s}" aria-hidden="true">${inner}</svg>`;
const ST = 'stroke-linecap="round" stroke-linejoin="round"';
const shade = (c: string, k: number) => { const n = parseInt(c.replace('#', ''), 16); const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
const hook = (x: number, y: number, s = 1) => `<path d="M${x} ${y} v${6 * s} a${4 * s} ${4 * s} 0 1 1 ${-5 * s} ${-1 * s}" fill="none" stroke="#e5eaf0" stroke-width="1.8" ${ST}/><path d="M${x - 5 * s} ${y + 4 * s} l-1.2 -2.4 l2.6 .4z" fill="#e5eaf0"/>`;

export const rodIcon = (color = '#20262e') => W(`<path d="M6 43 L42 7" stroke="${shade(color, 1.5)}" stroke-width="2.6" ${ST}/><path d="M6 43 L16 33" stroke="#7a5230" stroke-width="5" ${ST}/><path d="M6 43 L10 39" stroke="#222" stroke-width="5.4" ${ST}/><circle cx="21" cy="28" r="2" fill="none" stroke="#cfd6dc" stroke-width="1.2"/><circle cx="29" cy="20" r="1.6" fill="none" stroke="#cfd6dc" stroke-width="1.2"/><circle cx="36" cy="13" r="1.3" fill="none" stroke="#cfd6dc" stroke-width="1.2"/><circle cx="42" cy="7" r="1.6" fill="#ff6a2b"/>`);
export const reelIcon = (kind = 'spin', counter = false) => kind === 'bait'
  ? W(`<rect x="8" y="14" width="26" height="20" rx="9" fill="#2b3139" stroke="#9aa4ae" stroke-width="1.6"/><ellipse cx="21" cy="24" rx="7" ry="6" fill="#c9a24a"/><circle cx="21" cy="24" r="2.4" fill="#3a2a10"/><path d="M34 22 h8" stroke="#9aa4ae" stroke-width="3" ${ST}/><circle cx="43" cy="22" r="3" fill="#ff6a2b"/><rect x="14" y="9" width="14" height="5" rx="2" fill="#555d66"/>${counter ? '<rect x="12" y="34" width="12" height="5" rx="1.5" fill="#0f2b1a"/><text x="18" y="38.4" font-size="4" text-anchor="middle" fill="#7dff9e" font-family="monospace">123</text>' : ''}`)
  : kind === 'electric'
  ? W(`<rect x="7" y="10" width="30" height="28" rx="6" fill="#2d343c" stroke="#9aa4ae" stroke-width="1.6"/><circle cx="22" cy="26" r="8" fill="#b9bfc6"/><circle cx="22" cy="26" r="3" fill="#333"/><rect x="11" y="13" width="14" height="6" rx="1.5" fill="#0f2b1a"/><text x="18" y="18" font-size="5" text-anchor="middle" fill="#7dff9e" font-family="monospace">120m</text><path d="M37 22 h6" stroke="#9aa4ae" stroke-width="3" ${ST}/><circle cx="43" cy="22" r="3" fill="#ff6a2b"/><path d="M40 33 l2 -4 h-3 l2 -4" stroke="#ffd23a" stroke-width="1.6" fill="none" ${ST}/>`)
  : W(`<path d="M20 6 v8" stroke="#9aa4ae" stroke-width="3" ${ST}/><ellipse cx="20" cy="24" rx="14" ry="10" fill="#2b3139" stroke="#9aa4ae" stroke-width="1.6"/><ellipse cx="20" cy="22" rx="10" ry="6" fill="#d6dbe0"/><ellipse cx="20" cy="22" rx="4" ry="2.4" fill="#555"/><path d="M34 26 q8 2 8 10" stroke="#9aa4ae" stroke-width="2.4" fill="none" ${ST}/><circle cx="42" cy="38" r="3" fill="#ff6a2b"/><path d="M8 33 q12 8 24 0" stroke="#f0b13a" stroke-width="2" fill="none" ${ST}/>`);
export const lineIcon = (leader = false, wire = false) => W(`<ellipse cx="24" cy="14" rx="15" ry="6" fill="${leader ? '#cfe3d8' : '#e0485a'}"/><rect x="9" y="14" width="30" height="20" fill="${leader ? '#a8c8b8' : '#c03246'}"/><ellipse cx="24" cy="34" rx="15" ry="6" fill="${leader ? '#8fb3a2' : '#a02a3c'}"/><ellipse cx="24" cy="14" rx="9" ry="3.4" fill="#222" opacity=".55"/><path d="M12 22 h24 M12 27 h24" stroke="#fff" stroke-opacity=".25" stroke-width="1.2"/>${wire ? '<path d="M14 40 q5 -5 10 0 t10 0" stroke="#aab" stroke-width="2" fill="none"/>' : ''}`);
export const hookIcon = (size = 2) => W(`<g transform="translate(24 8) scale(${0.8 + size * 0.18})"><circle cx="0" cy="0" r="2.4" fill="none" stroke="#e5eaf0" stroke-width="1.6"/><path d="M0 2.4 V22 a10 10 0 0 1 -10 9 a10 10 0 0 1 -6 -9" fill="none" stroke="#e5eaf0" stroke-width="2.2" ${ST}/><path d="M-16 22 l-2.6 -5 l5 1.4z" fill="#e5eaf0"/></g>`);
export const sinkerIcon = () => W(`<path d="M24 4 v7" stroke="#cfd6dc" stroke-width="2" ${ST}/><path d="M24 11 c9 3 13 15 11 26 c-1 5 -21 5 -22 0 c-2 -11 2 -23 11 -26z" fill="#8c95a0" stroke="#5c646e" stroke-width="1.6"/><ellipse cx="20" cy="22" rx="3" ry="6" fill="#fff" opacity=".28"/>`);
export const netIcon = (gaff = false) => gaff
  ? W(`<path d="M10 42 L36 8" stroke="#7a5230" stroke-width="3.4" ${ST}/><path d="M36 8 q8 -2 8 6 q0 8 -9 8" fill="none" stroke="#dfe5ea" stroke-width="3" ${ST}/>`)
  : W(`<path d="M8 43 L28 17" stroke="#7a5230" stroke-width="3.4" ${ST}/><ellipse cx="34" cy="13" rx="10" ry="8" fill="none" stroke="#dfe5ea" stroke-width="2.6" transform="rotate(-35 34 13)"/><path d="M26 17 l-3 12 M31 20 l-2 11 M37 20 l-3 11 M42 15 l-6 8" stroke="#aeb9c2" stroke-width="1.2" transform="rotate(0)" opacity=".8"/><path d="M25 18 q6 20 18 -2" fill="none" stroke="#aeb9c2" stroke-width="1.4"/>`);
export const coolerIcon = () => W(`<rect x="6" y="16" width="36" height="24" rx="4" fill="#2f7bd8"/><rect x="6" y="12" width="36" height="8" rx="3" fill="#f2f4f6"/><path d="M18 12 v-3 h12 v3" fill="none" stroke="#c9d1d8" stroke-width="3" ${ST}/><rect x="20" y="25" width="8" height="3" rx="1.5" fill="#fff" opacity=".7"/>`);
export const lightIcon = (id = 'chemi') => id === 'none' ? W(`<circle cx="24" cy="24" r="12" fill="none" stroke="#7a8590" stroke-width="2.4"/><path d="M15 33 L33 15" stroke="#7a8590" stroke-width="2.4"/>`)
  : id === 'uwlight' ? W(`<rect x="16" y="6" width="16" height="22" rx="5" fill="#3a434d" stroke="#9aa4ae" stroke-width="1.6"/><ellipse cx="24" cy="30" rx="9" ry="4" fill="#fff6c0"/><path d="M14 36 l-4 7 M24 36 v8 M34 36 l4 7" stroke="#ffe680" stroke-width="2.2" ${ST} opacity=".8"/>`)
  : W(`<rect x="21" y="8" width="6" height="32" rx="3" fill="#7dff9e"/><rect x="21" y="8" width="6" height="32" rx="3" fill="#fff" opacity=".25"/><path d="M12 14 l-4 -3 M36 14 l4 -3 M10 24 h-5 M38 24 h5" stroke="#b6ffc8" stroke-width="2" ${ST}/>`);

const bait = (cat: string, c: string, id = '') => {
  switch (cat) {
    case 'natural': if (id === 'worm' || id === 'worm2') return W(`<path d="M8 32 q6 -16 12 -4 t12 -2 t10 -10" fill="none" stroke="${c}" stroke-width="6" ${ST}/><path d="M8 32 q6 -16 12 -4 t12 -2 t10 -10" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="1.6" stroke-dasharray="2 4"/>`);
      if (id === 'loach') return W(`<path d="M5 28 q6 -12 12 0 t12 0 t14 -6" fill="none" stroke="${c}" stroke-width="5" ${ST}/><circle cx="44" cy="22" r="1.4" fill="#111"/>`);
      if (id === 'squidstrip' || id === 'kkongchi' || id === 'mackstrip') return W(`<path d="M8 36 L18 10 L28 12 L40 38 Z" fill="${c}" stroke="${shade(c, .6)}" stroke-width="1.4"/><path d="M16 30 L22 14 M24 32 L25 16 M32 34 L28 18" stroke="${shade(c, .75)}" stroke-width="1.4"/>`);
      return W(`<path d="M10 36 q-2 -22 18 -24 q10 0 10 8 q-3 -4 -8 -2 q-3 8 -8 10 q-6 4 -12 8z" fill="${c}" stroke="${shade(c, .55)}" stroke-width="1.4"/><path d="M16 26 q6 -2 9 -8 M14 32 q8 -2 12 -8" stroke="${shade(c, .7)}" stroke-width="1.2" fill="none"/><path d="M33 13 q5 -6 10 -7 M32 15 q6 -3 11 -1" stroke="${shade(c, .7)}" stroke-width="1.4" fill="none" ${ST}/><circle cx="31" cy="17" r="1.3" fill="#111"/>`);
    case 'soft': return W(`<path d="M6 30 q8 -6 18 -2 q8 -10 14 -8 q-2 6 -8 9 q8 2 10 10 q-8 -4 -14 -4 q-10 6 -20 -5z" fill="${c}" stroke="${shade(c, .55)}" stroke-width="1.4"/><circle cx="12" cy="28" r="1.2" fill="#111"/>`);
    case 'egi': return W(`<path d="M8 20 q0 -10 14 -10 q12 0 18 8 l-4 6 q-10 -4 -16 4 q-8 2 -12 -8z" fill="${c}" stroke="${shade(c, .55)}" stroke-width="1.4"/><circle cx="16" cy="19" r="2.6" fill="#fff"/><circle cx="16.4" cy="19" r="1.3" fill="#111"/><path d="M40 24 l6 4 M38 28 l6 8 M34 30 l3 9" stroke="#e5eaf0" stroke-width="1.8" ${ST}/>`);
    case 'squid': return W(`<path d="M6 26 q4 -10 24 -8 l12 4 l-12 4 q-20 2 -24 0z" fill="${c}" stroke="${shade(c, .55)}" stroke-width="1.4"/><path d="M12 22 v8 M20 20 v10 M28 20 v8" stroke="#fff" stroke-opacity=".55" stroke-width="3"/><circle cx="12" cy="25" r="2" fill="#fff"/><path d="M42 22 l3 -4 M42 26 l4 1 M42 30 l3 4" stroke="#e5eaf0" stroke-width="1.6" ${ST}/>`);
    case 'tairaba': return W(`<circle cx="22" cy="14" r="8" fill="${c}" stroke="${shade(c, .55)}" stroke-width="1.4"/><circle cx="19" cy="12" r="2.6" fill="#fff"/><circle cx="19.3" cy="12" r="1.3" fill="#111"/><path d="M14 22 q-6 10 -8 20 M20 23 q-2 11 -2 20 M26 23 q2 11 4 20 M30 21 q8 10 12 20" stroke="${shade(c, 1.1)}" stroke-width="3.4" fill="none" ${ST}/>`);
    case 'jig': return W(`<path d="M24 3 v5" stroke="#e5eaf0" stroke-width="2" ${ST}/><path d="M24 8 q10 4 11 18 q-1 14 -11 16 q-10 -2 -11 -16 q1 -14 11 -18z" fill="${c}" stroke="${shade(c, .55)}" stroke-width="1.5"/><path d="M19 18 q5 8 0 18" stroke="#fff" stroke-opacity=".5" stroke-width="2" fill="none"/><circle cx="21" cy="14" r="1.6" fill="#fff"/><path d="M24 42 v4" stroke="#e5eaf0" stroke-width="2" ${ST}/>`);
    case 'plug': return W(`<path d="M5 24 q4 -10 20 -9 q14 0 18 9 q-4 9 -18 9 q-16 1 -20 -9z" fill="${c}" stroke="${shade(c, .55)}" stroke-width="1.5"/><path d="M5 24 l-3 -4 M5 24 l-3 4" stroke="#aab" stroke-width="2" ${ST}/><circle cx="35" cy="21" r="2.8" fill="#fff"/><circle cx="35.5" cy="21" r="1.4" fill="#111"/><path d="M26 16 q3 8 0 16" stroke="${shade(c, .6)}" stroke-width="1.6" fill="none"/><path d="M18 33 l-1 5 M28 33 l1 5" stroke="#e5eaf0" stroke-width="1.8" ${ST}/>`);
    case 'octo': return W(`<ellipse cx="22" cy="18" rx="12" ry="9" fill="${c}" stroke="${shade(c, .55)}" stroke-width="1.4"/><circle cx="17" cy="16" r="2.4" fill="#e04a4a"/><circle cx="26" cy="16" r="2.4" fill="#e04a4a"/><path d="M12 26 q-2 10 -6 14 M18 27 q0 10 -2 15 M26 27 q2 9 4 14 M32 25 q6 8 10 12" stroke="${shade(c, .8)}" stroke-width="3" fill="none" ${ST}/>`);
  }
  return W(`<circle cx="24" cy="24" r="12" fill="${c}"/>`);
};
const rig = (id: string, tech: string) => {
  if (tech === 'float') { const led = id === 'float_led', stick = id === 'float_stick';
    return W(`<path d="M24 2 V14" stroke="#cfd6dc" stroke-width="1.4"/>${stick ? `<rect x="22" y="14" width="4" height="14" rx="2" fill="#fff"/><rect x="22" y="14" width="4" height="5" fill="#ff6a2b"/>` : `<path d="M16 22 a8 8 0 0 1 16 0z" fill="#ff5a14"/><path d="M16 22 h16 l-8 11z" fill="#f4f2ea"/>`}${led ? '<circle cx="24" cy="12" r="3.4" fill="#ff3020"/><circle cx="24" cy="12" r="7" fill="#ff3020" opacity=".25"/>' : ''}<path d="M24 33 V40" stroke="#cfd6dc" stroke-width="1.4"/><circle cx="24" cy="38" r="2" fill="#8c95a0"/>${hook(24, 41, .5)}<path d="M4 38 q6 -3 12 0 t12 0 t16 0" stroke="#4aa3d8" stroke-width="1.6" fill="none" opacity=".7"/>`); }
  if (id === 'sabiki') return W(`<path d="M24 2 V36" stroke="#cfd6dc" stroke-width="1.4"/>${[8, 15, 22, 29].map((y, i) => `<path d="M24 ${y} h${i % 2 ? 7 : -7}" stroke="#cfd6dc" stroke-width="1"/><path d="M${24 + (i % 2 ? 7 : -7)} ${y} v4 a2 2 0 1 1 -3 -1" fill="none" stroke="#e5eaf0" stroke-width="1.4"/><circle cx="${24 + (i % 2 ? 7 : -7)}" cy="${y + 2}" r="1.8" fill="#ffd0e8"/>`).join('')}<path d="M20 36 h8 l-2 8 h-4z" fill="#8c95a0"/>`);
  if (id === 'downshot') return W(`<path d="M24 2 V36" stroke="#cfd6dc" stroke-width="1.4"/><path d="M24 14 h8" stroke="#cfd6dc" stroke-width="1.2"/>${hook(32, 14, .8)}<path d="M33 26 q4 -3 8 1 q-3 3 -8 2z" fill="#e6e1d6"/><path d="M20 36 h8 l-2 8 h-4z" fill="#8c95a0"/>`);
  if (['lightjig', 'tairaba', 'ikametal', 'jig', 'octo', 'minnow', 'bigbait', 'jjukku'].includes(id) || tech === 'cast') return W(`<path d="M24 2 V14" stroke="#cfd6dc" stroke-width="1.4"/><path d="M24 14 q9 3 9 14 q-1 11 -9 12 q-8 -1 -9 -12 q0 -11 9 -14z" fill="#8fb0e8" stroke="#5c7ab0" stroke-width="1.4"/><circle cx="21" cy="20" r="1.5" fill="#fff"/>${hook(24, 40, .5)}`);
  return W(`<path d="M24 2 V30" stroke="#cfd6dc" stroke-width="1.4"/><path d="M20 30 h8 l-2 8 h-4z" fill="#8c95a0"/>${hook(24, 36, .5)}<path d="M26 33 q5 -2 8 2" stroke="#e07a5f" stroke-width="3" fill="none" ${ST}/>`);
};

export const methodIcon = (key: string) => {
  const sea = '<path d="M2 30 q8 -4 16 0 t16 0 t12 0 V46 H2z" fill="#1f6fa8"/><path d="M2 30 q8 -4 16 0 t16 0 t12 0" fill="none" stroke="#bfe6ff" stroke-width="1.4"/>';
  if (key === 'float') return W(`<path d="M44 2 L30 22" stroke="#cfd6dc" stroke-width="1"/>${sea}<path d="M26 20 a5 5 0 0 1 10 0z" fill="#ff5a14"/><path d="M26 20 h10 l-5 7z" fill="#f4f2ea"/><path d="M31 12 v8" stroke="#ffd23a" stroke-width="2"/><path d="M31 27 V40" stroke="#cfd6dc" stroke-width="1"/>${hook(31, 40, .35)}`, 56);
  if (key === 'bottom') return W(`<path d="M10 2 V36" stroke="#cfd6dc" stroke-width="1.2"/>${sea}<path d="M2 42 q10 -4 20 -1 t24 0 V46 H2z" fill="#a98b5a"/><path d="M6 36 h8 l-2 7 h-4z" fill="#8c95a0"/>${hook(24, 32, .6)}<path d="M10 28 h14" stroke="#cfd6dc" stroke-width="1.2"/><path d="M36 38 q4 -3 8 0 q-4 3 -8 0z M44 38 l3 -2 v4z" fill="#ffd9a0"/>`, 56);
  return W(`<path d="M44 2 Q26 6 18 26" stroke="#cfd6dc" stroke-width="1" fill="none"/>${sea}<path d="M8 36 q4 -9 16 -6 q8 3 10 6 q-8 5 -18 4 q-6 -1 -8 -4z" fill="#d6dde4" stroke="#6c7a88" stroke-width="1.2"/><circle cx="26" cy="33" r="1.6" fill="#111"/><path d="M12 38 v5 M22 40 v5" stroke="#aab" stroke-width="1.4"/><path d="M3 31 l-1 -5" stroke="#cfd6dc" stroke-width="1.2"/>`, 56);
};

export function iconFor(slot: string, it: any, size = 44): string {
  let s = '';
  switch (slot) {
    case 'rod': s = rodIcon(it.color); break;
    case 'reel': s = reelIcon(it.kind, it.counter); break;
    case 'line': s = lineIcon(false); break;
    case 'leader': s = lineIcon(true, !!it.wire); break;
    case 'rig': s = rig(it.id, it.tech); break;
    case 'bait': s = bait(it.cat, it.color, it.id); break;
    case 'hook': s = hookIcon(it.size); break;
    case 'sinker': s = sinkerIcon(); break;
    case 'net': s = netIcon(it.kind === 'gaff'); break;
    case 'cooler': s = coolerIcon(); break;
    case 'light': s = lightIcon(it.id); break;
    default: s = '';
  }
  return s.replace(/width="48" height="48"/, `width="${size}" height="${size}"`);
}
