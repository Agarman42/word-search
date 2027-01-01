import { createServer } from 'node:http';
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync } from 'node:fs';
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

async function scoreWord(page, word) {
  const before = await foundCount(page);
  await dragWord(page, word);
  await page.waitForTimeout(160);
  if ((await foundCount(page)) <= before) {
    const status = await page.locator('.wheel-status').innerText();
    throw new Error(`Missed ${word} (${status.trim() || 'no status'})`);
  }
}

async function scoreBonus(page, word) {
  const before = await page.locator('.wheel-chip').innerText();
  await dragWord(page, word);
  await page.waitForTimeout(160);
  const after = await page.locator('.wheel-chip').innerText();
  if (after === before) {
    const status = await page.locator('.wheel-status').innerText();
    throw new Error(`Missed bonus ${word} (${status.trim() || 'no status'})`);
  }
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

async function measurePlay(page) {
  return page.evaluate(() => {
    const app = document.querySelector('.app');
    const play = document.querySelector('.wheel-play');
    const doc = document.documentElement;
    const cell = document.querySelector('.wheel-cell:not(.is-empty)');
    const grid = document.querySelector('.wheel-grid');
    const face = document.querySelector('.wheel-face');
    const gridBox = grid ? grid.getBoundingClientRect() : null;
    const faceBox = face ? face.getBoundingClientRect() : null;
    return {
      app: app ? app.scrollHeight - app.clientHeight : -1,
      play: play ? play.scrollHeight - play.clientHeight : -1,
      doc: doc.scrollHeight - doc.clientHeight,
      cell: cell ? Math.round(cell.getBoundingClientRect().width) : 0,
      gap: gridBox && faceBox ? Math.round(faceBox.top - gridBox.bottom) : -1,
    };
  });
}

async function assertPlayFits(page, label, { minCell = 0 } = {}) {
  const gap = await measurePlay(page);
  console.log(`${label} overflow`, JSON.stringify(gap));
  if (gap.play > 2 || gap.app > 2) {
    throw new Error(`${label} play layout overflows ${JSON.stringify(gap)}`);
  }
  if (minCell && (gap.cell < minCell || gap.cell > 54)) {
    throw new Error(`${label} tile ${gap.cell}px is outside 40 to 52`);
  }
}

async function unlockLevel(page, level) {
  await page.evaluate((next) => {
    const key = 'wordseek-wheel-v1';
    const raw = localStorage.getItem(key);
    const state = raw ? JSON.parse(raw) : { unlockedLevel: 1, clears: {}, active: null, stats: {} };
    state.unlockedLevel = Math.max(next, state.unlockedLevel || 1);
    localStorage.setItem(key, JSON.stringify(state));
  }, level);
}

async function solveFitted(page, puzzle, label) {
  await assertPlayFits(page, label);
  await solvePuzzle(page, puzzle);
}

async function reviewPage(browser, viewport) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: viewport.width < 500 ? 2 : 1 });
  await page.goto(`http://127.0.0.1:${port}/word-search/?plus=1`, { waitUntil: 'networkidle' });
  await page.locator('[data-game-switcher]').waitFor();
  await page.waitForFunction(() => document.fonts.ready.then(() => true));
  const version = await page.locator('.version-footer').innerText();
  if (!version.includes('2.17.0')) throw new Error(`Version footer missing 2.17.0: ${version}`);
  return page;
}

async function homeFromComplete(page) {
  await page.locator('[data-wheel-complete]').getByRole('button', { name: 'Home' }).click();
  await page.locator('[data-wheel-hub]').waitFor();
}

async function playUnlocked(page, level) {
  await unlockLevel(page, level);
  await homeFromComplete(page);
  await page.locator('.wheel-hub-card').nth(1).locator('.wheel-action').click();
  await page.locator('[data-wheel-play]').waitFor();
}

async function main() {
  if (!existsSync(join(root, 'dist/index.html'))) throw new Error('Build dist first');
  mkdirSync(outDir, { recursive: true });
  for (const name of readdirSync(outDir)) {
    if (name.endsWith('.png')) unlinkSync(join(outDir, name));
  }
  const daily = generateDailyWheel(todayString());
  const level = generateLevelWheel(1);
  const levelFive = generateLevelWheel(5);
  console.log('daily targets', daily.targets.length, 'level1', level.targets.length, 'level5', levelFive.targets.length);
  const server = await serveDist();
  const browser = await chromium.launch();
  try {
    const mobile = await reviewPage(browser, { width: 390, height: 844 });
    await shot(mobile, 'mobile-light-switcher.png');
    await openPlay(mobile, 'daily');
    await assertPlayFits(mobile, '390x844 daily', { minCell: 40 });
    await scoreWord(mobile, daily.targets[0].word);
    if (daily.bonus[0]) await scoreBonus(mobile, daily.bonus[0]);
    await mobile.waitForTimeout(280);
    await dragWord(mobile, daily.targets[1].word, { release: false });
    await shot(mobile, 'mobile-light-midsolve.png');
    await mobile.mouse.up();
    await mobile.waitForTimeout(200);
    if ((await foundCount(mobile)) < 2) throw new Error('Second drag did not score');
    for (const target of daily.targets.slice(2)) await scoreWord(mobile, target.word);
    await mobile.locator('[data-wheel-complete]').waitFor();
    const lightBits = await mobile.locator('.wheel-burst-bit').count();
    if (lightBits !== 16) throw new Error(`Expected a finish burst, saw ${lightBits}`);
    await mobile.waitForTimeout(1100);
    await shot(mobile, 'mobile-light-finish.png');
    await mobile.getByRole('button', { name: 'Play a level' }).click();
    await mobile.locator('[data-wheel-play]').waitFor();
    await solveFitted(mobile, level, '390x844 level 1');
    await playUnlocked(mobile, 5);
    await solveFitted(mobile, levelFive, '390x844 level 5');
    await homeFromComplete(mobile);
    await mobile.getByRole('button', { name: 'Back to games' }).click();
    await mobile.getByRole('button', { name: 'Switch to dark background' }).click();
    await mobile.waitForFunction(() => document.documentElement.classList.contains('theme-dark'));
    await shot(mobile, 'mobile-dark-switcher.png');
    await openPlay(mobile, 'daily');
    await assertPlayFits(mobile, '390x844 dark', { minCell: 40 });
    await scoreWord(mobile, daily.targets[0].word);
    if (daily.bonus[0]) await scoreBonus(mobile, daily.bonus[0]);
    await mobile.waitForTimeout(280);
    await dragWord(mobile, daily.targets[1].word, { release: false });
    await shot(mobile, 'mobile-dark-midsolve.png');
    await mobile.mouse.up();
    await mobile.waitForTimeout(200);
    for (const target of daily.targets.slice(2)) await scoreWord(mobile, target.word);
    await mobile.locator('[data-wheel-complete]').waitFor();
    await mobile.waitForTimeout(1100);
    await shot(mobile, 'mobile-dark-finish.png');
    await mobile.close();

    const small = await reviewPage(browser, { width: 360, height: 640 });
    await openPlay(small, 'daily');
    await solveFitted(small, daily, '360x640 daily');
    await small.getByRole('button', { name: 'Play a level' }).click();
    await small.locator('[data-wheel-play]').waitFor();
    await solveFitted(small, level, '360x640 level 1');
    await playUnlocked(small, 5);
    await solveFitted(small, levelFive, '360x640 level 5');
    await small.close();

    const tall = await reviewPage(browser, { width: 430, height: 932 });
    await openPlay(tall, 'daily');
    await assertPlayFits(tall, '430x932 daily', { minCell: 40 });
    await tall.close();

    const desktop = await reviewPage(browser, { width: 1280, height: 800 });
    await openPlay(desktop, 'daily');
    await scoreWord(desktop, daily.targets[0].word);
    if (daily.bonus[0]) await scoreBonus(desktop, daily.bonus[0]);
    await desktop.waitForTimeout(280);
    await dragWord(desktop, daily.targets[1].word, { release: false });
    await shot(desktop, 'desktop-play.png');
    await desktop.mouse.up();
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
    if (!visitorVersion.includes('2.17.0')) throw new Error(`Visitor version missing 2.17.0: ${visitorVersion}`);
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
