// public/models/*.glb 안의 asset.extras(author/license)를 읽어 크레딧 데이터를 자동으로 만든다.
// CC BY 모델은 작가 표기가 의무이므로, 모델을 추가하면 빌드 때 자동으로 크레딧 화면에 들어간다.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
const dir = new URL('../public/models/', import.meta.url);
const KO = { gomchi: '곰치', hwangsaechi: '황새치', hongeo: '홍어(가오리)', gaebokchi: '개복치', baeksang: '백상아리', squidboat: '오징어잡이 배', cheongsaechi: '청새치', rod: '낚싯대', reel: '스피닝릴', lifevestman: '구명조끼 입은 사람', girl: '여자 캐릭터' };
// 확인 끝난 CC0 목록(assets/licenses.json)은 메타데이터가 없어도 '확인됨'으로 센다
import { existsSync } from 'node:fs';
const lj = new URL('../assets/licenses.json', import.meta.url); const confirmed = new Set(existsSync(lj) ? JSON.parse(readFileSync(lj, 'utf8')).models.filter(m => m.id && m.sales_build && /CC0/i.test(m.license)).map(m => m.id) : []);
const rows = [];
let cc0 = 0, unknown = [];
for (const f of readdirSync(dir).filter(f => f.endsWith('.glb')).sort()) {
  const d = readFileSync(new URL(f, dir)); const l = d.readUInt32LE(12);
  const a = JSON.parse(d.subarray(20, 20 + l).toString('utf8')).asset || {}; const e = a.extras || {};
  const id = f.replace('.glb', ''); const lic = String(e.license || ''); const au = String(e.author || a.copyright || '');
  if (/CC[- ]BY/i.test(lic)) { const m = au.match(/^(.*?)\s*\((https?:[^)]+)\)/); rows.push({ id, name: KO[id] || id, author: (m ? m[1] : au).trim(), license: 'CC BY 4.0', url: m ? m[2] : (e.source || undefined) }); }
  else if (/CC0/i.test(lic + au) || confirmed.has(id)) cc0++;
  else unknown.push(id);
}
writeFileSync(new URL('../src/data/credits.gen.json', import.meta.url), JSON.stringify({ ccby: rows, cc0, unknown }, null, 1));
console.log('credits: CC BY', rows.length, '/ CC0', cc0, '/ 표기없음', unknown.length);
