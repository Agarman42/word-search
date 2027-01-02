import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';
import { FREE_REVEAL_COUNT, difficultyForDate, freeRevealLetters } from '../src/lib/phrase/difficulty.ts';
import { puzzleForDate } from '../src/lib/phrase/select.ts';
import { blankSession, remainingLetters } from '../src/lib/phrase/play.ts';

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
const port = 4196;
const outDir = join(root, 'proof/q2');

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

function phraseSolveLetters(date) {
  const puzzle = puzzleForDate(date);
  const free = freeRevealLetters(puzzle.answer, FREE_REVEAL_COUNT[difficultyForDate(date)]);
  const letters = remainingLetters(puzzle.answer, blankSession(puzzle.id, free));
  return { letters, answer: puzzle.answer };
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
  if (!version.includes('2.21.0')) throw new Error(`Version footer missing 2.21.0: ${version}`);
  if (dark) {
    await page.getByRole('button', { name: 'Switch to dark background' }).click();
    await page.waitForFunction(() => document.documentElement.classList.contains('theme-dark'));
  }
  await page.locator('[data-games-word-search]').click();
  await page.locator('.home-daily-btn').waitFor();
  await dismissHowTo(page);
}

async function assertChip(page, label) {
  const chip = await page.evaluate(() => {
    const node = document.querySelector('.mode-chip');
    if (!node) return null;
    const style = getComputedStyle(node);
    const line = Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.2;
    const box = node.getBoundingClientRect();
    return {
      text: node.textContent?.replace(/\s+/g, ' ').trim() ?? '',
      height: box.height,
      line,
      whiteSpace: style.whiteSpace,
      overflow: node.scrollWidth - node.clientWidth,
    };
  });
  console.log(label, 'chip', JSON.stringify(chip));
  if (!chip) throw new Error(`${label} mode chip missing`);
  if (chip.height > chip.line * 1.6) throw new Error(`${label} mode chip wraps ${JSON.stringify(chip)}`);
  if (label.startsWith('phone') && chip.whiteSpace !== 'nowrap') {
    throw new Error(`${label} mode chip can wrap ${JSON.stringify(chip)}`);
  }
}

async function assertBoardEdge(page, label) {
  const edge = await page.evaluate(() => {
    const grid = document.querySelector('.grid-frame')?.getBoundingClientRect();
    const list = document.querySelector('.word-list')?.getBoundingClientRect();
    if (!grid || !list) return null;
    return {
      gridTop: Math.round(grid.top),
      gridBottom: Math.round(grid.bottom),
      listTop: Math.round(list.top),
      listBottom: Math.round(list.bottom),
    };
  });
  console.log(label, 'edge', JSON.stringify(edge));
  if (!edge) throw new Error(`${label} grid or word list missing`);
  if (Math.abs(edge.gridBottom - edge.listBottom) > 2) {
    throw new Error(`${label} grid and word list bottoms differ ${JSON.stringify(edge)}`);
  }
}

async function assertPhraseGap(page, label) {
  const gap = await page.evaluate(() => {
    const status = document.querySelector('[data-pf-status]')?.getBoundingClientRect();
    const solve = document.querySelector('[data-pf-solve]')?.getBoundingClientRect();
    if (!status || !solve) return null;
    return Math.round(solve.top - status.bottom);
  });
  console.log(label, 'phrase gap', gap);
  if (gap == null) throw new Error(`${label} phrase hint or solve missing`);
  if (gap > 16) throw new Error(`${label} phrase hint-to-solve gap is ${gap}px`);
}

async function copyShare(page, label, banned) {
  await page.locator('[data-share-result]').click();
  await page.waitForFunction(() => {
    const node = document.querySelector('[data-share-result]');
    return node && /Copied|Could not share/.test(node.textContent ?? '');
  });
  const button = (await page.locator('[data-share-result]').innerText()).trim();
  if (button !== 'Copied') throw new Error(`${label} share button says ${button}`);
  const text = await page.evaluate(() => navigator.clipboard.readText());
  if (!text.includes('WordSeek') || !text.includes('http')) {
    throw new Error(`${label} share text is incomplete`);
  }
  if (banned.some((part) => part && text.includes(part))) {
    throw new Error(`${label} share text includes a spoiler`);
  }
  console.log(label, 'share', text.split('\n')[0]);
}

async function flow(browser, { name, viewport, dark }) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: viewport.width < 500 ? 2 : 1,
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await context.newPage();
  const date = todayString();
  await openHome(page, dark);
  await shot(page, `${name}-home.png`);

  await page.locator('.home-daily-btn').click();
  await page.locator('.grid-frame').waitFor();
  await dismissHowTo(page);
  const hint = page.locator('.swipe-hint-dismiss');
  if ((await hint.count()) > 0 && (await hint.isVisible().catch(() => false))) await hint.click();
  await assertChip(page, name);
  if (viewport.width >= 900) await assertBoardEdge(page, name);
  await shot(page, `${name}-word-search.png`);
  await page.getByRole('button', { name: 'Back' }).click();
  await page.locator('.home-daily-btn').waitFor();

  await page.locator('[data-home-phrase]').click();
  await page.locator('[data-pf-play]').waitFor();
  await dismissHowTo(page);
  await assertPhraseGap(page, name);
  await shot(page, `${name}-phrase.png`);

  const phrase = phraseSolveLetters(date);
  await page.locator('[data-pf-solve]').click();
  for (const letter of phrase.letters) {
    await page.locator(`[data-pf-key="${letter}"]`).click();
  }
  await page.locator('[data-pf-check]').click();
  await page.locator('[data-pf-complete]').waitFor({ timeout: 8000 });
  const phraseNote = await page.locator('[data-pf-milestone]').innerText();
  if (!phraseNote.includes('first flip solved with a clean board')) {
    throw new Error(`${name} phrase milestone is "${phraseNote}"`);
  }
  await copyShare(page, `${name} phrase`, [phrase.answer]);
  await shot(page, `${name}-phrase-finish.png`);
  await page.locator('[data-pf-complete]').getByRole('button', { name: 'Home' }).click();
  await page.locator('[data-game-switcher]').waitFor();
  await page.locator('[data-games-word-search]').click();
  await page.locator('.home-daily-btn').waitFor();

  await page.locator('[data-home-crossword]').click();
  await page.locator('[data-xw-play]').waitFor();
  await dismissHowTo(page);
  await shot(page, `${name}-crossword.png`);

  const minis = loadMinis();
  const index = ((getDailyNumber(date) % minis.length) + minis.length) % minis.length;
  const letters = acrossLetters(minis[index].grid);
  const mobile = viewport.width < 700;
  if (!mobile) await page.locator('.xw-cell.is-selected').focus();
  for (const letter of letters) {
    if (mobile) await page.locator(`[data-xw-key="${letter}"]`).click();
    else await page.keyboard.press(`Key${letter}`);
  }
  await page.locator('[data-xw-complete]').waitFor({ timeout: 8000 });
  const note = await page.locator('[data-xw-milestone]').innerText();
  if (!note.includes('first grid solved with no reveals')) {
    throw new Error(`${name} crossword milestone is "${note}"`);
  }
  await copyShare(page, `${name} crossword`, [letters]);
  await shot(page, `${name}-crossword-finish.png`);
  await context.close();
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
