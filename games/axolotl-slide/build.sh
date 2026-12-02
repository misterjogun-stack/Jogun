#!/bin/sh
# 우파루파 물미끄럼: src/와 three.js를 한 개의 HTML 파일(index.html)로 합칩니다.
set -e
cd "$(dirname "$0")"
{
  cat src/head.html
  printf '<script>\n'; cat ../axolotl-island/vendor/three-r152.min.js; printf '\n</script>\n'
  printf '<script>\n'; cat ../shared/miniature.js; printf '\n</script>\n'
  printf '<script>\n'; cat src/game.js; printf '\n</script>\n</body>\n</html>\n'
} > index.html
echo "built index.html ($(wc -c < index.html) bytes)"
