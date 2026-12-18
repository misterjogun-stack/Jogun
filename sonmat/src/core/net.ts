// 같은 포인트 사람들 만나기 — Supabase Realtime (방송 + 접속자). 자유 채팅 없음(아이들 안전).
// 연결이 안 되면 조용히 혼자 모드로 계속 진행한다.
const URL = 'https://prcapdswmhnscqkdcyrj.supabase.co';
const KEY = 'sb_publishable_87pu505ZRzYVYzbHd99HeA_wdtb6cjh';

const ADJ = ['씩씩한', '느긋한', '용감한', '졸린', '행복한', '날쌘', '든든한', '반짝이는', '조용한', '명랑한', '꼼꼼한', '튼튼한'];
const FISH = ['갈치', '볼락', '농어', '광어', '우럭', '고등어', '감성돔', '전갱이', '쭈꾸미', '학꽁치', '참돔', '도다리'];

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

  async join(locId: string, hooks: NetHooks) {
    this.ident(); this.hooks = hooks; const my = ++this.seq;
    await this.leave(); if (my !== this.seq) return;
    try {
      if (!this.sb) { const m = await import('@supabase/supabase-js'); this.sb = m.createClient(URL, KEY, { realtime: { params: { eventsPerSecond: 4 } }, auth: { persistSession: false, autoRefreshToken: false } }); }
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
