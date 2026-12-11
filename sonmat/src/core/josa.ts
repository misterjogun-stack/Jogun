// 한국어 조사 자동 선택
export function josa(word: string, pair: string): string {
  const c = word.charCodeAt(word.length - 1);
  const has = c >= 0xAC00 && c <= 0xD7A3 ? (c - 0xAC00) % 28 !== 0 : false;
  const [a, b] = pair.split('/');
  if (pair === '으로/로') return word + ((has && (c - 0xAC00) % 28 !== 8) ? '으로' : '로');
  return word + (has ? a : b);
}
