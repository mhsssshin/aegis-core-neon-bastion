// Long-session regression test (headless Chromium, Node Playwright).
//
// Reproduces the "after playing a long time the stage stops progressing and monsters
// enter the map and then disappear" report by fast-forwarding the real production
// build: the game loop is stepped directly (game.update(1/60)) thousands of times, so
// ~15 minutes of play run in seconds.
//
//   npm run build && npm run test:long
//
// Needs the `playwright` dev dependency and a Chromium (`npx playwright install chromium`,
// or CHROME=<path to Chrome/Chromium>).
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png' };

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: !!ok });
  console.log(`${ok ? '  ok   ' : '  FAIL '}${name}${detail !== undefined ? ` :: ${JSON.stringify(detail)}` : ''}`);
}

const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  const file = path.join(ROOT, url === '/' ? 'index.html' : url);
  if (!file.startsWith(ROOT) || !fs.existsSync(file)) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const errors = [];

async function freshPage() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  // Stub third-party requests (the CrazyGames SDK CDN): the game must run standalone.
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto(`http://127.0.0.1:${port}/?debug=1&ads=disabled`);
  await page.waitForFunction('window.__aegis && window.__aegis.ready === true', null, { timeout: 15000 });
  await page.click('#btn-play');
  await page.waitForFunction("window.__aegis.state().phase === 'PLAYING'", null, { timeout: 5000 });
  // Freeze the real-time loop; the test drives the simulation itself.
  await page.evaluate(() => {
    const A = window.__aegis;
    A.godMode();
    A.game.engine.pause();
    A.game.xpNeeded = 1e12; // no level-up modal interrupting the run
  });
  return page;
}

/** Steps the game `seconds` of game time; boss waves get help so the run keeps moving. */
async function simulate(page, seconds, { helpBosses = true } = {}) {
  return page.evaluate(
    ({ seconds, helpBosses }) => {
      const A = window.__aegis;
      const g = A.game;
      const dt = 1 / 60;
      const steps = Math.round(seconds / dt);
      const spawnSlots = [];
      const orig = g.spawnEnemy.bind(g);
      g.spawnEnemy = (...args) => {
        const e = orig(...args);
        spawnSlots.push(g.enemyPool.items.indexOf(e));
        return e;
      };
      const waveAt = [];
      let lastWave = g.waveDirector.wave;
      try {
        for (let i = 0; i < steps; i++) {
          if (g.phase !== 'PLAYING') break;
          g.player.hp = g.player.maxHp;
          g.core.hp = g.core.maxHp;
          g.xpNeeded = 1e12;
          if (helpBosses && i % 30 === 0) A.damageBoss(600);
          g.update(dt);
          if (g.waveDirector.wave !== lastWave) {
            lastWave = g.waveDirector.wave;
            waveAt.push({ wave: lastWave, t: +(i * dt).toFixed(1) });
          }
        }
      } finally {
        g.spawnEnemy = orig;
      }
      const recent = spawnSlots.slice(-60);
      return {
        wave: g.waveDirector.wave,
        phase: g.phase,
        timeLeft: g.waveDirector.timeLeft,
        alive: g.aliveEnemies(),
        spawns: spawnSlots.length,
        recentDistinctSlots: new Set(recent).size,
        recentSlot0Share: recent.length ? recent.filter((s) => s === 0).length / recent.length : 0,
        projectiles: g.projectiles.activeCount,
        waveAt,
      };
    },
    { seconds, helpBosses },
  );
}

try {
  // 1) A timed (non-boss) wave must end when its timer runs out.
  {
    const page = await freshPage();
    const r = await simulate(page, 40);
    check('wave 1 timer expiry advances to wave 2', r.wave >= 2, { wave: r.wave, timeLeft: r.timeLeft, waveAt: r.waveAt });
    await page.context().close();
  }

  // 2) Long session: ~15 minutes of play through waves 1-10 and into Endless.
  {
    const page = await freshPage();
    await page.evaluate(() => {
      window.__aegis.game.endless = true; // keep going past wave 10 like an Endless run
    });
    const r = await simulate(page, 15 * 60);
    console.log('  long run:', JSON.stringify({ ...r, waveAt: r.waveAt.map((w) => `${w.wave}@${w.t}s`).join(' ') }));
    check('long run: waves keep progressing (reached wave >= 14)', r.wave >= 14, r.wave);
    check('long run: spawned enemies use many pool slots (not one recycled slot)', r.recentDistinctSlots >= 20, r.recentDistinctSlots);
    check('long run: new spawns do not overwrite slot 0', r.recentSlot0Share < 0.2, r.recentSlot0Share);

    // A freshly spawned enemy must survive the next spawn (no "enter then vanish").
    const keep = await page.evaluate(() => {
      const g = window.__aegis.game;
      const a = g.spawnEnemy('breaker', 100, 100, 1, 1);
      const b = g.spawnEnemy('swarmer', 900, 500, 1, 1);
      return { distinct: a !== b, aKind: a.kind, aActive: a.active, aX: a.x };
    });
    check('long run: a spawned enemy is not replaced by the next spawn', keep.distinct && keep.aKind === 'breaker' && keep.aActive && keep.aX === 100, keep);

    // Every pool can still hand out objects after the long session.
    const pools = await page.evaluate(() => {
      const g = window.__aegis.game;
      const out = {};
      for (const k of ['enemyPool', 'projectiles', 'particlePool', 'gems', 'damageTexts', 'effects']) {
        const p = g[k];
        const inactive = p.items.filter((x) => !x.active).length;
        const got = inactive > 0 ? p.acquire() : 'full';
        if (got && got !== 'full') got.active = false;
        out[k] = { inactive, acquired: got !== null };
      }
      return out;
    });
    check('long run: every pool still hands out free objects', Object.values(pools).every((p) => p.acquired), pools);
    await page.context().close();
  }

  // 3) Safety net: a boss wave must not hang if the boss slot is lost without a kill.
  {
    const page = await freshPage();
    const r = await page.evaluate(() => {
      const A = window.__aegis;
      const g = A.game;
      A.setWave(5);
      const boss = g.waveDirector.bossRef;
      // Simulate the boss's pooled slot being reused by another enemy (no kill event).
      boss.reset('swarmer', 100, 100, 1, 1, 12345);
      boss.active = true;
      for (let i = 0; i < 10; i++) g.update(1 / 60);
      return { wave: g.waveDirector.wave };
    });
    check('boss wave completes when the boss slot is reused without a kill', r.wave === 6, r);
    await page.context().close();
  }

  check('no console/page errors', errors.length === 0, errors.slice(0, 3));
} finally {
  await browser.close();
  server.close();
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} long-session checks passed`);
process.exit(failed ? 1 : 0);
