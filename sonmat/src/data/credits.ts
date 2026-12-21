// 3D 모델 원작자 표기. CC BY 항목은 scripts/gen-credits.mjs가 public/models/*.glb 메타데이터에서 빌드 때 자동 생성한다.
import gen from './credits.gen.json';
export const CREDITS: { name: string; author: string; license: string; url?: string }[] = [
  ...(gen.ccby as { name: string; author: string; license: string; url?: string }[]),
  { name: '물고기 대부분', author: 'ffish.asia / floraZia.com', license: 'CC0 (표기 의무 없음, 감사 표기)', url: 'https://sketchfab.com/ffishAsia-and-floraZia' },
  { name: '청어·쏨뱅이·참복', author: 'CodePawl (world-fish-glb)', license: 'CC0 (표기 의무 없음, 감사 표기)', url: 'https://huggingface.co/datasets/codepawl/world-fish-glb' },
  { name: '벵에돔·대구·전갱이·숭어·보리멸·임연수어(실물 스캔)', author: 'ffish.asia / floraZia.com', license: 'CC0 (표기 의무 없음, 감사 표기)' },
  { name: '밍크고래', author: 'Innerscene Corp', license: 'CC0 (표기 의무 없음, 감사 표기)' },
  { name: '상어·다랑어·오징어·고래 일부, 배·소품', author: 'Mint (mint.gg)', license: 'CC0 (표기 의무 없음, 감사 표기)', url: 'https://mint.gg/free-3d-models' },
  ...((gen.unknown as string[]).length ? [{ name: '라이선스 원문 확인 중: ' + (gen.unknown as string[]).map(id => ({ gapo: '갑오징어', gosangeo: '고래상어' } as any)[id] || id).join('·'), author: '출처 페이지 확인 전 — 판매용 빌드 제외 대상', license: '확인 중' }] : []),
  { name: '효과음 (던지기·입질·릴·파도 등)', author: 'ElevenLabs Sound Effects로 직접 제작', license: '제작자 소유, 표기 의무 없음' },
  { name: '캐스팅 동작', author: 'Quaternius', license: 'CC0 (표기 의무 없음, 감사 표기)', url: 'https://quaternius.itch.io/universal-animation-library-2' },
];
