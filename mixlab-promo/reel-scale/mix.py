# 목소리(ElevenLabs JOGUN 목소리)를 문장마다 잘라 장면 시각에 놓고, 효과음을 낮춰 섞는다.
# 사용: python3 mix.py voice/takeA.mp3
import subprocess, sys

src = sys.argv[1]
DUR = 12.3
PAD = 0.0  # 자르는 구간에 이미 여유를 넣었다

# (원본에서 자를 구간, 영상에 놓을 시각)
# 구간은 녹음에서 실제로 쉬는 곳(-40dB 아래가 0.08초 이상)을 찾아 정했다
LINES = [
    ((0.00, 2.60), 0.15),   # 약 하나 넣을 때마다, 저울 영 맞추세요?
    ((3.10, 4.88), 3.55),   # 볼 올리고, 영은 한 번만.   (저울로 넣기를 누른 직후)
    ((5.39, 7.42), 5.75),   # 화면에 뜬 숫자까지만 부으면 끝.  ('끝'이 310g이 뜨는 7.8초 무렵)
    ((7.97, 9.62), 9.75),   # 믹스랩, 저울로 넣기. (로고)
]

# 한 번에 다 섞으면(ffmpeg 6.1) 맨 마지막 문장이 빠지는 일이 있어서, 세 단계로 나눠 파일로 만든다.
def ff(*args):
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *args], check=True)

# 1) 문장을 잘라 제자리에 놓기
parts = []
for i, ((a, b), at) in enumerate(LINES):
    a = max(0, a - PAD)
    b = b + PAD
    ms = int(at * 1000)
    parts.append(
        f"[0:a]atrim={a}:{b},asetpts=PTS-STARTPTS,afade=t=in:d=0.02,afade=t=out:st={b - a - 0.04}:d=0.04,adelay={ms}|{ms}[v{i}]"
    )
labels = ''.join(f'[v{i}]' for i in range(len(LINES)))
ff('-i', src, '-filter_complex', ';'.join(parts) + f";{labels}amix=inputs={len(LINES)}:normalize=0,apad,atrim=0:{DUR}[o]",
   '-map', '[o]', '-ar', '48000', 'voice_raw.wav')
# 2) 목소리 다듬기
ff('-i', 'voice_raw.wav', '-af', 'highpass=f=80,acompressor=threshold=-20dB:ratio=3:attack=5:release=80,loudnorm=I=-16:TP=-2',
   '-ar', '48000', 'voice.wav')
# 3) 효과음은 목소리 밑으로 (-9dB)
ff('-i', 'voice.wav', '-i', 'sfx2.wav', '-filter_complex',
   f"[1:a]volume=-9dB,apad,atrim=0:{DUR}[fx];[0:a]apad,atrim=0:{DUR}[vo];[vo][fx]amix=inputs=2:normalize=0,alimiter=limit=0.84[out]",
   '-map', '[out]', '-ar', '48000', '-ac', '2', 'mix.wav')
print('mix.wav ok')
