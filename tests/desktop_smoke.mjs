// Desktop regression smoke: keyboard play, pause, level-up and armory at the CrazyGames QA viewports,
// with the same "nothing outside the stage, no clipped text" layout rule as tests/e2e.py.
//   npm run build && node tests/desktop_smoke.mjs
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..', 'dist');
const ART = path.join(HERE, 'artifacts');
fs.mkdirSync(ART, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  const file = path.join(ROOT, url === '/' ? 'index.html' : url);
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let failed = 0, total = 0;
function check(name, ok, detail) {
  total++;
  if (!ok) { failed++; console.log(`  FAIL ${name}${detail !== undefined ? ` :: ${JSON.stringify(detail)}` : ''}`); }
}

const layout = (page) => page.evaluate(() => {
  const stage = document.getElementById('stage').getBoundingClientRect();
  const issues = [];
  for (const el of document.querySelectorAll('#ui *')) {
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const label = `${el.id || el.className || el.tagName}:${(el.textContent || '').trim().slice(0, 24)}`;
    if (r.left < stage.left - 1 || r.top < stage.top - 1 || r.right > stage.right + 1 || r.bottom > stage.bottom + 1) issues.push('outside-stage ' + label);
    if (el.children.length === 0 && el.scrollWidth > el.clientWidth + 2) issues.push('clipped-text ' + label);
    if (el.scrollHeight > el.clientHeight + 2 && st.overflow === 'hidden') issues.push('clipped-box ' + label);
  }
  return issues;
});

for (const lang of ['en', 'ko']) {
  for (const [w, h] of [[821, 462], [907, 510], [800, 450], [1077, 606], [1216, 684], [1080, 607], [1366, 768], [1920, 1080]]) {
    const tag = `${lang} ${w}x${h}`;
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(`http://127.0.0.1:${port}/?debug=1&lang=${lang}`);
    await page.waitForFunction('window.__aegis && window.__aegis.ready === true');
    const state = () => page.evaluate(() => window.__aegis.state());
    const clean = async (name) => { const i = await layout(page); check(`${tag} ${name} layout`, !i.length, i.slice(0, 5)); };
    await clean('title');
    await page.click('#btn-play');
    await page.waitForFunction("window.__aegis.state().phase === 'PLAYING'");
    const a = await state();
    await page.keyboard.down('KeyD'); await page.waitForTimeout(500); await page.keyboard.up('KeyD');
    check(`${tag} WASD moves`, (await state()).playerX - a.playerX > 60);
    await page.keyboard.press('Space'); await page.waitForTimeout(100);
    check(`${tag} Space dashes`, (await state()).dashCd > 0);
    check(`${tag} no touch chrome on desktop`, !(await page.locator('#mobile-dash, #touch-pause, #touch-tip, #stick').evaluateAll((e) => e.some((x) => getComputedStyle(x).display !== 'none'))));
    // widest content: an evolution ready and a second pair half collected
    await page.evaluate(() => {
      const g = window.__aegis.game;
      g.weapons = [{ id: 'pulse', level: 5, evolved: false, cd: 0, turretCd: 0 }, { id: 'tesla', level: 3, evolved: false, cd: 0, turretCd: 0 }];
      g.passives.set('overclock', 1);
      window.__aegis.grantXp(g.xpNeeded);
    });
    await page.waitForSelector('#levelup-modal.show');
    check(`${tag} 3 cards`, (await page.locator('#levelup-modal .card').count()) === 3);
    await clean('level-up');
    if (w === 907) await page.screenshot({ path: path.join(ART, `desktop-${lang}-levelup.png`) });
    await page.locator('#levelup-modal .card').first().click();
    await page.waitForFunction("window.__aegis.state().phase === 'PLAYING'");
    check(`${tag} evolution applied`, (await state()).weapons[0].evolved);
    await page.keyboard.press('KeyP');
    await page.waitForSelector('#pause-modal.show');
    await clean('pause');
    if (w === 907) await page.screenshot({ path: path.join(ART, `desktop-${lang}-pause.png`) });
    await page.click('#btn-quit');
    await page.click('#btn-armory');
    await clean('armory');
    check(`${tag} no errors`, !errors.length, errors.slice(0, 3));
    await ctx.close();
  }
}
await browser.close();
server.close();
console.log(`${total - failed}/${total} desktop checks passed`);
process.exit(failed ? 1 : 0);
