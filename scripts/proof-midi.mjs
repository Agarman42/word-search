import { createServer } from 'node:http';
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';

function getDailyNumber(dateStr) {
  const epoch = new Date('2026-01-01T12:00:00').getTime();
  const d = new Date(`${dateStr}T12:00:00`).getTime();
  return Math.floor((d - epoch) / 86400000) + 1;
}

const root = new URL('..', import.meta.url).pathname;
const port = 4188;
const outDir = join(root, 'proof/midi');
const SATURDAY = '2027-01-02T17:00:00Z';
const MONDAY = '2027-01-04T17:00:00Z';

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
  return [...text.matchAll(/id: '(\d+)',(?: revision: \d+,)? grid: \[([^\]]+)\]/g)].map((match) => ({
    id: match[1],
    grid: [...match[2].matchAll(/'([^']+)'/g)].map((row) => row[1]),
  }));
}

function loadClueFile(file, clues) {
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const tab = line.indexOf('\t');
    if (tab > 0) clues.set(line.slice(0, tab), line.slice(tab + 1));
  }
}

function loadClues() {
  const clues = new Map();
  loadClueFile(join(root, 'src/lib/crossword/clues.tsv'), clues);
  loadClueFile(join(root, 'src/lib/crossword/midi-clues.tsv'), clues);
  return clues;
}

function blackCount(grid) {
  return grid.join('').split('').filter((cell) => cell === '#').length;
}

function firstWhite(grid) {
  for (let row = 0; row < grid.length; row++) {
    let col = 0;
    for (const part of grid[row].split('#')) {
      if (part.length >= 2) return { row, col };
      col += part.length + 1;
    }
  }
  return { row: 0, col: 0 };
}

function stepArrow(grid, cell, arrow) {
  const dr = arrow === 'up' ? -1 : arrow === 'down' ? 1 : 0;
  const dc = arrow === 'left' ? -1 : arrow === 'right' ? 1 : 0;
  let row = cell.row + dr;
  let col = cell.col + dc;
  const size = grid.length;
  while (row >= 0 && col >= 0 && row < size && col < size && grid[row][col] === '#') {
    row += dr;
    col += dc;
  }
  if (row < 0 || col < 0 || row >= size || col >= size) return cell;
  return { row, col };
}

function blackSkip(grid) {
  const size = grid.length;
  const arrows = [
    ['down', 1, 0],
    ['up', -1, 0],
    ['right', 0, 1],
    ['left', 0, -1],
  ];
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (grid[row][col] === '#') continue;
      for (const [arrow, dr, dc] of arrows) {
        const nextRow = row + dr;
        const nextCol = col + dc;
        if (nextRow < 0 || nextCol < 0 || nextRow >= size || nextCol >= size) continue;
        if (grid[nextRow][nextCol] !== '#') continue;
        const landed = stepArrow(grid, { row, col }, arrow);
        if (landed.row === row && landed.col === col) continue;
        return { row, col, arrow, landed };
      }
    }
  }
  throw new Error('Grid has no arrow move that skips a black square');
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

function firstAcross(grid) {
  for (const row of grid) {
    for (const part of row.split('#')) {
      if (part.length >= 2) return part;
    }
  }
  return '';
}

function midiForDate(midis, date) {
  const n = getDailyNumber(date);
  return midis[((n % midis.length) + midis.length) % midis.length];
}

function miniForDate(minis, date) {
  const n = getDailyNumber(date);
  return minis[((n % minis.length) + minis.length) % minis.length];
}

async function settle(page) {
  await page.evaluate(async () => {
    const nodes = [
      ...document.querySelectorAll('.xw-hub, .xw-play, .xw-finish, .game-complete-card, .wheel-burst-bit, .app-main'),
    ];
    const pending = [];
    for (const node of nodes) {
      for (const anim of node.getAnimations()) {
        const timing = anim.effect && anim.effect.getComputedTiming ? anim.effect.getComputedTiming() : null;
        if (timing && timing.iterations === Infinity) continue;
        if (anim.playState !== 'finished') pending.push(anim.finished);
      }
    }
    await Promise.all(pending);
  });
}

async function shot(page, name) {
  await settle(page);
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
    const grid = document.querySelector('.xw-grid');
    const gridBox = grid ? grid.getBoundingClientRect() : null;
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
      gridWidth: gridBox ? Math.round(gridBox.width) : null,
      gridHeight: gridBox ? Math.round(gridBox.height) : null,
      innerHeight: window.innerHeight,
      innerWidth: window.innerWidth,
    };
  });
}

async function reviewBarGap(page, label) {
  const gap = await page.evaluate(() => {
    const bar = document.querySelector('.plus-review-bar')?.getBoundingClientRect();
    const header = document.querySelector('.xw-top')?.getBoundingClientRect();
    if (!bar || !header) return null;
    return Math.round(header.top - bar.bottom);
  });
  if (gap == null || gap < 6) {
    throw new Error(`${label} review bar is ${gap}px from the header`);
  }
  console.log(`${label} review gap`, gap);
  return gap;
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
  if (gap.gridWidth != null && gap.gridHeight != null && Math.abs(gap.gridWidth - gap.gridHeight) > 2) {
    throw new Error(`${label} grid is not square ${JSON.stringify(gap)}`);
  }
  if (gap.gridWidth != null && gap.gridWidth < 180) {
    throw new Error(`${label} grid is too small ${JSON.stringify(gap)}`);
  }
}

async function openReview(browser, viewport, { time, plus = false } = {}) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: viewport.width < 500 ? 2 : 1,
    timezoneId: 'America/New_York',
  });
  if (plus) {
    await context.addInitScript(() => {
      localStorage.setItem(
        'wordseek-plus-entitlement-v1',
        JSON.stringify({
          plus: true,
          source: 'test',
          purchasedAt: Date.now(),
          receiptId: 'test_midi_proof',
          verifiedAt: Date.now(),
          token: null,
          expiresAt: null,
        }),
      );
    });
  }
  const page = await context.newPage();
  if (time) await page.clock.install({ time: new Date(time) });
  await page.goto(`http://127.0.0.1:${port}/word-search/?plus=1`, { waitUntil: 'networkidle' });
  if (time) await page.clock.resume();
  await page.locator('[data-game-switcher]').waitFor();
  await page.waitForFunction(() => document.fonts.ready.then(() => true));
  const version = await page.locator('.version-footer').innerText();
  if (!version.includes('2.20.0')) throw new Error(`Version footer missing 2.20.0: ${version}`);
  return page;
}

async function openHub(page) {
  await page.locator('[data-games-crossword]').click();
  await page.locator('[data-xw-hub]').waitFor();
  await page.locator('[data-xw-sizes]').waitFor();
}

async function typeMobile(page, letter) {
  const before = await filledCount(page);
  await page.locator(`[data-xw-key="${letter}"]`).click();
  await page.waitForFunction((count) => {
    const filled = [...document.querySelectorAll('.xw-letter')].filter((node) => node.textContent.trim()).length;
    return filled > count || document.querySelector('[data-xw-done="1"]');
  }, before);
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

async function advanceTimer(page) {
  await page.clock.runFor(1200);
  await page.waitForFunction(() => {
    const node = document.querySelector('.xw-timer');
    return Boolean(node && node.textContent && node.textContent.trim() !== '0:00');
  }, { timeout: 4000 });
}

async function selectedCell(page) {
  return page.locator('.xw-cell.is-selected').getAttribute('data-xw-cell');
}

async function expectCell(page, row, col, label) {
  const wanted = `${row},${col}`;
  try {
    await page.waitForFunction((cell) => {
      const node = document.querySelector('.xw-cell.is-selected');
      return node?.getAttribute('data-xw-cell') === cell;
    }, wanted, { timeout: 2000 });
  } catch {
    throw new Error(`${label}, at ${await selectedCell(page)}, wanted ${wanted}`);
  }
}

async function selectAcross(page, row, col) {
  const key = `${row},${col}`;
  const cell = page.locator(`[data-xw-cell="${key}"]`);
  await cell.click();
  if ((await page.locator('[data-xw-dir]').getAttribute('data-xw-dir')) !== 'across') {
    await cell.click();
  }
  if ((await page.locator('[data-xw-dir]').getAttribute('data-xw-dir')) !== 'across') {
    throw new Error(`Could not return to across at ${key}`);
  }
  if ((await selectedCell(page)) !== key) {
    throw new Error(`Selection is ${await selectedCell(page)}, wanted ${key}`);
  }
}

async function boardState(page) {
  return page.evaluate(() => ({
    letters: [...document.querySelectorAll('.xw-letter')].map((node) => node.textContent.trim()).join(''),
    marks: document.querySelectorAll('.xw-cell.is-check').length,
    revealed: document.querySelectorAll('.xw-cell.is-revealed').length,
    reveals: (document.querySelector('[data-xw-reveals]')?.textContent ?? '').trim(),
    timer: (document.querySelector('.xw-timer')?.textContent ?? '').trim(),
  }));
}

function wrongLetter(grid) {
  const first = firstAcross(grid)[0] || 'A';
  return first === 'Q' ? 'Z' : 'Q';
}

async function markAndReveal(page, letter) {
  await typeMobile(page, letter);
  await page.locator('[data-xw-check]').click();
  await page.waitForFunction(() => document.querySelectorAll('.xw-cell.is-check').length > 0);
  await page.locator('[data-xw-reveal]').click();
  await page.locator('[data-xw-reveal-letter]').click();
  await page.waitForFunction(() => document.querySelectorAll('.xw-cell.is-revealed').length > 0);
  await advanceTimer(page);
}

async function waitForPlay(page) {
  await page.locator('[data-xw-play]').waitFor();
  const card = page.locator('[data-howto="crossword"]');
  if (await card.isVisible().catch(() => false)) {
    await card.getByRole('button', { name: 'Got it' }).click();
    await card.waitFor({ state: 'detached' });
  }
}

async function openSize(page, which) {
  const button = which === 'mini' ? '[data-xw-play-daily]' : '[data-xw-play-midi]';
  await page.locator(button).click();
  await waitForPlay(page);
}

async function backToHub(page) {
  await page.getByRole('button', { name: 'Back to puzzles' }).click();
  await page.locator('[data-xw-hub]').waitFor();
}

function expectSameProgress(label, before, after) {
  if (after.letters !== before.letters) throw new Error(`${label} letters changed: ${before.letters} -> ${after.letters}`);
  if (after.marks !== before.marks) throw new Error(`${label} marks changed: ${before.marks} -> ${after.marks}`);
  if (after.revealed !== before.revealed) throw new Error(`${label} reveals changed: ${before.revealed} -> ${after.revealed}`);
  if (after.reveals !== before.reveals) throw new Error(`${label} reveal chip changed: ${before.reveals} -> ${after.reveals}`);
  if (!after.timer || after.timer === '0:00') throw new Error(`${label} timer was cleared: ${after.timer}`);
}

async function proveSwitch(page, first, second, firstGrid, secondGrid) {
  await openHub(page);
  await openSize(page, first);
  await markAndReveal(page, wrongLetter(firstGrid));
  const firstSnap = await boardState(page);
  await backToHub(page);
  await openSize(page, second);
  await markAndReveal(page, wrongLetter(secondGrid));
  const secondSnap = await boardState(page);
  if (firstSnap.letters === secondSnap.letters) throw new Error('The two puzzles stored the same letters');
  await backToHub(page);
  const miniLabel = await page.locator('[data-xw-play-daily]').innerText();
  const midiLabel = await page.locator('[data-xw-play-midi]').innerText();
  if (!/Resume/i.test(miniLabel) || !/Resume/i.test(midiLabel)) {
    throw new Error(`Both sizes should stay in progress: ${miniLabel} / ${midiLabel}`);
  }
  await openSize(page, first);
  expectSameProgress(`${first} after ${second}`, firstSnap, await boardState(page));
  await backToHub(page);
  await openSize(page, second);
  expectSameProgress(`${second} kept`, secondSnap, await boardState(page));
  await page.close();
}

async function main() {
  if (!existsSync(join(root, 'dist/index.html'))) throw new Error('Build dist first');
  mkdirSync(outDir, { recursive: true });
  for (const name of readdirSync(outDir)) {
    if (name.endsWith('.png')) unlinkSync(join(outDir, name));
  }
  const puzzles = loadPuzzles();
  const minis = puzzles.filter((puzzle) => puzzle.grid.length === 5);
  const midis = puzzles.filter((puzzle) => puzzle.grid.length === 7);
  if (midis.length !== 24) throw new Error(`Expected 24 midis, saw ${midis.length}`);
  const clues = loadClues();
  const saturdayMidi = midiForDate(midis, '2027-01-02');
  const mondayMini = miniForDate(minis, '2027-01-04');
  const saturdayMini = miniForDate(minis, '2027-01-02');
  const saturdayLetters = acrossLetters(saturdayMidi.grid);
  const saturdayClue = clues.get(firstAcross(saturdayMidi.grid));
  console.log('saturday midi', saturdayMidi.id, 'letters', saturdayLetters.length, 'clue', saturdayClue);
  console.log('saturday mini', saturdayMini.id, 'monday mini', mondayMini.id);

  const server = await serveDist();
  const browser = await chromium.launch();
  try {
    const mobile = await openReview(browser, { width: 390, height: 844 }, { time: SATURDAY });
    await openHub(mobile);
    const chooser = await mobile.locator('[data-xw-sizes]').innerText();
    const chooserFold = chooser.toLowerCase();
    if (!chooserFold.includes('mini') || !chooserFold.includes('midi') || !chooser.includes('5 by 5') || !chooser.includes('7 by 7')) {
      throw new Error(`Size chooser is unclear: ${chooser}`);
    }
    if ((await mobile.locator('[data-xw-midi-locked]').getAttribute('data-xw-midi-locked')) !== '0') {
      throw new Error('Saturday midi is locked for a free player');
    }
    await shot(mobile, 'mobile-light-chooser.png');
    await mobile.locator('[data-xw-play-daily]').click();
    await waitForPlay(mobile);
    if ((await mobile.locator('[data-xw-size]').getAttribute('data-xw-size')) !== '5') {
      throw new Error('Saturday daily is not a 5x5');
    }
    if ((await mobile.locator('[data-xw-clue]').innerText()).includes(saturdayClue) && saturdayMini.id === saturdayMidi.id) {
      throw new Error('Saturday daily reused the midi clue');
    }
    const miniClue = clues.get(firstAcross(saturdayMini.grid));
    const shownMini = await mobile.locator('[data-xw-clue]').innerText();
    if (!shownMini.includes(miniClue)) throw new Error(`Saturday 5x5 clue mismatch: ${shownMini} vs ${miniClue}`);
    await mobile.getByRole('button', { name: 'Back to puzzles' }).click();
    await mobile.locator('[data-xw-hub]').waitFor();

    await mobile.locator('[data-xw-play-midi]').click();
    await waitForPlay(mobile);
    if ((await mobile.locator('[data-xw-size]').getAttribute('data-xw-size')) !== '7') throw new Error('Free Saturday midi is not 7x7');
    if ((await mobile.locator('[data-xw-date]').getAttribute('data-xw-date')) !== '2027-01-02') {
      throw new Error('Free midi is not tied to Saturday');
    }
    const shownMidi = await mobile.locator('[data-xw-clue]').innerText();
    if (!shownMidi.includes(saturdayClue)) throw new Error(`Saturday midi clue mismatch: ${shownMidi} vs ${saturdayClue}`);
    const blacks = await mobile.locator('.xw-cell.is-black').count();
    const expectedBlacks = blackCount(saturdayMidi.grid);
    if (blacks !== expectedBlacks) throw new Error(`Expected ${expectedBlacks} black squares, saw ${blacks}`);
    await assertFits(mobile, '390x844 midi', { keys: true });
    await solveMobile(mobile, saturdayLetters, { pauseAt: 12 });
    await advanceTimer(mobile);
    await assertFits(mobile, '390x844 midi mid', { keys: true });
    await shot(mobile, 'mobile-light-mid.png');
    await solveMobile(mobile, saturdayLetters.slice(12));
    if ((await mobile.locator('[data-xw-summary]').count()) !== 0) {
      throw new Error('Midi finish screen still repeats a summary line');
    }
    const time = await mobile.locator('.complete-hero-value').innerText();
    const pills = (await mobile.locator('.complete-stat-pill').allInnerTexts()).join(' ');
    if (!/\d/.test(time) || !pills.includes('Streak') || !pills.includes('Reveals')) {
      throw new Error(`Midi finish stats missing time, streak, or reveals: ${time} ${pills}`);
    }
    await assertFits(mobile, '390x844 midi finish', { finish: true });
    await mobile.waitForTimeout(400);
    await shot(mobile, 'mobile-light-finish.png');
    await mobile.close();

    const resume = await openReview(browser, { width: 390, height: 844 }, { time: SATURDAY });
    await openHub(resume);
    await resume.locator('[data-xw-play-midi]').click();
    await waitForPlay(resume);
    for (const letter of saturdayLetters.slice(0, 4)) await typeMobile(resume, letter);
    await resume.getByRole('button', { name: 'Back to puzzles' }).click();
    await resume.locator('[data-xw-hub]').waitFor();
    const resumeLabel = await resume.locator('[data-xw-play-midi]').innerText();
    if (!/Resume/i.test(resumeLabel)) throw new Error(`Midi progress was not saved: ${resumeLabel}`);
    await resume.locator('[data-xw-play-midi]').click();
    await waitForPlay(resume);
    const kept = await filledCount(resume);
    if (kept < 4) throw new Error(`Resume dropped letters: ${kept}`);
    const stored = await resume.evaluate(() => localStorage.getItem('wordseek-crossword-v1') ?? '');
    if (!stored.includes('midi:2027-01-02')) throw new Error('Saved progress is not under the midi key');
    if (!stored.includes('"stats"') || !stored.includes('"midiStats"')) throw new Error('Stats buckets missing');
    await resume.close();

    const miniFirst = await openReview(browser, { width: 390, height: 844 }, { time: SATURDAY });
    await proveSwitch(miniFirst, 'mini', 'midi', saturdayMini.grid, saturdayMidi.grid);
    const midiFirst = await openReview(browser, { width: 390, height: 844 }, { time: SATURDAY });
    await proveSwitch(midiFirst, 'midi', 'mini', saturdayMidi.grid, saturdayMini.grid);
    console.log('switch proof kept both puzzles');

    const dark = await openReview(browser, { width: 390, height: 844 }, { time: SATURDAY });
    await dark.getByRole('button', { name: 'Switch to dark background' }).click();
    await dark.waitForFunction(() => document.documentElement.classList.contains('theme-dark'));
    await openHub(dark);
    await shot(dark, 'mobile-dark-chooser.png');
    await dark.locator('[data-xw-play-midi]').click();
    await waitForPlay(dark);
    await solveMobile(dark, saturdayLetters, { pauseAt: 10 });
    await advanceTimer(dark);
    await assertFits(dark, '390x844 dark midi', { keys: true });
    await shot(dark, 'mobile-dark-mid.png');
    const darkBlack = await dark.evaluate(() => getComputedStyle(document.querySelector('.xw-cell.is-black')).backgroundColor);
    console.log('dark black', darkBlack);
    await solveMobile(dark, saturdayLetters.slice(10));
    await dark.locator('[data-xw-done="1"]').waitFor({ timeout: 4000 });
    await assertFits(dark, '390x844 dark midi finish', { finish: true });
    await shot(dark, 'mobile-dark-finish.png');
    await dark.close();

    const small = await openReview(browser, { width: 360, height: 640 }, { time: SATURDAY });
    await openHub(small);
    await small.locator('[data-xw-play-midi]').click();
    await waitForPlay(small);
    await assertFits(small, '360x640 midi', { keys: true });
    await solveMobile(small, saturdayLetters);
    await assertFits(small, '360x640 midi finish', { finish: true });
    await small.close();

    const tall = await openReview(browser, { width: 430, height: 932 }, { time: SATURDAY });
    await openHub(tall);
    await tall.locator('[data-xw-play-midi]').click();
    await waitForPlay(tall);
    await assertFits(tall, '430x932 midi', { keys: true });
    await tall.close();

    const desktop = await openReview(browser, { width: 1280, height: 800 }, { time: SATURDAY });
    await openHub(desktop);
    await desktop.locator('[data-xw-play-midi]').click();
    await waitForPlay(desktop);
    await desktop.locator('.xw-cell.is-selected').focus();
    let cursor = firstWhite(saturdayMidi.grid);
    await expectCell(desktop, cursor.row, cursor.col, 'Desktop start cell is wrong');
    for (let i = 0; i < 3; i++) {
      await desktop.locator('.xw-cell.is-selected').focus();
      await desktop.keyboard.press('ArrowRight');
      cursor = stepArrow(saturdayMidi.grid, cursor, 'right');
    }
    await expectCell(desktop, cursor.row, cursor.col, 'Arrow right missed');
    const start = firstWhite(saturdayMidi.grid);
    for (let i = 0; i < 3; i++) {
      await desktop.locator('.xw-cell.is-selected').focus();
      await desktop.keyboard.press('ArrowLeft');
      cursor = stepArrow(saturdayMidi.grid, cursor, 'left');
    }
    await expectCell(desktop, start.row, start.col, 'Arrow left did not return to the start');
    const skip = blackSkip(saturdayMidi.grid);
    console.log('black skip', `${skip.row},${skip.col}`, skip.arrow, `${skip.landed.row},${skip.landed.col}`);
    await desktop.locator(`[data-xw-cell="${skip.row},${skip.col}"]`).click();
    await desktop.locator('.xw-cell.is-selected').focus();
    const arrowKey = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' }[skip.arrow];
    await desktop.keyboard.press(arrowKey);
    await expectCell(desktop, skip.landed.row, skip.landed.col, `Arrow ${skip.arrow} did not skip a black square`);
    await selectAcross(desktop, start.row, start.col);
    await desktop.locator('.xw-cell.is-selected').focus();
    for (const letter of saturdayLetters.slice(0, 8)) {
      const before = await filledCount(desktop);
      await desktop.keyboard.press(`Key${letter}`);
      await desktop.waitForFunction((count) => {
        const filled = [...document.querySelectorAll('.xw-letter')].filter((node) => node.textContent.trim()).length;
        return filled > count || document.querySelector('[data-xw-done="1"]');
      }, before);
    }
    await advanceTimer(desktop);
    await assertFits(desktop, '1280x800 midi');
    await reviewBarGap(desktop, 'desktop light');
    await shot(desktop, 'desktop-play.png');
    const desktopDark = await openReview(browser, { width: 1280, height: 800 }, { time: SATURDAY });
    await desktopDark.getByRole('button', { name: 'Switch to dark background' }).click();
    await desktopDark.waitForFunction(() => document.documentElement.classList.contains('theme-dark'));
    await openHub(desktopDark);
    await desktopDark.locator('[data-xw-play-midi]').click();
    await waitForPlay(desktopDark);
    await reviewBarGap(desktopDark, 'desktop dark');
    await shot(desktopDark, 'desktop-dark-play.png');
    await desktopDark.close();
    for (const letter of saturdayLetters.slice(8)) {
      const before = await filledCount(desktop);
      await desktop.keyboard.press(`Key${letter}`);
      await desktop.waitForFunction((count) => {
        const filled = [...document.querySelectorAll('.xw-letter')].filter((node) => node.textContent.trim()).length;
        return filled > count || document.querySelector('[data-xw-done="1"]');
      }, before);
    }
    await desktop.locator('[data-xw-done="1"]').waitFor({ timeout: 4000 });
    await assertFits(desktop, '1280x800 midi finish', { finish: true });
    await desktop.close();

    const monday = await openReview(browser, { width: 390, height: 844 }, { time: MONDAY });
    await openHub(monday);
    if ((await monday.locator('[data-xw-midi-locked]').getAttribute('data-xw-midi-locked')) !== '1') {
      throw new Error('Weekday midi is free');
    }
    const mondayMidi = await monday.locator('[data-xw-play-midi]').innerText();
    if (!/Plus/i.test(mondayMidi)) throw new Error(`Weekday midi button is not locked: ${mondayMidi}`);
    await monday.locator('[data-xw-play-daily]').click();
    await waitForPlay(monday);
    if ((await monday.locator('[data-xw-size]').getAttribute('data-xw-size')) !== '5') throw new Error('Weekday daily is not 5x5');
    const mondayClue = clues.get(firstAcross(mondayMini.grid));
    const shownMonday = await monday.locator('[data-xw-clue]').innerText();
    if (!shownMonday.includes(mondayClue)) throw new Error(`Monday 5x5 clue mismatch: ${shownMonday} vs ${mondayClue}`);
    await monday.getByRole('button', { name: 'Back to puzzles' }).click();
    await monday.locator('[data-xw-play-midi]').click();
    await monday.locator('.plus-screen').waitFor();
    if (await monday.locator('[data-xw-archive]').count()) throw new Error('Locked midi opened the archive');
    await monday.getByRole('button', { name: 'Back' }).click();
    await monday.locator('[data-xw-hub]').waitFor();
    await monday.locator('[data-xw-archive-open]').click();
    await monday.locator('.plus-screen').waitFor();
    if (await monday.locator('[data-xw-midi]').count()) throw new Error('Free archive lists other midis');
    await monday.close();

    const plus = await openReview(browser, { width: 390, height: 844 }, { time: MONDAY, plus: true });
    await openHub(plus);
    if ((await plus.locator('[data-xw-midi-locked]').getAttribute('data-xw-midi-locked')) !== '0') {
      throw new Error('Plus midi stays locked');
    }
    const browse = await plus.locator('[data-xw-play-midi]').innerText();
    if (!/Browse/i.test(browse)) throw new Error(`Plus weekday midi is not Browse: ${browse}`);
    await plus.locator('[data-xw-play-midi]').click();
    await plus.locator('[data-xw-archive]').waitFor();
    const midiRows = await plus.locator('[data-xw-midi]').count();
    const classicRows = await plus.locator('[data-xw-classic]').count();
    if (midiRows !== 24) throw new Error(`Plus archive midi count ${midiRows}`);
    if (classicRows < 1) throw new Error('Plus archive hides classic 4x4 puzzles');
    const other = midis.find((puzzle) => puzzle.id !== saturdayMidi.id);
    await plus.locator(`[data-xw-midi="${other.id}"]`).click();
    await waitForPlay(plus);
    if ((await plus.locator('[data-xw-size]').getAttribute('data-xw-size')) !== '7') throw new Error('Archive midi is not 7x7');
    if ((await plus.locator('[data-xw-date]').getAttribute('data-xw-date')) !== other.id) {
      throw new Error('Archive midi is not keyed by puzzle id');
    }
    await plus.close();

    const visitor = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    await visitor.goto(`http://127.0.0.1:${port}/word-search/`, { waitUntil: 'networkidle' });
    await visitor.waitForFunction(() => document.fonts.ready.then(() => true));
    const leaked = await visitor.evaluate(() => {
      const text = document.body.innerText;
      return {
        switcher: Boolean(document.querySelector('[data-game-switcher]')),
        crossword: Boolean(document.querySelector('[data-xw-play], [data-xw-hub], [data-games-crossword]')),
        phrase: text.includes('Phrase Flip'),
        wheel: text.includes('Letter Wheel'),
        mini: text.includes('Mini Crossword'),
        midi: text.includes('Midi'),
      };
    });
    if (leaked.switcher || leaked.crossword || leaked.phrase || leaked.wheel || leaked.mini || leaked.midi) {
      throw new Error(`Normal visitor can see a gated game: ${JSON.stringify(leaked)}`);
    }
    const visitorVersion = await visitor.locator('.version-footer').innerText();
    if (!visitorVersion.includes('2.20.0')) throw new Error(`Visitor version missing 2.20.0: ${visitorVersion}`);
    await visitor.close();
    console.log('midi proof ok');
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
