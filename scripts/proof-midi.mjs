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
  return [...text.matchAll(/id: '(\d+)', grid: \[([^\]]+)\]/g)].map((match) => ({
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
  if (!version.includes('2.19.0')) throw new Error(`Version footer missing 2.19.0: ${version}`);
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

async function openSize(page, which) {
  const button = which === 'mini' ? '[data-xw-play-daily]' : '[data-xw-play-midi]';
  await page.locator(button).click();
  await page.locator('[data-xw-play]').waitFor();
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
    await mobile.locator('[data-xw-play]').waitFor();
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
    await mobile.locator('[data-xw-play]').waitFor();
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
    const summary = await mobile.locator('[data-xw-summary]').innerText();
    if (!summary.startsWith('Midi crossword in ') || !summary.includes('Streak') || !summary.includes('Reveals')) {
      throw new Error(`Midi finish summary is wrong: ${summary}`);
    }
    await assertFits(mobile, '390x844 midi finish', { finish: true });
    await mobile.waitForTimeout(400);
    await shot(mobile, 'mobile-light-finish.png');
    await mobile.close();

    const resume = await openReview(browser, { width: 390, height: 844 }, { time: SATURDAY });
    await openHub(resume);
    await resume.locator('[data-xw-play-midi]').click();
    await resume.locator('[data-xw-play]').waitFor();
    for (const letter of saturdayLetters.slice(0, 4)) await typeMobile(resume, letter);
    await resume.getByRole('button', { name: 'Back to puzzles' }).click();
    await resume.locator('[data-xw-hub]').waitFor();
    const resumeLabel = await resume.locator('[data-xw-play-midi]').innerText();
    if (!/Resume/i.test(resumeLabel)) throw new Error(`Midi progress was not saved: ${resumeLabel}`);
    await resume.locator('[data-xw-play-midi]').click();
    await resume.locator('[data-xw-play]').waitFor();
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
    await dark.locator('[data-xw-play]').waitFor();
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
    await small.locator('[data-xw-play]').waitFor();
    await assertFits(small, '360x640 midi', { keys: true });
    await solveMobile(small, saturdayLetters);
    await assertFits(small, '360x640 midi finish', { finish: true });
    await small.close();

    const tall = await openReview(browser, { width: 430, height: 932 }, { time: SATURDAY });
    await openHub(tall);
    await tall.locator('[data-xw-play-midi]').click();
    await tall.locator('[data-xw-play]').waitFor();
    await assertFits(tall, '430x932 midi', { keys: true });
    await tall.close();

    const desktop = await openReview(browser, { width: 1280, height: 800 }, { time: SATURDAY });
    await openHub(desktop);
    await desktop.locator('[data-xw-play-midi]').click();
    await desktop.locator('[data-xw-play]').waitFor();
    await desktop.locator('.xw-cell.is-selected').focus();
    let cursor = firstWhite(saturdayMidi.grid);
    if ((await selectedCell(desktop)) !== `${cursor.row},${cursor.col}`) {
      throw new Error(`Desktop start cell is not ${cursor.row},${cursor.col}`);
    }
    for (let i = 0; i < 3; i++) {
      await desktop.keyboard.press('ArrowRight');
      cursor = stepArrow(saturdayMidi.grid, cursor, 'right');
    }
    if ((await selectedCell(desktop)) !== `${cursor.row},${cursor.col}`) {
      throw new Error(`Arrow right did not skip black squares, at ${await selectedCell(desktop)}`);
    }
    for (let i = 0; i < 3; i++) {
      await desktop.keyboard.press('ArrowLeft');
      cursor = stepArrow(saturdayMidi.grid, cursor, 'left');
    }
    const start = firstWhite(saturdayMidi.grid);
    if ((await selectedCell(desktop)) !== `${start.row},${start.col}`) {
      throw new Error('Arrow left did not return to the start');
    }
    cursor = start;
    for (let i = 0; i < 3; i++) {
      await desktop.keyboard.press('ArrowDown');
      cursor = stepArrow(saturdayMidi.grid, cursor, 'down');
    }
    if ((await selectedCell(desktop)) !== `${cursor.row},${cursor.col}`) {
      throw new Error(`Arrow down did not skip black squares, at ${await selectedCell(desktop)}`);
    }
    await desktop.locator('[data-xw-cell="0,0"]').click();
    await desktop.locator('[data-xw-cell="0,0"]').click();
    if ((await desktop.locator('[data-xw-dir]').getAttribute('data-xw-dir')) !== 'across') {
      throw new Error('Could not return to across');
    }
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
    await shot(desktop, 'desktop-play.png');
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
    await monday.locator('[data-xw-play]').waitFor();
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
    await plus.locator('[data-xw-play]').waitFor();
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
    if (!visitorVersion.includes('2.19.0')) throw new Error(`Visitor version missing 2.19.0: ${visitorVersion}`);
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
