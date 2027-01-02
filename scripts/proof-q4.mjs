import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';
import { generateDailyPuzzle } from '../src/lib/dailyPuzzle.ts';
import { getPackPlaySeed } from '../src/lib/packPlay.ts';
import { trioForDate } from '../src/lib/phrase/select.ts';
import { generatePuzzle } from '../src/lib/puzzleGenerator.ts';
import { resolvePackLevelConfig } from '../src/lib/resolvePackLevel.ts';

function todayString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(iso, days) {
  const next = new Date(`${iso}T12:00:00`);
  next.setDate(next.getDate() + days);
  return todayString(next);
}

const root = new URL('..', import.meta.url).pathname;
const port = 4214;
const outDir = join(root, 'proof/q4');
const today = todayString();
const yesterday = addDays(today, -1);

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

function getDailyNumber(dateStr) {
  const epoch = new Date('2026-01-01T12:00:00').getTime();
  const d = new Date(`${dateStr}T12:00:00`).getTime();
  return Math.floor((d - epoch) / 86400000) + 1;
}

function miniForDate(date) {
  const text = readFileSync(join(root, 'src/lib/crossword/puzzles.ts'), 'utf8');
  const minis = [...text.matchAll(/id: '(\d+)'(?:, revision: \d+)?, grid: \[([^\]]+)\]/g)]
    .map((match) => ({
      id: match[1],
      grid: [...match[2].matchAll(/'([^']+)'/g)].map((row) => row[1]),
    }))
    .filter((puzzle) => puzzle.grid.length === 5);
  const index = ((getDailyNumber(date) % minis.length) + minis.length) % minis.length;
  return minis[index];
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

function packPuzzle() {
  const config = resolvePackLevelConfig('ocean-creatures', 0);
  const seed = getPackPlaySeed('ocean-creatures', 0, 0, 0);
  return generatePuzzle('animals', config.gridSize, config.wordCount, seed, config.options, 0, config.wordPool, []);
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
}

async function dismissHowTo(page) {
  const card = page.locator('[data-howto]');
  if ((await card.count()) > 0 && (await card.isVisible().catch(() => false))) {
    await page.evaluate(() => {
      const button = document.querySelector('[data-howto] .how-to-play-done');
      if (button instanceof HTMLElement) button.click();
    });
    await card.waitFor({ state: 'detached' });
  }
}

async function dismissPopup(page) {
  const later = page.locator('.new-packs-later');
  if ((await later.count()) > 0 && (await later.isVisible().catch(() => false))) {
    await later.click();
    await page.locator('.new-packs-overlay').waitFor({ state: 'detached' });
  }
}

async function seed(page, { crossword = true } = {}) {
  const now = Date.now();
  const trio = trioForDate(today).map((puzzle, index) => ({
    text: puzzle.answer,
    letters: [4, 1, 0][index] ?? 0,
  }));
  await page.addInitScript(({ now, today, yesterday, trio, crossword }) => {
    const day = 86400000;
    localStorage.setItem(
      'lexis-app-state-v2',
      JSON.stringify({
        schemaVersion: 3,
        settings: {},
        achievements: [{ id: 'first_puzzle', unlockedAt: now - day }],
        stats: {
          totalPuzzlesCompleted: 2,
          totalWordsFound: 20,
          totalPlayTimeMs: 30000,
          dailyStreak: 3,
          longestDailyStreak: 3,
          lastDailyDate: yesterday,
          recentGames: [
            {
              id: 'q4-today',
              category: 'animals',
              mode: 'relaxed',
              gridSize: 8,
              wordCount: 8,
              timeMs: 15000,
              wrongAttempts: 0,
              completedAt: now,
              isDaily: true,
              dailyDate: '2026-06-01',
            },
            {
              id: 'q4-yesterday',
              category: 'animals',
              mode: 'relaxed',
              gridSize: 8,
              wordCount: 8,
              timeMs: 15000,
              wrongAttempts: 0,
              completedAt: now - day,
              isDaily: true,
              dailyDate: yesterday,
            },
          ],
        },
      }),
    );
    localStorage.setItem(
      'wordseek-phrase-v1',
      JSON.stringify({
        clears: {
          'daily:2026-06-01': { score: 400, lettersUsed: 6, strikes: 0, vowelsBought: 0, completedAt: now, outcome: 'solved', timeMs: 40000 },
          'daily:2026-06-02': { score: 500, lettersUsed: 7, strikes: 1, vowelsBought: 0, completedAt: now - day, outcome: 'solved', timeMs: 150000 },
          'daily:2026-06-03': { score: 0, lettersUsed: 3, strikes: 2, vowelsBought: 0, completedAt: now, outcome: 'failed', timeMs: 200000 },
          'daily:2026-06-04': { score: 300, lettersUsed: 5, strikes: 0, vowelsBought: 0, completedAt: Date.parse('2026-06-04T12:00:00Z'), outcome: 'solved', timeMs: 400000 },
          [`trio:${today}`]: {
            score: 0,
            lettersUsed: 5,
            strikes: 3,
            vowelsBought: 0,
            completedAt: now,
            outcome: 'failed',
            timeMs: 180000,
            phrases: trio,
          },
        },
        actives: {},
        stats: { solved: 3, bestDailyScore: 500, bestStrikes: 0, bestVowels: 0, trios: 0 },
      }),
    );
    if (crossword) {
      localStorage.setItem(
        'wordseek-crossword-v1',
        JSON.stringify({
          clears: {
            'midipuzzle:shore': { timeMs: 90000, reveals: 0, completedAt: now, outcome: 'solved' },
            'daily:2026-06-01': { timeMs: 50000, reveals: 0, completedAt: now, outcome: 'solved' },
            'daily:2026-06-02': { timeMs: 240000, reveals: 2, completedAt: now, outcome: 'revealed' },
          },
          actives: {},
          stats: { solved: 1, revealsUsed: 0, totalTimeMs: 50000, bestDailyMs: 50000 },
          midiStats: { solved: 1, revealsUsed: 0, totalTimeMs: 90000, bestDailyMs: null },
          skipFilled: true,
        }),
      );
    }
  }, { now, today, yesterday, trio, crossword });
}

async function openApp(page, dark) {
  await page.goto(`http://127.0.0.1:${port}/word-search/?plus=1`, { waitUntil: 'domcontentloaded' });
  await page.locator('[data-game-switcher]').waitFor();
  await page.waitForFunction(() => document.fonts.ready.then(() => true));
  const version = await page.locator('.version-footer').innerText();
  if (!version.includes('2.23.0')) throw new Error(`Version footer missing 2.23.0: ${version}`);
  if (dark) {
    await page.getByRole('button', { name: 'Switch to dark background' }).click();
    await page.waitForFunction(() => document.documentElement.classList.contains('theme-dark'));
  }
  const review = page.locator('.review-unlock input');
  if (await review.isVisible().catch(() => false) && !(await review.isChecked())) {
    await review.check();
  }
}

async function enterWordSearch(page) {
  if (await page.locator('.home-daily-btn').isVisible().catch(() => false)) return;
  if (!(await page.locator('[data-game-switcher]').isVisible().catch(() => false))) {
    const games = page.locator('.home-games-btn');
    if (await games.isVisible().catch(() => false)) await games.click();
  }
  await page.locator('[data-games-word-search]').click();
  await page.locator('.home-daily-btn').waitFor();
  await dismissPopup(page);
  await dismissHowTo(page);
}

async function goSwitcher(page) {
  await dismissPopup(page);
  if (await page.locator('[data-game-switcher]').isVisible().catch(() => false)) return;
  const games = page.locator('.home-games-btn');
  if (await games.isVisible().catch(() => false)) {
    await games.click();
    await page.locator('[data-game-switcher]').waitFor();
    return;
  }
  const home = page.locator('.bottom-nav').getByRole('button', { name: 'Home' });
  if (await home.isVisible().catch(() => false)) await home.click();
  if (await page.locator('.home-games-btn').isVisible().catch(() => false)) {
    await page.locator('.home-games-btn').click();
  }
  await page.locator('[data-game-switcher]').waitFor();
}

function contrast(a, b) {
  const lin = (c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const lum = (color) => 0.2126 * lin(color.r) + 0.7152 * lin(color.g) + 0.0722 * lin(color.b);
  const hi = Math.max(lum(a), lum(b));
  const lo = Math.min(lum(a), lum(b));
  return (hi + 0.05) / (lo + 0.05);
}

function parseRgb(value) {
  const match = String(value).match(/rgba?\(([^)]+)\)/i);
  if (!match) return null;
  const parts = match[1].split(/[\s,/]+/).filter(Boolean).map(Number);
  if (parts.length < 3 || parts.some((part) => Number.isNaN(part))) return null;
  return { r: parts[0], g: parts[1], b: parts[2] };
}

async function box(page, selector) {
  return page.evaluate((selector) => {
    const el = document.querySelector(selector);
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    return { w: rect.width, h: rect.height };
  }, selector);
}

function assertTap(size, label) {
  if (!size) throw new Error(`${label} missing`);
  if (size.w < 43.5 || size.h < 43.5) throw new Error(`${label} is ${size.w.toFixed(1)}x${size.h.toFixed(1)}`);
}

async function foundCount(page) {
  const text = await page.locator('.word-list-count-inline').first().innerText();
  const match = text.match(/(\d+)/);
  return match ? Number(match[1]) : 0;
}

async function solveWordSearch(page, puzzle) {
  const flat = puzzle.grid.flat().join('');
  const dom = await page.evaluate(() => [...document.querySelectorAll('.grid-board .grid-letter')].map((node) => node.textContent.trim()).join(''));
  if (dom !== flat) throw new Error(`Grid does not match the generator (${dom.length} vs ${flat.length})`);
  const size = puzzle.gridSize;
  for (const placed of puzzle.words) {
    const before = await foundCount(page);
    const start = { r: placed.cells[0].row, c: placed.cells[0].col };
    const end = { r: placed.cells[placed.cells.length - 1].row, c: placed.cells[placed.cells.length - 1].col };
    const boxes = await page.evaluate(({ start, end, size }) => {
      const cells = [...document.querySelectorAll('.grid-board .grid-cell')];
      const center = (cell) => {
        const rect = cells[cell.r * size + cell.c]?.getBoundingClientRect();
        if (!rect) return null;
        return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      };
      return { a: center(start), b: center(end) };
    }, { start, end, size });
    if (!boxes.a || !boxes.b) throw new Error(`missing cells for ${placed.word}`);
    await page.mouse.move(boxes.a.x, boxes.a.y);
    await page.mouse.down();
    await page.mouse.move(boxes.b.x, boxes.b.y, { steps: 8 });
    await page.mouse.up();
    try {
      await page.waitForFunction((n) => {
        const text = document.querySelector('.word-list-count-inline')?.textContent ?? '';
        const match = text.match(/(\d+)/);
        return Boolean(match && Number(match[1]) > n);
      }, before, { timeout: 4000 });
    } catch {
      throw new Error(`missed ${placed.word}`);
    }
  }
  await page.locator('.game-complete-overlay').waitFor({ timeout: 8000 });
}

async function dismissSwipe(page) {
  const hint = page.locator('.swipe-hint-dismiss');
  if ((await hint.count()) > 0 && (await hint.isVisible().catch(() => false))) await hint.click();
}

async function prepareBoard(page) {
  await page.locator('.grid-board').waitFor();
  await dismissHowTo(page);
  await dismissSwipe(page);
  if ((await page.locator('.word-peek-chip').count()) === 0) {
    const toggle = page.locator('.word-list-toggle');
    if (await toggle.isVisible().catch(() => false)) await toggle.click();
  }
}

async function typeCrossword(page, letters, phone) {
  if (!phone) await page.locator('.xw-cell.is-selected').focus();
  for (const letter of letters) {
    const before = await page.evaluate(() => [...document.querySelectorAll('.xw-letter')].filter((node) => node.textContent.trim()).length);
    if (phone) await page.locator(`[data-xw-key="${letter}"]`).click();
    else await page.keyboard.press(`Key${letter}`);
    await page.waitForFunction((count) => {
      const filled = [...document.querySelectorAll('.xw-letter')].filter((node) => node.textContent.trim()).length;
      return filled > count || document.querySelector('[data-xw-done="1"]');
    }, before);
  }
  await page.locator('[data-xw-complete]').waitFor({ timeout: 8000 });
}

async function assertNav(page, label) {
  const geo = await page.evaluate(() => {
    const dock = document.querySelector('.bottom-nav-dock')?.getBoundingClientRect();
    const nav = document.querySelector('.bottom-nav')?.getBoundingClientRect();
    const version = document.querySelector('.version-footer')?.getBoundingClientRect();
    const dockStyle = getComputedStyle(document.querySelector('.bottom-nav-dock'));
    if (!dock || !nav || !version) return null;
    return {
      dockBottom: Math.round(dock.bottom),
      height: window.innerHeight,
      versionBottom: Math.round(version.bottom),
      versionTop: Math.round(version.top),
      navTop: Math.round(nav.top),
      background: dockStyle.backgroundImage,
    };
  });
  console.log(label, 'nav', JSON.stringify(geo));
  if (!geo) throw new Error(`${label} nav chrome missing`);
  if (Math.abs(geo.dockBottom - geo.height) > 2) throw new Error(`${label} dock ends at ${geo.dockBottom}, viewport ${geo.height}`);
  if (geo.versionBottom > geo.navTop - 4) throw new Error(`${label} version sits under the nav`);
  if (!/linear-gradient/i.test(geo.background)) throw new Error(`${label} dock has no opaque fade`);
}

async function assertClearOfVersion(page, label) {
  const result = await page.evaluate(() => {
    const scroller = document.querySelector('.app-main');
    const version = document.querySelector('.version-footer');
    if (!scroller || !version) return { error: 'missing' };
    scroller.scrollTop = scroller.scrollHeight;
    const versionTop = version.getBoundingClientRect().top;
    const scrollerRect = scroller.getBoundingClientRect();
    let lowest = null;
    for (const el of scroller.querySelectorAll('button, a, p, .panel-card, .record-row, .mode-btn, .stats-highlight')) {
      const rect = el.getBoundingClientRect();
      if (rect.width < 8 || rect.height < 8 || rect.height > scrollerRect.height * 0.85) continue;
      const text = (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 50);
      if (!text) continue;
      if (!lowest || rect.bottom > lowest.bottom) lowest = { bottom: rect.bottom, text };
    }
    return lowest
      ? { gap: Math.round(versionTop - lowest.bottom), text: lowest.text }
      : { error: 'no content' };
  });
  console.log(label, 'version clearance', JSON.stringify(result));
  if (result.error) throw new Error(`${label} version clearance ${result.error}`);
  if (result.gap < 4) throw new Error(`${label} content runs under the version (${result.text}, gap ${result.gap})`);
}

async function assertSettings(page, label, dark) {
  const grids = await page.evaluate(() => {
    const read = (selector) => [...document.querySelectorAll(selector)].map((button) => {
      const rect = button.getBoundingClientRect();
      return { h: Math.round(rect.height), top: Math.round(rect.top), text: button.innerText.replace(/\s+/g, ' ').trim() };
    });
    const desc = document.querySelector('.difficulty-grid .mode-btn.active .mode-desc');
    const button = desc?.closest('.mode-btn');
    return {
      difficulty: read('.difficulty-grid .mode-btn'),
      lengths: read('.word-length-options .mode-btn'),
      desc: desc ? getComputedStyle(desc).color : '',
      bg: button ? getComputedStyle(button).backgroundColor : '',
    };
  });
  console.log(label, 'settings', JSON.stringify(grids));
  if (grids.difficulty.length < 5) throw new Error(`${label} difficulty cards ${grids.difficulty.length}`);
  const marathon = grids.difficulty.find((card) => card.text.startsWith('Marathon'));
  if (!marathon || marathon.h < 82) throw new Error(`${label} Marathon is ${marathon?.h ?? 'missing'}px`);
  for (const card of grids.difficulty) {
    if (card.h < 82) throw new Error(`${label} difficulty card is ${card.h}px`);
  }
  const rows = new Map();
  for (const card of grids.difficulty) {
    const row = rows.get(card.top) ?? [];
    row.push(card);
    rows.set(card.top, row);
  }
  for (const row of rows.values()) {
    if (row.length === 2 && Math.abs(row[0].h - row[1].h) > 1) {
      throw new Error(`${label} difficulty row heights differ`);
    }
  }
  if (grids.lengths.length !== 4) throw new Error(`${label} word length cards ${grids.lengths.length}`);
  const lengthRows = new Map();
  for (const card of grids.lengths) {
    if (card.h < 82) throw new Error(`${label} word length card is ${card.h}px`);
    const row = lengthRows.get(card.top) ?? [];
    row.push(card);
    lengthRows.set(card.top, row);
  }
  if (lengthRows.size !== 2) throw new Error(`${label} word length is not 2 columns`);
  for (const row of lengthRows.values()) {
    if (row.length !== 2 || Math.abs(row[0].h - row[1].h) > 1) throw new Error(`${label} word length heights differ`);
  }
  const ratio = await page.evaluate(() => {
    const parse = (value) => {
      const match = String(value).match(/rgba?\(([^)]+)\)/i);
      if (!match) return null;
      const parts = match[1].split(/[\s,/]+/).filter(Boolean).map(Number);
      if (parts.length < 3) return null;
      return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
    };
    const lin = (c) => {
      const v = c / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    const lum = (color) => 0.2126 * lin(color.r) + 0.7152 * lin(color.g) + 0.0722 * lin(color.b);
    const over = (fg, bg) => {
      const a = fg.a ?? 1;
      return {
        r: fg.r * a + bg.r * (1 - a),
        g: fg.g * a + bg.g * (1 - a),
        b: fg.b * a + bg.b * (1 - a),
        a: a + (bg.a ?? 1) * (1 - a),
      };
    };
    const desc = document.querySelector('.difficulty-grid .mode-btn.active .mode-desc');
    const button = desc?.closest('.mode-btn');
    if (!desc || !button) return 0;
    const layers = [];
    let node = button;
    while (node) {
      const bg = parse(getComputedStyle(node).backgroundColor);
      if (bg && bg.a > 0.01) layers.push(bg);
      if (bg && bg.a >= 0.99) break;
      node = node.parentElement;
    }
    let painted = { r: 243, g: 239, b: 230, a: 1 };
    for (let i = layers.length - 1; i >= 0; i -= 1) painted = over(layers[i], painted);
    const fg = parse(getComputedStyle(desc).color);
    const hi = Math.max(lum(fg), lum(painted));
    const lo = Math.min(lum(fg), lum(painted));
    return (hi + 0.05) / (lo + 0.05);
  });
  if (ratio < 4.5) throw new Error(`${label} settings description contrast ${ratio.toFixed(2)}`);
  const want = dark ? 'rgb(200, 196, 212)' : 'rgb(74, 69, 60)';
  if (grids.desc !== want) throw new Error(`${label} settings description is ${grids.desc}`);
}

async function assertAwards(page, label) {
  const awards = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('.achievement-card.locked')];
    return cards.slice(0, 8).map((card) => {
      const desc = card.querySelector('.achievement-desc')?.textContent?.trim() ?? '';
      const hint = card.querySelector('.achievement-hint')?.textContent?.trim() ?? '';
      return { desc, hint, opacity: Number(getComputedStyle(card).opacity) };
    });
  });
  console.log(label, 'awards', JSON.stringify(awards.slice(0, 3)));
  if (awards.length < 1) throw new Error(`${label} locked awards missing`);
  for (const card of awards) {
    if (card.opacity < 0.75) throw new Error(`${label} locked award opacity ${card.opacity}`);
    if (card.hint && card.hint === card.desc) throw new Error(`${label} locked award repeats ${card.desc}`);
  }
}

async function assertCells(page, label) {
  const cells = await page.evaluate(() => {
    const blocked = document.querySelector('.xw-cell.is-black');
    const open = document.querySelector('.xw-cell:not(.is-black):not(.is-selected):not(.is-word):not(.is-check)');
    if (!blocked || !open) return null;
    const openStyle = getComputedStyle(open);
    return {
      blocked: getComputedStyle(blocked).backgroundColor,
      open: openStyle.backgroundColor,
      edge: openStyle.boxShadow,
    };
  });
  console.log(label, 'cells', JSON.stringify(cells));
  if (!cells) throw new Error(`${label} crossword cells missing`);
  if (cells.blocked !== 'rgb(5, 5, 7)') throw new Error(`${label} block is ${cells.blocked}`);
  if (cells.open !== 'rgb(52, 50, 66)') throw new Error(`${label} open cell is ${cells.open}`);
  if (!/255,\s*255,\s*255/.test(cells.edge)) throw new Error(`${label} open cell has no light edge`);
  const ratio = contrast(parseRgb(cells.blocked), parseRgb(cells.open));
  if (ratio < 1.6) throw new Error(`${label} cell contrast ${ratio.toFixed(3)}`);
}

async function assertRevealPill(page, label) {
  const pill = await page.evaluate(() => {
    const row = document.querySelector('[data-xw-complete] .complete-stat-row');
    const pills = [...(row?.querySelectorAll('.complete-stat-pill') ?? [])];
    if (!row || pills.length !== 1) return { count: pills.length };
    const label = pills[0].querySelector('.complete-stat-pill-lbl')?.textContent?.trim() ?? '';
    const rowBox = row.getBoundingClientRect();
    const pillBox = pills[0].getBoundingClientRect();
    return {
      count: 1,
      label,
      delta: Math.abs((rowBox.left + rowBox.right) / 2 - (pillBox.left + pillBox.right) / 2),
    };
  });
  console.log(label, 'reveal pill', JSON.stringify(pill));
  if (pill.count !== 1 || pill.label !== 'Reveal') throw new Error(`${label} reveal pill is ${JSON.stringify(pill)}`);
  if (pill.delta > 8) throw new Error(`${label} reveal pill is off center by ${pill.delta}`);
}

async function assertMilestone(page, label) {
  const gap = await page.evaluate(() => {
    const note = document.querySelector('[data-xw-milestone]');
    const actions = document.querySelector('[data-xw-complete] .complete-actions');
    if (!note || !actions) return null;
    const style = getComputedStyle(note);
    const noteBox = note.getBoundingClientRect();
    const actionBox = actions.getBoundingClientRect();
    return {
      text: note.textContent.trim(),
      margin: style.marginBottom,
      space: Math.round(actionBox.top - noteBox.bottom),
    };
  });
  console.log(label, 'milestone', JSON.stringify(gap));
  if (!gap) throw new Error(`${label} milestone note missing`);
  if (!gap.text.toLowerCase().includes('milestone')) throw new Error(`${label} milestone text is ${gap.text}`);
  if (gap.margin !== '12px') throw new Error(`${label} milestone margin is ${gap.margin}`);
  // getBoundingClientRect rounds the 12px margin down to 11px on some viewports.
  if (gap.space < 11) throw new Error(`${label} milestone space is ${gap.space}px`);
}

function assertNoFlawlessCopy(text, label) {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (/flawless|perfect/i.test(flat) || /every letter\. no misses|clean and quick/i.test(flat) || flat.includes('💎')) {
    throw new Error(`${label} still praises a hinted run: ${flat.slice(0, 280)}`);
  }
}

async function assertShare(page, label) {
  const hero = (await page.locator('.ws-finish .complete-hero-value').innerText()).trim();
  await page.locator('.ws-finish .complete-actions').getByRole('button', { name: 'Share' }).click();
  await page.locator('.share-visual-card').waitFor();
  const shareText = await page.locator('.share-card-visual').innerText();
  assertNoFlawlessCopy(shareText, `${label} share`);
  const stacked = await page.evaluate(() => {
    const value = document.querySelector('.share-streak-val')?.getBoundingClientRect();
    const label = document.querySelector('.share-streak-val')?.parentElement?.querySelector('.share-visual-lbl')?.getBoundingClientRect();
    const time = document.querySelector('.share-visual-val')?.textContent?.trim() ?? '';
    const bg = getComputedStyle(document.querySelector('.share-visual-card')).backgroundImage;
    return {
      time,
      valueBottom: value ? Math.round(value.bottom) : null,
      labelTop: label ? Math.round(label.top) : null,
      bg,
    };
  });
  console.log(label, 'share', hero, JSON.stringify({ ...stacked, bg: stacked.bg.slice(0, 80) }));
  if (stacked.time !== hero) throw new Error(`${label} share time ${stacked.time} vs card ${hero}`);
  if (stacked.valueBottom == null || stacked.labelTop == null || stacked.valueBottom > stacked.labelTop + 1) {
    throw new Error(`${label} streak is not stacked`);
  }
  if (!/20,\s*15,\s*36|color-mix/i.test(stacked.bg)) throw new Error(`${label} share card misses the accent mix`);
  if (/8,\s*145,\s*178/.test(stacked.bg)) throw new Error(`${label} share card still uses the cyan stop`);
}

async function assertReturnClear(page, label) {
  const fit = await page.evaluate(() => {
    const scroll = document.querySelector('.ws-finish .complete-scroll');
    const actions = document.querySelector('.ws-finish .complete-actions');
    const card = document.querySelector('.complete-return-card');
    const streak = document.querySelector('.complete-return-streak');
    if (!scroll || !actions || !card || !streak) return { missing: true };
    scroll.scrollTop = scroll.scrollHeight;
    const actionBox = actions.getBoundingClientRect();
    const cardBox = card.getBoundingClientRect();
    const streakBox = streak.getBoundingClientRect();
    const labels = [...actions.querySelectorAll('button')].map((button) => button.textContent.replace(/\s+/g, ' ').trim());
    const ring = getComputedStyle(document.querySelector('.ws-finish .complete-check-ring')).backgroundImage;
    return {
      cardBottom: Math.round(cardBox.bottom),
      streakBottom: Math.round(streakBox.bottom),
      actionsTop: Math.round(actionBox.top),
      labels,
      ring,
    };
  });
  console.log(label, 'return', JSON.stringify({ ...fit, ring: fit.ring?.slice(0, 60) }));
  if (fit.missing) throw new Error(`${label} return card missing`);
  if (fit.cardBottom > fit.actionsTop + 1 || fit.streakBottom > fit.actionsTop + 1) {
    throw new Error(`${label} streak overlaps the buttons`);
  }
  if (fit.labels.length > 3) throw new Error(`${label} has ${fit.labels.length} buttons`);
  if (fit.labels.some((label) => /copy|archive/i.test(label))) throw new Error(`${label} buttons are ${fit.labels.join(', ')}`);
  if (!fit.labels.includes('Share') || !fit.labels.includes('Play another')) {
    throw new Error(`${label} buttons are ${fit.labels.join(', ')}`);
  }
  if (/8,\s*145,\s*178/.test(fit.ring)) throw new Error(`${label} trophy still uses cyan`);
}

async function flow(browser, spec) {
  const context = await browser.newContext({
    viewport: spec.viewport,
    deviceScaleFactor: 1,
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await context.newPage();
  await seed(page);
  await openApp(page, spec.dark);
  await enterWordSearch(page);

  assertTap(await box(page, '.announce-dismiss'), `${spec.name} banner dismiss`);
  assertTap(await box(page, '.seasonal-announce .btn-primary'), `${spec.name} Play Science`);
  const navColor = await page.evaluate(() => getComputedStyle(document.querySelector('.nav-item.active .nav-label')).color);
  console.log(spec.name, 'nav label', navColor);
  const expectedNav = spec.dark ? 'rgb(167, 139, 250)' : 'rgb(109, 40, 217)';
  if (navColor !== expectedNav) throw new Error(`${spec.name} nav label is ${navColor}`);
  await assertNav(page, spec.name);
  await shot(page, `${spec.name}-home.png`);

  await page.locator('.bottom-nav').getByRole('button', { name: 'Stats' }).click();
  await page.locator('[data-stats-finished]').waitFor();
  const all = await page.locator('[data-stats-finished]').getAttribute('data-stats-finished');
  const allTime = await page.locator('[data-play-time]').innerText();
  if (all !== '7') throw new Error(`${spec.name} All finished is ${all}`);
  if (!allTime.includes('12m 40s')) throw new Error(`${spec.name} All play time is ${allTime}`);
  if ((await page.locator('.daily-calendar').count()) < 1) throw new Error(`${spec.name} calendar missing on All`);
  if ((await page.locator('[data-time-spread] [data-time-game]').count()) !== 3) throw new Error(`${spec.name} All time spread is short`);
  if ((await page.locator('[data-xw-no-reveals]').count()) < 1) throw new Error(`${spec.name} midi row missing on All`);
  if ((await page.locator('.stats-streak-pair').count()) !== 1) throw new Error(`${spec.name} All streak pair missing`);
  const allFreeze = (await page.locator('.stats-highlight-meta').allInnerTexts()).join(' ');
  if (!/streak freeze/i.test(allFreeze)) throw new Error(`${spec.name} All streak freeze missing: ${allFreeze}`);
  const filters = await box(page, '.stats-game-filter-btn');
  assertTap(filters, `${spec.name} stats filter`);
  await shot(page, `${spec.name}-stats.png`);
  await assertClearOfVersion(page, `${spec.name} stats`);
  await shot(page, `${spec.name}-stats-bottom.png`);

  await page.locator('.stats-game-filter').getByRole('tab', { name: 'Word Search' }).click();
  if ((await page.locator('[data-stats-finished]').getAttribute('data-stats-finished')) !== '2') {
    throw new Error(`${spec.name} Word Search finished filter failed`);
  }
  if ((await page.locator('.stats-streak-pair').count()) !== 1) throw new Error(`${spec.name} streak pair missing`);
  const wordSearchFreeze = (await page.locator('.stats-highlight-meta').allInnerTexts()).join(' ');
  if (!/streak freeze/i.test(wordSearchFreeze)) throw new Error(`${spec.name} Word Search streak freeze missing`);
  await page.locator('.stats-game-filter').getByRole('tab', { name: 'Crossword' }).click();
  if ((await page.locator('[data-stats-finished]').getAttribute('data-stats-finished')) !== '2') {
    throw new Error(`${spec.name} Crossword finished filter failed`);
  }
  if ((await page.locator('.stats-streak-pair').count()) !== 0) throw new Error(`${spec.name} Crossword shows the streak pair`);
  if ((await page.locator('.daily-calendar').count()) !== 0) throw new Error(`${spec.name} calendar stays on Crossword`);
  const crossTime = await page.locator('[data-play-time]').innerText();
  if (!crossTime.includes('2m 20s')) throw new Error(`${spec.name} Crossword play time is ${crossTime}`);
  await page.locator('.stats-game-filter').getByRole('tab', { name: 'Phrase Flip' }).click();
  if ((await page.locator('[data-stats-finished]').getAttribute('data-stats-finished')) !== '3') {
    throw new Error(`${spec.name} Phrase finished filter failed`);
  }
  const phraseTime = await page.locator('[data-play-time]').innerText();
  if (!phraseTime.includes('9m 50s')) throw new Error(`${spec.name} Phrase play time is ${phraseTime}`);
  await shot(page, `${spec.name}-stats-filter.png`);
  await page.locator('.stats-game-filter').getByRole('tab', { name: 'All' }).click();

  await page.locator('.stats-hub-tab', { hasText: 'Awards' }).click();
  await page.locator('.achievement-card.locked').first().waitFor();
  await assertAwards(page, spec.name);
  await shot(page, `${spec.name}-awards.png`);

  await page.locator('.bottom-nav').getByRole('button', { name: 'Settings' }).click();
  await page.locator('.difficulty-grid').waitFor();
  await assertSettings(page, spec.name, spec.dark);
  await shot(page, `${spec.name}-settings.png`);

  await page.locator('.bottom-nav').getByRole('button', { name: 'Puzzles' }).click();
  await page.getByRole('tab', { name: 'Packs' }).click();
  const ocean = page.locator('.pack-cover-card', { hasText: 'Ocean Creatures' });
  await ocean.scrollIntoViewIfNeeded();
  await ocean.click();
  await prepareBoard(page);
  const peekBox = await box(page, '.word-peek-chip');
  if (spec.viewport.width < 700 || (peekBox && peekBox.w >= 1 && peekBox.h >= 1)) {
    assertTap(peekBox, `${spec.name} peek chip`);
  }
  const peekSlop = await page.evaluate(() => {
    const style = getComputedStyle(document.querySelector('.word-peek-chip'), '::before');
    return { w: Number.parseFloat(style.width), h: Number.parseFloat(style.height) };
  });
  if (Math.abs(peekSlop.w - 44) > 1 || Math.abs(peekSlop.h - 44) > 1) {
    throw new Error(`${spec.name} peek slop is ${peekSlop.w}x${peekSlop.h}`);
  }
  await page.locator('.btn-hint-v2').first().click();
  await page.locator('.btn-hint-v2.used').first().waitFor();
  const pack = packPuzzle();
  console.log(spec.name, 'pack words', pack.words.length);
  await solveWordSearch(page, pack);
  const packText = await page.locator('.ws-finish').innerText();
  const words = (await page.locator('.ws-finish .complete-stat-pill').first().innerText()).replace(/\s+/g, ' ');
  console.log(spec.name, 'pack result', words);
  if (!/\b8\b/.test(words) || /0 Words/.test(packText)) throw new Error(`${spec.name} pack words are ${words}`);
  assertNoFlawlessCopy(packText, `${spec.name} pack`);
  await shot(page, `${spec.name}-pack.png`);
  await page.locator('.ws-finish').getByRole('button', { name: 'Home' }).click();

  await goSwitcher(page);
  await page.locator('[data-games-crossword]').click();
  await page.locator('[data-xw-hub]').waitFor();
  await page.locator('[data-xw-play-daily]').click();
  await page.locator('[data-xw-play]').waitFor();
  await dismissHowTo(page);
  if (spec.dark) await assertCells(page, spec.name);
  await shot(page, `${spec.name}-xw-grid.png`);
  await page.locator('[data-xw-reveal]').click();
  await page.locator('.xw-reveal-menu').waitFor();
  await page.locator('[data-xw-reveal-puzzle]').click();
  await page.locator('[data-xw-outcome="revealed"]').waitFor({ timeout: 8000 });
  await assertRevealPill(page, spec.name);
  await shot(page, `${spec.name}-xw-revealed.png`);
  await page.locator('[data-xw-complete]').getByRole('button', { name: 'Home' }).click();

  await goSwitcher(page);
  await page.locator('[data-games-phrase]').click();
  await page.locator('[data-pf-hub]').waitFor();
  await page.locator('[data-pf-play-trio]').click();
  await dismissHowTo(page);
  await page.locator('[data-pf-phrases]').waitFor();
  const lines = await page.locator('[data-pf-phrases] li').allInnerTexts();
  console.log(spec.name, 'trio', JSON.stringify(lines));
  if (lines.length !== 3) throw new Error(`${spec.name} trio shows ${lines.length} phrases`);
  const trio = trioForDate(today);
  if (!lines[0].includes(trio[0].answer) || !lines[0].includes('4 letters')) throw new Error(`${spec.name} first phrase is ${lines[0]}`);
  if (!lines[1].includes(trio[1].answer) || !lines[1].includes('1 letter')) throw new Error(`${spec.name} second phrase is ${lines[1]}`);
  if (!lines[2].includes(trio[2].answer) || !lines[2].includes('0 letters')) throw new Error(`${spec.name} third phrase is ${lines[2]}`);
  await shot(page, `${spec.name}-trio.png`);
  await page.locator('[data-pf-complete]').getByRole('button', { name: 'Home' }).click();

  await goSwitcher(page);
  await page.locator('[data-games-word-search]').click();
  await page.locator('.home-daily-btn').click();
  await prepareBoard(page);
  await page.locator('.btn-hint-v2').first().click();
  await page.locator('.btn-hint-v2.used').first().waitFor();
  const daily = generateDailyPuzzle(today);
  console.log(spec.name, 'daily words', daily.words.length);
  await solveWordSearch(page, daily);
  assertNoFlawlessCopy(await page.locator('.ws-finish').innerText(), `${spec.name} daily`);
  await assertReturnClear(page, spec.name);
  await shot(page, `${spec.name}-ws-complete.png`);
  await assertShare(page, spec.name);
  await shot(page, `${spec.name}-share.png`);
  await page.locator('.share-close').click();
  await page.locator('.share-card-overlay').waitFor({ state: 'detached' });
  await page.locator('.ws-finish').getByRole('button', { name: 'Done for today' }).click();
  await page.locator('.home-copy-result').waitFor();
  await dismissPopup(page);
  await page.locator('.home-copy-result').click();
  await page.locator('.home-copy-result', { hasText: 'Copied result' }).waitFor();
  const homeCopy = await page.evaluate(() => navigator.clipboard.readText());
  console.log(spec.name, 'home copy', homeCopy.replace(/\s+/g, ' ').slice(0, 180));
  assertNoFlawlessCopy(homeCopy, `${spec.name} home copy`);
  if (!homeCopy.includes('0 misses')) throw new Error(`${spec.name} home copy is ${homeCopy}`);
  await context.close();

  const fresh = await browser.newContext({ viewport: spec.viewport, deviceScaleFactor: 1 });
  const milestone = await fresh.newPage();
  await seed(milestone, { crossword: false });
  await openApp(milestone, spec.dark);
  await milestone.locator('[data-games-crossword]').click();
  await milestone.locator('[data-xw-play-daily]').click();
  await milestone.locator('[data-xw-play]').waitFor();
  await dismissHowTo(milestone);
  const letters = acrossLetters(miniForDate(today).grid);
  console.log(spec.name, 'mini letters', letters.length);
  await typeCrossword(milestone, letters, spec.viewport.width < 700);
  await assertMilestone(milestone, spec.name);
  await shot(milestone, `${spec.name}-xw-milestone.png`);
  await fresh.close();
}

async function main() {
  if (!existsSync(join(root, 'dist/index.html'))) throw new Error('Build dist first');
  mkdirSync(outDir, { recursive: true });
  const server = await serveDist();
  const browser = await chromium.launch();
  try {
    const wanted = process.argv.slice(2);
    const specs = [
      { name: 'phone-light', viewport: { width: 390, height: 844 }, dark: false },
      { name: 'phone-dark', viewport: { width: 390, height: 844 }, dark: true },
      { name: 'desktop-light', viewport: { width: 1440, height: 900 }, dark: false },
      { name: 'desktop-dark', viewport: { width: 1440, height: 900 }, dark: true },
    ].filter((spec) => wanted.length === 0 || wanted.includes(spec.name));
    if (specs.length === 0) throw new Error(`No viewports match ${wanted.join(' ')}`);
    for (const spec of specs) {
      console.log('flow', spec.name);
      await flow(browser, spec);
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
