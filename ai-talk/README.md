# AI 단톡방

여러 AI(Gemini · GPT · Claude)를 팀원처럼 한 방에 모아 대화하는 앱입니다. 디자인은 제로밸런스와 같은 네이비 히어로 · 화이트 카드 · 블루 포인트 스타일입니다.

## 쓰는 법

- `index.html` 하나로 동작합니다. 파일을 브라우저로 바로 열어도 되고, 이 폴더를 그대로 Vercel·Netlify 같은 정적 호스팅에 올려도 됩니다(빌드 없음).
- https 주소에 올리면 홈 화면에 추가(PWA)와 오프라인 열기가 됩니다(`sw.js`, `manifest.webmanifest`).
- 키가 없으면 데모 답변으로 동작합니다. 설정 → AI 연결에 무료 Gemini 키(aistudio.google.com/apikey)를 넣으면 진짜 AI가 답합니다.

## 데이터

- 대화 · 팀원 · 키 · PIN 은 모두 브라우저 저장소(localStorage)에만 있고, 서버로 보내지 않습니다. AI 요청은 이 기기에서 각 AI 회사로 바로 갑니다.
- 저장 키(`sps.ai_talk.*`)는 예전 'AI 단톡방' 단일 파일과 같습니다. 같은 주소에 올리면 기록이 이어지고, 예전 백업 파일(.json)도 그대로 불러올 수 있습니다.
- 예전 기본 모델(gemini-2.5-flash, claude-sonnet-4 등)은 처음 열 때 한 번 지금 이름으로 바뀝니다.

## 모델 이름

AI 회사들이 모델 이름을 자주 바꿉니다. 팀원 편집의 **내 키로 모델 목록 불러오기**를 누르면 그 키로 쓸 수 있는 모델 목록을 받아 고를 수 있습니다. 기본값은 `index.html` 의 `MODELS` 에서 바꿉니다.

## 파일

```
index.html              앱 전체 (HTML · CSS · JS 한 파일)
manifest.webmanifest    홈 화면 추가 정보
sw.js                   오프라인용 서비스 워커 (AI 요청은 건드리지 않음)
icon-*.png, favicon-32.png
vercel.json             sw.js 캐시 헤더
```
