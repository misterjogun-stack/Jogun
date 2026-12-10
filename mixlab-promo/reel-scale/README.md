# MixLab "저울로 넣기" 홍보 영상 (1080x1920, 30fps, 12.3초)

결과물
- `../mixlab-reel-scale.mp4`: 조군 목소리(ElevenLabs JOGUN 목소리) 내레이션
- `../caption-scale.txt`: 릴스 본문 글과 해시태그

대본
1. 약 하나 넣을 때마다, 저울 영 맞추세요? (머릿속 계산 33.3 + 66.7 + 10에 줄 긋기)
2. 볼 올리고, 영은 한 번만. ("저울로 넣기"를 누르고 저울 화면을 확대)
3. 화면에 뜬 숫자까지만 부으면 끝. (100 → 110 → 310g, "다 넣었어요")
4. 믹스랩, 저울로 넣기. (로고)

만드는 법은 `../reel/README.md`와 같다. 이 폴더의 파일로 바꿔 쓴다.
1. 앱 폴더(`dye-calc`)에서 `python3 -m http.server 8765`를 켠다.
2. `node rec.js`: 배합(100g, 브라운 1, 그레이 2, 틴트 10%, 산화제 1:2)을 넣은 앱을 한 프레임씩 녹화해 `app/`과 `rec.json`을 만든다.
3. `node render.js check`로 대표 시점을 보고, `node render.js all`로 `frames/`를 만든다.
4. `python3 sfx.py`로 효과음 `sfx_raw.wav`를 만들고, `loudnorm=I=-20:TP=-2:LRA=11,alimiter=limit=0.79`로 `sfx.wav`, `volume=-2.1dB`로 `sfx2.wav`를 만든다.
5. `python3 mix.py voice/takeA.mp3`로 목소리와 효과음을 섞는다(`mix.wav`).
6. `ffmpeg -framerate 30 -i frames/f%05d.png -i mix.wav -c:v libx264 -crf 17 -pix_fmt yuv420p -c:a aac -shortest -movflags +faststart mixlab-reel-scale.mp4`
