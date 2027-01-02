import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';
import { FREE_REVEAL_COUNT, difficultyForDate, freeRevealLetters } from '../src/lib/phrase/difficulty.ts';
import { isVowel } from '../src/lib/phrase/model.ts';
import { puzzleForDate } from '../src/lib/phrase/select.ts';

function todayString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const root = new URL('..', import.meta.url).pathname;
const port = 4188;
const outDir = join(root, 'proof/phrase-board');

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
  const letters = answer.replace(/[^A-Z]/g, '').split('');
  const unique = [...new Set(letters)];
  const vowels = unique.filter((letter) => isVowel(letter) && !free.has(letter));
  const consonants = unique.filter((letter) => !isVowel(letter) && !free.has(letter));
  const miss = 'ZXQJVKWYBFM'.split('').find((letter) => !unique.includes(letter));
  if (!vowels.length || !consonants.length || !miss) throw new Error(`Unusable daily: ${answer}`);
  const vowel = vowels[0];
  const completes = (extra) => letters.every((letter) => free.has(letter) || letter === vowel || letter === extra);
  let hit = consonants.find((letter) => !completes(letter)) ?? null;
  if (hit && completes(hit)) hit = null;
  const used = new Set([...free, vowel, ...(hit ? [hit] : [])]);
  const rest = letters.filter((letter) => !used.has(letter));
  if (!rest.length) throw new Error(`Call plan solved ${answer} before Solve`);
  return { vowel, hit, miss, rest, answer };
}

async function shot(page, name) {
  await page.waitForTimeout(520);
  mkdirSync(outDir, { recursive: true });
  const file = join(outDir, name);
  await page.screenshot({ path: file });
  console.log(file);
}

async function measure(page) {
  return page.evaluate(() => {
    const boxOverflow = (node) => (node ? node.scrollHeight - node.clientHeight : -1);
    const key = document.querySelector('[data-pf-key="Q"]');
    const keyBox = key ? key.getBoundingClientRect() : null;
    const keysHidden = !key || getComputedStyle(key).display === 'none' || key.getClientRects().length === 0;
    const overlay = document.querySelector('.game-complete-overlay');
    const card = document.querySelector('.pf-finish .game-complete-card');
    const cardBox = card ? card.getBoundingClientRect() : null;
    return {
      app: boxOverflow(document.querySelector('.app')),
      main: boxOverflow(document.querySelector('.app-main')),
      play: boxOverflow(document.querySelector('.pf-play')),
      doc: document.documentElement.scrollHeight - document.documentElement.clientHeight,
      docX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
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

async function assertDesktopLayout(page, label) {
  await page.waitForTimeout(450);
  const box = await page.evaluate(() => {
    const rect = (selector) => {
      const node = document.querySelector(selector);
      if (!node) return null;
      const r = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      return {
        x: Math.round(r.x),
        y: Math.round(r.y),
        w: Math.round(r.width),
        h: Math.round(r.height),
        hidden: style.display === 'none' || r.width < 1 || r.height < 1,
      };
    };
    return {
      tile: rect('.pf-tile'),
      brand: rect('.pf-brand'),
      nav: rect('.bottom-nav'),
      boardCard: rect('.pf-board-card'),
      sideCard: rect('.pf-side-card'),
      category: rect('.pf-category'),
      board: rect('.pf-board'),
    };
  });
  console.log(`${label} layout`, JSON.stringify(box));
  if (!box.tile || box.tile.w < 44 || box.tile.w > 57 || box.tile.h < 44 || box.tile.h > 57) {
    throw new Error(`${label} tiles are ${box.tile?.w ?? 'missing'} by ${box.tile?.h ?? 'missing'}px`);
  }
  if (!box.brand || box.brand.hidden) throw new Error(`${label} WordSeek header is hidden`);
  if (box.nav && !box.nav.hidden) throw new Error(`${label} nav stays up during play`);
  if (!box.boardCard || !box.sideCard) throw new Error(`${label} cards are missing`);
  if (Math.abs(box.boardCard.y - box.sideCard.y) > 1) throw new Error(`${label} card tops do not align`);
  const boardBottom = box.boardCard.y + box.boardCard.h;
  const sideBottom = box.sideCard.y + box.sideCard.h;
  if (Math.abs(boardBottom - sideBottom) > 1) throw new Error(`${label} card bottoms do not align`);
  if (!box.category || !box.board || box.category.y + box.category.h > box.board.y + 2) {
    throw new Error(`${label} category is not above the board`);
  }
}

async function assertFits(page, label, { keys = false, finish = false, desktop = false } = {}) {
  const gap = await measure(page);
  console.log(`${label} overflow`, JSON.stringify(gap));
  if (gap.app > 2 || gap.main > 2 || gap.play > 2 || gap.doc > 2 || gap.docX > 2) {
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
  if (desktop && gap.keysHidden) {
    throw new Error(`${label} desktop keyboard is hidden ${JSON.stringify(gap)}`);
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
  if (!version.includes('2.23.0')) throw new Error(`Version footer missing 2.23.0: ${version}`);
  if ((await page.locator('body').innerText()).includes('Letter Wheel')) {
    throw new Error('Letter Wheel is still on the switcher');
  }
  if (!(await page.locator('.bottom-nav').isVisible())) throw new Error('Hub nav is hidden');
  return page;
}

async function openDaily(page) {
  await page.locator('[data-games-phrase]').click();
  await page.locator('[data-pf-hub]').waitFor();
  await page.locator('[data-pf-play-daily]').click();
  await page.locator('[data-pf-play]').waitFor();
  const card = page.locator('[data-howto="phrase"]');
  if (await card.isVisible().catch(() => false)) {
    await card.getByRole('button', { name: 'Got it' }).click();
    await card.waitFor({ state: 'detached' });
    await page.waitForFunction(() => document.activeElement?.matches('[data-howto-open]') === true);
  }
  await page.waitForFunction(() => document.fonts.ready.then(() => true));
  const difficulty = await page.locator('[data-pf-difficulty]').getAttribute('data-pf-difficulty');
  if (!difficulty) throw new Error('Play screen is missing a difficulty label');
}

async function callOnScreen(page, letter) {
  const before = await page.locator('[data-pf-status]').innerText();
  await page.locator(`[data-pf-key="${letter}"]`).click();
  await page.waitForFunction((prev) => (document.querySelector('[data-pf-status]')?.textContent ?? '') !== prev, before);
}

async function typeGuess(page, letter) {
  const before = await page.locator('[data-pf-tile="guess"]').count();
  await page.locator(`[data-pf-key="${letter}"]`).click();
  await page.waitForFunction((count) => document.querySelectorAll('[data-pf-tile="guess"]').length > count, before);
}

async function solveOnScreen(page, plan) {
  await callOnScreen(page, plan.miss);
  await callOnScreen(page, plan.vowel);
  if (plan.hit) await callOnScreen(page, plan.hit);
  const status = await page.locator('[data-pf-status]').innerText();
  const hits = await page.locator('[data-pf-tile]').evaluateAll((nodes) => nodes.filter((node) => /^[A-Z]$/.test(node.getAttribute('data-pf-tile') ?? '')).length);
  const misses = await page.locator('.pf-key.is-miss').count();
  if (!hits || !misses) throw new Error(`Mid-solve missing hits or misses: ${status}`);
  await page.locator('[data-pf-solve]').click();
  for (const letter of plan.rest) await typeGuess(page, letter);
  await page.locator('[data-pf-check]').click();
  await page.locator('[data-pf-done="1"]').waitFor({ timeout: 4000 });
  await page.locator('[data-pf-complete]').waitFor();
  await expectFinish(page);
}

async function expectFinish(page) {
  const dialog = await page.locator('[data-pf-complete]').innerText();
  if (!dialog.includes('Puzzle complete') || !dialog.includes('Streak')) {
    throw new Error(`Finish card missing result copy: ${dialog}`);
  }
  const score = await page.locator('[data-pf-final-score]').innerText();
  if (!score) throw new Error('Finish card missing score');
  if (await page.locator('[data-pf-summary]').count()) throw new Error('Repeated stats line is still on the finish card');
  const burst = await page.locator('.wheel-burst-bit').count();
  if (burst !== 16) throw new Error(`Expected a 16-piece burst, saw ${burst}`);
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  const today = todayString();
  const daily = puzzleForDate(today);
  const plan = planFor(daily.answer, today);
  console.log('daily', daily.category, daily.answer, JSON.stringify(plan));
  const server = await serveDist();
  const browser = await chromium.launch();
  try {
    const mobile = await reviewPage(browser, { width: 390, height: 844 });
    await shot(mobile, 'mobile-light-switcher.png');
    await mobile.getByRole('button', { name: 'Switch to dark background' }).click();
    await mobile.waitForFunction(() => document.documentElement.classList.contains('theme-dark'));
    await shot(mobile, 'mobile-dark-switcher.png');
    await mobile.getByRole('button', { name: 'Switch to light background' }).click();
    await mobile.waitForFunction(() => !document.documentElement.classList.contains('theme-dark'));
    await openDaily(mobile);
    await assertFits(mobile, '390x844 play', { keys: true });
    await callOnScreen(mobile, plan.miss);
    await callOnScreen(mobile, plan.vowel);
    if (plan.hit) await callOnScreen(mobile, plan.hit);
    await shot(mobile, 'mobile-light-midsolve.png');
    await mobile.locator('[data-pf-solve]').click();
    for (const letter of plan.rest) await typeGuess(mobile, letter);
    await mobile.locator('[data-pf-check]').click();
    await mobile.locator('[data-pf-done="1"]').waitFor({ timeout: 4000 });
    await expectFinish(mobile);
    await assertFits(mobile, '390x844 finish', { finish: true });
    await shot(mobile, 'mobile-light-finish.png');
    await mobile.locator('[data-pf-complete]').getByRole('button', { name: 'Home' }).click();
    await mobile.locator('[data-game-switcher]').waitFor();
    await mobile.getByRole('button', { name: 'Switch to dark background' }).click();
    await openDaily(mobile);
    await callOnScreen(mobile, plan.miss);
    await callOnScreen(mobile, plan.vowel);
    if (plan.hit) await callOnScreen(mobile, plan.hit);
    await shot(mobile, 'mobile-dark-midsolve.png');
    await mobile.locator('[data-pf-solve]').click();
    for (const letter of plan.rest) await typeGuess(mobile, letter);
    await mobile.locator('[data-pf-check]').click();
    await mobile.locator('[data-pf-done="1"]').waitFor({ timeout: 4000 });
    await assertFits(mobile, '390x844 dark finish', { finish: true });
    await shot(mobile, 'mobile-dark-finish.png');
    await mobile.close();

    const small = await reviewPage(browser, { width: 360, height: 640 });
    await openDaily(small);
    await assertFits(small, '360x640 play', { keys: true });
    await solveOnScreen(small, plan);
    await assertFits(small, '360x640 finish', { finish: true });
    await small.close();

    const desktop = await reviewPage(browser, { width: 1280, height: 800 });
    await openDaily(desktop);
    await assertFits(desktop, '1280x800 play', { keys: true, desktop: true });
    for (const letter of [plan.miss, plan.vowel, ...(plan.hit ? [plan.hit] : [])]) {
      const before = await desktop.locator('[data-pf-status]').innerText();
      await desktop.locator('[data-pf-play]').focus();
      await desktop.keyboard.press(letter);
      await desktop.waitForFunction((prev) => (document.querySelector('[data-pf-status]')?.textContent ?? '') !== prev, before);
    }
    await assertDesktopLayout(desktop, '1280x800');
    await shot(desktop, 'desktop-play.png');
    await desktop.locator('[data-pf-solve]').click();
    for (const letter of plan.rest) {
      const before = await desktop.locator('[data-pf-tile="guess"]').count();
      await desktop.locator('[data-pf-play]').focus();
      await desktop.keyboard.press(letter);
      await desktop.waitForFunction((count) => document.querySelectorAll('[data-pf-tile="guess"]').length > count, before);
    }
    await desktop.keyboard.press('Enter');
    await desktop.locator('[data-pf-done="1"]').waitFor({ timeout: 4000 });
    await assertFits(desktop, '1280x800 finish', { finish: true });
    await desktop.close();

    const wide = await reviewPage(browser, { width: 1440, height: 900 });
    await openDaily(wide);
    await assertFits(wide, '1440x900 play', { keys: true, desktop: true });
    for (const letter of [plan.miss, plan.vowel, ...(plan.hit ? [plan.hit] : [])]) {
      const before = await wide.locator('[data-pf-status]').innerText();
      await wide.locator('[data-pf-play]').focus();
      await wide.keyboard.press(letter);
      await wide.waitForFunction((prev) => (document.querySelector('[data-pf-status]')?.textContent ?? '') !== prev, before);
    }
    await assertDesktopLayout(wide, '1440x900');
    await shot(wide, 'desktop-play-1440.png');
    await wide.close();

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
    if (Object.values(leaked).some(Boolean)) {
      throw new Error(`Normal visitor can see a gated game: ${JSON.stringify(leaked)}`);
    }
    const visitorVersion = await visitor.locator('.version-footer').innerText();
    if (!visitorVersion.includes('2.23.0')) throw new Error(`Visitor version missing 2.23.0: ${visitorVersion}`);
    await shot(visitor, 'normal-visitor.png');
    await visitor.close();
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
