# 목소리(ElevenLabs JOGUN 목소리, take A)를 문장마다 잘라 장면 시각에 놓고, 효과음을 낮춰 섞는다.
# 사용: python3 mix.py voice/takeA.mp3
import subprocess, sys

src = sys.argv[1]
DUR = 15.0
PAD = 0.0  # 자르는 구간에 이미 여유를 넣었다

# (원본에서 자를 구간, 영상에 놓을 시각)
# 구간은 녹음에서 실제로 쉬는 곳(-40dB 아래가 0.08초 이상)을 찾아 정했다
LINES = [
    ((0.00, 2.55), 0.15),   # 염색약 비율, 아직도 계산기로 하세요?
    ((3.03, 4.52), 3.25),   # 총량 90그램 넣고   (9, 0, 완료를 누르는 동안)
    ((4.55, 5.50), 5.35),   # 몇 배인지 톡       ('톡'이 6.11초: 2배를 누르는 6.2초 무렵)
    ((5.99, 7.41), 6.80),   # 첨가제 퍼센트도 톡 ('톡'이 8.02초: 10%를 누르는 8.0초)
    ((7.91, 9.47), 9.70),   # 섞을 양이 한눈에 나와요 (결과 강조 9.8초)
    ((9.71, 10.30), 12.85), # 믹스랩. (로고). 뒤의 "프로필 링크" 문장은 뺐다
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
