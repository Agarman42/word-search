import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';
import { PLUS_PRICE_CENTS } from '../src/lib/plus/offerConfig.ts';

const root = new URL('..', import.meta.url).pathname;
const plusPort = 8787;
const previewPort = 4173;
const reviewPort = 4174;

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok || response.status === 404) return;
    } catch {
      /* retry */
    }
    await wait(150);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function start(command, args, env = {}) {
  const child = spawn(command, args, {
    cwd: root,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });
  child.stdout.on('data', (chunk) => process.stdout.write(chunk));
  child.stderr.on('data', (chunk) => process.stderr.write(chunk));
  return child;
}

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
    }[extname(file)] ?? 'application/octet-stream'
  );
}

function serveDist(port) {
  const dist = join(root, 'dist');
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
    let path = url.pathname.replace(/^\/word-search/, '') || '/';
    if (path.endsWith('/')) path += 'index.html';
    const file = join(dist, path);
    const fallback = join(dist, 'index.html');
    const target = existsSync(file) ? file : fallback;
    res.setHeader('Content-Type', contentType(target));
    res.end(readFileSync(target));
  });
  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

async function sign(secret, payload, timestamp) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${timestamp}.${payload}`));
  const hex = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `t=${timestamp},v1=${hex}`;
}

async function postWebhook(secret, event, timestamp = Math.floor(Date.now() / 1000), signature) {
  const payload = JSON.stringify(event);
  const header = signature ?? (await sign(secret, payload, timestamp));
  return fetch(`http://127.0.0.1:${plusPort}/v1/webhooks/stripe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Stripe-Signature': header },
    body: payload,
  });
}

function paidEvent(id, sessionId, extra = {}) {
  return {
    id,
    type: 'checkout.session.completed',
    livemode: false,
    data: {
      object: {
        id: sessionId,
        amount_total: PLUS_PRICE_CENTS,
        currency: 'usd',
        payment_status: 'paid',
        livemode: false,
        payment_intent: `pi_${sessionId}`,
        customer_details: { email: 'restore-proof@example.com' },
        metadata: { product: 'wordseek_plus' },
        ...extra,
      },
    },
  };
}

async function main() {
  const children = [];
  const servers = [];
  const webhookSecret = 'whsec_proof_local_only';
  try {
    const plus = start('npx', ['--no-install', 'tsx', 'scripts/plus-local-server.ts'], {
      PLUS_PORT: String(plusPort),
      STRIPE_WEBHOOK_SECRET: webhookSecret,
      ENTITLEMENT_SIGNING_KEY: 'proof_signing_key_local_only',
      EMAIL_PEPPER: 'proof_pepper_local_only',
      PUBLIC_APP_URL: `http://127.0.0.1:${reviewPort}/word-search/`,
    });
    children.push(plus);
    await waitFor(`http://127.0.0.1:${plusPort}/health`);

    const forged = await postWebhook(webhookSecret, paidEvent('evt_forged', 'cs_forged'), undefined, 't=1,v1=00');
    if (forged.status !== 400) throw new Error('forged webhook was not rejected');

    const replayed = await postWebhook(
      webhookSecret,
      paidEvent('evt_replay', 'cs_replay'),
      Math.floor(Date.now() / 1000) - 1000,
    );
    if (replayed.status !== 400) throw new Error('replayed webhook was not rejected');

    const live = await postWebhook(webhookSecret, { ...paidEvent('evt_live', 'cs_live'), livemode: true });
    if (live.status !== 400) throw new Error('live event was not rejected');

    const unpaid = await postWebhook(
      webhookSecret,
      paidEvent('evt_unpaid', 'cs_unpaid', { payment_status: 'unpaid' }),
    );
    const unpaidBody = await unpaid.json();
    if (unpaid.status !== 200 || unpaidBody.applied !== false || unpaidBody.reason !== 'unpaid') {
      throw new Error(`unpaid session was granted: ${unpaid.status} ${JSON.stringify(unpaidBody)}`);
    }

    const wrong = await postWebhook(
      webhookSecret,
      paidEvent('evt_wrong', 'cs_wrong', { amount_total: 100 }),
    );
    const wrongBody = await wrong.json();
    if (wrongBody.applied !== false || wrongBody.reason !== 'wrong_amount') {
      throw new Error('wrong amount was granted');
    }

    const created = await fetch(`http://127.0.0.1:${plusPort}/v1/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        successUrl: `http://127.0.0.1:${reviewPort}/word-search/?plus=1&checkout=success`,
        cancelUrl: `http://127.0.0.1:${reviewPort}/word-search/?plus=1&checkout=cancel`,
        plan: 'word-search',
      }),
    }).then((response) => response.json());
    if (!created.sessionId || !created.confirmNonce) throw new Error('checkout did not return a confirm nonce');

    const missingNonce = await fetch(`http://127.0.0.1:${plusPort}/v1/checkout/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: created.sessionId }),
    });
    if (missingNonce.status !== 400) throw new Error('confirm without nonce was accepted');

    const foreign = await postWebhook(webhookSecret, paidEvent('evt_foreign', 'cs_foreign_499'));
    const foreignBody = await foreign.json();
    if (foreignBody.reason !== 'unknown_session') throw new Error('foreign session was granted');

    const paid = await postWebhook(webhookSecret, paidEvent('evt_paid', created.sessionId));
    const duplicate = await postWebhook(webhookSecret, paidEvent('evt_paid', created.sessionId));
    const paidBody = await paid.json();
    const duplicateBody = await duplicate.json();
    if (!paidBody.applied || !duplicateBody.duplicate) {
      throw new Error(`paid or duplicate handling failed: ${JSON.stringify({ paidBody, duplicateBody })}`);
    }

    const refund = await postWebhook(webhookSecret, {
      id: 'evt_refund',
      type: 'charge.refunded',
      livemode: false,
      data: {
        object: {
          amount: PLUS_PRICE_CENTS,
          amount_refunded: PLUS_PRICE_CENTS,
          refunded: true,
          payment_intent: `pi_${created.sessionId}`,
        },
      },
    });
    const refundBody = await refund.json();
    if (refundBody.reason !== 'revoked') throw new Error('full refund did not revoke');

    const checkout = await fetch(`http://127.0.0.1:${plusPort}/v1/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        successUrl: `http://127.0.0.1:${reviewPort}/word-search/?plus=1&checkout=success`,
        cancelUrl: `http://127.0.0.1:${reviewPort}/word-search/?plus=1&checkout=cancel`,
        plan: 'word-search',
        amount: 1,
      }),
    });
    const checkoutBody = await checkout.json();
    if (!checkout.ok || checkoutBody.amountCents !== PLUS_PRICE_CENTS) {
      throw new Error(`client amount changed the price: ${checkout.status} ${JSON.stringify(checkoutBody)}`);
    }

    servers.push(await serveDist(previewPort));
    const review = start('npx', ['--no-install', 'vite', '--host', '127.0.0.1', '--port', String(reviewPort), '--strictPort'], {
      VITE_PLUS_API_URL: `http://127.0.0.1:${plusPort}`,
    });
    children.push(review);
    await waitFor(`http://127.0.0.1:${reviewPort}/word-search/`);

    const browser = await chromium.launch();
    const production = await browser.newPage();
    await production.goto(`http://127.0.0.1:${previewPort}/word-search/`);
    await production.getByRole('button', { name: 'Settings' }).click();
    const productionSettings = await production.locator('body').innerText();
    if (/\bPlus\b/.test(productionSettings) || productionSettings.includes('$4.99') || /refund/i.test(productionSettings)) {
      throw new Error('production Settings leaked Plus commerce copy');
    }
    await production.getByRole('button', { name: 'Terms draft' }).click();
    const productionTerms = await production.locator('body').innerText();
    if (/\bPlus\b/.test(productionTerms) || productionTerms.includes('$4.99') || /refund/i.test(productionTerms)) {
      throw new Error('production terms leaked Plus commerce copy');
    }

    const buyer = await browser.newContext();
    const buyerPage = await buyer.newPage();
    await buyerPage.goto(`http://127.0.0.1:${reviewPort}/word-search/?plus=1&open=plus`);
    await buyerPage.getByRole('button', { name: /Unlock Plus/ }).click();
    await buyerPage.waitForURL(/local\/checkout/);
    await buyerPage.locator('input[name="email"]').fill('restore-proof@example.com');
    await buyerPage.getByRole('button', { name: /Pay/ }).click();
    await buyerPage.waitForURL(/checkout=success|word-search/);
    await buyerPage.waitForTimeout(800);
    const unlocked = await buyerPage.locator('body').innerText();
    if (!/Plus is on for this device|Plus is unlocked|Unlocked/.test(unlocked)) {
      await buyerPage.goto(`http://127.0.0.1:${reviewPort}/word-search/?plus=1&open=plus`);
      const again = await buyerPage.locator('body').innerText();
      if (!/Plus is on for this device/.test(again)) throw new Error('buyer device did not unlock Plus');
    }

    const restoreStart = await fetch(`http://127.0.0.1:${plusPort}/v1/restore/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'restore-proof@example.com' }),
    });
    const restoreMessage = await restoreStart.json();
    const unknown = await fetch(`http://127.0.0.1:${plusPort}/v1/restore/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'missing-proof@example.com' }),
    });
    const unknownMessage = await unknown.json();
    if (JSON.stringify(restoreMessage) !== JSON.stringify(unknownMessage)) {
      throw new Error('restore responses differed by email');
    }
    let restoreUrl = '';
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const mailbox = await fetch(`http://127.0.0.1:${plusPort}/local/mailbox`).then((response) => response.json());
      restoreUrl = mailbox.entries.at(-1)?.restoreUrl ?? '';
      if (restoreUrl) break;
      await wait(100);
    }
    if (!restoreUrl) throw new Error('local mailbox did not receive a restore link');

    const other = await browser.newContext();
    const otherPage = await other.newPage();
    await otherPage.goto(restoreUrl);
    await otherPage.waitForTimeout(800);
    await otherPage.goto(`http://127.0.0.1:${reviewPort}/word-search/?plus=1&open=plus`);
    const restored = await otherPage.locator('body').innerText();
    if (!/Plus is on for this device/.test(restored)) {
      throw new Error('second browser context did not restore Plus');
    }

    await browser.close();
    console.log('proof checks passed');
  } finally {
    for (const child of children) {
      child.kill('SIGTERM');
      if (child.pid) {
        try {
          process.kill(-child.pid, 'SIGTERM');
        } catch {
          /* process group may already be gone */
        }
      }
    }
    for (const server of servers) server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
