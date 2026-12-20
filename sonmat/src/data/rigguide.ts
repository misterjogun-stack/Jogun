// 채비 교실 — 실제 낚시인들이 쓰는 채비 구성 (수치는 대표적인 예, 지역·계절·배마다 다름)
export type Part =
  | ['line', string] | ['knot', string] | ['bead', string] | ['float', string] | ['stick', string] | ['led', string]
  | ['cushion', string] | ['sinkerFloat', string] | ['swivel', string] | ['leader', string] | ['hook', string]
  | ['split', string] | ['branch', string] | ['sinker', string] | ['egi', string] | ['jig', string]
  | ['head', string] | ['arm', string] | ['chem', string] | ['snap', string] | ['plug', string] | ['metal', string];

export interface RigGuide {
  id: string; title: string; type: string; targets: string; where: string;
  parts: Part[];
  specs: [string, string][];
  how: string[]; tip: string;
}

export const RIG_GUIDE: RigGuide[] = [
  {
    id: 'float_bando', title: '구멍찌 반유동 채비', type: '찌낚시', targets: '감성돔 · 벵에돔 · 망상어 · 숭어', where: '갯바위 · 방파제',
    parts: [['line', '원줄 2.5~3호'], ['knot', '찌멈춤 매듭 (수심 맞춤)'], ['bead', '구슬'], ['float', '구멍찌 1~2호'], ['cushion', '고무쿠션'], ['sinkerFloat', '수중찌 (찌와 같은 호수)'], ['cushion', '고무쿠션'], ['swivel', '도래'], ['leader', '목줄 1.5호 · 3~4m'], ['split', '좁쌀봉돌 (필요할 때)'], ['hook', '감성돔 바늘 1~3호 + 크릴']],
    specs: [['원줄', '나일론 2.5~3호'], ['목줄', '카본 1.5~2호'], ['찌', '구멍찌 1~2호 + 같은 호수 수중찌'], ['바늘', '감성돔 1~3호'], ['미끼', '크릴 (밑밥은 크릴+집어제)']],
    how: ['찌멈춤 매듭으로 미끼가 바닥 근처까지 가도록 수심을 맞춰요.', '밑밥을 먼저 뿌리고, 같은 곳에 채비를 던져 조류에 함께 흘려요.', '찌가 스르륵 잠기면 여유줄을 감고 챔질해요.'],
    tip: '원줄 3호·목줄 1.5호가 오래된 감성돔 공식이고, 요즘은 원줄을 2.5호로 가볍게 쓰는 사람도 많아요.',
  },
  {
    id: 'float_stick', title: '막대찌 채비', type: '찌낚시', targets: '감성돔 · 전갱이 · 학꽁치', where: '방파제',
    parts: [['line', '원줄 2~3호'], ['knot', '찌멈춤 매듭'], ['bead', '구슬'], ['stick', '막대찌 1호 전후 (유동찌고리)'], ['bead', '찌스토퍼'], ['sinkerFloat', '속공형 수중찌'], ['swivel', '도래'], ['leader', '목줄 1~2호 · 약 2m'], ['hook', '바늘 + 크릴']],
    specs: [['원줄', '나일론 2~3호'], ['목줄', '카본 1~2호, 약 2m로 짧게'], ['찌', '비자립 막대찌 1호 전후'], ['바늘', '감성돔 1~2호 / 전갱이는 작은 바늘'], ['미끼', '크릴']],
    how: ['방파제는 테트라포드 가장자리를 노려요.', '입질 예상 지점에 미끼를 바로 넣는다는 느낌으로 던져요.', '막대찌는 작은 입질도 잘 보여서 살짝 잠겨도 집중!'],
    tip: '목줄이 길면 노리는 곳에 미끼를 넣기 어렵고 밑걸림이 잦아서, 방파제에선 2m 정도로 짧게 쓰는 편이에요.',
  },
  {
    id: 'float_led', title: '전자찌 채비 (밤)', type: '찌낚시', targets: '볼락 · 감성돔 · 방파제 갈치', where: '밤 방파제 · 갯바위',
    parts: [['line', '원줄 2~3호'], ['knot', '찌멈춤 매듭'], ['bead', '구슬'], ['led', '전자찌 (빛나는 찌)'], ['cushion', '고무쿠션'], ['sinkerFloat', '수중찌 / 봉돌'], ['swivel', '도래'], ['leader', '목줄 1.5~2호'], ['hook', '바늘 + 크릴·청갯지렁이']],
    specs: [['원줄', '나일론 2~3호'], ['목줄', '카본 1.5~2호 (갈치는 더 굵게)'], ['찌', '전자 구멍찌 또는 전자 막대찌'], ['바늘', '볼락·감성돔 바늘'], ['미끼', '크릴, 청갯지렁이']],
    how: ['밤에는 찌 불빛으로 입질을 봐요.', '볼락은 가로등 불빛 경계, 얕은 수심부터 찾아요.', '불빛이 쏙 들어가면 챔질!'],
    tip: '밤엔 고기가 위로 떠오르는 경우가 많아서 낮보다 찌밑수심을 얕게 시작해 보세요.',
  },
  {
    id: 'downshot', title: '다운샷 채비', type: '바닥·루어', targets: '광어 · 우럭 · 노래미', where: '선상 · 방파제',
    parts: [['line', '원줄 PE 1~2호'], ['knot', 'FG/PR 매듭'], ['leader', '쇼크리더 카본 4~5호'], ['hook', '다운샷 바늘 + 웜'], ['leader', '아래 리더 30~50cm'], ['sinker', '다운샷 봉돌 (수심·조류 따라)']],
    specs: [['원줄', 'PE 1~2호'], ['리더', '카본 4~5호'], ['봉돌', '배에서 정한 호수 (보통 20~40호대)'], ['바늘', '광어용 와이드 바늘'], ['미끼', '섀드웜·그럽웜']],
    how: ['봉돌이 바닥에 닿으면 줄을 살짝 감아 팽팽하게.', '로드를 천천히 들었다 내리며(고패질) 웜을 띄워요.', '묵직하게 당기면 한 템포 기다렸다 챔질 (광어는 "광어 40").'],
    tip: '바늘을 여러 개 달고 가짓줄을 40cm 정도 덧달아 웜이 자연스럽게 움직이게 하는 변형도 많이 써요.',
  },
  {
    id: 'sabiki', title: '카드 채비 (사비키)', type: '바닥·외줄', targets: '고등어 · 전갱이 · 열기 · 볼락', where: '선상 · 방파제',
    parts: [['line', '원줄'], ['swivel', '도래'], ['branch', '가지바늘 (반짝이 스킨)'], ['branch', '가지바늘'], ['branch', '가지바늘'], ['branch', '가지바늘'], ['branch', '가지바늘'], ['branch', '가지바늘'], ['sinker', '봉돌']],
    specs: [['원줄', '나일론 3~5호 또는 PE'], ['채비', '카드채비 6~10단'], ['봉돌', '방파제는 가볍게, 선상 외줄은 무겁게 (배 기준)'], ['미끼', '없어도 됨 (스킨이 미끼 역할) · 크릴 달기도']],
    how: ['고기가 떠 있는 수심까지 내려요.', '천천히 들었다 놨다 하면 반짝이를 미끼로 착각해요.', '한 마리 물면 바로 올리지 말고 조금 기다리면 줄줄이!'],
    tip: '바늘이 많아 엉키기 쉬우니 사용 후엔 판에 감아 보관해요.',
  },
  {
    id: 'jjukku', title: '쭈꾸미 에기 채비 (2단)', type: '두족류', targets: '쭈꾸미 · 갑오징어', where: '서해 선상 · 워킹',
    parts: [['line', '원줄 PE 0.8~1호'], ['knot', 'FG 매듭'], ['leader', '쇼크리더 카본 3~4호'], ['egi', '에기 1 (가지줄)'], ['egi', '에기 2 (가지줄)'], ['sinker', '봉돌 (배에서 통일하는 경우 많음)']],
    specs: [['원줄', 'PE 0.8~1호'], ['리더', '카본 3~4호'], ['에기', '쭈꾸미·갑오징어용 2~2.5호'], ['봉돌', '선상은 배에서 정한 호수, 워킹은 가볍게']],
    how: ['봉돌을 바닥에 닿게 두고 로드를 톡톡 흔들어요.', '에기가 바닥 위에서 살랑살랑 움직이게!', '묵직해지면 천천히 들어 무게를 확인하고 감아요.'],
    tip: '선상에선 옆 사람과 줄이 엉키지 않게 배가 봉돌 무게를 정해 주는 경우가 많아요.',
  },
  {
    id: 'pyeondae', title: '편대 생미끼 채비', type: '바닥·외줄', targets: '우럭 · 광어 · 노래미', where: '서해 선상',
    parts: [['line', '원줄'], ['swivel', '도래'], ['arm', '편대 (철사 양팔)'], ['leader', '양쪽 목줄 1~1.5m'], ['hook', '우럭 바늘 + 오징어살·미꾸라지'], ['sinker', '편대 아래 봉돌']],
    specs: [['원줄', 'PE 또는 나일론 (배 기준)'], ['편대', '스테인리스 편대'], ['목줄', '카본 5~8호, 1~1.5m'], ['미끼', '오징어살, 미꾸라지, 생새우'], ['봉돌', '배에서 정한 호수']],
    how: ['봉돌이 바닥에 닿으면 1~2바퀴 감아 띄워요.', '암초에 걸리지 않게 바닥을 계속 확인 (고패질).', '툭툭 하다 끌고 가면 챔질!'],
    tip: '양쪽 팔에 바늘이 하나씩이라 엉킴이 적고, 미끼가 바닥 위에서 자연스럽게 흔들려요.',
  },
  {
    id: 'lightjig', title: '볼락 지그헤드', type: '라이트 루어', targets: '볼락 · 전갱이', where: '방파제 · 갯바위 (밤)',
    parts: [['line', '원줄 PE 0.3~0.4호'], ['knot', '매듭'], ['leader', '리더 카본 3~4lb'], ['head', '지그헤드 0.5~2g'], ['plug', '웜 1.5~2인치']],
    specs: [['원줄', 'PE 0.3~0.4호 또는 카본 2~3lb'], ['리더', '카본 3~4lb'], ['지그헤드', '0.5~2g'], ['웜', '1.5~2인치']],
    how: ['던진 뒤 숫자를 세며 가라앉혀 수심층을 찾아요.', '아주 천천히 감거나 살짝 들었다 놓아요.', '"톡" 하는 작은 입질에도 가볍게 챔질.'],
    tip: '밤 가로등 불빛 경계가 볼락 명당이에요.',
  },
  {
    id: 'drift', title: '선상 흘림 채비', type: '찌낚시·흘림', targets: '감성돔 · 참돔 · 벵에돔', where: '선상',
    parts: [['line', '원줄 3호 안팎'], ['swivel', '도래'], ['split', '좁쌀봉돌 B~3B'], ['leader', '목줄 2~3호 · 길게'], ['hook', '바늘 + 크릴']],
    specs: [['원줄', '나일론 3호 안팎'], ['목줄', '카본 2~3호, 길게'], ['봉돌', '좁쌀봉돌 (가볍게)'], ['미끼', '크릴 (밑밥과 함께)']],
    how: ['밑밥을 뿌리고 같은 조류에 미끼를 천천히 흘려요.', '줄을 조금씩 풀어 미끼가 밑밥과 같이 내려가게.', '줄이 갑자기 빨려 나가면 챔질!'],
    tip: '봉돌을 가볍게 할수록 미끼가 자연스럽지만, 바닥까지 가는 시간은 길어져요.',
  },
  {
    id: 'tairaba', title: '타이라바', type: '선상 루어', targets: '참돔 · 쏨뱅이 · 광어', where: '남해 선상',
    parts: [['line', '원줄 PE 0.8~1.5호'], ['knot', 'FG 매듭'], ['leader', '리더 카본 4~5호 (16~20LB)'], ['head', '타이라바 헤드 (수심·조류 따라)'], ['plug', '스커트·넥타이'], ['hook', '바늘 2개']],
    specs: [['원줄', 'PE 0.8~1.5호'], ['리더', '카본 4~5호 (16~20LB)'], ['헤드', '수심·조류에 맞춰 (얕은 곳 60g대 ~ 깊은 곳 120~150g)'], ['바늘', '타이라바 전용 2개']],
    how: ['바닥을 찍으면 바로 감기 시작 (밑걸림 방지).', '같은 속도로 일정하게 감는 게 핵심이에요.', '톡톡 입질이 와도 속도를 바꾸지 말고 감다가, 무게가 실리면 챔질.'],
    tip: '배가 조류에 밀리는 "도테라" 방식에선 무거운 헤드를 쓰기도 해요.',
  },
  {
    id: 'galchi', title: '갈치 기둥줄 채비', type: '선상 외줄', targets: '갈치', where: '밤 선상 (내만 · 먼바다)',
    parts: [['line', '원줄 (전동릴)'], ['swivel', '도래'], ['branch', '갈치 바늘 + 꽁치살'], ['chem', '케미·수중등'], ['branch', '갈치 바늘'], ['branch', '갈치 바늘'], ['swivel', '도래'], ['sinker', '봉돌 (내만은 가볍게, 먼바다는 무겁게)']],
    specs: [['기둥줄', '굵은 경심줄 (심해용은 50호급)'], ['단수', '내만 3단 ~ 먼바다 10~15단'], ['미끼', '꽁치살, 고등어살'], ['봉돌', '배에서 정한 호수 (먼바다는 매우 무거움)'], ['장비', '전동릴이 편해요']],
    how: ['선장님이 알려 주는 수심층(예: 40~60m)에 맞춰요.', '바닥까지 내리지 말고 중층에서 살살 들었다 놓아요.', '톡톡 건드려도 바로 챔질하지 말고, 천천히 감아 올려 완전히 물게!'],
    tip: '한 마리 걸린 뒤 조금 더 기다리면 줄줄이 올라와요. 갈치 이빨에 손 조심!',
  },
  {
    id: 'ikametal', title: '이카메탈 · 오모리그', type: '두족류', targets: '한치 · 무늬오징어 · 갑오징어', where: '여름 밤 선상',
    parts: [['line', '원줄 PE 0.6~0.8호'], ['knot', 'FG 매듭'], ['leader', '리더 카본 3~4호'], ['egi', '드로퍼 (에기·스테)'], ['metal', '이카메탈 (맨 아래)']],
    specs: [['원줄', 'PE 0.6~0.8호'], ['리더', '카본 3~4호'], ['드로퍼', '작은 에기 또는 스테 1~2개'], ['메탈', '이카메탈 (수심·조류 따라)']],
    how: ['집어등 아래 오징어가 있는 수심을 찾아요.', '살짝 저킹한 뒤 멈춤! 멈출 때 오징어가 덮쳐요.', '무게가 느껴지면 일정하게 감아요 (바늘에 미늘이 없어요).'],
    tip: '오징어 바늘엔 미늘이 없어서 감다가 줄이 느슨해지면 빠져요.',
  },
  {
    id: 'jig', title: '메탈지그 지깅', type: '선상 루어', targets: '방어 · 부시리 · 삼치 · 대구', where: '선상 · 갯바위(쇼어지깅)',
    parts: [['line', '원줄 PE 1.5~3호'], ['knot', 'FG 매듭'], ['leader', '리더 6~12호'], ['snap', '솔리드링·스플릿링'], ['hook', '어시스트 훅'], ['jig', '메탈지그 (수심 따라)']],
    specs: [['원줄', 'PE 1.5~3호'], ['리더', '카본·나일론 6~12호'], ['지그', '수심에 맞춰 (깊을수록 무겁게)'], ['바늘', '어시스트 훅']],
    how: ['바닥까지 내린 뒤 빠르게 들어 올리며 감아요 (저킹).', '지그가 다친 물고기처럼 팔랑이게!', '"쿵" 하고 멈추면 강하게 챔질.'],
    tip: '첫 질주가 강하니 드랙을 미리 맞춰 두세요.',
  },
  {
    id: 'minnow', title: '미노우 · 펜슬 캐스팅', type: '루어', targets: '농어 · 삼치 · 부시리', where: '갯바위 · 방파제 · 선상',
    parts: [['line', '원줄 PE 1~1.5호'], ['knot', 'FG 매듭'], ['leader', '리더 카본 4~6호'], ['snap', '스냅'], ['plug', '미노우·펜슬베이트']],
    specs: [['원줄', 'PE 1~1.5호'], ['리더', '카본 4~6호'], ['루어', '미노우 9~14cm, 펜슬베이트'], ['바늘', '트레블 훅']],
    how: ['멀리 던져 수면 근처를 감아 와요.', '살짝살짝 로드를 튕겨(트위칭) 도망치는 작은 고기처럼!', '수면이 "펑" 터지면 바로 챔질 말고 무게 실릴 때까지.'],
    tip: '물이 뒤집히는 여울·포말 지대가 농어 명당이에요.',
  },
  {
    id: 'octo', title: '문어 에기 채비', type: '두족류', targets: '문어', where: '선상 · 방파제',
    parts: [['line', '원줄 PE 2~4호'], ['knot', '매듭'], ['leader', '리더 카본 8~12호'], ['egi', '문어 에기 1~2개'], ['sinker', '봉돌']],
    specs: [['원줄', 'PE 2~4호'], ['리더', '카본 8~12호'], ['에기', '문어 전용 (큰 갈고리 바늘)'], ['봉돌', '수심·조류 따라 (배 기준)']],
    how: ['봉돌을 바닥에 두고 에기를 끌듯이 살살.', '묵직하게 "붙는" 느낌이 오면 잠깐 기다려요.', '바닥에서 떼어내듯 강하게 챔질하고 쉬지 말고 감기!'],
    tip: '문어는 바위에 달라붙으면 잘 안 떨어지니, 걸리면 바로 띄우는 게 중요해요.',
  },
  {
    id: 'bottom', title: '원투 · 바닥 채비', type: '원투', targets: '도다리 · 광어 · 우럭 · 붕장어 · 보리멸 · 노래미', where: '방파제 · 해변',
    parts: [['line', '원줄 5호'], ['sinker', '봉돌 16~25호'], ['cushion', '쿠션고무'], ['swivel', '도래 (핀도래)'], ['leader', '목줄'], ['hook', '바늘 + 청갯지렁이']],
    specs: [['원줄', '나일론 5호'], ['봉돌', '16~25호'], ['목줄', '목줄 + 바늘 (2~3개짜리 기성 채비도 많음)'], ['미끼', '청갯지렁이, 오징어살']],
    how: ['멀리 던진 뒤 줄을 팽팽하게 하고 기다려요.', '초릿대(낚싯대 끝)가 톡톡 떨리면 입질!', '딸랑이(방울)를 달아 두면 소리로도 알 수 있어요.'],
    tip: '가족과 함께 하기 좋은 입문 채비예요.',
  },
  {
    id: 'bigbait', title: '대물 외줄 채비', type: '선상 외줄', targets: '아귀 · 대구 · 대형 우럭', where: '먼바다 선상',
    parts: [['line', '원줄 PE (전동릴)'], ['swivel', '도래'], ['branch', '굵은 가지줄 + 대형 바늘'], ['branch', '굵은 가지줄 + 대형 바늘'], ['sinker', '무거운 봉돌']],
    specs: [['원줄', 'PE 굵게 (전동릴)'], ['가지줄', '굵은 카본 (이빨·암초 대비)'], ['바늘', '대형 바늘'], ['미끼', '고등어살, 오징어 통미끼'], ['봉돌', '배에서 정한 호수 (깊어서 무거움)']],
    how: ['바닥까지 내린 뒤 1~2m 띄워요.', '큰 고기는 천천히 묵직하게 물어요.', '무게가 확실히 실리면 챔질 후 전동릴로 올려요.'],
    tip: '깊은 바다 고기는 올라오면서 부레가 부풀어요. 수면 근처에서 뜰채를 준비하세요.',
  },
];
export const RG: Record<string, RigGuide> = Object.fromEntries(RIG_GUIDE.map(r => [r.id, r]));

// 채비 그림 (세로) — 부품 목록을 위에서 아래로 그린다
export function rigSvg(g: RigGuide): string {
  const W = 330, cx = 92, step = 46; let y = 18; const out: string[] = [];
  const L = (t: string) => {
    const c = t.replace(/[<>&]/g, ''); const i = c.indexOf(' (');
    if (i < 0 && c.length <= 16) return `<text x="${cx + 58}" y="${y + 5}" font-size="13" fill="#e8eef5">${c}</text>`;
    const a = i > 0 ? c.slice(0, i) : c.slice(0, 16), b = i > 0 ? c.slice(i + 1) : c.slice(16);
    return `<text x="${cx + 58}" y="${y - 2}" font-size="13" fill="#e8eef5">${a}<tspan x="${cx + 58}" dy="16" font-size="11.5" fill="#9fb3c8">${b}</tspan></text>`;
  };
  const lead = (x: number) => `<line x1="${x}" y1="${y}" x2="${cx + 52}" y2="${y}" stroke="rgba(255,255,255,.18)" stroke-dasharray="2 3"/>`;
  const parts = g.parts; const lineCol = '#9fd4ff';
  out.push(`<line x1="${cx}" y1="6" x2="${cx}" y2="${18 + step * (parts.length - 1)}" stroke="${lineCol}" stroke-width="1.6"/>`);
  for (const [k, label] of parts) {
    let s = '';
    switch (k) {
      case 'line': s = `<circle cx="${cx}" cy="${y}" r="3" fill="${lineCol}"/>`; break;
      case 'knot': s = `<rect x="${cx - 6}" y="${y - 3}" width="12" height="6" rx="2" fill="#f4d35e"/>`; break;
      case 'bead': s = `<circle cx="${cx}" cy="${y}" r="5" fill="#f28482"/>`; break;
      case 'float': s = `<ellipse cx="${cx}" cy="${y}" rx="11" ry="17" fill="#ff7b39"/><rect x="${cx - 11}" y="${y - 17}" width="22" height="12" rx="6" fill="#ffd166"/>`; break;
      case 'stick': s = `<rect x="${cx - 4}" y="${y - 20}" width="8" height="40" rx="4" fill="#ff7b39"/><rect x="${cx - 4}" y="${y - 20}" width="8" height="10" rx="4" fill="#ffd166"/>`; break;
      case 'led': s = `<ellipse cx="${cx}" cy="${y}" rx="11" ry="17" fill="#2b3a4a" stroke="#7CFC9A" stroke-width="2"/><circle cx="${cx}" cy="${y - 10}" r="5" fill="#7CFC9A"/>`; break;
      case 'cushion': s = `<rect x="${cx - 5}" y="${y - 6}" width="10" height="12" rx="4" fill="#8ecae6"/>`; break;
      case 'sinkerFloat': s = `<path d="M${cx - 8} ${y - 10} L${cx + 8} ${y - 10} L${cx + 5} ${y + 10} L${cx - 5} ${y + 10} Z" fill="#adb5bd"/>`; break;
      case 'swivel': s = `<circle cx="${cx}" cy="${y - 5}" r="4" fill="none" stroke="#d9d9d9" stroke-width="2"/><rect x="${cx - 2.5}" y="${y - 2}" width="5" height="6" fill="#d9d9d9"/><circle cx="${cx}" cy="${y + 7}" r="4" fill="none" stroke="#d9d9d9" stroke-width="2"/>`; break;
      case 'leader': s = `<line x1="${cx}" y1="${y - 20}" x2="${cx}" y2="${y + 20}" stroke="#c8ff3a" stroke-width="1.6"/>`; break;
      case 'hook': s = `<path d="M${cx} ${y - 10} L${cx} ${y + 6} Q${cx} ${y + 14} ${cx - 8} ${y + 12} Q${cx - 13} ${y + 8} ${cx - 10} ${y + 2}" fill="none" stroke="#e5e5e5" stroke-width="2.2"/><circle cx="${cx + 7}" cy="${y + 4}" r="5" fill="#e07a5f" opacity=".85"/>`; break;
      case 'split': s = `<circle cx="${cx}" cy="${y}" r="4.5" fill="#6c757d"/>`; break;
      case 'branch': s = `<line x1="${cx}" y1="${y}" x2="${cx - 30}" y2="${y + 8}" stroke="#c8ff3a" stroke-width="1.4"/><path d="M${cx - 30} ${y + 8} L${cx - 30} ${y + 16} Q${cx - 30} ${y + 22} ${cx - 37} ${y + 20}" fill="none" stroke="#e5e5e5" stroke-width="2"/><rect x="${cx - 34}" y="${y + 3}" width="8" height="5" fill="#ffd6e0" opacity=".9"/>`; break;
      case 'sinker': s = `<path d="M${cx} ${y - 12} Q${cx + 11} ${y + 2} ${cx + 8} ${y + 10} Q${cx} ${y + 16} ${cx - 8} ${y + 10} Q${cx - 11} ${y + 2} ${cx} ${y - 12} Z" fill="#7a7f87" stroke="#adb5bd"/>`; break;
      case 'egi': s = `<line x1="${cx}" y1="${y}" x2="${cx - 22}" y2="${y + 4}" stroke="#c8ff3a" stroke-width="1.4"/><path d="M${cx - 22} ${y - 2} L${cx - 50} ${y + 2} L${cx - 22} ${y + 10} Z" fill="#ff8fab"/><circle cx="${cx - 28}" cy="${y + 3}" r="2" fill="#222"/>`; break;
      case 'jig': s = `<path d="M${cx} ${y - 16} Q${cx + 9} ${y} ${cx} ${y + 18} Q${cx - 9} ${y} ${cx} ${y - 16} Z" fill="#b8c4d0" stroke="#7aa2c8"/>`; break;
      case 'metal': s = `<rect x="${cx - 5}" y="${y - 14}" width="10" height="28" rx="5" fill="#ffd166"/><path d="M${cx - 7} ${y + 14} l14 0" stroke="#e5e5e5" stroke-width="2"/>`; break;
      case 'head': s = `<circle cx="${cx}" cy="${y}" r="9" fill="#e63946"/><circle cx="${cx + 3}" cy="${y - 2}" r="2" fill="#fff"/>`; break;
      case 'arm': s = `<path d="M${cx - 34} ${y + 6} Q${cx} ${y - 10} ${cx + 34} ${y + 6}" fill="none" stroke="#d9d9d9" stroke-width="2.2"/>`; break;
      case 'chem': s = `<rect x="${cx + 6}" y="${y - 8}" width="5" height="16" rx="2" fill="#7CFC9A"/>`; break;
      case 'snap': s = `<ellipse cx="${cx}" cy="${y}" rx="4" ry="7" fill="none" stroke="#d9d9d9" stroke-width="2"/>`; break;
      case 'plug': s = `<path d="M${cx - 6} ${y - 6} Q${cx + 16} ${y - 8} ${cx + 22} ${y} Q${cx + 16} ${y + 8} ${cx - 6} ${y + 6} Z" fill="#90e0ef"/>`; break;
    }
    out.push(s + lead(cx + 14) + L(label)); y += step;
  }
  const H = y - step + 30;
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:420px;display:block;margin:0 auto" xmlns="http://www.w3.org/2000/svg" font-family="Apple SD Gothic Neo, Noto Sans KR, sans-serif">${out.join('')}</svg>`;
}
