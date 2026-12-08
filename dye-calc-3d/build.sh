#!/bin/sh
# stage3d.src.js(three.js 포함)를 한 파일로 묶어 앱 폴더에 넣는다 → ../dye-calc/stage3d.js
set -e
cd "$(dirname "$0")"
[ -d node_modules/three ] || npm i --no-save three@0.187.0 esbuild@0.25
npx esbuild stage3d.src.js --bundle --minify --format=iife --target=es2019 --legal-comments=none \
  --banner:js="/* MixLab 3D 시험관. 원본: dye-calc-3d/stage3d.src.js (three.js, MIT License) */" \
  --outfile=../dye-calc/stage3d.js
