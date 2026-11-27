// Browser checks for the reading pages. Covers the "Interaction", "Responsive" and
// "No JavaScript" sections of spec-design/reading-stack/TESTING.md.
//
//   npm i --no-save playwright && npx playwright install chromium   (once)
//   node tests/e2e.mjs                                               (serves docs/ on a free local port)
//
// Set OFFLINE=1 to block Google Fonts, analytics and Open Library (CI / sandboxed runs).
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs');
const server = spawn('python3', ['-u', '-m', 'http.server', '--bind', '127.0.0.1', '0'], {
  cwd: root, stdio: ['ignore', 'pipe', 'ignore']
});
let BASE;

const fails = [];
const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fails.push(msg); };
let browser;

async function page(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', e => p.errors.push(e.message));
  if (process.env.OFFLINE) await p.route(/googletagmanager|fonts\.googleapis|fonts\.gstatic|openlibrary/, r => r.abort());
  return p;
}

try {
  const [startup] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(5000) });
  const port = startup.toString().match(/port (\d+)/)?.[1];
  if (!port) throw new Error(`Could not start the preview server: ${startup}`);
  BASE = `http://127.0.0.1:${port}`;
  browser = await chromium.launch({ args: ['--no-proxy-server'] });

  console.log('Interaction (desktop 1440)');
  let p = await page();
  await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  check(await p.locator('#no-259 .slab').getAttribute('aria-pressed') === 'true', 'newest book is selected on load');
  check(await p.locator('#pile img').count() === 0, 'the pile contains no images');
  const cover = p.locator('#card .card__cover');
  check(await cover.evaluate(image => image.decode().then(() => image.naturalWidth > 0 && image.src === location.origin + '/covers/259.jpg', () => false)), 'the card loads the newest book’s local cover');
  check(await p.locator('.card__spine-credit').count() === 0, 'the card has no spine credit');
  await p.click('#no-246 .slab');
  check(await p.locator('#card .card__title').textContent() === 'Everything Is Tuberculosis', 'clicking a slab updates the card title');
  check((await p.locator('#card .card__note').textContent()).startsWith('An unserious book'), 'card shows that book\'s verdict');
  check(await p.locator('#card .card__note').evaluate(e => e.getBoundingClientRect().bottom <= innerHeight), 'clicking a book near the top brings its verdict into view');
  check(await p.locator('#no-246 .slab').getAttribute('aria-pressed') === 'true' && await p.locator('#no-259 .slab').getAttribute('aria-pressed') === 'false', 'exactly one slab is pressed');
  check(!(await p.locator('#card .card__hit').isVisible()), 'no Greatest hit badge on a book that is not one');
  check(new URL(p.url()).hash === '#no-246', 'URL hash updates to #no-246');
  await p.locator('#no-246 .slab').focus();
  await p.keyboard.press('ArrowDown');
  check(await p.evaluate(() => document.activeElement.closest('li').id) === 'no-245', 'ArrowDown moves focus to the next book');
  await p.click('#hits-toggle');
  check(await p.locator('#hits-toggle').getAttribute('aria-pressed') === 'true', 'greatest-hits toggle reports pressed');
  check(await p.locator('#hitlist').isVisible() && await p.locator('#hitlist li').count() === 11, 'greatest-hits shortlist shows 11 books');
  check(await p.locator('#pile').evaluate(e => e.classList.contains('hits-on')), 'pile enters highlight mode');
  await p.locator('#hitlist a').first().click();
  await p.waitForTimeout(600);
  const hitId = await p.locator('#hitlist a').first().getAttribute('data-jump');
  check(await p.locator(`#${hitId} .slab`).getAttribute('aria-pressed') === 'true', 'shortlist link selects that book');
  check(await p.locator('#card .card__hit').isVisible(), 'card shows the Greatest hit badge');
  check(await p.locator(`#${hitId} .slab`).evaluate(e => { const r = e.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }), 'shortlist link scrolls the book into view');
  const cardTop = await p.locator('#card').evaluate(e => e.getBoundingClientRect().top);
  check(cardTop >= 0 && cardTop < 900, 'card stays on screen while deep in the pile (sticky)');
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.click('#no-246 .slab');
  check(await p.locator('#no-246 .slab').evaluate(e => getComputedStyle(e).opacity === '1'), 'a selected book stays visible with greatest hits highlighted');
  check(p.errors.length === 0, `no page errors (${p.errors.join('; ')})`);

  console.log('Deep links');
  await p.close();
  p = await page();                       // fresh load, as when arriving from another site
  await p.goto(BASE + '/#no-100', { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(200);
  check(await p.locator('#card .card__tag').textContent() === 'No. 100', '/#no-100 opens that book');
  await p.evaluate(() => { location.hash = 'no-50'; });   // in-page hash change
  await p.waitForTimeout(200);
  check(await p.locator('#card .card__tag').textContent() === 'No. 50', 'changing the hash in place selects that book');
  for (const h of ['books', 'current', 'hits', 'lists', 'abandoned']) {
    const f = await page();
    await f.goto(BASE + '/#' + h, { waitUntil: 'domcontentloaded' });
    await f.waitForURL('**/list/#' + h, { timeout: 3000 }).catch(() => {});
    check(f.url().endsWith('/list/#' + h), `old link /#${h} lands on /list/#${h}`);
    await f.close();
  }

  console.log('Responsive');
  for (const [w, h] of [[320, 640], [390, 844], [768, 1024], [1440, 900]]) {
    const q = await page({ viewport: { width: w, height: h }, isMobile: w < 768, hasTouch: w < 768 });
    for (const url of ['/', '/list/']) {
      await q.goto(BASE + url, { waitUntil: 'domcontentloaded' });
      const over = await q.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(over <= 0, `${w}px ${url}: no horizontal scroll (${over}px over)`);
    }
    await q.close();
  }
  const smallDesktop = await page({ viewport: { width: 920, height: 800 } });
  await smallDesktop.goto(BASE + '/#no-100', { waitUntil: 'domcontentloaded' });
  check(await smallDesktop.locator('#card').evaluate(e => e.getBoundingClientRect().top >= 0), '920px: the selected book card stays beside the pile');
  await smallDesktop.close();

  const m = await page({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await m.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  check(!(await m.locator('#card').isVisible()), 'phone: no card until a book is tapped');
  await m.locator('#no-240 .slab').tap();
  await m.waitForTimeout(400);
  check(await m.locator('#card').isVisible(), 'phone: tapping a book opens the bottom sheet');
  const slabBox = await m.locator('#no-240 .slab').boundingBox();
  const sheetBox = await m.locator('#card').boundingBox();
  check(slabBox.y + slabBox.height <= sheetBox.y, 'phone: the tapped book stays visible above the sheet');
  const targets = await m.$$eval('.btn, .card__close, .top__nav a', els => els.filter(e => e.offsetParent).map(e => e.getBoundingClientRect().height).filter(h => h < 44));
  check(targets.length === 0, `phone: buttons and nav links are at least 44px tall (${targets.length} small)`);
  await m.locator('.card__close').tap();
  check(!(await m.locator('#card').isVisible()), 'phone: close button dismisses the sheet');
  await m.locator('#no-239 .slab').tap();
  await m.locator('.card__close').focus();
  await m.keyboard.press('Escape');
  check(!(await m.locator('#card').isVisible()), 'Escape dismisses the sheet');
  check(await m.locator('#no-239 .slab').evaluate(e => e === document.activeElement), 'Escape from the sheet restores focus to the selected book');
  await m.goto(BASE + '/#quit-4', { waitUntil: 'domcontentloaded' });
  const floorBook = await m.locator('#quit-4 .slab').boundingBox();
  const floorSheet = await m.locator('#card').boundingBox();
  check(floorBook.y >= 0 && floorBook.y + floorBook.height <= floorSheet.y, 'phone: the last abandoned book stays visible above the sheet');

  console.log('No JavaScript');
  const n = await page({ javaScriptEnabled: false });
  await n.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  check(await n.locator('#pile .slab').count() === 259, 'stack renders all 259 books without JS');
  check(await n.locator('a[href="/list/"]').first().isVisible(), 'plain list link is visible without JS');
  check((await n.locator('#card .card__title').textContent()).length > 0, 'card shows the newest book without JS');
  await n.setViewportSize({ width: 390, height: 844 });
  check(await n.locator('#card').isVisible(), 'phone: the newest book card remains visible without JS');
} finally {
  await browser?.close();
  server.kill();
}
console.log(fails.length ? `\nFAILED: ${fails.length}` : '\nAll browser checks passed.');
process.exit(fails.length ? 1 : 0);
