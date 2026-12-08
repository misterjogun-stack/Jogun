# MixLab 홍보 영상 (15초, 1080x1920, 30fps)

결과물: `../mixlab-reel-15s.mp4`

1. 앱 폴더(`dye-calc`)에서 `python3 -m http.server 8765`를 켠다.
2. `node rec.js`: 앱을 가짜 시계로 한 프레임씩 돌리며 캡처 (`app/`, `rec.json`). 결과가 늘 같다.
3. `node render.js check`로 대표 시점을 확인하고, `node render.js all`로 450프레임을 만든다 (`frames/`).
4. `python3 sfx.py`로 효과음을 합성하고 약 -20 LUFS로 맞춘다.
5. `ffmpeg -framerate 30 -i frames/f%05d.png -i sfx2.wav -c:v libx264 -crf 17 -pix_fmt yuv420p -c:a aac -shortest -movflags +faststart mixlab-reel-15s.mp4`

구성: 도입 "염색약 비율, 아직도 계산기로?"(0~2.9초) → 실제 앱 조작(총량 90g, 그레이 2배, 첨가제 10%) → 결과 강조 → MixLab 로고.
배경 음악은 넣지 않았다. 인스타그램에 올릴 때 음악 스티커로 10~20% 음량으로 얹는다.
