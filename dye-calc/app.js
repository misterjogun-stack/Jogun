// MixLab: 비율 계산기
// 총량(g)을 시험관마다 고른 배수(1~10)대로 나누고, 마지막 시험관(기본 이름: 산화제)은 총량의 1~10배로 계산한다.
// 첨가제는 총량의 5~50%(5% 단위)로 더한다. 예) 총량 100g, 첨가제 10% → 10g
// 예) 100g, 약 1 = 1배, 약 2 = 2배, 산화제 1:2 → 33.3g + 66.7g, 산화제 200g, 볼 전체 300g
// 제목, 시험관 이름과 색(무지개 일곱 색)을 바꿀 수 있어서 염색 말고 다른 배합에도 쓸 수 있다.
// 배합은 레시피로 이름을 붙여 이 기기에 저장해 두고 다시 불러올 수 있다.

(() => {
  'use strict';

  // 시험관 색. 고르는 칸에는 무지개 일곱 색과 흰색(PICKER)만 나오고,
  // 브라운·그레이 같은 나머지는 이름에 그 색 이름이 들어 있을 때 저절로 칠해진다. '' = 자리마다 정해진 기본 색.
  const PALETTE = {
    red: ['빨강', '#ef4444'], orange: ['주황', '#f97316'], yellow: ['노랑', '#facc15'], green: ['초록', '#22c55e'],
    blue: ['파랑', '#3b82f6'], indigo: ['남색', '#4f46e5'], violet: ['보라', '#a855f7'], white: ['흰색', '#e8e2f2'],
    pink: ['핑크', '#ec4899'], brown: ['갈색', '#9a6440'], gray: ['회색', '#a3a8b3'], black: ['검정', '#5d5668'], beige: ['베이지', '#d9c09a'],
  };
  const PICKER = ['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'violet', 'white'];
  const DYE_DEFAULTS = ['violet', 'red', 'orange', 'green']; // 약 시험관 1~4의 기본 색
  const MIX_DEFAULT = 'blue';
  const DEV_DEFAULT = 'white';
  const MIX_STEPS = Array.from({ length: 10 }, (_, i) => (i + 1) * 5); // 5, 10, … 50 (%)
  const MAX_DYES = DYE_DEFAULTS.length;
  const MAX_TOTAL = 9999;
  const MAX_NAME = 8;   // 시험관 이름 (시험관 아래에 들어갈 길이)
  const MAX_TITLE = 14;
  const DEFAULT_TITLE = 'MixLab';
  const OLD_TITLES = ['염색 계산기', '비율계산기', '비율 계산기', '믹스랩']; // 예전 기본 이름은 새 이름으로 바꿔 보여 준다
  const DEFAULT_DEV_NAME = '산화제';
  const DEFAULT_MIX_NAME = '첨가제';
  const STORAGE_KEY = 'dyecalc_simple';
  const SOUND_KEY = 'dyecalc_sound';
  const RECIPE_KEY = 'mixlab_recipes';
  const MAX_RECIPES = 50;
  const MAX_RECIPE_NAME = 16;
  const CLIENT_KEY = 'mixlab_clients';
  const MAX_CLIENTS = 300;
  const FEEDBACK_URL = 'https://ig.me/m/soowan_jg'; // 인스타그램 DM 창이 바로 열린다

  const $ = (sel) => document.querySelector(sel);
  const clampRatio = (v) => Math.min(10, Math.max(1, Math.round(+v) || 1));
  const clampTotal = (v) => Math.min(MAX_TOTAL, Math.max(0, +v || 0));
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
  // colors: 시험관 색(PALETTE 키, '' = 기본 색), mix: 첨가제 %(0 = 없음), dev: 마지막 시험관 1:dev
  const newState = (keep = {}) => ({
    title: keep.title || '',
    total: 0,
    dyes: [1, 1],
    names: (keep.names || []).slice(0, 2),
    colors: (keep.colors || []).slice(0, 2),
    mix: 0,
    mixName: keep.mixName || '',
    mixColor: keep.mixColor || '',
    dev: 1,
    devName: keep.devName || '',
    devColor: keep.devColor || '',
  });

  // 저장해 둔 배합(마지막 화면이나 레시피)을 믿지 않고 범위 안으로 다시 맞춘다
  function cleanMix(saved) {
    const dyes = saved.dyes.slice(0, MAX_DYES).map(clampRatio);
    return {
      total: clampTotal(saved.total ?? saved.amt), // amt: 예전 저장 형식
      dyes,
      names: dyes.map((_, i) => cleanName((saved.names || [])[i])),
      colors: dyes.map((_, i) => cleanColor((saved.colors || [])[i])),
      mix: clampPercent(saved.mix),
      mixName: cleanName(saved.mixName),
      mixColor: cleanColor(saved.mixColor),
      dev: clampRatio(saved.dev),
      devName: cleanName(saved.devName),
      devColor: cleanColor(saved.devColor),
    };
  }
  const cleanColor = (v) => (Object.prototype.hasOwnProperty.call(PALETTE, v) ? v : '');
  const isMix = (v) => v && Array.isArray(v.dyes) && v.dyes.length > 0;

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (!isMix(saved)) return newState();
      const title = cleanName(saved.title, MAX_TITLE);
      return { title: OLD_TITLES.includes(title) ? '' : title, ...cleanMix(saved) };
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
  // 시험관 key('0'~'3', 'mix', 'dev')의 기본 색과 지금 색
  const defaultKey = (key) => (key === 'dev' ? DEV_DEFAULT : key === 'mix' ? MIX_DEFAULT : DYE_DEFAULTS[key]);
  const colorKey = (key) => (key === 'dev' ? state.devColor : key === 'mix' ? state.mixColor : state.colors[key]) || defaultKey(key);
  const colorOf = (key) => PALETTE[colorKey(key)][1];
  const selectedColor = () => colorOf(String(selected));

  // ---------- 계산 ----------
  const round1 = (v) => Math.round(v * 10) / 10;
  const fmt = (v) => String(round1(v));

  // 총량을 비율대로 나눈다. 같은 배수는 늘 같은 양이 되도록 칸마다 따로 0.1g 단위로 반올림한다.
  // 예) 200g을 1:1:1 → 66.7g씩 (1g 단위로 억지로 합을 맞추면 67g, 67g, 66g처럼 달라 보인다)
  function splitByRatio(total, ratios) {
    const sum = ratios.reduce((a, b) => a + b, 0);
    return ratios.map((r) => round1((total * r) / sum));
  }

  function calculate() {
    const dyeGrams = state.total > 0 ? splitByRatio(state.total, state.dyes) : state.dyes.map(() => 0);
    const devGrams = round1(state.total * state.dev);
    const mixGrams = round1((state.total * state.mix) / 100);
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
      key: String(i), color: colorOf(String(i)), grams: result.dyeGrams[i], top: ratio, name: dyeName(i),
    }));
    const add = state.dyes.length < MAX_DYES ? [{ key: 'add' }] : [];
    const mix = { key: 'mix', color: colorOf('mix'), grams: result.mixGrams, top: state.mix ? `${state.mix}%` : '없음', name: mixName() };
    const dev = { key: 'dev', color: colorOf('dev'), grams: result.devGrams, top: `1:${state.dev}`, name: devName() };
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

    // 고른 시험관은 그램과 이름도 그 시험관 색으로 밝힌다
    const mark = (c) => (String(selected) === c.key ? ` class="on" style="--c:${c.color}"` : '');
    $('#grams').innerHTML = cols.map((c) =>
      c.key === 'add' ? '<b></b>' : `<b${mark(c)}>${state.total > 0 && !(c.key === 'mix' && !state.mix) ? fmt(c.grams) + 'g' : '—'}</b>`
    ).join('');
    $('#labels').innerHTML = cols.map((c) =>
      c.key === 'add' ? '<div><b>+</b>추가</div>' : `<div${mark(c)}><b>${c.top}</b>${esc(c.name)}</div>`
    ).join('');
    $('.stage').classList.toggle('crowded', cols.length > 5); // 칸이 많으면 글씨를 조금 줄인다

    const shape = cols.map((c) => c.key).join(',');
    if (shape !== rackShape) {
      rackShape = shape;
      $('#tubes').innerHTML = cols.map((c) =>
        c.key === 'add'
          ? '<button class="tube add" data-add aria-label="시험관 추가">+</button>'
          : `<button class="tube" data-tube="${c.key}" style="--c:${c.color}"><span class="shine"></span><span class="liquid" style="height:0%"></span></button>`
      ).join('');
      void $('#tubes').offsetHeight; // 높이 0%에서 시작해 차오르도록
    }
    for (const c of filled) {
      const tube = $(`#tubes [data-tube="${c.key}"]`);
      tube.setAttribute('aria-label', `${c.name} 고르기`);
      tube.setAttribute('aria-pressed', String(String(selected) === c.key));
      tube.classList.toggle('on', String(selected) === c.key);
      tube.style.setProperty('--c', c.color);
      tube.querySelector('.liquid').style.height = c.grams > 0 ? `${Math.max(6, (c.grams / most) * 82)}%` : '0%';
    }
    if (three) three.update(filled.map((c) => ({ key: c.key, color: c.color, grams: c.grams })), String(selected));
  }

  function renderPicker() {
    const isDev = selected === 'dev';
    const isMix = selected === 'mix';
    const name = `<i class="dot" style="--c:${selectedColor()}"></i>${esc(selectedName())}`;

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
      $('#pickerHead').innerHTML = `<span>${label}</span><button class="glass" id="renameBtn">이름·색</button>${extra}`;
    }

    const numbers = $('#numbers');
    numbers.classList.toggle('percent', isMix && editing !== 'tube');
    numbers.classList.toggle('swatches', editing === 'tube');
    if (editing === 'tube') {
      // 이름을 바꾸는 동안에는 숫자 자리에 색을 보여 준다: 무지개 일곱 색 + 흰색
      const now = colorKey(String(selected));
      numbers.innerHTML = PICKER.map((k) => [k, PALETTE[k]]).map(([k, [label, c]]) =>
        `<button class="glass${now === k ? ' on' : ''}" data-color="${k}" style="--c:${c}" aria-label="${label}"><i></i>${label}</button>`
      ).join('');
      return;
    }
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
          : ` · 전체 <b>${fmt(result.bowl)}g</b>`) +
        '<button class="scale-btn" id="scaleBtn">저울로 넣기</button>'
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
      const name = cleanName(input.value);
      const color = colorFor(name); // 이름에 색 이름(브라운, 블루…)이 있으면 그 색으로 칠한다
      if (editing === 'title') state.title = cleanName(input.value, MAX_TITLE);
      else if (selected === 'dev') { state.devName = name; if (color) state.devColor = color; }
      else if (selected === 'mix') { state.mixName = name; if (color) state.mixColor = color; }
      else { state.names[selected] = name; if (color) state.colors[selected] = color; }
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

  // 고른 시험관의 색을 바꾼다. 이름 입력칸은 그대로 열어 둔다.
  function pickColor(color) {
    if (selected === 'dev') state.devColor = color;
    else if (selected === 'mix') state.mixColor = color;
    else state.colors[selected] = color;
    sound.play('tube');
    render();
  }

  // ---------- 저울로 넣기 ----------
  // 볼을 저울에 올리고 0으로 맞춘 뒤 차례로 넣을 때, 칸마다 저울에 떠야 할 숫자(지금까지 넣은 양의 합)를 보여 준다.
  // 순서는 시험관이 놓인 순서(약 → 첨가제 → 산화제)를 따른다.
  const scaleSheet = $('#scaleSheet');
  let step = 0;

  function scaleSteps() {
    let sum = 0;
    return columns(calculate())
      .filter((c) => c.key !== 'add' && c.grams > 0)
      .map((c) => { sum += c.grams; return { name: c.name, color: c.color, add: c.grams, at: sum }; });
  }

  function renderScale() {
    const steps = scaleSteps();
    const cur = steps[step];
    const now = $('#scaleNow');
    now.classList.toggle('done', !cur);
    now.innerHTML = cur
      ? `<div class="who" style="color:${cur.color}"><span class="dot"></span><b>${step + 1}. ${esc(cur.name)} 넣기</b></div>` +
        '<div class="until">저울이 이 숫자가 될 때까지</div>' +
        `<div class="big">${fmt(cur.at)}<small>g</small></div>` +
        `<div class="add">이번에 넣는 양 +${fmt(cur.add)}g</div>` +
        `<button class="next" data-next>${step + 1 < steps.length ? '다 넣었어요 → 다음' : '다 넣었어요'}</button>`
      : `<div class="big">다 넣었어요</div><div class="add">볼 전체 ${fmt(steps.length ? steps[steps.length - 1].at : 0)}g</div>`;
    $('#scaleList').innerHTML = steps.map((s, i) =>
      `<li><button class="${i < step ? 'ok' : i === step ? 'cur' : ''}" data-step="${i}" aria-label="${i + 1}번째 ${esc(s.name)}, 저울 ${fmt(s.at)}g">` +
      `<span class="n">${i < step ? '✓' : i + 1}</span><span class="dot" style="color:${s.color}"></span>` +
      `<span class="name">${esc(s.name)}</span><span class="plus">+${fmt(s.add)}g</span><span class="at">저울 ${fmt(s.at)}g</span></button></li>`
    ).join('');
  }

  function openScale() {
    step = 0;
    renderScale();
    scaleSheet.showModal();
    sound.play('tube');
  }

  scaleSheet.addEventListener('click', (e) => { if (e.target === scaleSheet) scaleSheet.close(); });

  // ---------- 레시피 ----------
  // 지금 배합(총량, 배수, 이름, 첨가제, 산화제)을 이름 붙여 이 기기에 저장한다. 같은 이름이면 덮어쓴다.
  const sheet = $('#recipeSheet');
  let recipes = loadRecipes();
  let armed = null; // '지우기'를 한 번 누른 레시피. 한 번 더 눌러야 지운다.

  function loadRecipes() {
    try {
      const list = JSON.parse(localStorage.getItem(RECIPE_KEY) || '[]');
      if (!Array.isArray(list)) return [];
      return list.filter(isMix).slice(0, MAX_RECIPES).map((r, i) => ({
        id: String(r.id || `r${i}`),
        name: cleanName(r.name, MAX_RECIPE_NAME) || '이름 없음',
        ...cleanMix(r),
      }));
    } catch {
      return [];
    }
  }

  function storeRecipes() {
    try { localStorage.setItem(RECIPE_KEY, JSON.stringify(recipes)); return true; } catch { return false; }
  }

  // 예) 애쉬그레이·약 2 = 1:2 · 산화제 1:2 · 첨가제 10% · 총량 100g
  function describe(m) {
    const names = m.dyes.map((_, i) => esc(m.names[i] || `약 ${i + 1}`)).join('·');
    const parts = [`${names} = ${m.dyes.join(':')}`, `${esc(m.devName || DEFAULT_DEV_NAME)} 1:${m.dev}`];
    if (m.mix) parts.push(`${esc(m.mixName || DEFAULT_MIX_NAME)} ${m.mix}%`);
    parts.push(m.total > 0 ? `총량 ${fmt(m.total)}g` : '총량 없음');
    return parts.join(' · ');
  }

  // ---------- 글로 넣기 ----------
  // 예) "총 90그람 브라운1 그레이1 틴트10프로 산화제1"
  //   g이 붙거나 '총'이 앞에 있으면 총량, %가 붙으면 첨가제, 산화제·옥시 같은 말이나 1:2 꼴이면 산화제,
  //   나머지 '이름 + 숫자'는 약과 배수다. 이름에 색 이름(브라운, 그레이, 블루…)이 들어 있으면 그 색을 칠한다.
  const DEV_WORDS = /산화제|옥시|디벨|과산화|developer|oxi/i;
  const TOTAL_WORDS = /^(총량?|전체|약\s*총량|total)$/i;
  // 위에서부터 먼저 맞는 색을 쓴다. 애쉬브라운은 브라운, 애쉬블루는 블루, 그냥 애쉬는 그레이.
  const COLOR_WORDS = [
    [/빨강|빨간|레드|와인|버건디|red|wine/i, 'red'], [/주황|오렌지|코퍼|카퍼|orange|copper/i, 'orange'],
    [/노랑|노란|옐로|골드|yellow|gold/i, 'yellow'], [/초록|녹색|그린|매트|green|matt/i, 'green'],
    [/남색|네이비|인디고|navy|indigo/i, 'indigo'], [/파랑|파란|블루|blue/i, 'blue'],
    [/보라|바이올렛|퍼플|라벤더|violet|purple|lavender/i, 'violet'], [/핑크|분홍|pink/i, 'pink'],
    [/브라운|갈색|초코|모카|brown|choco|mocha/i, 'brown'], [/베이지|beige/i, 'beige'],
    [/블랙|검정|검은|black/i, 'black'], [/그레이|회색|애쉬|실버|gr[ae]y|ash|silver/i, 'gray'],
    [/흰|화이트|white/i, 'white'],
  ];
  const colorFor = (name) => (COLOR_WORDS.find(([re]) => re.test(name)) || [])[1] || '';

  // 7N, 8A, 10NB, 6/0, 7/1 같은 염색약 호수는 숫자가 들어 있어도 이름이다.
  // 배수로 잘못 읽지 않게 잠깐 숫자가 아닌 글자로 바꿔 두었다가 이름을 꺼낼 때 되돌린다.
  const HIDE = (v) => v.replace(/[\d/]/g, (c) => String.fromCharCode(c === '/' ? 0xe00a : 0xe000 + +c));
  const UNHIDE = (v) => v.replace(/[-]/g, (c) => (c === '' ? '/' : String(c.charCodeAt(0) - 0xe000)));

  // "이름·이름 = 1:2" → " 이름 1 이름 2 ". 이름 수와 숫자 수가 다르면 그대로 둔다.
  function spread(all, names, ratios) {
    const ns = names.split('·').map((v) => v.trim()).filter(Boolean);
    const rs = ratios.split(':').map((v) => v.trim());
    if (!ns.length || ns.length !== rs.length) return all;
    ns[0] = ns[0].replace(/^g\s+/i, ''); // 앞의 "90g"에서 남은 g
    return ` ${ns.map((n, i) => `${n} ${rs[i]}`).join(' ')} `;
  }

  function parseMix(text) {
    const s = String(text)
      .replace(/(\d),(?=\d{3}(?!\d))/g, '$1') // 1,000g → 1000g
      .replace(/(^|[\s·,+=])(\d{1,2}[A-FH-Za-fh-z][A-Za-z]{0,2}|\d{1,2}G[A-Za-z]{0,2}|\d{1,2}\/\d{1,2}[A-Za-z]{0,3})(?=[\s·,+=]|$)/g, (all, pre, code) => (/^\d+G$/.test(code) && parseInt(code, 10) > 12 ? all : pre + HIDE(code))) // 90G는 90g, 8G는 골드 8호
      .replace(/그람|그램|grams?/gi, 'g')
      .replace(/프로|퍼센트|percent/gi, '%')
      .replace(/(\d)\s*대\s*(\d)/g, '$1:$2')
      // 레시피 목록에 쓰인 꼴 "브라운·그레이 = 1:1"은 "브라운 1 그레이 1"로 풀어 읽는다
      .replace(/([가-힣a-zA-Z-][가-힣a-zA-Z-\s·]*?)\s*=\s*(\d+(?:\.\d+)?(?:\s*:\s*\d+(?:\.\d+)?)*)/g, spread)
      // "브라운·그레이 1:2"처럼 =가 없어도 이름이 ·로 이어져 있으면 같은 꼴로 읽는다
      .replace(/([가-힣a-zA-Z-]+(?:\s*·\s*[가-힣a-zA-Z-]+)+)\s*(\d+(?:\.\d+)?(?:\s*:\s*\d+(?:\.\d+)?)+)/g, spread)
      .replace(/[,+/·]/g, ' ');
    const re = /([^\d:%]*?)\s*(\d+(?:\.\d+)?)\s*(?::\s*(\d+(?:\.\d+)?))?\s*(g(?![가-힣a-z])|%|배)?/gi;
    const out = { total: null, dyes: [], mix: null, dev: null };
    let m;
    while ((m = re.exec(s)) && m[0]) {
      const name = UNHIDE(m[1]).replace(/\s+/g, ' ').trim();
      const n = parseFloat(m[2]);
      const n2 = m[3] ? parseFloat(m[3]) : null;
      const unit = (m[4] || '').toLowerCase();
      if (unit === 'g' || TOTAL_WORDS.test(name) || (!name && out.total === null && !out.dyes.length)) out.total = n;
      else if (unit === '%') out.mix = { name, n };
      else if (DEV_WORDS.test(name) || n2 !== null) out.dev = { name: DEV_WORDS.test(name) ? name : '', n: n2 ?? n };
      else out.dyes.push({ name, n });
    }
    return out;
  }

  function applyText() {
    const input = $('#mixText');
    const p = parseMix(input.value);
    if (!p.dyes.length) return renderSheet('약 이름과 배수를 찾지 못했어요. 예) 총 90g 브라운1 그레이1 틴트10% 산화제1');
    const notes = [];
    if (p.dyes.length > MAX_DYES) notes.push(`약은 ${MAX_DYES}개까지라 앞의 ${MAX_DYES}개만 넣었어요.`);
    const dyes = p.dyes.slice(0, MAX_DYES);
    const ratios = dyes.map((d) => clampRatio(d.n));
    dyes.forEach((d, i) => { if (ratios[i] !== d.n) notes.push(`${d.name || `약 ${i + 1}`} ${d.n} → ${ratios[i]}배로 맞췄어요(1~10배).`); });
    const mix = p.mix ? clampPercent(p.mix.n) : 0;
    if (p.mix && mix !== p.mix.n) notes.push(`${p.mix.name || DEFAULT_MIX_NAME} ${p.mix.n}% → ${mix}%로 맞췄어요(5% 단위, 50%까지).`);
    const dev = p.dev ? clampRatio(p.dev.n) : state.dev;
    if (p.dev && dev !== p.dev.n) notes.push(`${p.dev.name || DEFAULT_DEV_NAME} 1:${p.dev.n} → 1:${dev}로 맞췄어요.`);
    state = {
      ...state,
      total: p.total !== null ? clampTotal(p.total) : state.total,
      dyes: ratios,
      names: dyes.map((d) => cleanName(d.name)),
      colors: dyes.map((d) => colorFor(d.name)),
      mix,
      mixName: p.mix && p.mix.name ? cleanName(p.mix.name) : state.mixName,
      mixColor: (p.mix && colorFor(p.mix.name)) || state.mixColor,
      dev,
      devName: p.dev && p.dev.name ? cleanName(p.dev.name) : state.devName,
      devColor: (p.dev && colorFor(p.dev.name)) || state.devColor,
    };
    selected = 0;
    typed = '';
    startFresh = true;
    input.value = '';
    input.blur();
    sound.play('done');
    render();
    prepareCard();
    if (notes.length) return renderSheet(`넣었어요. ${notes.join(' ')}`); // 고친 게 있으면 판을 열어 둔 채 알려 준다
    sheet.close();
  }

  // 레시피 목록에 그 배합의 시험관 색을 작은 점으로 보여 준다
  const dots = (m) => m.dyes.map((_, i) => PALETTE[m.colors[i] || DYE_DEFAULTS[i]][1])
    .map((c) => `<i style="--c:${c}"></i>`).join('');

  function renderSheet(message = '') {
    $('#recipeNow').innerHTML = `<b>지금 배합</b> ${describe(state)}`;
    $('#recipeMsg').textContent = message;
    $('#recipeList').innerHTML = recipes.length
      ? recipes.map((r) => {
        const sure = armed === r.id;
        return `<li><button class="recipe-load" data-load="${esc(r.id)}" aria-label="${esc(r.name)} 불러오기"><b><span class="dots">${dots(r)}</span>${esc(r.name)}</b><span>${describe(r)}</span></button>` +
          `<button class="glass recipe-del${sure ? ' armed' : ''}" data-del="${esc(r.id)}" aria-label="${esc(r.name)} ${sure ? '정말 지우기' : '지우기'}">${sure ? '정말<br>지우기' : '지우기'}</button></li>`;
      }).join('')
      : '<li class="empty">아직 저장한 레시피가 없어요.<br>배합을 맞춘 뒤 이름을 넣고 저장해 보세요.</li>';
  }

  function openSheet() {
    armed = null;
    armedClient = null;
    showTab(tab);
    prepareCard(); // 누르자마자 공유창을 띄울 수 있게 미리 만들어 둔다
    sheet.showModal();
    sound.play('tube');
  }

  function saveRecipe() {
    const input = $('#recipeName');
    const name = cleanName(input.value, MAX_RECIPE_NAME) || `레시피 ${recipes.length + 1}`;
    const same = recipes.findIndex((r) => r.name === name);
    if (same < 0 && recipes.length >= MAX_RECIPES) {
      return renderSheet(`레시피는 ${MAX_RECIPES}개까지 저장돼요. 안 쓰는 것을 지워 주세요.`);
    }
    const recipe = { id: same >= 0 ? recipes[same].id : `r${Date.now()}`, name, ...cleanMix(state) };
    if (same >= 0) recipes.splice(same, 1);
    recipes.unshift(recipe); // 새로 저장한 것이 맨 위
    armed = null;
    if (!storeRecipes()) return renderSheet('이 기기에 저장하지 못했어요. 사파리 개인정보 보호 모드인지 확인해 주세요.');
    input.value = '';
    input.blur();
    sound.play('save');
    renderSheet(same >= 0 ? `"${name}"을(를) 새 배합으로 덮어썼어요.` : `"${name}" 저장했어요.`);
  }

  function useRecipe(id) {
    const r = recipes.find((x) => x.id === id);
    if (!r) return;
    const { id: _id, name: _name, ...mix } = r;
    state = { ...state, ...mix, total: mix.total > 0 ? mix.total : state.total }; // 제목은 그대로 둔다
    lastRecipe = r;
    selected = 0;
    typed = '';
    startFresh = true;
    sheet.close();
    sound.play('done');
    render();
  }

  function deleteRecipe(id) {
    if (armed !== id) {
      armed = id;
      sound.play('key');
      return renderSheet();
    }
    const r = recipes.find((x) => x.id === id);
    recipes = recipes.filter((x) => x.id !== id);
    armed = null;
    storeRecipes();
    sound.play('remove');
    renderSheet(r ? `"${r.name}" 지웠어요.` : '');
  }

  // ---------- 링크로 보내기 ----------
  // 지금 배합을 주소 뒤(#m=...)에 담는다. 받은 사람이 열면 그 배합이 들어가고, 레시피로 저장할 수 있게 이름 칸을 채워 준다.
  // 주소의 # 뒤는 서버로 가지 않는다.
  let lastRecipe = null; // 마지막으로 불러온 레시피. 배합이 그대로면 그 이름을 링크에 같이 담는다.
  const toB64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const fromB64 = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (ch) => ch.charCodeAt(0)));
  const sameMix = (a, b) => JSON.stringify(cleanMix(a)) === JSON.stringify(cleanMix(b));

  function mixLink() {
    const typedName = cleanName($('#recipeName').value, MAX_RECIPE_NAME);
    const name = typedName || (lastRecipe && sameMix(lastRecipe, state) ? lastRecipe.name : '');
    const url = `${location.origin}${location.pathname}#m=${toB64(JSON.stringify({ n: name, ...cleanMix(state) }))}`;
    return { name, url };
  }

  async function shareLink() {
    if (!(state.total > 0)) return renderSheet('총량을 넣은 뒤에 보내 주세요.');
    const { name, url } = mixLink();
    const plain = Object.assign(document.createElement('div'), { innerHTML: describe(state) }).textContent;
    const text = `${name ? `[${name}] ` : ''}${plain}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'MixLab 배합', text, url });
        return renderSheet('보냈어요. 받은 사람이 링크를 열면 이 배합이 그대로 들어가요.');
      } catch (e) {
        if (e.name === 'AbortError') return; // 공유창을 닫았을 때
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      sound.play('save');
      renderSheet('링크를 복사했어요. 카카오톡이나 문자에 붙여 넣어 보내세요.');
    } catch {
      renderSheet(`이 주소를 복사해서 보내세요: ${url}`);
    }
  }

  // 받은 링크 읽기. 이상한 값은 무시한다.
  function readLink() {
    const m = /^#m=([A-Za-z0-9_-]+)$/.exec(location.hash);
    if (!m) return null;
    history.replaceState(null, '', location.pathname + location.search); // 새로고침해도 다시 덮어쓰지 않게 지운다
    try {
      const v = JSON.parse(fromB64(m[1]));
      if (!isMix(v)) return null;
      return { name: cleanName(v.n, MAX_RECIPE_NAME), mix: cleanMix(v) };
    } catch {
      return null;
    }
  }

  function takeLink(got) {
    state = { ...state, ...got.mix }; // 제목은 그대로 둔다
    selected = 0;
    typed = '';
    startFresh = true;
    render();
  }

  function showReceived(got) {
    tab = 'recipe';
    openSheet();
    $('#recipeName').value = got.name;
    renderSheet(`받은 배합${got.name ? ` "${got.name}"` : ''}을 넣었어요. 레시피로 남기려면 이름을 확인하고 "지금 배합 저장"을 누르세요.`);
  }

  // 앱이 열려 있는 채로 링크를 다시 열었을 때
  window.addEventListener('hashchange', () => {
    const got = readLink();
    if (got) { takeLink(got); showReceived(got); }
  });

  // ---------- 손님 기록 ----------
  // 지금 배합을 손님 이름, 날짜, 메모와 함께 이 기기에 남긴다. 이름으로 찾아서 눌러 불러온다.
  let clients = loadClients();
  let armedClient = null;
  let tab = 'recipe';

  function loadClients() {
    try {
      const list = JSON.parse(localStorage.getItem(CLIENT_KEY) || '[]');
      if (!Array.isArray(list)) return [];
      return list.filter(isMix).slice(0, MAX_CLIENTS).map((r, i) => ({
        id: String(r.id || `c${i}`),
        client: cleanName(r.client, 12) || '이름 없음',
        memo: String(r.memo || '').replace(/\s+/g, ' ').trim().slice(0, 40),
        date: /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : '',
        ...cleanMix(r),
      }));
    } catch {
      return [];
    }
  }

  function storeClients() {
    try { localStorage.setItem(CLIENT_KEY, JSON.stringify(clients)); return true; } catch { return false; }
  }

  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const showDate = (d) => (d ? d.replace(/-/g, '.') : '');
  const sameName = (a, b) => a.replace(/\s/g, '') === b.replace(/\s/g, '');

  function renderClients(message = '') {
    $('#clientNow').innerHTML = `<b>지금 배합</b> ${describe(state)}`;
    // 찾기 칸이 비어 있으면, 이름 칸에 쓰는 중인 이름으로 지난 기록을 보여 준다
    const q = ($('#clientSearch').value || $('#clientName').value).replace(/\s/g, '');
    const list = q ? clients.filter((r) => r.client.replace(/\s/g, '').includes(q)) : clients;
    $('#clientMsg').textContent = message || (q && clients.length ? `"${q}" 기록 ${list.length}개` : '');
    $('#clientList').innerHTML = list.length
      ? list.map((r) => {
        const sure = armedClient === r.id;
        return `<li><button class="recipe-load" data-cload="${esc(r.id)}" aria-label="${esc(r.client)} ${showDate(r.date)} 배합 불러오기">` +
          `<b><span class="dots">${dots(r)}</span>${esc(r.client)}<small>${showDate(r.date)}</small></b><span>${describe(r)}</span>` +
          (r.memo ? `<span class="memo">${esc(r.memo)}</span>` : '') + '</button>' +
          `<button class="glass recipe-del${sure ? ' armed' : ''}" data-cdel="${esc(r.id)}" aria-label="${esc(r.client)} ${showDate(r.date)} ${sure ? '정말 지우기' : '지우기'}">${sure ? '정말<br>지우기' : '지우기'}</button></li>`;
      }).join('')
      : `<li class="empty">${q ? '이 이름으로 남긴 기록이 없어요.' : '아직 남긴 기록이 없어요.<br>배합을 맞춘 뒤 손님 이름을 넣고 기록해 보세요.'}</li>`;
  }

  function showTab(name) {
    tab = name;
    $('#tabRecipe').setAttribute('aria-selected', String(name === 'recipe'));
    $('#tabClient').setAttribute('aria-selected', String(name === 'client'));
    $('#paneRecipe').hidden = name !== 'recipe';
    $('#paneClient').hidden = name !== 'client';
    if (name === 'client') renderClients(); else renderSheet();
  }

  function saveClient() {
    const nameInput = $('#clientName');
    const memoInput = $('#clientMemo');
    const client = cleanName(nameInput.value, 12);
    if (!client) { nameInput.focus(); return renderClients('손님 이름을 넣어 주세요.'); }
    const memo = memoInput.value.replace(/\s+/g, ' ').trim().slice(0, 40);
    if (clients.length >= MAX_CLIENTS) clients.pop(); // 가장 오래된 기록부터 지운다
    clients.unshift({ id: `c${Date.now()}`, client, memo, date: today(), ...cleanMix(state) });
    armedClient = null;
    if (!storeClients()) { clients.shift(); return renderClients('이 기기에 저장하지 못했어요. 사파리 개인정보 보호 모드인지 확인해 주세요.'); }
    const count = clients.filter((r) => sameName(r.client, client)).length;
    memoInput.value = '';
    memoInput.blur();
    nameInput.blur();
    $('#clientSearch').value = '';
    sound.play('save');
    renderClients(`${client} 님 기록 남겼어요.${count > 1 ? ` (지금까지 ${count}번)` : ''}`);
  }

  function useClient(id) {
    const r = clients.find((x) => x.id === id);
    if (!r) return;
    const { id: _id, client: _c, memo: _m, date: _d, ...mix } = r;
    state = { ...state, ...mix, total: mix.total > 0 ? mix.total : state.total };
    selected = 0;
    typed = '';
    startFresh = true;
    sheet.close();
    sound.play('done');
    render();
  }

  function deleteClient(id) {
    if (armedClient !== id) {
      armedClient = id;
      sound.play('key');
      return renderClients();
    }
    const r = clients.find((x) => x.id === id);
    clients = clients.filter((x) => x.id !== id);
    armedClient = null;
    storeClients();
    sound.play('remove');
    renderClients(r ? `${r.client} 님 ${showDate(r.date)} 기록 지웠어요.` : '');
  }

  $('#clientName').addEventListener('input', () => { if (!$('#clientSearch').value) renderClients(); });
  $('#clientSearch').addEventListener('input', () => renderClients());
  $('#clientName').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#clientMemo').focus(); } });

  sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); }); // 바깥 어두운 곳을 누르면 닫힌다
  $('#feedbackLink').href = FEEDBACK_URL;

  // ---------- 이미지로 저장 ----------
  // 지금 배합을 1080×1350 카드 한 장으로 그린다. 휴대폰에서는 공유창(사진 저장, 카카오톡, 인스타그램)을 띄우고,
  // 공유창이 없는 PC에서는 내려받는다.
  const SANS = '"IBM Plex Sans KR", system-ui, sans-serif';
  const SERIF = '"Noto Serif KR", serif';
  let cardFile = null;
  let cardJob = null;

  // 모서리가 둥근 사각형 (오래된 사파리에는 ctx.roundRect가 없다)
  function roundBox(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // 둥근 바닥 시험관 모양
  function tubePath(ctx, x, y, w, h) {
    const r = w / 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + h - r);
    ctx.arc(x + r, y + h - r, r, Math.PI, 0, true);
    ctx.lineTo(x + w, y);
    ctx.closePath();
  }

  function fitFont(ctx, text, weight, size, family, maxWidth) {
    let px = size;
    do { ctx.font = `${weight} ${px}px ${family}`; px -= 2; } while (px > 16 && ctx.measureText(text).width > maxWidth);
  }

  async function drawCard() {
    try {
      await Promise.all([document.fonts.load(`600 40px ${SANS}`), document.fonts.load(`700 40px ${SERIF}`)]);
    } catch { /* 글꼴이 없으면 기본 글꼴로 그린다 */ }
    const W = 1080;
    const H = 1350;
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d');
    const result = calculate();

    const bg = ctx.createRadialGradient(W * 0.7, 0, 50, W * 0.6, H * 0.3, H);
    bg.addColorStop(0, '#2c2838');
    bg.addColorStop(0.5, '#141219');
    bg.addColorStop(1, '#08080c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 머리: 제목과 날짜
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#f4f2f8';
    ctx.font = `700 60px ${SERIF}`;
    ctx.textAlign = 'left';
    ctx.fillText(titleOf(), 70, 120);
    ctx.font = `500 32px ${SANS}`;
    ctx.fillStyle = '#a9a4b8';
    ctx.textAlign = 'right';
    ctx.fillText(new Date().toLocaleDateString('ko-KR'), W - 70, 116);

    // 시험관: 약들, (첨가제), 마지막 시험관
    const cols = columns(result).filter((c) => c.key !== 'add' && !(c.key === 'mix' && !state.mix));
    const most = Math.max(1, ...cols.map((c) => c.grams));
    const colW = (W - 120) / cols.length;
    const tubeW = Math.min(120, colW * 0.6);
    const tubeTop = 270;
    const tubeH = 460;
    // 받침대
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    ctx.strokeStyle = 'rgba(255,255,255,.35)';
    ctx.lineWidth = 2;
    roundBox(ctx, 50, tubeTop + tubeH + 8, W - 100, 22, 11);
    ctx.fill();
    ctx.stroke();

    cols.forEach((c, i) => {
      const cx = 60 + colW * i + colW / 2;
      const x = cx - tubeW / 2;
      // 그램
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      fitFont(ctx, state.total > 0 ? `${fmt(c.grams)}g` : '—', 700, 50, SANS, colW - 10);
      ctx.fillText(state.total > 0 ? `${fmt(c.grams)}g` : '—', cx, tubeTop - 36);
      // 유리
      tubePath(ctx, x, tubeTop, tubeW, tubeH);
      const glass = ctx.createLinearGradient(x, 0, x + tubeW, 0);
      glass.addColorStop(0, 'rgba(255,255,255,.22)');
      glass.addColorStop(0.3, 'rgba(255,255,255,.04)');
      glass.addColorStop(1, 'rgba(255,255,255,.26)');
      ctx.fillStyle = glass;
      ctx.fill();
      // 액체
      const h = c.grams > 0 ? Math.max(0.06, c.grams / most) * tubeH * 0.82 : 0;
      if (h > 0) {
        ctx.save();
        tubePath(ctx, x + 3, tubeTop, tubeW - 6, tubeH - 3);
        ctx.clip();
        const liquid = ctx.createLinearGradient(x, 0, x + tubeW, 0);
        liquid.addColorStop(0, c.color);
        liquid.addColorStop(0.55, c.color);
        liquid.addColorStop(1, 'rgba(255,255,255,.55)');
        ctx.fillStyle = liquid;
        ctx.fillRect(x, tubeTop + tubeH - h, tubeW, h);
        // 액체 윗면
        ctx.fillStyle = 'rgba(255,255,255,.35)';
        ctx.beginPath();
        ctx.ellipse(cx, tubeTop + tubeH - h, tubeW / 2 - 3, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      tubePath(ctx, x, tubeTop, tubeW, tubeH);
      ctx.strokeStyle = 'rgba(255,255,255,.6)';
      ctx.lineWidth = 3;
      ctx.stroke();
      // 배수와 이름
      ctx.fillStyle = '#ffffff';
      fitFont(ctx, String(c.top), 700, 44, SANS, colW - 10);
      ctx.fillText(String(c.top), cx, tubeTop + tubeH + 92);
      ctx.fillStyle = '#cfcade';
      fitFont(ctx, c.name, 500, 32, SANS, colW - 10);
      ctx.fillText(c.name, cx, tubeTop + tubeH + 140);
    });

    // 정리 상자
    const boxY = 960;
    ctx.fillStyle = 'rgba(255,255,255,.07)';
    ctx.strokeStyle = 'rgba(255,255,255,.18)';
    ctx.lineWidth = 2;
    roundBox(ctx, 60, boxY, W - 120, 300, 36);
    ctx.fill();
    ctx.stroke();
    const lines = [
      `약 ${fmt(state.total)}g  (${state.dyes.map((_, i) => `${dyeName(i)} ${fmt(result.dyeGrams[i])}g`).join(' + ')})`,
      `${devName()} 1:${state.dev} → ${fmt(result.devGrams)}g` + (state.mix ? `   ·   ${mixName()} ${state.mix}% → ${fmt(result.mixGrams)}g` : ''),
    ];
    ctx.textAlign = 'left';
    ctx.fillStyle = '#dcd8e6';
    lines.forEach((t, i) => { fitFont(ctx, t, 500, 36, SANS, W - 200); ctx.fillText(t, 100, boxY + 74 + i * 62); });
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 64px ${SANS}`;
    ctx.fillText(`전체 ${fmt(result.bowl)}g`, 100, boxY + 250);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#7d7890';
    ctx.font = `500 26px ${SANS}`;
    if (titleOf() !== DEFAULT_TITLE) ctx.fillText(DEFAULT_TITLE, W / 2, H - 30); // 제목을 바꿨을 때만 맨 아래에 앱 이름

    return new Promise((ok) => cv.toBlob(ok, 'image/png'));
  }

  function prepareCard() {
    cardFile = null;
    const job = drawCard().then((blob) => {
      if (!blob) return null;
      const now = new Date(); // 파일 이름 날짜는 한국 시간 기준 (toISOString은 세계 표준시라 아침 9시 전엔 하루 전 날짜가 된다)
      const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const file = new File([blob], `mixlab-${day}.png`, { type: 'image/png' });
      if (cardJob === job) cardFile = file;
      return file;
    });
    cardJob = job;
    return job;
  }

  async function shareCard() {
    const file = cardFile || await (cardJob || prepareCard());
    if (!file) return renderSheet('이미지를 만들지 못했어요.');
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: titleOf() });
        return;
      } catch (e) {
        if (e.name === 'AbortError') return; // 공유창을 닫았을 때
      }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    renderSheet('이미지를 내려받았어요.');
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
    if (e.target.matches('[data-recipe-form]')) return saveRecipe();
    if (e.target.matches('[data-client-form]')) return saveClient();
    if (e.target.matches('[data-text-form]')) return applyText();
    finishEditing();
  });

  // 입력칸 밖을 누르면 이름을 저장한다 (확인 버튼을 눌러도 같다).
  // 여기서 바로 다시 그리면 누른 버튼이 바뀌어 클릭이 사라지므로, 다시 그리기는 클릭 때 한다.
  let redrawAfterTap = false;
  document.addEventListener('pointerdown', (e) => {
    if (!editing || e.target.closest('[data-name-form], [data-color]')) return;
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
    if (d.load) return useRecipe(d.load);
    if (d.color) return pickColor(cleanColor(d.color));
    if (d.del) return deleteRecipe(d.del);
    if (d.cload) return useClient(d.cload);
    if (d.cdel) return deleteClient(d.cdel);
    if ('next' in d) { step++; sound.play('tube'); return renderScale(); }
    if (d.step) { step = Number(d.step); return renderScale(); }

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
        state.colors.push('');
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
          state.colors.splice(selected, 1);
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
      case 'recipeBtn':
        openSheet();
        break;
      case 'shareImgBtn':
        shareCard();
        break;
      case 'closeSheetBtn':
        sheet.close();
        break;
      case 'tabRecipe':
        showTab('recipe');
        sound.play('tube');
        break;
      case 'tabClient':
        showTab('client');
        sound.play('tube');
        break;
      case 'shareLinkBtn':
        shareLink();
        break;
      case 'scaleBtn':
        openScale();
        break;
      case 'closeScaleBtn':
        scaleSheet.close();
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
    if (editing || sheet.open || e.target.matches('input')) return;
    const k = /^\d$/.test(e.key) ? e.key : KEYBOARD[e.key];
    if (!k) return;
    e.preventDefault();
    pressKey(k);
  });

  // ---------- 3D 시험관 ----------
  // three.js로 그린 유리 시험관(stage3d.js)을 따로 불러온다. 못 불러오거나 3D를 못 쓰는 폰이면 원래 그림을 그대로 쓴다.
  let three = null;
  function start3D() {
    const script = document.createElement('script');
    script.src = 'stage3d.js';
    script.async = true;
    script.onload = () => {
      const stage = $('.stage');
      try {
        three = window.MixLab3D ? window.MixLab3D.init(stage, () => { three = null; stage.classList.remove('three'); render(); }) : null;
      } catch {
        three = null;
      }
      if (three) {
        stage.classList.add('three');
        render();
      }
    };
    document.head.appendChild(script);
  }

  const received = readLink();
  if (received) takeLink(received); else render();
  start3D();

  // ---------- 여는 화면 ----------
  // 직접 바꾼 제목을 보여 주고, 3.2초 뒤(누르면 바로) 사라진다. 시험관이 다 차고 글씨를 읽을 시간을 둔다.
  const splash = $('#splash');
  $('#splashTitle').textContent = titleOf();
  const hideSplash = () => {
    if (splash.classList.contains('gone')) return;
    splash.classList.add('gone');
    setTimeout(() => splash.remove(), 500);
    if (received) showReceived(received); // 받은 링크로 열었으면 레시피 판을 열어 알려 준다
  };
  splash.addEventListener('pointerdown', hideSplash);
  setTimeout(hideSplash, matchMedia('(prefers-reduced-motion: reduce)').matches ? 2000 : 3200);

  // 홈 화면에 추가했을 때 인터넷이 끊겨도 열리도록
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
