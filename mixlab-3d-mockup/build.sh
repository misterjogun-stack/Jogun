#!/bin/sh
# main.js(three.js 포함)를 한 파일로 묶어 template.html 안에 넣는다 → mockup-3d.html
set -e
cd "$(dirname "$0")"
[ -d node_modules/three ] || npm i --no-save three@0.187.0 esbuild@0.25
npx esbuild main.js --bundle --minify --format=iife --target=es2019 --outfile=bundle.js
python3 -c "t=open('template.html').read(); b=open('bundle.js').read().replace('</script','<\\\\/script'); open('mockup-3d.html','w').write(t.replace('/*BUNDLE*/',b))"
rm bundle.js
