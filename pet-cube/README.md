# 펫 큐브 웹 버전

화면 속 반려동물이 이름을 부르면 고개를 갸웃하고, "손" 하면 손을 주는 웹앱이에요.
[tech-bgs/pet-cube](https://github.com/tech-bgs/pet-cube)(ESP32 보드 + 크리스탈 큐브 + 맥)의 흐름을 그대로 옮겨서, **부품 없이 휴대폰이나 PC 브라우저만으로** 돌아가게 만들었어요.

- 처음에는 코드로 그린 강아지가 움직여요.
- 우리 아이 동작 영상을 넣으면 그 영상으로 바뀌어요.
- 휴대폰 화면 위에 크리스탈 큐브를 올리면 큐브 속에 떠 있는 것처럼 보이게 하는 **큐브 모드**가 있어요.

## 이렇게 말해요

"희동아 손"처럼 이름 다음에 말해도 되고, "손"만 말해도 돼요. 이름을 꼭 불러야 움직이게 하려면 설정 → 이름에서 '이름 없이 "앉아"만 해도 알아듣기'를 꺼요.
음성 인식이 자주 다르게 받아 적는 말(앉아 → 안자·안아, 엎드려 → 업드려, 점프 → 점푸 등)도 알아들어요. 말하면 화면 아래에 들린 말과 한 일이 함께 나와요.

| 말하기 | 반응 |
|---|---|
| (이름) | 서 있으면 갸웃, 앉아 있거나 자고 있으면 일어나서 반겨요 |
| 손 / 앉아 / 엎드려 / 점프 | 그 동작을 해요 |
| 일어나 | 앉아 있거나 자고 있으면 일어나요 |
| 자자 / 잘 자 | 한 바퀴 돌고 누워서 자요 |
| 예쁘다 / 착하다 / 사랑해 | 폴짝폴짝 반겨요 |
| 산책 가자 | 걸어 나가서 풀밭을 가로질러 걷고 돌아와요 |
| 보고 싶어 | 멀리서 달려와 화면 밖으로 뛰쳐나와 크게 반가워해요 |
| (가만히 두기) | 40초 뒤 앉고, 2분 뒤 누워서 자요 (설정에서 바꿀 수 있어요) |

아래 버튼으로 말하지 않고도 시험할 수 있어요.

## 쓰는 법

1. 주소를 열고 아이 이름을 넣어요.
2. 위의 **듣기 시작**을 누르고 마이크를 허용해요.
3. 이름을 불러 보세요. 들린 말이 화면 아래에 잠깐 나와요.

음성 인식이 이름을 자꾸 다르게 알아들으면, **설정 → 이름**에 그 말도 쉼표로 함께 넣어요. 예: `희동, 히동, 이동아`

### 되는 곳

| 기기 | 브라우저 | 음성 |
|---|---|---|
| 안드로이드 | 크롬 | 돼요 |
| 아이폰·아이패드 | 사파리 | 돼요 (iOS 14.5 이상, 가끔 다시 눌러야 해요) |
| PC·맥 | 크롬, 엣지, 사파리 | 돼요 |
| 그 밖 | 파이어폭스 등 | 안 돼요. 버튼으로만 시험해요 |

- 마이크는 **https 주소**나 내 컴퓨터(`localhost`)에서만 켜져요. 파일을 더블클릭해서 열면 버튼만 돼요.
- 브라우저 음성 인식은 소리를 브라우저 회사(구글·애플) 서버로 보내 글자로 바꿔요. 그래서 인터넷이 필요해요.
- 이름·설정·영상은 이 기기의 브라우저에만 저장돼요. 이 앱이 따로 서버로 보내는 건 없어요.

## 내 아이 영상 넣기

**설정 → 내 아이 영상**에서 동작마다 영상을 하나씩 넣어요. **서서 숨쉬기**만 있으면 영상으로 바뀌고, 없는 동작은 비슷한 영상으로 대신해요.

영상 만드는 요령 (원본과 같아요)
- **검은 배경**, **고정된 카메라**로 만들어요. 검은 부분은 화면에서 비쳐 보여서 배경이 없는 것처럼 보여요.
- 정면을 보는 같은 자세로 **시작하고 끝나게** 해요. 그래야 동작이 바뀔 때 튀지 않아요.
- 길이는 2~5초, 크기는 한 개에 80MB 이하.
- 먼저 반려동물 사진으로 캐릭터 이미지를 만들고(검은 배경, 정면, 서 있는 자세), 그 이미지에서 동작 영상을 하나씩 만들면 모습이 일정해요.

| 자리 | 내용 | 영상 문구 예시 (AI 영상 도구에 붙여 넣기) |
|---|---|---|
| 서서 숨쉬기 (꼭 필요) | 기본 자세 | The dog stands still facing the camera, breathing gently. Static camera, pure black background. |
| 꼬리 흔들기 | 서서 꼬리만 | Same pose, the dog wags its tail happily. Static camera, pure black background. |
| 고개 갸웃 | 이름 부를 때 | The dog tilts its head to one side curiously, then returns to the starting pose. |
| 앉기 | 서 → 앉음 | The dog sits down from standing, ending seated facing the camera. |
| 앉아서 쉬기 | 앉은 채 숨쉬기 | The dog stays seated, breathing gently, blinking. |
| 일어서기 | 앉음 → 서 | The seated dog stands up, ending in the starting standing pose. |
| 돌고 누워 잠들기 | 자자 | The dog turns around once in place, lies down and closes its eyes. |
| 누워 자기 | 자는 중 반복 | The dog sleeps lying down, breathing slowly. |
| 깨서 일어서기 | 자다 깸 | The sleeping dog opens its eyes, stretches and stands up facing the camera. |
| 손 | 손 | The dog lifts one front paw toward the camera, then puts it down. |
| 엎드려 | 엎드려 | The dog lies down flat, then stands back up. |
| 점프 | 점프 | The dog jumps up in place and lands in the starting pose. |
| 폴짝폴짝 반기기 | 예쁘다 | The dog hops happily in place, wagging its tail. |
| 걸어 나가기 | 산책 가자 | The dog turns and walks out of frame to the right. Ends on an empty black frame. |
| 걸어 들어오기 | 산책 끝 | The dog walks in from the left and stops in the center facing the camera. |
| 달려와 뛰어들기 | 보고 싶어 | The dog runs from far away toward the camera and leaps past it. |
| 산책 걷기 (옆모습) | 산책 중 | Side view, the dog walks in place, smooth looping steps. |
| 튀어나와 반기기 | 보고 싶어 다음 | The dog jumps toward the viewer excitedly, very happy, close-up. |

영상은 크롬이면 mp4·webm 모두, 사파리면 mp4(H.264)가 잘 돼요.

## 크리스탈 큐브로 보기

빔스플리터 크리스탈 큐브(한 변 4~5cm)를 휴대폰 화면 위에 올리면 큐브 속에 아이가 떠 있는 것처럼 보여요.

1. **설정 → 크리스탈 큐브**에서 크기와 세로 위치를 큐브 놓을 자리에 맞춰요.
2. **큐브 모드 켜기**를 누르면 검은 화면에 아이만 남아요. 큐브는 좌우가 뒤집혀 보여서 미리 뒤집어 둬요(`좌우 뒤집기`).
3. 화면을 한 번 누르면 아래에 **큐브 모드 끝내기**가 잠깐 나와요.
4. 듣기를 켜 두면 큐브 모드에서도 말을 알아들어요. 화면이 꺼지지 않게 해 둬요(지원하는 브라우저에서).

화면 밝기를 최대로 하고 방을 어둡게 하면 더 또렷해요.

## 폴더

```
pet-cube/
  index.html        화면
  style.css         모양
  app.js            이름 듣기, 명령어, 앉기·자기 흐름, 설정, 큐브 모드
  pet-svg.js        코드로 그린 기본 강아지와 동작
  pet-video.js      내 아이 영상으로 움직이기, 영상 저장(IndexedDB)
  sw.js             오프라인용 (한 번 열면 화면은 인터넷 없이도 떠요)
  manifest.webmanifest, icon*.png, icon.svg   홈 화면에 추가할 때 아이콘
```

빌드 없이 정적 파일 그대로 올리면 돼요.

### 내 컴퓨터에서 열기

```bash
cd pet-cube
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000
```

### 인터넷에 올리기 (Vercel)

Vercel에서 새 프로젝트를 만들고 이 저장소를 연결한 뒤 **Root Directory**를 `pet-cube`로, 빌드 명령은 비워 두면 돼요. https 주소가 생기면 휴대폰에서도 마이크가 켜져요.

## 원본과 다른 점

| | 원본 (tech-bgs/pet-cube) | 이 웹 버전 |
|---|---|---|
| 필요한 것 | ESP32 보드, 크리스탈 큐브, 맥 | 브라우저 (큐브는 선택) |
| 음성 인식 | 맥 내장 음성 인식 | 브라우저 음성 인식 |
| 캐릭터 | AI로 만든 영상 17개 필수 | 기본 그림 강아지, 영상은 넣고 싶은 만큼 |
| 산책·보고 싶어 | 보드에서 나와 맥 화면으로 | 같은 화면 안에서 풀밭 산책, 크게 튀어나오기 |

이름을 듣는 방법(이름과 명령이 따로 들려도 3초 안이면 이어서 처리, 모르는 말엔 갸웃), 앉기·자기 시간, 명령어 목록은 원본 `mac/PetVoice.swift`의 흐름을 그대로 따랐어요.

## 출처

- 원본 아이디어와 동작 흐름: [tech-bgs/pet-cube](https://github.com/tech-bgs/pet-cube) (MIT 라이선스, Copyright (c) 2026 방구석 테크랩). 원본 Swift 코드의 듣기·명령 흐름과 영상 요령을 자바스크립트 웹앱으로 옮겨 새로 작성했어요. 원본 라이선스 전문은 `LICENSE-pet-cube`에 있어요.
- 기본 강아지 그림은 이 폴더에서 코드로 직접 그렸어요.
