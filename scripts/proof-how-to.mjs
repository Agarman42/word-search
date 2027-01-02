import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';
import { FREE_REVEAL_COUNT, difficultyForDate, freeRevealLetters } from '../src/lib/phrase/difficulty.ts';
import { puzzleForDate } from '../src/lib/phrase/select.ts';

function todayString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const root = new URL('..', import.meta.url).pathname;
const port = 4192;
const outDir = join(root, 'proof/how-to');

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

function planFor(answer, date) {
  const free = new Set(freeRevealLetters(answer, FREE_REVEAL_COUNT[difficultyForDate(date)]));
  const unique = new Set(answer.replace(/[^A-Z]/g, '').split(''));
  const vowels = ['A', 'E', 'I', 'O', 'U'];
  const inPhrase = vowels.filter((letter) => unique.has(letter) && !free.has(letter));
  const missing = vowels.filter((letter) => !unique.has(letter) && !free.has(letter));
  const hit = inPhrase[0];
  const misses = 'ZXQJVKWYB'.split('').filter((letter) => !unique.has(letter)).slice(0, 2);
  const extra = [...missing, ...inPhrase.filter((letter) => letter !== hit)].slice(0, 2);
  if (!hit || misses.length < 2 || extra.length < 2) {
    throw new Error(`Unusable daily ${answer}: hit=${hit} misses=${misses} extra=${extra}`);
  }
  const hiddenAfter = (called) =>
    [...unique].filter((letter) => !free.has(letter) && !called.has(letter)).length;
  const afterHit = hiddenAfter(new Set([hit]));
  if (afterHit === 0) throw new Error(`Vowel ${hit} would solve ${answer}`);
  const afterAll = hiddenAfter(new Set([hit, ...extra]));
  if (afterAll === 0) throw new Error(`Vowel spends would solve ${answer}`);
  const rest = answer.replace(/[^A-Z]/g, '').split('').filter((letter) => !free.has(letter));
  return { hit, misses, extra, rest, answer };
}

async function shot(page, name) {
  await page.waitForTimeout(280);
  mkdirSync(outDir, { recursive: true });
  const file = join(outDir, name);
  await page.screenshot({ path: file });
  console.log(file);
}

async function openReview(page) {
  await page.goto(`http://127.0.0.1:${port}/word-search/?plus=1`, { waitUntil: 'networkidle' });
  await page.locator('[data-game-switcher]').waitFor();
  await page.waitForFunction(() => document.fonts.ready.then(() => true));
  const version = await page.locator('.version-footer').innerText();
  if (!version.includes('2.21.1')) throw new Error(`Version footer missing 2.21.1: ${version}`);
  const toggle = page.locator('[data-review-unlock]');
  if ((await toggle.count()) !== 1) throw new Error('Review unlock toggle missing in review mode');
  const label = (await toggle.innerText()).toLowerCase();
  if (!label.includes('unlock everything') || !label.includes('review tool')) {
    throw new Error(`Review toggle label is wrong: ${label}`);
  }
}

async function useDark(page) {
  await page.getByRole('button', { name: 'Switch to dark background' }).click();
  await page.waitForFunction(() => document.documentElement.classList.contains('theme-dark'));
}

async function openPhrase(page) {
  await page.locator('[data-games-phrase]').click();
  await page.locator('[data-pf-hub]').waitFor();
  await page.locator('[data-pf-play-daily]').click();
  await page.locator('[data-pf-play]').waitFor();
  await page.locator('[data-howto="phrase"]').waitFor();
}

async function assertHowTo(page, label, bits) {
  const text = await page.locator('[data-howto]').innerText();
  for (const bit of bits) {
    if (!text.includes(bit)) throw new Error(`${label} card missing "${bit}"`);
  }
  const box = await page.evaluate(() => {
    const card = document.querySelector('.how-to-play-card');
    if (!card) return null;
    const rect = card.getBoundingClientRect();
    return {
      top: Math.round(rect.top),
      bottom: Math.round(rect.bottom),
      left: Math.round(rect.left),
      right: Math.round(rect.right),
      scroll: card.scrollHeight - card.clientHeight,
      ih: window.innerHeight,
      iw: window.innerWidth,
      focused: document.activeElement?.textContent?.trim() ?? '',
    };
  });
  console.log(`${label} card`, JSON.stringify(box));
  if (!box) throw new Error(`${label} card missing`);
  if (box.focused !== 'Got it') throw new Error(`${label} focus is "${box.focused}"`);
  if (box.top < -1 || box.left < -1 || box.bottom > box.ih + 1 || box.right > box.iw + 1 || box.scroll > 2) {
    throw new Error(`${label} card is cut off ${JSON.stringify(box)}`);
  }
}

async function callLetter(page, letter) {
  const before = await page.locator('[data-pf-status]').innerText();
  await page.locator(`[data-pf-key="${letter}"]`).click();
  await page.waitForFunction(
    (prev) => (document.querySelector('[data-pf-status]')?.textContent ?? '') !== prev,
    before,
  );
  if ((await page.locator('[data-pf-done]').getAttribute('data-pf-done')) === '1') {
    throw new Error(`Calling ${letter} ended the puzzle`);
  }
}

async function assertCounters(page, strikes, coins) {
  const strike = await page.locator('.pf-strikes').innerText();
  const vowel = await page.locator('.pf-vowels').innerText();
  if (!strike.includes(strikes)) throw new Error(`Strike counter is "${strike}"`);
  if (!vowel.includes(coins)) throw new Error(`Coin counter is "${vowel}"`);
  const clip = await page.evaluate(() => {
    const nodes = [...document.querySelectorAll('.pf-meter-label, [data-pf-status]')];
    return nodes.map((node) => ({
      text: node.textContent?.trim() ?? '',
      over: node.scrollHeight - node.clientHeight,
      wide: node.scrollWidth - node.clientWidth,
    }));
  });
  if (clip.some((item) => item.over > 1 || item.wide > 1)) {
    throw new Error(`Counter text is clipped ${JSON.stringify(clip)}`);
  }
}

async function assertFits(page, label, { keys = false, desktop = false } = {}) {
  const gap = await page.evaluate(() => {
    const box = (node) => (node ? node.scrollHeight - node.clientHeight : -1);
    const key = document.querySelector('[data-pf-key="Q"]');
    const keyBox = key?.getBoundingClientRect() ?? null;
    const board = document.querySelector('.pf-board-card')?.getBoundingClientRect() ?? null;
    const side = document.querySelector('.pf-side-card')?.getBoundingClientRect() ?? null;
    return {
      app: box(document.querySelector('.app')),
      main: box(document.querySelector('.app-main')),
      play: box(document.querySelector('.pf-play')),
      doc: document.documentElement.scrollHeight - document.documentElement.clientHeight,
      docX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      keyTop: keyBox ? Math.round(keyBox.top) : null,
      keyBottom: keyBox ? Math.round(keyBox.bottom) : null,
      keyHeight: keyBox ? Math.round(keyBox.height) : null,
      ih: window.innerHeight,
      boardTop: board ? Math.round(board.top) : null,
      boardBottom: board ? Math.round(board.bottom) : null,
      sideTop: side ? Math.round(side.top) : null,
      sideBottom: side ? Math.round(side.bottom) : null,
    };
  });
  console.log(`${label} fit`, JSON.stringify(gap));
  if (gap.app > 2 || gap.main > 2 || gap.play > 2 || gap.doc > 2 || gap.docX > 2) {
    throw new Error(`${label} overflows ${JSON.stringify(gap)}`);
  }
  if (keys) {
    const minKey = gap.ih >= 800 ? 44 : 40;
    if (gap.keyTop == null || gap.keyTop < -1 || gap.keyBottom > gap.ih + 1 || gap.keyHeight < minKey) {
      throw new Error(`${label} keyboard is outside the viewport ${JSON.stringify(gap)}`);
    }
  }
  if (desktop) {
    if (gap.boardTop == null || gap.sideTop == null) throw new Error(`${label} cards missing`);
    if (Math.abs(gap.boardTop - gap.sideTop) > 1 || Math.abs(gap.boardBottom - gap.sideBottom) > 1) {
      throw new Error(`${label} cards do not align ${JSON.stringify(gap)}`);
    }
  }
}

async function phraseFlow(page, prefix, { dark = false, desktop = false } = {}) {
  await openReview(page);
  if (dark) await useDark(page);
  await openPhrase(page);
  await page.keyboard.press('Z');
  if ((await page.locator('[data-pf-strikes]').getAttribute('data-pf-strikes')) !== '5') {
    throw new Error('A game key registered while How to Play was open');
  }
  await assertHowTo(page, `${prefix} phrase`, ['Phrase Flip', '5 strikes', '3 vowel coins', 'Consonants cost 30', 'costs 30', 'Solve', 'Trio']);
  await shot(page, `${prefix}-phrase-howto.png`);
  await page.locator('[data-howto="phrase"]').getByRole('button', { name: 'Got it' }).click();
  await page.locator('[data-howto="phrase"]').waitFor({ state: 'detached' });
  await page.locator('[data-howto-open]').click();
  await page.locator('[data-howto="phrase"]').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('[data-howto="phrase"]').waitFor({ state: 'detached' });
  for (const letter of plan.misses) await callLetter(page, letter);
  await callLetter(page, plan.hit);
  await assertCounters(page, '3 strikes left', '2 vowel coins left');
  if (desktop) await assertFits(page, `${prefix} counters`, { keys: true, desktop: true });
  else await assertFits(page, `${prefix} counters`, { keys: true });
  await shot(page, `${prefix}-phrase-counters.png`);
  for (const letter of plan.extra) await callLetter(page, letter);
  const status = await page.locator('[data-pf-status]').innerText();
  if (!status.includes('Out of coins. Know it? Tap Solve.')) {
    throw new Error(`Out of coins prompt missing: ${status}`);
  }
  await assertCounters(page, 'strike', '0 vowel coins left');
  const spare = ['A', 'E', 'I', 'O', 'U'].find((letter) => ![plan.hit, ...plan.extra].includes(letter));
  if (await page.locator(`[data-pf-key="${spare}"]`).isDisabled()) {
    throw new Error(`Vowel ${spare} is disabled with no coins`);
  }
  await shot(page, `${prefix}-phrase-coins.png`);
}

let plan;

async function finishFlow(page) {
  await openReview(page);
  await page.locator('[data-review-unlock] input').check();
  await openPhrase(page);
  await page.locator('[data-howto="phrase"]').getByRole('button', { name: 'Got it' }).click();
  await page.locator('[data-pf-solve]').click();
  for (const letter of plan.rest) {
    const before = await page.locator('[data-pf-tile="guess"]').count();
    await page.locator(`[data-pf-key="${letter}"]`).click();
    await page.waitForFunction(
      (count) => document.querySelectorAll('[data-pf-tile="guess"]').length > count,
      before,
    );
  }
  await page.locator('[data-pf-check]').click();
  await page.locator('[data-pf-complete]').waitFor();
  const dialog = await page.locator('[data-pf-complete]').innerText();
  if (!dialog.includes('Play another') || !dialog.includes('Try the archive')) {
    throw new Error(`Finish actions missing: ${dialog}`);
  }
  const visible = await page.evaluate(() => {
    const card = document.querySelector('.game-complete-card');
    if (!card) return null;
    const bounds = card.getBoundingClientRect();
    const buttons = [...document.querySelectorAll('[data-pf-complete] button')].map((node) => {
      const rect = node.getBoundingClientRect();
      return {
        text: node.textContent?.trim() ?? '',
        top: Math.round(rect.top),
        bottom: Math.round(rect.bottom),
      };
    });
    return {
      cardTop: Math.round(bounds.top),
      cardBottom: Math.round(bounds.bottom),
      ih: window.innerHeight,
      buttons,
    };
  });
  console.log('finish', JSON.stringify(visible));
  if (!visible || visible.cardTop < -1 || visible.cardBottom > visible.ih + 1) {
    throw new Error(`Finish card is cut off ${JSON.stringify(visible)}`);
  }
  for (const button of visible.buttons) {
    if (button.top < visible.cardTop - 1 || button.bottom > visible.cardBottom + 1 || button.bottom > visible.ih + 1) {
      throw new Error(`Finish button clipped ${JSON.stringify(visible)}`);
    }
  }
  await shot(page, '390-light-phrase-finish.png');
}

async function homeFlow(page, name, { dark = false } = {}) {
  await openReview(page);
  if (dark) await useDark(page);
  await page.locator('[data-games-word-search]').click();
  await page.locator('[data-home-review-games]').waitFor();
  const text = await page.locator('[data-home-review-games]').innerText();
  if (!text.includes('Phrase Flip') || !text.includes('Mini Crossword') || !text.includes('Call letters. Flip the tiles.') || !text.includes('Fill a tiny grid.')) {
    throw new Error(`Home cards missing copy: ${text}`);
  }
  const aligned = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.home-review-card')].map((node) => node.getBoundingClientRect());
    if (cards.length !== 2) return null;
    return {
      top: Math.abs(cards[0].top - cards[1].top),
      bottom: Math.abs(cards[0].bottom - cards[1].bottom),
    };
  });
  if (!aligned || aligned.top > 1 || aligned.bottom > 1) {
    throw new Error(`Home cards do not align ${JSON.stringify(aligned)}`);
  }
  await shot(page, name);
}

async function crosswordFlow(page, name) {
  await openReview(page);
  await page.locator('[data-games-crossword]').click();
  await page.locator('[data-xw-play-daily]').click();
  await page.locator('[data-howto="crossword"]').waitFor();
  await assertHowTo(page, name, ['Mini Crossword', 'Type the answers', 'Move between clues', 'Two reveals are free', 'Timer', 'Archive']);
  await shot(page, name);
}

async function searchFlow(page, name, { dark = false } = {}) {
  await openReview(page);
  if (dark) await useDark(page);
  await page.locator('[data-games-word-search]').click();
  await page.locator('.home-daily-btn').click();
  await page.locator('[data-howto="word-search"]').waitFor({ timeout: 15000 });
  await assertHowTo(page, name, ['Word Search', 'Swipe a line', 'Use the list', 'Misses are fair', 'Daily and streaks', 'One hint']);
  await shot(page, name);
}

async function visitorFlow(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await context.addInitScript(() => {
    localStorage.setItem('wordseek-review-unlock', '1');
  });
  const page = await context.newPage();
  try {
    await page.goto(`http://127.0.0.1:${port}/word-search/`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.fonts.ready.then(() => true));
    const leaked = await page.evaluate(() => ({
      toggle: Boolean(document.querySelector('[data-review-unlock]')),
      phrase: Boolean(document.querySelector('[data-home-phrase], [data-games-phrase], [data-pf-play]')),
      crossword: Boolean(document.querySelector('[data-home-crossword], [data-games-crossword]')),
      phraseLabel: document.body.innerText.includes('Phrase Flip'),
    }));
    if (leaked.toggle || leaked.phrase || leaked.crossword || leaked.phraseLabel) {
      throw new Error(`Stored unlock leaked outside review mode: ${JSON.stringify(leaked)}`);
    }
    const version = await page.locator('.version-footer').innerText();
    if (!version.includes('2.21.1')) throw new Error(`Visitor version missing 2.21.1: ${version}`);
  } finally {
    await context.close();
  }
}

async function run(browser, viewport, fn) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: viewport.width < 500 ? 2 : 1,
  });
  const page = await context.newPage();
  try {
    await fn(page);
  } finally {
    await context.close();
  }
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  const today = todayString();
  const daily = puzzleForDate(today);
  plan = planFor(daily.answer, today);
  console.log('daily', today, daily.category, daily.answer, JSON.stringify(plan));
  const server = await serveDist();
  const browser = await chromium.launch();
  const mobile = { width: 390, height: 844 };
  const desktop = { width: 1280, height: 800 };
  try {
    await run(browser, mobile, (page) => phraseFlow(page, '390-light'));
    await run(browser, mobile, (page) => phraseFlow(page, '390-dark', { dark: true }));
    await run(browser, desktop, (page) => phraseFlow(page, '1280', { desktop: true }));
    await run(browser, mobile, (page) => homeFlow(page, '390-light-home.png'));
    await run(browser, mobile, (page) => homeFlow(page, '390-dark-home.png', { dark: true }));
    await run(browser, desktop, (page) => homeFlow(page, '1280-home.png'));
    await run(browser, mobile, (page) => crosswordFlow(page, '390-light-crossword-howto.png'));
    await run(browser, desktop, (page) => crosswordFlow(page, '1280-crossword-howto.png'));
    await run(browser, mobile, (page) => searchFlow(page, '390-light-wordsearch-howto.png'));
    await run(browser, mobile, (page) => searchFlow(page, '390-dark-wordsearch-howto.png', { dark: true }));
    await run(browser, mobile, finishFlow);
    await visitorFlow(browser);
    console.log('proof ok', daily.answer);
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
