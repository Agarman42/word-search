import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';

const root = new URL('..', import.meta.url).pathname;
const port = 4190;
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

function runs(grid, dir) {
  const found = [];
  const size = grid.length;
  if (dir === 'across') {
    for (let row = 0; row < size; row += 1) {
      let cells = [];
      for (let col = 0; col < size; col += 1) {
        if (grid[row][col] === '#') {
          if (cells.length >= 3) found.push(cells);
          cells = [];
        } else {
          cells.push({ row, col });
        }
      }
      if (cells.length >= 3) found.push(cells);
    }
  } else {
    for (let col = 0; col < size; col += 1) {
      let cells = [];
      for (let row = 0; row < size; row += 1) {
        if (grid[row][col] === '#') {
          if (cells.length >= 3) found.push(cells);
          cells = [];
        } else {
          cells.push({ row, col });
        }
      }
      if (cells.length >= 3) found.push(cells);
    }
  }
  found.sort((a, b) => b.length - a.length);
  return found[0];
}

async function waitForPlay(page) {
  await page.locator('[data-xw-play]').waitFor();
  const card = page.locator('[data-howto="crossword"]');
  if (await card.isVisible().catch(() => false)) {
    await card.getByRole('button', { name: 'Got it' }).click();
    await card.waitFor({ state: 'detached' });
  }
}

async function readGrid(page) {
  const rows = await page.evaluate(() => {
    const size = Number(document.querySelector('[data-xw-size]')?.getAttribute('data-xw-size'));
    const grid = Array.from({ length: size }, () => Array(size).fill('#'));
    for (const cell of document.querySelectorAll('[data-xw-cell]')) {
      const [row, col] = cell.getAttribute('data-xw-cell').split(',').map(Number);
      grid[row][col] = '.';
    }
    return grid.map((row) => row.join(''));
  });
  return rows.map((row) => row.split(''));
}

async function selectDir(page, row, col, dir) {
  const cell = page.locator(`[data-xw-cell="${row},${col}"]`);
  await cell.click();
  if ((await page.locator('[data-xw-dir]').getAttribute('data-xw-dir')) !== dir) await cell.click();
  await page.waitForFunction(
    ({ row, col, dir }) => {
      const selected = document.querySelector('.xw-cell.is-selected')?.getAttribute('data-xw-cell');
      const play = document.querySelector('[data-xw-play]');
      return selected === `${row},${col}` && play?.getAttribute('data-xw-dir') === dir;
    },
    { row, col, dir },
  );
  return page.locator('[data-xw-entry]').getAttribute('data-xw-entry');
}

async function typeOne(page, letter, how) {
  if (how === 'screen') {
    await page.locator(`[data-xw-key="${letter}"]`).click();
    return;
  }
  await page.locator('.xw-cell.is-selected').focus();
  await page.keyboard.press(`Key${letter}`);
}

async function waitLetter(page, row, col, letter) {
  await page.waitForFunction(
    ({ row, col, letter }) => {
      const node = document.querySelector(`[data-xw-cell="${row},${col}"] .xw-letter`);
      return (node?.textContent ?? '').trim() === letter;
    },
    { row, col, letter },
  );
}

async function expectStay(page, row, col, dir, entry, label) {
  await page.waitForFunction(
    ({ row, col, dir, entry }) => {
      const selected = document.querySelector('.xw-cell.is-selected')?.getAttribute('data-xw-cell');
      const play = document.querySelector('[data-xw-play]');
      return selected === `${row},${col}` && play?.getAttribute('data-xw-dir') === dir && play?.getAttribute('data-xw-entry') === entry;
    },
    { row, col, dir, entry },
    { timeout: 2000 },
  ).catch(async () => {
    const selected = await page.locator('.xw-cell.is-selected').getAttribute('data-xw-cell');
    const play = page.locator('[data-xw-play]');
    const got = `${await play.getAttribute('data-xw-dir')} ${await play.getAttribute('data-xw-entry')} @ ${selected}`;
    throw new Error(`${label}: wanted ${dir} ${entry} @ ${row},${col}, saw ${got}`);
  });
}

async function clearCell(page, row, col, how) {
  await page.locator('.xw-cell.is-selected').focus();
  if (how === 'screen') await page.locator('[data-xw-key="BACK"]').click();
  else await page.keyboard.press('Backspace');
  await waitLetter(page, row, col, '');
}

async function setSkip(page, on) {
  await page.getByRole('button', { name: 'Settings' }).click();
  const box = page.locator('[data-xw-skip]');
  if (on) await box.check();
  else await box.uncheck();
  await page.getByRole('button', { name: 'Settings' }).click();
}

async function proveWord(page, cells, dir, how, label) {
  const fill = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let entry = await selectDir(page, cells[0].row, cells[0].col, dir);
  for (let index = 0; index < cells.length; index += 1) {
    await typeOne(page, fill[index], how);
    await waitLetter(page, cells[index].row, cells[index].col, fill[index]);
  }

  entry = await selectDir(page, cells[0].row, cells[0].col, dir);
  await typeOne(page, 'Z', how);
  await waitLetter(page, cells[0].row, cells[0].col, 'Z');
  await expectStay(page, cells[1].row, cells[1].col, dir, entry, `${label} full word`);

  entry = await selectDir(page, cells.at(-1).row, cells.at(-1).col, dir);
  await typeOne(page, 'Q', how);
  await waitLetter(page, cells.at(-1).row, cells.at(-1).col, 'Q');
  await expectStay(page, cells.at(-1).row, cells.at(-1).col, dir, entry, `${label} last square`);

  entry = await selectDir(page, cells[2].row, cells[2].col, dir);
  await clearCell(page, cells[2].row, cells[2].col, how);
  entry = await selectDir(page, cells[0].row, cells[0].col, dir);
  await typeOne(page, 'M', how);
  await waitLetter(page, cells[0].row, cells[0].col, 'M');
  await expectStay(page, cells[2].row, cells[2].col, dir, entry, `${label} later empty`);
  console.log(label, 'ok', how);
}

async function openReview(browser, time) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    timezoneId: 'America/New_York',
  });
  await context.addInitScript(() => {
    localStorage.setItem(
      'wordseek-plus-entitlement-v1',
      JSON.stringify({
        plus: true,
        source: 'test',
        purchasedAt: Date.now(),
        receiptId: 'test_overwrite',
        verifiedAt: Date.now(),
        token: null,
        expiresAt: null,
      }),
    );
  });
  const page = await context.newPage();
  await page.clock.install({ time: new Date(time) });
  await page.goto(`http://127.0.0.1:${port}/word-search/?plus=1`, { waitUntil: 'networkidle' });
  await page.clock.resume();
  await page.locator('[data-game-switcher]').waitFor();
  const version = await page.locator('.version-footer').innerText();
  if (!version.includes('2.23.0')) throw new Error(`Version footer missing 2.23.0: ${version}`);
  await page.locator('[data-games-crossword]').click();
  await page.locator('[data-xw-hub]').waitFor();
  return page;
}

async function openDaily(browser) {
  const page = await openReview(browser, MONDAY);
  await page.locator('[data-xw-play-daily]').click();
  await waitForPlay(page);
  if ((await page.locator('[data-xw-size]').getAttribute('data-xw-size')) !== '5') throw new Error('Daily is not 5x5');
  return page;
}

async function openMidi(browser) {
  const page = await openReview(browser, MONDAY);
  await page.locator('[data-xw-archive-open]').click();
  await page.locator('[data-xw-archive]').waitFor();
  await page.locator('[data-xw-midi="065"]').click();
  await waitForPlay(page);
  if ((await page.locator('[data-xw-size]').getAttribute('data-xw-size')) !== '7') throw new Error('Archive midi is not 7x7');
  return page;
}

async function main() {
  if (!existsSync(join(root, 'dist/index.html'))) throw new Error('Build dist first');
  const server = await serveDist();
  const browser = await chromium.launch();
  try {
    const miniAcross = await openDaily(browser);
    await proveWord(miniAcross, runs(await readGrid(miniAcross), 'across'), 'across', 'screen', '5x5 across');
    await miniAcross.close();

    const miniDown = await openDaily(browser);
    await setSkip(miniDown, false);
    await proveWord(miniDown, runs(await readGrid(miniDown), 'down'), 'down', 'physical', '5x5 down skip off');
    await miniDown.close();

    const midiAcross = await openMidi(browser);
    await proveWord(midiAcross, runs(await readGrid(midiAcross), 'across'), 'across', 'physical', '7x7 across');
    await midiAcross.close();

    const midiDown = await openMidi(browser);
    await proveWord(midiDown, runs(await readGrid(midiDown), 'down'), 'down', 'screen', '7x7 down');
    await midiDown.close();
    console.log('overwrite proof ok');
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
