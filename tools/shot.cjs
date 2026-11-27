// Скриншоты игры в настоящем Chromium: node shot.cjs <w> <h> <out> [js]
const { chromium } = require('C:/Users/user/AppData/Roaming/npm/node_modules/@playwright/mcp/node_modules/playwright-core');
(async () => {
  const [w, h, out, js] = process.argv.slice(2);
  const b = await chromium.launch({ headless: true, executablePath: 'D:/UserData/Local/ms-playwright/chromium-1243/chrome-win64/chrome.exe', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 2 });
  const errs = [];
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  p.on('pageerror', (e) => errs.push(String(e)));
  await p.goto(process.env.URL || 'http://localhost:5450', { waitUntil: 'networkidle' });
  await p.waitForTimeout(800);
  if (js) console.log('js:', JSON.stringify(await p.evaluate(js)));
  await p.waitForTimeout(+(process.env.WAIT || 400));
  await p.screenshot({ path: out });
  console.log('errors:', errs.length ? errs.slice(0, 5) : 'none');
  await b.close();
})();
