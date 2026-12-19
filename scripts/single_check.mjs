// Checks release/single_ready/index.html (npm run build:single):
//   1. the only external URL in the file is the CrazyGames SDK (allow list below); nothing relative is left
//   2. opened from file:// with every network request blocked, it boots, starts a run, renders and plays
//      ~3 s without page errors, and requests nothing except the (blocked) SDK script
// usage: npm run check:single
import { chromium } from 'playwright';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const FILE = resolve('release/single_ready/index.html');
const ALLOWED = ['https://sdk.crazygames.com/crazygames-sdk-v3.js'];
const NAMESPACES = /^https?:\/\/(www\.w3\.org|scripts\.sil\.org|openfontlicense\.org|github\.com\/googlefonts|fonts\.google\.com)/;
const problems = [];
if (!existsSync(FILE)) { console.error('single_check: run npm run build:single first'); process.exit(1); }
const html = readFileSync(FILE, 'utf8');
// URLs outside the licence comment
const body = html.replace(/<!--[\s\S]*?-->/g, '');
const urls = [...new Set(body.match(/https?:\/\/[^\s"'`)<>\\]+/g) ?? [])].filter((u) => !NAMESPACES.test(u));
const bad = urls.filter((u) => !ALLOWED.includes(u));
if (bad.length) problems.push('URLs outside the allow list: ' + bad.join(', '));
if (!/<script>[\s\S]{1000,}<\/script>/.test(html) && !/<script type="module">/.test(html)) problems.push('game script not inlined');
if (!html.includes('data:font/woff2;base64,')) problems.push('fonts not inlined');
if (!/SIL Open Font License/.test(html)) problems.push('OFL licence comment missing');

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const reqs = [];
const errors = [];
await ctx.route(/^https?:/, (r) => { reqs.push(r.request().url()); return r.abort(); });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(pathToFileURL(FILE).href + '?debug=1');
let state = null;
try {
  await page.waitForFunction('window.__aegis && window.__aegis.ready === true', null, { timeout: 15000 });
  await page.click('#btn-play');
  await page.waitForFunction("window.__aegis.state().phase === 'PLAYING'", null, { timeout: 5000 });
  await page.evaluate(() => window.__aegis.godMode());
  await page.waitForTimeout(3000);
  state = await page.evaluate(() => window.__aegis.state());
  const fonts = await page.evaluate(() => document.fonts.check('900 20px Orbitron'));
  if (!fonts) problems.push('Orbitron font not available from the inlined data');
  if (!(state.gameTime > 1.5)) problems.push('game did not run: gameTime ' + state.gameTime);
  if (!(state.enemies > 0)) problems.push('no enemies spawned');
} catch (e) {
  problems.push('boot/play failed: ' + e.message.split('\n')[0]);
}
const other = reqs.filter((u) => !ALLOWED.includes(u));
if (other.length) problems.push('network requests besides the SDK: ' + other.join(', '));
if (errors.length) problems.push('page errors: ' + errors.join(' | '));
await browser.close();
console.log(`single file ${(Buffer.byteLength(html) / 1024).toFixed(1)} KB · URLs: ${urls.join(', ') || 'none'} · requests: ${reqs.length} (${reqs.join(', ')}) · wave ${state?.wave} t=${state?.gameTime?.toFixed?.(1)}s enemies ${state?.enemies}`);
if (problems.length) { console.error('single_check FAILED\n- ' + problems.join('\n- ')); process.exit(1); }
console.log('single_check OK');
