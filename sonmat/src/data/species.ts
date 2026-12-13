// 어종 데이터 — 한국 연근해 선상낚시 대상어
export type BodyType = 'fusiform' | 'deep' | 'rock' | 'flat' | 'ribbon' | 'eel' | 'angler' | 'octopus' | 'squid' | 'cuttle' | 'crab';
export type BiteStyle = 'tap' | 'flounder' | 'weight' | 'squid' | 'ribbon' | 'tairaba' | 'strike' | 'cautious' | 'eel' | 'heavy' | 'sabiki';
export type Zone = 'bottom' | 'mid' | 'surface';

export interface Fight {
  power: number;      // kgf per kg^0.8 — 힘
  stamina: number;    // 초 — 지구력
  speed: number;      // m/s 최대 유영 속도
  run: number;        // 차고 나가기 빈도 0..1
  dive: number;       // 바닥/암초로 처박기 0..1
  shake: number;      // 바늘털이(머리 흔들기) 0..1
  jump: number;       // 수면 점프 0..1
  spin: number;       // 몸 비틀기(붕장어) 0..1
  cling: number;      // 바닥에 달라붙기(문어) 0..1
  barbless: boolean;  // 미늘 없는 에기 — 줄이 늘어지면 빠짐
  teeth: number;      // 이빨로 목줄 끊기 0..1
  ink: boolean;       // 먹물
}

export interface Species {
  id: string; name: string; alias: string; sci: string;
  desc: string; tip: string;
  body: BodyType; pattern: number;
  col: [string, string, string, string]; // 등, 옆, 배, 무늬/지느러미
  metal: number; rough: number;
  len: [number, number, number]; // 최소, 최대, 흔한 크기 (cm)
  a: number; b: number;          // 무게 g = a·L^b
  lenLabel: string;              // 전장, 외투장, 갑폭
  legal?: number; legalNote?: string;
  months: number[];              // 1~12월 출현 가중치
  closed?: [number, number, number, number][]; // 금어기 [월,일,월,일]
  temp: [number, number, number];// 최저, 최고, 적정 수온
  depth: [number, number];       // 서식 수심
  zone: Zone; rocky: number;     // 암초 선호(0 모래·뻘 ~ 1 암초)
  time: [number, number, number, number]; // 새벽, 낮, 해질녘, 밤
  murky: number;                 // 탁도 선호(+ 탁한물, - 맑은물)
  rigs: Record<string, number>;
  baits: Record<string, number>;
  bite: BiteStyle; window: number; // 챔질 허용 시간(초)
  fight: Fight;
  value: number;                 // 보상 원/kg
  xp: number; rarity: number;    // 1 흔함 ~ 4 희귀
  multi?: number;                // 다수확 채비에 여러 마리
  sound: string;
}

const F = (p: Partial<Fight>): Fight => ({ power: 1, stamina: 20, speed: 2, run: 0.3, dive: 0, shake: 0.2, jump: 0, spin: 0, cling: 0, barbless: false, teeth: 0, ink: false, ...p });

export const SPECIES: Species[] = [
  {
    id: 'galchi', name: '갈치', alias: '은빛 칼', sci: 'Trichiurus lepturus',
    desc: '은백색 칼날처럼 긴 몸. 밤이면 집어등 불빛 아래 중층으로 떠올라 먹이를 노린다. 손가락 폭(지)으로 크기를 잰다.',
    tip: '밤에 집어등을 켜고 선장님이 알려준 수심층에 맞추세요. 톡톡 건드리면 바로 챔질하지 말고 살살 감아 올려 완전히 물게 하세요. 한 마리 걸린 뒤 조금 더 기다리면 줄줄이 올라옵니다.',
    body: 'ribbon', pattern: 0, col: ['#c9d2db', '#e6ebf0', '#f4f6f8', '#e8dc9a'], metal: 0.95, rough: 0.18,
    len: [55, 135, 88], a: 0.0008, b: 3.0, lenLabel: '전장', legal: 18, legalNote: '항문장 18cm 이하',
    months: [.15, .05, .05, .1, .2, .4, .6, .9, 1, 1, .9, .55], closed: [[7, 1, 7, 31]],
    temp: [13, 27, 20], depth: [25, 110], zone: 'mid', rocky: .2, time: [.35, .05, .6, 1], murky: 0,
    rigs: { galchi: 1, sabiki: .25, jig: .45, ikametal: .15 }, baits: { kkongchi: 1, squidstrip: .75, mackstrip: .8, jigblue: .7, jigglow: .9, krill: .2 },
    bite: 'ribbon', window: 1.4, multi: 3,
    fight: F({ power: 2.2, stamina: 9, speed: 2.2, run: .25, shake: .55, teeth: .6 }),
    value: 22000, xp: 18, rarity: 2, sound: 'flutter'
  },
  {
    id: 'bollak', name: '볼락', alias: '눈볼대', sci: 'Sebastes inermis',
    desc: '큰 눈을 가진 작은 암초 고기. 겨울~봄 밤, 갯바위와 수중여 주변에 무리 지어 떠 있다. 작지만 앙탈이 매섭다.',
    tip: '가벼운 로드와 작은 미끼가 핵심입니다. 입질이 아주 예민하니 초릿대 끝을 보세요. 툭툭 후 끌고 들어갈 때 가볍게 챔질!',
    body: 'rock', pattern: 4, col: ['#5a4840', '#9c7b68', '#e2d2c2', '#3a2c26'], metal: .2, rough: .45,
    len: [12, 32, 20], a: 0.017, b: 3.05, lenLabel: '전장', legal: 15,
    months: [.9, 1, 1, 1, .7, .4, .2, .2, .3, .5, .8, .9],
    temp: [8, 20, 14], depth: [3, 35], zone: 'mid', rocky: .95, time: [.8, .15, .8, 1], murky: -.2,
    rigs: { lightjig: 1, drift: .75, sabiki: .5, downshot: .35 }, baits: { worm: 1, krill: .9, grub: .9, shadworm: .8 },
    bite: 'tap', window: .8,
    fight: F({ power: 3.2, stamina: 5, speed: 1.8, run: .4, dive: .7, shake: .4 }),
    value: 30000, xp: 8, rarity: 1, sound: 'tick'
  },
  {
    id: 'ureok', name: '우럭', alias: '조피볼락', sci: 'Sebastes schlegelii',
    desc: '서해 선상낚시의 대표 손님. 어초와 암반 바닥에 붙어 산다. 걸리면 바위 틈으로 파고들려는 첫 저항이 강하다.',
    tip: '봉돌이 바닥에 닿으면 1m 정도 띄우고 고패질로 바닥을 확인하세요. 입질 뒤 처박기 전에 빠르게 띄워야 바위에 걸리지 않습니다.',
    body: 'rock', pattern: 1, col: ['#33312e', '#655d54', '#cdc4b5', '#1c1a18'], metal: .1, rough: .55,
    len: [20, 62, 34], a: 0.0135, b: 3.1, lenLabel: '전장', legal: 23,
    months: [.6, .5, .6, .8, 1, 1, .9, .8, .9, 1, 1, .8],
    temp: [7, 23, 15], depth: [10, 80], zone: 'bottom', rocky: .95, time: [.9, 1, .9, .55], murky: .2,
    rigs: { downshot: .9, pyeondae: 1, tairaba: .55, bigbait: .7, lightjig: .35, jig: .3 }, baits: { loach: 1, squidstrip: .9, worm: .7, grub: .75, shadworm: .7, tairaba80: .8, tairaba120: .8, mackstrip: .6 },
    bite: 'tap', window: 1.0,
    fight: F({ power: 2.6, stamina: 8, speed: 1.6, run: .3, dive: 1, shake: .35 }),
    value: 24000, xp: 10, rarity: 1, sound: 'thud'
  },
  {
    id: 'jjukkumi', name: '쭈꾸미', alias: '주꾸미', sci: 'Amphioctopus fangsiao',
    desc: '눈 옆 금빛 고리 무늬가 특징인 작은 문어. 봄과 가을, 서해 모래·뻘 바닥에서 애기를 덮친다.',
    tip: '봉돌을 바닥에 붙이고 살짝 들었다 놓기를 반복하세요. 입질은 툭이 아니라 "묵직함"입니다. 들어 올릴 때 무게가 느껴지면 강하게 챔질하고 멈추지 말고 감으세요.',
    body: 'octopus', pattern: 1, col: ['#7c5a45', '#a07a5c', '#d8c2a8', '#e9c35a'], metal: .1, rough: .5,
    len: [10, 32, 18], a: 0.02, b: 2.9, lenLabel: '전장',
    months: [.1, .2, .8, .9, .5, 0, 0, 0, 1, 1, .7, .3], closed: [[5, 11, 8, 31]],
    temp: [10, 25, 18], depth: [4, 30], zone: 'bottom', rocky: .2, time: [.8, 1, .8, .25], murky: .4,
    rigs: { jjukku: 1, octo: .3 }, baits: { egiglow: 1, egired: .85, egicuttle: .5 },
    bite: 'weight', window: 2.2,
    fight: F({ power: 1.2, stamina: 4, speed: .6, run: .05, shake: 0, cling: .5, barbless: true, ink: true }),
    value: 35000, xp: 6, rarity: 1, sound: 'squish', multi: 2
  },
  {
    id: 'gapo', name: '갑오징어', alias: '참갑오징어', sci: 'Sepia esculenta',
    desc: '몸속에 단단한 갑(뼈)을 지닌 오징어. 등에 얼룩말 무늬가 흐른다. 랜딩 순간 먹물을 뿜으니 조심!',
    tip: '쭈꾸미와 같은 채비로 잡지만 더 묵직하고, 끌려오며 "쭉쭉" 물을 뿜는 저항이 있습니다. 줄을 늘어뜨리면 빠지니 일정하게 감으세요.',
    body: 'cuttle', pattern: 8, col: ['#5e4638', '#8a6b58', '#e5d6c6', '#f1e9de'], metal: .05, rough: .5,
    len: [12, 36, 20], a: 0.15, b: 2.7, lenLabel: '외투장',
    months: [.1, .1, .3, .9, 1, .5, .2, .3, .8, 1, .7, .2],
    temp: [11, 24, 17], depth: [6, 40], zone: 'bottom', rocky: .35, time: [.8, 1, .8, .3], murky: .2,
    rigs: { jjukku: .9, ikametal: .3 }, baits: { egicuttle: 1, egiglow: .8, egired: .85 },
    bite: 'weight', window: 2.0,
    fight: F({ power: 1.8, stamina: 6, speed: .9, run: .2, shake: .1, barbless: true, ink: true }),
    value: 40000, xp: 10, rarity: 2, sound: 'squish'
  },
  {
    id: 'ojing', name: '오징어', alias: '살오징어', sci: 'Todarodes pacificus',
    desc: '동해 밤바다의 주인공. 집어등 불빛에 모여든 무리가 중층을 빠르게 누빈다.',
    tip: '중층에서 짧게 저킹한 뒤 멈추세요. 멈춘 순간 초릿대가 멈칫하거나 가벼워지면 챔질! 미늘이 없으니 끝까지 일정하게 감아야 합니다.',
    body: 'squid', pattern: 9, col: ['#9a4a36', '#c0705a', '#efd9d0', '#5a1f18'], metal: .1, rough: .35,
    len: [16, 36, 24], a: 0.06, b: 2.65, lenLabel: '외투장', legal: 15, legalNote: '외투장 15cm 이하',
    months: [.3, .2, .2, .3, .4, .7, .9, 1, 1, 1, .8, .5],
    temp: [10, 24, 16], depth: [15, 90], zone: 'mid', rocky: .3, time: [.2, .02, .5, 1], murky: -.3,
    rigs: { ikametal: 1, sabiki: .1 }, baits: { ikared: 1, omoglow: .95 },
    bite: 'squid', window: 1.2,
    fight: F({ power: 1.9, stamina: 5, speed: 2.4, run: .5, shake: .2, barbless: true, ink: true }),
    value: 28000, xp: 9, rarity: 1, sound: 'squish', multi: 2
  },
  {
    id: 'hanchi', name: '한치', alias: '창오징어', sci: 'Uroteuthis edulis',
    desc: '다리가 한 치(약 3cm)밖에 안 된다는 이름의 여름 오징어. 투명한 분홍빛 몸이 집어등에 비친다.',
    tip: '여름 밤 오모리그나 이카메탈로 중층을 노립니다. 입질은 예민하게 "툭" 멈추는 느낌. 챔질 후 천천히, 일정하게.',
    body: 'squid', pattern: 9, col: ['#d79a92', '#ecc0b8', '#f7e6e2', '#b45a50'], metal: .1, rough: .3,
    len: [12, 38, 22], a: 0.05, b: 2.65, lenLabel: '외투장',
    months: [0, 0, 0, .1, .4, .8, 1, 1, .7, .3, .1, 0],
    temp: [16, 28, 22], depth: [10, 60], zone: 'mid', rocky: .2, time: [.2, .02, .5, 1], murky: -.3,
    rigs: { ikametal: 1 }, baits: { omoglow: 1, ikared: .85 },
    bite: 'squid', window: 1.0,
    fight: F({ power: 1.6, stamina: 4, speed: 2.2, run: .5, shake: .2, barbless: true, ink: true }),
    value: 42000, xp: 11, rarity: 2, sound: 'squish'
  },
  {
    id: 'chamdom', name: '참돔', alias: '바다의 여왕', sci: 'Pagrus major',
    desc: '분홍빛 몸에 푸른 점이 반짝이는 바다의 여왕. 수심 깊은 여밭에서 타이라바를 쫓는다. 세 번 꾹꾹 처박는 손맛이 일품.',
    tip: '타이라바는 바닥을 찍고 일정한 속도로 감아 올리는 게 전부입니다. 톡톡 입질이 와도 절대 챔질하지 말고 그대로 감으세요. 꾹 박히면 저절로 걸립니다.',
    body: 'deep', pattern: 2, col: ['#d9606c', '#ec8c92', '#f7e0e0', '#5fd0ff'], metal: .35, rough: .3,
    len: [25, 92, 45], a: 0.02, b: 2.98, lenLabel: '전장', legal: 24,
    months: [.3, .2, .4, .8, 1, .9, .7, .7, .8, 1, .8, .5],
    temp: [12, 26, 19], depth: [20, 110], zone: 'bottom', rocky: .6, time: [1, .8, .9, .3], murky: -.2,
    rigs: { tairaba: 1, drift: .55, jig: .25, pyeondae: .3 }, baits: { tairaba80: 1, tairaba120: .95, krill: .7, shrimp: .6, jigglow: .4 },
    bite: 'tairaba', window: 1.6,
    fight: F({ power: 3.0, stamina: 16, speed: 2.6, run: .55, dive: .6, shake: .6 }),
    value: 38000, xp: 22, rarity: 3, sound: 'thud'
  },
  {
    id: 'gamseong', name: '감성돔', alias: '감생이', sci: 'Acanthopagrus schlegelii',
    desc: '은회색 갑옷에 검은 지느러미. 낚시꾼이 평생 쫓는 고기라 불릴 만큼 예민하고 영리하다.',
    tip: '입질이 아주 약하게 시작됩니다. 툭… 툭… 하다가 천천히 끌고 들어가는 순간이 챔질 타이밍. 서두르면 놓칩니다.',
    body: 'deep', pattern: 4, col: ['#3f4852', '#848e98', '#e4e8ec', '#141618'], metal: .55, rough: .3,
    len: [20, 62, 33], a: 0.022, b: 2.98, lenLabel: '전장', legal: 25,
    months: [1, .9, .7, .6, .5, .4, .4, .5, .6, .8, 1, 1], closed: [[5, 1, 5, 31]],
    temp: [9, 24, 15], depth: [4, 35], zone: 'bottom', rocky: .8, time: [1, .7, .9, .4], murky: .3,
    rigs: { drift: 1, pyeondae: .5, downshot: .25, lightjig: .2 }, baits: { krill: 1, shrimp: .95, worm: .5 },
    bite: 'cautious', window: .9,
    fight: F({ power: 3.4, stamina: 12, speed: 2.2, run: .45, dive: .85, shake: .5 }),
    value: 50000, xp: 26, rarity: 3, sound: 'thud'
  },
  {
    id: 'bengeo', name: '벵에돔', alias: '흑벵에', sci: 'Girella punctata',
    desc: '검푸른 몸에 눈만 반짝이는 갯바위의 터줏대감. 밑밥에 몰려 떠오르지만 눈치가 빨라 찌를 조금만 이상하게 흘려도 뱉어 버린다.',
    tip: '밑밥을 자주 뿌려 고기를 띄우고, 찌를 밑밥 띠와 같이 흘리세요. 걸리면 바로 바위 틈으로 파고드니 처음 몇 초가 승부입니다.',
    body: 'deep', pattern: 1, col: ['#16222b', '#33444f', '#5f6e78', '#0b1116'], metal: .35, rough: .35,
    len: [18, 50, 28], a: 0.025, b: 2.95, lenLabel: '전장',
    months: [.4, .4, .5, .7, .9, 1, 1, 1, 1, .9, .7, .5],
    temp: [14, 27, 20], depth: [1, 20], zone: 'mid', rocky: .95, time: [1, .9, .8, .2], murky: -.3,
    rigs: { float_bando: 1.1, float_stick: .7, float_led: .3, drift: .3 }, baits: { krill: 1, shrimp: .6 },
    bite: 'cautious', window: .8,
    fight: F({ power: 3.0, stamina: 10, speed: 2.6, run: .5, dive: .9, shake: .3 }),
    value: 45000, xp: 28, rarity: 3, sound: 'thud'
  },
  {
    id: 'doldom', name: '돌돔', alias: '갯바위의 제왕', sci: 'Oplegnathus fasciatus',
    desc: '은회색 몸에 굵은 검은 줄무늬 일곱 개. 새부리 같은 이빨로 성게·소라를 깨 먹는 힘센 고기라, 갯바위 꾼들이 "제왕"이라 부른다.',
    tip: '바닥 가까이 미끼를 두고 기다리세요. 툭툭 건드리다 한 번에 쭉 가져갈 때 챔질! 걸리면 엄청난 힘으로 바위로 처박습니다.',
    body: 'deep', pattern: 11, col: ['#2b2e2f', '#c4c6bf', '#e6e6de', '#141516'], metal: .3, rough: .4,
    len: [20, 65, 35], a: 0.028, b: 2.95, lenLabel: '전장',
    months: [.3, .3, .4, .6, .9, 1, 1, 1, 1, .8, .5, .3],
    temp: [15, 28, 22], depth: [3, 30], zone: 'bottom', rocky: 1, time: [.9, 1, .8, .3], murky: -.2,
    rigs: { drift: .6, pyeondae: .5, bottom: .5, float_bando: .45 }, baits: { shrimp: 1, worm: .7, krill: .5 },
    bite: 'weight', window: 1,
    fight: F({ power: 4.2, stamina: 14, speed: 2.4, run: .5, dive: 1, shake: .4 }),
    value: 80000, xp: 40, rarity: 4, sound: 'thud'
  },
  {
    id: 'nongeo', name: '농어', alias: '농에', sci: 'Lateolabrax japonicus',
    desc: '여름 갯바위 포말 속의 사냥꾼. 걸리면 수면 위로 솟구쳐 머리를 흔드는 "바늘털이"로 유명하다.',
    tip: '여밭이나 물살이 부딪히는 곳으로 미노우를 캐스팅해 감아 오세요. 점프할 때는 로드를 낮춰 줄을 늦추지 말아야 바늘이 빠지지 않습니다.',
    body: 'fusiform', pattern: 0, col: ['#3a4a55', '#9aa8b2', '#eef1f3', '#5a6670'], metal: .6, rough: .25,
    len: [30, 105, 55], a: 0.0095, b: 3.03, lenLabel: '전장', legal: 30,
    months: [.3, .2, .3, .5, .7, .9, 1, 1, 1, .9, .7, .4],
    temp: [10, 28, 20], depth: [0, 25], zone: 'surface', rocky: .8, time: [1, .4, 1, .6], murky: .5,
    rigs: { minnow: 1, pyeondae: .55, jig: .25 }, baits: { minnow12: 1, pencil: .6, shrimp: .8, loach: .5 },
    bite: 'strike', window: .7,
    fight: F({ power: 2.8, stamina: 14, speed: 3.0, run: .5, dive: .3, shake: .8, jump: .8 }),
    value: 26000, xp: 20, rarity: 2, sound: 'splash'
  },
  {
    id: 'gwangeo', name: '광어', alias: '넙치', sci: 'Paralichthys olivaceus',
    desc: '모래 바닥에 납작 엎드려 지나가는 먹이를 덮치는 매복의 명수. 두 눈이 모두 왼쪽에 몰려 있다.',
    tip: '"광어 40"이라는 말이 있습니다. 툭 하고 물어도 바로 챔질하지 말고, 묵직하게 끌고 들어갈 때까지 기다렸다 챔질하세요.',
    body: 'flat', pattern: 10, col: ['#5e4c3a', '#7a6650', '#f2efe9', '#2c241c'], metal: .05, rough: .6,
    len: [30, 95, 50], a: 0.0085, b: 3.08, lenLabel: '전장', legal: 35,
    months: [.4, .4, .6, .9, 1, .9, .7, .6, .8, 1, .9, .6],
    temp: [8, 25, 17], depth: [8, 60], zone: 'bottom', rocky: .2, time: [1, .9, .9, .3], murky: .1,
    rigs: { downshot: 1, pyeondae: .8, tairaba: .4, bigbait: .4 }, baits: { shadworm: 1, grub: .9, shrimp: .9, loach: .85, tairaba80: .5, tairaba120: .5 },
    bite: 'flounder', window: 1.4,
    fight: F({ power: 2.3, stamina: 10, speed: 1.8, run: .35, dive: .4, shake: .45 }),
    value: 30000, xp: 16, rarity: 2, sound: 'thud'
  },
  {
    id: 'daegu', name: '대구', alias: '대두어', sci: 'Gadus macrocephalus',
    desc: '머리와 입이 큰 겨울 심해의 대물. 차가운 깊은 바다에서 묵직하게 버틴다.',
    tip: '겨울 동해·남해 깊은 수심. 무거운 채비로 바닥을 찍고 지그를 크게 들었다 놓으세요. 끌어올릴 때는 무게로 버티니 드랙을 넉넉히.',
    body: 'fusiform', pattern: 1, col: ['#6d5e45', '#9a8a68', '#ece6d6', '#4a3f2e'], metal: .1, rough: .5,
    len: [40, 105, 65], a: 0.0085, b: 3.05, lenLabel: '전장', legal: 35,
    months: [1, .8, .4, .2, .1, .05, .05, .05, .1, .3, .7, 1], closed: [[1, 16, 2, 15]],
    temp: [2, 12, 6], depth: [60, 160], zone: 'bottom', rocky: .5, time: [1, 1, .9, .6], murky: 0,
    rigs: { jig: 1, bigbait: .9, sabiki: .3 }, baits: { jigglow: 1, jigblue: .8, squidstrip: .8, mackstrip: .7 },
    bite: 'heavy', window: 1.8,
    fight: F({ power: 1.7, stamina: 14, speed: 1.4, run: .25, dive: .5, shake: .3 }),
    value: 20000, xp: 22, rarity: 3, sound: 'thud'
  },
  {
    id: 'godeungeo', name: '고등어', alias: '고도리', sci: 'Scomber japonicus',
    desc: '등에 파도 무늬를 새긴 등푸른 생선. 떼로 몰려다니며 걸리면 사방으로 정신없이 짼다.',
    tip: '카드 채비에 크릴 밑밥이면 줄줄이 걸립니다. 한 마리 걸려도 바로 올리지 말고 잠깐 기다리면 여러 마리!',
    body: 'fusiform', pattern: 3, col: ['#1c5a70', '#5d9bb0', '#eef3f5', '#0c2630'], metal: .7, rough: .22,
    len: [20, 48, 32], a: 0.0068, b: 3.15, lenLabel: '전장', legal: 21,
    months: [.3, .2, .2, .3, .4, .6, .8, .9, 1, 1, .9, .6],
    temp: [12, 27, 19], depth: [2, 50], zone: 'mid', rocky: .3, time: [1, .8, 1, .5], murky: 0,
    rigs: { sabiki: 1, jig: .55, galchi: .35, minnow: .3 }, baits: { krill: 1, squidstrip: .6, jigblue: .8, jigglow: .6, minnow12: .5, kkongchi: .5 },
    bite: 'sabiki', window: 1.2, multi: 5,
    fight: F({ power: 3.0, stamina: 6, speed: 3.0, run: .6, shake: .4 }),
    value: 9000, xp: 5, rarity: 1, sound: 'flutter'
  },
  {
    id: 'jeongaeng', name: '전갱이', alias: '아지', sci: 'Trachurus japonicus',
    desc: '옆구리에 단단한 비늘(모비늘)이 줄지어 있는 은빛 회유어. 입이 약해 살살 다뤄야 한다.',
    tip: '카드 채비나 가벼운 지그헤드로. 입이 잘 찢어지니 드랙을 약하게 두고 부드럽게 감으세요.',
    body: 'fusiform', pattern: 0, col: ['#4f7268', '#a8b8a4', '#f1f2ea', '#d7c45a'], metal: .7, rough: .22,
    len: [15, 46, 26], a: 0.011, b: 3.03, lenLabel: '전장',
    months: [.3, .2, .2, .4, .6, .8, 1, 1, 1, .9, .7, .4],
    temp: [13, 27, 20], depth: [3, 50], zone: 'mid', rocky: .4, time: [1, .6, 1, .8], murky: -.1,
    rigs: { sabiki: 1, lightjig: .8, galchi: .2 }, baits: { krill: 1, worm: .6, grub: .8, shadworm: .7 },
    bite: 'sabiki', window: 1.0, multi: 4,
    fight: F({ power: 2.6, stamina: 5, speed: 2.6, run: .5, shake: .3 }),
    value: 12000, xp: 5, rarity: 1, sound: 'flutter'
  },
  {
    id: 'samchi', name: '삼치', alias: '사와라', sci: 'Scomberomorus niphonius',
    desc: '날카로운 이빨을 가진 가을 바다의 고속 사냥꾼. 메탈지그를 낚아채 순식간에 줄을 풀어낸다.',
    tip: '메탈지그를 빠르게 감거나 캐스팅으로 노립니다. 이빨이 날카로워 목줄이 가늘면 끊기니 굵은 쇼크리더나 와이어를 쓰세요.',
    body: 'fusiform', pattern: 5, col: ['#2f5670', '#8aa8bc', '#eef2f5', '#1d3a4c'], metal: .75, rough: .2,
    len: [40, 112, 70], a: 0.0055, b: 3.08, lenLabel: '전장',
    months: [.2, .1, .1, .2, .3, .4, .5, .8, 1, 1, .9, .5],
    temp: [13, 26, 19], depth: [0, 40], zone: 'surface', rocky: .2, time: [1, .8, 1, .2], murky: -.3,
    rigs: { jig: 1, minnow: .85, sabiki: .15 }, baits: { jigblue: 1, jigglow: .7, minnow12: .9, pencil: .6 },
    bite: 'strike', window: .6,
    fight: F({ power: 3.0, stamina: 11, speed: 4.2, run: .8, shake: .3, jump: .2, teeth: 1 }),
    value: 16000, xp: 16, rarity: 2, sound: 'splash'
  },
  {
    id: 'bangeo', name: '방어', alias: '부리', sci: 'Seriola quinqueradiata',
    desc: '겨울이 제철인 대형 회유어. 등은 푸르고 옆구리에 노란 띠. 걸리는 순간 바닥으로 폭주한다.',
    tip: '무거운 지깅 장비가 필요합니다. 첫 폭주 때 드랙을 믿고 버티다가, 멈추면 로드를 세웠다 내리며 감는 펌핑으로 끌어올리세요.',
    body: 'fusiform', pattern: 6, col: ['#2f5d6c', '#8fb0b4', '#f1f3f1', '#e3c449'], metal: .6, rough: .25,
    len: [45, 125, 75], a: 0.012, b: 3.0, lenLabel: '전장', legal: 30,
    months: [1, .9, .6, .4, .3, .2, .2, .3, .5, .8, 1, 1],
    temp: [11, 24, 16], depth: [15, 130], zone: 'mid', rocky: .5, time: [1, .9, .9, .2], murky: -.3,
    rigs: { jig: 1, minnow: .35, bigbait: .4 }, baits: { jigblue: 1, jigglow: .9, pencil: .5, minnow12: .4, squidstrip: .4 },
    bite: 'strike', window: .8,
    fight: F({ power: 3.6, stamina: 26, speed: 4.0, run: .85, dive: .7, shake: .35 }),
    value: 18000, xp: 30, rarity: 3, sound: 'splash'
  },
  {
    id: 'busiri', name: '부시리', alias: '히라스', sci: 'Seriola lalandi',
    desc: '방어와 닮았지만 더 날렵하고 힘센 대형 회유어. 꼬리지느러미가 노랗다. 여름 탑워터의 왕.',
    tip: '탑워터 펜슬이나 지그로. 바늘에 걸리면 수십 미터를 쉬지 않고 차고 나갑니다. 드랙을 너무 잠그면 원줄이 터지니 주의!',
    body: 'fusiform', pattern: 6, col: ['#3a6878', '#9cbcc2', '#f2f4f2', '#f0d24a'], metal: .6, rough: .25,
    len: [50, 145, 85], a: 0.011, b: 3.0, lenLabel: '전장',
    months: [.3, .2, .3, .5, .9, 1, .8, .8, 1, .9, .6, .4],
    temp: [15, 27, 20], depth: [0, 100], zone: 'mid', rocky: .6, time: [1, .8, .9, .15], murky: -.4,
    rigs: { jig: 1, minnow: .7 }, baits: { pencil: 1, jigblue: .9, jigglow: .8, minnow12: .6 },
    bite: 'strike', window: .7,
    fight: F({ power: 4.2, stamina: 30, speed: 4.6, run: .95, dive: .8, shake: .3, jump: .1 }),
    value: 17000, xp: 34, rarity: 4, sound: 'splash'
  },
  {
    id: 'yeolgi', name: '열기', alias: '불볼락', sci: 'Sebastes thompsoni',
    desc: '주황빛 몸의 깊은 바다 볼락. 겨울 동해·남해 깊은 여에서 카드 채비에 줄줄이 달려 올라온다.',
    tip: '깊은 수심 카드 채비. 첫 입질 뒤 바로 올리지 말고 한두 번 살짝 들어 "줄 태우기"를 하면 여러 마리가 붙습니다.',
    body: 'rock', pattern: 4, col: ['#c9502c', '#eb8456', '#f8dfcc', '#7a2c18'], metal: .2, rough: .4,
    len: [15, 36, 24], a: 0.02, b: 3.0, lenLabel: '전장',
    months: [1, 1, .9, .7, .5, .4, .3, .3, .4, .6, .9, 1],
    temp: [6, 18, 12], depth: [45, 140], zone: 'bottom', rocky: .9, time: [1, 1, .9, .5], murky: 0,
    rigs: { sabiki: 1, downshot: .3, tairaba: .3 }, baits: { squidstrip: 1, krill: .9, mackstrip: .9, worm: .6 },
    bite: 'sabiki', window: 1.4, multi: 5,
    fight: F({ power: 2.2, stamina: 5, speed: 1.4, run: .2, dive: .4, shake: .3 }),
    value: 26000, xp: 8, rarity: 2, sound: 'tick'
  },
  {
    id: 'noraemi', name: '쥐노래미', alias: '노래미', sci: 'Hexagrammos otakii',
    desc: '얼룩덜룩한 갈색 몸의 연안 암초 고기. 옆줄이 여러 개라는 특징이 있다.',
    tip: '바닥 근처 암초에서 갯지렁이나 웜으로. 툭툭 쪼다가 끌고 가면 챔질하세요. 11~12월은 금어기입니다.',
    body: 'rock', pattern: 1, col: ['#6a4f30', '#9a7a4a', '#e8d9b8', '#3a2a18'], metal: .1, rough: .55,
    len: [20, 52, 32], a: 0.012, b: 3.05, lenLabel: '전장', legal: 20,
    months: [.8, .8, .9, .9, .8, .6, .5, .5, .6, .8, .9, .9], closed: [[11, 1, 12, 31]],
    temp: [6, 22, 13], depth: [3, 50], zone: 'bottom', rocky: .85, time: [1, 1, .9, .4], murky: .1,
    rigs: { downshot: .9, bottom: .7, lightjig: .7, tairaba: .4, pyeondae: .6 }, baits: { worm: 1, squidstrip: .8, grub: .8, shadworm: .7, tairaba80: .4 },
    bite: 'tap', window: 1.0,
    fight: F({ power: 2.4, stamina: 7, speed: 1.6, run: .3, dive: .8, shake: .4 }),
    value: 20000, xp: 8, rarity: 1, sound: 'thud'
  },
  {
    id: 'bungjang', name: '붕장어', alias: '아나고', sci: 'Conger myriaster',
    desc: '옆줄을 따라 흰 점이 줄지어 박힌 뱀 모양의 물고기. 밤에 뻘 바닥에서 먹이를 찾는다. 걸리면 몸을 비틀어 줄을 꼰다.',
    tip: '밤에 바닥 채비로. 툭툭 후 끌고 가면 챔질하고, 몸을 비틀며 버티니 쉬지 말고 감아 올리세요.',
    body: 'eel', pattern: 7, col: ['#5f574a', '#857b6a', '#e9e3d6', '#f6f2ea'], metal: .15, rough: .35,
    len: [40, 105, 65], a: 0.0012, b: 3.1, lenLabel: '전장', legal: 35,
    months: [.3, .2, .3, .5, .8, 1, 1, 1, 1, .9, .6, .4],
    temp: [10, 27, 19], depth: [5, 60], zone: 'bottom', rocky: .2, time: [.6, .2, .9, 1], murky: .5,
    rigs: { bottom: 1, downshot: .4, pyeondae: .4, bigbait: .4 }, baits: { mackstrip: 1, squidstrip: .9, worm: .8, kkongchi: .7 },
    bite: 'eel', window: 1.2,
    fight: F({ power: 2.2, stamina: 9, speed: 1.4, run: .2, dive: .6, shake: .2, spin: 1 }),
    value: 22000, xp: 10, rarity: 1, sound: 'thud'
  },
  {
    id: 'agwi', name: '아귀', alias: '물텀벙', sci: 'Lophius litulon',
    desc: '몸의 절반이 입인 심해의 매복자. 머리 위 낚싯대 모양 돌기로 먹이를 꾀어낸다.',
    tip: '깊은 바닥에 큰 생미끼를 두고 기다리세요. 입질은 툭보다 "묵직하게 기대는" 느낌. 2~3초 기다렸다가 크게 챔질!',
    body: 'angler', pattern: 1, col: ['#4f4033', '#6e5a46', '#d9cfc0', '#2a2018'], metal: .05, rough: .7,
    len: [30, 105, 60], a: 0.025, b: 2.95, lenLabel: '전장',
    months: [.9, 1, 1, .9, .7, .5, .4, .4, .5, .6, .8, .9],
    temp: [5, 18, 11], depth: [40, 160], zone: 'bottom', rocky: .3, time: [1, 1, 1, .8], murky: .3,
    rigs: { bigbait: 1, jig: .4, bottom: .5 }, baits: { mackstrip: 1, squidstrip: .9, loach: .5, jigglow: .5 },
    bite: 'heavy', window: 2.2,
    fight: F({ power: 1.4, stamina: 10, speed: .9, run: .15, dive: .4, shake: .5 }),
    value: 15000, xp: 20, rarity: 3, sound: 'thud'
  },
  {
    id: 'muneo', name: '문어', alias: '돌문어·대문어', sci: 'Octopus spp.',
    desc: '여덟 개의 다리에 빨판이 가득. 걸리면 바위에 달라붙어 버티는 힘이 엄청나다. 동해의 대문어는 수십 kg까지 자란다.',
    tip: '문어 애기로 바닥을 긁듯 끌다가 묵직해지면 강하게 챔질! 바닥에 붙으면 줄을 늦추지 말고 일정한 힘으로 계속 당기세요.',
    body: 'octopus', pattern: 1, col: ['#8a5544', '#b07a62', '#e8d0c0', '#5a3024'], metal: .05, rough: .55,
    len: [40, 210, 80], a: 0.0012, b: 2.9, lenLabel: '전장',
    months: [.6, .6, .7, .8, .8, .8, .9, .9, .9, .8, .7, .6],
    temp: [5, 25, 14], depth: [8, 110], zone: 'bottom', rocky: .9, time: [.9, 1, .9, .4], murky: .1,
    rigs: { octo: 1, jjukku: .25 }, baits: { octoegi: 1, octoste: .9, egired: .3 },
    bite: 'weight', window: 2.6,
    fight: F({ power: 1.3, stamina: 14, speed: .5, run: .05, dive: .3, shake: 0, cling: 1, barbless: false, ink: true }),
    value: 33000, xp: 22, rarity: 3, sound: 'squish'
  },
  {
    id: 'kkotge', name: '꽃게', alias: '꽃게', sci: 'Portunus trituberculatus',
    desc: '양옆으로 길게 뻗은 가시와 노 모양의 뒷다리를 가진 서해의 게. 쭈꾸미 애기를 집게로 끌어안고 올라오곤 한다.',
    tip: '쭈꾸미 채비를 바닥에 두면 가끔 묵직하게 붙어 올라옵니다. 집게로 매달린 것이니 천천히, 멈추지 말고 감으세요.',
    body: 'crab', pattern: 1, col: ['#5a6670', '#7d6a4c', '#efe8dc', '#3f6fb0'], metal: .15, rough: .45,
    len: [9, 26, 16], a: 0.08, b: 2.8, lenLabel: '갑폭', legal: 14, legalNote: '두흉갑장 6.4cm 이하',
    months: [.2, .2, .4, .8, 1, .9, .5, .3, .9, 1, .8, .4], closed: [[6, 21, 8, 20]],
    temp: [10, 26, 18], depth: [4, 40], zone: 'bottom', rocky: .3, time: [.8, 1, .8, .5], murky: .5,
    rigs: { jjukku: .55, bottom: .45, octo: .3 }, baits: { egired: .9, egiglow: .8, mackstrip: .9, squidstrip: .7 },
    bite: 'weight', window: 2.4,
    fight: F({ power: 1.0, stamina: 4, speed: .5, run: .05, shake: 0, cling: .7 }),
    value: 30000, xp: 7, rarity: 2, sound: 'click'
  },
];

export const SP: Record<string, Species> = Object.fromEntries(SPECIES.map(s => [s.id, s]));

export function weightOf(s: Species, L: number): number { return s.a * Math.pow(L, s.b) / 1000; } // kg

export function isClosed(s: Species, month: number, day: number, locId?: string): boolean {
  if (!s.closed) return false;
  if (s.id === 'galchi' && locId === 'deep') return false; // 북위 33° 이남 먼바다는 갈치 금어기 제외
  const v = month * 100 + day;
  return s.closed.some(([m1, d1, m2, d2]) => v >= m1 * 100 + d1 && v <= m2 * 100 + d2);
}

// 법정 금지체장 비교용 측정값
export function legalMeasure(s: Species, L: number): number {
  if (s.id === 'galchi') return L * 0.31;   // 항문장 환산
  if (s.id === 'kkotge') return L * 0.45;   // 갑폭 → 두흉갑장 환산
  return L;
}
export function legalLimit(s: Species): number | undefined {
  if (s.id === 'kkotge') return 6.4;
  return s.legal;
}
export function galchiJi(L: number): number { return Math.max(1.5, 1 + (L - 50) / 18); }

// 찌낚시 채비 효율 (방파제·선상 찌낚시)
const FLOAT_RIGS: Record<string, Record<string, number>> = {
  gamseong: { float_bando: 1.05, float_led: .95, float_stick: .55 }, bollak: { float_stick: 1, float_led: 1.05, float_bando: .75 },
  jeongaeng: { float_stick: 1.05, float_bando: .75, float_led: .75 }, godeungeo: { float_stick: .95, float_bando: .75, float_led: .6 },
  nongeo: { float_bando: .5, float_led: .7 }, noraemi: { float_bando: .55, float_stick: .45 }, ureok: { float_bando: .3, float_led: .35 },
  galchi: { float_led: .85 }, yeolgi: { float_stick: .3 }, chamdom: { float_bando: .35 },
};
for (const s of SPECIES) Object.assign(s.rigs, FLOAT_RIGS[s.id] || {});
