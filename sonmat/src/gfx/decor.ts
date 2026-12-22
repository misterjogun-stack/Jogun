// v79: 장소별 장식(지나가는 배·갈매기·고양이·부두 소품·돌고래/고래). 출항한 장소에 필요한 것만 그때 불러온다.
// 정적 모델(갈매기·고양이)은 코드로 움직이고, 스킨 모델(돌고래·고래)은 자체 클립을 재생한다.
import * as THREE from 'three';
import { putX, Placed } from './extras';

interface Mover { p: Placed; kind: 'boat' | 'gull' | 'dolphin' | 'whale' | 'cat' | 'npc' | 'jump' | 'shark'; t: number; a: number; b: number; c: number; d: number; }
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
    if (p.clips.length && kind !== 'boat' && kind !== 'gull' && kind !== 'cat') { p.mixer = new THREE.AnimationMixer(p.inner);
      const clip = p.clips.find(c => /\|idle$|swim/i.test(c.name)) || p.clips[0]; p.mixer.clipAction(clip).play(); }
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
    await this.extra(gen, h, scene, pier); if (!ok()) return;
    if (deep > 40) { const p = await putX('swim_whale', 14, 'z'); if (!ok()) return; this.add(this.root, p, 'whale', 0, 0, 0, 0); }
  }
  /* v91: 상업용으로 쓸 수 있는데 아직 안 쓰던 모델들(CC0·CC BY) — 장소에 맞춰 배치 */
  private async extra(gen: number, h: number, scene: string, pier: boolean) {
    const ok = () => gen === this.gen;
    const put = async (nm: string, size: number, x: number, y: number, z: number, ry = 0, axis: 'max' | 'y' = 'max', parent: THREE.Object3D = this.pierProps) => {
      const p = await putX(nm, size, axis); if (!ok() || !p) return null; p.g.position.set(x, y, z); p.g.rotation.y = ry; parent.add(p.g); this.count.placed++; return p;
    };
    // 먼 바다 바위섬 (모든 장소)
    const rocks: [string, number, number, number][] = [['env_rock1', 5, -75, -34], ['env_rock2', 7, -120, 46], ['env_rock3', 9, -150, -62], ['env_rocks', 8, -95, 58]];
    for (const [nm, sz, x, z] of rocks) await put(nm, sz, x, -.3, z, (h % 6) + x, 'max', this.root);
    // 상어 지느러미 · 가오리와 작은 물고기가 튀어 오름
    { const p = await putX('swim_shark', 2.6, 'max'); if (!ok()) return; this.add(this.root, p, 'shark', -34, (h % 40) - 20, 9, 0); }
    const jumpers: [string, number, number, number][] = [['swim_ray', 1.6, -24, 9], ['school_a', .45, -11, -4], ['school_b', .45, -15, 5], ['school_c', .45, -19, -7]];
    for (let i = 0; i < jumpers.length; i++) { const [nm, sz, x, z] = jumpers[i]; const p = await putX(nm, sz, 'max'); if (!ok()) return; if (p) p.g.visible = false; this.add(this.root, p, 'jump', x, z, 7 + i * 3.3, sz > 1 ? 1.6 : .8); }
    if (!pier) return;
    const rock = scene === 'rock', inner = /in/.test(scene);
    // 건너편 항구(내항) / 선착장(외항·갯바위)
    const far: [string, number, number, number, number][] = inner
      ? [['env_dock_wide', 16, -112, .2, -34], ['env_warehouse', 11, -116, .9, -36], ['env_dock_long', 18, -118, .2, 30], ['env_warehouse2', 12, -122, .9, 34],
         ['env_building', 10, -126, .9, -14], ['env_dock', 9, -108, .2, -14], ['env_portcrane', 24, -140, 0, 14], ['env_bridge', 14, -132, .2, 2], ['env_medport', 12, -105, 0, 52]]
      : [['env_dock', 8, -100, .1, -48], ['env_medport', 10, -115, 0, 50], ['env_bridge', 10, -135, .1, -20], ['env_dock_long', 14, -140, .1, 30]];
    { // 건물·다리가 물에 떠 보이지 않게 건너편에 낮은 방파제 땅을 깐다
      const land = new THREE.Mesh(new THREE.BoxGeometry(inner ? 44 : 52, 1.8, inner ? 108 : 120), new THREE.MeshStandardMaterial({ color: '#5d6168', roughness: .95 }));
      land.position.set(inner ? -126 : -124, 0, inner ? 8 : -4); this.root.add(land); }
    for (const [nm, sz, x, , z] of far) await put(nm, sz, x, .9, z, Math.PI / 2, 'max', this.root);
    const Y = 3;
    // 손 닿는 곳: 미끼·바늘·루어·찌·손전등
    const small: [string, number, number, number][] = [['bait_worm', .16, 1.15, -1.05], ['bait_shrimp', .16, 1.35, -1.25], ['bait_mantis', .18, 1.6, -1.1], ['gear_hook', .12, 1.05, 1.9], ['gear_minnow', .22, 1.3, 2.15],
      ['ccby_lures', .5, 1.2, 2.55], ['ccby_floats', .5, 1.75, 2.4], ['gear_glove', .24, .95, 1.45], ['lamp_torch', .24, .9, -1.6], ['sea_clam', .2, 1.75, -1.5], ['sea_scallop', .2, 1.95, -1.3]];
    for (const [nm, sz, x, z] of small) await put(nm, sz, x, Y, z, (x * 7 + z * 3) % 6);
    await put('../dipnet', 1.8, 2.5, Y, -2.3, 1.9);
    // 쉼터: 의자·모자·조끼·파라솔·텐트·랜턴
    await put('prop_chair', .95, 2.6, Y, 3.6, -2.0, 'y');
    await put('gear_vest', .55, 2.85, Y + .5, 3.75, -2.0);
    await put('prop_hat', .34, 2.55, Y + .48, 3.55);
    await put('gear_cap', .28, 1.5, Y + .42, 1.1);
    await put('gear_glove2', .24, 2.2, Y, 4.3, 1);
    await put('prop_lantern', .42, 2.0, Y, 3.3); await put('lamp_head', .22, 2.1, Y, 2.9);
    await put('prop_boot', .42, 1.9, Y, 4.6, .6, 'y');
    if (!rock) {
      await put('prop_parasol', 2.4, 4.3, Y, 3.9, 0, 'y'); await put('prop_tent', 2.4, 4.6, Y, 11, -1.2);
      await put('lamp_search', .55, 6.5, Y + 1.4, -6, -Math.PI / 2); await put('lamp_factory', .5, 6.5, Y + 1.4, 1.5, -Math.PI / 2); await put('lamp_led', .35, 6.5, Y + 1.4, 8, -Math.PI / 2);
      await put('env_streetlamp', 4, 5.9, Y, 20, -Math.PI / 2, 'y'); await put('env_streetlamp', 4, 5.9, Y, -20, -Math.PI / 2, 'y');
    }
    // 갯것: 갯바위에는 발밑에, 방파제에는 난간 밑에
    const sx = rock ? .4 : 5.6;
    const shore: [string, number, number, number][] = [['sea_starfish', .3, 0, 2.6], ['sea_urchin', .24, .3, -2.9], ['sea_conch', .24, .1, -3.6], ['sea_coral1', .5, .9, 6.3], ['sea_coral2', .42, .5, -5.4], ['sea_kelp', .7, .2, 7.4]];
    for (const [nm, sz, dx, z] of shore) await put(nm, sz, sx + dx, Y, z, z);
    // 방파제 사람들: 서 있는 사람(장소마다 다름) · 어르신 · 낚시꾼 · 산책하는 사람
    const NPC = ['npc_man_beach', 'npc_man_casual', 'npc_man_hoodie', 'npc_man_work', 'npc_woman', 'npc_woman_adv', 'npc_woman_punk'];
    const spots: [number, number, number][] = rock ? [[2.6, 8.5, -1.9], [2.2, -7, -1.2]] : [[3.6, -7.5, -1.9], [3.9, 9.5, -1.2], [2.8, 15, -1.6]];
    for (let i = 0; i < spots.length; i++) { const [x, z, ry] = spots[i]; const p = await putX(NPC[(h + i * 3) % NPC.length], 1.72, 'y'); if (!ok()) return; if (p) { p.g.position.set(x, Y, z); p.g.rotation.y = ry; this.add(this.pierProps, p, 'npc'); } }
    await put('npc_elder_static', 1.6, rock ? 3 : 4.6, Y, rock ? -10 : -12, -1.4, 'y');
    await put('npc_fisher_static', 1.72, rock ? -.6 : -1.3, Y, rock ? 10 : 13, -Math.PI / 2, 'y');
    if (!rock) { // 원본에 배경 판·상자가 같이 들어 있어 사람(스킨 메시)만 남긴다. 동작 클립은 없어서 서 있는 모습
      const p = await putX('../girl', 1.65, 'y', { only: (o: any) => !!o.isSkinnedMesh }); if (!ok()) return; if (p) { p.g.position.set(4.9, Y, 6.2); p.g.rotation.y = -1.6; this.pierProps.add(p.g); this.count.placed++; } }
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
      } else if (m.kind === 'jump') { // a=x, b=z, c=주기, d=높이
        const k = m.t % m.c; const T = 1.2; g.visible = k < T;
        if (k < T) { const u = k / T; g.position.set(m.a + u * 1.6, wave(m.a, m.b) + Math.sin(u * Math.PI) * m.d - .15, m.b); g.rotation.set(Math.cos(u * Math.PI) * -.9, Math.PI / 2, 0); }
      } else if (m.kind === 'shark') { // a=중심x, b=중심z, c=반지름: 지느러미만 물 위로
        const w = m.t * .22, x = m.a + Math.cos(w) * m.c, z = m.b + Math.sin(w) * m.c; g.position.set(x, wave(x, z) - .5, z); g.rotation.set(0, -w, 0);
      } else if (m.kind === 'cat') { // 가끔 꼬리 쪽으로 몸을 비틂 (정적 모델이라 살짝 숨쉬기 + 고개 돌리듯 회전)
        g.scale.y = g.scale.x * (1 + Math.sin(m.t * 1.6) * .012); g.rotation.y = m.c + Math.sin(m.t * .4) * .25;
      }
    }
  }
}
