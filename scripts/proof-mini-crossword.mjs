import { createServer } from 'node:http';
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';

function todayString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDailyNumber(dateStr) {
  const epoch = new Date('2026-01-01T12:00:00').getTime();
  const d = new Date(`${dateStr}T12:00:00`).getTime();
  return Math.floor((d - epoch) / 86400000) + 1;
}

const root = new URL('..', import.meta.url).pathname;
const port = 4187;
const outDir = join(root, 'proof/mini-crossword');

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
    const target = existsSync(file) ? file : join(dist, 'index.html');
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

function loadPuzzles() {
  const text = readFileSync(join(root, 'src/lib/crossword/puzzles.ts'), 'utf8');
  return [...text.matchAll(/id: '(\d+)', grid: \[([^\]]+)\]/g)].map((match) => ({
    id: match[1],
    grid: [...match[2].matchAll(/'([^']+)'/g)].map((row) => row[1]),
  }));
}

function acrossLetters(grid) {
  const letters = [];
  for (const row of grid) {
    for (const part of row.split('#')) {
      if (part.length >= 2) letters.push(part);
    }
  }
  return letters.join('');
}

function dailyPuzzle(puzzles) {
  const minis = puzzles.filter((puzzle) => puzzle.grid.length === 5);
  const date = todayString();
  const index = ((getDailyNumber(date) % minis.length) + minis.length) % minis.length;
  return { date, puzzle: minis[index] };
}

async function shot(page, name) {
  const file = join(outDir, name);
  await page.screenshot({ path: file });
  console.log(file);
}

async function filledCount(page) {
  return page.evaluate(() => [...document.querySelectorAll('.xw-letter')].filter((node) => node.textContent.trim()).length);
}

async function measure(page) {
  return page.evaluate(() => {
    const boxOverflow = (node) => (node ? node.scrollHeight - node.clientHeight : -1);
    const key = document.querySelector('[data-xw-key="Q"]');
    const keyBox = key ? key.getBoundingClientRect() : null;
    const keysHidden = !key || getComputedStyle(key).display === 'none' || key.getClientRects().length === 0;
    const overlay = document.querySelector('.game-complete-overlay');
    const card = document.querySelector('.xw-finish .game-complete-card');
    const cardBox = card ? card.getBoundingClientRect() : null;
    return {
      app: boxOverflow(document.querySelector('.app')),
      main: boxOverflow(document.querySelector('.app-main')),
      play: boxOverflow(document.querySelector('.xw-play')),
      doc: document.documentElement.scrollHeight - document.documentElement.clientHeight,
      overlay: boxOverflow(overlay),
      keyTop: keyBox ? Math.round(keyBox.top) : null,
      keyBottom: keyBox ? Math.round(keyBox.bottom) : null,
      keyHeight: keyBox ? Math.round(keyBox.height) : null,
      keysHidden,
      cardBottom: cardBox ? Math.round(cardBox.bottom) : null,
      innerHeight: window.innerHeight,
      innerWidth: window.innerWidth,
    };
  });
}

async function assertFits(page, label, { keys = false, finish = false } = {}) {
  const gap = await measure(page);
  console.log(`${label} overflow`, JSON.stringify(gap));
  if (gap.app > 2 || gap.main > 2 || gap.play > 2 || gap.doc > 2) {
    throw new Error(`${label} layout overflows ${JSON.stringify(gap)}`);
  }
  if (keys) {
    if (gap.keysHidden || gap.keyTop == null || gap.keyTop < -1 || gap.keyBottom > gap.innerHeight + 1) {
      throw new Error(`${label} keyboard is outside the viewport ${JSON.stringify(gap)}`);
    }
    const minKey = gap.innerHeight >= 800 ? 48 : 44;
    if (gap.keyHeight == null || gap.keyHeight < minKey - 1) {
      throw new Error(`${label} keys are shorter than ${minKey}px ${JSON.stringify(gap)}`);
    }
  }
  if (finish && (gap.overlay > 2 || (gap.cardBottom != null && gap.cardBottom > gap.innerHeight + 1))) {
    throw new Error(`${label} finish overflows ${JSON.stringify(gap)}`);
  }
}

async function reviewPage(browser, viewport) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: viewport.width < 500 ? 2 : 1 });
  await page.goto(`http://127.0.0.1:${port}/word-search/?plus=1`, { waitUntil: 'networkidle' });
  await page.locator('[data-game-switcher]').waitFor();
  await page.waitForFunction(() => document.fonts.ready.then(() => true));
  const version = await page.locator('.version-footer').innerText();
  if (!version.includes('2.19.1')) throw new Error(`Version footer missing 2.19.1: ${version}`);
  return page;
}

async function openDaily(page) {
  await page.locator('[data-games-crossword]').click();
  await page.locator('[data-xw-hub]').waitFor();
  await page.locator('[data-xw-play-daily]').click();
  await page.locator('[data-xw-play]').waitFor();
  const card = page.locator('[data-howto="crossword"]');
  if (await card.isVisible().catch(() => false)) {
    await card.getByRole('button', { name: 'Got it' }).click();
    await card.waitFor({ state: 'detached' });
  }
  await page.locator('.xw-cell.is-selected').waitFor();
  await page.waitForFunction(() => document.fonts.ready.then(() => true));
}

async function typeMobile(page, letter) {
  const before = await filledCount(page);
  await page.locator(`[data-xw-key="${letter}"]`).click();
  await page.waitForFunction((count) => {
    const filled = [...document.querySelectorAll('.xw-letter')].filter((node) => node.textContent.trim()).length;
    return filled > count || document.querySelector('[data-xw-done="1"]');
  }, before);
}

async function waitForRunningTimer(page) {
  await page.waitForFunction(() => {
    const node = document.querySelector('.xw-timer');
    return Boolean(node && node.textContent && node.textContent.trim() !== '0:00');
  }, { timeout: 5000 });
}

async function solveMobile(page, letters, { pauseAt = 0 } = {}) {
  for (let index = 0; index < letters.length; index++) {
    if (pauseAt && index === pauseAt) return 'mid';
    await typeMobile(page, letters[index]);
  }
  await page.locator('[data-xw-done="1"]').waitFor({ timeout: 4000 });
  await page.locator('[data-xw-complete]').waitFor({ timeout: 4000 });
  return 'done';
}

async function solveDesktop(page, letters) {
  await page.locator('.xw-cell.is-selected').focus();
  for (const letter of letters) {
    const before = await filledCount(page);
    await page.keyboard.press(`Key${letter}`);
    await page.waitForFunction((count) => {
      const filled = [...document.querySelectorAll('.xw-letter')].filter((node) => node.textContent.trim()).length;
      return filled > count || document.querySelector('[data-xw-done="1"]');
    }, before);
  }
  await page.locator('[data-xw-done="1"]').waitFor({ timeout: 4000 });
  await page.locator('[data-xw-complete]').waitFor({ timeout: 4000 });
}

async function main() {
  if (!existsSync(join(root, 'dist/index.html'))) throw new Error('Build dist first');
  mkdirSync(outDir, { recursive: true });
  for (const name of readdirSync(outDir)) {
    if (name.endsWith('.png')) unlinkSync(join(outDir, name));
  }
  const puzzles = loadPuzzles();
  const { date, puzzle } = dailyPuzzle(puzzles);
  const letters = acrossLetters(puzzle.grid);
  console.log('daily', date, 'puzzle', puzzle.id, 'letters', letters.length);

  const server = await serveDist();
  const browser = await chromium.launch();
  try {
    const mobile = await reviewPage(browser, { width: 390, height: 844 });
    await shot(mobile, 'mobile-light-switcher.png');
    await openDaily(mobile);
    const reveals = await mobile.locator('[data-xw-reveals]').innerText();
    if (!/reveal/i.test(reveals)) throw new Error(`Reveals indicator is unreadable: ${reveals}`);
    await assertFits(mobile, '390x844 play', { keys: true });
    await solveMobile(mobile, letters, { pauseAt: 6 });
    await waitForRunningTimer(mobile);
    await assertFits(mobile, '390x844 mid', { keys: true });
    await shot(mobile, 'mobile-light-mid.png');
    await solveMobile(mobile, letters.slice(6));
    const lightBits = await mobile.locator('.wheel-burst-bit').count();
    if (lightBits !== 16) throw new Error(`Expected a finish burst, saw ${lightBits}`);
    if ((await mobile.locator('[data-xw-summary]').count()) !== 0) {
      throw new Error('Finish screen still repeats a summary line');
    }
    const time = await mobile.locator('.complete-hero-value').innerText();
    const pills = (await mobile.locator('.complete-stat-pill').allInnerTexts()).join(' ');
    if (!/\d/.test(time) || !pills.includes('Streak') || !pills.includes('Reveals')) {
      throw new Error(`Finish stats missing time, streak, or reveals: ${time} ${pills}`);
    }
    const archive = mobile.locator('[data-xw-complete] [data-try-archive]');
    await archive.waitFor();
    if ((await archive.innerText()) !== 'Try the archive') {
      throw new Error(`Archive button changed: ${await archive.innerText()}`);
    }
    if ((await archive.getAttribute('data-plus')) !== '0') {
      throw new Error('Daily finish treated a review visitor as Plus');
    }
    await mobile.locator('[data-xw-complete]').getByRole('button', { name: 'Home' }).waitFor();
    await assertFits(mobile, '390x844 finish', { finish: true });
    await mobile.waitForTimeout(700);
    await shot(mobile, 'mobile-light-finish.png');
    await mobile.locator('[data-xw-complete]').getByRole('button', { name: 'Home' }).click();
    await mobile.locator('[data-game-switcher]').waitFor();
    await mobile.getByRole('button', { name: 'Switch to dark background' }).click();
    await mobile.waitForFunction(() => document.documentElement.classList.contains('theme-dark'));
    await shot(mobile, 'mobile-dark-switcher.png');
    await openDaily(mobile);
    await assertFits(mobile, '390x844 dark play', { keys: true });
    await solveMobile(mobile, letters, { pauseAt: 6 });
    await waitForRunningTimer(mobile);
    await shot(mobile, 'mobile-dark-mid.png');
    await solveMobile(mobile, letters.slice(6));
    await assertFits(mobile, '390x844 dark finish', { finish: true });
    await mobile.waitForTimeout(700);
    await shot(mobile, 'mobile-dark-finish.png');
    await mobile.close();

    const small = await reviewPage(browser, { width: 360, height: 640 });
    await openDaily(small);
    await assertFits(small, '360x640 play', { keys: true });
    await solveMobile(small, letters);
    await assertFits(small, '360x640 finish', { finish: true });
    await small.close();

    const tall = await reviewPage(browser, { width: 430, height: 932 });
    await openDaily(tall);
    await assertFits(tall, '430x932 play', { keys: true });
    await tall.close();

    const desktop = await reviewPage(browser, { width: 1280, height: 800 });
    await openDaily(desktop);
    await assertFits(desktop, '1280x800 play');
    await desktop.locator('.xw-cell.is-selected').focus();
    for (const letter of letters.slice(0, 4)) {
      const before = await filledCount(desktop);
      await desktop.locator('.xw-cell.is-selected').focus();
      await desktop.keyboard.press(`Key${letter}`);
      await desktop.waitForFunction((count) => {
        const filled = [...document.querySelectorAll('.xw-letter')].filter((node) => node.textContent.trim()).length;
        return filled > count || document.querySelector('[data-xw-done="1"]');
      }, before);
    }
    await waitForRunningTimer(desktop);
    await shot(desktop, 'desktop-play.png');
    await solveDesktop(desktop, letters.slice(4));
    await assertFits(desktop, '1280x800 finish', { finish: true });
    await desktop.close();

    const visitor = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    await visitor.goto(`http://127.0.0.1:${port}/word-search/`, { waitUntil: 'networkidle' });
    await visitor.waitForFunction(() => document.fonts.ready.then(() => true));
    const leaked = await visitor.evaluate(() => {
      const text = document.body.innerText;
      return {
        switcher: Boolean(document.querySelector('[data-game-switcher]')),
        wheel: Boolean(document.querySelector('[data-wheel-play], [data-wheel-hub], [data-games-wheel]')),
        phrase: Boolean(document.querySelector('[data-pf-play], [data-pf-hub], [data-games-phrase]')),
        crossword: Boolean(document.querySelector('[data-xw-play], [data-xw-hub], [data-games-crossword]')),
        wheelLabel: text.includes('Letter Wheel'),
        phraseLabel: text.includes('Phrase Flip'),
        miniLabel: text.includes('Mini Crossword'),
      };
    });
    if (leaked.switcher || leaked.wheel || leaked.phrase || leaked.crossword || leaked.wheelLabel || leaked.phraseLabel || leaked.miniLabel) {
      throw new Error(`Normal visitor can see a gated game: ${JSON.stringify(leaked)}`);
    }
    const visitorVersion = await visitor.locator('.version-footer').innerText();
    if (!visitorVersion.includes('2.19.1')) throw new Error(`Visitor version missing 2.19.1: ${visitorVersion}`);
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
