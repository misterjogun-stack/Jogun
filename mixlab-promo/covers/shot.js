const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  for (const v of ['15', 'scale']) for (const g of [0, 1]) {
    await p.goto(`file://${__dirname}/cover.html?v=${v}`);
    if (g) await p.evaluate(() => document.body.classList.add('guide'));
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400);
    await p.screenshot({ path: `cover-${v === '15' ? '15s' : v}${g ? '-guide' : ''}.png` });
  }
  await b.close();
})();
