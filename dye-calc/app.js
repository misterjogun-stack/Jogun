// 비율 계산기 (기본 이름: 염색 계산기)
// 총량(g)을 시험관마다 고른 배수(1~10)대로 나누고, 마지막 시험관(기본 이름: 산화제)은 총량의 1~10배로 계산한다.
// 첨가제는 총량의 5~50%(5% 단위)로 더한다. 예) 총량 100g, 첨가제 10% → 10g
// 예) 100g, 약 1 = 1배, 약 2 = 2배, 산화제 1:2 → 33g + 67g, 산화제 200g, 볼 전체 300g
// 제목과 시험관 이름은 바꿀 수 있어서 염색 말고 다른 배합에도 쓸 수 있다.

(() => {
  'use strict';

  const DYE_COLORS = ['#9b5cff', '#e0609a', '#e8a23a', '#3fb5a8'];
  const DEV_COLOR = '#e8e2f2';
  const MIX_COLOR = '#5ec8f2';
  const MIX_STEPS = Array.from({ length: 10 }, (_, i) => (i + 1) * 5); // 5, 10, … 50 (%)
  const MAX_DYES = DYE_COLORS.length;
  const MAX_TOTAL = 9999;
  const MAX_NAME = 8;   // 시험관 이름 (시험관 아래에 들어갈 길이)
  const MAX_TITLE = 14;
  const DEFAULT_TITLE = '염색 계산기';
  const DEFAULT_DEV_NAME = '산화제';
  const DEFAULT_MIX_NAME = '첨가제';
  const STORAGE_KEY = 'dyecalc_simple';
  const SOUND_KEY = 'dyecalc_sound';

  const $ = (sel) => document.querySelector(sel);
  const clampRatio = (v) => Math.min(10, Math.max(1, Math.round(+v) || 1));
  const clampPercent = (v) => Math.min(50, Math.max(0, Math.round((+v || 0) / 5) * 5)); // 0 = 첨가제 없음
  const cleanName = (v, max = MAX_NAME) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- 효과음 (Web Audio로 직접 만든 짧은 소리, 파일 없음) ----------
  const sound = (() => {
    let ctx = null;
    let on = true;
    try { on = localStorage.getItem(SOUND_KEY) !== 'off'; } catch { /* 기본은 켜짐 */ }

    function audio() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }

    // freq에서 시작해 to로 미끄러지는 한 음. 유리 느낌을 내려고 짧게 세게 시작해 빠르게 사라진다.
    function tone({ freq, to, type = 'sine', dur = 0.12, gain = 0.15, delay = 0 }) {
      const c = audio();
      if (!c) return;
      const t = c.currentTime + delay;
      const osc = c.createOscillator();
      const amp = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.exponentialRampToValueAtTime(gain, t + 0.008);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(amp).connect(c.destination);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    }

    const glass = (freq, dur, gain, delay = 0) => {
      tone({ freq, dur, gain, delay });
      tone({ freq: freq * 2.76, dur: dur * 0.6, gain: gain * 0.3, delay }); // 유리 특유의 높은 배음
    };

    const SOUNDS = {
      key: () => tone({ freq: 1500, to: 950, type: 'triangle', dur: 0.05, gain: 0.07 }),            // 계산기 버튼: 딸깍
      ratio: (n) => glass(440 * 2 ** (((n - 1) * 2) / 12), 0.28, 0.12),                              // 숫자가 클수록 높은 '팅'
      tube: () => { glass(2093, 0.35, 0.06); glass(3136, 0.25, 0.03, 0.04); },                       // 시험관 고르기: 짤랑
      add: () => tone({ freq: 260, to: 760, dur: 0.16, gain: 0.18 }),                                // 추가: 뽀록
      remove: () => tone({ freq: 760, to: 220, dur: 0.18, gain: 0.15 }),                             // 빼기
      done: () => { glass(784, 0.22, 0.11); glass(1175, 0.4, 0.11, 0.09); },                          // 완료: 딩동
      reset: () => tone({ freq: 880, to: 330, type: 'triangle', dur: 0.3, gain: 0.1 }),              // 처음부터
      save: () => glass(1319, 0.25, 0.1),                                                            // 이름 저장
    };

    return {
      get on() { return on; },
      toggle() {
        on = !on;
        try { localStorage.setItem(SOUND_KEY, on ? 'on' : 'off'); } catch { /* 무시 */ }
        if (on) SOUNDS.done();
      },
      play(name, arg) {
        if (!on) return;
        try { SOUNDS[name](arg); } catch { /* 소리가 안 나도 계산은 된다 */ }
      },
    };
  })();

  // ---------- 상태 ----------
  // total: 총량(g), dyes: 시험관마다 몇 배, names: 시험관 이름('' = 기본 이름),
  // mix: 첨가제 %(0 = 없음), dev: 마지막 시험관 1:dev
  const newState = (keep = {}) => ({
    title: keep.title || '',
    total: 0,
    dyes: [1, 1],
    names: (keep.names || []).slice(0, 2),
    mix: 0,
    mixName: keep.mixName || '',
    dev: 1,
    devName: keep.devName || '',
  });

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (!saved || !Array.isArray(saved.dyes) || !saved.dyes.length) return newState();
      const dyes = saved.dyes.slice(0, MAX_DYES).map(clampRatio);
      return {
        title: cleanName(saved.title, MAX_TITLE),
        total: Math.min(MAX_TOTAL, Math.max(0, +(saved.total ?? saved.amt) || 0)),
        dyes,
        names: dyes.map((_, i) => cleanName((saved.names || [])[i])),
        mix: clampPercent(saved.mix),
        mixName: cleanName(saved.mixName),
        dev: clampRatio(saved.dev),
        devName: cleanName(saved.devName),
      };
    } catch {
      return newState();
    }
  }

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* 저장 못 해도 계산은 된다 */ }
  }

  let state = loadState();
  let selected = 0;      // 고른 시험관: 번호(0부터), 'mix'(첨가제) 또는 'dev'
  let editing = null;    // 이름을 바꾸는 중인 것: 'title', 'tube' 또는 null
  let typed = '';        // 계산기로 지금 치고 있는 숫자
  let startFresh = true; // 다음 숫자를 누르면 새로 입력할지

  const titleOf = () => state.title || DEFAULT_TITLE;
  const dyeName = (i) => state.names[i] || `약 ${i + 1}`;
  const devName = () => state.devName || DEFAULT_DEV_NAME;
  const mixName = () => state.mixName || DEFAULT_MIX_NAME;
  const selectedName = () => (selected === 'dev' ? devName() : selected === 'mix' ? mixName() : dyeName(selected));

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
    const step = state.total < 20 ? 0.1 : 1; // 약과 같은 단위로 반올림
    const mixGrams = round1(Math.round((state.total * state.mix) / 100 / step) * step);
    return { dyeGrams, devGrams, mixGrams, bowl: round1(state.total + devGrams + mixGrams) };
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

  // ---------- 아이콘 ----------
  const ICON_PEN = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#e6dcff" stroke-width="2" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>';
  const ICON_SOUND = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
  const ICON_MUTE = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';

  const nameEditor = (value, label, placeholder) =>
    `<form class="name-edit" data-name-form>` +
    `<input id="nameInput" maxlength="${editing === 'title' ? MAX_TITLE : MAX_NAME}" value="${esc(value)}" placeholder="${esc(placeholder)}" aria-label="${esc(label)}" autocomplete="off" enterkeyhint="done">` +
    `<button class="glass">확인</button></form>`;

  // ---------- 그리기 ----------
  let rackShape = ''; // 시험관 개수가 바뀔 때만 새로 만들어 액체가 부드럽게 차오르게 한다

  function columns(result) {
    const dyes = state.dyes.map((ratio, i) => ({
      key: String(i), color: DYE_COLORS[i], grams: result.dyeGrams[i], top: ratio, name: dyeName(i),
    }));
    const add = state.dyes.length < MAX_DYES ? [{ key: 'add' }] : [];
    const mix = { key: 'mix', color: MIX_COLOR, grams: result.mixGrams, top: state.mix ? `${state.mix}%` : '없음', name: mixName() };
    const dev = { key: 'dev', color: DEV_COLOR, grams: result.devGrams, top: `1:${state.dev}`, name: devName() };
    return [...dyes, ...add, mix, dev];
  }

  function renderHeader() {
    document.title = titleOf();
    if (editing !== 'title') {
      $('#titleSlot').innerHTML = `<button class="title" id="titleBtn" aria-label="제목 바꾸기"><h1>${esc(titleOf())}</h1>${ICON_PEN}</button>`;
    }
    const btn = $('#soundBtn');
    btn.innerHTML = sound.on ? ICON_SOUND : ICON_MUTE;
    btn.classList.toggle('off', !sound.on);
    btn.setAttribute('aria-label', sound.on ? '효과음 끄기' : '효과음 켜기');
  }

  function renderRack(cols) {
    const filled = cols.filter((c) => c.key !== 'add');
    const most = Math.max(1, ...filled.map((c) => c.grams));
    ['#grams', '#tubes', '#labels'].forEach((sel) => $(sel).style.setProperty('--n', cols.length));

    $('#grams').innerHTML = cols.map((c) =>
      c.key === 'add' ? '<b></b>' : `<b>${state.total > 0 && !(c.key === 'mix' && !state.mix) ? fmt(c.grams) + 'g' : '—'}</b>`
    ).join('');
    $('#labels').innerHTML = cols.map((c) =>
      c.key === 'add' ? '<div><b>+</b>추가</div>' : `<div><b>${c.top}</b>${esc(c.name)}</div>`
    ).join('');

    const shape = cols.map((c) => c.key).join(',');
    if (shape !== rackShape) {
      rackShape = shape;
      $('#tubes').innerHTML = cols.map((c) =>
        c.key === 'add'
          ? '<button class="tube add" data-add aria-label="시험관 추가">+</button>'
          : `<button class="tube" data-tube="${c.key}"><span class="shine"></span><span class="liquid" style="--c:${c.color};height:0%"></span></button>`
      ).join('');
      void $('#tubes').offsetHeight; // 높이 0%에서 시작해 차오르도록
    }
    for (const c of filled) {
      const tube = $(`#tubes [data-tube="${c.key}"]`);
      tube.setAttribute('aria-label', `${c.name} 고르기`);
      tube.classList.toggle('on', String(selected) === c.key);
      tube.querySelector('.liquid').style.height = c.grams > 0 ? `${Math.max(6, (c.grams / most) * 82)}%` : '0%';
    }
  }

  function renderPicker() {
    const isDev = selected === 'dev';
    const isMix = selected === 'mix';
    const name = esc(selectedName());

    if (editing === 'tube') {
      if (!$('#pickerHead [data-name-form]')) {
        const value = isDev ? state.devName : isMix ? state.mixName : state.names[selected];
        const fallback = isDev ? DEFAULT_DEV_NAME : isMix ? DEFAULT_MIX_NAME : `약 ${selected + 1}`;
        $('#pickerHead').innerHTML = nameEditor(value || '', '시험관 이름', fallback);
      }
    } else {
      let label = `<b>${name}</b> 몇 배 넣을까요?`;
      let extra = state.dyes.length > 1 ? '<button class="glass remove" id="removeBtn">빼기</button>' : '';
      if (isDev) { label = `<b>${name}</b> 총량의 몇 배? <small>(1 : 숫자)</small>`; extra = ''; }
      if (isMix) { label = `<b>${name}</b> 총량의 몇 %?`; extra = state.mix ? '<button class="glass remove" id="noMixBtn">없음</button>' : ''; }
      $('#pickerHead').innerHTML = `<span>${label}</span><button class="glass" id="renameBtn">이름</button>${extra}`;
    }

    const numbers = $('#numbers');
    numbers.classList.toggle('percent', isMix);
    if (isMix) {
      numbers.innerHTML = MIX_STEPS.map((p) =>
        `<button class="glass${state.mix === p ? ' on' : ''}" data-percent="${p}" aria-label="${p}%">${p}%</button>`
      ).join('');
      return;
    }
    const current = isDev ? state.dev : state.dyes[selected];
    numbers.innerHTML = Array.from({ length: 10 }, (_, i) => {
      const n = i + 1;
      const label = isDev ? `1 대 ${n}` : `${n}배`;
      return `<button class="glass${current === n ? ' on' : ''}" data-ratio="${n}" aria-label="${label}">${n}</button>`;
    }).join('');
  }

  function renderResult(result) {
    $('#result').innerHTML = state.total > 0
      ? `${state.dyes.join(' : ')} → <b>${result.dyeGrams.map(fmt).join('g + ')}g</b> = ${fmt(state.total)}g<br>` +
        `${esc(devName())} 1:${state.dev} → <b>${fmt(result.devGrams)}g</b>` +
        (state.mix
          ? ` · ${esc(mixName())} ${state.mix}% → <b>${fmt(result.mixGrams)}g</b><br>전체 <b>${fmt(result.bowl)}g</b>`
          : ` · 전체 <b>${fmt(result.bowl)}g</b>`)
      : '아래 계산기로 총량(g)을 넣어 주세요';
    $('#screen').innerHTML = sevenSegment(startFresh ? fmt(state.total) : (typed || '0'), 6);
  }

  function render() {
    const result = calculate();
    renderHeader();
    renderRack(columns(result));
    renderPicker();
    renderResult(result);
    saveState();
  }

  // ---------- 이름 바꾸기 ----------
  function startEditing(what) {
    editing = what;
    if (what === 'title') {
      $('#titleSlot').innerHTML = nameEditor(state.title, '제목', DEFAULT_TITLE);
    }
    render();
    const input = $('#nameInput');
    input.focus();
    input.select();
  }

  // 입력한 이름을 상태에 넣는다. 화면은 부른 쪽에서 다시 그린다.
  function commitName() {
    const input = $('#nameInput');
    if (input) {
      if (editing === 'title') state.title = cleanName(input.value, MAX_TITLE);
      else if (selected === 'dev') state.devName = cleanName(input.value);
      else if (selected === 'mix') state.mixName = cleanName(input.value);
      else state.names[selected] = cleanName(input.value);
    }
    editing = null;
    sound.play('save');
  }

  function finishEditing() {
    if (!editing) return;
    commitName();
    render();
  }

  function cancelEditing() {
    editing = null;
    render();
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
      sound.play('done');
      render();
      return;
    }
    sound.play('key');
    state.total = Math.min(MAX_TOTAL, parseFloat(typed) || 0);
    render();
  }

  // ---------- 동작 ----------
  document.addEventListener('submit', (e) => {
    e.preventDefault();
    finishEditing();
  });

  // 입력칸 밖을 누르면 이름을 저장한다 (확인 버튼을 눌러도 같다).
  // 여기서 바로 다시 그리면 누른 버튼이 바뀌어 클릭이 사라지므로, 다시 그리기는 클릭 때 한다.
  let redrawAfterTap = false;
  document.addEventListener('pointerdown', (e) => {
    if (!editing || e.target.closest('[data-name-form]')) return;
    commitName();
    redrawAfterTap = true;
    setTimeout(() => { if (redrawAfterTap) { redrawAfterTap = false; render(); } }, 800);
  }, true);

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (redrawAfterTap) { redrawAfterTap = false; render(); }
    if (!btn || btn.closest('[data-name-form]')) return;
    const d = btn.dataset;

    if (d.key) return pressKey(d.key);

    if (d.tube !== undefined) {
      selected = d.tube === 'dev' || d.tube === 'mix' ? d.tube : Number(d.tube);
      sound.play('tube');
      return render();
    }

    if (d.ratio) {
      const n = Number(d.ratio);
      if (selected === 'dev') state.dev = n;
      else state.dyes[selected] = n;
      sound.play('ratio', n);
      return render();
    }

    if (d.percent) {
      state.mix = clampPercent(d.percent);
      sound.play('ratio', state.mix / 5);
      return render();
    }

    if ('add' in d) {
      if (state.dyes.length < MAX_DYES) {
        state.dyes.push(1);
        state.names.push('');
        selected = state.dyes.length - 1;
        sound.play('add');
        render();
      }
      return;
    }

    switch (btn.id) {
      case 'removeBtn':
        if (typeof selected === 'number' && state.dyes.length > 1) {
          state.dyes.splice(selected, 1);
          state.names.splice(selected, 1);
          selected = Math.min(selected, state.dyes.length - 1);
          sound.play('remove');
          render();
        }
        break;
      case 'noMixBtn':
        state.mix = 0;
        sound.play('remove');
        render();
        break;
      case 'renameBtn':
        startEditing('tube');
        break;
      case 'titleBtn':
        startEditing('title');
        break;
      case 'soundBtn':
        sound.toggle();
        render();
        break;
      case 'resetBtn':
        // 숫자는 처음으로 되돌리고, 직접 바꾼 제목과 이름은 남긴다
        state = newState(state);
        selected = 0;
        typed = '';
        startFresh = true;
        sound.play('reset');
        render();
        break;
    }
  });

  // 키보드로도 총량을 넣을 수 있게 (PC용). 이름을 바꾸는 중에는 쓰지 않는다.
  const KEYBOARD = { Backspace: 'back', Delete: 'clear', Escape: 'clear', Enter: 'done', '.': '.' };
  document.addEventListener('keydown', (e) => {
    if (editing && e.key === 'Escape') return cancelEditing(); // 이름 바꾸기 취소
    if (editing || e.target.matches('input')) return;
    const k = /^\d$/.test(e.key) ? e.key : KEYBOARD[e.key];
    if (!k) return;
    e.preventDefault();
    pressKey(k);
  });

  render();

  // ---------- 여는 화면 ----------
  // 직접 바꾼 제목을 보여 주고, 1.7초 뒤(누르면 바로) 사라진다.
  const splash = $('#splash');
  $('#splashTitle').textContent = titleOf();
  const hideSplash = () => {
    if (splash.classList.contains('gone')) return;
    splash.classList.add('gone');
    setTimeout(() => splash.remove(), 500);
  };
  splash.addEventListener('pointerdown', hideSplash);
  setTimeout(hideSplash, matchMedia('(prefers-reduced-motion: reduce)').matches ? 700 : 1700);

  // 홈 화면에 추가했을 때 인터넷이 끊겨도 열리도록
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
