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
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs');
const { current } = JSON.parse(await readFile(new URL('../data/reading.json', import.meta.url), 'utf8'));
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

const drawerReady = p => p.waitForFunction(() => {
  const drawer = document.querySelector('#drawer');
  return !drawer.hidden && drawer.getAnimations().every(animation => animation.playState === 'finished');
});

async function checkDeepDrawer(p, width) {
  const spine = p.locator('#no-120 > .slab');
  await spine.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().top - innerHeight + 80));
  if (width === 390) await spine.tap();
  else await spine.click();
  await drawerReady(p);
  check(await p.locator('#no-120 > #drawer').evaluate(el => {
    const { top, bottom } = el.getBoundingClientRect();
    return el.previousElementSibling.getBoundingClientRect().top >= 0 && top >= 0 && bottom <= innerHeight + 1;
  }), `D6 ${width}px: No. 120 and its whole drawer fit after a click deep in the pile`);
}

async function checkMilestone(p, width) {
  check(await p.locator('#no-200').evaluate(item => {
    const mark = getComputedStyle(item, '::before');
    const end = item.getBoundingClientRect().left + parseFloat(mark.left);
    const gap = item.firstElementChild.getBoundingClientRect().left - end;
    return mark.content === '"No. 200"' && gap >= 0 && gap <= 24;
  }), `D11 ${width}px: milestone No. 200 ends within 24px of its spine`);
}

async function checkReadingNowSizes(p, width) {
  const sizes = await p.locator('.pile--now .slab').evaluateAll(spines =>
    spines.map(spine => [spine.offsetWidth, spine.offsetHeight]));
  const measured = current.map(({ spine }, i) => ({ ...spine, size: sizes[i] }))
    .filter(book => book.lengthIn && book.thicknessIn);
  const first = measured[0];
  const pixelsPerInch = first && first.size[0] / first.lengthIn;
  check(measured.length > 0 && measured.every(({ lengthIn, thicknessIn, size: [w, h] }) =>
    Math.abs(w - lengthIn * pixelsPerInch) <= 1 &&
    Math.abs(h - Math.max(12, thicknessIn * pixelsPerInch)) <= 1),
    `${width}px: measured reading-now spines retain their relative print lengths and thicknesses`);
}

async function drawerClearsFloor(page) {
  return page.locator('#drawer').evaluate(drawer => {
    const bounds = drawer.getBoundingClientRect();
    const group = document.querySelectorAll('#quit-label, .pile--quit .slab');
    return [...group].every(element => {
      const rect = element.getBoundingClientRect();
      return bounds.right <= rect.left || bounds.left >= rect.right ||
        bounds.bottom <= rect.top || bounds.top >= rect.bottom;
    });
  });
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
  const drawer = p.locator('#drawer');
  const spine246 = p.locator('#no-246 > .slab');
  check(await drawer.isHidden() && await p.locator('.slab[aria-expanded="true"]').count() === 0,
    'desktop starts with every book preview closed');
  await checkReadingNowSizes(p, 1440);
  await p.locator('#no-259 > .slab').click();
  await p.reload({ waitUntil: 'domcontentloaded' });
  await drawerReady(p);
  check(await p.locator('#no-259 > #drawer').isVisible(), 'reloading a selected book restores its preview from the URL');
  check(await p.locator('#pile .slab img').count() === 0, 'the finished spines contain no images');
  const cover = drawer.locator('.drawer__cover');
  check(await cover.evaluate(image => image.decode().then(() => image.naturalWidth > 0 && image.src === location.origin + '/covers/259.jpg', () => false)), 'the drawer loads the newest book’s local cover');
  check(await drawer.locator('.drawer__newer').isDisabled(), 'D5 Newer is disabled on No. 259');
  await spine246.click();
  await drawerReady(p);
  check(await p.locator('#no-246 > .slab + #drawer').evaluate(el => {
    const drawer = el.getBoundingClientRect();
    const spine = el.previousElementSibling.getBoundingClientRect();
    const gap = drawer.top - spine.bottom;
    return gap >= 0 && gap <= 16 && drawer.left < spine.right && drawer.right > spine.left;
  }), 'D1 the drawer sits immediately below No. 246 and overlaps it horizontally');
  check(await drawer.locator('.drawer__title').textContent() === 'Everything Is Tuberculosis', 'D2 the drawer shows the title');
  check((await drawer.locator('.drawer__note').textContent()).startsWith('An unserious book'), 'D2 the drawer shows the verdict');
  check(await drawer.locator('.drawer__tag').textContent() === 'No. 246', 'D2 the drawer shows the book number');
  check(!(await drawer.locator('.drawer__hit').isVisible()), 'D2 the drawer hides the badge for a non-hit');
  check(await drawer.locator('.drawer__note').evaluate(e => e.getBoundingClientRect().bottom <= innerHeight), 'clicking a book near the top brings its verdict into view');
  check(await drawer.count() === 1 && await p.locator('.slab[aria-expanded="true"]').count() === 1 &&
    await spine246.getAttribute('aria-expanded') === 'true', 'D3 exactly one drawer and one expanded spine');
  check(new URL(p.url()).hash === '#no-246', 'URL hash updates to #no-246');
  await spine246.focus();
  await p.keyboard.press('ArrowDown');
  check(await p.evaluate(() => document.activeElement.closest('li').id) === 'no-245', 'ArrowDown moves focus to the next book');
  await spine246.click();
  check(!(await drawer.isVisible()) && await spine246.getAttribute('aria-expanded') === 'false', 'D4 clicking the same spine closes the drawer');
  await spine246.press('Enter');
  await drawer.locator('.drawer__close').click();
  check(!(await drawer.isVisible()) && await spine246.evaluate(el => el === document.activeElement), 'D4 the close button hides the drawer and restores focus');
  await spine246.press('Space');
  await drawer.locator('.drawer__close').focus();
  await p.keyboard.press('Escape');
  check(!(await drawer.isVisible()) && await spine246.evaluate(el => el === document.activeElement), 'D4 Escape from the drawer closes it and restores focus');
  await spine246.click();
  await drawer.locator('.drawer__older').click();
  await drawerReady(p);
  check(await p.locator('#no-245 > #drawer').isVisible() && await p.locator('#no-245 > .slab').evaluate(el => el === document.activeElement),
    'D5 Older opens No. 245 and focuses its spine');
  check(await p.locator('.pile--now .slab').evaluateAll(spines => spines.every(spine => {
    const style = getComputedStyle(spine);
    const swatch = document.createElement('span').style;
    swatch.color = style.getPropertyValue('--bg');
    return style.backgroundColor === swatch.color;
  })), 'reading-now spines use their palette backgrounds');
  await p.locator('#now-1 > .slab').click();
  check(await p.locator('#now-1 > #drawer .drawer__newer').isDisabled(), 'D5 Newer is disabled on the first reading-now book');
  check(await p.locator('#now-1 > #drawer .drawer__cover').evaluate(image =>
    image.decode().then(() => image.naturalWidth > 1 && new URL(image.src).pathname === '/covers/stand-the-fck-out.jpg', () => false)
  ), 'the first reading-now book opens with its local cover');

  await p.click('#hits-toggle');
  check(await p.locator('#hits-toggle').getAttribute('aria-pressed') === 'true', 'greatest-hits toggle reports pressed');
  check(await p.locator('#hitlist').isVisible() && await p.locator('#hitlist li').count() === 11, 'greatest-hits shortlist shows 11 books');
  check(await p.locator('#pile').evaluate(e => e.classList.contains('hits-on')), 'pile enters highlight mode');
  await p.locator('#hitlist a').first().click();
  const hitId = await p.locator('#hitlist a').first().getAttribute('data-jump');
  await p.waitForFunction(id => Math.abs(document.querySelector('#' + id + ' > .slab').getBoundingClientRect().top - innerHeight / 4) < 2, hitId);
  check(await p.locator(`#${hitId} > .slab`).getAttribute('aria-expanded') === 'true', 'shortlist link opens that book');
  check(await drawer.locator('.drawer__hit').isVisible(), 'D2 the drawer shows the Greatest hit badge');
  check(await p.locator(`#${hitId} .slab`).evaluate(e => { const r = e.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }), 'shortlist link scrolls the book into view');
  await checkDeepDrawer(p, 1440);
  await checkMilestone(p, 1440);
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await spine246.click();
  check(await spine246.evaluate(e => getComputedStyle(e).opacity === '1'), 'a selected book stays visible with greatest hits highlighted');
  await p.locator('#hits-toggle').click();
  await spine246.press('Escape');
  const floor = p.locator('.foot');
  const floorBefore = await floor.evaluate(el => el.getBoundingClientRect().top + scrollY);
  check(await spine246.evaluate(async el => {
    el.click();
    await new Promise(requestAnimationFrame);
    const drawer = el.nextElementSibling;
    return drawer.id === 'drawer' && getComputedStyle(drawer).opacity === '1' &&
      drawer.offsetHeight === drawer.querySelector('.drawer__content').offsetHeight;
  }), 'D9 reduced motion opens the full drawer within one frame');
  check(await drawer.evaluate((el, floorBefore) => {
    const { top, bottom, height } = el.getBoundingClientRect();
    const { marginTop, marginBottom } = getComputedStyle(el);
    const floorAfter = document.querySelector('.foot').getBoundingClientRect().top + scrollY;
    const added = height + parseFloat(marginTop) + parseFloat(marginBottom);
    const spineBottom = el.previousElementSibling.getBoundingClientRect().bottom;
    const nextTop = el.parentElement.nextElementSibling.getBoundingClientRect().top;
    return Math.abs(floorAfter - floorBefore - added) <= 1 && spineBottom <= top && bottom <= nextTop;
  }, floorBefore), 'D7 the drawer adds its height plus gaps and overlaps neither neighboring spine');
  await p.locator('#pile .slab-item[data-cover=""] > .slab').first().click();
  check(await drawer.evaluate(el => {
    const cover = el.querySelector('img');
    const tag = el.querySelector('.drawer__tag');
    const padding = parseFloat(getComputedStyle(el.querySelector('.drawer__content')).paddingLeft);
    return cover.getClientRects().length === 0 && Math.abs(tag.getBoundingClientRect().left - el.getBoundingClientRect().left - padding) < 1;
  }), 'D8 a book without a cover has no image box and its text starts at the left padding');
  await p.evaluate(() => window.scrollTo(0, 3000));
  check(await p.locator('.intro').evaluate(el => scrollY === 3000 && getComputedStyle(el).position === 'sticky' &&
    Math.abs(el.getBoundingClientRect().top - 24) < 1), 'D10 desktop intro remains visible at scrollY = 3000');
  check(p.errors.length === 0, `no page errors (${p.errors.join('; ')})`);

  console.log('Deep links');
  await p.close();
  p = await page();                       // fresh load, as when arriving from another site
  await p.goto(BASE + '/#no-100', { waitUntil: 'domcontentloaded' });
  await drawerReady(p);
  check(await p.locator('#no-100 > #drawer .drawer__tag').textContent() === 'No. 100', '/#no-100 opens that book');
  await p.evaluate(() => { location.hash = 'no-50'; });   // in-page hash change
  await p.locator('#no-50 > #drawer').waitFor();
  check(await p.locator('#no-50 > #drawer .drawer__tag').textContent() === 'No. 50', 'changing the hash in place selects that book');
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
  const m = await page({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await m.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  check(!(await m.locator('#drawer').isVisible()), 'phone: no drawer opens on load');
  await checkReadingNowSizes(m, 390);
  await checkDeepDrawer(m, 390);
  await checkMilestone(m, 390);
  const targets = await m.$$eval('.btn, #drawer button, .top__nav a', els => els.filter(e => e.offsetParent).map(e => e.getBoundingClientRect().height).filter(h => h < 44));
  check(targets.length === 0, `phone: buttons and nav links are at least 44px tall (${targets.length} small)`);
  await m.evaluate(() => window.scrollTo(0, 3000));
  check(await m.locator('.intro').evaluate(el => scrollY === 3000 && getComputedStyle(el).position === 'static' &&
    el.getBoundingClientRect().bottom < 0), 'D10 phone intro scrolls away at scrollY = 3000');

  console.log('Floor and labels');
  for (const [w, h] of [[1440, 900], [1024, 768], [901, 768], [390, 844], [320, 640]]) {
    const f = await page({ viewport: { width: w, height: h }, isMobile: w < 768, hasTouch: w < 768 });
    await f.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    const r = await f.evaluate(() => {
      const box = el => el.getBoundingClientRect();
      const rule = box(document.querySelector('.foot')).top;
      const last = box(document.querySelector('#no-1 .slab'));
      const quit = [...document.querySelectorAll('.pile--quit .slab')].map(box);
      const label = box(document.getElementById('quit-label'));
      const low = [...document.querySelectorAll('#pile .slab')].slice(-8).map(box);
      const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      return {
        pileOnFloor: Math.abs(last.bottom - rule) <= 2,
        quitOnFloor: quit.every(q => Math.abs(q.bottom - rule) <= 3),
        quitClear: quit.concat([label]).every(q => low.every(s => !hit(q, s))),
        readLabel: getComputedStyle(document.getElementById('pile-label')).position !== 'absolute' && box(document.getElementById('pile-label')).height > 0,
      };
    });
    check(r.pileOnFloor, `${w}px: the pile stands on the footer rule`);
    check(r.quitOnFloor, `${w}px: the abandoned books stand on the same rule`);
    check(r.quitClear, `${w}px: the abandoned books and label overlap no spine`);
    check(r.readLabel, `${w}px: the read pile has a visible label`);
    if (w === 901) {
      check(await f.locator('#no-1 .slab').evaluate(el => el.offsetWidth >= 250),
        'spines keep room for titles at the narrowest two-column width');
    }
    for (const id of ['no-2', 'no-1']) {
      await f.locator(`#${id} > .slab`).click();
      await drawerReady(f);
      check(await drawerClearsFloor(f), `${w}px: ${id}'s drawer clears the abandoned books and label`);
    }
    for (const spine of await f.locator('.pile--quit .slab').all()) {
      await spine.click();
      await drawerReady(f);
      check(await spine.evaluate(el => el.nextElementSibling.id === 'drawer') && await drawerClearsFloor(f),
        `${w}px: ${await spine.getAttribute('aria-label')} opens its drawer clear of the leaning books`);
    }
    await f.keyboard.press('Tab');
    check(await f.locator('.drawer__close').evaluate(el => el === document.activeElement),
      `${w}px: Tab from the open abandoned book reaches its drawer`);
    await f.close();
  }

  console.log('No JavaScript');
  const n = await page({ javaScriptEnabled: false });
  await n.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  check(await n.locator('#pile .slab').count() === 259, 'D12 stack renders all 259 books without JS');
  check(await n.locator('a[href="/list/"]').first().isVisible(), 'plain list link is visible without JS');
  check(await n.locator('noscript a[href="/list/"]').isVisible(), 'D12 the noscript plain-list link is visible');
  check(!(await n.locator('#drawer').isVisible()), 'D12 no drawer is displayed without JS');
} finally {
  await browser?.close();
  server.kill();
}
console.log(fails.length ? `\nFAILED: ${fails.length}` : '\nAll browser checks passed.');
process.exit(fails.length ? 1 : 0);
