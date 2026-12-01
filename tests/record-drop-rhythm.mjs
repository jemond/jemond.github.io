// Record load → Greatest hits on → off, with a settled hold after each phase.
// OFFLINE=1 node tests/record-drop-rhythm.mjs before|after
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

const round = process.argv[2];
if (!['before', 'after'].includes(round)) throw new Error('Choose before or after');
const server = spawn('python3', ['-u', '-m', 'http.server', '--bind', '127.0.0.1', '0'], {
  cwd: fileURLToPath(new URL('../docs/', import.meta.url)), stdio: ['ignore', 'pipe', 'ignore'],
});
let browser;
try {
  const [startup] = await once(server.stdout, 'data', { signal: AbortSignal.timeout(5000) });
  const base = `http://127.0.0.1:${startup.toString().match(/port (\d+)/)[1]}`;
  browser = await chromium.launch({ args: ['--no-proxy-server'] });
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const context = await browser.newContext({
      viewport: { width, height }, isMobile: width < 768, hasTouch: width < 768,
      recordVideo: { dir: '/tmp/stack-drop-rhythm-videos', size: { width, height } },
    });
    const page = await context.newPage();
    if (process.env.OFFLINE) await page.route(/googletagmanager|fonts\.googleapis|fonts\.gstatic|openlibrary/, r => r.abort());
    await page.addInitScript(() => {
      window.rhythm = [];
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        const animation = animate.apply(this, args);
        if (this.matches('.slab') && animation.effect.getKeyframes().length === 5) {
          const { delay, duration } = animation.effect.getTiming();
          window.rhythm.push({ id: this.parentElement.id, delay, duration, impact: delay + .58 * duration });
        }
        return animation;
      };
    });
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    for (const phase of ['load', 'hits-on', 'hits-off']) {
      if (phase !== 'load') await page.evaluate(() => {
        window.rhythm = [];
        document.querySelector('#hits-toggle').click();
      });
      await page.waitForFunction(() => document.documentElement.dataset.stackSettled === 'true');
      console.log(JSON.stringify({ round, width, phase, drops: await page.evaluate(() => window.rhythm) }));
      await page.waitForTimeout(850);
    }
    await context.close();
    const output = fileURLToPath(new URL(`../spec-design/reading-stack/screens/drop-rhythm-${round}-${width}.webm`, import.meta.url));
    await page.video().saveAs(output);
    console.log(`video ${output}`);
  }
} finally {
  await browser?.close();
  server.kill();
}
