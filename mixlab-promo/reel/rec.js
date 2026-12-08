// 앱을 가짜 시계로 한 프레임(1/30초)씩 돌리며 캡처한다. 결과가 늘 같다.
const { chromium } = require('playwright');
const fs = require('fs');
const FPS = 30, LEN = 7.6;
const ACTIONS = [ // [시각(초), 누를 것]
  [0.6, '[data-key="9"]'], [0.95, '[data-key="0"]'], [1.4, '[data-key="done"]'],
  [2.5, '[data-tube="1"]'], [3.2, '[data-ratio="2"]'],
  [4.3, '[data-tube="mix"]'], [5.0, '[data-percent="10"]'],
];
(async () => {
  const b = await chromium.launch({ args:['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'] });
  const p = await b.newPage({ viewport:{width:390,height:844}, deviceScaleFactor:2 });
  await p.clock.install();
  await p.goto('http://localhost:8765/');
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('dyecalc_simple', JSON.stringify({title:'',total:0,dyes:[1,1],names:['브라운','그레이'],colors:['brown','gray'],mix:0,mixName:'',mixColor:'',dev:1,devName:'',devColor:''})); localStorage.setItem('dyecalc_sound','off'); });
  await p.reload();
  await p.clock.runFor(800);
  await p.waitForFunction(() => document.querySelector('.stage').classList.contains('three'));
  await p.mouse.click(5, 5);           // 여는 화면 넘기기
  await p.clock.runFor(1500);
  await p.waitForTimeout(300);
  const taps = [];
  const pending = [];
  let next = 0;
  const N = Math.round(LEN * FPS);
  for (let f = 0; f < N; f++) {
    const t = f / FPS;
    while (next < ACTIONS.length && ACTIONS[next][0] <= t) {
      const sel = ACTIONS[next][1];
      await p.click(sel);
      pending.push({ t: ACTIONS[next][0], sel });
      next++;
    }
    await p.clock.runFor(1000 / FPS);
    for (const q of pending.splice(0)) { // 누른 뒤 화면이 자리를 잡은 위치 (자막이 늘어나 칸이 밀릴 수 있다)
      const r = await p.locator(q.sel).boundingBox();
      taps.push({ ...q, x: r.x + r.width / 2, y: r.y + r.height / 2 });
    }
    await p.screenshot({ path: `app/a${String(f).padStart(4, '0')}.png` });
  }
  const zones = await p.evaluate(() => Object.fromEntries(['.stage', '.picker', '#result', '.calc'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [s, { x: r.x, y: r.y, w: r.width, h: r.height }]; })));
  fs.writeFileSync('rec.json', JSON.stringify({ fps: FPS, frames: N, taps, zones }, null, 1));
  await b.close();
})();
