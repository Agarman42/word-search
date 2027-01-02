import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';

const root = new URL('..', import.meta.url).pathname;
const port = 4198;
const outDir = join(root, 'proof/yearly');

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

async function dismissHowTo(page) {
  const card = page.locator('[data-howto]');
  if ((await card.count()) > 0 && (await card.isVisible().catch(() => false))) {
    await card.getByRole('button', { name: 'Got it' }).click();
    await card.waitFor({ state: 'detached' });
  }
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
  await page.screenshot({ path: file, fullPage: true });
  console.log(file);
}

async function capture(browser, theme, size) {
  const context = await browser.newContext({
    viewport: size === 'phone' ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    colorScheme: theme,
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${port}/word-search/?plus=1`, { waitUntil: 'networkidle' });
  await page.locator('[data-game-switcher]').waitFor();
  await page.waitForFunction(() => document.fonts.ready.then(() => true));
  const version = await page.locator('.version-footer').innerText();
  if (!version.includes('2.24.0')) throw new Error(`Version footer missing 2.24.0: ${version}`);
  await dismissHowTo(page);
  if (theme === 'dark') {
    await page.getByRole('button', { name: 'Switch to dark background' }).click();
    await page.locator('html.theme-dark').waitFor();
  }

  await page.locator('.bottom-nav').getByRole('button', { name: 'Settings' }).click();
  await page.locator('[aria-label="Crossword settings"]').waitFor();
  await page.locator('[aria-label="Phrase Flip settings"]').waitFor();
  await shot(page, `settings-${theme}-${size}.png`);
  await page.locator('[aria-label="Phrase Flip settings"]').scrollIntoViewIfNeeded();
  await shot(page, `settings-games-${theme}-${size}.png`);

  await page.locator('.settings-action-row', { hasText: 'See Plus' }).click();
  await page.locator('.plus-screen').waitFor();
  await page.getByRole('option', { name: /All Access/ }).waitFor();
  await page.getByRole('button', { name: /Unlock Plus/ }).scrollIntoViewIfNeeded();
  await shot(page, `paywall-${theme}-${size}.png`);

  await page.getByRole('button', { name: /Unlock Plus/ }).click();
  await page.getByText('Plus is on for this device').waitFor();
  await page.getByRole('button', { name: 'Manage or cancel' }).click();
  await page.getByRole('heading', { name: 'Manage Plus' }).waitFor();
  await page.getByRole('button', { name: 'Open billing portal' }).waitFor();
  await shot(page, `manage-${theme}-${size}.png`);
  await context.close();
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  const server = await serveDist();
  const browser = await chromium.launch();
  try {
    for (const theme of ['light', 'dark']) {
      for (const size of ['phone', 'desktop']) {
        await capture(browser, theme, size);
      }
    }
    console.log('yearly screenshots saved');
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
