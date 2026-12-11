# 바다 손맛 — 한국 선상낚시 시뮬레이터

모바일 1인칭 3D 바다낚시 게임 (Three.js + TypeScript + Vite). 화면 문구는 모두 한국어입니다.

- 어종 23종 · 포인트 8곳 · 장비 11칸 · 미션 15개
- 기록은 사용자 기기의 브라우저 저장소(localStorage, 키 `sonmat_sea_save`)에만 저장됩니다.

## 폴더 구성

```
sonmat/                 ← Vercel 배포 폴더 (Root Directory), 빌드: npm run build → dist/
  index.html            화면 틀
  src/main.ts           게임 루프 · 출조 · 랜딩 · 보상
  src/sim/fishing.ts    채비 · 입질 · 챔질 · 파이팅 물리
  src/data/             어종 · 포인트 · 장비 · 미션 데이터
  src/gfx/              바다·하늘 셰이더, 배, 손·로드·릴, 물고기 모델
  src/ui/               HUD(조작 패드·장력계·어군탐지기), 메뉴 화면
  src/core/             날씨·물때·수온, 저장, 소리
  public/               앱 아이콘 · manifest.webmanifest · sw.js(오프라인 캐시)
  tools/inline.py       파일 1개짜리 index.html 만들기 (빌드 후 실행)
  tools/make_icons.py   앱 아이콘 다시 그리기 (cairocffi 필요)
```

## 수정과 빌드

```bash
cd sonmat
npm install
npm run dev        # 개발 서버
npm run build      # dist/ 생성
python3 tools/inline.py dist single/index.html   # (선택) 단일 파일
```

## 홈 화면 설치 (PWA)

- 아이폰: Safari → 공유 → 홈 화면에 추가 / 안드로이드: Chrome → 앱 설치
- 게임 파일을 바꾸면 `public/sw.js` 의 `CACHE` 이름(sonmat-v1)을 올려야 설치된 앱이 새 버전을 받습니다.

## 배포

- Vercel 프로젝트: `sonmat-sea-fishing` (Root Directory: `sonmat`, 프레임워크: Vite)
- 이 폴더가 바뀌지 않은 커밋은 빌드를 건너뜁니다.
- 금지체장은 2024년 수산자원관리법 시행령 기준입니다. 규정이 바뀌면 `src/data/species.ts` 를 고칩니다.
