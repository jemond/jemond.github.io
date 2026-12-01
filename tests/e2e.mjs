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
    const mark = item.querySelector('.slab__mark');
    const gap = item.firstElementChild.getBoundingClientRect().left - mark.getBoundingClientRect().right;
    return mark.textContent === 'No. 200' && mark.offsetWidth > 0 && gap >= 0 && gap <= 24;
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

// Sample actual browser effects and document width on each frame, including both settled endpoints.
async function traceToggle(page, selector = '#hits-toggle', interruptAt = 0) {
  return page.evaluate(async ({ selector, interruptAt }) => {
    const start = performance.now();
    const effects = new Map();
    const root = document.documentElement;
    let overflow = 0, peak = 0;
    document.querySelector(selector).click();
    if (interruptAt) setTimeout(() => document.querySelector('#hits-toggle').click(), interruptAt);
    do {
      await new Promise(requestAnimationFrame);
      overflow = Math.max(overflow, root.scrollWidth - root.clientWidth);
      const active = document.getAnimations();
      peak = Math.max(peak, new Set(active.map(a => a.effect.target).filter(el => el.matches('.slab'))).size);
      for (const a of active) {
        if (effects.has(a)) continue;
        const el = a.effect.target;
        const { duration, delay } = a.effect.getTiming();
        effects.set(a, { id: el.closest('li')?.id || el.id, slab: el.matches('.slab'), duration, delay,
          frames: a.effect.getKeyframes() });
      }
    } while (root.dataset.stackSettled === 'false' && performance.now() - start < 2400);
    return { elapsed: performance.now() - start, overflow, peak, effects: [...effects.values()],
      settled: root.dataset.stackSettled === 'true' && !document.getAnimations().some(a => a.playState === 'running') };
  }, { selector, interruptAt });
}

const waitForStack = p => p.waitForFunction(() => document.documentElement.dataset.stackSettled === 'true');
// Drops are recognised by the shared landing keyframes; their timing now varies by design.
const LAND = '0,0.58,0.72,0.86,1';
const isDrop = e => e.slab && e.frames?.map(f => f.offset).join() === LAND;
// The landing rhythm starts at 0, never runs backwards, ends within its budget and is visibly uneven.
const uneven = (delays, budget) => {
  const gaps = delays.slice(1).map((d, i) => d - delays[i]);
  return delays[0] === 0 && gaps.every(g => g >= 0) && delays.at(-1) <= budget + 1 &&
    (gaps.length < 3 || Math.max(...gaps) >= 2 * Math.min(...gaps) + 1);
};
// Fall times follow drop height and weight: bounded, and not all the same.
// The 660ms base cap is applied before up to 6% jitter: round(660 × 1.06) = 700ms.
const physical = drops => drops.every(e => e.duration >= 357 && e.duration <= 700) && new Set(drops.map(e => e.duration)).size > 1;
const onlyProperties = (effect, allowed) => effect.frames.every(frame =>
  Object.keys(frame).every(key => ['offset', 'computedOffset', 'easing', 'composite', ...allowed].includes(key)));

// Install before parsing so even an early animation or a pre-drop flash is observable.
async function watchLoad(p) {
  await p.addInitScript(() => {
    window.loadTrace = { effects: [], cls: 0, overflow: 0, peak: 0 };
    const trace = window.loadTrace;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      if (!trace.start) {
        trace.start = performance.now();
        trace.visible = [...document.querySelectorAll('.slab')].map(el => ({
          id: el.parentElement.id, rect: el.getBoundingClientRect(), rest: getComputedStyle(el).transform,
        })).filter(({ rect }) => rect.top < innerHeight && rect.bottom > 0);
      }
      const animation = animate.apply(this, args);
      trace.effects.push({ id: this.closest('li')?.id || this.id, slab: this.matches('.slab'),
        ...animation.effect.getTiming(), frames: animation.effect.getKeyframes() });
      return animation;
    };
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) if (!entry.hadRecentInput) trace.cls += entry.value;
    }).observe({ type: 'layout-shift', buffered: true });
    document.addEventListener('DOMContentLoaded', () => {
      trace.dom = performance.now();
      trace.preDrop = document.documentElement.classList.contains('pre-drop');
      trace.hiddenSlabs = [...document.querySelectorAll('.slab')].every(el => getComputedStyle(el).opacity === '0');
      trace.headingVisible = getComputedStyle(document.querySelector('h1')).opacity === '1';
    });
    function sample() {
      const root = document.documentElement;
      if (root) trace.overflow = Math.max(trace.overflow, root.scrollWidth - root.clientWidth);
      trace.peak = Math.max(trace.peak, new Set(document.getAnimations().filter(a =>
        a.effect.target.matches('.slab')).map(a => a.effect.target)).size);
      if (root?.dataset.stackSettled === 'true' && trace.effects.length && !trace.end) trace.end = performance.now();
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  });
}

const nextFrames = p => p.evaluate(async () => {
  await new Promise(requestAnimationFrame);
  await new Promise(requestAnimationFrame);
});
const noLoadEffects = p => p.evaluate(() => !document.documentElement.classList.contains('pre-drop') &&
  window.loadTrace.effects.every(e => !e.slab) && !document.querySelector('.slab').getAnimations().length);

async function checkLoadDrop(width, height) {
  const recording = process.env.RECORD_LOAD_DROP && width !== 320;
  const p = await page({ viewport: { width, height }, ...(recording ? {
    recordVideo: { dir: '/tmp/stack-load-drop-videos', size: { width, height } },
  } : {}) });
  const verify = (ok, name) => check(ok, `${width}px: ${name}`);
  await watchLoad(p);
  await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await waitForStack(p);
  await nextFrames(p);
  const trace = await p.evaluate(() => window.loadTrace);
  const drops = trace.effects.filter(isDrop).sort((a, b) => a.delay - b.delay);
  const visible = [...trace.visible].sort((a, b) => b.rect.top - a.rect.top);
  if (width !== 320) {
    verify(trace.effects.filter(e => e.slab).length >= 15 && trace.end - trace.dom <= 1800 &&
      await p.locator('.slab').evaluateAll((els, visible) => visible.every(({ id, rest }) => {
        const style = getComputedStyle(els.find(el => el.parentElement.id === id));
        return style.opacity === '1' && style.transform === rest;
      }), visible), 'L1 a fresh load runs at least 15 slab animations and settles at rest within 1.8s');
    verify(drops.length === visible.length && drops.every((e, i) => e.id === visible[i].id) &&
      uneven(drops.map(e => e.delay), Math.min(620, visible.length * 28)) && physical(drops) &&
      trace.effects.every(e => onlyProperties(e, ['transform', 'opacity'])),
      'L1 only first-viewport slabs land bottom-first, with an uneven rhythm and height-based fall times');
    const give = trace.effects.filter(e => e.slab && e.duration === 90);
    verify(drops.every((drop, i) => give.filter(e => Math.abs(e.delay - drop.delay - .58 * drop.duration) < .01)
      .map(e => e.id).sort().join() === drops.slice(Math.max(0, i - 3), i)
      .filter(e => e.id.startsWith('now-') === drop.id.startsWith('now-')).map(e => e.id).sort().join()),
      'L1 landings give only to the three physical neighbours already below');
    const labels = trace.effects.filter(e => !e.slab);
    verify(trace.preDrop && trace.hiddenSlabs && trace.headingVisible &&
      labels.filter(e => e.id === 'now-label' || e.id === '').every(e => e.duration === 200 && e.delay === drops[0].delay + .58 * drops[0].duration) &&
      labels.some(e => e.id === 'now-label') && labels.filter(e => e.id.startsWith('no-'))
        .every(e => e.duration === 200 && e.delay === Math.max(...drops.map(d => d.delay + d.duration))),
      'L1 pre-drop hides slabs before launch while H1 stays visible; labels fade at impact and after landing');
    verify(trace.cls === 0, 'L8 cumulative layout shift stays exactly zero during the drop');
  }
  verify(trace.overflow === 0, 'L9 no horizontal scrolling on any frame of the load drop');
  verify(p.errors.length === 0, `load-drop has no page errors (${p.errors.join(', ')})`);
  if (recording) {
    await p.waitForTimeout(400);
    await p.context().close();
    const video = fileURLToPath(new URL(`../spec-design/reading-stack/screens/load-drop-${width}.webm`, import.meta.url));
    await p.video().saveAs(video);
    console.log(`  video ${video}`);
  } else await p.context().close();
  if (width === 320) return;

  const q = await page({ viewport: { width, height } });
  await watchLoad(q);
  await q.goto(BASE + '/#no-120', { waitUntil: 'domcontentloaded' });
  await drawerReady(q);
  verify(await noLoadEffects(q) && await q.locator('#no-120 > #drawer').isVisible(), 'L2 a deep link opens No. 120 without a drop');
  await q.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await waitForStack(q);
  await q.evaluate(() => { window.loadTrace.effects.length = 0; window.scrollTo(0, 2000); });
  await q.getByRole('link', { name: 'The list', exact: true }).click();
  await q.goBack({ waitUntil: 'load' });
  await waitForStack(q);
  await nextFrames(q);
  verify(await noLoadEffects(q), 'L3 returning from /list/ with Back runs no drop');
  await q.evaluate(() => window.scrollTo(0, 0));
  await q.reload({ waitUntil: 'domcontentloaded' });
  await waitForStack(q);
  const reloaded = (await q.evaluate(() => window.loadTrace.effects)).filter(isDrop);
  verify(reloaded.length === drops.length && reloaded.every((e, i) => e.id === drops[i].id &&
    e.delay === drops[i].delay && e.duration === drops[i].duration &&
    JSON.stringify(e.frames) === JSON.stringify(drops[i].frames)),
    'L1 a normal reload repeats the same seeded drop timing and bounce');
  await q.emulateMedia({ reducedMotion: 'reduce' });
  await q.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  verify(await noLoadEffects(q) && await q.locator('.slab').evaluateAll(els => els.every(el =>
    getComputedStyle(el).opacity === '1')) && await q.evaluate(() => document.getAnimations().length === 0),
    'L4 reduced motion shows every slab immediately without animations');
  await q.context().close();

  const broken = await page({ viewport: { width, height } });
  await broken.route('**/assets/stack.js*', r => r.abort());
  await broken.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  verify(await broken.locator('html').evaluate(el => el.classList.contains('pre-drop')) &&
    await broken.locator('.slab').first().evaluate(el => getComputedStyle(el).opacity === '0'),
    'L5 a blocked stack.js starts with the pre-drop guard active');
  await broken.waitForFunction(() => [...document.querySelectorAll('.slab')].every(el => getComputedStyle(el).opacity === '1'),
    null, { timeout: 1500, polling: 'raf' });
  verify(await broken.locator('h1').isVisible(), 'L5 the CSS failsafe reveals the stack by 1.5s with stack.js blocked');
  await broken.context().close();

  const n = await page({ viewport: { width, height }, javaScriptEnabled: false });
  await n.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  verify(await n.locator('html').evaluate(el => !el.classList.contains('pre-drop')) &&
    await n.locator('.slab').evaluateAll(els => els.every(el => getComputedStyle(el).opacity === '1')),
    'L6 without JS every slab is visible at first paint and pre-drop is absent');
  await n.context().close();

  for (const input of ['scroll', 'keydown']) {
    const r = await page({ viewport: { width, height } });
    await watchLoad(r);
    await r.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    const result = await r.evaluate(async input => {
      while (!window.loadTrace.start) await new Promise(requestAnimationFrame);
      await new Promise(resolve => setTimeout(resolve, Math.max(0, window.loadTrace.start + 200 - performance.now())));
      const wasDropping = document.documentElement.dataset.stackSettled === 'false';
      if (input === 'scroll') window.scrollBy(0, 10);
      else window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true }));
      await new Promise(requestAnimationFrame);
      return { wasDropping, finished: document.documentElement.dataset.stackSettled === 'true' &&
        !document.querySelector('#stack').getAnimations({ subtree: true }).some(a =>
          a.constructor === Animation && a.effect.target.matches('.slab, .slab__mark, .pile-heading, #now-label') && a.playState === 'running'),
      };
    }, input);
    verify(result.wasDropping && result.finished, `L7 ${input} at 200ms finishes all drop effects within one frame`);
    await r.context().close();
  }
  const click = await page({ viewport: { width, height } });
  await watchLoad(click);
  await click.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  const target = await click.evaluate(async land => {
    while (!window.loadTrace.start) await new Promise(requestAnimationFrame);
    await new Promise(resolve => setTimeout(resolve, Math.max(0, window.loadTrace.start + 200 - performance.now())));
    // Freeze the 200ms frame so browser input can hit the moving, often 15px-high book reliably.
    const effects = document.getAnimations();
    effects.forEach(a => a.pause());
    await Promise.all(effects.map(a => a.ready));
    const id = window.loadTrace.effects.find(e => e.slab && e.frames.map(f => f.offset).join() === land).id;
    const rect = document.querySelector(`#${id} > .slab`).getBoundingClientRect();
    window.addEventListener('pointerdown', () => requestAnimationFrame(() => {
      window.finishedOnPointerFrame = document.documentElement.dataset.stackSettled === 'true' &&
        !document.getAnimations().some(a => a.constructor === Animation && a.playState !== 'finished');
    }), { once: true });
    return { id, x: rect.left + rect.width / 2, y: rect.top + rect.height / 2,
      dropping: document.documentElement.dataset.stackSettled === 'false' };
  }, LAND);
  await click.mouse.click(target.x, target.y);
  await nextFrames(click);
  verify(target.dropping && await click.evaluate(() => window.finishedOnPointerFrame) &&
    await click.locator(`#${target.id} > .slab`).getAttribute('aria-expanded') === 'true' &&
    await click.locator(`#${target.id} > #drawer`).isVisible(),
    'L7 a real click at the 200ms frame finishes the drop within one frame and opens that book');
  await click.context().close();
}

async function checkLoadEdges() {
  for (const edge of ['fonts-ready', 'fonts-cap', 'restored-scroll', 'persisted', 'early-input']) {
    const p = await page();
    await watchLoad(p);
    await p.addInitScript(edge => {
      if (edge === 'fonts-ready' || edge === 'fonts-cap' || edge === 'early-input') {
        Object.defineProperty(document.fonts, 'ready', { value: new Promise(resolve => {
          if (edge === 'fonts-ready') document.addEventListener('DOMContentLoaded', () => setTimeout(() => {
            window.fontsReleased = performance.now();
            resolve();
          }, 150));
        }) });
      }
      document.addEventListener('DOMContentLoaded', () => {
        if (edge === 'restored-scroll') window.scrollTo(0, 1500);
        if (edge === 'persisted') window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
        if (edge === 'early-input') window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true }));
      });
    }, edge);
    await p.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await waitForStack(p);
    await nextFrames(p);
    if (edge.startsWith('fonts-')) {
      const trace = await p.evaluate(() => ({ ...window.loadTrace, released: window.fontsReleased }));
      check(trace.effects.some(isDrop) &&
        (edge === 'fonts-ready' ? trace.start >= trace.released : trace.start - trace.dom >= 280 && trace.start - trace.dom < 400),
        `load edge: ${edge === 'fonts-ready' ? 'waits for fonts.ready before measuring and animating' : 'caps a stalled fonts.ready at 300ms'}`);
    } else {
      check(await noLoadEffects(p) && await p.locator('.slab').evaluateAll(els => els.every(el => getComputedStyle(el).opacity === '1')) &&
        (edge !== 'restored-scroll' || await p.evaluate(() => scrollY === 1500)),
        `load edge: ${edge} cancels the pending drop and leaves the stack visible`);
    }
    await p.context().close();
  }
}

async function checkRhythmEdges() {
  // A tall viewport brings the abandoned books into the same rain as the finished pile.
  const p = await page({ viewport: { width: 1440, height: 8000 } });
  await watchLoad(p);
  await p.goto(BASE, { waitUntil: 'domcontentloaded' });
  await waitForStack(p);
  const trace = await p.evaluate(() => window.loadTrace);
  const drops = trace.effects.filter(isDrop);
  const quit = drops.filter(e => e.id.startsWith('quit-'));
  check(quit.length === 4 && drops.slice(-4).every(e => e.id.startsWith('quit-')) && physical(quit) &&
    await p.locator('.pile--quit .slab').evaluateAll((els, drops) => els.every(el => {
      const drop = drops.find(e => e.id === el.parentElement.id);
      return drop.frames.at(-1).transform === getComputedStyle(el).transform;
    }), quit), 'rhythm edge: abandoned books land last with varied durations and preserve their lean');
  const off = await traceToggle(p); // Enter hits, then restore the tall viewport.
  const restored = await traceToggle(p);
  const quitRestored = restored.effects.filter(isDrop).filter(e => e.id.startsWith('quit-'));
  check(off.settled && restored.settled && restored.elapsed <= 1800 && quitRestored.length === 4 &&
    quitRestored.every(e => e.duration === quit.find(q => q.id === e.id).duration) &&
    restored.effects.every(e => onlyProperties(e, ['transform', 'opacity'])),
    'rhythm edge: restored abandoned books use their own fall times and settle within 1.8s');
  await p.setViewportSize({ width: 1440, height: 120 });
  await p.goto(BASE, { waitUntil: 'domcontentloaded' });
  await waitForStack(p);
  check(!(await p.evaluate(() => window.loadTrace.effects)).some(isDrop) && p.errors.length === 0 &&
    await p.locator('.slab').evaluateAll(els => els.every(el => getComputedStyle(el).opacity === '1')),
    'rhythm edge: a viewport above all books settles without a drop or page errors');
  await p.context().close();
}

async function checkHits(width, height) {
  const p = await page({ viewport: { width, height }, isMobile: width < 768, hasTouch: width < 768 });
  const verify = (ok, name) => check(ok, `${width}px: ${name}`);
  await p.goto(BASE, { waitUntil: 'load' });
  await waitForStack(p);
  const expected = await p.locator('.slab').evaluateAll(spines => {
    const hits = spines.filter(btn => btn.parentElement.matches('.is-hit'));
    const near = spines.filter(btn => {
      const r = btn.getBoundingClientRect();
      return !hits.includes(btn) && r.bottom >= -innerHeight && r.top <= innerHeight * 2;
    });
    return { hits: hits.map(btn => btn.parentElement.id), near: near.map(btn => btn.parentElement.id),
      rest: Object.fromEntries(spines.map(btn => [btn.parentElement.id, getComputedStyle(btn).transform])) };
  });
  const on = await traceToggle(p);
  const offButton = '#show-all';
  if (width !== 320) {
    const items = p.locator('#pile > li:visible');
    verify(await items.count() === 11 && await items.evaluateAll(els => els.every(el => el.matches('.is-hit'))) &&
      await p.locator('#stack[data-view="hits"]').count() === 1 && await p.locator('.pile--now, .quit').evaluateAll(els =>
        els.every(el => !el.getClientRects().length)) && p.url() === BASE + '/?view=hits' &&
      await p.locator('button#hits-toggle').getAttribute('aria-pressed') === 'true', 'H1 only the eleven greatest hits remain');
    verify(await items.last().evaluate(el => {
      const rule = document.querySelector('.foot').getBoundingClientRect().top;
      return Math.abs(el.firstElementChild.getBoundingClientRect().bottom - rule) <= 2 &&
        Math.abs(rule - (innerHeight - 72)) <= 2;
    }), 'H2 the bottom hit stands on the visible footer rule, 72px from the bottom');
    verify(await p.locator('.hits-title').isVisible() && await p.locator('.all-title').isHidden() &&
      await p.locator('.hits-title').textContent() === 'Greatest hits · 11 · In no order, these cracked my head open like an egg.' &&
      await p.getByRole('button', { name: 'Show all 259' }).isVisible() &&
      await p.locator('.slab__mark:visible').evaluateAll(els => els.length === 11 && els.every(el =>
        el.textContent === 'No. ' + el.parentElement.id.slice(3))), 'H3 the heading, return control and individual hit numbers match the pile');
    const falls = on.effects.filter(e => e.slab && e.duration === 220);
    const drops = on.effects.filter(isDrop).sort((a, b) => a.delay - b.delay);
    verify(on.settled && on.elapsed <= 1800 && on.peak >= 11 && on.effects.every(e => onlyProperties(e, ['transform', 'opacity'])) &&
      await p.locator('.slab:visible').evaluateAll((els, rest) =>
        els.every(btn => getComputedStyle(btn).transform === rest[btn.parentElement.id]), expected.rest),
      'H4 real transform/opacity effects settle at rest within 1.8s');
    verify(falls.length === expected.near.length && falls.every(e => expected.near.includes(e.id) && e.delay >= 0 && e.delay <= 120) &&
      drops.length === 11 && drops.every((e, i) => e.id === expected.hits[10 - i]) &&
      uneven(drops.map(e => e.delay), 600) && physical(drops), 'H4 only nearby non-hits exit and all hits land bottom-first with an uneven rhythm');
    const give = on.effects.filter(e => e.slab && e.duration === 90);
    verify(give.length === 27 && drops.every((drop, i) => give.filter(e => Math.abs(e.delay - drop.delay - .58 * drop.duration) < .01)
      .map(e => e.id).sort().join() === drops.slice(Math.max(0, i - 3), i).map(e => e.id).sort().join()),
      'H4 impact gives exactly the three closest books already below each hit');
    verify(on.effects.filter(e => !e.slab && e.duration === 160).length === 12 &&
      on.effects.filter(e => !e.slab && e.duration === 160).every(e =>
        e.delay === Math.max(...drops.map(d => d.delay + d.duration))),
      'H4 the heading and eleven hit labels wait for every book to finish');
    verify(await p.locator('[aria-live="polite"]').textContent() === 'Showing 11 greatest hits', 'H12 the hits count is announced');
  }
  const off = await traceToggle(p, offButton);
  verify(on.overflow === 0 && off.overflow === 0, 'H10 no horizontal scrolling on any frame of either transition');
  if (width !== 320) {
    const label = await p.locator('#now-label').boundingBox();
    verify(off.settled && off.elapsed <= 1800 && await p.locator('#pile > li:visible').count() === 259 && await p.locator('.pile--now .slab:visible').count() === 8 &&
      await p.locator('.quit .slab:visible').count() === 4 && p.url() === BASE + '/' && label.y >= 24 && label.y <= 60 &&
      await p.locator('#hits-toggle').getAttribute('aria-pressed') === 'false', 'H5 All returns to Reading now with 259 + 8 + 4 spines');
    verify(await p.locator('.slab').evaluateAll((els, rest) => els.every(btn =>
      getComputedStyle(btn).transform === rest[btn.parentElement.id]), expected.rest), 'H4 every restored spine has its original resting transform');
    const visible = await p.locator('.slab').evaluateAll(els => els.map(el => ({ id: el.parentElement.id, rect: el.getBoundingClientRect() }))
      .filter(({ rect }) => rect.top < innerHeight && rect.bottom > 0).sort((a, b) => b.rect.top - a.rect.top).map(({ id }) => id));
    const drops = off.effects.filter(isDrop).sort((a, b) => a.delay - b.delay);
    const exits = off.effects.filter(e => e.slab && e.duration === 200);
    verify(exits.length === 11 && exits.every(e => e.delay === expected.hits.indexOf(e.id) * 25) &&
      drops.length === visible.length && drops.every((e, i) => e.id === visible[i]) && uneven(drops.map(e => e.delay), Math.min(700, visible.length * 22)) && physical(drops) &&
      off.effects.every(e => onlyProperties(e, ['transform', 'opacity'])), 'H5 hits exit top-first and only viewport spines rain in bottom-first');
    verify(await p.locator('[aria-live="polite"]').textContent() === 'Showing all 259 books', 'H12 the restored count is announced');
    verify(await p.evaluate(() => window.dataLayer.filter(args => args[0] === 'event' && args[1] === 'greatest_hits')
      .map(args => args[2].state).join() === 'on,off'), 'each toggle records its analytics state once');
    const interrupted = await traceToggle(p, '#hits-toggle', 150);
    verify(interrupted.elapsed < 2000 && interrupted.settled && p.url() === BASE + '/' &&
      await p.locator('.slab:visible').count() === 271, 'H6 a reversal at 150ms settles in All within 2s');
    const repeatedExits = interrupted.effects.filter(e => e.slab && e.duration === 220);
    const originalExits = new Map(on.effects.filter(e => e.slab && e.duration === 220).map(e => [e.id, e]));
    const overlap = repeatedExits.filter(e => originalExits.has(e.id));
    verify(new Set(overlap.map(e => e.delay)).size > 1 && overlap.every(e => e.delay === originalExits.get(e.id).delay &&
      e.frames.at(-1).transform === originalExits.get(e.id).frames.at(-1).transform), 'each title repeats its exit tilt and delay');
    await p.emulateMedia({ reducedMotion: 'reduce' });
    const fadeOn = await traceToggle(p);
    const reducedHits = await p.locator('#stack[data-view="hits"] .slab:visible').count();
    const fadeOff = await traceToggle(p);
    verify(reducedHits === 11 && [fadeOn, fadeOff].every(f => f.settled && f.effects.length === 2 && f.effects.every(e =>
      e.id === 'stack' && e.duration === 75 && onlyProperties(e, ['opacity']))) && p.url() === BASE + '/',
      'H7 reduced motion uses a 150ms stack crossfade in each direction');
    await p.emulateMedia({ reducedMotion: 'no-preference' });
    await p.addInitScript(() => {
      window.initialSlabEffects = [];
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        const effect = animate.apply(this, args);
        if (this.matches('.slab')) window.initialSlabEffects.push({
          id: this.parentElement.id, slab: true, ...effect.effect.getTiming(), frames: effect.effect.getKeyframes(),
        });
        return effect;
      };
    });
    await p.goto(BASE + '/?view=hits', { waitUntil: 'domcontentloaded' });
    await waitForStack(p);
    const initial = await p.evaluate(() => window.initialSlabEffects);
    verify(await p.locator('#pile .slab:visible').count() === 11 && initial.filter(isDrop).length === 11 &&
      physical(initial.filter(isDrop)) && initial.every(e => isDrop(e) || e.duration === 90),
      'H8 a direct hits URL plays just the landing');
    const [first, second] = expected.hits;
    const firstSpine = p.locator(`#${first} > .slab`), secondSpine = p.locator(`#${second} > .slab`);
    await firstSpine.click();
    await drawerReady(p);
    await firstSpine.press('ArrowDown');
    const arrowDown = await secondSpine.evaluate(el => el === document.activeElement);
    await secondSpine.press('ArrowUp');
    verify(arrowDown && await firstSpine.evaluate(el => el === document.activeElement) &&
      await p.locator('.drawer__newer').isDisabled(), 'H9 arrow keys and drawer bounds skip hidden spines');
    await p.locator('.drawer__older').click();
    await drawerReady(p);
    verify(await p.locator(`#${second} > #drawer`).isVisible(), 'H9 Older opens the next hit');
    await p.locator('#show-all').click();
    await waitForStack(p);
    verify(await p.locator(`#${second} > #drawer`).isVisible() && Math.abs((await secondSpine.boundingBox()).y - height / 4) < 2,
      'leaving hits keeps the drawer and places its spine at the quarter line');
    const withDrawer = await traceToggle(p);
    const lastDrop = withDrawer.effects.filter(isDrop).sort((a, b) => b.delay - a.delay)[0];
    verify(lastDrop.id === second && withDrawer.effects.some(e => !e.slab && e.id === second && e.duration === lastDrop.duration && e.delay === lastDrop.delay &&
      JSON.stringify(e.frames) === JSON.stringify(lastDrop.frames)) &&
      withDrawer.effects.filter(e => !e.slab && e.duration === 160).every(e =>
        e.delay === Math.max(...withDrawer.effects.filter(isDrop).map(d => d.delay + d.duration))) &&
      await p.locator(`#${second} > #drawer`).isVisible(), 'an expanded hit and its drawer land together last');
    await p.evaluate(() => { location.hash = 'no-200'; });
    await drawerReady(p);
    verify(new URL(p.url()).search === '' && await p.locator('#no-200 > #drawer').isVisible(), 'an in-page non-hit link restores All');
    await p.goto(BASE + '/?view=hits#no-200', { waitUntil: 'domcontentloaded' });
    await drawerReady(p);
    verify(p.url() === BASE + '/#no-200' && await p.locator('#no-200 > #drawer').isVisible() &&
      await p.locator('#stack').getAttribute('data-view') === null && await p.evaluate(() => window.initialSlabEffects.length === 0),
      'H8 a direct non-hit link opens that book in All without a stack transition');
    await p.locator('#hits-toggle').click();
    await waitForStack(p);
    verify(await p.locator('#drawer').isHidden() && p.url() === BASE + '/?view=hits', 'entering hits closes a non-hit drawer and clears its hash');
    const bottomHit = p.locator('#pile .is-hit > .slab').last();
    await bottomHit.click();
    await drawerReady(p);
    await p.locator('#show-all').click();
    await waitForStack(p);
    verify(Math.abs((await bottomHit.boundingBox()).y - height / 4) <= 1 && await p.locator('#no-8 > #drawer').isVisible(),
      'even the oldest open hit returns to the quarter line on exit');
    await bottomHit.press('Escape');
    const duringLanding = await traceToggle(p, '#hits-toggle', 650);
    verify(duringLanding.settled && p.url() === BASE + '/' && await p.locator('.slab:visible').count() === 271,
      'H6 reversing during the landing clears the outstanding drops and impacts');
    verify(p.errors.length === 0, `no hits-mode page errors (${p.errors.join(', ')})`);
  }
  await p.context().close();
}

try {
  const [startup] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(5000) });
  const port = startup.toString().match(/port (\d+)/)?.[1];
  if (!port) throw new Error(`Could not start the preview server: ${startup}`);
  BASE = `http://127.0.0.1:${port}`;
  browser = await chromium.launch({ args: ['--no-proxy-server'] });

  console.log('Load drop');
  for (const [w, h] of [[1440, 900], [390, 844], [320, 640]]) await checkLoadDrop(w, h);
  await checkLoadEdges();
  await checkRhythmEdges();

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

  await p.locator('#pile .is-hit > .slab').first().click();
  check(await drawer.locator('.drawer__hit').isVisible(), 'D2 the drawer shows the Greatest hit badge');
  await checkDeepDrawer(p, 1440);
  await checkMilestone(p, 1440);
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await p.locator('#no-120 > .slab').press('Escape');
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

  console.log('Greatest hits');
  for (const [w, h] of [[1440, 900], [390, 844], [320, 640]]) await checkHits(w, h);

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
  for (const width of [1440, 390]) {
    await n.setViewportSize({ width, height: width === 1440 ? 900 : 844 });
    const link = n.getByRole('link', { name: /Greatest hits/ });
    check(await link.isVisible() && await link.getAttribute('href') === '/list/#hits', `H11 ${width}px: the no-JS hits link goes to the plain list`);
  }
} finally {
  await browser?.close();
  server.kill();
}
console.log(fails.length ? `\nFAILED: ${fails.length}` : '\nAll browser checks passed.');
process.exit(fails.length ? 1 : 0);
