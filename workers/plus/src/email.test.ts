import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PLUS_PRICE_CENTS } from '../../../src/lib/plus/offerConfig.ts';
import { hashEmail } from './crypto.ts';
import {
  DEFAULT_RESEND_FROM,
  RESEND_API_URL,
  RESEND_USER_AGENT,
  RESTORE_EMAIL_SUBJECT,
  createResendEmailSender,
  emailSenderForDeployedEnv,
  failClosedEmailSender,
} from './email.ts';
import { RESTORE_GENERIC_MESSAGE } from './handler.ts';
import deployedWorker, { type Env } from './index.ts';
import { createLocalMailboxSender } from './local.ts';
import { MemoryPlusStore, SqlPlusStore, type SqlDatabase, type SqlStatement } from './store.ts';

const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as {
  DatabaseSync: new (path: string) => {
    exec(sql: string): void;
    prepare(sql: string): {
      get(...params: unknown[]): unknown;
      run(...params: unknown[]): unknown;
      all(...params: unknown[]): unknown[];
    };
  };
};

const WEBHOOK_SECRET = 'whsec_test_local_fixture';
const SIGNING_KEY = 'entitlement_test_fixture';
const PEPPER = 'email_pepper_test_fixture';
const RESEND_KEY = 're_test_fixture';
const BUYER = 'buyer@example.com';

class NodeSqlite implements SqlDatabase {
  constructor(private readonly db: InstanceType<typeof DatabaseSync>) {}

  prepare(sql: string): SqlStatement {
    const statement = this.db.prepare(sql);
    let params: unknown[] = [];
    const wrapped: SqlStatement = {
      bind: (...next: unknown[]) => {
        params = next;
        return wrapped;
      },
      first: async <T>() => (statement.get(...params) as T | undefined) ?? null,
      run: async () => statement.run(...params),
      all: async <T>() => ({ results: statement.all(...params) as T[] }),
    };
    return wrapped;
  }
}

function openStore(): SqlPlusStore {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../schema.sql'), 'utf8'));
  return new SqlPlusStore(new NodeSqlite(sqlite));
}

function deployedEnv(store: SqlPlusStore, extra: Partial<Env> = {}): Env {
  return {
    DB: storeDb(store),
    STRIPE_SECRET_KEY: 'sk_test_fixture',
    STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
    ENTITLEMENT_SIGNING_KEY: SIGNING_KEY,
    EMAIL_PEPPER: PEPPER,
    PUBLIC_APP_URL: 'https://agarman42.github.io/word-search/',
    ...extra,
  };
}

function storeDb(store: SqlPlusStore): SqlDatabase {
  return (store as unknown as { db: SqlDatabase }).db;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Resend restore email', () => {
  it('posts the restore link to Resend without purchase details', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const sender = createResendEmailSender({
      apiKey: RESEND_KEY,
      fetchImpl: async (url, init) => {
        calls.push({ url: String(url), init: init ?? {} });
        return new Response(JSON.stringify({ id: 'email_test_1' }), { status: 200 });
      },
    });
    const restoreUrl = 'https://agarman42.github.io/word-search/?plus=1&restore=abc123';
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await sender.sendRestoreLink(BUYER, restoreUrl);

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(RESEND_API_URL);
    expect(calls[0].init.method).toBe('POST');
    const headers = new Headers(calls[0].init.headers);
    expect(headers.get('Authorization')).toBe(`Bearer ${RESEND_KEY}`);
    expect(headers.get('User-Agent')).toBe(RESEND_USER_AGENT);
    expect(headers.get('Content-Type')).toContain('application/json');
    const body = JSON.parse(String(calls[0].init.body)) as {
      from: string;
      to: string;
      subject: string;
      text: string;
      html: string;
    };
    expect(body.from).toBe(DEFAULT_RESEND_FROM);
    expect(body.to).toBe(BUYER);
    expect(body.subject).toBe(RESTORE_EMAIL_SUBJECT);
    expect(body.subject).not.toMatch(/\$|4\.99|receipt|purchase|refund/i);
    expect(body.text).toBe(restoreUrl);
    expect(body.html).toContain(restoreUrl.replaceAll('&', '&amp;'));
    expect(body.text).not.toContain(BUYER);
    expect(body.html).not.toContain(BUYER);
    expect(JSON.stringify(body)).not.toContain(RESEND_KEY);
    expect(log).not.toHaveBeenCalled();
    expect(errorLog).not.toHaveBeenCalled();
  });

  it('uses a configured sender address when one is provided', async () => {
    let payload: { from?: string } = {};
    const sender = emailSenderForDeployedEnv(
      { RESEND_API_KEY: RESEND_KEY, RESEND_FROM: 'WordSeek <restore@example.com>' },
      async (_url, init) => {
        payload = JSON.parse(String(init?.body)) as { from?: string };
        return new Response('{}', { status: 200 });
      },
    );
    await sender.sendRestoreLink(BUYER, 'https://agarman42.github.io/word-search/?plus=1&restore=abc');
    expect(payload.from).toBe('WordSeek <restore@example.com>');
  });

  it('treats a non-success Resend response as a send failure without leaking the body', async () => {
    const sender = createResendEmailSender({
      apiKey: RESEND_KEY,
      fetchImpl: async () =>
        new Response(JSON.stringify({ message: `${BUYER} ${RESEND_KEY}` }), { status: 422 }),
    });
    await expect(
      sender.sendRestoreLink(BUYER, 'https://agarman42.github.io/word-search/?plus=1&restore=secret-token'),
    ).rejects.toThrow('email_send_failed');
    try {
      await sender.sendRestoreLink(BUYER, 'https://agarman42.github.io/word-search/?plus=1&restore=secret-token');
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      expect(message).toBe('email_send_failed');
      expect(message).not.toContain(BUYER);
      expect(message).not.toContain(RESEND_KEY);
      expect(message).not.toContain('secret-token');
    }
  });

  it('fails closed when the Resend key is missing and still serves health, checkout, and webhooks', async () => {
    const store = openStore();
    const env = deployedEnv(store);
    expect(emailSenderForDeployedEnv(env)).toBe(failClosedEmailSender);

    const health = await deployedWorker.fetch(new Request('https://plus.example/health'), env);
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ ok: true, mode: 'test' });

    const fetchImpl = vi.fn(async (url: string) => {
      if (String(url) !== 'https://api.stripe.com/v1/checkout/sessions') {
        throw new Error(`unexpected fetch ${url}`);
      }
      return new Response(
        JSON.stringify({
          id: 'cs_test_checkout',
          url: 'https://checkout.stripe.com/c/pay/cs_test_checkout',
          livemode: false,
        }),
        { status: 200 },
      );
    });
    vi.stubGlobal('fetch', fetchImpl);
    const checkout = await deployedWorker.fetch(
      new Request('https://plus.example/v1/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          successUrl: 'https://agarman42.github.io/word-search/?plus=1&checkout=success',
          cancelUrl: 'https://agarman42.github.io/word-search/?plus=1&checkout=cancel',
          plan: 'word-search',
        }),
      }),
      env,
    );
    expect(checkout.status).toBe(200);
    expect(await checkout.json()).toMatchObject({ sessionId: 'cs_test_checkout' });

    const webhook = await deployedWorker.fetch(
      new Request('https://plus.example/v1/webhooks/stripe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Stripe-Signature': `t=${Math.floor(Date.now() / 1000)},v1=00`,
        },
        body: '{}',
      }),
      env,
    );
    expect(webhook.status).toBe(400);
    expect(await webhook.json()).toMatchObject({ error: 'forged_webhook' });

    const restore = await deployedWorker.fetch(
      new Request('https://plus.example/v1/restore/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: BUYER }),
      }),
      env,
    );
    expect(restore.status).toBe(503);
    expect(await restore.json()).toEqual({ error: 'email_sender_not_configured' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('sends a published-site restore link and keeps the generic response when Resend fails', async () => {
    const store = openStore();
    await store.grantPurchase({
      sessionId: 'cs_test_paid_1',
      paymentIntentId: 'pi_test_1',
      emailHash: await hashEmail(BUYER, PEPPER),
      amountCents: PLUS_PRICE_CENTS,
      currency: 'usd',
      status: 'paid',
      purchasedAt: Date.now(),
      refundedAt: null,
    });
    const env = deployedEnv(store, { RESEND_API_KEY: RESEND_KEY });
    const calls: Array<{ url: string; init: RequestInit }> = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      return new Response(JSON.stringify({ message: BUYER }), { status: 500 });
    });
    const pending: Promise<unknown>[] = [];
    const response = await deployedWorker.fetch(
      new Request('https://plus.example/v1/restore/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.20' },
        body: JSON.stringify({ email: BUYER }),
      }),
      env,
      {
        waitUntil(task) {
          pending.push(task);
        },
      },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, message: RESTORE_GENERIC_MESSAGE });
    await Promise.all(pending);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(RESEND_API_URL);
    const body = JSON.parse(String(calls[0].init.body)) as { subject: string; text: string; to: string };
    expect(body.to).toBe(BUYER);
    expect(body.subject).toBe(RESTORE_EMAIL_SUBJECT);
    const link = new URL(body.text);
    expect(link.origin).toBe('https://agarman42.github.io');
    expect(link.pathname).toBe('/word-search/');
    expect(link.searchParams.get('plus')).toBe('1');
    expect(link.searchParams.get('restore')).toMatch(/^[0-9a-f]{64}$/);
    expect(body.text).not.toContain(BUYER);
    expect(JSON.stringify(body)).not.toContain(RESEND_KEY);

    const mailbox = await deployedWorker.fetch(new Request('https://plus.example/local/mailbox'), env);
    const localCheckout = await deployedWorker.fetch(new Request('https://plus.example/local/checkout'), env);
    expect(mailbox.status).toBe(404);
    expect(localCheckout.status).toBe(404);
  });

  it('keeps the local mailbox sender and does not call Resend', async () => {
    const store = new MemoryPlusStore();
    const sender = createLocalMailboxSender(store);
    const fetchImpl = vi.fn();
    vi.stubGlobal('fetch', fetchImpl);
    const restoreUrl = 'http://127.0.0.1:4173/word-search/?plus=1&restore=abc123';
    await sender.sendRestoreLink(BUYER, restoreUrl);
    expect(fetchImpl).not.toHaveBeenCalled();
    const mailbox = await store.listMailbox();
    expect(mailbox).toHaveLength(1);
    expect(mailbox[0].restoreUrl).toBe(restoreUrl);
  });
});
