// v79: 장소별 장식(지나가는 배·갈매기·고양이·부두 소품·돌고래/고래). 출항한 장소에 필요한 것만 그때 불러온다.
// 정적 모델(갈매기·고양이)은 코드로 움직이고, 스킨 모델(돌고래·고래)은 자체 클립을 재생한다.
import * as THREE from 'three';
import { putX, Placed } from './extras';

interface Mover { p: Placed; kind: 'boat' | 'gull' | 'dolphin' | 'whale' | 'cat'; t: number; a: number; b: number; c: number; d: number; }
const hash = (s: string) => { let h = 7; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 99991; return h; };
const BOATS: [string, number][] = [['boat_schooner', 11], ['boat_yacht', 9], ['boat_cruise', 26], ['boat_cargo', 30], ['boat_kayak', 3], ['boat_dinghy', 3.6]];

export class Decor {
  root = new THREE.Group(); pierProps = new THREE.Group(); items: Mover[] = []; gen = 0; count = { loaded: 0, placed: 0 };
  constructor(private scene: THREE.Scene, private pierRoot: THREE.Object3D) { this.root.name = 'decor'; this.scene.add(this.root); this.pierRoot.add(this.pierProps); }
  clear() {
    this.gen++; this.items = [];
    for (const g of [this.root, this.pierProps]) while (g.children.length) g.remove(g.children[0]);
  }
  private add(parent: THREE.Object3D, p: Placed | null, kind: Mover['kind'], a = 0, b = 0, c = 0, d = 0, shadow = false) {
    if (!p) return null; parent.add(p.g); this.count.placed++;
    const m: Mover = { p, kind, t: Math.random() * 20, a, b, c, d };
    if (p.clips.length && (kind === 'dolphin' || kind === 'whale')) { p.mixer = new THREE.AnimationMixer(p.inner); p.mixer.clipAction(p.clips[0]).play(); }
    this.items.push(m); void shadow; return m;
  }
  /* 장소가 정해지면 호출 — 비동기로 필요한 모델만 받아 놓는다 */
  async build(locId: string, scene: string, pier: boolean, deep: number) {
    const gen = ++this.gen; const h = hash(locId); const ok = () => gen === this.gen;
    // 1) 멀리 지나가는 배 (장소마다 다른 배)
    const nb = pier ? 2 : 3;
    for (let i = 0; i < nb; i++) {
      const [nm, sz] = BOATS[(h + i * 2 + (i ? 1 : 0)) % BOATS.length]; const p = await putX(nm, sz, 'max'); if (!ok()) return;
      const dir = (h + i) % 2 ? 1 : -1; const far = (pier ? 90 : 70) + i * 60 + (sz > 20 ? 80 : 0);
      this.add(this.root, p, 'boat', far * -1, dir, 1.0 + (h % 5) * .25 + (sz > 20 ? 0 : .8), (i * 97 + h % 140) - 70);
    }
    // 2) 갈매기: 방파제 난간에 앉은 2마리
    /* 하늘을 나는 갈매기는 기존 gulls 시스템이 맡는다(중복 방지) */
    if (pier && scene !== 'rock') {
      for (const z of [-9.5, 13]) { const p = await putX('deco_gull', .5, 'max'); if (!ok()) return; if (p) { p.g.position.set(6.5, 3 + 1.4 + .02, z); p.g.rotation.y = -Math.PI / 2 + (z > 0 ? .5 : -.4); this.pierProps.add(p.g); this.count.placed++; } }
      // 3) 방파제 소품: 연장통·미끼통·통발·그물·고양이 (플레이어 뒤쪽, 3인칭·넓게 볼 때 보임)
      const spots: [string, number, number, number, number, number][] = [
        ['prop_tacklebox', .55, 1.5, 1.1, .5, 0], ['prop_baitpail', .38, 1.45, -.7, 0, 0], ['prop_bucket', .42, .7, 1.7, 0, 0],
        ['deco_trap', 1.1, 4.6, -5.2, 1.2, 0], ['prop_netpile', 1.7, 5.0, 5.5, .4, 0],
      ];
      for (const [nm, sz, x, z, ry] of spots) { const p = await putX(nm, sz, 'max', { shadow: true }); if (!ok()) return; if (p) { p.g.position.set(x, 3, z); p.g.rotation.y = ry; this.pierProps.add(p.g); this.count.placed++; } }
      for (const [nm, z, x] of [['cat_tabby', 6.5, 2.6], ['cat_calico', -3.2, 3.4]] as [string, number, number][]) { const p = await putX(nm, .5, 'max', { shadow: true }); if (!ok()) return; if (p) { p.g.position.set(x, 3, z); p.g.rotation.y = z > 0 ? 2.2 : .9; this.pierProps.add(p.g); this.items.push({ p, kind: 'cat', t: Math.random() * 9, a: z, b: x, c: p.g.rotation.y, d: 0 }); this.count.placed++; } }
    }
    // 4) 바다 생물: 돌고래 떼(점프) · 깊은 바다에서는 고래
    if (!pier || h % 3 === 0) { for (let i = 0; i < 2; i++) { const p = await putX('swim_dolphin', 2.3, 'z'); if (!ok()) return; this.add(this.root, p, 'dolphin', 40 + i * 15, 0, 0, 0); } }
    if (deep > 40) { const p = await putX('swim_whale', 14, 'z'); if (!ok()) return; this.add(this.root, p, 'whale', 0, 0, 0, 0); }
  }
  update(dt: number, wave: (x: number, z: number) => number) {
    for (const m of this.items) {
      m.t += dt; const g = m.p.g; m.p.mixer?.update(dt);
      if (m.kind === 'boat') { // a=바다쪽 거리(-x), b=방향, c=속도, d=z 시작
        const span = 420; const z = ((m.d + m.t * m.c * m.b + span / 2) % span + span) % span - span / 2;
        const x = m.a; const y = wave(x, z) * .6; g.position.set(x, y, z); g.rotation.set(Math.sin(m.t * .7) * .03, m.b > 0 ? 0 : Math.PI, Math.sin(m.t * .9 + 1) * .04);
      } else if (m.kind === 'gull') { // 하늘 원 비행: a=중심x, b=중심z, c=높이, d=반지름
        const w = .22 + m.d * .01; const ang = m.t * w; const x = m.a + Math.cos(ang) * m.d * 2.2, z = m.b + Math.sin(ang) * m.d * 2.2;
        g.position.set(x, m.c + Math.sin(m.t * 1.7) * .7, z); g.rotation.set(0, -ang + Math.PI, Math.sin(ang * 3 + m.t) * .35 - .18);
      } else if (m.kind === 'dolphin') { // 20~45초마다 포물선 점프
        const cyc = 26 + (m.a % 7); const k = (m.t % cyc); const T = 1.9;
        if (k < T) { const u = k / T; const ox = -m.a - 12 * (m.a % 3), oz = ((Math.floor(m.t / cyc) * 37 + m.a * 11) % 70) - 35; g.visible = true;
          g.position.set(ox - 3 + u * 6, wave(ox, oz) + Math.sin(u * Math.PI) * 2.1 - .5, oz); g.rotation.set(Math.cos(u * Math.PI) * -.9, -Math.PI / 2, 0);
        } else g.visible = false;
      } else if (m.kind === 'whale') { // 먼 바다에서 천천히 솟았다 가라앉음
        const k = (m.t % 40) / 40; g.position.set(-150, wave(-150, -40) - 3 + Math.sin(k * Math.PI) * 3.2, -40 + k * 30); g.rotation.set(0, -Math.PI / 2 + .3, 0);
      } else if (m.kind === 'cat') { // 가끔 꼬리 쪽으로 몸을 비틂 (정적 모델이라 살짝 숨쉬기 + 고개 돌리듯 회전)
        g.scale.y = g.scale.x * (1 + Math.sin(m.t * 1.6) * .012); g.rotation.y = m.c + Math.sin(m.t * .4) * .25;
      }
    }
  }
}
