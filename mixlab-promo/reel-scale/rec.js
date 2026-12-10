// 앱을 가짜 시계로 한 프레임(1/30초)씩 돌리며 캡처한다. 결과가 늘 같다.
// 배합(100g, 브라운 1, 그레이 2, 틴트 10%, 산화제 1:2)을 넣어 둔 상태에서 "저울로 넣기"를 누르고 단계를 넘긴다.
const { chromium } = require('playwright');
const fs = require('fs');
const FPS = 30, LEN = 6.6;
const ACTIONS = [ // [시각(초), 누를 것]
  [0.6, '#scaleBtn'],
  [2.9, '[data-next]'], [3.9, '[data-next]'], [4.9, '[data-next]'],
  [5.7, '[data-next]'],
];
(async () => {
  const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] });
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await p.clock.install();
  await p.goto('http://localhost:8765/');
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('dyecalc_simple', JSON.stringify({ title: '', total: 100, dyes: [1, 2], names: ['브라운', '그레이'], colors: ['brown', 'gray'], mix: 10, mixName: '틴트', mixColor: 'blue', dev: 2, devName: '', devColor: '' })); localStorage.setItem('dyecalc_sound', 'off'); });
  await p.reload();
  await p.clock.runFor(800);
  await p.waitForFunction(() => document.querySelector('.stage').classList.contains('three'));
  await p.mouse.click(5, 5);           // 여는 화면 넘기기
  await p.clock.runFor(1500);
  await p.waitForTimeout(300);
  const taps = [], pending = [];
  let next = 0;
  const N = Math.round(LEN * FPS);
  for (let f = 0; f < N; f++) {
    const t = f / FPS;
    while (next < ACTIONS.length && ACTIONS[next][0] <= t) {
      const sel = ACTIONS[next][1];
      const r = await p.locator(sel).boundingBox(); // 누르기 전 자리 (시트가 올라오는 중이 아니다)
      await p.click(sel);
      pending.push({ t: ACTIONS[next][0], sel, r });
      next++;
    }
    await p.clock.runFor(1000 / FPS);
    for (const q of pending.splice(0)) taps.push({ t: q.t, sel: q.sel, x: q.r.x + q.r.width / 2, y: q.r.y + q.r.height / 2 });
    await p.screenshot({ path: `app/a${String(f).padStart(4, '0')}.png` });
  }
  const zones = await p.evaluate(() => Object.fromEntries(['#result', '#scaleNow', '#scaleSheet'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [s, { x: r.x, y: r.y, w: r.width, h: r.height }]; })));
  fs.writeFileSync('rec.json', JSON.stringify({ fps: FPS, frames: N, taps, zones }, null, 1));
  await b.close();
})();
