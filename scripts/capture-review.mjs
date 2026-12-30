import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const outDir = '/opt/cursor/artifacts/2.13.0';
mkdirSync(outDir, { recursive: true });

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(url) {
  const start = Date.now();
  while (Date.now() - start < 20000) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      /* retry */
    }
    await wait(150);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

const plus = spawn('npx', ['--no-install', 'tsx', 'scripts/plus-local-server.ts'], {
  env: {
    ...process.env,
    PLUS_PORT: '8787',
    PUBLIC_APP_URL: 'http://127.0.0.1:4174/word-search/',
  },
  stdio: 'ignore',
  detached: true,
});
const review = spawn('npx', ['--no-install', 'vite', '--host', '127.0.0.1', '--port', '4174', '--strictPort'], {
  env: { ...process.env, VITE_PLUS_API_URL: 'http://127.0.0.1:8787' },
  stdio: 'ignore',
  detached: true,
});

try {
  await waitFor('http://127.0.0.1:8787/health');
  await waitFor('http://127.0.0.1:4174/word-search/');
  const browser = await chromium.launch();
  const shots = [
    { name: 'plus-screen', path: '/word-search/?plus=1&open=plus' },
    { name: 'settings-review', path: '/word-search/?plus=1', settings: true },
    { name: 'terms-review', path: '/word-search/?plus=1', terms: true },
    { name: 'privacy-review', path: '/word-search/?plus=1', privacy: true },
  ];

  for (const width of [390, 1280]) {
    for (const theme of ['light', 'dark']) {
      for (const shot of shots) {
        const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 800 } });
        await page.addInitScript(
          ({ light }) => {
            const key = 'lexis-app-state-v2';
            const raw = localStorage.getItem(key);
            const parsed = raw ? JSON.parse(raw) : { settings: {} };
            parsed.settings = { ...(parsed.settings ?? {}), lightBackground: light };
            localStorage.setItem(key, JSON.stringify(parsed));
          },
          { light: theme === 'light' },
        );
        await page.goto(`http://127.0.0.1:4174${shot.path}`);
        if (shot.settings || shot.terms || shot.privacy) {
          await page.getByRole('button', { name: 'Settings' }).click();
        }
        if (shot.terms) await page.getByRole('button', { name: 'Terms draft' }).click();
        if (shot.privacy) await page.getByRole('button', { name: 'Privacy draft' }).click();
        if (shot.name === 'plus-screen') {
          await page.getByRole('button', { name: /Unlock Plus|Restore purchase/ }).first().waitFor();
        }
        await page.waitForTimeout(900);
        await page.screenshot({
          path: `${outDir}/${shot.name}-${width}-${theme}.png`,
          fullPage: true,
        });
        await page.close();
      }
    }
  }

  const production = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await production.goto('http://127.0.0.1:4174/word-search/');
  await production.getByRole('button', { name: 'Settings' }).click();
  await production.getByRole('heading', { name: 'Settings' }).waitFor();
  await production.waitForTimeout(900);
  await production.screenshot({ path: `${outDir}/settings-production-390-light.png`, fullPage: true });
  await production.close();
  await browser.close();
  console.log(`saved review screens to ${outDir}`);
} finally {
  for (const child of [plus, review]) {
    child.kill('SIGTERM');
    if (child.pid) {
      try {
        process.kill(-child.pid, 'SIGTERM');
      } catch {
        /* already gone */
      }
    }
  }
}
