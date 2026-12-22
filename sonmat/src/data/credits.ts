// 3D 모델 원작자 표기. CC BY 항목은 scripts/gen-credits.mjs가 public/models/*.glb 메타데이터에서 빌드 때 자동 생성한다.
// 화면에는 '표기가 필요한 것(CC BY)'을 작성자별로 묶어 위에, 표기 의무가 없는 것(CC0)은 한 덩어리로 아래에 보여준다.
import gen from './credits.gen.json';
type Raw = { name: string; author: string; license: string; url?: string };
export interface CreditGroup { author: string; works: string[]; links: string[]; license: string }
/** CC BY: 같은 작성자 · 같은 작품은 하나로 합친다 (작성자가 비어 있는 합본 줄은 버린다 — 그 작품들은 각자 작성자 줄에 있다) */
export const CCBY_GROUPS: CreditGroup[] = (() => {
  const m = new Map<string, CreditGroup>();
  for (const c of gen.ccby as Raw[]) {
    const au = (c.author || '').trim(); if (!au) continue;
    const k = au.toLowerCase().replace(/[^a-z0-9가-힣]/g, ''); let g = m.get(k);
    if (!g) { g = { author: au, works: [], links: [], license: 'CC BY 4.0' }; m.set(k, g); }
    const nm = c.name.replace(/\s+/g, ' ').trim().replace(/^여자 캐릭터$/, '여자캐릭터').replace(/^구명조끼 입은 사람$/, '구명조끼사람(Pete)');
    if (!g.works.includes(nm)) g.works.push(nm);
    if (c.url && !g.links.includes(c.url)) g.links.push(c.url);
  }
  // 작품 페이지가 있으면 프로필 주소(작성자 홈)는 빼서 버튼이 겹치지 않게 한다
  for (const g of m.values()) { const pages = g.links.filter(u => /\/3d-models\/|free-3d-models\/[a-z]/.test(u)); if (pages.length) g.links = pages; }
  return [...m.values()];
})();
/** 표기 의무는 없지만 감사로 남기는 CC0 제공처 */
export const CC0_THANKS: { who: string; what: string; url?: string }[] = [
  { who: 'ffish.asia / floraZia.com', what: '물고기 모델 대부분', url: 'https://sketchfab.com/ffishAsia-and-floraZia' },
  { who: 'CodePawl', what: '청어·쏨뱅이·참복', url: 'https://huggingface.co/datasets/codepawl/world-fish-glb' },
  { who: 'Mint', what: '상어·다랑어·오징어·고래·배·소품', url: 'https://mint.gg/free-3d-models' },
  { who: 'Innerscene Corp', what: '밍크고래' },
  { who: 'Amazon · WebXR Input Profiles', what: '1인칭 손 모델 (MIT License © 2019 Amazon)', url: '/models/hand_LICENSE.txt' },
  { who: 'Quaternius', what: '캐스팅 동작', url: 'https://quaternius.itch.io/universal-animation-library-2' },
];
export const CC_BY_LICENSE_URL = 'https://creativecommons.org/licenses/by/4.0/';
