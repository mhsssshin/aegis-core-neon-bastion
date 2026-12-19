// Difficulty report: plays the production build from wave 1 to 9 with a typical build (best card by a simple
// priority, ship kept alive and circling the core like a player) and prints, per wave: the player level at the
// start, core damage split by source (enemy shots vs enemies touching it), enemies alive and breakers alive.
// Averaged over several runs. Used to tune difficulty; it fails if an enemy shot damages the core, if the player is
// below level 12 at wave 7, or if wave 3 averages more than 3 Breakers alive.
//   npm run test:difficulty
//   npm run build && node tests/difficulty_report.mjs [runs]
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const RUNS = Number(process.argv[2] || 3);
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

async function run() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${port}/?debug=1&ads=disabled`);
  await page.waitForFunction('window.__aegis && window.__aegis.ready === true');
  await page.click('#btn-play');
  await page.waitForFunction("window.__aegis.state().phase === 'PLAYING'");
  const out = await page.evaluate(() => {
    const A = window.__aegis;
    const g = A.game;
    g.engine.pause();
    // no god mode (it also shields the core): the ship's HP is topped up every frame instead
    const dt = 1 / 60;
    const score = (c) => (c.kind === 'evolution' ? 100 : c.kind === 'weapon' ? (c.level === 0 ? (g.weapons.length < 4 ? 60 : 5) : 40 + c.level) : 20);
    const waves = {};
    let src = 'touch';
    const orig = g.damageCore.bind(g);
    g.damageCore = (n) => {
      const before = g.core.hp;
      orig(n);
      const w = (waves[g.waveDirector.wave] ??= { level: g.level, shot: 0, touch: 0, t: 0, alive: 0, breakers: 0, n: 0 });
      w[src] += before - g.core.hp;
      g.core.hp = g.core.maxHp; // keep the run going; we only count
    };
    // enemy shots reach damageCore from CombatSystem; mark them by wrapping impact
    const cs = g.combat;
    const upd = cs.update.bind(cs);
    cs.update = (d) => { src = 'shot'; upd(d); src = 'touch'; };
    let t = 0;
    while (g.waveDirector.wave < 10 && t < 900 && g.phase !== 'SUMMARY') {
      if (g.phase === 'LEVEL_UP') {
        let best = 0;
        g.cards.forEach((c, k) => { if (score(c) > score(g.cards[best])) best = k; });
        g.selectCard(best);
        g.engine.pause();
      }
      // circle the core like a player defending it
      const a = t * 0.6;
      g.player.x = g.core.x + Math.cos(a) * 170;
      g.player.y = g.core.y + Math.sin(a) * 150;
      g.player.hp = g.player.maxHp;
      if (g.waveDirector.bossRef && Math.floor(t * 60) % 30 === 0) A.damageBoss(250);
      const w = (waves[g.waveDirector.wave] ??= { level: g.level, shot: 0, touch: 0, t: 0, alive: 0, breakers: 0, n: 0 });
      w.t += dt;
      if (Math.floor(t * 60) % 30 === 0) {
        w.n++;
        w.alive += g.aliveEnemies();
        w.breakers += g.enemies.filter((e) => e.active && e.kind === 'breaker').length;
      }
      g.update(dt);
      t += dt;
    }
    return waves;
  });
  await ctx.close();
  return out;
}

const all = [];
for (let i = 0; i < RUNS; i++) all.push(await run());
await browser.close();
server.close();
console.log(`wave  level  coreDmg/shot  coreDmg/touch  alive  breakers   (avg of ${RUNS} runs)`);
const rows = {};
for (let w = 1; w <= 9; w++) {
  const rs = all.map((r) => r[w]).filter(Boolean);
  if (!rs.length) continue;
  const avg = (f) => rs.reduce((a, r) => a + f(r), 0) / rs.length;
  const row = { level: avg((r) => r.level), shot: avg((r) => r.shot), touch: avg((r) => r.touch), alive: avg((r) => r.alive / Math.max(1, r.n)), breakers: avg((r) => r.breakers / Math.max(1, r.n)) };
  rows[w] = row;
  console.log(`${String(w).padStart(4)}  ${row.level.toFixed(1).padStart(5)}  ${row.shot.toFixed(0).padStart(12)}  ${row.touch.toFixed(0).padStart(13)}  ${row.alive.toFixed(1).padStart(5)}  ${row.breakers.toFixed(1).padStart(8)}`);
}
fs.mkdirSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'artifacts'), { recursive: true });
fs.writeFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'artifacts', 'difficulty.json'), JSON.stringify(rows, null, 2));
const shots = Object.values(rows).reduce((a, r) => a + r.shot, 0);
const fail = [];
if (shots > 0) fail.push(`enemy shots damaged the core (${shots.toFixed(0)}); the core shield must stop them`);
const w7 = rows[7]?.level ?? 0;
if (w7 < 12) fail.push(`player level at wave 7 is ${w7.toFixed(1)} (< 12): levelling is too slow`);
if ((rows[3]?.breakers ?? 0) > 3) fail.push(`too many Breakers on wave 3 (${rows[3].breakers.toFixed(1)})`);
if (fail.length) { console.error('FAIL ' + fail.join('; ')); process.exit(1); }
console.log('difficulty checks OK');
