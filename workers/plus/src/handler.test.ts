import { describe, expect, it } from 'vitest';
import { PLUS_PRICE_CENTS } from '../../../src/lib/plus/offerConfig.ts';
import { hashEmail, signStripePayload } from './crypto.ts';
import { handlePlusRequest, RESTORE_GENERIC_MESSAGE, type PlusRuntime } from './handler.ts';
import { MemoryPlusStore } from './store.ts';
import { createStripeClient } from './stripe.ts';

const WEBHOOK_SECRET = 'whsec_test_local_fixture';
const SIGNING_KEY = 'entitlement_test_fixture';
const PEPPER = 'email_pepper_test_fixture';

function runtime(overrides: Partial<PlusRuntime> = {}): PlusRuntime {
  return {
    store: new MemoryPlusStore(),
    stripeWebhookSecret: WEBHOOK_SECRET,
    entitlementSigningKey: SIGNING_KEY,
    emailPepper: PEPPER,
    allowLocalCheckout: true,
    localMailbox: true,
    publicAppUrl: 'http://127.0.0.1:4173/word-search/',
    allowedOrigins: ['http://127.0.0.1:4173', 'https://agarman42.github.io'],
    restoreDelayMs: 0,
    now: () => 1_700_000_000_000,
    ...overrides,
  };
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
        ...overrides,
      },
    },
  };
}

describe('plus checkout worker', () => {
  it('creates a checkout session for the fixed server price and ignores a client amount', async () => {
    const env = runtime();
    const response = await postJson(
      '/v1/checkout',
      {
        successUrl: 'http://127.0.0.1:4173/word-search/?plus=1&checkout=success',
        cancelUrl: 'http://127.0.0.1:4173/word-search/?plus=1&checkout=cancel',
        amount: 1,
        amountCents: 1,
      },
      env,
    );
    const body = (await response.json()) as { amountCents: number; url: string; sessionId: string };
    expect(response.status).toBe(200);
    expect(body.amountCents).toBe(499);
    expect(body.url).toContain('/local/checkout');
    const session = await env.store.getCheckoutSession(body.sessionId);
    expect(session?.amountCents).toBe(499);
  });

  it('rejects a live Stripe key before checkout', async () => {
    const env = runtime({ stripeSecretKey: ['sk', 'live', 'rejected_fixture'].join('_') });
    const response = await postJson(
      '/v1/checkout',
      {
        successUrl: 'http://127.0.0.1:4173/word-search/?plus=1&checkout=success',
        cancelUrl: 'http://127.0.0.1:4173/word-search/?plus=1&checkout=cancel',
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
    });
    expect(session.id).toBe('cs_test_stripe');
    expect(calls[0]).toContain('line_items%5B0%5D%5Bprice_data%5D%5Bunit_amount%5D=499');
    expect(calls[0]).not.toContain('unit_amount%5D=1&');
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
    const first = await signedWebhook(env, paidEvent());
    const second = await signedWebhook(env, paidEvent());
    expect(await first.json()).toMatchObject({ received: true, applied: true });
    expect(await second.json()).toMatchObject({ received: true, duplicate: true });
    const purchase = await env.store.getPurchaseBySession('cs_test_paid_1');
    expect(purchase?.status).toBe('paid');
    expect(purchase?.emailHash).toBe(await hashEmail('buyer@example.com', PEPPER));
  });

  it('does not grant an unpaid session or a wrong amount', async () => {
    const env = runtime();
    const unpaid = await signedWebhook(
      env,
      paidEvent({ id: 'cs_test_unpaid', payment_status: 'unpaid' }),
    );
    expect(await unpaid.json()).toMatchObject({ applied: false, reason: 'unpaid' });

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
    await signedWebhook(env, paidEvent());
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

    const confirm = await handlePlusRequest(
      new Request('http://127.0.0.1:8787/v1/checkout/confirm?session_id=cs_test_paid_1'),
      env,
    );
    expect(await confirm.json()).toMatchObject({ plus: false, status: 'refunded' });
  });

  it('starts restore with the same message whether or not the email purchased', async () => {
    const env = runtime();
    await signedWebhook(env, paidEvent());
    const known = await postJson('/v1/restore/start', { email: 'buyer@example.com' }, env);
    const unknown = await postJson('/v1/restore/start', { email: 'nobody@example.com' }, env);
    const knownBody = await known.json();
    const unknownBody = await unknown.json();
    expect(known.status).toBe(200);
    expect(unknown.status).toBe(200);
    expect(knownBody).toEqual({ ok: true, message: RESTORE_GENERIC_MESSAGE });
    expect(unknownBody).toEqual(knownBody);
    const mailbox = await env.store.listMailbox();
    expect(mailbox).toHaveLength(1);
    expect(mailbox[0].restoreUrl).toContain('restore=');
  });

  it('finishes restore with a one-time token and rejects reuse', async () => {
    const env = runtime();
    await signedWebhook(env, paidEvent());
    await postJson('/v1/restore/start', { email: 'buyer@example.com' }, env);
    const mailbox = await env.store.listMailbox();
    const token = new URL(mailbox[0].restoreUrl).searchParams.get('restore') ?? '';
    const finished = await postJson('/v1/restore/finish', { token }, env);
    const body = (await finished.json()) as { plus: boolean; token: string; receiptId: string };
    expect(body.plus).toBe(true);
    expect(body.receiptId).toBe('cs_test_paid_1');
    expect(body.token).toBeTruthy();

    const reused = await postJson('/v1/restore/finish', { token }, env);
    expect(reused.status).toBe(400);

    const check = await postJson('/v1/entitlement', { token: body.token }, env);
    expect(await check.json()).toMatchObject({ plus: true, receiptId: 'cs_test_paid_1' });
  });

  it('rate limits restore guesses without revealing purchase state', async () => {
    const env = runtime();
    let last: unknown;
    for (let i = 0; i < 10; i += 1) {
      const response = await postJson(
        '/v1/restore/start',
        { email: `guess${i}@example.com` },
        env,
        { 'X-Forwarded-For': '203.0.113.9' },
      );
      last = await response.json();
      expect(response.status).toBe(200);
    }
    expect(last).toEqual({ ok: true, message: RESTORE_GENERIC_MESSAGE });
    expect(await env.store.listMailbox()).toHaveLength(0);
  });
});
