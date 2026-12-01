import sys

src_path, layer_path, out_path = sys.argv[1], sys.argv[2], sys.argv[3]
s = open(src_path, encoding="utf-8").read()
layer = open(layer_path, encoding="utf-8").read()

def rep(old, new, label):
    global s
    c = s.count(old)
    if c != 1:
        sys.exit(f"[FAIL x{c}] {label}")
    s = s.replace(old, new)
    print("[ok]", label)

# 1) 편집용: 잠금 화면 건너뛰기
rep("  function lkUnlockedBefore() {\n",
    "  function lkUnlockedBefore() {\n    return true; /* 편집 모드: 잠금 없음 */\n", "잠금 건너뛰기")

# 2) 편집 층이 앱을 다시 그릴 수 있게 고리 하나
rep("  function openStep(i, push) {\n",
    "  window.__permRerender = function () {\n"
    "    buildHome();\n"
    "    if (current >= 0) renderStep(current);\n"
    "    else if (current === -2) { el('cheatBody').innerHTML = renderCheat(); cheatBuilt = true; }\n"
    "    else cheatBuilt = false;\n"
    "  };\n"
    "  window.__permHome = function () { buildHome(); cheatBuilt = false; };\n\n"
    "  function openStep(i, push) {\n", "다시 그리기 고리")

# 3) 아티팩트 페이지 형식: 문서 껍데기 벗기기 + 글꼴
rep("<!DOCTYPE html>\n", "", "doctype")
rep('<html lang="ko">\n', "", "html 열기")
rep("<head>\n", "", "head 열기")
rep("</head>\n", "", "head 닫기")
rep("<body>\n", "", "body 열기")
rep('<title>JOGUN · 펌 바이블</title>\n',
    '<title>펌 바이블 편집 모드</title>\n<meta name="claude:viewport-fit-sides" content="cover">\n'
    '<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">\n',
    "제목·글꼴")
tail = "</body>\n</html>"
if not s.rstrip().endswith(tail):
    sys.exit("[FAIL] tail")
s = s.rstrip()[: -len(tail)] + layer + "\n"
print("[ok] 편집 층 붙이기")
open(out_path, "w", encoding="utf-8").write(s)
print("written", out_path, len(s.encode()) // 1024, "KB")
