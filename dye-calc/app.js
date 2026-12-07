// 염색 비율 계산기
// 약 총량(g)을 시험관마다 고른 배수(1~10)대로 나누고, 산화제는 약 총량의 1~10배로 계산한다.
// 예) 100g, 약 1 = 1배, 약 2 = 2배, 산화제 1:2 → 33g + 67g, 산화제 200g, 볼 전체 300g

(() => {
  'use strict';

  const DYE_COLORS = ['#9b5cff', '#e0609a', '#e8a23a', '#3fb5a8'];
  const DEV_COLOR = '#e8e2f2';
  const MAX_DYES = DYE_COLORS.length;
  const MAX_TOTAL = 9999;
  const STORAGE_KEY = 'dyecalc_simple';

  const $ = (sel) => document.querySelector(sel);
  const clampRatio = (v) => Math.min(10, Math.max(1, Math.round(+v) || 1));

  // ---------- 상태 ----------
  // total: 약 총량(g), dyes: 약마다 몇 배, dev: 산화제 1:dev
  const newState = () => ({ total: 0, dyes: [1, 1], dev: 1 });

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (!saved || !Array.isArray(saved.dyes) || !saved.dyes.length) return newState();
      return {
        total: Math.min(MAX_TOTAL, Math.max(0, +(saved.total ?? saved.amt) || 0)),
        dyes: saved.dyes.slice(0, MAX_DYES).map(clampRatio),
        dev: clampRatio(saved.dev),
      };
    } catch {
      return newState();
    }
  }

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* 저장 못 해도 계산은 된다 */ }
  }

  let state = loadState();
  let selected = 0;      // 고른 시험관: 약 번호(0부터) 또는 'dev'
  let typed = '';        // 계산기로 지금 치고 있는 숫자
  let startFresh = true; // 다음 숫자를 누르면 새로 입력할지

  // ---------- 계산 ----------
  const round1 = (v) => Math.round(v * 10) / 10;
  const fmt = (v) => String(round1(v));

  // 총량을 비율대로 나눈다. 1g 단위(20g 미만이면 0.1g)로 반올림하되 합은 꼭 총량과 같게 맞춘다.
  function splitByRatio(total, ratios) {
    const step = total < 20 ? 0.1 : 1;
    const units = Math.round(total / step);
    const sum = ratios.reduce((a, b) => a + b, 0);
    const exact = ratios.map((r) => (units * r) / sum);
    const parts = exact.map(Math.floor);
    let left = units - parts.reduce((a, b) => a + b, 0);
    exact
      .map((v, i) => ({ i, rest: v - parts[i] }))
      .sort((a, b) => b.rest - a.rest)
      .forEach(({ i }) => { if (left > 0) { parts[i]++; left--; } });
    return parts.map((u) => round1(u * step));
  }

  function calculate() {
    const dyeGrams = state.total > 0 ? splitByRatio(state.total, state.dyes) : state.dyes.map(() => 0);
    const devGrams = round1(state.total * state.dev);
    return { dyeGrams, devGrams, bowl: round1(state.total + devGrams) };
  }

  // ---------- 7세그먼트 숫자 ----------
  const SEG_W = 5;
  const horiz = (x1, x2, y) => `${x1},${y} ${x1 + SEG_W / 2},${y - SEG_W / 2} ${x2 - SEG_W / 2},${y - SEG_W / 2} ${x2},${y} ${x2 - SEG_W / 2},${y + SEG_W / 2} ${x1 + SEG_W / 2},${y + SEG_W / 2}`;
  const vert = (x, y1, y2) => `${x},${y1} ${x + SEG_W / 2},${y1 + SEG_W / 2} ${x + SEG_W / 2},${y2 - SEG_W / 2} ${x},${y2} ${x - SEG_W / 2},${y2 - SEG_W / 2} ${x - SEG_W / 2},${y1 + SEG_W / 2}`;
  const SEGMENTS = {
    a: horiz(5, 27, 4), b: vert(28, 5, 27), c: vert(28, 29, 51), d: horiz(5, 27, 52),
    e: vert(4, 29, 51), f: vert(4, 5, 27), g: horiz(5, 27, 28),
  };
  const DIGITS = {
    0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc',
    5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', ' ': '',
  };

  function sevenSegment(text, cellCount) {
    const cells = [];
    for (const ch of text) {
      if (ch === '.') {
        const last = cells[cells.length - 1];
        if (last && !last.dot) last.dot = true;
        else cells.push({ ch: '0', dot: true });
      } else {
        cells.push({ ch: ch in DIGITS ? ch : ' ', dot: false });
      }
    }
    while (cells.length < cellCount) cells.unshift({ ch: ' ', dot: false });

    const cls = (on) => (on ? 'seg-on' : 'seg-off');
    const body = cells.slice(-cellCount).map((c, i) =>
      `<g transform="translate(${i * 38 + 6} 1) skewX(-7)">` +
      Object.entries(SEGMENTS).map(([s, pts]) => `<polygon class="${cls(DIGITS[c.ch].includes(s))}" points="${pts}"/>`).join('') +
      `<circle cx="33" cy="52" r="3" class="${cls(c.dot)}"/></g>`
    ).join('');
    return `<svg viewBox="-4 0 ${cellCount * 38 + 4} 58" role="img" aria-label="${text}g">${body}</svg>`;
  }

  // ---------- 그리기 ----------
  const dyeName = (i) => `약 ${i + 1}`;
  let rackShape = ''; // 시험관 개수가 바뀔 때만 새로 만들어 액체가 부드럽게 차오르게 한다

  function columns(result) {
    const dyes = state.dyes.map((ratio, i) => ({
      key: String(i), color: DYE_COLORS[i], grams: result.dyeGrams[i], top: ratio, name: dyeName(i),
    }));
    const dev = { key: 'dev', color: DEV_COLOR, grams: result.devGrams, top: `1:${state.dev}`, name: '산화제' };
    const add = state.dyes.length < MAX_DYES ? [{ key: 'add' }] : [];
    return [...dyes, ...add, dev];
  }

  function renderRack(cols) {
    const filled = cols.filter((c) => c.key !== 'add');
    const most = Math.max(1, ...filled.map((c) => c.grams));
    ['#grams', '#tubes', '#labels'].forEach((sel) => $(sel).style.setProperty('--n', cols.length));

    $('#grams').innerHTML = cols.map((c) =>
      c.key === 'add' ? '<b></b>' : `<b>${state.total > 0 ? fmt(c.grams) + 'g' : '—'}</b>`
    ).join('');
    $('#labels').innerHTML = cols.map((c) =>
      c.key === 'add' ? '<div><b>+</b>추가</div>' : `<div><b>${c.top}</b>${c.name}</div>`
    ).join('');

    const shape = cols.map((c) => c.key).join(',');
    if (shape !== rackShape) {
      rackShape = shape;
      $('#tubes').innerHTML = cols.map((c) =>
        c.key === 'add'
          ? '<button class="tube add" data-add aria-label="약 추가">+</button>'
          : `<button class="tube" data-tube="${c.key}" aria-label="${c.name} 고르기"><span class="shine"></span><span class="liquid" style="--c:${c.color};height:0%"></span></button>`
      ).join('');
      void $('#tubes').offsetHeight; // 높이 0%에서 시작해 차오르도록
    }
    for (const c of filled) {
      const tube = $(`#tubes [data-tube="${c.key}"]`);
      tube.classList.toggle('on', String(selected) === c.key);
      tube.querySelector('.liquid').style.height = c.grams > 0 ? `${Math.max(6, (c.grams / most) * 82)}%` : '0%';
    }
  }

  function renderPicker() {
    const isDev = selected === 'dev';
    const current = isDev ? state.dev : state.dyes[selected];
    $('#pickerLabel').innerHTML = isDev
      ? '<b>산화제</b> 약의 몇 배? <small>(1 : 숫자)</small>'
      : `<b>${dyeName(selected)}</b> 몇 배 넣을까요?`;
    $('#removeBtn').hidden = isDev || state.dyes.length < 2;
    $('#numbers').innerHTML = Array.from({ length: 10 }, (_, i) => {
      const n = i + 1;
      const label = isDev ? `1 대 ${n}` : `${n}배`;
      return `<button class="glass${current === n ? ' on' : ''}" data-ratio="${n}" aria-label="${label}">${n}</button>`;
    }).join('');
  }

  function renderResult(result) {
    $('#result').innerHTML = state.total > 0
      ? `${state.dyes.join(' : ')} → <b>${result.dyeGrams.map(fmt).join('g + ')}g</b> = ${fmt(state.total)}g<br>` +
        `산화제 1:${state.dev} → <b>${fmt(result.devGrams)}g</b> · 볼 전체 <b>${fmt(result.bowl)}g</b>`
      : '아래 계산기로 약 총량(g)을 넣어 주세요';
    $('#screen').innerHTML = sevenSegment(startFresh ? fmt(state.total) : (typed || '0'), 6);
  }

  function render() {
    const result = calculate();
    renderRack(columns(result));
    renderPicker();
    renderResult(result);
    saveState();
  }

  // ---------- 계산기 ----------
  function pressKey(k) {
    if (/^\d$/.test(k)) {
      if (startFresh) { typed = ''; startFresh = false; }
      if (typed === '0') typed = '';
      const [whole, frac] = typed.split('.');
      const full = frac === undefined ? whole.length >= 4 : frac.length >= 1; // 9999까지, 소수점은 한 자리
      if (!full) typed += k;
    } else if (k === '.') {
      if (startFresh) { typed = '0'; startFresh = false; }
      if (!typed.includes('.')) typed = (typed || '0') + '.';
    } else if (k === 'back') {
      if (startFresh) { typed = fmt(state.total); startFresh = false; }
      typed = typed.slice(0, -1);
    } else if (k === 'clear') {
      typed = '';
      startFresh = false;
    } else if (k === 'done') {
      startFresh = true;
      render();
      return;
    }
    state.total = Math.min(MAX_TOTAL, parseFloat(typed) || 0);
    render();
  }

  // ---------- 동작 ----------
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const d = btn.dataset;

    if (d.key) return pressKey(d.key);

    if (d.tube !== undefined) {
      selected = d.tube === 'dev' ? 'dev' : Number(d.tube);
      return render();
    }

    if (d.ratio) {
      if (selected === 'dev') state.dev = Number(d.ratio);
      else state.dyes[selected] = Number(d.ratio);
      return render();
    }

    if ('add' in d) {
      if (state.dyes.length < MAX_DYES) {
        state.dyes.push(1);
        selected = state.dyes.length - 1;
        render();
      }
      return;
    }

    if (btn.id === 'removeBtn' && selected !== 'dev' && state.dyes.length > 1) {
      state.dyes.splice(selected, 1);
      selected = Math.min(selected, state.dyes.length - 1);
      return render();
    }

    if (btn.id === 'resetBtn') {
      state = newState();
      selected = 0;
      typed = '';
      startFresh = true;
      render();
    }
  });

  // 키보드로도 총량을 넣을 수 있게 (PC용)
  const KEYBOARD = { Backspace: 'back', Delete: 'clear', Escape: 'clear', Enter: 'done', '.': '.' };
  document.addEventListener('keydown', (e) => {
    const k = /^\d$/.test(e.key) ? e.key : KEYBOARD[e.key];
    if (!k) return;
    e.preventDefault();
    pressKey(k);
  });

  render();

  // 홈 화면에 추가했을 때 인터넷이 끊겨도 열리도록
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
