import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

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
import {
  ALL_ACCESS_PRICE_CENTS,
  PLUS_PRICE_CENTS,
  PLUS_PRODUCT_METADATA,
  PLUS_TOKEN_TTL_MS,
} from '../../../src/lib/plus/offerConfig.ts';
import { coversGame, planAmountCents, YEAR_MS, type PlanId } from '../../../src/lib/plus/plans.ts';
import { hashEmail, sha256Hex, signStripePayload } from './crypto.ts';
import { failClosedEmailSender } from './email.ts';
import { handlePlusRequest, RESTORE_GENERIC_MESSAGE, type PlusRuntime } from './handler.ts';
import deployedWorker from './index.ts';
import { createLocalMailboxSender, handleLocalPlusRequest } from './local.ts';
import { MemoryPlusStore, SqlPlusStore, type SqlDatabase, type SqlStatement } from './store.ts';
import { createStripeClient } from './stripe.ts';

const WEBHOOK_SECRET = 'whsec_test_local_fixture';
const SIGNING_KEY = 'entitlement_test_fixture';
const PEPPER = 'email_pepper_test_fixture';
const CONFIRM_NONCE = 'confirm_nonce_fixture';

const pendingByRuntime = new WeakMap<PlusRuntime, Promise<unknown>[]>();

function runtime(overrides: Partial<PlusRuntime> = {}): PlusRuntime {
  const store = (overrides.store as MemoryPlusStore | undefined) ?? new MemoryPlusStore();
  const pending: Promise<unknown>[] = [];
  const env: PlusRuntime = {
    store,
    stripeWebhookSecret: WEBHOOK_SECRET,
    entitlementSigningKey: SIGNING_KEY,
    emailPepper: PEPPER,
    emailSender: createLocalMailboxSender(store),
    allowLocalCheckout: true,
    deployed: false,
    publicAppUrl: 'http://127.0.0.1:4173/word-search/',
    allowedOrigins: ['http://127.0.0.1:4173', 'https://agarman42.github.io'],
    now: () => 1_700_000_000_000,
    restoreMinResponseMs: 0,
    waitUntil: (task) => {
      pending.push(task);
    },
    ...overrides,
  };
  pendingByRuntime.set(env, pending);
  return env;
}

async function flushRestore(env: PlusRuntime): Promise<void> {
  const pending = pendingByRuntime.get(env) ?? [];
  const batch = pending.splice(0, pending.length);
  await Promise.all(batch);
}

async function postJson(path: string, body: unknown, env: PlusRuntime, headers: Record<string, string> = {}) {
  return handlePlusRequest(
    new Request(`http://127.0.0.1:8787${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    }),
    env,
  );
}

async function signedWebhook(env: PlusRuntime, event: unknown, timestamp = 1_700_000_000) {
  const payload = JSON.stringify(event);
  const signature = await signStripePayload(env.stripeWebhookSecret, payload, timestamp);
  return handlePlusRequest(
    new Request('http://127.0.0.1:8787/v1/webhooks/stripe', {
      method: 'POST',
      headers: { 'Stripe-Signature': signature, 'Content-Type': 'application/json' },
      body: payload,
    }),
    env,
  );
}

async function seedSession(env: PlusRuntime, sessionId: string, nonce = CONFIRM_NONCE) {
  await env.store.saveCheckoutSession({
    sessionId,
    successUrl: 'http://127.0.0.1:4173/word-search/?plus=1&checkout=success',
    cancelUrl: 'http://127.0.0.1:4173/word-search/?plus=1&checkout=cancel',
    amountCents: PLUS_PRICE_CENTS,
    currency: 'usd',
    status: 'open',
    confirmNonceHash: await sha256Hex(nonce),
    createdAt: 1_700_000_000_000,
  });
}

function paidEvent(overrides: Record<string, unknown> = {}) {
  return {
    id: 'evt_paid_1',
    type: 'checkout.session.completed',
    livemode: false,
    data: {
      object: {
        id: 'cs_test_paid_1',
        amount_total: PLUS_PRICE_CENTS,
        currency: 'usd',
        payment_status: 'paid',
        livemode: false,
        payment_intent: 'pi_test_1',
        customer_details: { email: 'Buyer@Example.com' },
        metadata: { product: PLUS_PRODUCT_METADATA },
        ...overrides,
      },
    },
  };
}

async function grantPaid(env: PlusRuntime, sessionId = 'cs_test_paid_1', eventId = 'evt_paid_1') {
  await seedSession(env, sessionId);
  return signedWebhook(env, {
    ...paidEvent({ id: sessionId }),
    id: eventId,
  });
}

describe('plus checkout worker', () => {
  it('creates a checkout session for the fixed server price and ignores a client amount', async () => {
    const env = runtime();
    const response = await postJson(
      '/v1/checkout',
      {
        successUrl: 'http://127.0.0.1:4173/word-search/?plus=1&checkout=success',
        cancelUrl: 'http://127.0.0.1:4173/word-search/?plus=1&checkout=cancel',
        plan: 'word-search',
        amount: 1,
        amountCents: 1,
        games: ['word-search', 'crossword', 'phrase-flip'],
      },
      env,
    );
    const body = (await response.json()) as {
      amountCents: number;
      url: string;
      sessionId: string;
      confirmNonce: string;
    };
    expect(response.status).toBe(200);
    expect(body.amountCents).toBe(499);
    expect(body.url).toContain('/local/checkout');
    expect(body.confirmNonce).toBeTruthy();
    expect(body.url).not.toContain(body.confirmNonce);
    const session = await env.store.getCheckoutSession(body.sessionId);
    expect(session?.amountCents).toBe(499);
    expect(session?.confirmNonceHash).toBe(await sha256Hex(body.confirmNonce));
  });

  it('rejects a live Stripe key before checkout', async () => {
    const env = runtime({ stripeSecretKey: ['sk', 'live', 'rejected_fixture'].join('_') });
    const response = await postJson(
      '/v1/checkout',
      {
        successUrl: 'http://127.0.0.1:4173/word-search/?plus=1&checkout=success',
        cancelUrl: 'http://127.0.0.1:4173/word-search/?plus=1&checkout=cancel',
        plan: 'word-search',
      },
      env,
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'live_mode_rejected' });
  });

  it('sends the fixed amount to Stripe and never a client price', async () => {
    const calls: string[] = [];
    const client = createStripeClient('sk_test_fixture', async (_url, init) => {
      calls.push(String(init?.body ?? ''));
      return new Response(
        JSON.stringify({
          id: 'cs_test_stripe',
          url: 'https://checkout.stripe.com/c/pay/cs_test_stripe',
          livemode: false,
        }),
        { status: 200 },
      );
    });
    const session = await client.createCheckoutSession({
      successUrl: 'https://agarman42.github.io/word-search/?plus=1&checkout=success&session_id={CHECKOUT_SESSION_ID}',
      cancelUrl: 'https://agarman42.github.io/word-search/?plus=1&checkout=cancel',
      plan: 'word-search',
    });
    expect(session.id).toBe('cs_test_stripe');
    expect(calls[0]).toContain('mode=subscription');
    expect(calls[0]).toContain('recurring%5D%5Binterval%5D=year');
    expect(calls[0]).toContain('line_items%5B0%5D%5Bprice_data%5D%5Bunit_amount%5D=499');
    expect(calls[0]).toContain('metadata%5Bproduct%5D=wordseek_plus');
    expect(calls[0]).toContain('metadata%5Bplan%5D=word-search');
    expect(calls[0]).not.toContain('unit_amount%5D=1');
  });

  it('rejects a forged webhook', async () => {
    const env = runtime();
    const response = await handlePlusRequest(
      new Request('http://127.0.0.1:8787/v1/webhooks/stripe', {
        method: 'POST',
        headers: { 'Stripe-Signature': 't=1700000000,v1=deadbeef', 'Content-Type': 'application/json' },
        body: JSON.stringify(paidEvent()),
      }),
      env,
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'forged_webhook' });
    expect(await env.store.getPurchaseBySession('cs_test_paid_1')).toBeNull();
  });

  it('rejects a replayed webhook with an old timestamp', async () => {
    const env = runtime();
    const response = await signedWebhook(env, paidEvent(), 1_700_000_000 - 1_000);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'replayed_webhook' });
    expect(await env.store.getPurchaseBySession('cs_test_paid_1')).toBeNull();
  });

  it('grants once for a paid webhook and ignores a duplicate event', async () => {
    const env = runtime();
    const first = await grantPaid(env);
    const second = await signedWebhook(env, paidEvent());
    expect(await first.json()).toMatchObject({ received: true, applied: true });
    expect(await second.json()).toMatchObject({ received: true, duplicate: true });
    const purchase = await env.store.getPurchaseBySession('cs_test_paid_1');
    expect(purchase?.status).toBe('paid');
    expect(purchase?.emailHash).toBe(await hashEmail('buyer@example.com', PEPPER));
  });

  it('does not grant an unpaid session or a wrong amount', async () => {
    const env = runtime();
    await seedSession(env, 'cs_test_unpaid');
    const unpaid = await signedWebhook(env, paidEvent({ id: 'cs_test_unpaid', payment_status: 'unpaid' }));
    expect(await unpaid.json()).toMatchObject({ applied: false, reason: 'unpaid' });

    await seedSession(env, 'cs_test_wrong');
    const wrong = await signedWebhook(env, {
      ...paidEvent({ id: 'cs_test_wrong', amount_total: 100 }),
      id: 'evt_wrong_amount',
    });
    expect(await wrong.json()).toMatchObject({ applied: false, reason: 'wrong_amount' });
    expect(await env.store.getPurchaseBySession('cs_test_unpaid')).toBeNull();
    expect(await env.store.getPurchaseBySession('cs_test_wrong')).toBeNull();
  });

  it('rejects a live event', async () => {
    const env = runtime();
    const response = await signedWebhook(env, { ...paidEvent(), livemode: true, id: 'evt_live' });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'live_mode_rejected' });
  });

  it('revokes Plus after a full refund and keeps it after a partial refund', async () => {
    const env = runtime();
    await grantPaid(env);
    const partial = await signedWebhook(env, {
      id: 'evt_partial',
      type: 'charge.refunded',
      livemode: false,
      data: {
        object: {
          amount: 499,
          amount_refunded: 100,
          refunded: false,
          payment_intent: 'pi_test_1',
        },
      },
    });
    expect(await partial.json()).toMatchObject({ applied: false, reason: 'partial_refund' });
    expect((await env.store.getPurchaseBySession('cs_test_paid_1'))?.status).toBe('paid');

    const full = await signedWebhook(env, {
      id: 'evt_full_refund',
      type: 'charge.refunded',
      livemode: false,
      data: {
        object: {
          amount: 499,
          amount_refunded: 499,
          refunded: true,
          payment_intent: 'pi_test_1',
        },
      },
    });
    expect(await full.json()).toMatchObject({ applied: true, reason: 'revoked' });
    expect((await env.store.getPurchaseBySession('cs_test_paid_1'))?.status).toBe('refunded');

    const confirm = await postJson(
      '/v1/checkout/confirm',
      { sessionId: 'cs_test_paid_1', nonce: CONFIRM_NONCE },
      env,
    );
    expect(await confirm.json()).toMatchObject({ plus: false, status: 'refunded' });
  });

  it('stores a refund that arrives before the paid checkout event', async () => {
    const env = runtime();
    await seedSession(env, 'cs_test_paid_1');
    const refund = await signedWebhook(env, {
      id: 'evt_early_refund',
      type: 'charge.refunded',
      livemode: false,
      data: {
        object: {
          amount: 499,
          amount_refunded: 499,
          refunded: true,
          payment_intent: 'pi_test_1',
        },
      },
    });
    expect(await refund.json()).toMatchObject({ applied: true, reason: 'refund_stored' });
    const paid = await signedWebhook(env, paidEvent());
    expect(await paid.json()).toMatchObject({ applied: false, reason: 'already_refunded' });
    expect((await env.store.getPurchaseBySession('cs_test_paid_1'))?.status).toBe('refunded');
  });

  it('keeps a refund final if a later paid event arrives for the same session', async () => {
    const env = runtime();
    await grantPaid(env);
    await signedWebhook(env, {
      id: 'evt_full_refund',
      type: 'charge.refunded',
      livemode: false,
      data: {
        object: {
          amount: 499,
          amount_refunded: 499,
          refunded: true,
          payment_intent: 'pi_test_1',
        },
      },
    });
    const laterPaid = await signedWebhook(env, { ...paidEvent(), id: 'evt_paid_again' });
    expect(await laterPaid.json()).toMatchObject({ applied: false, reason: 'already_refunded' });
    expect((await env.store.getPurchaseBySession('cs_test_paid_1'))?.status).toBe('refunded');
  });

  it('retries safely if recording the event fails after the grant', async () => {
    const store = new MemoryPlusStore();
    let failOnce = true;
    const original = store.recordEvent.bind(store);
    store.recordEvent = async (eventId: string) => {
      if (failOnce) {
        failOnce = false;
        throw new Error('record_failed');
      }
      return original(eventId);
    };
    const env = runtime({ store, emailSender: createLocalMailboxSender(store) });
    await seedSession(env, 'cs_test_paid_1');
    const first = await signedWebhook(env, paidEvent());
    expect(first.status).toBe(500);
    expect((await store.getPurchaseBySession('cs_test_paid_1'))?.status).toBe('paid');
    expect(await store.hasEvent('evt_paid_1')).toBe(false);

    const retry = await signedWebhook(env, paidEvent());
    expect(await retry.json()).toMatchObject({ received: true, applied: true, reason: 'already_paid' });
    expect(await store.hasEvent('evt_paid_1')).toBe(true);
    expect((await store.getPurchaseBySession('cs_test_paid_1'))?.status).toBe('paid');
  });

  it('starts restore with the same message whether or not the email purchased', async () => {
    const env = runtime();
    await grantPaid(env);
    const known = await postJson('/v1/restore/start', { email: 'buyer@example.com' }, env);
    const unknown = await postJson('/v1/restore/start', { email: 'nobody@example.com' }, env);
    const knownBody = await known.json();
    const unknownBody = await unknown.json();
    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(knownBody).toEqual({ ok: true, message: RESTORE_GENERIC_MESSAGE });
    expect(unknownBody).toEqual(knownBody);
    await flushRestore(env);
    const mailbox = await env.store.listMailbox();
    expect(mailbox).toHaveLength(1);
    expect(mailbox[0].restoreUrl).toContain('restore=');
  });

  it('finishes restore with a one-time token and rejects reuse', async () => {
    const env = runtime();
    await grantPaid(env);
    await postJson('/v1/restore/start', { email: 'buyer@example.com' }, env);
    await flushRestore(env);
    const mailbox = await env.store.listMailbox();
    const token = new URL(mailbox[0].restoreUrl).searchParams.get('restore') ?? '';
    const finished = await postJson('/v1/restore/finish', { token }, env);
    const body = (await finished.json()) as { plus: boolean; token: string; receiptId: string; expiresAt: number };
    expect(body.plus).toBe(true);
    expect(body.receiptId).toBe('cs_test_paid_1');
    expect(body.token).toBeTruthy();
    expect(body.expiresAt).toBe(1_700_000_000_000 + PLUS_TOKEN_TTL_MS);

    const reused = await postJson('/v1/restore/finish', { token }, env);
    expect(reused.status).toBe(400);

    const check = await postJson('/v1/entitlement', { token: body.token }, env);
    expect(await check.json()).toMatchObject({ plus: true, receiptId: 'cs_test_paid_1' });
  });

  it('lets only one of two simultaneous restore finishes succeed', async () => {
    const sqlite = new DatabaseSync(':memory:');
    sqlite.exec(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../schema.sql'), 'utf8'));
    const store = new SqlPlusStore(new NodeSqlite(sqlite));
    const env = runtime({ store, emailSender: createLocalMailboxSender(store) });
    await grantPaid(env);
    await postJson('/v1/restore/start', { email: 'buyer@example.com' }, env);
    await flushRestore(env);
    const mailbox = await store.listMailbox();
    const token = new URL(mailbox[0].restoreUrl).searchParams.get('restore') ?? '';
    const [first, second] = await Promise.all([
      postJson('/v1/restore/finish', { token }, env),
      postJson('/v1/restore/finish', { token }, env),
    ]);
    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([200, 400]);
  });

  it('does not grant a foreign $4.99 session this Worker did not create', async () => {
    const env = runtime();
    const response = await signedWebhook(env, {
      ...paidEvent({ id: 'cs_foreign_499' }),
      id: 'evt_foreign',
    });
    expect(await response.json()).toMatchObject({ applied: false, reason: 'unknown_session' });
    expect(await env.store.getPurchaseBySession('cs_foreign_499')).toBeNull();
  });

  it('does not confirm checkout without the buyer nonce', async () => {
    const env = runtime();
    await grantPaid(env);
    const missing = await postJson('/v1/checkout/confirm', { sessionId: 'cs_test_paid_1' }, env);
    expect(missing.status).toBe(400);
    expect(await missing.json()).toMatchObject({ error: 'missing_nonce', plus: false });

    const wrong = await postJson(
      '/v1/checkout/confirm',
      { sessionId: 'cs_test_paid_1', nonce: 'wrong_nonce' },
      env,
    );
    expect(wrong.status).toBe(403);

    const ok = await postJson(
      '/v1/checkout/confirm',
      { sessionId: 'cs_test_paid_1', nonce: CONFIRM_NONCE },
      env,
    );
    expect(await ok.json()).toMatchObject({ plus: true, receiptId: 'cs_test_paid_1' });
  });

  it('returns 404 for the mailbox on the deployed entry', async () => {
    const response = await deployedWorker.fetch(new Request('https://plus.example/local/mailbox'), {
      DB: emptyDb(),
      STRIPE_SECRET_KEY: 'sk_test_fixture',
      STRIPE_WEBHOOK_SECRET: WEBHOOK_SECRET,
      ENTITLEMENT_SIGNING_KEY: SIGNING_KEY,
      EMAIL_PEPPER: PEPPER,
    });
    expect(response.status).toBe(404);
  });

  it('serves the mailbox only from the local entry', async () => {
    const env = runtime();
    const local = await handleLocalPlusRequest(new Request('http://127.0.0.1:8787/local/mailbox'), env);
    expect(local.status).toBe(200);
    const deployed = await handlePlusRequest(new Request('http://127.0.0.1:8787/local/mailbox'), {
      ...env,
      deployed: true,
      allowLocalCheckout: false,
      stripeSecretKey: 'sk_test_fixture',
      emailSender: failClosedEmailSender,
    });
    expect(deployed.status).toBe(404);
  });

  it('fails closed when restore email is not configured', async () => {
    const env = runtime({
      emailSender: failClosedEmailSender,
      deployed: true,
      allowLocalCheckout: false,
      stripeSecretKey: 'sk_test_fixture',
    });
    const response = await postJson('/v1/restore/start', { email: 'buyer@example.com' }, env);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: 'email_sender_not_configured' });
  });

  it('rejects requests when a required secret is missing', async () => {
    const env = runtime({ stripeWebhookSecret: '' });
    const response = await handlePlusRequest(new Request('http://127.0.0.1:8787/health'), env);
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: 'missing_required_secret', secret: 'STRIPE_WEBHOOK_SECRET' });
  });

  it('refreshes an expired entitlement token against stored paid status', async () => {
    let now = 1_700_000_000_000;
    const env = runtime({ now: () => now });
    await grantPaid(env);
    const confirm = await postJson(
      '/v1/checkout/confirm',
      { sessionId: 'cs_test_paid_1', nonce: CONFIRM_NONCE },
      env,
    );
    const first = (await confirm.json()) as { token: string };
    now += PLUS_TOKEN_TTL_MS + 1;
    const refreshed = await postJson('/v1/entitlement', { token: first.token }, env);
    const body = (await refreshed.json()) as { plus: boolean; token: string; expiresAt: number };
    expect(body.plus).toBe(true);
    expect(body.token).not.toBe(first.token);
    expect(body.expiresAt).toBe(now + PLUS_TOKEN_TTL_MS);
  });

  it('rate limits restore guesses without revealing purchase state', async () => {
    const env = runtime();
    let last: unknown;
    for (let i = 0; i < 10; i += 1) {
      const response = await postJson(
        '/v1/restore/start',
        { email: `guess${i}@example.com` },
        env,
        { 'CF-Connecting-IP': '203.0.113.9' },
      );
      last = await response.json();
      expect(response.status).toBe(200);
    }
    expect(last).toEqual({ ok: true, message: RESTORE_GENERIC_MESSAGE });
    await flushRestore(env);
    expect(await env.store.listMailbox()).toHaveLength(0);
  });

  it('keeps a purchase refunded when a refund lands during grant insert', async () => {
    const store = new MemoryPlusStore();
    const original = store.grantPurchase.bind(store);
    store.grantPurchase = async (record) => {
      if (record.paymentIntentId) await store.savePendingRefund(record.paymentIntentId, 1_700_000_000_000);
      return original(record);
    };
    const env = runtime({ store, emailSender: createLocalMailboxSender(store) });
    await seedSession(env, 'cs_test_paid_1');
    const paid = await signedWebhook(env, paidEvent());
    expect(await paid.json()).toMatchObject({ applied: false, reason: 'already_refunded' });
    expect((await store.getPurchaseBySession('cs_test_paid_1'))?.status).toBe('refunded');
  });

  it('writes no restore token for unknown, invalid, or rate limited emails', async () => {
    const env = runtime();
    await grantPaid(env);
    await postJson('/v1/restore/start', { email: 'nobody@example.com' }, env);
    await postJson('/v1/restore/start', { email: 'not-an-email' }, env);
    await flushRestore(env);
    expect(await env.store.countRestoreTokens()).toBe(0);

    for (let i = 0; i < 9; i += 1) {
      await postJson('/v1/restore/start', { email: 'buyer@example.com' }, env, { 'CF-Connecting-IP': '203.0.113.10' });
      await flushRestore(env);
    }
    expect(await env.store.countRestoreTokens()).toBe(4);
  });

  it('deletes expired restore tokens during a later restore start', async () => {
    const env = runtime();
    await env.store.saveRestoreToken('expired', 'hash', 1);
    await postJson('/v1/restore/start', { email: 'nobody@example.com' }, env);
    await flushRestore(env);
    expect(await env.store.countRestoreTokens()).toBe(0);
  });

  it('returns restore in about the same time and ignores a send failure', async () => {
    const env = runtime({
      restoreMinResponseMs: 40,
      emailSender: {
        configured: true,
        async sendRestoreLink() {
          throw new Error('send_failed');
        },
        async discardRestoreLink() {},
      },
    });
    await grantPaid(env);
    const knownStarted = Date.now();
    const known = await postJson('/v1/restore/start', { email: 'buyer@example.com' }, env);
    const knownMs = Date.now() - knownStarted;
    const unknownStarted = Date.now();
    const unknown = await postJson('/v1/restore/start', { email: 'nobody@example.com' }, env);
    const unknownMs = Date.now() - unknownStarted;
    expect(await known.json()).toEqual({ ok: true, message: RESTORE_GENERIC_MESSAGE });
    expect(await unknown.json()).toEqual({ ok: true, message: RESTORE_GENERIC_MESSAGE });
    expect(knownMs).toBeGreaterThanOrEqual(35);
    expect(unknownMs).toBeGreaterThanOrEqual(35);
    await flushRestore(env);
    expect(await env.store.listMailbox()).toHaveLength(0);
  });

  it('lets a buyer who refreshes daily for 90 days keep Plus', async () => {
    let now = 1_700_000_000_000;
    const env = runtime({ now: () => now });
    await grantPaid(env);
    const confirm = await postJson(
      '/v1/checkout/confirm',
      { sessionId: 'cs_test_paid_1', nonce: CONFIRM_NONCE },
      env,
    );
    let token = ((await confirm.json()) as { token: string }).token;
    for (let day = 0; day < 90; day += 1) {
      now += 24 * 60 * 60 * 1000;
      const refreshed = await postJson('/v1/entitlement', { token }, env);
      const body = (await refreshed.json()) as { plus: boolean; token: string };
      expect(body.plus).toBe(true);
      expect(body.token).not.toBe(token);
      token = body.token;
    }
  });

  it('refuses a token that has not been refreshed for 31 days', async () => {
    let now = 1_700_000_000_000;
    const env = runtime({ now: () => now });
    await grantPaid(env);
    const confirm = await postJson(
      '/v1/checkout/confirm',
      { sessionId: 'cs_test_paid_1', nonce: CONFIRM_NONCE },
      env,
    );
    const first = (await confirm.json()) as { token: string };
    now += 31 * 24 * 60 * 60 * 1000;
    const refreshed = await postJson('/v1/entitlement', { token: first.token }, env);
    expect(await refreshed.json()).toEqual({ plus: false });
  });

  it('locks a refunded buyer on the next refresh', async () => {
    const env = runtime();
    await grantPaid(env);
    const confirm = await postJson(
      '/v1/checkout/confirm',
      { sessionId: 'cs_test_paid_1', nonce: CONFIRM_NONCE },
      env,
    );
    const first = (await confirm.json()) as { token: string };
    await signedWebhook(env, {
      id: 'evt_refresh_refund',
      type: 'charge.refunded',
      livemode: false,
      data: {
        object: {
          amount: 499,
          amount_refunded: 499,
          refunded: true,
          payment_intent: 'pi_test_1',
        },
      },
    });
    const refreshed = await postJson('/v1/entitlement', { token: first.token }, env);
    expect(await refreshed.json()).toEqual({ plus: false });
  });
});

const CHECKOUT_URLS = {
  successUrl: 'http://127.0.0.1:4173/word-search/?plus=1&checkout=success',
  cancelUrl: 'http://127.0.0.1:4173/word-search/?plus=1&checkout=cancel',
};

async function grantPlan(env: PlusRuntime, plan: PlanId, sessionId: string, email = 'Buyer@Example.com') {
  const amount = planAmountCents(plan);
  await env.store.saveCheckoutSession({
    sessionId,
    ...CHECKOUT_URLS,
    amountCents: amount,
    currency: 'usd',
    status: 'open',
    confirmNonceHash: await sha256Hex(CONFIRM_NONCE),
    createdAt: env.now ? env.now() : 1_700_000_000_000,
    plan,
  });
  return signedWebhook(env, {
    id: `evt_${sessionId}`,
    type: 'checkout.session.completed',
    livemode: false,
    data: {
      object: {
        id: sessionId,
        amount_total: amount,
        currency: 'usd',
        payment_status: 'paid',
        livemode: false,
        payment_intent: `pi_${sessionId}`,
        customer: `cus_${sessionId}`,
        subscription: `sub_${sessionId}`,
        customer_details: { email },
        metadata: { product: PLUS_PRODUCT_METADATA, plan },
      },
    },
  });
}

function refundEvent(id: string, paymentIntent: string) {
  return {
    id,
    type: 'charge.refunded',
    livemode: false,
    data: {
      object: {
        amount: 499,
        amount_refunded: 499,
        refunded: true,
        payment_intent: paymentIntent,
      },
    },
  };
}

describe('yearly plans', () => {
  it('rejects a missing plan and prices All Access on the server', async () => {
    const env = runtime();
    const missing = await postJson('/v1/checkout', CHECKOUT_URLS, env);
    expect(missing.status).toBe(400);
    expect(await missing.json()).toEqual({ error: 'invalid_plan' });

    const all = await postJson(
      '/v1/checkout',
      { ...CHECKOUT_URLS, plan: 'all-access', amount: 1, games: ['word-search'] },
      env,
    );
    const body = (await all.json()) as { amountCents: number; plan: string; sessionId: string };
    expect(all.status).toBe(200);
    expect(body.amountCents).toBe(ALL_ACCESS_PRICE_CENTS);
    expect(body.plan).toBe('all-access');
    expect((await env.store.getCheckoutSession(body.sessionId))?.amountCents).toBe(999);
  });

  it('grants one game, keeps the others locked, and leaves daily free', async () => {
    const env = runtime();
    expect(await (await grantPlan(env, 'crossword', 'cs_cross')).json()).toMatchObject({
      applied: true,
      reason: 'granted',
    });
    const confirm = await postJson(
      '/v1/checkout/confirm',
      { sessionId: 'cs_cross', nonce: CONFIRM_NONCE },
      env,
    );
    const body = (await confirm.json()) as { plus: boolean; dailyFree: boolean; grants: { game: string }[] };
    expect(body.plus).toBe(true);
    expect(body.dailyFree).toBe(true);
    expect(body.grants.map((grant) => grant.game)).toEqual(['crossword']);
    const now = env.now?.() ?? 0;
    expect(coversGame(body.grants as never, 'crossword', now)).toBe(true);
    expect(coversGame(body.grants as never, 'word-search', now)).toBe(false);
    expect(coversGame(body.grants as never, 'phrase-flip', now)).toBe(false);
  });

  it('grants All Access for every game, including games added later', async () => {
    const env = runtime();
    await grantPlan(env, 'all-access', 'cs_all');
    const confirm = await postJson('/v1/checkout/confirm', { sessionId: 'cs_all', nonce: CONFIRM_NONCE }, env);
    const body = (await confirm.json()) as { grants: { game: string; legacy: boolean }[]; plan: string };
    expect(body.plan).toBe('all-access');
    expect(body.grants).toEqual([
      expect.objectContaining({ game: 'all', legacy: false }),
    ]);
    expect(coversGame(body.grants as never, 'future-game', env.now?.() ?? 0)).toBe(true);
  });

  it('renews, keeps a canceled plan until period end, then expires it', async () => {
    let now = 1_700_000_000_000;
    const env = runtime({ now: () => now });
    await grantPlan(env, 'word-search', 'cs_year');
    const periodEndSec = Math.floor((now + YEAR_MS * 2) / 1000);
    const renewed = await signedWebhook(env, {
      id: 'evt_renew',
      type: 'invoice.paid',
      livemode: false,
      data: {
        object: {
          subscription: 'sub_cs_year',
          amount_paid: PLUS_PRICE_CENTS,
          payment_intent: 'pi_renew',
          lines: { data: [{ period: { end: periodEndSec } }] },
        },
      },
    });
    expect(await renewed.json()).toMatchObject({ applied: true, reason: 'renewed' });
    expect((await env.store.getPurchaseBySubscription('sub_cs_year'))?.currentPeriodEnd).toBe(periodEndSec * 1000);

    const cancel = await signedWebhook(env, {
      id: 'evt_cancel',
      type: 'customer.subscription.updated',
      livemode: false,
      data: {
        object: {
          id: 'sub_cs_year',
          status: 'active',
          cancel_at_period_end: true,
          current_period_end: periodEndSec,
          customer: 'cus_cs_year',
        },
      },
    });
    expect(await cancel.json()).toMatchObject({ applied: true, reason: 'cancel_scheduled' });
    const still = await postJson('/v1/checkout/confirm', { sessionId: 'cs_year', nonce: CONFIRM_NONCE }, env);
    expect(await still.json()).toMatchObject({ plus: true, cancelAtPeriodEnd: true });

    now = periodEndSec * 1000;
    const lapsed = await postJson('/v1/checkout/confirm', { sessionId: 'cs_year', nonce: CONFIRM_NONCE }, env);
    expect(await lapsed.json()).toMatchObject({ plus: false, status: 'expired' });

    now = 1_700_000_000_000;
    const deleted = await signedWebhook(env, {
      id: 'evt_deleted',
      type: 'customer.subscription.deleted',
      livemode: false,
      data: { object: { id: 'sub_cs_year' } },
    });
    expect(await deleted.json()).toMatchObject({ applied: true, reason: 'expired' });
    const locked = await postJson('/v1/checkout/confirm', { sessionId: 'cs_year', nonce: CONFIRM_NONCE }, env);
    expect(await locked.json()).toMatchObject({ plus: false, status: 'expired' });
  });

  it('locks access after a failed renewal payment', async () => {
    const env = runtime();
    await grantPlan(env, 'phrase-flip', 'cs_fail');
    const failed = await signedWebhook(env, {
      id: 'evt_fail',
      type: 'invoice.payment_failed',
      livemode: false,
      data: { object: { subscription: 'sub_cs_fail' } },
    });
    expect(await failed.json()).toMatchObject({ applied: true, reason: 'payment_failed' });
    const confirm = await postJson('/v1/checkout/confirm', { sessionId: 'cs_fail', nonce: CONFIRM_NONCE }, env);
    expect(await confirm.json()).toMatchObject({ plus: false, status: 'past_due' });
  });

  it('refunds on the 14 day boundary and leaves a second purchase in place', async () => {
    let now = 1_700_000_000_000;
    const env = runtime({ now: () => now });
    await grantPlan(env, 'word-search', 'cs_refund_edge', 'edge@example.com');
    await grantPlan(env, 'crossword', 'cs_keep', 'edge@example.com');
    const until = now + 14 * 24 * 60 * 60 * 1000;
    now = until;
    const edge = await signedWebhook(env, refundEvent('evt_edge', 'pi_cs_refund_edge'), Math.floor(now / 1000));
    expect(await edge.json()).toMatchObject({ applied: true, reason: 'revoked' });
    expect((await env.store.getPurchaseBySession('cs_refund_edge'))?.status).toBe('refunded');

    const kept = await postJson('/v1/checkout/confirm', { sessionId: 'cs_keep', nonce: CONFIRM_NONCE }, env);
    const keptBody = (await kept.json()) as { plus: boolean; grants: { game: string }[] };
    expect(keptBody.plus).toBe(true);
    expect(keptBody.grants.map((grant) => grant.game)).toEqual(['crossword']);

    now = until + 1;
    const late = await signedWebhook(env, refundEvent('evt_late', 'pi_cs_keep'), Math.floor(now / 1000));
    expect(await late.json()).toMatchObject({ applied: false, reason: 'refund_window_closed' });
    expect((await env.store.getPurchaseBySession('cs_keep'))?.status).toBe('paid');
    expect(await env.store.getPendingRefund('pi_cs_keep')).toBeNull();
    const still = await postJson('/v1/checkout/confirm', { sessionId: 'cs_keep', nonce: CONFIRM_NONCE }, env);
    expect(await still.json()).toMatchObject({ plus: true });
  });

  it('ignores a duplicate webhook and rejects an invalid payload', async () => {
    const env = runtime();
    await grantPlan(env, 'word-search', 'cs_dup');
    const event = {
      id: 'evt_dup_fail',
      type: 'invoice.payment_failed',
      livemode: false,
      data: { object: { subscription: 'sub_cs_dup' } },
    };
    expect(await (await signedWebhook(env, event)).json()).toMatchObject({ applied: true });
    expect(await (await signedWebhook(env, event)).json()).toMatchObject({ duplicate: true });

    const payload = '{';
    const signature = await signStripePayload(env.stripeWebhookSecret, payload, 1_700_000_000);
    const invalid = await handlePlusRequest(
      new Request('http://127.0.0.1:8787/v1/webhooks/stripe', {
        method: 'POST',
        headers: { 'Stripe-Signature': signature, 'Content-Type': 'application/json' },
        body: payload,
      }),
      env,
    );
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toEqual({ error: 'invalid_event' });
  });

  it('rejects a live key before the portal opens', async () => {
    const env = runtime({ stripeSecretKey: ['sk', 'live', 'rejected_fixture'].join('_') });
    const response = await postJson('/v1/billing/portal', { token: 'nope', customerId: 'cus_attacker' }, env);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'live_mode_rejected' });
  });

  it('opens the billing portal only for the owning customer', async () => {
    const env = runtime();
    await grantPlan(env, 'word-search', 'cs_portal');
    const forbidden = await postJson('/v1/billing/portal', { token: 'nope', customerId: 'cus_attacker' }, env);
    expect(forbidden.status).toBe(403);

    const confirm = await postJson('/v1/checkout/confirm', { sessionId: 'cs_portal', nonce: CONFIRM_NONCE }, env);
    const token = ((await confirm.json()) as { token: string }).token;
    const calls: string[] = [];
    env.stripeSecretKey = 'sk_test_fixture';
    env.fetchImpl = async (_url, init) => {
      calls.push(String(init?.body ?? ''));
      return new Response(
        JSON.stringify({ url: 'https://billing.stripe.com/p/session/test', livemode: false }),
        { status: 200 },
      );
    };
    const opened = await postJson(
      '/v1/billing/portal',
      { token, customerId: 'cus_attacker', returnUrl: 'https://evil.example/steal' },
      env,
    );
    expect(opened.status).toBe(200);
    expect(calls[0]).toContain('customer=cus_cs_portal');
    expect(calls[0]).not.toContain('cus_attacker');
    expect(calls[0]).toContain(encodeURIComponent(env.publicAppUrl));

    const legacy = runtime();
    await grantPaid(legacy);
    const legacyConfirm = await postJson(
      '/v1/checkout/confirm',
      { sessionId: 'cs_test_paid_1', nonce: CONFIRM_NONCE },
      legacy,
    );
    const legacyToken = ((await legacyConfirm.json()) as { token: string }).token;
    const unavailable = await postJson(
      '/v1/billing/portal',
      { token: legacyToken, customerId: 'cus_client' },
      legacy,
    );
    expect(unavailable.status).toBe(409);
    expect(await unavailable.json()).toEqual({ error: 'portal_unavailable' });
  });

  it('keeps a legacy purchase and restores a single-game plan', async () => {
    const env = runtime();
    await grantPaid(env);
    const legacy = await postJson(
      '/v1/checkout/confirm',
      { sessionId: 'cs_test_paid_1', nonce: CONFIRM_NONCE },
      env,
    );
    const legacyBody = (await legacy.json()) as { plus: boolean; grants: { game: string; legacy: boolean }[] };
    expect(legacyBody.plus).toBe(true);
    expect(legacyBody.grants[0]?.legacy).toBe(true);
    expect(coversGame(legacyBody.grants as never, 'phrase-flip', env.now?.() ?? 0)).toBe(true);

    await grantPlan(env, 'phrase-flip', 'cs_phrase', 'phrase@example.com');
    await postJson('/v1/restore/start', { email: 'phrase@example.com' }, env);
    await flushRestore(env);
    const token = new URL((await env.store.listMailbox()).at(-1)?.restoreUrl ?? 'http://localhost').searchParams.get('restore') ?? '';
    const restored = await postJson('/v1/restore/finish', { token }, env);
    const restoredBody = (await restored.json()) as { plus: boolean; grants: { game: string }[] };
    expect(restored.status).toBe(200);
    expect(restoredBody.plus).toBe(true);
    expect(restoredBody.grants.map((grant) => grant.game)).toEqual(['phrase-flip']);
  });

  it('cancels the local test plan at period end without removing access', async () => {
    const env = runtime();
    await grantPlan(env, 'word-search', 'cs_local_cancel');
    const page = await handlePlusRequest(
      new Request('http://127.0.0.1:8787/local/manage?session_id=cs_local_cancel'),
      env,
    );
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('Cancel at period end');
    const form = new FormData();
    form.set('session_id', 'cs_local_cancel');
    const canceled = await handlePlusRequest(
      new Request('http://127.0.0.1:8787/local/manage/cancel', { method: 'POST', body: form }),
      env,
    );
    expect(canceled.status).toBe(303);
    const confirm = await postJson(
      '/v1/checkout/confirm',
      { sessionId: 'cs_local_cancel', nonce: CONFIRM_NONCE },
      env,
    );
    expect(await confirm.json()).toMatchObject({ plus: true, cancelAtPeriodEnd: true });
  });
});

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

function emptyDb(): SqlDatabase {
  return {
    prepare() {
      const statement: SqlStatement = {
        bind: () => statement,
        first: async () => null,
        run: async () => ({ changes: 0 }),
        all: async () => ({ results: [] }),
      };
      return statement;
    },
  };
}
