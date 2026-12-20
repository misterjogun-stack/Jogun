// public/models/*.glb 안의 asset.extras(author/license)를 읽어 크레딧 데이터를 자동으로 만든다.
// CC BY 모델은 작가 표기가 의무이므로, 모델을 추가하면 빌드 때 자동으로 크레딧 화면에 들어간다.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
const dir = new URL('../public/models/', import.meta.url);
const KO = { hwangsaechi: '황새치', hongeo: '홍어(가오리)', gaebokchi: '개복치', baeksang: '백상아리', squidboat: '오징어잡이 배', dipnet: '뜰채' };
const rows = [];
let cc0 = 0, unknown = [];
for (const f of readdirSync(dir).filter(f => f.endsWith('.glb')).sort()) {
  const d = readFileSync(new URL(f, dir)); const l = d.readUInt32LE(12);
  const a = JSON.parse(d.subarray(20, 20 + l).toString('utf8')).asset || {}; const e = a.extras || {};
  const id = f.replace('.glb', ''); const lic = String(e.license || ''); const au = String(e.author || a.copyright || '');
  if (/CC-BY/i.test(lic)) { const m = au.match(/^(.*?)\s*\((https?:[^)]+)\)/); rows.push({ id, name: KO[id] || id, author: (m ? m[1] : au).trim(), license: 'CC BY 4.0', url: m ? m[2] : undefined }); }
  else if (/CC0/i.test(lic + au)) cc0++;
  else unknown.push(id);
}
writeFileSync(new URL('../src/data/credits.gen.json', import.meta.url), JSON.stringify({ ccby: rows, cc0, unknown }, null, 1));
console.log('credits: CC BY', rows.length, '/ CC0', cc0, '/ 표기없음', unknown.length);
