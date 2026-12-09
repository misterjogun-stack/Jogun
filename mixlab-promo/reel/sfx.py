# 효과음을 직접 합성해 시점표대로 한 트랙에 섞는다 (저작권 없음)
import numpy as np, wave

SR = 48000
DUR = 16.3
rng = np.random.default_rng(7)
track = np.zeros(int(SR * DUR))


def add(sig, at, gain=1.0):
    i = int(at * SR)
    j = min(len(track), i + len(sig))
    track[i:j] += sig[: j - i] * gain


def env(n, attack=0.004, decay=0.15):
    t = np.arange(n) / SR
    a = np.clip(t / attack, 0, 1)
    return a * np.exp(-t / decay)


def glass(freq, dur=0.35, gain=0.5):
    # 앱의 유리 소리와 같은 꼴: 기본음 + 2.76배 배음, 살짝 맥놀이
    n = int(SR * dur)
    t = np.arange(n) / SR
    s = np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(2 * np.pi * freq * 2.76 * t) * np.exp(-t / (dur * 0.25))
    s += 0.15 * np.sin(2 * np.pi * freq * 1.003 * t)
    return s * env(n, 0.003, dur * 0.32) * gain


def click(pitch=1.0, gain=0.5):
    # 계산기 버튼: 짧은 잡음 + 공진 (누름 + 뗌)
    n = int(SR * 0.06)
    noise = rng.standard_normal(n)
    t = np.arange(n) / SR
    body = np.sin(2 * np.pi * 1700 * pitch * t) * np.exp(-t / 0.008)
    press = (noise * np.exp(-t / 0.004) * 0.6 + body) * gain
    rel = np.zeros(int(SR * 0.09))
    rel[int(SR * 0.05):int(SR * 0.05) + n // 2] = press[: n // 2] * 0.35
    out = np.zeros(len(rel))
    out[:n] += press
    return out + rel


def tick(gain=0.18, pitch=1.0):
    n = int(SR * 0.025)
    t = np.arange(n) / SR
    s = rng.standard_normal(n) * np.exp(-t / 0.003) * 0.5 + np.sin(2 * np.pi * 2600 * pitch * t) * np.exp(-t / 0.005)
    return s * gain


def whoosh(dur=0.45, gain=0.25, up=True):
    n = int(SR * dur)
    noise = rng.standard_normal(n)
    # 간단한 대역 필터: 이동 평균 두 번의 차 (저역 제거) 후 부드러운 엔벨로프
    k1 = np.convolve(noise, np.ones(6) / 6, 'same')
    k2 = np.convolve(noise, np.ones(40) / 40, 'same')
    band = k1 - k2
    x = np.linspace(0, 1, n)
    e = np.sin(np.pi * x) ** 2
    return band * e * gain * 2.2


# ---- 도입: 글자가 찍힐 때 톡톡
def type_times(n, a):
    d = min(0.8, max(0.45, n * 0.03))
    return [a + d * k / n for k in range(n)]

for i, at in enumerate(type_times(6, 0.2) + type_times(8, 0.75)):
    add(tick(0.16, 0.9 + 0.2 * ((i * 37) % 7) / 7), at)
add(whoosh(0.22, 0.18), 2.04)            # 계산식에 줄 긋기

# ---- 폰 등장, 확대, 축소, 퇴장
add(whoosh(0.5, 0.3), 2.6)
add(whoosh(0.45, 0.22), 4.8)
add(whoosh(0.45, 0.18), 11.85)
add(whoosh(0.5, 0.22), 12.3)

# ---- 앱 조작 (녹화 시각 + 3초)
add(click(1.0, 0.55), 3.6)                # 9
add(click(0.93, 0.55), 3.95)              # 0
add(glass(784, 0.22, 0.32), 4.4)          # 완료: 딩동
add(glass(1175, 0.45, 0.32), 4.49)
add(glass(2093, 0.35, 0.16), 5.5)         # 시험관 고르기: 짤랑
add(glass(3136, 0.25, 0.08), 5.54)
add(glass(494, 0.42, 0.38), 6.2)          # 2배: 팅
add(glass(2093, 0.35, 0.16), 7.3)
add(glass(3136, 0.25, 0.08), 7.34)
add(glass(494, 0.42, 0.38), 8.0)          # 10%
add(glass(1319, 0.5, 0.26), 9.8)          # 결과 강조

# ---- 마무리: 화음
for f, d in ((784, 0), (988, 0.08), (1175, 0.16), (1568, 0.24)):
    add(glass(f, 0.9, 0.22), 12.85 + d)

track /= max(1e-9, np.abs(track).max()) * 1.05
pcm = (np.clip(track, -1, 1) * 32767).astype(np.int16)
stereo = np.repeat(pcm[:, None], 2, axis=1)
with wave.open('sfx_raw.wav', 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(stereo.tobytes())
print('ok', len(track) / SR)
