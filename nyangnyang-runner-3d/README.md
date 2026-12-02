# 냥냥 러너 3D

고양이가 3D 거실 복도를 달리며 장애물을 피하고 생선을 모으는 캐주얼 액션 게임입니다. 빌드 과정 없는 정적 사이트(Three.js r170)입니다.

- 조작: ← → 차선 이동, Space/↑ 점프(2단), ↓ 숙이기, P 일시정지. 휴대폰은 화면을 쓸어서 움직입니다.
- 저장: 이름, 털색, 얼굴 사진, 최고 점수는 브라우저(localStorage)에만 저장됩니다. 사진은 서버로 보내지 않습니다.
- 로컬 실행: 이 폴더에서 `python3 -m http.server` 후 http://localhost:8000 (ES 모듈이라 file:// 로는 열리지 않습니다).
- 배포: Vercel에서 Root Directory를 `nyangnyang-runner-3d`로 두고, Framework는 Other, 빌드 명령 없음.
- `vendor/three.module.min.js`는 three@0.170.0 (MIT, 라이선스는 `vendor/three.LICENSE`).
