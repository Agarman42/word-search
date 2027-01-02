import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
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
const port = 4195;
const outDir = join(root, 'proof/q1');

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

function loadMinis() {
  const text = readFileSync(join(root, 'src/lib/crossword/puzzles.ts'), 'utf8');
  return [...text.matchAll(/id: '(\d+)', grid: \[([^\]]+)\]/g)]
    .map((match) => ({
      id: match[1],
      grid: [...match[2].matchAll(/'([^']+)'/g)].map((row) => row[1]),
    }))
    .filter((puzzle) => puzzle.grid.length === 5);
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

async function shot(page, name) {
  await page.evaluate(async () => {
    const pending = document.getAnimations().filter((anim) => {
      const timing = anim.effect && 'getComputedTiming' in anim.effect ? anim.effect.getComputedTiming() : null;
      return !timing || timing.iterations !== Infinity;
    });
    await Promise.all(pending.map((anim) => anim.finished.catch(() => undefined)));
  });
  const file = join(outDir, name);
  await page.screenshot({ path: file });
  console.log(file);
  return file;
}

async function dismissHowTo(page) {
  const card = page.locator('[data-howto]');
  if ((await card.count()) > 0 && (await card.isVisible().catch(() => false))) {
    await card.getByRole('button', { name: 'Got it' }).click();
    await card.waitFor({ state: 'detached' });
  }
}

async function openHome(page, dark) {
  await page.goto(`http://127.0.0.1:${port}/word-search/?plus=1`, { waitUntil: 'networkidle' });
  await page.locator('[data-game-switcher]').waitFor();
  await page.waitForFunction(() => document.fonts.ready.then(() => true));
  const version = await page.locator('.version-footer').innerText();
  if (!version.includes('2.22.0')) throw new Error(`Version footer missing 2.22.0: ${version}`);
  if (dark) {
    await page.getByRole('button', { name: 'Switch to dark background' }).click();
    await page.waitForFunction(() => document.documentElement.classList.contains('theme-dark'));
  }
  await page.locator('[data-games-word-search]').click();
  await page.locator('.home-daily-btn').waitFor();
  await dismissHowTo(page);
}

async function assertReviewBar(page, label) {
  const bar = await page.evaluate(() => {
    const node = document.querySelector('.plus-review-bar');
    if (!node) return null;
    const rect = node.getBoundingClientRect();
    const header = [...document.querySelectorAll('.home-brand, .game-header-compact, .pf-top, .xw-top, .wheel-hub-bar')]
      .find((node) => node.getClientRects().length > 0);
    const headerTop = header ? header.getBoundingClientRect().top : null;
    return {
      height: Math.round(rect.height),
      bottom: Math.round(rect.bottom),
      headerTop: headerTop == null ? null : Math.round(headerTop),
      overflow: node.scrollWidth - node.clientWidth,
      text: node.textContent?.replace(/\s+/g, ' ').trim() ?? '',
    };
  });
  console.log(label, 'banner', JSON.stringify(bar));
  if (!bar) throw new Error(`${label} review banner missing`);
  if (bar.height > 44 || bar.overflow > 2) throw new Error(`${label} review banner is not one line ${JSON.stringify(bar)}`);
  if (!bar.text.includes('Review only') || !bar.text.includes('Unlock everything')) {
    throw new Error(`${label} review banner copy changed ${bar.text}`);
  }
  if (bar.headerTop != null && bar.headerTop - bar.bottom < 6) {
    throw new Error(`${label} review banner crowds the header ${JSON.stringify(bar)}`);
  }
}

async function assertHomeButtons(page, label) {
  const buttons = await page.evaluate(() =>
    [...document.querySelectorAll('.home-review-go')].map((node) => {
      const rect = node.getBoundingClientRect();
      return { top: Math.round(rect.top), bottom: Math.round(rect.bottom) };
    }),
  );
  console.log(label, 'play buttons', JSON.stringify(buttons));
  if (buttons.length !== 2) throw new Error(`${label} expected two Play buttons`);
  if (buttons[0].top !== buttons[1].top || buttons[0].bottom !== buttons[1].bottom) {
    throw new Error(`${label} Play buttons are staggered ${JSON.stringify(buttons)}`);
  }
}

async function assertPhrase(page, label) {
  const solve = await page.locator('[data-pf-solve]').innerText();
  if (!/^Solve now: \+\d+$/.test(solve.trim())) throw new Error(`${label} solve label is "${solve}"`);
  const pips = await page.locator('.pf-strikes .pf-pips span').count();
  if (pips !== 5) throw new Error(`${label} strike icon has ${pips} dots`);
  const box = await page.evaluate(() => {
    const tile = document.querySelector('.pf-tile');
    const key = document.querySelector('[data-pf-key="Q"]');
    const board = document.querySelector('.pf-board');
    if (!tile || !key || !board) return null;
    const tileBox = tile.getBoundingClientRect();
    const keyBox = key.getBoundingClientRect();
    const boardBox = board.getBoundingClientRect();
    return {
      tileW: Math.round(tileBox.width),
      tileH: Math.round(tileBox.height),
      gap: Math.round(keyBox.top - boardBox.bottom),
      keyTop: Math.round(keyBox.top),
      ih: window.innerHeight,
    };
  });
  console.log(label, 'tiles', JSON.stringify(box));
  if (!box) throw new Error(`${label} phrase board missing`);
  const minTile = box.ih > 700 && label.includes('phone') ? 40 : 32;
  if (box.tileH < minTile || box.tileW < minTile) throw new Error(`${label} tiles are still small ${JSON.stringify(box)}`);
}

async function flow(browser, { name, viewport, dark }) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: viewport.width < 500 ? 2 : 1 });
  await openHome(page, dark);
  await assertReviewBar(page, `${name} home`);
  await assertHomeButtons(page, `${name} home`);
  const kicker = await page.locator('.home-daily-kicker').innerText();
  if (!/easy start|sunday calm|weekend hunt|friday stretch|standard/i.test(kicker)) {
    throw new Error(`${name} daily kicker missing difficulty: ${kicker}`);
  }
  await shot(page, `${name}-home.png`);

  await page.locator('.home-daily-btn').click();
  await page.locator('.game-header-compact').waitFor();
  await dismissHowTo(page);
  const hint = page.locator('.swipe-hint-dismiss');
  if ((await hint.count()) > 0 && (await hint.isVisible().catch(() => false))) await hint.click();
  await assertReviewBar(page, `${name} search`);
  const chip = await page.locator('.mode-chip').innerText();
  if (!/easy start|sunday calm|weekend hunt|friday stretch|standard/i.test(chip)) {
    throw new Error(`${name} word search chip missing difficulty: ${chip}`);
  }
  await shot(page, `${name}-word-search.png`);
  await page.getByRole('button', { name: 'Back' }).click();
  await page.locator('.home-daily-btn').waitFor();

  await page.locator('[data-home-phrase]').click();
  await page.locator('[data-pf-play]').waitFor();
  await dismissHowTo(page);
  await assertReviewBar(page, `${name} phrase`);
  await assertPhrase(page, `${name} phrase`);
  await shot(page, `${name}-phrase.png`);
  await page.getByRole('button', { name: 'Back to puzzles' }).click();
  await page.locator('[data-pf-hub]').waitFor();
  await page.getByRole('button', { name: 'Back to games' }).click();
  await page.locator('[data-game-switcher]').waitFor();
  await page.locator('[data-games-word-search]').click();
  await page.locator('.home-daily-btn').waitFor();

  await page.locator('[data-home-crossword]').click();
  await page.locator('[data-xw-play]').waitFor();
  await dismissHowTo(page);
  await assertReviewBar(page, `${name} crossword`);
  await shot(page, `${name}-crossword.png`);

  const minis = loadMinis();
  const index = ((getDailyNumber(todayString()) % minis.length) + minis.length) % minis.length;
  const letters = acrossLetters(minis[index].grid);
  const mobile = viewport.width < 700;
  if (!mobile) await page.locator('.xw-cell.is-selected').focus();
  for (const letter of letters) {
    if (mobile) await page.locator(`[data-xw-key="${letter}"]`).click();
    else await page.keyboard.press(`Key${letter}`);
  }
  await page.locator('[data-xw-complete]').waitFor({ timeout: 8000 });
  if ((await page.locator('[data-xw-summary]').count()) !== 0) {
    throw new Error(`${name} finish still repeats a summary`);
  }
  const pills = (await page.locator('.complete-stat-pill').allInnerTexts()).join(' ');
  if (!pills.includes('Streak') || !pills.includes('Reveals')) {
    throw new Error(`${name} finish stats missing: ${pills}`);
  }
  await page.waitForTimeout(400);
  await shot(page, `${name}-crossword-finish.png`);
  await page.close();
}

async function main() {
  if (!existsSync(join(root, 'dist/index.html'))) throw new Error('Build dist first');
  mkdirSync(outDir, { recursive: true });
  const server = await serveDist();
  const browser = await chromium.launch();
  try {
    await flow(browser, { name: 'phone-light', viewport: { width: 390, height: 844 }, dark: false });
    await flow(browser, { name: 'phone-dark', viewport: { width: 390, height: 844 }, dark: true });
    await flow(browser, { name: 'desktop-light', viewport: { width: 1280, height: 800 }, dark: false });
    await flow(browser, { name: 'desktop-dark', viewport: { width: 1280, height: 800 }, dark: true });
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
