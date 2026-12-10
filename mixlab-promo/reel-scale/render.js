// node render.js check  → 대표 시점 캡처 / node render.js all → 전체 프레임
const { chromium } = require('playwright');
const fs = require('fs');
const mode = process.argv[2] || 'check';
fs.writeFileSync('scene.built.html', fs.readFileSync('scene.html', 'utf8').replace('__REC__', fs.readFileSync('rec.json', 'utf8')));
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await p.goto('file://' + __dirname + '/scene.built.html');
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(500);
  const shot = async (t, path) => { await p.evaluate((t) => window.seek(t), t); await p.screenshot({ path }); };
  if (mode === 'range') { for (let f = +process.argv[3]; f <= +process.argv[4]; f++) await shot(f / 30, `frames/f${String(f).padStart(5, '0')}.png`); } else if (mode === 'check') {
    fs.mkdirSync('check', { recursive: true });
    for (const t of [1.4, 2.6, 3.3, 4.6, 6.3, 7.95, 8.85, 10.5]) await shot(t, `check/t${t.toFixed(2)}.png`);
  } else {
    fs.mkdirSync('frames', { recursive: true });
    const N = Math.round(12.3 * 30);
    for (let f = 0; f < N; f++) await shot(f / 30, `frames/f${String(f).padStart(5, '0')}.png`);
  }
  await b.close();
})();
