// The test page in a real browser, with controllers made up by the test. Needs playwright.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const engine = process.env.BROWSER || 'chromium'; // or firefox, webkit
const playwright = createRequire(import.meta.url)('playwright');
await import('../scripts/build-site.mjs');
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  try { const body = await readFile(join(dist, path === '/' ? 'index.html' : path)); res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'text/html' }).end(body); } catch { res.writeHead(404).end(); }
}).listen(0);
await new Promise((r) => server.once('listening', r));
const shots = process.argv[2];
const browser = await playwright[engine].launch();
try {
  for (const [name, options] of [['computer', { viewport: { width: 1280, height: 900 } }], ['phone', { viewport: { width: 320, height: 700 }, hasTouch: true, ...(engine === 'firefox' ? {} : { isMobile: true }) }]]) {
    const page = await (await browser.newContext(options)).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript(() => {
      window.fake = [];
      navigator.getGamepads = () => window.fake;
      window.plug = (index, id, down = [], axes = [0, 0, 0, 0], mapping = 'standard') => {
        window.fake[index] = { index, id, mapping, connected: true, axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })) };
      };
    });
    await page.goto(`http://localhost:${server.address().port}/`);
    const lit = (player) => page.locator(`.card:nth-child(${player}) .on`).evaluateAll((els) => els.map((e) => e.dataset.b));
    const settle = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.evaluate(() => { plug(0, 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', [0, 14], [0.9, 0.2, 0, 0]); plug(1, 'Odd pad', [], [], ''); });
    await settle();
    assert.deepEqual(await lit(1), ['LEFT', 'A']);
    assert.match(await page.locator('.card:nth-child(1) [data-b=A] text').textContent(), /✕/);
    assert.match(await page.locator('#odd').textContent(), /Odd pad/);
    await page.selectOption('#style', 'xbox'); await settle();
    assert.equal(await page.locator('.card:nth-child(1) [data-b=A] text').textContent(), 'A');
    await page.selectOption('#style', 'auto');
    await page.evaluate(() => { plug(2, 'Xbox 360 Controller (XInput STANDARD GAMEPAD)', [1]); }); await settle();
    assert.deepEqual(await lit(2), ['B']);
    if (shots) await page.screenshot({ path: join(shots, `${name}.png`), fullPage: true });
    await page.evaluate(() => { fake = [null, null, fake[2]]; plug(2, fake[2].id); }); await settle();
    assert.match(await page.locator('.card:nth-child(1) .name').textContent(), /unplugged/);
    await page.keyboard.down('KeyX'); await settle();
    assert.deepEqual(await lit(1), ['B']);
    await page.keyboard.up('KeyX'); await settle();
    assert.deepEqual(await lit(1), []);
    // A real press on the screen buttons, through the browser's own pointer events.
    await page.locator('#face').scrollIntoViewIfNeeded();
    const box = await page.locator('#face b').nth(3).boundingBox();
    await page.mouse.move(box.x + 20, box.y + 20); await page.mouse.down(); await settle();
    assert.deepEqual(await lit(1), ['A']);
    await page.mouse.move(5, 5); await page.mouse.up(); await settle();
    assert.deepEqual(await lit(1), []);
    await page.locator('.card:nth-child(2) select').selectOption('3'); await settle();
    assert.match(await page.locator('.card:nth-child(3) .name').textContent(), /Xbox/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), options.viewport.width, 'no sideways scrolling');
    assert.deepEqual(errors, []);
    console.log(`${engine}, ${name}: ok`);
  }
} finally { await browser.close(); server.close(); }
