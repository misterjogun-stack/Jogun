// 같은 포인트 사람들 만나기 — Supabase Realtime (방송 + 접속자). 자유 채팅 없음(아이들 안전).
// 연결이 안 되면 조용히 혼자 모드로 계속 진행한다.
const URL = 'https://prcapdswmhnscqkdcyrj.supabase.co';
const KEY = 'sb_publishable_87pu505ZRzYVYzbHd99HeA_wdtb6cjh';

const ADJ = ['씩씩한', '느긋한', '용감한', '졸린', '행복한', '날쌘', '든든한', '반짝이는', '조용한', '명랑한', '꼼꼼한', '튼튼한'];
const FISH = ['갈치', '볼락', '농어', '광어', '우럭', '고등어', '감성돔', '전갱이', '쭈꾸미', '학꽁치', '참돔', '도다리'];

const BAD = ['시발', '씨발', 'ㅅㅂ', '병신', '븅신', '개새', '새끼', '좆', '존나', '좃', '닥쳐', '꺼져', '미친', '지랄', '엠창', '느금', '니애미', '애미', '애비', '섹스', '야동', '보지', '자지', 'fuck', 'shit', 'bitch', 'sex', 'porn'];

export interface Peer { id: string; nick: string }
export interface NetHooks {
  onPeers(peers: Peer[]): void;                 // 나를 제외한 같은 포인트 사람들
  onJoin(p: Peer): void;
  onCatch(nick: string, spName: string, len: number): void;
}

class Net {
  id = ''; nick = ''; private ch: any = null; private sb: any = null; private hooks: NetHooks | null = null;
  private peers = new Map<string, Peer>(); private seq = 0; private lastSent = 0;

  private ident() {
    if (this.id) return;
    try {
      this.id = localStorage.getItem('sonmat_pid') || ''; this.nick = localStorage.getItem('sonmat_nick') || '';
    } catch { /* 저장소 막힘 */ }
    if (!this.id) this.id = Math.random().toString(36).slice(2, 10);
    if (!this.nick) this.nick = `${ADJ[Math.floor(Math.random() * ADJ.length)]} ${FISH[Math.floor(Math.random() * FISH.length)]}`;
    try { localStorage.setItem('sonmat_pid', this.id); localStorage.setItem('sonmat_nick', this.nick); } catch { /* 무시 */ }
  }

  private async client() {
    if (!this.sb) { const m = await import('@supabase/supabase-js'); this.sb = m.createClient(URL, KEY, { realtime: { params: { eventsPerSecond: 4 } }, auth: { persistSession: false, autoRefreshToken: false } }); }
    return this.sb;
  }
  myId() { this.ident(); return this.id; }
  myNick() { this.ident(); return this.nick; }
  setNick(raw: string): true | string {
    this.ident(); const v = String(raw || '').replace(/\s+/g, ' ').trim();
    if (v.length < 2 || v.length > 10) return '이름은 2~10자로 적어 주세요';
    if (!/^[가-힣a-zA-Z0-9 ]+$/.test(v)) return '한글·영문·숫자만 쓸 수 있어요';
    const flat = v.replace(/[\s0-9]/g, '').toLowerCase();
    if (BAD.some(b => flat.includes(b))) return '쓸 수 없는 말이 들어 있어요';
    if (/관리자|운영자|조군|admin/i.test(v)) return '쓸 수 없는 이름이에요';
    this.nick = v; try { localStorage.setItem('sonmat_nick', v); } catch { /* 무시 */ }
    try { if (this.ch) this.ch.track({ nick: v, t: Date.now() }); } catch { /* 무시 */ }
    return true;
  }
  // 주간 랭킹 — 이번 주 어종별 최대어를 서버에 올림(더 큰 기록만 남음). 실패해도 게임은 그대로.
  async submitRank(week: number, sp: string, len: number, loc: string) {
    this.ident();
    try { const sb = await this.client(); await sb.rpc('sonmat_submit', { p_week: week, p_pid: this.id, p_sp: sp, p_nick: this.nick, p_len: Math.round(len * 10) / 10, p_loc: loc }); } catch { /* 오프라인 */ }
  }
  async topRank(week: number, sp: string, n = 10): Promise<{ nick: string; len: number; loc: string; me: boolean }[] | null> {
    this.ident();
    try {
      const sb = await this.client();
      const q = sb.from('sonmat_rank').select('pid,nick,len,loc').eq('week', week).eq('sp', sp).order('len', { ascending: false }).limit(n);
      const r: any = await Promise.race([q, new Promise(res => setTimeout(() => res({ error: 'timeout' }), 8000))]);
      const { data, error } = r || {};
      if (error || !data) return null;
      return data.map((r: any) => ({ nick: String(r.nick).slice(0, 14), len: Number(r.len), loc: String(r.loc || ''), me: r.pid === this.id }));
    } catch { return null; }
  }
  // 기록 백업 코드 — 6자리 코드로 다른 기기에서 불러오기
  backupCode(): string { try { return localStorage.getItem('sonmat_bk_code') || ''; } catch { return ''; } }
  async backupSave(json: string): Promise<string | null> {
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const rnd = (n: number) => { const b = new Uint8Array(n); crypto.getRandomValues(b); return Array.from(b, x => A[x % A.length]).join(''); };
    let code = this.backupCode(), sec = ''; try { sec = localStorage.getItem('sonmat_bk_sec') || ''; } catch { }
    if (!sec) { sec = rnd(24); try { localStorage.setItem('sonmat_bk_sec', sec); } catch { } }
    let data: any; try { data = JSON.parse(json); } catch { return null; }
    try {
      const sb = await this.client();
      for (let i = 0; i < 4; i++) {
        if (!code) code = rnd(6);
        const r: any = await Promise.race([sb.rpc('sonmat_backup_save', { p_code: code, p_secret: sec, p_data: data }), new Promise(res => setTimeout(() => res({ error: 'timeout' }), 10000))]);
        if (r.error) return null;
        if (r.data === 'ok') { try { localStorage.setItem('sonmat_bk_code', code); } catch { } return code; }
        if (r.data === 'taken') { code = ''; continue; }
        return null;
      }
    } catch { }
    return null;
  }
  async backupLoad(code: string): Promise<string | null | 'none'> {
    const c = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length !== 6) return 'none';
    try {
      const sb = await this.client();
      const r: any = await Promise.race([sb.rpc('sonmat_backup_load', { p_code: c }), new Promise(res => setTimeout(() => res({ error: 'timeout' }), 10000))]);
      if (r.error) return null; if (!r.data) return 'none';
      try { localStorage.setItem('sonmat_bk_code', ''); localStorage.removeItem('sonmat_bk_sec'); } catch { } // 불러온 기기는 새 코드로 백업
      return JSON.stringify(r.data);
    } catch { return null; }
  }
  async join(locId: string, hooks: NetHooks) {
    this.ident(); this.hooks = hooks; const my = ++this.seq;
    await this.leave(); if (my !== this.seq) return;
    try {
      await this.client();
      if (my !== this.seq) return;
      const ch = this.sb.channel('sonmat:' + locId, { config: { presence: { key: this.id }, broadcast: { self: false } } });
      ch.on('presence', { event: 'sync' }, () => {
        const st = ch.presenceState() as Record<string, { nick?: string }[]>; const next = new Map<string, Peer>();
        for (const k of Object.keys(st)) { if (k === this.id) continue; const n = String(st[k]?.[0]?.nick || '조사님').slice(0, 14); next.set(k, { id: k, nick: n }); }
        for (const [k, p] of next) if (!this.peers.has(k)) this.hooks?.onJoin(p);
        this.peers = next; this.hooks?.onPeers([...next.values()]);
      });
      ch.on('broadcast', { event: 'catch' }, (m: any) => {
        const p = m?.payload || {}; const t = Date.now(); if (t - this.lastSent < 0) return;
        this.hooks?.onCatch(String(p.nick || '조사님').slice(0, 14), String(p.sp || '물고기').slice(0, 10), Math.max(1, Math.min(300, Number(p.len) || 0)));
      });
      this.ch = ch;
      ch.subscribe((s: string) => { if (s === 'SUBSCRIBED') ch.track({ nick: this.nick, t: Date.now() }); });
    } catch { this.ch = null; }
  }

  sendCatch(spName: string, len: number) {
    if (!this.ch) return;
    try { this.ch.send({ type: 'broadcast', event: 'catch', payload: { nick: this.nick, sp: spName, len: Math.round(len) } }); this.lastSent = Date.now(); } catch { /* 무시 */ }
  }

  async leave() {
    const ch = this.ch; this.ch = null; this.peers = new Map();
    if (ch && this.sb) { try { await this.sb.removeChannel(ch); } catch { /* 무시 */ } }
    this.hooks?.onPeers([]);
  }
}
export const net = new Net();
