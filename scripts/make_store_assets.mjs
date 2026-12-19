// Builds the CrazyGames store assets from the production build (dist/):
//   store_assets/cover_landscape_1920x1080.png, cover_portrait_800x1200.png, cover_square_800x800.png
//   store_assets/preview_landscape_1920x1080.mp4, preview_portrait_1080x1620.mp4
// usage: npm run build && CHROME="<path to chrome>" node scripts/make_store_assets.mjs [covers|landscape|portrait]
// Every frame is real gameplay rendered by the game (debug hooks only skip waiting and keep the ship alive).
import { serveDist, launch, openGame, injectTool, saveCover, useIntro, startVideo, stopVideo, probeVideo, sleep, saveThumbs } from './store_lib.mjs';

const only = process.argv[2] || 'all';
const TOOL = {
  canvas: '#game', font: 'Orbitron, "Exo 2", sans-serif', fontLoad: '900 64px Orbitron',
  l1: 'AEGIS CORE', l2: 'NEON BASTION', c1: '#dffcff', c2: '#fde047', glow: '#00f0ff',
  // no tagline: it is unreadable at 250 px and the portal submission has none (IMPROVEMENTS.md, 2026-12-13)
};
/** preview length: 19.8 s at 30 fps (portal rule 15-20 s) */
const FPS = 30;
const VIDEO_FRAMES = Math.round(19.8 * FPS);
const SAVE = `localStorage.setItem('aegis_core_save_v1', JSON.stringify({ version: 1, cores: 0, plays: 3, muted: true, bestWave: 4 }))`;

const { srv, port } = await serveDist();
const browser = await launch();
const URL = `http://127.0.0.1:${port}/?debug=1`;

async function boot() {
  const page = await openGame(browser, URL, { width: 1920, height: 1080 }, SAVE);
  await page.waitForFunction('window.__aegis && window.__aegis.ready === true', null, { timeout: 15000 });
  await injectTool(page, TOOL);
  await page.click('#btn-play');
  await sleep(page, 400);
  await page.evaluate('window.__aegis.godMode()');
  return page;
}

/** pick level-up cards, preferring the flashy weapons */
async function pickCards(page, prefer = ['Orbital Blades', 'Arc Tesla', 'Seeker', 'Frost', 'Turret', 'Pulse']) {
  for (let i = 0; i < 12; i++) {
    if (!(await page.locator('#levelup-modal.show').count())) return;
    const cards = page.locator('#levelup-modal .card');
    const names = await cards.allInnerTexts();
    let idx = 0;
    outer: for (const p of prefer) for (let k = 0; k < names.length; k++) if (names[k].includes(p)) { idx = k; break outer; }
    await cards.nth(idx).click();
    await sleep(page, 60);
  }
}

async function armUp(page, rounds = 9) {
  for (let i = 0; i < rounds; i++) { await page.evaluate('window.__aegis.grantXp(500)'); await sleep(page, 80); await pickCards(page); }
}

/** move the ship in a loop around the core for ms, auto-picking any level-up */
async function play(page, ms) {
  const keys = [['KeyW', 'KeyD'], ['KeyD', 'KeyS'], ['KeyS', 'KeyA'], ['KeyA', 'KeyW']];
  const t0 = Date.now(); let i = 0;
  while (Date.now() - t0 < ms) {
    const ks = keys[i % 4];
    for (const k of ks) await page.keyboard.down(k);
    await sleep(page, 420);
    for (const k of ks) await page.keyboard.up(k);
    if (i % 5 === 2) await page.keyboard.press('Space');
    if (await page.locator('#levelup-modal.show').count()) await pickCards(page);
    i++;
  }
}

/** freeze one frame where no enemy shows its white hit-flash */
async function freezeClean(page) {
  for (let i = 0; i < 60; i++) {
    await sleep(page, 50);
    const flashing = await page.evaluate(() => window.__aegis.game.enemyPool.items.some((e) => e.active && e.flash > 0));
    if (!flashing) break;
  }
  await page.evaluate(() => window.__store.freeze());
}

/**
 * Key-art composition, built to read at 250 px: a large bright core ring in the middle, the ship lower-left firing
 * at the boss, and only two more threats (big Breakers charging the core). Every other enemy and enemy bullet is
 * cleared, so the thumbnail shows three clear shapes instead of a field of specks.
 */
async function stage(page, tight = false) {
  await page.evaluate((tight) => {
    const A = window.__aegis;
    const g = A.game;
    A.coreBoost(1.35);
    g.waveDirector.spawnAcc = -1e9; // no new spawns while the shot is composed
    g.player.x = tight ? 500 : 455; g.player.y = tight ? 600 : 565;
    for (const e of g.enemyPool.items) if (e.active && !e.boss) e.active = false;
    for (const p of g.projectiles.items) if (p.active && p.kind === 'enemy') p.active = false;
    const boss = g.enemyPool.items.find((e) => e.active && e.boss);
    if (boss) {
      boss.x = tight ? 790 : 960; boss.y = tight ? 560 : 455;
      boss.r = (boss.baseR ??= boss.r) * 1.15;
    }
    const spots = tight ? [[455, 300], [835, 330]] : [[300, 330], [1035, 655]];
    for (const [x, y] of spots) {
      const b = g.spawnEnemy('breaker', x, y, 30, 0.01);
      b.r *= 1.7;
      b.spawnT = 0;
    }
  }, tight);
  await sleep(page, 350);
}

async function covers() {
  const page = await boot();
  await armUp(page, 10);
  await page.evaluate('window.__aegis.setWave(9)');
  await play(page, 8000);
  await page.evaluate("window.__aegis.spawnBoss('boss2')");
  await play(page, 3200);
  await page.evaluate('window.__aegis.hideHud(true)');
  await stage(page);
  await freezeClean(page);
  await saveCover(page, 'cover_landscape_1920x1080.png', 1920, 1080, { fx: 0.5, fy: 0.5 });
  await page.evaluate(() => window.__store.unfreeze());
  await stage(page, true);
  await freezeClean(page);
  await saveCover(page, 'cover_portrait_800x1200.png', 800, 1200, { fx: 0.5, fy: 0.5 });
  await saveCover(page, 'cover_square_800x800.png', 800, 800, { fx: 0.5, fy: 0.5 });
  await page.evaluate(() => window.__aegis.coreBoost(1));
  await page.context().close();
  // 250 px downscales (how the portal grid shows them): tests/artifacts/thumb_*.png
  await saveThumbs(browser, ['cover_landscape_1920x1080.png', 'cover_portrait_800x1200.png', 'cover_square_800x800.png'], 250);
}

/** keep playing until the recording holds `frames` frames */
async function playUntil(page, frames) {
  while ((await page.evaluate(() => window.__store.frames())) < frames) await play(page, 400);
}

async function video(W, H, name) {
  const page = await boot();
  await armUp(page, 3);
  await page.evaluate('window.__aegis.setWave(3)');
  await play(page, 2500);
  // the intro frame is the finished key-art cover (portrait video uses the 2:3 portrait cover)
  await useIntro(page, W, H, W > H ? 'cover_landscape_1920x1080.png' : 'cover_portrait_800x1200.png');
  await startVideo(page, W, H, VIDEO_FRAMES);
  // beats are placed by recorded frame count, so the length does not depend on how fast the page runs
  await playUntil(page, 1.5 * FPS);
  await page.evaluate(() => window.__store.caption('DEFEND THE AEGIS CORE'));
  await playUntil(page, 5.0 * FPS);
  await armUp(page, 6);
  await page.evaluate('window.__aegis.setWave(7)');
  await page.evaluate(() => window.__store.caption('6 WEAPONS · 3 EVOLUTIONS'));
  await playUntil(page, 9.6 * FPS);
  await page.evaluate("window.__aegis.spawnBoss('boss1')");
  await page.evaluate(() => window.__store.caption('EPIC BOSS WAVES'));
  await playUntil(page, 14.2 * FPS);
  await page.evaluate('window.__aegis.damageBoss(99999)');
  await page.evaluate(() => window.__store.caption('SURVIVE ALL 10 WAVES'));
  await playUntil(page, VIDEO_FRAMES - 1.5 * FPS); // room for the 0.6 s fade back to the cover
  const file = await stopVideo(page, name, VIDEO_FRAMES);
  console.log('  probe', JSON.stringify(await probeVideo(browser, file)));
  await page.context().close();
}

if (only === 'all' || only === 'covers') await covers();
if (only === 'all' || only === 'landscape') await video(1920, 1080, 'preview_landscape_1920x1080.mp4');
if (only === 'all' || only === 'portrait') await video(1080, 1620, 'preview_portrait_1080x1620.mp4');
await browser.close();
srv.close();
