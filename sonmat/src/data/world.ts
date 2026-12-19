// 낚시 포인트 · 장비 · 미션 데이터
export type Sea = 'west' | 'south' | 'east' | 'far' | 'jeju';
export interface Location {
  id: string; name: string; cat: string; sea: Sea;
  desc: string;
  depth: [number, number];  // 해저 수심 범위
  rocky: number;            // 암반 비율
  current: number;          // 기본 조류 세기
  clarity: number;          // 물속 시야(m)
  water: string; deep: string; // 수면 색, 심층 색
  unlock: number; travel: number; // 해금 비용, 이동 시간(분)
  departures: ('dawn' | 'morning' | 'afternoon' | 'night')[];
  species: Record<string, number>;
  scene: 'harbor' | 'west' | 'south' | 'east' | 'fleet' | 'reef' | 'flat' | 'ocean' | 'pier' | 'pierin' | 'rock';
  platform?: 'boat' | 'pier';  // 방파제는 걸어서 가는 포인트
  captain: string;          // 선장님 안내 멘트
  hint: string;
}

export const LOCATIONS: Location[] = [
  {
    id: 'pier_tip', name: '빨간등대 방파제 끝', cat: '방파제 낚시 · 외항', sea: 'south', platform: 'pier',
    desc: '빨간 등대가 선 방파제 끝자리. 조류가 잘 흘러 감성돔과 볼락이 붙는다. 배 없이 걸어서 가는 무료 포인트.',
    depth: [7, 13], rocky: .75, current: .65, clarity: 7, water: '#2a6a6a', deep: '#0d3034',
    unlock: 0, travel: 0, departures: ['dawn', 'morning', 'afternoon', 'night'],
    species: { sungeo: .5, borimyeolchi: .4, hakkongchi: .5, cheongeo: .3, jwichi: .4, chambok: .2, gajami: .2, dodari: .2, sseobaengi: .3, gaetjangeo: .15, kkongchifish: .2, gamseong: 1, bollak: .9, noraemi: .75, ureok: .4, jeongaeng: .6, godeungeo: .5, nongeo: .4, galchi: .25, muneo: .2, gapo: .2 },
    scene: 'pier', captain: '', hint: '구멍찌 반유동 · 전자찌(밤) · 볼락 지그헤드'
  },
  {
    id: 'rock_shore', name: '거북바위 갯바위', cat: '갯바위 낚시 · 외해', sea: 'south', platform: 'pier',
    desc: '검은 바위가 바다로 툭 튀어나온 갯바위. 발밑부터 물살이 세고 수심이 깊어 감성돔·참돔 같은 큰 고기가 붙는다.',
    depth: [10, 18], rocky: .95, current: .75, clarity: 9, water: '#1f6470', deep: '#082a33',
    unlock: 0, travel: 0, departures: ['dawn', 'morning', 'afternoon', 'night'],
    species: { jwichi: .5, sseobaengi: .5, gomchi: .35, chambok: .25, sungeo: .3, hakkongchi: .3, ssugimi: .2, gaetjangeo: .2, gamseong: 1, bengeo: 1, doldom: .45, noraemi: .85, bollak: .8, ureok: .55, chamdom: .35, nongeo: .45, jeongaeng: .4, godeungeo: .35, muneo: .3, gapo: .2 },
    scene: 'rock', captain: '', hint: '구멍찌 반유동 · 감성돔 · 전자찌(밤)'
  },
  {
    id: 'pier_in', name: '등대항 방파제 안쪽', cat: '방파제 낚시 · 내항', sea: 'south', platform: 'pier',
    desc: '배들이 묶여 있는 잔잔한 항구 안쪽. 물이 얕고 전갱이·고등어가 떼로 들어온다. 처음 낚시하기 가장 좋은 곳.',
    depth: [4, 8], rocky: .3, current: .25, clarity: 5, water: '#2f6a62', deep: '#123832',
    unlock: 0, travel: 0, departures: ['dawn', 'morning', 'afternoon', 'night'],
    species: { sungeo: .9, borimyeolchi: .6, hakkongchi: .6, gajami: .4, dodari: .4, seodae: .3, cheongeo: .3, noransgaori: .2, nakji: .2, jeongaeng: 1, godeungeo: 1, bollak: .7, noraemi: .5, jjukkumi: .3, gapo: .3, galchi: .2, gamseong: .25 },
    scene: 'pierin', captain: '', hint: '막대찌 · 카드 채비 · 구멍찌'
  },
  {
    id: 'harbor', name: '등대항 앞바다', cat: '항구 주변 낚시 포인트', sea: 'south',
    desc: '빨간 등대와 하얀 등대가 마주 선 작은 항구 바로 앞. 수심이 얕고 물이 잔잔해 처음 배를 타는 사람에게 좋다.',
    depth: [7, 22], rocky: .55, current: .45, clarity: 6, water: '#2d6a68', deep: '#0e2f33',
    unlock: 0, travel: 8, departures: ['dawn', 'morning', 'afternoon', 'night'],
    species: { sungeo: .5, borimyeolchi: .5, noransgaori: .3, seodae: .3, chambok: .3, ssugimi: .3, gajami: .3, nakji: .3, godeungeo: 1, jeongaeng: 1, bollak: .7, noraemi: .8, bungjang: .7, kkotge: .35, jjukkumi: .4, ureok: .5, gamseong: .35, nongeo: .3, gapo: .3, muneo: .2 },
    scene: 'harbor', captain: '항구 앞이라 물이 얕습니다. 봉돌 15호 정도면 충분해요.', hint: '카드 채비 · 다운샷 · 볼락 지그헤드'
  },
  {
    id: 'west', name: '갈매섬 어초', cat: '서해 선상낚시', sea: 'west',
    desc: '서해 특유의 탁한 물빛과 센 조류. 인공어초와 암반에 우럭·광어가 모여 있는 대표 선상 포인트.',
    depth: [18, 46], rocky: .75, current: 1.15, clarity: 2.6, water: '#4c6a4a', deep: '#1d2a1c',
    unlock: 0, travel: 35, departures: ['dawn', 'morning', 'afternoon'],
    species: { hongeo: .4, noransgaori: .35, gopsang: .3, kkachisang: .25, seodae: .4, dodari: .4, gajami: .35, nakji: .3, ssugimi: .3, chambok: .35, gaetjangeo: .25, cheongeo: .3, sanggwaengi: .08, ureok: 1, gwangeo: 1, noraemi: .6, bungjang: .5, nongeo: .5, chamdom: .35, jjukkumi: .4, gapo: .5, kkotge: .4, samchi: .35, godeungeo: .3, agwi: .15 },
    scene: 'west', captain: '어초 위입니다. 바닥 찍고 반 바퀴 감으세요. 밑걸림 많으니 고패질 부지런히!', hint: '편대 생미끼 · 다운샷 · 타이라바'
  },
  {
    id: 'jjukku', name: '모래톱 쭈꾸미 밭', cat: '쭈꾸미 포인트', sea: 'west',
    desc: '물 빠진 갯벌 너머 모래·뻘 바닥이 넓게 펼쳐진 곳. 봄·가을이면 쭈꾸미·갑오징어 배들이 줄지어 뜬다.',
    depth: [8, 22], rocky: .15, current: .9, clarity: 2, water: '#566c4b', deep: '#222a1a',
    unlock: 0, travel: 25, departures: ['dawn', 'morning', 'afternoon'],
    species: { nakji: .6, seodae: .5, noransgaori: .4, dodari: .4, gajami: .3, sanggwaengi: .05, jjukkumi: 1, gapo: .8, kkotge: .7, gwangeo: .35, bungjang: .3, ureok: .25 },
    scene: 'flat', captain: '쭈꾸미는 바닥입니다. 봉돌 바닥에 붙이고 살짝살짝 들어 보세요.', hint: '쭈꾸미 애기 채비'
  },
  {
    id: 'reef', name: '검은여 암초', cat: '암초 주변 볼락 포인트', sea: 'south',
    desc: '물 위로 검은 바위섬이 솟은 남해 연안 암초. 해 질 녘부터 볼락이 떠오르고 감성돔·농어가 여를 돈다.',
    depth: [6, 28], rocky: .95, current: .8, clarity: 7, water: '#23605f', deep: '#0b2a2c',
    unlock: 60000, travel: 20, departures: ['dawn', 'afternoon', 'night'],
    species: { sseobaengi: .7, gomchi: .6, ssugimi: .4, jwichi: .6, chambok: .4, kkachisang: .5, gaetjangeo: .4, bollak: 1, ureok: .7, noraemi: .7, gamseong: .7, nongeo: .7, yeolgi: .25, muneo: .4, bungjang: .35 },
    scene: 'reef', captain: '여 바로 옆입니다. 바닥까지 내리지 말고 중간 수심을 노려 보세요.', hint: '볼락 지그헤드 · 선상 흘림 · 미노우'
  },
  {
    id: 'south', name: '쪽빛섬 여밭', cat: '남해 선상낚시', sea: 'south',
    desc: '맑고 푸른 남해 섬 사이 수중여. 참돔과 부시리, 다양한 어종이 섞여 나오는 종합 선물 세트.',
    depth: [24, 68], rocky: .7, current: .9, clarity: 9, water: '#1e6878', deep: '#08283a',
    unlock: 90000, travel: 45, departures: ['dawn', 'morning', 'afternoon', 'night'],
    species: { okdom: .5, chambok: .4, gaetjangeo: .5, kkachisang: .35, jwichi: .4, sseobaengi: .5, gadarang: .3, mansaegi: .2, dolphin: .06, hongeo: .15, chamdom: 1, gamseong: .5, bollak: .4, yeolgi: .45, bangeo: .5, busiri: .6, galchi: .45, noraemi: .5, bungjang: .4, godeungeo: .7, jeongaeng: .7, samchi: .6, muneo: .45, ureok: .5, gwangeo: .4, hanchi: .5, gapo: .35 },
    scene: 'south', captain: '수심 깊습니다. 타이라바 80g 이상, 바닥 찍으면 바로 감기 시작!', hint: '타이라바 · 지깅 · 카드 채비'
  },
  {
    id: 'galchi', name: '먼바다 갈치 선단', cat: '야간 갈치 포인트', sea: 'far',
    desc: '해가 지면 수십 척의 갈치배가 집어등을 밝혀 바다 위에 불빛 도시를 만든다. 은빛 갈치가 중층으로 떠오르는 밤.',
    depth: [55, 98], rocky: .3, current: .85, clarity: 12, water: '#12527a', deep: '#04182e',
    unlock: 120000, travel: 90, departures: ['night'],
    species: { gadarang: .25, hwangsaechi: .1, heunbsang: .2, cheongsang: .15, kkongchifish: .5, cheongeo: .2, gopsang: .15, dolphin: .08, galchi: 1, godeungeo: .5, samchi: .3, hanchi: .45, ojing: .3 },
    scene: 'fleet', captain: '갈치 수심 40에서 60m 사이입니다. 바닥 찍지 말고 중층에서 살살 유혹하세요!', hint: '갈치 기둥줄 채비 · 꽁치살 · 전동릴'
  },
  {
    id: 'east', name: '큰바위 어초', cat: '동해 선상낚시', sea: 'east',
    desc: '수평선까지 짙푸른 동해. 깊고 차가운 물속에 대구·열기·대문어가 살고, 밤이면 오징어배 불빛이 바다를 수놓는다.',
    depth: [38, 125], rocky: .8, current: .6, clarity: 16, water: '#0f4c82', deep: '#031530',
    unlock: 160000, travel: 60, departures: ['dawn', 'morning', 'afternoon', 'night'],
    species: { myeongtae: .5, imyeonsu: .8, gajami: .6, gopsang: .4, cheongeo: .4, kkongchifish: .6, daege: .5, mink: .05, hongeo: .2, daegu: .8, yeolgi: 1, muneo: .9, ojing: 1, bangeo: .7, busiri: .45, godeungeo: .6, ureok: .55, noraemi: .6, agwi: .45, samchi: .35 },
    scene: 'east', captain: '물이 차고 깊습니다. 전동릴 쓰시는 분들 봉돌 100호 이상 다세요.', hint: '카드 채비 · 지깅 · 문어 채비 · 이카메탈(밤)'
  },
  {
    id: 'deep', name: '남방 먼바다 대물터', cat: '깊은 바다 대형어 포인트', sea: 'jeju',
    desc: '화산섬이 아득히 보이는 남쪽 먼바다. 깊은 수중 절벽을 따라 대형 방어·부시리 떼가 회유한다.',
    depth: [70, 150], rocky: .85, current: 1.05, clarity: 26, water: '#0b3f7c', deep: '#020f26',
    unlock: 320000, travel: 120, departures: ['dawn', 'morning', 'afternoon'],
    species: { chamchi: .35, hwangdarang: .5, gadarang: .6, cheongsaechi: .3, hwangsaechi: .35, mansaegi: .6, gaebokchi: .35, cheongsang: .35, heunbsang: .4, baeksang: .08, gosangeo: .08, dolphin: .2, mink: .1, humpback: .05, okdom: .3, bangeo: 1, busiri: 1, chamdom: .55, agwi: .55, yeolgi: .5, samchi: .7, galchi: .3, ojing: .3 },
    scene: 'ocean', captain: '대물 포인트입니다! 드랙 점검하시고, 걸리면 옆 사람에게 크게 외쳐 주세요.', hint: '대물 지깅 · 탑워터'
  },
];
export const LOC: Record<string, Location> = Object.fromEntries(LOCATIONS.map(l => [l.id, l]));

// ── 장비 ─────────────────────────────────────────
export interface Item { id: string; name: string; price: number; desc: string; }
export interface Rod extends Item { power: number; sens: number; len: number; soft: number; cast: boolean; color: string; }
export interface Reel extends Item { drag: number; speed: number; cap: number; kind: 'spin' | 'bait' | 'electric'; counter: boolean; }
export interface Line extends Item { str: number; ho: number; }
export interface Leader extends Item { str: number; vis: number; wire?: boolean; }
export interface Rig extends Item { tech: 'vertical' | 'cast' | 'both' | 'float'; cat: string; hooks: number; sink: [number, number]; act: string; usesHook: boolean; }
export interface Bait extends Item { cat: string; color: string; }
export interface Hook extends Item { size: number; } // 1 소 ~ 4 특대
export interface Net extends Item { max: number; kind: 'net' | 'gaff'; }
export interface Cooler extends Item { cap: number; }
export interface Light extends Item { boost: number; }

export const RODS: Rod[] = [
  { id: 'r_iso', name: '방파제 찌낚시대 1호 5.3m', price: 0, power: 2.6, sens: .92, len: 5.3, soft: .85, cast: true, color: '#3a2a1e', desc: '길고 부드러운 찌낚시 전용대. 찌를 멀리 띄우고 작은 입질도 잘 받아낸다.' },
  { id: 'r_multi', name: '다용도 선상 로드 M 1.9m', price: 0, power: 4.5, sens: .7, len: 1.9, soft: .5, cast: false, color: '#20262e', desc: '우럭·광어·쥐노래미까지 무난한 입문용 선상대.' },
  { id: 'r_light', name: '볼락 라이트 로드 7.6ft', price: 45000, power: 1.8, sens: .97, len: 2.3, soft: .8, cast: true, color: '#2a3a52', desc: '초릿대가 매우 예민해 작은 입질도 보인다. 볼락·전갱이 전용.' },
  { id: 'r_jjukku', name: '쭈꾸미·갑오징어 전용대 1.8m', price: 60000, power: 3.2, sens: .95, len: 1.8, soft: .45, cast: false, color: '#3c2433', desc: '단단한 허리와 예민한 솔리드 초릿대. 쭈꾸미의 묵직함을 잘 전달한다.' },
  { id: 'r_tai', name: '타이라바 로드 2.0m', price: 90000, power: 4.5, sens: .86, len: 2.0, soft: .85, cast: false, color: '#5a1d24', desc: '부드럽게 휘어 참돔의 입질을 흘려 보내고 저항을 받아낸다.' },
  { id: 'r_egi', name: '이카메탈·에깅 로드 1.95m', price: 85000, power: 3.2, sens: .93, len: 1.95, soft: .5, cast: true, color: '#20323a', desc: '저킹이 경쾌하고 멈칫하는 오징어 입질이 잘 보인다.' },
  { id: 'r_galchi', name: '갈치 전용대 2.1m', price: 110000, power: 6, sens: .78, len: 2.1, soft: .6, cast: false, color: '#383c44', desc: '긴 기둥줄 채비를 다루기 좋은 길이. 무거운 추도 거뜬.' },
  { id: 'r_sea', name: '시바스 캐스팅 로드 2.7m', price: 120000, power: 4.5, sens: .78, len: 2.7, soft: .65, cast: true, color: '#1e3a3a', desc: '멀리 던지고 농어의 점프를 받아내는 긴 캐스팅대.' },
  { id: 'r_slow', name: '슬로우 지깅 로드 1.9m', price: 150000, power: 8, sens: .72, len: 1.9, soft: .55, cast: false, color: '#263055', desc: '지그를 띄우고 떨어뜨리는 액션에 특화. 대구·삼치·중형 방어용.' },
  { id: 'r_octo', name: '문어 전용대 1.8m', price: 100000, power: 11, sens: .62, len: 1.8, soft: .3, cast: false, color: '#4a2a1e', desc: '바닥에 붙은 문어를 떼어내는 강한 허리.' },
  { id: 'r_deep', name: '심해 전동 로드 2.2m', price: 180000, power: 11, sens: .64, len: 2.2, soft: .5, cast: false, color: '#2a2a2e', desc: '100m 넘는 수심에서 무거운 추와 대물을 견딘다.' },
  { id: 'r_big', name: '대물 지깅 로드 1.6m', price: 280000, power: 16, sens: .5, len: 1.6, soft: .45, cast: true, color: '#14202c', desc: '10kg이 넘는 방어·부시리와 맞서기 위한 강력한 로드.' },
];
export const REELS: Reel[] = [
  { id: 'l_bait_s', name: '소형 베이트릴', price: 0, drag: 5, speed: .72, cap: 160, kind: 'bait', counter: false, desc: '가볍고 다루기 쉬운 입문용 베이트릴.' },
  { id: 'l_spin_25', name: '2500번 스피닝릴', price: 0, drag: 4, speed: .78, cap: 150, kind: 'spin', counter: false, desc: '캐스팅이 쉬운 소형 스피닝. 라이트 게임용.' },
  { id: 'l_bait_c', name: '카운터 베이트릴', price: 95000, drag: 7, speed: .82, cap: 250, kind: 'bait', counter: true, desc: '풀려 나간 줄 길이가 숫자로 보인다. 수심 맞추기가 쉽다.' },
  { id: 'l_spin_40', name: '4000번 스피닝릴', price: 85000, drag: 9, speed: .95, cap: 220, kind: 'spin', counter: false, desc: '농어·삼치 캐스팅에 알맞은 중형 스피닝.' },
  { id: 'l_jig', name: '지깅 베이트릴', price: 170000, drag: 12, speed: 1.05, cap: 320, kind: 'bait', counter: true, desc: '강한 드랙과 빠른 회수. 지깅의 표준.' },
  { id: 'l_elec_s', name: '소형 전동릴', price: 230000, drag: 10, speed: 1.6, cap: 400, kind: 'electric', counter: true, desc: '버튼만 누르면 감긴다. 갈치·열기 깊은 수심 필수품.' },
  { id: 'l_elec_l', name: '대형 전동릴', price: 380000, drag: 18, speed: 1.8, cap: 600, kind: 'electric', counter: true, desc: '대구·아귀 같은 심해 대물용 대형 전동릴.' },
  { id: 'l_spin_140', name: '14000번 대형 스피닝릴', price: 420000, drag: 22, speed: 1.25, cap: 300, kind: 'spin', counter: false, desc: '부시리 탑워터를 위한 괴력의 스피닝릴.' },
];
export const LINES: Line[] = [
  { id: 'pe08', name: 'PE 합사 0.8호', ho: .8, str: 6.5, price: 15000, desc: '가늘어 조류 영향이 적고 감도가 좋다. 라이트 게임용.' },
  { id: 'pe15', name: 'PE 합사 1.5호', ho: 1.5, str: 11, price: 0, desc: '선상 다용도 원줄.' },
  { id: 'pe2', name: 'PE 합사 2호', ho: 2, str: 14, price: 20000, desc: '우럭·참돔·갈치까지 무난.' },
  { id: 'pe3', name: 'PE 합사 3호', ho: 3, str: 20, price: 28000, desc: '깊은 수심, 무거운 추에 적합.' },
  { id: 'pe4', name: 'PE 합사 4호', ho: 4, str: 26, price: 38000, desc: '대구·방어 지깅용.' },
  { id: 'pe6', name: 'PE 합사 6호', ho: 6, str: 36, price: 55000, desc: '부시리 대물용 굵은 합사. 조류를 많이 탄다.' },
];
export const LEADERS: Leader[] = [
  { id: 'cb3', name: '카본 목줄 3호', str: 5.5, vis: .1, price: 8000, desc: '가늘어 예민한 고기에게 잘 먹힌다.' },
  { id: 'cb5', name: '카본 목줄 5호', str: 9, vis: .2, price: 0, desc: '선상 기본 목줄.' },
  { id: 'cb8', name: '카본 쇼크리더 8호', str: 13, vis: .35, price: 12000, desc: '참돔·농어용.' },
  { id: 'cb12', name: '카본 쇼크리더 12호', str: 19, vis: .5, price: 16000, desc: '방어·대구용.' },
  { id: 'cb20', name: '나일론 쇼크리더 20호', str: 30, vis: .7, price: 22000, desc: '부시리·대형 방어용 굵은 리더.' },
  { id: 'wire', name: '와이어 목줄', str: 24, vis: .85, wire: true, price: 15000, desc: '이빨에 끊기지 않는다. 대신 경계심 많은 고기는 덜 문다.' },
];
export const RIGS: Rig[] = [
  { id: 'float_bando', name: '구멍찌 반유동 채비', tech: 'float', cat: 'natural', hooks: 1, sink: [0, 3], act: 'still', usesHook: true, price: 0, desc: '던져서 찌가 서면 기다린다. 찌가 쑥 잠기면 챔질. 감성돔·볼락·노래미.' },
  { id: 'float_stick', name: '막대찌 채비', tech: 'float', cat: 'natural', hooks: 1, sink: [0, 2], act: 'still', usesHook: true, price: 6000, desc: '가늘고 예민한 막대찌. 작은 입질까지 보인다. 전갱이·고등어·볼락.' },
  { id: 'float_led', name: '전자찌 채비 (밤)', tech: 'float', cat: 'natural', hooks: 1, sink: [0, 3], act: 'still', usesHook: true, price: 9000, desc: '밤에 빛나는 전자찌. 밤 볼락·감성돔, 방파제 갈치.' },
  { id: 'downshot', name: '다운샷 채비', tech: 'vertical', cat: 'soft', hooks: 1, sink: [15, 40], act: 'lift', usesHook: true, price: 0, desc: '봉돌이 맨 아래, 바늘이 위에 달린 바닥 채비. 우럭·광어의 기본.' },
  { id: 'sabiki', name: '카드 채비 (6단)', tech: 'vertical', cat: 'natural', hooks: 6, sink: [10, 120], act: 'lift', usesHook: false, price: 0, desc: '작은 바늘 여러 개. 고등어·전갱이·열기를 줄줄이.' },
  { id: 'jjukku', name: '쭈꾸미 애기 채비 (2단)', tech: 'vertical', cat: 'egi', hooks: 2, sink: [10, 20], act: 'shake', usesHook: false, price: 0, desc: '봉돌 위로 애기 두 개. 바닥을 톡톡 두드리며 유혹한다.' },
  { id: 'pyeondae', name: '편대 생미끼 채비', tech: 'vertical', cat: 'natural', hooks: 2, sink: [20, 60], act: 'lift', usesHook: true, price: 12000, desc: '철사 편대 양쪽에 생미끼. 서해 우럭·광어 전통 채비.' },
  { id: 'lightjig', name: '볼락 지그헤드', tech: 'both', cat: 'soft', hooks: 1, sink: [1, 3], act: 'slow', usesHook: false, price: 9000, desc: '가벼운 지그헤드에 웜. 천천히 감으며 중층을 탐색.' },
  { id: 'drift', name: '선상 흘림 채비', tech: 'vertical', cat: 'natural', hooks: 1, sink: [3, 10], act: 'still', usesHook: true, price: 14000, desc: '가벼운 좁쌀 봉돌로 크릴을 자연스럽게 흘린다. 감성돔용.' },
  { id: 'tairaba', name: '타이라바', tech: 'vertical', cat: 'tairaba', hooks: 2, sink: [20, 40], act: 'steady', usesHook: false, price: 18000, desc: '헤드와 실리콘 스커트. 바닥 찍고 일정하게 감기만 하면 된다.' },
  { id: 'galchi', name: '갈치 기둥줄 채비 (3단)', tech: 'vertical', cat: 'natural', hooks: 3, sink: [40, 120], act: 'slow', usesHook: true, price: 22000, desc: '긴 기둥줄에 갈치 바늘 3개와 케미. 중층에서 천천히 유혹.' },
  { id: 'ikametal', name: '이카메탈·오모리그', tech: 'vertical', cat: 'squid', hooks: 2, sink: [10, 30], act: 'jerk', usesHook: false, price: 20000, desc: '메탈 스테와 드로퍼. 저킹 후 멈춤에 오징어가 덮친다.' },
  { id: 'jig', name: '메탈지그 지깅', tech: 'both', cat: 'jig', hooks: 2, sink: [30, 80], act: 'jerk', usesHook: false, price: 25000, desc: '무거운 금속 루어. 빠르게 들어 올리고 떨어뜨리며 회유어를 유혹.' },
  { id: 'minnow', name: '미노우·펜슬 캐스팅', tech: 'cast', cat: 'plug', hooks: 2, sink: [0, 0], act: 'twitch', usesHook: false, price: 22000, desc: '멀리 던져 수면 근처를 감아 온다. 농어·삼치·부시리.' },
  { id: 'octo', name: '문어 애기 채비', tech: 'vertical', cat: 'octo', hooks: 1, sink: [20, 40], act: 'drag', usesHook: false, price: 20000, desc: '큰 문어 애기와 갈고리 바늘. 바닥을 끌듯이.' },
  { id: 'bottom', name: '바닥 묶음추 채비', tech: 'vertical', cat: 'natural', hooks: 2, sink: [20, 40], act: 'still', usesHook: true, price: 8000, desc: '바닥에 가만히 두고 기다리는 채비. 붕장어·노래미.' },
  { id: 'bigbait', name: '대물 외줄 채비', tech: 'vertical', cat: 'natural', hooks: 1, sink: [60, 150], act: 'lift', usesHook: true, price: 26000, desc: '굵은 목줄과 큰 바늘. 아귀·대구·대형 우럭.' },
];
export const BAITS: Bait[] = [
  { id: 'krill', name: '크릴', cat: 'natural', color: '#e07a5f', price: 0, desc: '거의 모든 고기가 좋아하는 만능 미끼.' },
  { id: 'worm', name: '청갯지렁이', cat: 'natural', color: '#7a3b3b', price: 0, desc: '꿈틀거림으로 바닥 고기를 유혹.' },
  { id: 'squidstrip', name: '오징어살', cat: 'natural', color: '#f2e6dc', price: 0, desc: '질기고 잘 안 떨어진다. 우럭·열기·붕장어.' },
  { id: 'kkongchi', name: '꽁치살', cat: 'natural', color: '#c8d4e0', price: 10000, desc: '은빛 껍질이 번쩍인다. 갈치 미끼의 정석.' },
  { id: 'mackstrip', name: '고등어살', cat: 'natural', color: '#8fa4b0', price: 8000, desc: '기름진 냄새. 붕장어·아귀가 좋아한다.' },
  { id: 'loach', name: '미꾸라지', cat: 'natural', color: '#8a7a50', price: 12000, desc: '살아 움직이는 생미끼. 서해 우럭의 특효.' },
  { id: 'shrimp', name: '생새우', cat: 'natural', color: '#d9b8a0', price: 14000, desc: '살아 있는 새우. 광어·감성돔·농어.' },
  { id: 'grub', name: '그럽 웜 (레드)', cat: 'soft', color: '#c0392b', price: 0, desc: '꼬리가 흔들리는 웜. 우럭·볼락.' },
  { id: 'shadworm', name: '섀드 웜 (펄)', cat: 'soft', color: '#e6e1d6', price: 9000, desc: '물고기 모양 웜. 광어 다운샷에 최고.' },
  { id: 'worm2', name: '청갯지렁이 (지그헤드용)', cat: 'soft', color: '#7a3b3b', price: 0, desc: '지그헤드에 꿰는 생미끼.' },
  { id: 'egiglow', name: '쭈꾸미 애기 (야광)', cat: 'egi', color: '#e9f5c9', price: 0, desc: '탁한 물에서 빛나는 야광 애기.' },
  { id: 'egired', name: '쭈꾸미 애기 (적·녹)', cat: 'egi', color: '#c0392b', price: 6000, desc: '맑은 날 잘 먹히는 붉은 애기.' },
  { id: 'egicuttle', name: '갑오징어 에기 3호', cat: 'egi', color: '#f39c12', price: 12000, desc: '갑오징어가 좋아하는 오렌지 에기.' },
  { id: 'ikared', name: '이카메탈 스테 (적백)', cat: 'squid', color: '#e74c3c', price: 0, desc: '붉은·흰 스테. 오징어 기본 컬러.' },
  { id: 'omoglow', name: '오모리그 스테 (야광)', cat: 'squid', color: '#d4f5c4', price: 12000, desc: '어두운 수심에서 빛나는 한치 컬러.' },
  { id: 'tairaba80', name: '타이라바 80g 오렌지', cat: 'tairaba', color: '#ff7a1a', price: 0, desc: '얕은~중간 수심 표준.' },
  { id: 'tairaba120', name: '타이라바 120g 레드', cat: 'tairaba', color: '#c0392b', price: 15000, desc: '깊고 조류 센 곳용.' },
  { id: 'jigblue', name: '메탈지그 150g 블루핑크', cat: 'jig', color: '#5b7cfa', price: 0, desc: '회유어가 좋아하는 등푸른 색.' },
  { id: 'jigglow', name: '슬로우지그 200g 글로우', cat: 'jig', color: '#cfe8c4', price: 18000, desc: '깊은 수심에서 빛나는 지그.' },
  { id: 'minnow12', name: '미노우 12cm 실버', cat: 'plug', color: '#cfd8e0', price: 0, desc: '수면 아래를 헤엄치는 플러그.' },
  { id: 'pencil', name: '탑워터 펜슬 18cm', cat: 'plug', color: '#f1c40f', price: 25000, desc: '수면을 미끄러지며 부시리를 자극.' },
  { id: 'octoegi', name: '문어 애기 + 돼지비계', cat: 'octo', color: '#f5f0e6', price: 0, desc: '하얀 비계를 단 문어 애기.' },
  { id: 'octoste', name: '문어 스테 (흰·적)', cat: 'octo', color: '#e8e0d0', price: 12000, desc: '바닥을 끌 때 흔들리는 스테.' },
];
export const HOOKS: Hook[] = [
  { id: 'h1', name: '소형 바늘 (세이코 8호)', size: 1, price: 0, desc: '작은 고기 입에 잘 들어간다.' },
  { id: 'h2', name: '중형 바늘 (세이코 13호)', size: 2, price: 0, desc: '선상 기본 크기.' },
  { id: 'h3', name: '대형 바늘 (농어 18호)', size: 3, price: 6000, desc: '큰 고기를 단단히 건다. 작은 고기는 잘 안 걸린다.' },
  { id: 'h4', name: '특대 바늘 (대구 24호)', size: 4, price: 9000, desc: '아귀·대구·대형 우럭용.' },
];
export const SINKERS = [3, 8, 12, 15, 20, 30, 40, 60, 80, 100, 120]; // 호 (1호 ≈ 3.75g)
export const SINKER_PRICE: Record<number, number> = { 3: 0, 8: 0, 12: 0, 15: 0, 20: 0, 30: 0, 40: 3000, 60: 5000, 80: 8000, 100: 10000, 120: 12000 };
export const NETS: Net[] = [
  { id: 'n_s', name: '소형 뜰채 (50cm)', max: 60, kind: 'net', price: 0, desc: '60cm 정도까지 담을 수 있다.' },
  { id: 'n_l', name: '대형 뜰채 (80cm)', max: 115, kind: 'net', price: 70000, desc: '참돔·방어 대물도 안전하게.' },
  { id: 'gaff', name: '갸프 (갈고리)', max: 160, kind: 'gaff', price: 90000, desc: '대구·아귀·대형 회유어를 찍어 올린다.' },
];
export const COOLERS: Cooler[] = [
  { id: 'c25', name: '25L 아이스박스', cap: 14, price: 0, desc: '약 14kg까지 보관.' },
  { id: 'c45', name: '45L 아이스박스', cap: 30, price: 60000, desc: '약 30kg까지 보관.' },
  { id: 'c75', name: '75L 대형 쿨러', cap: 60, price: 130000, desc: '약 60kg까지 보관. 대구·방어 시즌 필수.' },
];
export const LIGHTS: Light[] = [
  { id: 'none', name: '사용 안 함', boost: 1, price: 0, desc: '' },
  { id: 'chemi', name: '케미라이트 세트', boost: 1.12, price: 6000, desc: '채비에 다는 형광 발광체. 밤 입질 소폭 증가.' },
  { id: 'uwlight', name: '수중 집어등 (LED)', boost: 1.35, price: 110000, desc: '물속에서 빛을 내 갈치·오징어·볼락을 모은다.' },
];

export const ALL_ITEMS: Record<string, Item> = Object.fromEntries(
  [...RODS, ...REELS, ...LINES, ...LEADERS, ...RIGS, ...BAITS, ...HOOKS, ...NETS, ...COOLERS, ...LIGHTS].map(i => [i.id, i]));

export const CAT_LABEL: Record<string, string> = {
  natural: '생미끼', soft: '웜·지그헤드용', egi: '애기', squid: '오징어 스테', tairaba: '타이라바 헤드', jig: '메탈지그', plug: '플러그', octo: '문어 애기'
};

// ── 미션 ─────────────────────────────────────────
export interface Mission { id: string; name: string; desc: string; reward: number; }
export const MISSIONS: Mission[] = [
  { id: 'm_first', name: '첫 손맛', desc: '아무 물고기나 1마리 낚기', reward: 20000 },
  { id: 'm_ureok3', name: '서해의 단골손님', desc: '우럭 3마리 낚기 (누적)', reward: 30000 },
  { id: 'm_jjuk10', name: '쭈꾸미 한 접시', desc: '쭈꾸미 10마리 낚기 (누적)', reward: 40000 },
  { id: 'm_species5', name: '초보 탈출', desc: '도감에 5종 등록', reward: 50000 },
  { id: 'm_release3', name: '바다를 지키는 낚시인', desc: '금지체장 이하 물고기 3번 방생', reward: 30000 },
  { id: 'm_galchi4', name: '4지 갈치', desc: '갈치 4지(약 105cm) 이상 1마리', reward: 80000 },
  { id: 'm_chamdom50', name: '바다의 여왕', desc: '참돔 50cm 이상 1마리', reward: 80000 },
  { id: 'm_squid10', name: '오징어 파티', desc: '오징어·한치 합계 10마리', reward: 60000 },
  { id: 'm_cooler20', name: '만선의 꿈', desc: '한 번 출조에서 쿨러 20kg 채우기', reward: 100000 },
  { id: 'm_gamseong40', name: '감성돔 4짜', desc: '감성돔 40cm 이상 1마리', reward: 120000 },
  { id: 'm_daegu70', name: '겨울 바다의 대두', desc: '대구 70cm 이상 1마리', reward: 120000 },
  { id: 'm_muneo3', name: '빨판과의 줄다리기', desc: '문어 3kg 이상 1마리', reward: 100000 },
  { id: 'm_blue80', name: '회유어 사냥꾼', desc: '방어 또는 부시리 80cm 이상', reward: 150000 },
  { id: 'm_species15', name: '도감 수집가', desc: '도감에 15종 등록', reward: 200000 },
  { id: 'm_species23', name: '바다의 명인', desc: '도감에 40종 등록', reward: 500000 },
  { id: 'm_species63', name: '바다의 전설', desc: '도감 63종 모두 등록', reward: 2000000 },
];
