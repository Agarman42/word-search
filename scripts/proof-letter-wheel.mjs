import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';
import { generateDailyWheel, generateLevelWheel } from '../src/lib/wheel/generate.ts';
import { todayString } from '../src/lib/rng.ts';

const root = new URL('..', import.meta.url).pathname;
const port = 4186;
const outDir = join(root, 'proof/letter-wheel');

function contentType(file) {
  return (
    {
      '.html': 'text/html; charset=utf-8',
      '.js': 'text/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.svg': 'image/svg+xml',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.json': 'application/json',
      '.woff2': 'font/woff2',
      '.ico': 'image/x-icon',
    }[extname(file)] ?? 'application/octet-stream'
  );
}

function serveDist() {
  const dist = join(root, 'dist');
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
    let path = url.pathname.replace(/^\/word-search/, '') || '/';
    if (path.endsWith('/')) path += 'index.html';
    const file = join(dist, path);
    const target = existsSync(file) && !file.endsWith('.html') ? file : existsSync(file) ? file : join(dist, 'index.html');
    if (!existsSync(target)) {
      res.statusCode = 404;
      res.end('missing');
      return;
    }
    res.setHeader('Content-Type', contentType(target));
    res.end(readFileSync(target));
  });
  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

async function shot(page, name) {
  const file = join(outDir, name);
  await page.screenshot({ path: file });
  console.log(file);
}

async function center(locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`No box for ${locator}`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function dragWord(page, word, { release = true } = {}) {
  const letters = word.split('');
  const start = await center(page.locator(`[data-wheel-letter="${letters[0]}"]`));
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (const letter of letters.slice(1)) {
    const point = await center(page.locator(`[data-wheel-letter="${letter}"]`));
    await page.mouse.move(point.x, point.y, { steps: 18 });
  }
  if (release) await page.mouse.up();
}

async function foundCount(page) {
  const value = await page.locator('[data-wheel-play]').getAttribute('data-wheel-found');
  return Number(value ?? '0');
}

async function solvePuzzle(page, puzzle) {
  for (const target of puzzle.targets) {
    const before = await foundCount(page);
    await dragWord(page, target.word);
    await page.waitForTimeout(180);
    const after = await foundCount(page);
    if (after <= before) {
      const status = await page.locator('.wheel-status').innerText();
      throw new Error(`Missed ${target.word} (${status.trim() || 'no status'}), found ${after}`);
    }
  }
  await page.locator('[data-wheel-done="1"]').waitFor({ timeout: 4000 });
  await page.locator('[data-wheel-complete]').waitFor({ timeout: 4000 });
}

async function openPlay(page, which) {
  await page.locator('[data-games-wheel]').click();
  await page.locator('[data-wheel-hub]').waitFor();
  const card = page.locator('.wheel-hub-card').nth(which === 'daily' ? 0 : 1);
  await card.locator('.wheel-action').click();
  await page.locator('[data-wheel-play]').waitFor();
  await page.waitForFunction(() => document.fonts.ready.then(() => true));
}

async function assertPlayFits(page, label) {
  const gap = await page.evaluate(() => {
    const app = document.querySelector('.app');
    const play = document.querySelector('.wheel-play');
    const doc = document.documentElement;
    return {
      app: app ? app.scrollHeight - app.clientHeight : -1,
      play: play ? play.scrollHeight - play.clientHeight : -1,
      doc: doc.scrollHeight - doc.clientHeight,
    };
  });
  console.log(`${label} overflow`, JSON.stringify(gap));
  if (gap.play > 2 || gap.app > 2) {
    throw new Error(`${label} play layout overflows ${JSON.stringify(gap)}`);
  }
}

async function reviewPage(browser, viewport) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: viewport.width < 500 ? 2 : 1 });
  await page.goto(`http://127.0.0.1:${port}/word-search/?plus=1`, { waitUntil: 'networkidle' });
  await page.locator('[data-game-switcher]').waitFor();
  await page.waitForFunction(() => document.fonts.ready.then(() => true));
  const version = await page.locator('.version-footer').innerText();
  if (!version.includes('2.16.0')) throw new Error(`Version footer missing 2.16.0: ${version}`);
  return page;
}

async function main() {
  if (!existsSync(join(root, 'dist/index.html'))) throw new Error('Build dist first');
  mkdirSync(outDir, { recursive: true });
  const daily = generateDailyWheel(todayString());
  const level = generateLevelWheel(1);
  const server = await serveDist();
  const browser = await chromium.launch();
  try {
    const mobile = await reviewPage(browser, { width: 390, height: 844 });
    await shot(mobile, 'mobile-light-switcher.png');
    await openPlay(mobile, 'daily');
    await assertPlayFits(mobile, '390x844');
    await dragWord(mobile, daily.targets[0].word, { release: false });
    await shot(mobile, 'mobile-light-midsolve.png');
    await mobile.mouse.up();
    await mobile.waitForTimeout(200);
    if ((await foundCount(mobile)) < 1) throw new Error('First drag did not score');
    for (const target of daily.targets.slice(1)) {
      const before = await foundCount(mobile);
      await dragWord(mobile, target.word);
      await mobile.waitForTimeout(160);
      if ((await foundCount(mobile)) <= before) {
        const status = await mobile.locator('.wheel-status').innerText();
        throw new Error(`Missed ${target.word} (${status.trim()})`);
      }
    }
    await mobile.locator('[data-wheel-complete]').waitFor();
    await shot(mobile, 'mobile-light-complete.png');
    await mobile.getByRole('button', { name: 'Play a level' }).click();
    await mobile.locator('[data-wheel-hub]').waitFor();
    await shot(mobile, 'mobile-light-hub.png');
    await mobile.locator('.wheel-hub-card').nth(1).locator('.wheel-action').click();
    await mobile.locator('[data-wheel-play]').waitFor();
    await solvePuzzle(mobile, level);
    await mobile.locator('[data-wheel-complete]').getByRole('button', { name: 'Back' }).click();
    await mobile.locator('[data-wheel-hub]').waitFor();
    await mobile.getByRole('button', { name: 'Back to games' }).click();
    await mobile.getByRole('button', { name: 'Switch to dark background' }).click();
    await mobile.locator('html.theme-dark').waitFor({ state: 'attached' }).catch(() => {});
    await mobile.waitForFunction(() => document.documentElement.classList.contains('theme-dark'));
    await shot(mobile, 'mobile-dark-switcher.png');
    await openPlay(mobile, 'daily');
    await shot(mobile, 'mobile-dark-play.png');
    await mobile.close();

    const small = await reviewPage(browser, { width: 360, height: 640 });
    await openPlay(small, 'daily');
    await assertPlayFits(small, '360x640');
    await shot(small, 'mobile-360-play.png');
    await small.close();

    const desktop = await reviewPage(browser, { width: 1280, height: 800 });
    await shot(desktop, 'desktop-switcher.png');
    await openPlay(desktop, 'daily');
    await shot(desktop, 'desktop-play.png');
    await solvePuzzle(desktop, daily);
    await desktop.getByRole('button', { name: 'Play a level' }).click();
    await desktop.locator('.wheel-hub-card').nth(1).locator('.wheel-action').click();
    await desktop.locator('[data-wheel-play]').waitFor();
    await solvePuzzle(desktop, level);
    await desktop.close();

    const visitor = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    await visitor.goto(`http://127.0.0.1:${port}/word-search/`, { waitUntil: 'networkidle' });
    await visitor.waitForFunction(() => document.fonts.ready.then(() => true));
    const leaked = await visitor.evaluate(() => {
      const text = document.body.innerText;
      return {
        switcher: Boolean(document.querySelector('[data-game-switcher]')),
        wheel: Boolean(document.querySelector('[data-wheel-play], [data-wheel-hub], [data-games-wheel]')),
        label: text.includes('Letter Wheel'),
      };
    });
    if (leaked.switcher || leaked.wheel || leaked.label) {
      throw new Error(`Normal visitor can see the wheel: ${JSON.stringify(leaked)}`);
    }
    const visitorVersion = await visitor.locator('.version-footer').innerText();
    if (!visitorVersion.includes('2.16.0')) throw new Error(`Visitor version missing 2.16.0: ${visitorVersion}`);
    await shot(visitor, 'normal-visitor.png');
    await visitor.close();
    console.log('proof ok');
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
