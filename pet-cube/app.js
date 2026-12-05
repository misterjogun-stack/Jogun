// 펫 큐브 웹 버전: 이름 부르기·명령어·앉기/자기 흐름 (원본 mac/PetVoice.swift 의 흐름을 그대로 옮김)
(function () {
  const $ = (s) => document.querySelector(s);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const compact = (t) => (t || '').replace(/\s+/g, '').toLowerCase();

  // ---------------- 명령어 ----------------
  // 음성 인식이 자주 다르게 받아 적는 말도 함께 넣었다 (예: 앉아 → 안자, 안아)
  // 앞에서부터 먼저 맞는 것을 쓴다
  const WORDS = [
    ['walk', ['산책', '나가자', '놀러가']],
    ['miss', ['보고싶', '보구싶', '보고파', '보고십', '보고시퍼', '보고시프', '보고싶다']],
    ['up', ['일어나', '일어서', '일어나라', '기상', '서봐']],
    ['sit', ['앉', '안자', '안아', '안저', '안져', '안즈']],
    ['sleep', ['자자', '잘자', '자러', '코자', '잠자', '자장', '쟈쟈', '짜자', '잘자요']],
    ['flat', ['엎드', '업드', '엎뜨', '업뜨', '엎어', '누워']],
    ['paw', ['손', '쏜', '악수']],
    ['jump', ['점프', '점푸', '쩜프', '뛰어', '뛰어라']],
    ['greet', ['예쁘', '이쁘', '예뻐', '이뻐', '착하', '잘했', '귀여', '귀엽', '사랑', '이리와', '와봐', '최고']],
  ];
  const LABEL = { up: '일어나', walk: '산책 가자', miss: '보고 싶어', sit: '앉아', sleep: '자자', flat: '엎드려', paw: '손', jump: '점프', greet: '반기기' };
  function classify(text) {
    const c = compact(text);
    if (!c) return null;
    for (const [kind, ws] of WORDS) if (ws.some((w) => c.includes(w))) return kind;
    return null;
  }

  // ---------------- 설정 ----------------
  const KEY = 'petcube_settings';
  const PRESETS = [
    { name: '크림', fur: '#e9b879', light: '#fff4e3', ear: '#b8773f' },
    { name: '갈색', fur: '#a8683a', light: '#f1d3b3', ear: '#6e3f1f' },
    { name: '흰색', fur: '#f4f1ec', light: '#ffffff', ear: '#e2d6c8' },
    { name: '까만색', fur: '#2d2724', light: '#d9c3a6', ear: '#1b1715' },
    { name: '회색', fur: '#9a9793', light: '#efece7', ear: '#6b6764' },
    { name: '살구', fur: '#f0a873', light: '#fde6cf', ear: '#d17d44' },
  ];
  const DEFAULTS = {
    names: [], sitAfter: 40, sleepAfter: 120,
    colors: { fur: PRESETS[0].fur, light: PRESETS[0].light, ear: PRESETS[0].ear },
    useVideo: true,
    nameless: true,   // 이름 없이 "앉아"만 해도 알아듣기
    cube: { mirror: true, size: 70, y: 50 },
  };
  function loadSettings() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || '{}');
      return { ...DEFAULTS, ...s, colors: { ...DEFAULTS.colors, ...(s.colors || {}) }, cube: { ...DEFAULTS.cube, ...(s.cube || {}) } };
    } catch (e) { return JSON.parse(JSON.stringify(DEFAULTS)); }
  }
  let cfg = loadSettings();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} };

  // ---------------- 무대 ----------------
  const stageEl = $('#stage');
  const svgPet = new SvgPet(stageEl);
  const videoPet = new VideoPet(stageEl);
  svgPet.setColors(cfg.colors);
  let videoOn = false;
  const S = () => (videoOn ? videoPet : svgPet);

  function chooseRenderer() {
    const want = cfg.useVideo && videoPet.ready();
    if (want === videoOn) return;
    const loopNow = brain.outing ? 'empty' : brain.posture;
    videoOn = want;
    svgPet.show(!videoOn);
    videoPet.show(videoOn);
    if (videoOn) svgPet.loop('empty');
    S().loop(loopNow);
  }

  stageEl.addEventListener('flash', () => {
    const f = stageEl.querySelector('.flash');
    f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
  });

  // ---------------- 아이의 상태와 흐름 ----------------
  const brain = {
    posture: 'stand',     // stand | sit | sleep
    outing: false,        // 화면 밖에 나가 있는 중
    busy: false,
    token: 0,
    standing: null,       // 일어서는 중이면 그 동작이 끝나는 약속
    lastActivity: Date.now(),

    activity() { this.lastActivity = Date.now(); },

    // 새 일을 시작한다. 앞의 일은 다음 단계에서 멈춘다.
    run(fn) {
      const tok = ++this.token;
      const ok = () => tok === this.token;
      this.busy = true;
      Promise.resolve(fn(ok)).catch((e) => console.error(e)).finally(() => { if (ok()) this.busy = false; });
    },

    // 앉아 있거나 자고 있으면 먼저 일어선다
    async standThen(ok) {
      this.activity();
      if (this.posture === 'sit' || this.posture === 'sleep') {
        const clip = this.posture === 'sit' ? 'stand_up' : 'wake_up';
        this.posture = 'stand';
        const p = S().once(clip);
        this.standing = p;
        p.then(() => { if (this.standing === p) this.standing = null; });
      }
      if (this.standing) await this.standing;
      this.activity();
      return ok();
    },

    // 이름이 들린 순간: 서 있으면 갸웃, 앉아 있거나 자고 있으면 일어나기 시작
    heardName() {
      if (this.outing) return;
      this.activity();
      if (this.posture === 'stand') {
        if (this.standing) return;
        this.run(async (ok) => { await S().once('tilt'); if (ok()) S().loop('stand'); });
      } else {
        this.run(async (ok) => { if (await this.standThen(ok)) S().loop('stand'); });
      }
    },

    // 이름 뒤에 온 말. 비어 있으면 이름만 부른 것
    command(rest) {
      const t = compact(rest);
      const kind = classify(t);
      this.activity();
      if (this.outing) { ui.log('산책 중이라 돌아오면 다시 말해 주세요'); return; }
      ui.did(kind ? LABEL[kind] : (t ? '모르는 말 → 갸웃' : LABEL.greet));
      if (kind === 'up') {
        if (this.posture === 'stand') return;
        return this.run(async (ok) => { if (await this.standThen(ok)) S().loop('stand'); });
      }
      if (kind === 'walk') return this.goOut();
      if (kind === 'miss') return this.missYou();
      if (kind === 'sit') {
        if (this.posture === 'sit') return;
        return this.run(async (ok) => {
          if (!(await this.standThen(ok))) return;
          this.posture = 'sit';
          await S().once('sit_down'); if (ok()) S().loop('sit');
        });
      }
      if (kind === 'sleep') {
        if (this.posture === 'sleep') return;
        return this.run(async (ok) => {
          if (!(await this.standThen(ok))) return;
          this.posture = 'sleep';
          await S().once('lie_down'); if (ok()) S().loop('sleep');
        });
      }
      let act;
      if (kind === 'paw') act = 'paw';
      else if (kind === 'flat') act = 'lie_flat';
      else if (kind === 'jump') act = 'jump';
      else if (!t || kind === 'greet') act = 'greet';
      else act = 'tilt';  // 모르는 말: 고개만 갸웃
      this.run(async (ok) => {
        if (!(await this.standThen(ok))) return;
        await S().once(act); if (ok()) S().loop('stand');
      });
    },

    // 산책: 걸어 나가고 → 화면을 가로질러 걷고 → 다시 걸어 들어온다
    goOut() {
      this.run(async (ok) => {
        if (!(await this.standThen(ok))) return;
        this.outing = true;
        try {
          await S().once('walk_out'); S().loop('empty');
          await sleep(700);
          stageEl.classList.add('stroll');
          await S().once('stroll'); S().loop('empty');
          stageEl.classList.remove('stroll');
          await sleep(600);
          await S().once('walk_in');
        } finally {
          stageEl.classList.remove('stroll');
          this.outing = false; this.posture = 'stand'; this.activity();
          if (ok()) S().loop('stand');
        }
      });
    },

    // 보고 싶어: 멀리서 달려와 화면 밖으로 뛰어들고 → 크게 튀어나와 반가워하고 → 돌아온다
    missYou() {
      this.run(async (ok) => {
        if (!(await this.standThen(ok))) return;
        this.outing = true;
        try {
          await S().once('run_to_me'); S().loop('empty');
          await sleep(350);
          await S().once('burst'); S().loop('empty');
          await sleep(700);
          await S().once('walk_in');
        } finally {
          this.outing = false; this.posture = 'stand'; this.activity();
          if (ok()) S().loop('stand');
        }
      });
    },

    // 조용하면 앉고, 더 조용하면 일어나서 한 바퀴 돌고 눕는다
    tick() {
      if (this.outing) { this.activity(); return; }
      if (this.busy) return;
      const quiet = (Date.now() - this.lastActivity) / 1000;
      if (this.posture === 'stand' && quiet >= cfg.sitAfter) {
        this.posture = 'sit';
        this.run(async (ok) => { await S().once('sit_down'); if (ok()) S().loop('sit'); });
      } else if (this.posture === 'sit' && quiet >= cfg.sleepAfter) {
        this.posture = 'sleep';
        this.run(async (ok) => {
          await S().once('stand_up'); if (!ok()) return;
          await S().once('lie_down'); if (ok()) S().loop('sleep');
        });
      }
    },
  };
  setInterval(() => brain.tick(), 1000);

  // ---------------- 듣기 ----------------
  const isCommand = (t) => classify(t) !== null;

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const ears = {
    want: false, rec: null, session: 0, listens: new Map(),
    nameAt: 0, fallbackAt: 0, settle: null, startedAt: 0, fastEnds: 0,

    start() {
      if (!SR) { ui.mic('unsupported'); return; }
      if (!isSecureContext) { ui.mic('insecure'); return; }
      this.want = true;
      this._open();
      ui.keepAwake(true);
    },
    stop() {
      this.want = false;
      if (this.rec) try { this.rec.abort(); } catch (e) {}
      ui.mic('off');
      ui.keepAwake(cubeOn);
    },
    _open() {
      const r = new SR();
      this.rec = r;
      r.lang = 'ko-KR'; r.continuous = true; r.interimResults = true; r.maxAlternatives = 3;
      const session = ++this.session;
      r.onstart = () => { this.startedAt = Date.now(); ui.mic('on'); };
      r.onresult = (e) => {
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i];
          const alts = [];
          for (let j = 0; j < res.length; j++) { const a = (res[j].transcript || '').trim(); if (a) alts.push(a); }
          const key = session + ':' + i;
          let l = this.listens.get(key);
          if (!l) {
            l = { lastBest: '', nameSeen: false, used: false };
            this.listens.set(key, l);
            if (this.listens.size > 60) this.listens.delete(this.listens.keys().next().value);
          }
          this.heard(l, alts);
        }
      };
      r.onerror = (e) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { this.want = false; ui.mic('denied'); }
        else if (e.error === 'network') ui.mic('network');
        else if (e.error === 'audio-capture') { this.want = false; ui.mic('nomic'); }
      };
      r.onend = () => {
        if (this.rec !== r) return;
        if (!this.want) { ui.mic('off'); return; }
        // 바로바로 끊기면 조금씩 늦게 다시 연다
        this.fastEnds = Date.now() - this.startedAt < 1500 ? this.fastEnds + 1 : 0;
        setTimeout(() => { if (this.want && this.rec === r) this._open(); }, Math.min(5000, 250 + this.fastEnds * 800));
      };
      try { r.start(); } catch (e) { setTimeout(() => this.want && this._open(), 1000); }
    },

    // 말은 조금씩 늦게 글자로 바뀐다. "희동아 보고 싶어"가 한동안 "희동아 보고"로만 보이기도 한다.
    //  - 명령어가 다 들렸으면 바로(0.15초) 한다.
    //  - 이름만 들렸거나 모르는 말이면 1.3초 더 기다린다.
    //  - 먼저 반응(갸웃·반기기)했는데 3초 안에 명령어가 이어서 들리면 그 명령을 한다.
    heard(l, alts) {
      const best = alts[0];
      if (!best) return;
      if (best !== l.lastBest) { l.lastBest = best; ui.heard(best); }
      const names = cfg.names.map(compact).filter(Boolean);
      const now = Date.now();

      // 1) 이름이 들어 있는 후보에서 이름 뒤의 말
      let nameRest = null;
      for (const text of alts) {
        const c = compact(text);
        let at = -1, len = 0;
        for (const n of names) { const i = c.indexOf(n); if (i >= 0 && (at < 0 || i < at)) { at = i; len = n.length; } }
        if (at < 0) continue;
        let rest = c.slice(at + len).replace(/^[,.!?~]+/, '');
        if (rest && '아야이가'.includes(rest[0])) rest = rest.slice(1);  // "희동아"의 "아"
        nameRest = rest.replace(/^[,.!?~]+|[,.!?~]+$/g, '');
        break;
      }
      // 2) 명령어: 이름 뒤 말에서 먼저 찾고, 없으면 다른 후보에서 찾는다
      const command = nameRest !== null && isCommand(nameRest) ? nameRest : (alts.find(isCommand) || null);

      // 먼저 갸웃·반기기를 했는데 곧이어 진짜 명령이 들렸다
      if (command && this.fallbackAt && now - this.fallbackAt < 3000) {
        this.fallbackAt = 0; l.used = true;
        brain.command(command);
        return;
      }
      if (l.used) return;

      if (nameRest !== null && !l.nameSeen) {
        l.nameSeen = true;
        if (!this.nameAt || now - this.nameAt > 3000) brain.heardName();
        this.nameAt = now;
      }
      const nameRecent = this.nameAt && now - this.nameAt < 3000;
      // 이름을 안 불러도 명령어만 들리면 한다 (설정에서 끌 수 있음)
      if (!(l.nameSeen || (command && (nameRecent || cfg.nameless)))) return;

      const said = command || nameRest || '';
      const known = !!command;
      clearTimeout(this.settle);
      this.settle = setTimeout(() => {
        if (l.used) return;
        l.used = true;
        this.nameAt = 0;
        brain.command(said);
        if (!known) this.fallbackAt = Date.now();  // 말이 덜 들렸을 수 있으니 3초 동안 이어지는 명령을 기다린다
      }, known ? 150 : 1300);
    },
  };

  // 글로 넣은 말도 들린 말처럼
  let typedN = 0;
  function feed(text) { ears.heard({ lastBest: '', nameSeen: false, used: false, k: ++typedN }, [text]); }

  // ---------------- 화면 ----------------
  let cubeOn = false;
  let wakeLock = null;
  const ui = {
    mic(state) {
      const b = $('#micBtn'), t = $('#micText');
      b.classList.remove('on', 'warn');
      const name = cfg.names[0] || '';
      const msg = {
        on: name ? `듣는 중 · "${callName(name)}" 불러 보세요` : '듣는 중',
        off: '듣기 시작',
        unsupported: '이 브라우저는 음성 인식이 안 돼요',
        insecure: 'https 주소에서만 들을 수 있어요',
        denied: '마이크 허락이 필요해요',
        network: '인터넷 연결을 확인해 주세요',
        nomic: '마이크를 찾을 수 없어요',
      }[state];
      t.textContent = msg;
      if (state === 'on') b.classList.add('on');
      else if (state !== 'off') b.classList.add('warn');
      b.dataset.state = state;
      if (state !== 'on' && state !== 'off' && state !== 'network') this.toast(helpFor(state));
    },
    heardTimer: null,
    heard(text) {
      const h = $('#heard');
      const keep = Date.now() - (this.didAt || 0) < 2500 ? h.querySelector('.did') : null;  // 방금 한 일은 남긴다
      h.innerHTML = '';
      h.append('들린 말: ');
      const b = document.createElement('b'); b.textContent = text; h.append(b);
      if (keep) h.append(keep);
      h.classList.add('show');
      clearTimeout(this.heardTimer);
      this.heardTimer = setTimeout(() => h.classList.remove('show'), 2600);
    },
    // 들린 말 아래에 무엇을 했는지
    did(what) {
      const h = $('#heard');
      let d = h.querySelector('.did');
      if (!d) { d = document.createElement('span'); d.className = 'did'; h.append(d); }
      d.textContent = ' → ' + what;
      this.didAt = Date.now();
      h.classList.add('show');
      clearTimeout(this.heardTimer);
      this.heardTimer = setTimeout(() => h.classList.remove('show'), 3000);
    },
    log(text) { this.toast(text); },
    toast(text) {
      if (!text) return;
      const h = $('#heard');
      h.textContent = text;
      h.classList.add('show');
      clearTimeout(this.heardTimer);
      this.heardTimer = setTimeout(() => h.classList.remove('show'), 4200);
    },
    async keepAwake(on) {
      try {
        if (on && 'wakeLock' in navigator && !wakeLock) {
          wakeLock = await navigator.wakeLock.request('screen');
          wakeLock.addEventListener('release', () => { wakeLock = null; });
        } else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
      } catch (e) {}
    },
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && (ears.want || cubeOn)) ui.keepAwake(true);
  });

  function helpFor(state) {
    return {
      unsupported: '음성 인식은 크롬(안드로이드·PC)이나 사파리(아이폰·맥)에서 돼요. 아래 버튼으로는 지금도 시험할 수 있어요.',
      insecure: '마이크는 https 주소나 내 컴퓨터(localhost)에서만 켜져요.',
      denied: '주소창 옆 자물쇠(또는 설정 → 사파리 → 마이크)에서 마이크를 허용한 뒤 다시 눌러 주세요.',
      nomic: '마이크가 연결돼 있는지 확인해 주세요.',
    }[state];
  }

  // 받침이 있으면 "아", 없으면 "야"
  function callName(n) {
    const c = n.charCodeAt(n.length - 1);
    if (c < 0xac00 || c > 0xd7a3) return n;
    if (/[아야]$/.test(n)) return n;
    return n + (((c - 0xac00) % 28) ? '아' : '야');
  }

  function applyName() {
    const n = cfg.names[0];
    $('#petName').textContent = n || '펫 큐브';
    document.title = n ? `${n} · 펫 큐브` : '펫 큐브';
    if ($('#micBtn').dataset.state === 'on') ui.mic('on');
  }

  $('#micBtn').addEventListener('click', () => {
    if (ears.want) ears.stop(); else ears.start();
  });

  // 시험 버튼: 이름 + 말
  document.querySelectorAll('.dock button').forEach((b) => {
    b.addEventListener('click', () => {
      const say = b.dataset.say;
      if (!say) { brain.heardName(); setTimeout(() => brain.command(''), 1300); return; }
      brain.command(say);
    });
  });

  // ---------------- 처음 화면 ----------------
  if (!cfg.names.length) {
    $('#setup').hidden = false;
    setTimeout(() => $('#setupName').focus(), 100);
  }
  $('#setupForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('#setupName').value.trim();
    if (!v) return;
    cfg.names = splitNames(v);
    save(); applyName();
    $('#setup').hidden = true;
    ui.toast(SR ? `위의 '듣기 시작'을 누르고 "${callName(cfg.names[0])}" 하고 불러 보세요.` : helpFor('unsupported'));
  });
  function splitNames(v) {
    const out = [];
    for (let n of v.split(/[,，、\n]/)) {
      n = n.trim();
      if (!n) continue;
      out.push(n);
      // "희동아" 처럼 넣으면 "희동"도 함께
      if (n.length > 1 && /[아야]$/.test(n)) out.push(n.slice(0, -1));
    }
    return [...new Set(out)];
  }

  // ---------------- 설정 ----------------
  const dlg = $('#settings');
  $('#setBtn').addEventListener('click', openSettings);
  function openSettings() {
    $('#setNames').value = cfg.names.join(', ');
    $('#setSit').value = cfg.sitAfter;
    $('#setSleep').value = cfg.sleepAfter;
    $('#nameless').checked = cfg.nameless;
    $('#cFur').value = cfg.colors.fur; $('#cLight').value = cfg.colors.light; $('#cEar').value = cfg.colors.ear;
    $('#useVideo').checked = cfg.useVideo;
    $('#cubeMirror').checked = cfg.cube.mirror;
    $('#cubeSize').value = cfg.cube.size;
    $('#cubeY').value = cfg.cube.y;
    showCubeVals();
    renderSlots();
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
  }
  dlg.addEventListener('close', () => {
    const names = splitNames($('#setNames').value);
    if (names.length) cfg.names = names;
    const sit = parseInt($('#setSit').value, 10), slp = parseInt($('#setSleep').value, 10);
    if (sit >= 5) cfg.sitAfter = sit;
    if (slp >= 10) cfg.sleepAfter = Math.max(slp, cfg.sitAfter + 5);
    save(); applyName();
  });

  // 털 색
  const presetBox = $('#presets');
  PRESETS.forEach((p) => {
    const b = document.createElement('button');
    b.type = 'button';
    const i = document.createElement('i'); i.style.background = p.fur;
    b.append(i, p.name);
    b.addEventListener('click', () => {
      cfg.colors = { fur: p.fur, light: p.light, ear: p.ear };
      $('#cFur').value = p.fur; $('#cLight').value = p.light; $('#cEar').value = p.ear;
      svgPet.setColors(cfg.colors); save();
    });
    presetBox.append(b);
  });
  [['#cFur', 'fur'], ['#cLight', 'light'], ['#cEar', 'ear']].forEach(([sel, k]) => {
    $(sel).addEventListener('input', (e) => { cfg.colors[k] = e.target.value; svgPet.setColors(cfg.colors); save(); });
  });

  // 영상
  let pickFor = null;
  function renderSlots() {
    const ul = $('#slots');
    ul.innerHTML = '';
    for (const s of VideoPet.SLOTS) {
      const li = document.createElement('li');
      const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = s.label;
      if (s.need) { const n = document.createElement('span'); n.className = 'need'; n.textContent = '꼭 필요'; nm.append(n); }
      const st = document.createElement('div');
      const has = videoPet.has(s.id);
      st.className = 'st' + (has ? ' ok' : ''); st.textContent = has ? '넣었어요' : '없음 (그림으로 움직여요)';
      const btns = document.createElement('div'); btns.className = 'btns';
      const add = document.createElement('button'); add.type = 'button'; add.textContent = has ? '바꾸기' : '넣기';
      add.addEventListener('click', () => { pickFor = s.id; $('#filePick').value = ''; $('#filePick').click(); });
      btns.append(add);
      if (has) {
        const del = document.createElement('button'); del.type = 'button'; del.textContent = '빼기';
        del.addEventListener('click', async () => { await Clips.del(s.id); await videoPet.reload(); renderSlots(); chooseRenderer(); });
        btns.append(del);
      }
      const hint = document.createElement('div'); hint.className = 'hint'; hint.textContent = s.hint;
      li.append(nm, btns, st, hint);
      ul.append(li);
    }
    const count = VideoPet.SLOTS.filter((s) => videoPet.has(s.id)).length;
    $('#videoNote').textContent = !videoPet.ready()
      ? (count ? '"서서 숨쉬기" 영상을 넣어야 영상으로 움직여요.' : '')
      : `${count}개 넣었어요. 없는 동작은 비슷한 영상으로 대신해요.`;
  }
  $('#filePick').addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f || !pickFor) return;
    if (f.size > 80 * 1024 * 1024) { ui.toast('영상이 너무 커요 (80MB까지). 짧게 자르거나 화질을 낮춰 주세요.'); return; }
    try {
      await Clips.put(pickFor, f);
      await videoPet.reload();
    } catch (err) {
      alert('영상을 저장하지 못했어요. 기기 저장 공간을 확인해 주세요.');
    }
    renderSlots(); chooseRenderer();
  });
  $('#nameless').addEventListener('change', (e) => { cfg.nameless = e.target.checked; save(); });
  $('#useVideo').addEventListener('change', (e) => { cfg.useVideo = e.target.checked; save(); chooseRenderer(); });
  $('#clearClips').addEventListener('click', async () => {
    if (!confirm('넣은 영상을 모두 지울까요?')) return;
    await Clips.clear(); await videoPet.reload(); renderSlots(); chooseRenderer();
  });

  // 큐브
  function showCubeVals() {
    $('#cubeSizeV').textContent = $('#cubeSize').value + '%';
    $('#cubeYV').textContent = $('#cubeY').value + '%';
  }
  function applyCube() {
    const r = document.documentElement.style;
    r.setProperty('--cube-w', `calc(min(100vw, 133vh) * ${cfg.cube.size / 100})`);
    r.setProperty('--cube-top', `${10 + cfg.cube.y * 0.8}vh`);
    r.setProperty('--cube-flip', cfg.cube.mirror ? -1 : 1);
  }
  $('#cubeMirror').addEventListener('change', (e) => { cfg.cube.mirror = e.target.checked; save(); applyCube(); });
  $('#cubeSize').addEventListener('input', (e) => { cfg.cube.size = +e.target.value; showCubeVals(); save(); applyCube(); });
  $('#cubeY').addEventListener('input', (e) => { cfg.cube.y = +e.target.value; showCubeVals(); save(); applyCube(); });
  applyCube();

  function setCube(on) {
    cubeOn = on;
    document.body.classList.toggle('cube', on);
    ui.keepAwake(on || ears.want);
    if (on) {
      if (dlg.open) dlg.close();
      const el = document.documentElement;
      if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
      flashExit();
    } else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  let exitTimer = null;
  function flashExit() {
    document.body.classList.add('show-exit');
    clearTimeout(exitTimer);
    exitTimer = setTimeout(() => document.body.classList.remove('show-exit'), 3000);
  }
  $('#cubeBtn').addEventListener('click', () => setCube(true));
  $('#cubeStart').addEventListener('click', () => setCube(true));
  $('#cubeExit').addEventListener('click', () => setCube(false));
  document.addEventListener('pointerdown', (e) => { if (cubeOn && e.target.id !== 'cubeExit') flashExit(); });
  document.addEventListener('keydown', (e) => { if (cubeOn && e.key === 'Escape') setCube(false); });

  // 글로 시험
  $('#typeForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = $('#typeText').value.trim();
    if (!v) return;
    feed(v);
    $('#typeText').value = '';
    dlg.close();
  });

  $('#resetAll').addEventListener('click', () => {
    if (!confirm('이름·색·설정을 처음 상태로 되돌릴까요?')) return;
    localStorage.removeItem(KEY);
    location.reload();
  });

  // ---------------- 시작 ----------------
  applyName();
  S().loop('stand');
  videoPet.reload().then(chooseRenderer).catch(() => {});
  if (!SR) ui.mic('unsupported'); else ui.mic('off');
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

  // 시험용 (개발자 도구에서): petcube.say('희동아 손')
  window.petcube = { say: feed, brain, cfg: () => cfg };
})();
