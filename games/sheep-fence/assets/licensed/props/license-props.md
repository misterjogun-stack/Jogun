# 목장 강아지 게임 — 들판 아이템 + 꾸미기 소품 라이선스

- 스타일: 둥글고 귀여운 로우폴리 (실사 제외)
- 라이선스: CC0 1.0 또는 CC BY 3.0만 사용. NC(상업용 불가) 없음. 전부 무료, 각 5MB 이하.
- 검증: 7개 파일 모두 GLB 매직 바이트(`glTF`) 확인, 외부 텍스처 참조 없음(자체 완결형).
- 주의: 파일마다 원본 스케일이 크게 다름(Quaternius는 노드 스케일 포함 극소, 일부 Poly by Google은 대형 단위). 게임 삽입 시 바운딩박스 기준 스케일 정규화 필요.

| 파일명 | 원본 모델 / 작가 | 출처 URL | 라이선스 | 라이선스 페이지 | 정확/대체 | 크기 |
|---|---|---|---|---|---|---|
| 01_뼈다귀.glb | Bone / Quaternius | https://poly.pizza/m/uMs0lDp1u3 | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | 정확 | 17,192 B (304 tris) |
| 02_소방울.glb | Cowbell / Poly by Google | https://poly.pizza/m/6M8gKV365Cz | CC BY 3.0 | https://creativecommons.org/licenses/by/3.0/ | 정확 | 11,316 B (246 tris) |
| 03_허수아비.glb | Scarecrow / Poly by Google | https://poly.pizza/m/7qFs_DjjuVp | CC BY 3.0 | https://creativecommons.org/licenses/by/3.0/ | 정확 | 446,408 B (2,185 tris) |
| 04_밀짚모자.glb | Sombrero / hat_my_guy | https://poly.pizza/m/CxDnECpFJH | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | 대체 (솜브레로형 챙모자, 밀짚톤) | 186,244 B (2,344 tris) |
| 05_리본.glb | Bowtie / jeremy | https://poly.pizza/m/fQGdyazJ-2m | CC BY 3.0 | https://creativecommons.org/licenses/by/3.0/ | 대체 (보타이형 빨간 리본, 머리/목 착용용) | 6,964 B (104 tris) |
| 06_선글라스.glb | Sunglasses / J-Toastie | https://poly.pizza/m/jfVp7cW8E5 | CC BY 3.0 | https://creativecommons.org/licenses/by/3.0/ | 정확 | 28,392 B (382 tris) |
| 07_왕관.glb | Crown / Quaternius | https://poly.pizza/m/i0PZVuVlYv | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ | 정확 | 47,620 B (840 tris) |

## CC BY 크레딧 표기 문구 (게임 크레딧에 그대로 사용)

- `"Cowbell" by Poly by Google (https://poly.pizza/m/6M8gKV365Cz), licensed under CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/).`
- `"Scarecrow" by Poly by Google (https://poly.pizza/m/7qFs_DjjuVp), licensed under CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/). Modified: embedded texture downscaled from 2048×2048 to 512×512 to reduce file size (original 4,549,888 B).`
- `"Bowtie" by jeremy (https://poly.pizza/m/fQGdyazJ-2m), licensed under CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/).`
- `"Sunglasses" by J-Toastie (https://poly.pizza/m/jfVp7cW8E5), licensed under CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/).`

CC0 3종(뼈다귀·밀짚모자·왕관)은 크레딧 의무 없음. 출처는 위 표에 기록함.

## 수정 사항

- 03_허수아비.glb만 수정함: 내장 텍스처 2048×2048 PNG(4.39MB)를 512×512로 축소해 4,549,888 B → 446,408 B. 메시·형태 변경 없음. 나머지 6종은 원본 그대로.

## 제외 목록 (넣지 않음)

- Mint(mint.gg) 실사 모델 전부 (뼈다귀·소방울·허수아비·밀짚모자·리본·선글라스·왕관): CC0였으나 실사 스타일이라 조건 변경으로 제외.
- Aviator sunglasses / Poly by Google (https://poly.pizza/m/0Wsi-ygmiIX, CC BY 3.0): 6,884 tris로 무거워 J-Toastie 선글라스(382 tris)로 교체.
- Cow bell / Poly by Google (https://poly.pizza/m/fV2smrXzOeP, CC BY 3.0): 좌표 스케일이 비정상적으로 커서 제외, 다른 Cowbell 채택.
- Blue ribbon / Poly by Google (https://poly.pizza/m/a_Losd2SuTZ, CC BY 3.0): 인식 리본(루프형)이라 꾸미기 리본으로 부적합, 보타이형으로 대체.
- A Simple Bow / Liam Hardy (https://poly.pizza/m/6xa4ltietca, CC BY 3.0): 재질이 많고 반투명 요소가 있어 제외.
- bamboo hat / Republic Clone (https://poly.pizza/m/9xm5jS34YV8, CC BY 3.0), Cowboy Hat / J-Toastie (https://poly.pizza/m/jcXfae4GiZ, CC BY 3.0): 밀짚모자 대체 후보였으나 솜브레로(CC0, 챙 넓고 밀짚톤)가 더 가까워 제외.
- Kenney Aid Sunglasses (Mini Characters, CC0): GLB가 외부 colormap.png 텍스처에 의존해 단품 자체 완결이 아니므로 제외.
