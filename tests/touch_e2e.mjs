// Touch-only end-to-end test: title -> PLAY -> the first 60 seconds, on phone-like contexts
// (hasTouch + isMobile). No keyboard, no mouse: taps and real multi-finger touch events (CDP).
// The ship is steered by a simple bot through the virtual stick; no god mode, real time.
//   npm run build && node tests/touch_e2e.mjs        (screenshots: tests/artifacts/touch-*.png)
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
  if (!ok) failed++;
  console.log(`${ok ? '  ok   ' : '  FAIL '}${name}${detail !== undefined ? ` :: ${JSON.stringify(detail)}` : ''}`);
}

/** bounding boxes (CSS px) of the visible elements matching the selector */
const boxes = (page, sel) => page.$$eval(sel, (els) => els
  .filter((e) => getComputedStyle(e).display !== 'none')
  .map((e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })
  .filter((r) => r.w > 0));
const inside = (b, w, h) => b.x >= -1 && b.y >= -1 && b.x + b.w <= w + 1 && b.y + b.h <= h + 1;
const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const phase = (page) => page.evaluate(() => window.__aegis.state().phase);

async function usable(page, tag, name, sel, w, h, min = 44) {
  const b = await boxes(page, sel);
  check(`${tag} ${name}: on screen and >= ${min}px`, b.length > 0 && b.every((r) => inside(r, w, h) && Math.min(r.w, r.h) >= min),
    b.map((r) => [Math.round(r.x), Math.round(r.y), Math.round(r.w), Math.round(r.h)]));
  return b[0];
}

async function run(w, h) {
  const tag = `${w}x${h}`;
  console.log(`--- ${tag}`);
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'en-US' });
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/?debug=1&ads=disabled`);
  await page.waitForFunction('window.__aegis && window.__aegis.ready === true');
  await page.waitForTimeout(500);
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, pts = []) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p) => ({ x: p.x, y: p.y, id: p.id })) });

  await usable(page, tag, 'title PLAY', '#btn-play', w, h);
  await usable(page, tag, 'title ARMORY', '#btn-armory', w, h, 40);
  await page.screenshot({ path: path.join(ART, `touch-${tag}-title.png`) });
  await page.locator('#btn-armory').tap();
  await usable(page, tag, 'armory BACK', '#btn-armory-back', w, h, 38);
  await usable(page, tag, 'armory panel', '#armory-modal .panel-wrap', w, h);
  await page.screenshot({ path: path.join(ART, `touch-${tag}-armory.png`) });
  await page.locator('#btn-armory-back').tap();
  await page.locator('#btn-play').tap();
  await page.waitForFunction("window.__aegis.state().phase === 'PLAYING'", null, { timeout: 3000 });
  await page.waitForTimeout(150);

  check(`${tag} first-time touch tip shown`, (await boxes(page, '#touch-tip')).length === 1);
  check(`${tag} resting stick visible`, (await boxes(page, '#stick')).length === 1);
  const dash = await usable(page, tag, 'DASH', '#mobile-dash', w, h);
  const pause = await usable(page, tag, 'pause', '#touch-pause', w, h);
  await usable(page, tag, 'tip SKIP', '#btn-tip-skip', w, h, 40);
  const tip = (await boxes(page, '#touch-tip'))[0];
  check(`${tag} DASH, pause and tip do not overlap`, overlap(dash, pause) === 0 && overlap(dash, tip) === 0 && overlap(pause, tip) === 0);
  await page.screenshot({ path: path.join(ART, `touch-${tag}-start.png`) });

  // the thumb rests bottom-left of the screen (portrait: under the game strip)
  const home = { x: Math.round(w * 0.28), y: Math.round(h * (h > w ? 0.76 : 0.72)), id: 1 };
  const pos0 = await page.evaluate(() => window.__aegis.state().playerX);
  await touch('touchStart', [home]);
  await touch('touchMove', [{ ...home, x: home.x + 60 }]);
  await page.waitForTimeout(500);
  const pos1 = await page.evaluate(() => window.__aegis.state().playerX);
  check(`${tag} thumb drag moves the ship`, pos1 - pos0 > 50, Math.round(pos1 - pos0));
  await page.screenshot({ path: path.join(ART, `touch-${tag}-drag.png`) });
  // second finger on DASH while the first keeps steering
  await touch('touchStart', [{ ...home, x: home.x + 60 }, { x: dash.x + dash.w / 2, y: dash.y + dash.h / 2, id: 2 }]);
  await page.waitForTimeout(60);
  const d1 = await page.evaluate(() => ({ cd: window.__aegis.state().dashCd, joy: window.__aegis.game.input.joystick.active }));
  check(`${tag} DASH works while steering`, d1.cd > 0 && d1.joy, d1);
  await touch('touchEnd');
  check(`${tag} stick releases`, !(await page.evaluate(() => window.__aegis.game.input.joystick.active)));

  // one-thumb dash: double tap
  await page.waitForTimeout(2700);
  if ((await phase(page)) === 'PLAYING') {
    await touch('touchStart', [home]); await touch('touchEnd');
    await page.waitForTimeout(80);
    await touch('touchStart', [home]); await page.waitForTimeout(60);
    const cd = await page.evaluate(() => window.__aegis.state().dashCd);
    await touch('touchEnd');
    check(`${tag} double tap dashes`, cd > 0, +cd.toFixed(2));
  }

  // pause and resume by thumb: the DOM button, then the canvas HUD button
  await page.locator('#touch-pause').tap();
  check(`${tag} thumb pause button pauses`, (await phase(page)) === 'PAUSED', await phase(page));
  await usable(page, tag, 'RESUME', '#btn-resume', w, h);
  await usable(page, tag, 'pause panel', '#pause-modal .panel-wrap', w, h);
  await page.screenshot({ path: path.join(ART, `touch-${tag}-pause.png`) });
  await page.locator('#btn-resume').tap();
  check(`${tag} resume`, (await phase(page)) === 'PLAYING', await phase(page));
  const canvasPause = await page.evaluate(() => {
    const r = document.getElementById('game').getBoundingClientRect();
    const b = window.__aegis.game.pauseButton;
    return { x: r.left + ((b.x + b.w / 2) / 1280) * r.width, y: r.top + ((b.y + b.h / 2) / 720) * r.height };
  });
  await page.touchscreen.tap(canvasPause.x, canvasPause.y);
  check(`${tag} canvas pause icon answers a tap`, (await phase(page)) === 'PAUSED', await phase(page));
  await page.locator('#btn-resume').tap();

  // play to 60 s of run time through the stick only
  let down = false, cards = 0, firstCardAt = null, lastTime = 0;
  const wall = Date.now();
  while (Date.now() - wall < 120000) {
    const s = await page.evaluate(() => {
      const g = window.__aegis.game;
      const p = g.player;
      // flee close enemies, drift along an orbit around the core, stay off the walls
      const a = Math.atan2(p.y - g.core.y, p.x - g.core.x);
      const orbitX = g.core.x + Math.cos(a + 0.6) * 190, orbitY = g.core.y + Math.sin(a + 0.6) * 170;
      let vx = (orbitX - p.x) / 120, vy = (orbitY - p.y) / 120;
      for (const e of g.enemies) {
        if (!e.active) continue;
        const dx = p.x - e.x, dy = p.y - e.y, d = Math.max(1, Math.hypot(dx, dy) - e.r);
        if (d < 150) { vx += (dx / d) * (90 / d) * 1.4; vy += (dy / d) * (90 / d) * 1.4; }
      }
      const len = Math.hypot(vx, vy) || 1;
      const near = g.enemies.some((e) => e.active && Math.hypot(p.x - e.x, p.y - e.y) < e.r + 45);
      return { phase: g.phase, time: g.runStats.time, hp: p.hp, x: vx / len, y: vy / len, dash: near && p.dashCd <= 0, level: g.level };
    });
    lastTime = s.time;
    if (s.phase === 'SUMMARY' || s.time >= 60) break;
    if (s.phase === 'LEVEL_UP') {
      if (down) { await touch('touchEnd'); down = false; }
      if (firstCardAt === null) {
        firstCardAt = s.time;
        await page.waitForTimeout(400);
        await usable(page, tag, 'level-up cards', '#levelup-modal .card', w, h);
        await usable(page, tag, 'level-up whole panel', '#levelup-modal .wrap', w, h);
        check(`${tag} card shows its combo`, (await page.locator('#levelup-modal .card-syn').count()) === 3);
        const fontPx = await page.evaluate(() => {
          const el = document.querySelector('#levelup-modal .card-desc');
          return parseFloat(getComputedStyle(el).fontSize) * (el.getBoundingClientRect().width / el.offsetWidth);
        });
        check(`${tag} card text >= 10 CSS px`, fontPx >= 10, +fontPx.toFixed(1));
        await page.screenshot({ path: path.join(ART, `touch-${tag}-levelup.png`) });
      }
      await page.waitForTimeout(400);
      await page.locator('#levelup-modal .card').first().tap();
      cards++;
      continue;
    }
    const to = { x: home.x + s.x * 48, y: home.y + s.y * 48, id: 1 };
    if (!down) { await touch('touchStart', [home]); down = true; }
    await touch('touchMove', [to]);
    if (s.dash) await touch('touchStart', [to, { x: dash.x + dash.w / 2, y: dash.y + dash.h / 2, id: 2 }]);
    if (s.dash) await touch('touchMove', [to]);
    await page.waitForTimeout(60);
  }
  if (down) await touch('touchEnd');
  const end = await page.evaluate(() => window.__aegis.state());
  check(`${tag} survived 60 s by touch alone`, lastTime >= 60, { time: +lastTime.toFixed(1), hp: Math.round(end.playerHp), kills: end.kills, level: end.level });
  check(`${tag} level-up card picked by tap`, cards >= 1, { cards, firstAt: firstCardAt && +firstCardAt.toFixed(1) });
  check(`${tag} tip dismissed and remembered`, await page.evaluate(() => window.__aegis.game.save.data.touchTipSeen));

  if ((await phase(page)) === 'LEVEL_UP') { await page.waitForTimeout(400); await page.locator('#levelup-modal .card').first().tap(); }
  if ((await phase(page)) === 'PLAYING') {
    // player hit: flash, damage number, screenshot
    const hit = await page.evaluate(() => {
      const g = window.__aegis.game;
      g.player.invuln = 0;
      g.damagePlayer(8);
      const f = g.hurtFlash;
      g.render();
      const c = g.engine.ctx;
      return { f, px: Array.from(c.getImageData(4, Math.round(c.canvas.height / 2), 1, 1).data) };
    });
    check(`${tag} hit flashes red screen edges`, hit.f > 0 && hit.px[0] > 120 && hit.px[0] > hit.px[2] * 1.5, hit);
    await page.screenshot({ path: path.join(ART, `touch-${tag}-hit.png`) });
    // build screen with one evolution ready and one half collected
    await page.evaluate(() => {
      const g = window.__aegis.game;
      g.weapons = [{ id: 'pulse', level: 5, evolved: false, cd: 0, turretCd: 0 }, { id: 'tesla', level: 3, evolved: false, cd: 0, turretCd: 0 }];
      g.passives.clear();
      g.passives.set('overclock', 1);
      window.__aegis.grantXp(g.xpNeeded);
    });
    await page.waitForSelector('#levelup-modal.show');
    await page.waitForTimeout(400);
    await usable(page, tag, 'evolution level-up panel', '#levelup-modal .wrap', w, h);
    const text = await page.locator('#levelup-modal').innerText();
    check(`${tag} evolve-ready state is spelled out`, text.includes('EVOLVE READY'));
    await page.screenshot({ path: path.join(ART, `touch-${tag}-evolve.png`) });
  }
  check(`${tag} no console/page errors`, errors.length === 0, errors.slice(0, 3));
  await ctx.close();
}

try {
  for (const [w, h] of [[390, 844], [844, 390], [907, 510]]) await run(w, h);
} finally {
  await browser.close();
  server.close();
}
console.log(`\n${total - failed}/${total} touch checks passed`);
process.exit(failed ? 1 : 0);
