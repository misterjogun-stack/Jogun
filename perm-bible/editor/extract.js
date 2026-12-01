// v3 앱에서 글 전체를 '블록' 단위로 뽑아 편집실용 content.json을 만든다.
const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const out = process.argv[3];

const main = src.slice(src.indexOf('var STEPS = ['), src.indexOf('</script>', src.indexOf('var CHEAT')));
const { STEPS, CLOCK, CHEAT } = new Function(main + '; return {STEPS, CLOCK, CHEAT};')();

const md = s => String(s).replace(/<mark>/g, '**').replace(/<\/mark>/g, '**');
const grab = (re) => { const m = src.match(re); if (!m) throw new Error('not found ' + re); return new Function('return ' + m[1])(); };
const MIX = grab(/\/\* 약제 : 정제수 비율[^\n]*\n\s*var PRESETS = (\[[\s\S]*?\n  \]);/);
const WHEEL = grab(/var PRESETS = (\[\s*\{ w: 0\.5[\s\S]*?\n  \]);/);
const RODS = grab(/var RODS = (\[[\s\S]*?\n  \]);/);

const blocks = [];
const add = (b) => blocks.push(b);

STEPS.forEach((s) => {
  const ch = s.n;
  add({ id: `s${ch}-head`, ch, kind: 'head', label: '장 머리',
    text: `제목: ${s.title}\n부제: ${s.sub}\n핵심 문장: ${md(s.core)}\n시그니처 설명: ${s.sig.kr}` });
  s.sections.forEach((sec, i) => {
    let t = `## ${sec.h}\n\n` + sec.p.map(md).join('\n\n');
    if (sec.spec) t += `\n\n[표] ${sec.spec.h}\n` + sec.spec.rows.map(r => r.join(' | ')).join('\n');
    if (sec.table) t += `\n\n[표] ${sec.table.h}\n메모: ${sec.table.note}\n` + [sec.table.head, ...sec.table.rows].map(r => r.join(' | ')).join('\n');
    add({ id: `s${ch}-sec${String(i + 1).padStart(2, '0')}`, ch, kind: 'sec', label: sec.h, text: t });
  });
  add({ id: `s${ch}-apply`, ch, kind: 'apply', label: '일반펌·열펌에 쓰기 (응용 박스)', text: s.apply.items.map(x => '- ' + md(x)).join('\n') });
  if (s.videos.length) add({ id: `s${ch}-videos`, ch, kind: 'videos', label: '영상 자리', text: s.videos.map(v => `- ${v.t} / ${v.d}`).join('\n') });
  add({ id: `s${ch}-check`, ch, kind: 'check', label: '체크리스트', text: s.check.map(x => '- ' + md(x)).join('\n') });
});

// 계기판 문구 (각 장에 붙임)
add({ id: 'hud-mix', ch: '04', kind: 'hud', label: '계기판 — 사리곰탕 농도 (단계별 설명)',
  text: MIX.map(p => `${p.ratio} (${p.tex}) | ${p.note}`).join('\n') });
add({ id: 'hud-preview', ch: '05', kind: 'hud', label: '계기판 — 미리보기 롯드 (아래 설명 한 줄)',
  text: '약 묻은 상태 그대로 풀어 릿지가 아닌 컬 직경을 확인해요' });
add({ id: 'hud-rod', ch: '06', kind: 'hud', label: '계기판 — 21 공식 (호수별 설명)',
  text: RODS.map(r => `${r.n}호 (${r.h}mm) | ${r.note}`).join('\n') });
add({ id: 'clock', ch: '07', kind: 'hud', label: '시계 회전 공식 도식',
  text: `제목: ${CLOCK.title.join('')}\n설명: ${CLOCK.sub}\n` +
    CLOCK.defs.map(d => `${d.b} | ${d.p}`).join('\n') + `\n바퀴수 안내: ${CLOCK.wheels.hint}\n` +
    CLOCK.curls.items.map(d => `${d.b} | ${d.p}`).join('\n') });
add({ id: 'hud-wheel', ch: '07', kind: 'hud', label: '계기판 — 바퀴수 (단계별 설명)',
  text: WHEEL.map(p => `${p.label} ${p.key}컬 | ${p.note}`).join('\n') });

// 현장 요약표
add({ id: 'cheat-head', ch: '요약', kind: 'head', label: '현장 요약표 머리', text: `제목: ${CHEAT.title.join('')}\n설명: ${CHEAT.sub}` });
CHEAT.cards.forEach(c => {
  let rows;
  if (c.kind === 'steps') rows = c.rows.map(r => `${r.s} ${r.t} | ${r.d}`);
  else if (c.kind === 'scale') rows = c.cells.map(r => `${r.k} | ${r.d}`).concat(c.note ? ['메모: ' + c.note] : []);
  else if (c.kind === 'conv') rows = [c.head, ...c.rows].map(r => r.join(' | '));
  else rows = c.rows.map(r => `${r.k} | ${r.v}`);
  add({ id: `cheat-${c.n}`, ch: '요약', kind: 'cheat', label: `카드 ${c.n} — ${c.t}`, text: rows.join('\n') });
});

// v3에서 바뀐 블록 표시
const CHANGES = [
  ['F1', '꺼져서 볼륨이 필요한 곳은'], ['F2', '손가락으로 돌려보는 계기판'], ['F3', '모양을 잡기 전엔 언제나 테스트로'],
  ['F4', '02~09장의 순서를'], ['F5', '열펌 기기는 기기마다 기준이'], ['F6', '아이롱펌은 풀 롯드가 없으니'],
  ['F6', '롯드가 있으면 2차 전에 풀기'], ['F7', '여기서도 릿지가 아니라 직경이에요'], ['F8', '1 : 1 (크림+물)'],
  ['F9', '계기판은 여기까지'], ['A1', '자주 나오는 말, 먼저 맞춰둘게요'], ['A2', '제조사 사용설명서에 나온 방법대로 피부 테스트'],
  ['A3', '약 바르기 전에, 커트는 끝내요'], ['A4', '약을 바를 땐 장갑을 껴요'], ['A5', '그래도 데였다면'],
  ['A6', '시술 기록 카드'], ['A7', '약이 눈이나 피부에 닿았다면'], ['A8', '흐르는 시원한 물 10분 이상 · 얼음·물집 금지']
];
const NOTE = { F: 'v3에서 고침', A: 'v3에서 새로 넣음' };
for (const [cid, key] of CHANGES) {
  const b = blocks.find(b => b.text.includes(key));
  if (!b) throw new Error('change not mapped: ' + cid + ' ' + key);
  b.v3 = b.v3 || [];
  if (!b.v3.includes(NOTE[cid[0]])) b.v3.push(NOTE[cid[0]]);
}

const CHAPTERS = STEPS.map(s => ({ n: s.n, t: s.title })).concat([{ n: '요약', t: '현장 요약표' }]);
fs.writeFileSync(out, JSON.stringify({ version: 'v3', chapters: CHAPTERS, blocks }));
console.log('blocks', blocks.length, 'bytes', fs.statSync(out).size);
const byCh = {}; blocks.forEach(b => byCh[b.ch] = (byCh[b.ch] || 0) + 1); console.log(byCh);
console.log('v3-marked', blocks.filter(b => b.v3).map(b => b.id).join(' '));
