// Wave 7 density & readability report (IMPROVEMENTS.md "Wave 7 적 밀도·시인성").
//
// Plays the real production build from wave 1 with a normal build-up (the first card of every level-up is taken,
// the ship stays alive), then samples the whole of wave 7 at 10 Hz and measures what is on screen:
// enemies by kind, enemy bullets, player projectiles, particles/effects, live sniper telegraphs, and for every
// Breaker how long it is visible on screen before it first reaches the core (its "lead time").
// It also times the world renderer at the densest moment and saves a screenshot of it.
//
//   npm run build && npm test        (report: tests/artifacts/wave7_density.json + wave7_peak.png)
//
// Hard checks (fail the run): pools never saturate (nothing silently dropped), every Breaker is visible long enough
// to be answered before it hits the core, and the telegraph / outline readability code actually draws.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..', 'dist');
const ART = path.join(HERE, 'artifacts');
fs.mkdirSync(ART, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png' };

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: !!ok, detail });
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

try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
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

  const report = await page.evaluate(() => {
    const A = window.__aegis;
    const g = A.game;
    A.godMode();
    g.engine.pause();
    const dt = 1 / 60;
    const VIEW_W = 1280, VIEW_H = 720;
    const onScreen = (e) => e.x >= 0 && e.y >= 0 && e.x <= VIEW_W && e.y <= VIEW_H;
    // a typical run: evolutions first, up to four weapons, then weapon levels, then passives; the ship stays alive
    const score = (c) => (c.kind === 'evolution' ? 100 : c.kind === 'weapon' ? (c.level === 0 ? (g.weapons.length < 4 ? 60 : 5) : 40 + c.level) : 20);
    const step = () => {
      g.player.hp = g.player.maxHp;
      g.core.hp = g.core.maxHp;
      if (g.phase === 'LEVEL_UP') {
        let best = 0;
        g.cards.forEach((c, k) => { if (score(c) > score(g.cards[best])) best = k; });
        g.selectCard(best);
        g.engine.pause();
      }
      g.update(dt);
    };
    let guard = 0;
    while (g.waveDirector.wave < 7 && guard++ < 60 * 600) {
      if (g.waveDirector.bossRef && guard % 30 === 0) A.damageBoss(800);
      step();
    }
    const playerLevel = g.level;
    const weapons = g.weapons.map((w) => `${w.id}${w.level}`).join(' ');

    // ---- wave 7, sampled at 10 Hz
    const kinds = {};
    const samples = [];
    const breakers = new Map(); // id -> { seen: t, hit: t }
    let t = 0, peak = null, maxTele = 0, coreHits = 0;
    const origDamageCore = g.damageCore.bind(g);
    let hitBy = null;
    g.damageCore = (n) => {
      coreHits++;
      if (hitBy) hitBy();
      return origDamageCore(n);
    };
    // breakers left over from wave 6 are not part of the wave 7 measurement
    const before = new Set(g.enemyPool.items.filter((e) => e.active && e.kind === 'breaker').map((e) => e.id));
    let i = 0;
    while (g.waveDirector.wave === 7 && i < 60 * 120) {
      // which breakers touch the core this frame
      hitBy = null;
      const core = g.core;
      for (const e of g.enemyPool.items) {
        if (!e.active || e.kind !== 'breaker' || before.has(e.id)) continue;
        const b = breakers.get(e.id) ?? { seen: null, hit: null, spawned: t };
        if (b.seen === null && onScreen(e)) b.seen = t;
        if (b.hit === null && Math.hypot(e.x - core.x, e.y - core.y) < core.r + e.r + 8) b.hit = t;
        breakers.set(e.id, b);
      }
      step();
      t += dt;
      if (i++ % 6 === 0) {
        const by = {};
        let n = 0, vis = 0, tele = 0;
        for (const e of g.enemyPool.items) {
          if (!e.active) continue;
          n++;
          if (onScreen(e)) vis++;
          by[e.kind] = (by[e.kind] ?? 0) + 1;
          kinds[e.kind] = Math.max(kinds[e.kind] ?? 0, by[e.kind]);
          if (e.kind === 'sniper' && e.state === 'windup') tele++;
        }
        let enemyShots = 0, playerShots = 0;
        for (const p of g.projectiles.items) if (p.active) p.kind === 'enemy' ? enemyShots++ : playerShots++;
        const s = {
          t: +t.toFixed(1), enemies: n, onScreen: vis, enemyShots, playerShots,
          particles: g.particlePool.activeCount, effects: g.effects.activeCount, texts: g.damageTexts.activeCount, telegraphs: tele,
          breakers: by.breaker ?? 0,
        };
        maxTele = Math.max(maxTele, tele);
        samples.push(s);
        const load = s.enemies + s.enemyShots + s.playerShots * 0.25 + s.particles * 0.1;
        if (!peak || load > peak.load) peak = { load, t: s.t, snap: true };
        if (peak.t === s.t) {
          // keep a copy of the peak state to render later: just remember the time, re-render at the end is not possible,
          // so time the renderer right here
          const c = g.engine.ctx;
          const t0 = performance.now();
          for (let k = 0; k < 20; k++) g.world.render(c);
          peak.renderMs = +((performance.now() - t0) / 20).toFixed(2);
          peak.sample = s;
        }
      }
    }
    g.damageCore = origDamageCore;
    const pct = (arr, q) => {
      const a = [...arr].sort((x, y) => x - y);
      return a.length ? a[Math.min(a.length - 1, Math.floor(q * a.length))] : 0;
    };
    const col = (k) => samples.map((s) => s[k]);
    const leads = [...breakers.values()].filter((b) => b.hit !== null && b.seen !== null).map((b) => +(b.hit - b.seen).toFixed(2));
    const neverSeen = [...breakers.values()].filter((b) => b.hit !== null && b.seen === null).length;
    const sum = (k) => ({ avg: +(col(k).reduce((a, b) => a + b, 0) / Math.max(1, samples.length)).toFixed(1), p95: pct(col(k), 0.95), max: Math.max(0, ...col(k)) });
    return {
      reachedWave7: true, playerLevel, weapons, seconds: +t.toFixed(1), samples: samples.length,
      enemies: sum('enemies'), onScreen: sum('onScreen'), enemyShots: sum('enemyShots'), playerShots: sum('playerShots'),
      particles: sum('particles'), effects: sum('effects'), damageTexts: sum('texts'), telegraphs: sum('telegraphs'), breakersAlive: sum('breakers'),
      maxByKind: kinds,
      breakers: { total: breakers.size, reachedCore: leads.length + neverSeen, neverSeenBeforeHit: neverSeen, leadSec: { min: leads.length ? Math.min(...leads) : null, p10: pct(leads, 0.1), median: pct(leads, 0.5) } },
      coreHits,
      peak: { t: peak?.t, renderMs: peak?.renderMs, ...peak?.sample },
      caps: { enemies: g.enemyPool.items.length, projectiles: g.projectiles.items.length, particles: g.particlePool.items.length, effects: g.effects.items.length, maxAlive: 50 },
      timeline: samples.filter((_, k) => k % 10 === 0),
    };
  });

  // stage a readable close-up for the screenshot: one sniper mid-windup and one breaker heading in
  const marks = await page.evaluate(() => {
    const g = window.__aegis.game;
    const s = g.spawnEnemy('sniper', 300, 200, 1, 1);
    s.state = 'windup';
    s.timer = 0.6;
    s.telegraphAngle = Math.atan2(g.player.y - s.y, g.player.x - s.x);
    g.spawnEnemy('breaker', g.core.x + 220, g.core.y + 60, 1, 1);
    g.spawnEnemy('breaker', -30, 400, 1, 1);
    const c = g.engine.ctx;
    g.render();
    // the telegraph is drawn: sample its colour half way along the aim line
    const m = c.getTransform();
    const px = (x, y) => Array.from(c.getImageData(Math.round(m.a * x + m.e), Math.round(m.d * y + m.f), 1, 1).data);
    // brightest of several points along the line (the dashes leave gaps)
    let mid = [0, 0, 0, 0];
    for (let d = 90; d <= 150; d += 4) {
      const p = px(s.x + Math.cos(s.telegraphAngle) * d, s.y + Math.sin(s.telegraphAngle) * d);
      if (p[0] + p[1] > mid[0] + mid[1]) mid = p;
    }
    const edge = px(18, 400);
    return { mid, edge };
  });
  await page.screenshot({ path: path.join(ART, 'wave7_peak.png') });
  fs.writeFileSync(path.join(ART, 'wave7_density.json'), JSON.stringify(report, null, 2));

  const r = report;
  console.log('\n  WAVE 7 DENSITY REPORT');
  console.log(`  build-up: player level ${r.playerLevel}, weapons ${r.weapons}; wave 7 lasted ${r.seconds}s (${r.samples} samples @10 Hz)`);
  const row = (n, v) => console.log(`  ${n.padEnd(16)} avg ${String(v.avg).padStart(6)}   p95 ${String(v.p95).padStart(5)}   max ${String(v.max).padStart(5)}`);
  row('enemies', r.enemies);
  row('  on screen', r.onScreen);
  row('enemy shots', r.enemyShots);
  row('player shots', r.playerShots);
  row('particles', r.particles);
  row('effects', r.effects);
  row('damage texts', r.damageTexts);
  row('sniper telegraph', r.telegraphs);
  row('breakers alive', r.breakersAlive);
  console.log(`  max by kind      ${JSON.stringify(r.maxByKind)}`);
  console.log(`  breakers         ${r.breakers.total} spawned, ${r.breakers.reachedCore} reached the core, lead time on screen before the hit: min ${r.breakers.leadSec.min}s · p10 ${r.breakers.leadSec.p10}s · median ${r.breakers.leadSec.median}s`);
  console.log(`  peak @${r.peak.t}s   ${r.peak.enemies} enemies, ${r.peak.enemyShots} enemy shots, ${r.peak.particles} particles · world render ${r.peak.renderMs} ms/frame (headless, software)`);
  console.log(`  report: tests/artifacts/wave7_density.json, screenshot: tests/artifacts/wave7_peak.png\n`);

  check('reached and finished wave 7', r.samples > 100 && r.seconds >= 40, { seconds: r.seconds });
  check('enemy count stays under the wave cap + boss/elite room (nothing piles up)', r.enemies.max <= r.caps.maxAlive + 6, r.enemies);
  check('enemy pool never saturates', r.enemies.max < r.caps.enemies, r.enemies.max);
  check('projectile pool never saturates (no dropped shots)', r.enemyShots.max + r.playerShots.max < r.caps.projectiles, r.enemyShots.max + r.playerShots.max);
  check('particle pool keeps headroom (effects are not silently dropped)', r.particles.p95 < r.caps.particles * 0.95, r.particles);
  check('at most 3 sniper telegraphs at once (each stays readable)', r.telegraphs.max <= 3, r.telegraphs.max);
  check('at most 8 snipers alive at once', (r.maxByKind.sniper ?? 0) <= 8, r.maxByKind.sniper);
  check('every breaker that hit the core was on screen first', r.breakers.neverSeenBeforeHit === 0, r.breakers);
  check('breakers are visible >= 2 s before they reach the core', r.breakers.leadSec.min === null || r.breakers.leadSec.min >= 2, r.breakers.leadSec);
  check('sniper telegraph draws a bright red line', marks.mid[0] > 150 && marks.mid[0] > marks.mid[2] * 0.9, marks.mid);
  check('off-screen breaker gets an orange edge arrow', marks.edge[0] > 180 && marks.edge[1] > 100 && marks.edge[2] < 140, marks.edge);
  check('no console/page errors', errors.length === 0, errors.slice(0, 3));
  await ctx.close();
} finally {
  await browser.close();
  server.close();
}

const failed = results.filter((x) => !x.ok).length;
console.log(`\n${results.length - failed}/${results.length} wave-7 density checks passed`);
process.exit(failed ? 1 : 0);
