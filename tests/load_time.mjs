// Cold-load time on a throttled phone profile: CPU 4x slower, throttled network, no cache.
// "ready" = the title's PLAY button is up; "playable" = a tap on it has started the run.
//   npm run build:single && node tests/load_time.mjs        (--real-sdk loads the CrazyGames SDK from its CDN)
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
const REAL_SDK = process.argv.includes('--real-sdk');
const NETS = { 'slow4g (1.6 Mbps, 150 ms)': [1.6e6, 150], 'slow3g (400 kbps, 400 ms)': [4e5, 400] };
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
let worst = 0;
for (const [build, dir] of [['dist', 'dist'], ['single', 'release/single_ready']]) {
  const root = path.join(BASE, dir);
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent((req.url || '/').split('?')[0]);
    const file = path.join(root, url === '/' ? 'index.html' : url);
    if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  for (const [net, [bps, latency]] of Object.entries(NETS)) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    if (!REAL_SDK) await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency, downloadThroughput: bps / 8, uploadThroughput: bps / 8 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const t0 = Date.now();
    await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'commit' });
    await page.locator('#btn-play').waitFor({ state: 'visible', timeout: 60000 });
    const ready = (Date.now() - t0) / 1000;
    await page.locator('#btn-play').tap();
    await page.locator('#touch-pause.show').waitFor({ timeout: 30000 });
    const playable = (Date.now() - t0) / 1000;
    worst = Math.max(worst, playable);
    console.log(`${build.padEnd(7)} ${net.padEnd(28)} ready ${ready.toFixed(2)}s   playable ${playable.toFixed(2)}s`);
    await ctx.close();
  }
  server.close();
}
await browser.close();
console.log(`worst ${worst.toFixed(2)}s (limit 10s)${REAL_SDK ? ' · real SDK' : ' · SDK stubbed'}`);
process.exit(worst < 10 ? 0 : 1);
