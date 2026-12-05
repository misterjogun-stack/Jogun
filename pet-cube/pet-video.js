// 내 아이 영상으로 움직이기.
// 영상은 이 기기의 브라우저 저장소(IndexedDB)에만 저장하고 어디에도 보내지 않는다.
// 검은 배경 영상을 쓰면 화면에서 배경이 사라진 것처럼 보인다 (mix-blend-mode: screen).
(function () {
  // 영상 자리. need: 꼭 있어야 하는 것
  const SLOTS = [
    { id: 'stand_breathe', label: '서서 숨쉬기', need: true, hint: '정면을 보고 서서 숨만 쉬어요. 이 영상의 첫 장면이 기본 자세예요.' },
    { id: 'tail_wag', label: '꼬리 흔들기', hint: '서 있는 자세 그대로 꼬리만 흔들어요.' },
    { id: 'head_tilt', label: '고개 갸웃', hint: '서서 고개를 한쪽으로 갸웃했다가 돌아와요. 이름을 부르면 나와요.' },
    { id: 'sit_down', label: '앉기', hint: '서 있다가 앉아요 (서→앉음).' },
    { id: 'sit_rest', label: '앉아서 쉬기', hint: '앉은 채로 숨쉬기. 반복돼요.' },
    { id: 'stand_up', label: '일어서기', hint: '앉아 있다가 일어나요 (앉음→서).' },
    { id: 'lie_down', label: '돌고 누워 잠들기', hint: '제자리에서 한 바퀴 돌고 엎드려 눈을 감아요.' },
    { id: 'sleep_still', label: '누워 자기', hint: '누운 채 숨만 쉬어요. 없으면 앞 영상 마지막 장면에서 멈춰요.' },
    { id: 'wake_up', label: '깨서 일어서기', hint: '자다가 눈을 뜨고 기지개 켜고 일어나요.' },
    { id: 'paw', label: '손', hint: '서서 앞발 하나를 카메라 쪽으로 내밀었다가 내려요.' },
    { id: 'lie_flat', label: '엎드려', hint: '서 있다가 엎드렸다가 다시 일어나요.' },
    { id: 'jump', label: '점프', hint: '제자리에서 높이 뛰었다가 내려와요.' },
    { id: 'greet', label: '폴짝폴짝 반기기', hint: '꼬리를 흔들며 제자리에서 폴짝폴짝 뛰어요.' },
    { id: 'walk_out', label: '걸어 나가기', hint: '오른쪽으로 걸어서 화면 밖으로 나가요. 끝은 빈 검은 화면.' },
    { id: 'walk_in', label: '걸어 들어오기', hint: '왼쪽 화면 밖에서 걸어 들어와 가운데에서 정면을 보고 서요.' },
    { id: 'run_to_me', label: '달려와 뛰어들기', hint: '저 멀리서 작게 보이다가 카메라 쪽으로 달려와 화면 밖으로 뛰어들어요.' },
    { id: 'walk_side', label: '산책 걷기 (옆모습)', hint: '옆모습으로 제자리 걷기. 산책할 때 이 영상이 화면을 가로질러요.' },
    { id: 'greet_front', label: '튀어나와 반기기', hint: '"보고 싶어" 다음에 크게 나와요. 정면에서 반가워하는 모습.' },
  ];

  // 동작 이름 → 영상 자리 (앞에서부터 있는 것을 쓴다)
  const ONCE = {
    tilt: ['head_tilt', 'tail_wag'], paw: ['paw', 'greet', 'head_tilt'], lie_flat: ['lie_flat', 'greet', 'head_tilt'],
    jump: ['jump', 'greet', 'head_tilt'], greet: ['greet', 'head_tilt'],
    sit_down: ['sit_down'], stand_up: ['stand_up'], lie_down: ['lie_down'], wake_up: ['wake_up', 'stand_up'],
    walk_out: ['walk_out'], walk_in: ['walk_in'], run_to_me: ['run_to_me'],
  };
  const LOOP = { stand: ['stand_breathe', 'tail_wag', 'head_tilt'], sit: ['sit_rest'], sleep: ['sleep_still'] };

  // ---- 저장소 ----
  const Clips = {
    _db: null,
    open() {
      if (this._db) return Promise.resolve(this._db);
      return new Promise((res, rej) => {
        const r = indexedDB.open('petcube', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('clips');
        r.onsuccess = () => { this._db = r.result; res(r.result); };
        r.onerror = () => rej(r.error);
      });
    },
    async tx(mode, fn) {
      const db = await this.open();
      return new Promise((res, rej) => {
        const t = db.transaction('clips', mode);
        const out = fn(t.objectStore('clips'));
        t.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
        t.onerror = () => rej(t.error);
        t.onabort = () => rej(t.error);
      });
    },
    put(id, blob) { return this.tx('readwrite', (s) => s.put(blob, id)); },
    del(id) { return this.tx('readwrite', (s) => s.delete(id)); },
    clear() { return this.tx('readwrite', (s) => s.clear()); },
    async all() {
      const db = await this.open();
      return new Promise((res, rej) => {
        const out = {};
        const t = db.transaction('clips', 'readonly');
        const c = t.objectStore('clips').openCursor();
        c.onsuccess = () => { const cur = c.result; if (cur) { out[cur.key] = cur.value; cur.continue(); } };
        t.oncomplete = () => res(out);
        t.onerror = () => rej(t.error);
      });
    },
  };

  function makeVideo(cls) {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
    v.className = cls;
    return v;
  }

  class VideoPet {
    constructor(container) {
      this.container = container;
      this.wrap = document.createElement('div');
      this.wrap.className = 'pet-video';
      this.v = [makeVideo('pv'), makeVideo('pv')];
      this.cur = 0;
      this.v.forEach((v) => this.wrap.appendChild(v));
      this.mover = makeVideo('pv-mover');
      this.big = makeVideo('pv-big');
      this.wrap.appendChild(this.mover);
      this.wrap.appendChild(this.big);
      container.appendChild(this.wrap);
      this.urls = {};
      this.token = 0;
      this.pending = null;   // 지금 기다리는 once
      this.show(false);
    }

    async reload() {
      for (const u of Object.values(this.urls)) URL.revokeObjectURL(u);
      this.urls = {};
      const all = await Clips.all();
      for (const [id, blob] of Object.entries(all)) this.urls[id] = URL.createObjectURL(blob);
    }

    has(id) { return !!this.urls[id]; }
    ready() { return this.has('stand_breathe'); }
    show(v) { this.wrap.style.display = v ? '' : 'none'; }

    _resolvePending(val) { if (this.pending) { const r = this.pending; this.pending = null; r(val); } }

    // 영상 하나 틀기. 다음 영상을 숨긴 쪽에 먼저 불러 두었다가 바꿔서 검은 화면이 끼지 않게 한다.
    _play(id, onEnded) {
      const token = ++this.token;
      const url = this.urls[id];
      const old = this.v[this.cur];
      const next = this.v[1 - this.cur];
      next.onended = null;
      const go = () => {
        if (token !== this.token) return;
        next.classList.add('on');
        old.classList.remove('on');
        old.pause();
        this.cur = 1 - this.cur;
      };
      next.onended = () => { if (token === this.token && onEnded) onEnded(); };
      if (next.src !== url) { next.src = url; }
      next.currentTime = 0;
      const p = next.play();
      if (p && p.then) p.then(go, () => go()); else go();
    }

    _hideAll() {
      ++this.token;
      this.v.forEach((v) => { v.classList.remove('on'); v.pause(); });
    }

    loop(name) {
      this._resolvePending(false);
      if (name === 'empty') { this._hideAll(); return; }
      const list = (LOOP[name] || []).filter((id) => this.has(id));
      if (!list.length) { ++this.token; return; }  // 반복할 영상이 없으면 마지막 장면에서 멈춘 채로 둔다
      let i = 0;
      const step = () => { const id = list[i % list.length]; i++; this._play(id, step); };
      step();
    }

    once(name) {
      this._resolvePending(false);
      if (name === 'stroll') return this._stroll();
      if (name === 'burst') return this._burst();
      const id = (ONCE[name] || []).find((x) => this.has(x));
      if (!id) { ++this.token; if (name === 'walk_out') this._hideAll(); return Promise.resolve(true); }
      return new Promise((resolve) => {
        this.pending = resolve;
        this._play(id, () => {
          if (name === 'run_to_me') { this._hideAll(); this.container.dispatchEvent(new CustomEvent('flash')); }
          this._resolvePending(true);
        });
      });
    }

    // 산책: 옆모습 걷기 영상을 화면을 가로질러 움직인다
    _stroll() {
      if (!this.has('walk_side')) return Promise.resolve(true);
      const m = this.mover;
      m.src = this.urls.walk_side; m.loop = true; m.currentTime = 0; m.play().catch(() => {});
      m.classList.remove('go'); void m.offsetWidth; m.classList.add('on', 'go');
      return new Promise((resolve) => {
        this.pending = resolve;
        setTimeout(() => { m.classList.remove('on', 'go'); m.pause(); this._resolvePending(true); }, 10000);
      });
    }

    // 보고 싶어: 크게 튀어나와 반기기
    _burst() {
      const id = this.has('greet_front') ? 'greet_front' : this.has('greet') ? 'greet' : null;
      if (!id) return Promise.resolve(true);
      const b = this.big;
      b.src = this.urls[id]; b.loop = false; b.currentTime = 0;
      b.classList.remove('on', 'out'); void b.offsetWidth;
      b.play().catch(() => {});
      b.classList.add('on');
      return new Promise((resolve) => {
        this.pending = resolve;
        const end = () => {
          b.classList.add('out');
          setTimeout(() => { b.classList.remove('on', 'out'); b.pause(); this._resolvePending(true); }, 700);
        };
        b.onended = end;
        setTimeout(() => { if (b.classList.contains('on') && !b.classList.contains('out')) end(); }, 14000);
      });
    }
  }

  VideoPet.SLOTS = SLOTS;
  window.VideoPet = VideoPet;
  window.Clips = Clips;
})();
