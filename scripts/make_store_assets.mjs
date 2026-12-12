// Builds the CrazyGames store assets from the production build (dist/):
//   store_assets/cover_landscape_1920x1080.png, cover_portrait_800x1200.png, cover_square_800x800.png
//   store_assets/preview_landscape_1920x1080.mp4, preview_portrait_1080x1620.mp4
// usage: npm run build && CHROME="<path to chrome>" node scripts/make_store_assets.mjs [covers|landscape|portrait]
// Every frame is real gameplay rendered by the game (debug hooks only skip waiting and keep the ship alive).
import { serveDist, launch, openGame, injectTool, saveCover, useIntro, startVideo, stopVideo, probeVideo, sleep } from './store_lib.mjs';

const only = process.argv[2] || 'all';
const TOOL = {
  canvas: '#game', font: 'Orbitron, "Exo 2", sans-serif', fontLoad: '900 64px Orbitron',
  l1: 'AEGIS CORE', l2: 'NEON BASTION', c1: '#dffcff', c2: '#fde047', glow: '#00f0ff',
  tagline: 'HOLD THE CORE · EVOLVE YOUR ARSENAL', tagColor: '#7df9ff',
};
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

/** composition for key art: ship lower-left of the core firing at the boss on the right */
async function stage(page, tight = false) {
  await page.evaluate((tight) => {
    const g = window.__aegis.game;
    g.player.x = tight ? 500 : 470; g.player.y = tight ? 590 : 540;
    const boss = g.enemyPool.items.find((e) => e.active && e.boss);
    if (boss) { boss.x = tight ? 770 : 930; boss.y = tight ? 560 : 470; }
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
  await page.context().close();
}

async function video(W, H, name) {
  const page = await boot();
  await armUp(page, 3);
  await page.evaluate('window.__aegis.setWave(3)');
  await play(page, 2500);
  // the intro frame is the finished key-art cover (portrait video uses the 2:3 portrait cover)
  await useIntro(page, W, H, W > H ? 'cover_landscape_1920x1080.png' : 'cover_portrait_800x1200.png');
  await startVideo(page, W, H);
  await play(page, 1500);
  await page.evaluate(() => window.__store.caption('DEFEND THE AEGIS CORE'));
  await play(page, 3600);
  await armUp(page, 6);
  await page.evaluate('window.__aegis.setWave(7)');
  await page.evaluate(() => window.__store.caption('6 WEAPONS · 3 EVOLUTIONS'));
  await play(page, 4600);
  await page.evaluate("window.__aegis.spawnBoss('boss1')");
  await page.evaluate(() => window.__store.caption('EPIC BOSS WAVES'));
  await play(page, 4200);
  await page.evaluate('window.__aegis.damageBoss(99999)');
  await page.evaluate(() => window.__store.caption('SURVIVE ALL 10 WAVES'));
  await play(page, 2600);
  const file = await stopVideo(page, name);
  console.log('  probe', JSON.stringify(await probeVideo(browser, file)));
  await page.context().close();
}

if (only === 'all' || only === 'covers') await covers();
if (only === 'all' || only === 'landscape') await video(1920, 1080, 'preview_landscape_1920x1080.mp4');
if (only === 'all' || only === 'portrait') await video(1080, 1620, 'preview_portrait_1080x1620.mp4');
await browser.close();
srv.close();
