import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';
import { FREE_REVEAL_COUNT, difficultyForDate, freeRevealLetters } from '../src/lib/phrase/difficulty.ts';
import { puzzleForDate } from '../src/lib/phrase/select.ts';
import { blankSession, remainingLetters } from '../src/lib/phrase/play.ts';
import { generateDailyPuzzle } from '../src/lib/dailyPuzzle.ts';

function todayString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const root = new URL('..', import.meta.url).pathname;
const port = 4213;
const outDir = join(root, 'proof/q3');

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

async function seed(page) {
  const now = Date.now();
  await page.addInitScript((stamp) => {
    localStorage.setItem(
      'wordseek-crossword-v1',
      JSON.stringify({
        clears: {
          'midipuzzle:shore': { timeMs: 90000, reveals: 0, completedAt: stamp, outcome: 'solved' },
          'daily:2026-06-01': { timeMs: 50000, reveals: 0, completedAt: stamp, outcome: 'solved' },
          'daily:2026-06-02': { timeMs: 240000, reveals: 2, completedAt: stamp, outcome: 'revealed' },
        },
        actives: {},
        stats: { solved: 1, revealsUsed: 0, totalTimeMs: 50000, bestDailyMs: 50000 },
        midiStats: { solved: 1, revealsUsed: 0, totalTimeMs: 90000, bestDailyMs: null },
        skipFilled: true,
      }),
    );
    localStorage.setItem(
      'wordseek-phrase-v1',
      JSON.stringify({
        clears: {
          'daily:2026-06-01': { score: 400, lettersUsed: 6, strikes: 0, vowelsBought: 0, completedAt: stamp, outcome: 'solved', timeMs: 40000 },
          'daily:2026-06-02': { score: 500, lettersUsed: 7, strikes: 1, vowelsBought: 0, completedAt: stamp, outcome: 'solved', timeMs: 150000 },
          'daily:2026-06-03': { score: 100, lettersUsed: 3, strikes: 2, vowelsBought: 0, completedAt: stamp, outcome: 'failed', timeMs: 200000 },
          'daily:2026-06-04': { score: 300, lettersUsed: 5, strikes: 0, vowelsBought: 0, completedAt: stamp, outcome: 'solved', timeMs: 400000 },
        },
        actives: {},
        stats: { solved: 3, bestDailyScore: 500, bestStrikes: 0, bestVowels: 0, trios: 0 },
      }),
    );
  }, now);
}

async function openHome(page, dark) {
  await page.goto(`http://127.0.0.1:${port}/word-search/?plus=1`, { waitUntil: 'networkidle' });
  await page.locator('[data-game-switcher]').waitFor();
  await page.waitForFunction(() => document.fonts.ready.then(() => true));
  const version = await page.locator('.version-footer').innerText();
  if (!version.includes('2.24.0')) throw new Error(`Version footer missing 2.24.0: ${version}`);
  if (dark) {
    await page.getByRole('button', { name: 'Switch to dark background' }).click();
    await page.waitForFunction(() => document.documentElement.classList.contains('theme-dark'));
  }
  await page.locator('[data-games-word-search]').click();
  await page.locator('.home-daily-btn').waitFor();
  await dismissHowTo(page);
}

function almost(a, b, slack, label) {
  if (Math.abs(a - b) > slack) throw new Error(`${label}: ${a} vs ${b}`);
}

async function assertHubAlign(page, label) {
  const box = await page.evaluate(() => {
    const games = document.querySelector('.home-games-btn')?.getBoundingClientRect();
    const theme = document.querySelector('.theme-toggle.compact')?.getBoundingClientRect();
    if (!games || !theme) return null;
    return {
      gamesH: games.height,
      themeH: theme.height,
      gamesMid: (games.top + games.bottom) / 2,
      themeMid: (theme.top + theme.bottom) / 2,
    };
  });
  console.log(label, 'hub align', JSON.stringify(box));
  if (!box) throw new Error(`${label} games button or theme toggle missing`);
  almost(box.gamesH, 44, 1, `${label} games button height`);
  almost(box.themeH, 44, 1, `${label} theme toggle height`);
  almost(box.gamesMid, box.themeMid, 1, `${label} games and theme centerline`);
}

async function assertAccent(page, label, dark) {
  const bg = await page.evaluate(() => getComputedStyle(document.querySelector('.home-daily-btn')).backgroundImage);
  console.log(label, 'daily gradient', bg);
  if (/212,\s*165,\s*116|d4a574/i.test(bg)) throw new Error(`${label} daily button still uses the tan accent`);
  const expected = dark
    ? [/196,\s*181,\s*253/, /167,\s*139,\s*250/]
    : [/91,\s*33,\s*182/, /76,\s*29,\s*149/];
  if (!expected.every((stop) => stop.test(bg))) throw new Error(`${label} daily button gradient missed the accent: ${bg}`);
  const token = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
  const want = dark ? '#a78bfa' : '#8b5cf6';
  if (token.toLowerCase() !== want) throw new Error(`${label} accent token is ${token}`);
}

async function assertGradientContrast(page, selector, label) {
  const result = await page.evaluate((selector) => {
    const parse = (value) => {
      const match = String(value).match(/rgba?\(([^)]+)\)/i);
      if (!match) return null;
      const parts = match[1].split(/[\s,/]+/).filter(Boolean).map(Number);
      if (parts.length < 3 || parts.some((part) => Number.isNaN(part))) return null;
      return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
    };
    const lin = (c) => {
      const v = c / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    const lum = (color) => 0.2126 * lin(color.r) + 0.7152 * lin(color.g) + 0.0722 * lin(color.b);
    const ratio = (fg, bg) => {
      const hi = Math.max(lum(fg), lum(bg));
      const lo = Math.min(lum(fg), lum(bg));
      return (hi + 0.05) / (lo + 0.05);
    };
    const over = (fg, bg) => {
      const a = fg.a ?? 1;
      return {
        r: fg.r * a + bg.r * (1 - a),
        g: fg.g * a + bg.g * (1 - a),
        b: fg.b * a + bg.b * (1 - a),
        a: 1,
      };
    };
    const nodes = [...document.querySelectorAll(selector)].filter((node) => {
      const rect = node.getBoundingClientRect();
      return rect.width > 2 && rect.height > 2;
    });
    if (!nodes.length) return { missing: true };
    const failures = [];
    let worst = 99;
    for (const root of nodes) {
      const image = getComputedStyle(root).backgroundImage;
      if (/212,\s*165,\s*116|d4a574/i.test(image)) {
        failures.push(`${root.className} still uses the tan accent`);
        continue;
      }
      const stops = [...image.matchAll(/rgba?\([^)]+\)/gi)].map((hit) => parse(hit[0])).filter((stop) => stop && stop.a > 0.5);
      if (stops.length < 2) {
        failures.push(`${root.className} gradient stops missing: ${image}`);
        continue;
      }
      const samples = [];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let text = walker.nextNode();
      while (text) {
        if (text.textContent.trim()) samples.push(text.parentElement);
        text = walker.nextNode();
      }
      samples.push(...root.querySelectorAll('svg'));
      if (!root.querySelector('svg') && samples.length === 0) samples.push(root);
      const seen = new Set();
      for (const el of samples) {
        if (!el || seen.has(el)) continue;
        seen.add(el);
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        const fg = parse(style.color);
        if (!fg) continue;
        let opacity = 1;
        let node = el;
        while (node) {
          const value = Number(getComputedStyle(node).opacity);
          if (Number.isFinite(value)) opacity *= value;
          if (node === root) break;
          node = node.parentElement;
        }
        fg.a *= opacity;
        const chain = [];
        node = el;
        while (node) {
          chain.push(node);
          if (node === root) break;
          node = node.parentElement;
        }
        chain.reverse();
        for (const stop of stops) {
          let canvas = { r: stop.r, g: stop.g, b: stop.b, a: 1 };
          for (const layer of chain) {
            if (layer === root) continue;
            const bg = parse(getComputedStyle(layer).backgroundColor);
            if (bg && bg.a > 0.01) canvas = over(bg, canvas);
          }
          const painted = over(fg, canvas);
          const score = ratio(painted, canvas);
          if (score < worst) worst = score;
          if (score < 4.5) {
            const snippet = (el.innerText || el.getAttribute('aria-label') || el.tagName).replace(/\s+/g, ' ').trim().slice(0, 42);
            failures.push(`${snippet} ${score.toFixed(2)}:1`);
          }
        }
      }
      if (worst === 99) failures.push('no text or icon measured');
    }
    return { worst: Math.round(worst * 100) / 100, failures: [...new Set(failures)] };
  }, selector);
  console.log(label, 'contrast', JSON.stringify(result));
  if (!result || result.missing) throw new Error(`${label} gradient control missing`);
  if (result.failures?.length) throw new Error(`${label} contrast below 4.5:1 (${result.failures.join('; ')})`);
  if (!(result.worst >= 4.5)) throw new Error(`${label} contrast ${result.worst}`);
}

async function assertDifficultyGrid(page, label) {
  const widths = await page.evaluate(() => {
    const buttons = [...document.querySelectorAll('.difficulty-grid .mode-btn')];
    return buttons.map((button) => {
      const rect = button.getBoundingClientRect();
      return { w: Math.round(rect.width), h: Math.round(rect.height), top: Math.round(rect.top) };
    });
  });
  console.log(label, 'difficulty', JSON.stringify(widths));
  if (widths.length < 4) throw new Error(`${label} difficulty grid count ${widths.length}`);
  const width = widths[0].w;
  for (const button of widths) {
    almost(button.w, width, 1, `${label} difficulty width`);
  }
  const rows = new Map();
  for (const button of widths) {
    const row = rows.get(button.top) ?? [];
    row.push(button);
    rows.set(button.top, row);
  }
  for (const row of rows.values()) {
    if (row.length > 2) throw new Error(`${label} difficulty row has ${row.length} cards`);
    if (row.length === 2) almost(row[0].h, row[1].h, 1, `${label} difficulty row height`);
  }
}

async function assertSizePicker(page, label) {
  const buttons = await page.evaluate(() => {
    return [...document.querySelectorAll('.xw-size-picker [data-xw-size]')].map((button) => {
      const rect = button.getBoundingClientRect();
      return { size: button.getAttribute('data-xw-size'), w: Math.round(rect.width), h: Math.round(rect.height), top: Math.round(rect.top) };
    });
  });
  console.log(label, 'sizes', JSON.stringify(buttons));
  if (buttons.map((button) => button.size).join(',') !== '4,5,7') throw new Error(`${label} size picker is ${JSON.stringify(buttons)}`);
  for (const button of buttons) {
    almost(button.w, buttons[0].w, 1, `${label} size width`);
    almost(button.h, buttons[0].h, 1, `${label} size height`);
    almost(button.top, buttons[0].top, 1, `${label} size top`);
    if (button.h < 44) throw new Error(`${label} size button is ${button.h}px`);
  }
}

async function reviewBar(page) {
  return page.evaluate(() => {
    const bar = document.querySelector('.plus-review-bar');
    const chip = document.querySelector('.plus-review-chip');
    if (!bar || !chip) return null;
    return {
      h: Math.round(bar.getBoundingClientRect().height),
      chip: Math.round(chip.getBoundingClientRect().height),
    };
  });
}

async function assertClearance(page, label) {
  const result = await page.evaluate(() => {
    const puzzles = document.querySelector('.app')?.getAttribute('data-screen') === 'puzzles';
    const scroller = puzzles ? document.querySelector('.puzzle-tab-panel') : document.querySelector('.app-main');
    const nav = document.querySelector('.bottom-nav');
    if (!scroller || !nav) return { error: 'scroller or nav missing' };
    scroller.scrollTop = scroller.scrollHeight;
    const navTop = nav.getBoundingClientRect().top;
    const scrollerRect = scroller.getBoundingClientRect();
    const nodes = scroller.querySelectorAll('button, a, .panel-card, .mode-btn, .archive-card, .daily-calendar-day, .record-row, .time-bar, .pack-cover-card, .atlas-node');
    let lowest = null;
    for (const el of nodes) {
      const rect = el.getBoundingClientRect();
      if (rect.width < 8 || rect.height < 8 || rect.height > scrollerRect.height * 0.85) continue;
      if (rect.right < scrollerRect.left + 4 || rect.left > scrollerRect.right - 4) continue;
      const text = (el.innerText || el.getAttribute('aria-label') || el.className || '').replace(/\s+/g, ' ').trim().slice(0, 60);
      if (!lowest || rect.bottom > lowest.bottom) lowest = { bottom: rect.bottom, text };
    }
    if (!lowest) return { error: 'no content' };
    return { gap: Math.round(navTop - lowest.bottom), text: lowest.text, navTop: Math.round(navTop) };
  });
  console.log(label, 'clearance', JSON.stringify(result));
  if (result.error) throw new Error(`${label} clearance ${result.error}`);
  if (result.gap < 8) throw new Error(`${label} nav overlaps "${result.text}" by ${-result.gap}px (gap ${result.gap})`);
}

async function clickClear(page, locator) {
  await locator.evaluate((el) => {
    const nav = document.querySelector('.bottom-nav');
    const navTop = nav ? nav.getBoundingClientRect().top : window.innerHeight;
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
    const rect = el.getBoundingClientRect();
    if (rect.bottom > navTop - 8) {
      const scroller = el.closest('.puzzle-tab-panel, .app-main');
      if (scroller) scroller.scrollTop += rect.bottom - (navTop - 16);
    }
  });
  await locator.click();
}

async function slop(page, selector, pseudo) {
  return page.evaluate(({ selector, pseudo }) => {
    const el = document.querySelector(selector);
    if (!el) return null;
    const style = getComputedStyle(el, pseudo);
    return { w: Number.parseFloat(style.width), h: Number.parseFloat(style.height), content: style.content };
  }, { selector, pseudo });
}

function assertSlop(box, label) {
  if (!box) throw new Error(`${label} hit target missing`);
  almost(box.w, 44, 1, `${label} hit width`);
  almost(box.h, 44, 1, `${label} hit height`);
}

async function assertNavHidden(page, label) {
  const visible = await page.locator('.bottom-nav').isVisible().catch(() => false);
  if (visible) throw new Error(`${label} nav stays up during play`);
}

async function foundCount(page) {
  const text = await page.locator('.word-list-count-inline').first().innerText();
  const match = text.match(/(\d+)/);
  return match ? Number(match[1]) : 0;
}

async function solveWordSearch(page, puzzle) {
  const flat = puzzle.grid.flat().join('');
  const dom = await page.evaluate(() => [...document.querySelectorAll('.grid-board .grid-letter')].map((node) => node.textContent.trim()).join(''));
  if (dom !== flat) throw new Error(`Daily grid does not match the generator (${dom.length} vs ${flat.length})`);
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
    await page.mouse.move(boxes.b.x, boxes.b.y, { steps: 12 });
    await page.mouse.up();
    try {
      await page.waitForFunction((n) => {
        const text = document.querySelector('.word-list-count-inline')?.textContent ?? '';
        const match = text.match(/(\d+)/);
        return Boolean(match && Number(match[1]) > n);
      }, before, { timeout: 4000 });
    } catch {
      throw new Error(`missed ${placed.word} at ${start.r},${start.c} to ${end.r},${end.c}`);
    }
  }
  await page.locator('.game-complete-overlay').waitFor({ timeout: 8000 });
}

async function assertAchievementVisible(page, label) {
  const clip = await page.evaluate(() => {
    const banner = document.querySelector('.complete-achievement-banner');
    const actions = document.querySelector('.complete-actions');
    const scroll = document.querySelector('.complete-scroll');
    if (!banner || !actions || !scroll) return { missing: true, banner: Boolean(banner) };
    const b = banner.getBoundingClientRect();
    const a = actions.getBoundingClientRect();
    const s = scroll.getBoundingClientRect();
    const visible = Math.min(b.bottom, s.bottom) - Math.max(b.top, s.top);
    const overlap = b.bottom > a.top + 1 && b.top < a.bottom - 1;
    return { visible, height: b.height, overlap, title: banner.innerText.replace(/\s+/g, ' ').trim() };
  });
  console.log(label, 'achievement', JSON.stringify(clip));
  if (clip.missing) throw new Error(`${label} achievement banner missing`);
  if (clip.overlap) throw new Error(`${label} achievement sits under the buttons`);
  if (clip.visible < clip.height - 2) throw new Error(`${label} achievement is clipped (${clip.visible} of ${clip.height})`);
}

async function assertWordSearchComplete(page, label) {
  const fit = await page.evaluate(() => {
    const root = document.querySelector('.ws-finish');
    const scroll = root?.querySelector('.complete-scroll');
    const actions = root?.querySelector('.complete-actions');
    const stats = root?.querySelector('.complete-stat-row');
    const banner = root?.querySelector('.complete-achievement-banner');
    const score = root?.querySelector('.complete-hero-stat');
    const card = root?.querySelector('.game-complete-card');
    const buttons = [...(actions?.querySelectorAll('button') ?? [])];
    if (!scroll || !actions || !stats || !banner || !score || !card || buttons.length === 0) {
      return { missing: true, hasScroll: Boolean(scroll), hasActions: Boolean(actions), hasStats: Boolean(stats), hasBanner: Boolean(banner), hasScore: Boolean(score), hasCard: Boolean(card), buttons: buttons.length };
    }
    const rect = (node) => {
      const box = node.getBoundingClientRect();
      return { top: box.top, bottom: box.bottom, height: box.height };
    };
    const view = rect(scroll);
    const actionBox = rect(actions);
    const cardBox = rect(card);
    const limit = Math.min(view.bottom, actionBox.top);
    const fully = (node) => {
      const box = rect(node);
      return box.height > 8 && box.top >= view.top - 1 && box.bottom <= limit + 1;
    };
    const pills = [...stats.querySelectorAll('.complete-stat-pill')].map(fully);
    const last = rect(buttons[buttons.length - 1]);
    return {
      achievement: fully(banner),
      score: fully(score),
      stats: fully(stats),
      pills,
      actions: actionBox.top >= cardBox.top - 1 && actionBox.bottom <= cardBox.bottom + 1 && last.bottom <= cardBox.bottom + 1,
      gap: Math.round(actionBox.top - rect(stats).bottom),
    };
  });
  console.log(label, 'ws complete fit', JSON.stringify(fit));
  if (fit.missing) throw new Error(`${label} word search completion card is incomplete ${JSON.stringify(fit)}`);
  if (!fit.achievement) throw new Error(`${label} achievement is clipped on the word search card`);
  if (!fit.score) throw new Error(`${label} score is clipped on the word search card`);
  if (!fit.stats || fit.pills.some((pill) => !pill)) throw new Error(`${label} stats row is clipped above the buttons`);
  if (!fit.actions) throw new Error(`${label} word search buttons are outside the card`);
  const reached = await page.evaluate(() => {
    const scroll = document.querySelector('.ws-finish .complete-scroll');
    if (!scroll) return false;
    scroll.scrollTop = scroll.scrollHeight;
    const last = scroll.lastElementChild;
    if (!last) return false;
    const view = scroll.getBoundingClientRect();
    const item = last.getBoundingClientRect();
    const ok = item.bottom <= view.bottom + 2 && item.top < view.bottom;
    scroll.scrollTop = 0;
    return ok;
  });
  if (!reached) throw new Error(`${label} word search completion card cannot scroll to the end`);
}

async function flow(browser, { name, viewport, dark }) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await context.newPage();
  await seed(page);
  const date = todayString();
  await openHome(page, dark);
  await assertHubAlign(page, name);
  await assertAccent(page, name, dark);
  await assertGradientContrast(page, '.home-daily-btn:not(.is-done)', `${name} daily card`);
  await assertGradientContrast(page, '.home-review-go', `${name} hub play`);
  const science = page.locator('.seasonal-announce .btn-primary');
  if ((await science.innerText()).trim() !== 'Play Science') {
    throw new Error(`${name} Play Science missing: ${await science.innerText()}`);
  }
  await assertGradientContrast(page, '.seasonal-announce .btn-primary', `${name} play science`);
  const homeBar = await reviewBar(page);
  if (!homeBar) throw new Error(`${name} review bar missing on the hub`);
  assertSlop(await slop(page, '.review-unlock', '::before'), `${name} review checkbox`);
  if (await page.locator('.bottom-nav').isHidden()) throw new Error(`${name} hub nav is hidden`);
  await shot(page, `${name}-home.png`);
  await assertClearance(page, `${name} home`);
  await shot(page, `${name}-home-bottom.png`);

  await clickClear(page, page.locator('.home-archive-card'));
  await page.locator('.archive-screen').waitFor();
  if ((await page.locator('.archive-screen .daily-calendar').count()) < 1) {
    throw new Error(`${name} daily calendar missing`);
  }
  await assertClearance(page, `${name} daily calendar`);
  await shot(page, `${name}-archive.png`);
  await page.locator('.archive-back').click();
  await page.locator('.home-daily-btn').waitFor();

  await page.locator('.bottom-nav').getByRole('button', { name: 'Stats' }).click();
  await page.locator('[data-time-spread]').waitFor();
  if ((await page.locator('.daily-calendar').count()) < 1) throw new Error(`${name} stats daily calendar missing`);
  await shot(page, `${name}-stats.png`);
  const times = await page.evaluate(() => {
    const read = (label) => [...document.querySelectorAll(`[data-time-game="${label}"] .time-bar-count`)].map((node) => Number(node.textContent));
    return {
      word: read('Word search'),
      phrase: read('Phrase Flip'),
      crossword: read('Crossword'),
      badge: Boolean(document.querySelector('[data-xw-no-reveals]')),
    };
  });
  console.log(name, 'times', JSON.stringify(times));
  if (times.word.join(',') !== '0,0,0,0') throw new Error(`${name} word search times ${times.word}`);
  if (times.phrase[0] < 1 || times.phrase[1] < 1 || times.phrase[2] !== 0 || times.phrase[3] < 1) {
    throw new Error(`${name} phrase buckets ${times.phrase}`);
  }
  if (times.crossword[0] < 1 || times.crossword[1] < 1 || times.crossword[2] !== 0) {
    throw new Error(`${name} crossword buckets ${times.crossword}`);
  }
  if (!times.badge) throw new Error(`${name} midi no-reveals row missing in stats`);
  await assertClearance(page, `${name} stats`);
  await shot(page, `${name}-stats-bottom.png`);

  await page.locator('.bottom-nav').getByRole('button', { name: 'Settings' }).click();
  await page.locator('.difficulty-grid').waitFor();
  await assertDifficultyGrid(page, name);
  await shot(page, `${name}-settings.png`);
  const short = page.locator('.word-length-options .mode-btn', { hasText: 'Short' });
  if ((await short.count()) < 1) throw new Error(`${name} Short word-length card missing`);
  await assertClearance(page, `${name} settings`);
  await shot(page, `${name}-settings-bottom.png`);
  await clickClear(page, page.locator('.settings-action-row', { hasText: 'See Plus' }));
  await page.locator('.plus-screen').waitFor();
  const plusNav = await page.evaluate(() => ({
    active: document.querySelectorAll('.nav-item.active').length,
    indicator: document.querySelectorAll('.nav-indicator').length,
  }));
  console.log(name, 'plus nav', JSON.stringify(plusNav));
  if (plusNav.active !== 0 || plusNav.indicator !== 0) throw new Error(`${name} Plus highlights a tab`);
  await assertClearance(page, `${name} plus`);
  await shot(page, `${name}-plus.png`);
  await page.locator('.plus-top .btn-icon-only').click();
  await page.locator('.difficulty-grid').waitFor();

  await page.locator('.bottom-nav').getByRole('button', { name: 'Puzzles' }).click();
  await page.locator('.puzzle-tab-panel').waitFor();
  await assertClearance(page, `${name} categories`);
  await shot(page, `${name}-categories.png`);
  await page.getByRole('tab', { name: 'Packs' }).click();
  await page.locator('.pack-cover-card').first().waitFor();
  await assertClearance(page, `${name} packs`);
  await shot(page, `${name}-packs.png`);
  await page.getByRole('tab', { name: 'Atlas' }).click();
  await page.locator('.atlas-embedded, .atlas-legend-row, .atlas-node').first().waitFor();
  await assertClearance(page, `${name} atlas`);
  await shot(page, `${name}-atlas.png`);

  await page.locator('.bottom-nav').getByRole('button', { name: 'Home' }).click();
  await page.locator('[data-game-switcher]').waitFor();
  await page.locator('[data-games-crossword]').click();
  await page.locator('[data-xw-hub]').waitFor();
  await assertSizePicker(page, name);
  if ((await page.locator('[data-xw-hub] [data-xw-no-reveals]').count()) < 1) {
    throw new Error(`${name} midi no-reveals badge missing on the hub`);
  }
  const playBg = await page.evaluate(() => getComputedStyle(document.querySelector('[data-xw-play-daily]')).backgroundImage);
  if (/212,\s*165,\s*116|d4a574/i.test(playBg)) throw new Error(`${name} crossword Play still uses tan`);
  await assertGradientContrast(page, '[data-xw-hub] .wheel-action', `${name} crossword hub play`);
  await shot(page, `${name}-xw-hub.png`);

  await page.locator('[data-xw-play-daily]').click();
  await page.locator('[data-xw-play]').waitFor();
  await dismissHowTo(page);
  await assertNavHidden(page, `${name} crossword`);
  const playBar = await reviewBar(page);
  const blocked = await page.evaluate(() => {
    const cell = document.querySelector('.xw-cell.is-black');
    const open = document.querySelector('.xw-cell:not(.is-black):not(.is-selected):not(.is-word):not(.is-check)');
    if (!cell || !open) return null;
    const bg = getComputedStyle(cell).backgroundColor;
    const openBg = getComputedStyle(open).backgroundColor;
    return { count: document.querySelectorAll('.xw-cell.is-black').length, bg, openBg };
  });
  console.log(name, 'blocked', JSON.stringify(blocked));
  if (!blocked || blocked.count < 1) throw new Error(`${name} crossword has no blocked cells`);
  if (dark && blocked.bg !== 'rgb(5, 5, 7)') throw new Error(`${name} blocked cell is ${blocked.bg}`);
  if (dark && blocked.openBg !== 'rgb(52, 50, 66)') throw new Error(`${name} open cell is ${blocked.openBg}`);
  await shot(page, `${name}-xw-grid.png`);

  await page.locator('[data-xw-reveal]').click();
  await page.locator('.xw-reveal-menu').waitFor();
  const menu = await page.evaluate(() => {
    const grid = document.querySelector('.xw-grid')?.getBoundingClientRect();
    const pop = document.querySelector('.xw-reveal-menu')?.getBoundingClientRect();
    const puzzle = document.querySelector('[data-xw-reveal-puzzle]')?.getBoundingClientRect();
    if (!grid || !pop || !puzzle) return null;
    return {
      gridBottom: Math.round(grid.bottom),
      menuTop: Math.round(pop.top),
      menuH: Math.round(pop.height),
      puzzleH: Math.round(puzzle.height),
      puzzleBottom: Math.round(puzzle.bottom),
    };
  });
  console.log(name, 'reveal menu', JSON.stringify(menu));
  if (!menu) throw new Error(`${name} reveal menu missing`);
  if (menu.menuTop < menu.gridBottom - 1) throw new Error(`${name} reveal menu covers the grid`);
  if (menu.menuH < 40 || menu.puzzleH < 20) throw new Error(`${name} reveal menu is clipped`);
  if (menu.puzzleBottom > viewport.height - 4) throw new Error(`${name} reveal Puzzle item is off screen`);
  await shot(page, `${name}-reveal-menu.png`);

  await page.locator('[data-xw-reveal-puzzle]').click();
  await page.locator('[data-xw-outcome="revealed"]').waitFor({ timeout: 8000 });
  await assertGradientContrast(page, '[data-xw-complete] .btn-complete-primary', `${name} crossword completion`);
  const headline = (await page.locator('[data-xw-complete] h2').innerText()).trim();
  const cardText = await page.locator('[data-xw-complete]').innerText();
  if (headline !== 'Revealed') throw new Error(`${name} crossword headline is ${headline}`);
  if (cardText.includes('New personal best') || /\bStreak\b/.test(cardText)) {
    throw new Error(`${name} revealed card still awards a solve: ${cardText}`);
  }
  await page.waitForFunction((today) => {
    const raw = localStorage.getItem('wordseek-crossword-v1');
    if (!raw) return false;
    const state = JSON.parse(raw);
    return state.clears?.[`daily:${today}`]?.outcome === 'revealed';
  }, date);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('wordseek-crossword-v1')));
  if (stored.stats.solved !== 1 || stored.stats.bestDailyMs !== 50000) {
    throw new Error(`${name} reveal changed solve stats ${JSON.stringify(stored.stats)}`);
  }
  await shot(page, `${name}-xw-revealed.png`);
  const secondary = await slop(page, '.btn-complete-secondary', '::after');
  assertSlop(secondary, `${name} crossword secondary`);

  await page.locator('[data-xw-complete]').getByRole('button', { name: 'Home' }).click();
  await page.locator('[data-game-switcher]').waitFor();
  await page.locator('[data-games-phrase]').click();
  await page.locator('[data-pf-hub], [data-pf-play-daily]').first().waitFor();
  await assertGradientContrast(page, '[data-pf-hub] .wheel-action', `${name} phrase hub play`);
  await page.locator('[data-pf-play-daily]').click();
  await page.locator('[data-pf-play]').waitFor();
  await dismissHowTo(page);
  await assertNavHidden(page, `${name} phrase`);
  const phraseBar = await reviewBar(page);
  console.log(name, 'review bars', JSON.stringify({ homeBar, playBar, phraseBar }));
  if (!playBar || !phraseBar) throw new Error(`${name} review bar missing in play`);
  almost(homeBar.h, playBar.h, 1, `${name} crossword review bar height`);
  almost(homeBar.h, phraseBar.h, 1, `${name} phrase review bar height`);
  almost(homeBar.chip, playBar.chip, 1, `${name} crossword review chip`);
  almost(homeBar.chip, phraseBar.chip, 1, `${name} phrase review chip`);
  await shot(page, `${name}-phrase.png`);

  const phrase = phraseSolveLetters(date);
  await assertGradientContrast(page, '[data-pf-solve]', `${name} solve`);
  await page.locator('[data-pf-solve]').click();
  for (const letter of phrase.letters) {
    await page.locator(`[data-pf-key="${letter}"]`).click();
  }
  await page.locator('[data-pf-check]').click();
  await page.locator('[data-pf-complete]').waitFor({ timeout: 8000 });
  const phraseHeadline = (await page.locator('[data-pf-complete] h2').innerText()).trim();
  if (phraseHeadline !== 'Puzzle complete') throw new Error(`${name} phrase headline is ${phraseHeadline}`);
  const letterStat = await page.evaluate(() => {
    const pill = [...document.querySelectorAll('[data-pf-complete] .complete-stat-pill')].find((node) =>
      node.querySelector('.complete-stat-pill-lbl')?.textContent?.trim() === 'Letters called');
    if (!pill) return null;
    return pill.querySelector('.complete-stat-pill-val')?.textContent?.trim() ?? '';
  });
  console.log(name, 'phrase letters called', letterStat);
  if (letterStat !== '0') throw new Error(`${name} instant solve shows ${letterStat} letters called`);
  await assertGradientContrast(page, '[data-pf-complete] .btn-complete-primary', `${name} phrase completion`);
  await shot(page, `${name}-phrase-finish.png`);

  await page.locator('[data-pf-complete]').getByRole('button', { name: 'Home' }).click();
  await page.locator('[data-game-switcher]').waitFor();
  await page.locator('[data-games-word-search]').click();
  await page.locator('.home-daily-btn').waitFor();
  await page.locator('.home-daily-btn').click();
  await page.locator('.grid-board').waitFor();
  await dismissHowTo(page);
  const hint = page.locator('.swipe-hint-dismiss');
  if ((await hint.count()) > 0 && (await hint.isVisible().catch(() => false))) {
    assertSlop(await slop(page, '.swipe-hint-dismiss', '::before'), `${name} swipe dismiss`);
    await hint.click();
  }
  await assertNavHidden(page, `${name} word search`);
  const hintStyle = await page.evaluate(() => {
    const button = document.querySelector('.btn-hint-v2');
    if (!button) return null;
    const style = getComputedStyle(button);
    return { radius: style.borderRadius, font: style.fontFamily };
  });
  console.log(name, 'hint', JSON.stringify(hintStyle));
  if (!hintStyle) throw new Error(`${name} hint button missing`);
  if (!hintStyle.radius.startsWith('11px')) throw new Error(`${name} hint radius is ${hintStyle.radius}`);
  if (!hintStyle.font.toLowerCase().includes('sora')) throw new Error(`${name} hint font is ${hintStyle.font}`);
  const peek = await slop(page, '.word-peek-chip', '::before');
  if (peek) assertSlop(peek, `${name} peek chip`);
  const rule = await page.evaluate(() => {
    let favorite = false;
    let peekRule = false;
    for (const sheet of document.styleSheets) {
      let rules;
      try {
        rules = sheet.cssRules;
      } catch {
        continue;
      }
      for (const item of rules) {
        const text = item.selectorText ?? '';
        const sized = item.style?.width === '44px' && item.style?.height === '44px';
        if (text.includes('.fav-btn::before') && sized) favorite = true;
        if (text.includes('.word-peek-chip::before') && sized) peekRule = true;
      }
    }
    return favorite && peekRule;
  });
  if (!rule) throw new Error(`${name} favorite or peek hit slop rule missing`);
  await shot(page, `${name}-word-search.png`);

  const daily = generateDailyPuzzle(date);
  console.log(name, 'daily words', daily.words.length, 'grid', daily.gridSize);
  await solveWordSearch(page, daily);
  await assertAchievementVisible(page, name);
  if (name.startsWith('phone')) await assertWordSearchComplete(page, name);
  const outcome = await page.locator('[data-ws-outcome]').getAttribute('data-ws-outcome');
  if (outcome !== 'solved') throw new Error(`${name} word search outcome is ${outcome}`);
  await assertGradientContrast(page, '.game-complete-overlay .btn-complete-primary', `${name} word search completion`);
  await shot(page, `${name}-ws-complete.png`);
  await context.close();
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  const server = await serveDist();
  const browser = await chromium.launch();
  try {
    const specs = [
      { name: 'phone-light', viewport: { width: 390, height: 844 }, dark: false },
      { name: 'phone-dark', viewport: { width: 390, height: 844 }, dark: true },
      { name: 'desktop-light', viewport: { width: 1440, height: 900 }, dark: false },
      { name: 'desktop-dark', viewport: { width: 1440, height: 900 }, dark: true },
    ];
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
