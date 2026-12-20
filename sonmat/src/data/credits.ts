// 3D 모델 원작자 표기. CC BY 항목은 scripts/gen-credits.mjs가 public/models/*.glb 메타데이터에서 빌드 때 자동 생성한다.
import gen from './credits.gen.json';
export const CREDITS: { name: string; author: string; license: string; url?: string }[] = [
  ...(gen.ccby as { name: string; author: string; license: string; url?: string }[]),
  { name: '물고기 대부분', author: 'ffish.asia / floraZia.com', license: 'CC0 (표기 의무 없음, 감사 표기)', url: 'https://sketchfab.com/ffishAsia-and-floraZia' },
  { name: '어종팩 · 밍크고래', author: 'polyy.ai · Innerscene Corp', license: 'CC0 (표기 의무 없음, 감사 표기)' },
  { name: '효과음 (던지기·입질·릴·파도 등)', author: 'ElevenLabs Sound Effects로 직접 제작', license: '제작자 소유, 표기 의무 없음' },
  { name: '캐스팅 동작', author: 'Quaternius', license: 'CC0 (표기 의무 없음, 감사 표기)', url: 'https://quaternius.itch.io/universal-animation-library-2' },
];
