// First-minute report: simulates the first 60 s of a run (waves 1 and 2) on the production build.
// "circle" keeps the ship moving around the core; "idle" never touches the controls.
// Cards: the first offer is always taken. Averaged over several runs.
//   npm run build && node tests/first_minute.mjs [runs]
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..', 'dist');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const RUNS = Number(process.argv[2] || 5);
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

async function run(mode) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${port}/?debug=1&ads=disabled`);
  await page.waitForFunction('window.__aegis && window.__aegis.ready === true');
  await page.click('#btn-play');
  await page.waitForFunction("window.__aegis.state().phase === 'PLAYING'");
  const out = await page.evaluate((mode) => {
    const g = window.__aegis.game;
    g.engine.pause();
    const dt = 1 / 60;
    let t = 0, n = 0, alive = 0, maxAlive = 0, first = null, hullLost = 0, firstKill = null;
    while (t < 60 && g.phase !== 'SUMMARY' && g.phase !== 'REVIVE_OFFER') {
      if (g.phase === 'LEVEL_UP') {
        first ??= t;
        g.selectCard(0);
        g.engine.pause();
      }
      if (mode === 'circle') {
        g.player.x = g.core.x + Math.cos(t * 0.9) * 190;
        g.player.y = g.core.y + Math.sin(t * 0.9) * 170;
      }
      const hp = g.player.hp;
      g.update(dt);
      t += dt;
      hullLost += Math.max(0, hp - g.player.hp);
      if (firstKill === null && g.runStats.kills > 0) firstKill = t;
      const a = g.aliveEnemies();
      alive += a; n++; maxAlive = Math.max(maxAlive, a);
    }
    return { survived: t, alive: alive / n, maxAlive, kills: g.runStats.kills, level: g.level, firstKill, firstLevelUp: first, hullLost, coreLost: g.core.maxHp - g.core.hp };
  }, mode);
  await ctx.close();
  return out;
}

const report = {};
for (const mode of ['circle', 'idle']) {
  const all = [];
  for (let i = 0; i < RUNS; i++) all.push(await run(mode));
  const avg = (k) => +(all.reduce((a, r) => a + (r[k] ?? 60), 0) / all.length).toFixed(1);
  report[mode] = Object.fromEntries(Object.keys(all[0]).map((k) => [k, avg(k)]));
  report[mode].deaths = all.filter((r) => r.survived < 59.9).length;
  console.log(mode.padEnd(7), JSON.stringify(report[mode]));
}
await browser.close();
server.close();
fs.mkdirSync(path.join(HERE, 'artifacts'), { recursive: true });
fs.writeFileSync(path.join(HERE, 'artifacts', 'first_minute.json'), JSON.stringify(report, null, 2));
