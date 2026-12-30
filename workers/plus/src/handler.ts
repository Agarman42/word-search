import { PLUS_PRODUCT_NAME } from '../../../src/lib/plus/catalog.ts';
import {
  PLUS_CURRENCY,
  PLUS_PRICE_CENTS,
  PLUS_PRODUCT_METADATA,
  PLUS_RESTORE_MIN_RESPONSE_MS,
  PLUS_TOKEN_REFRESH_MAX_MS,
  PLUS_TOKEN_TTL_MS,
  formatPlusPrice,
} from '../../../src/lib/plus/offerConfig.ts';
import {
  hashEmail,
  isLiveStripeKey,
  isPlausibleEmail,
  randomToken,
  readEntitlementToken,
  sha256Hex,
  signEntitlementToken,
  signStripePayload,
  timingSafeEqual,
  verifyStripeSignature,
} from './crypto.ts';
import type { EmailSender } from './email.ts';
import {
  createStripeClient,
  paymentIntentId,
  sessionEmail,
  type StripeCheckoutSession,
} from './stripe.ts';
import type { PlusStore, PurchaseRecord } from './store.ts';

export const RESTORE_GENERIC_MESSAGE =
  'If a Plus purchase is on file for that email, a restore link is on its way.';

export const DEPLOYED_ALLOWED_ORIGINS = ['https://agarman42.github.io'];

export const LOCAL_ALLOWED_ORIGINS = [
  'https://agarman42.github.io',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
  'http://localhost:4174',
  'http://127.0.0.1:4174',
];

export interface PlusRuntime {
  store: PlusStore;
  stripeSecretKey?: string;
  stripeWebhookSecret: string;
  entitlementSigningKey: string;
  emailPepper: string;
  emailSender: EmailSender;
  allowLocalCheckout: boolean;
  deployed: boolean;
  publicAppUrl: string;
  allowedOrigins?: string[];
  now?: () => number;
  fetchImpl?: typeof fetch;
  waitUntil?: (task: Promise<unknown>) => void;
  restoreMinResponseMs?: number;
}

interface StripeEvent {
  id?: string;
  type?: string;
  livemode?: boolean;
  data?: { object?: Record<string, unknown> };
}

export function missingRequiredSecret(runtime: PlusRuntime): string | null {
  if (!runtime.stripeWebhookSecret) return 'STRIPE_WEBHOOK_SECRET';
  if (!runtime.entitlementSigningKey) return 'ENTITLEMENT_SIGNING_KEY';
  if (!runtime.emailPepper) return 'EMAIL_PEPPER';
  if (runtime.deployed && !runtime.stripeSecretKey) return 'STRIPE_SECRET_KEY';
  return null;
}

export async function handlePlusRequest(request: Request, runtime: PlusRuntime): Promise<Response> {
  const url = new URL(request.url);
  const origin = request.headers.get('Origin');
  const cors = corsHeaders(origin, runtime);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }

  try {
    const missing = missingRequiredSecret(runtime);
    if (missing) {
      return json({ error: 'missing_required_secret', secret: missing }, 503, cors);
    }

    if (isLiveStripeKey(runtime.stripeSecretKey)) {
      return json({ error: 'live_mode_rejected' }, 400, cors);
    }

    if (request.method === 'GET' && url.pathname === '/health') {
      return json({ ok: true, mode: 'test' }, 200, cors);
    }

    if (request.method === 'POST' && url.pathname === '/v1/checkout') {
      return await createCheckout(request, runtime, cors);
    }

    if (request.method === 'POST' && url.pathname === '/v1/checkout/confirm') {
      return await confirmCheckout(request, runtime, cors);
    }

    if (request.method === 'POST' && url.pathname === '/v1/webhooks/stripe') {
      return await handleWebhook(request, runtime, cors);
    }

    if (request.method === 'POST' && url.pathname === '/v1/restore/start') {
      return await startRestore(request, runtime, cors);
    }

    if (request.method === 'POST' && url.pathname === '/v1/restore/finish') {
      return await finishRestore(request, runtime, cors);
    }

    if (request.method === 'POST' && url.pathname === '/v1/entitlement') {
      return await checkEntitlement(request, runtime, cors);
    }

    if (runtime.allowLocalCheckout && request.method === 'GET' && url.pathname === '/local/checkout') {
      return localCheckoutPage(url, runtime, cors);
    }

    if (runtime.allowLocalCheckout && request.method === 'POST' && url.pathname === '/local/checkout/pay') {
      return await payLocalCheckout(request, runtime, cors);
    }

    return json({ error: 'not_found' }, 404, cors);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'server_error';
    if (message === 'live_key_rejected' || message === 'live_mode_rejected') {
      return json({ error: 'live_mode_rejected' }, 400, cors);
    }
    if (message === 'email_sender_not_configured') {
      return json({ error: 'email_sender_not_configured' }, 503, cors);
    }
    return json({ error: 'server_error' }, 500, cors);
  }
}

async function createCheckout(request: Request, runtime: PlusRuntime, cors: HeadersInit): Promise<Response> {
  const body = await readJson(request);
  const successUrl = typeof body.successUrl === 'string' ? body.successUrl : '';
  const cancelUrl = typeof body.cancelUrl === 'string' ? body.cancelUrl : '';
  if (!isAllowedReturnUrl(successUrl, runtime) || !isAllowedReturnUrl(cancelUrl, runtime)) {
    return json({ error: 'invalid_return_url' }, 400, cors);
  }

  const now = nowMs(runtime);
  const confirmNonce = randomToken(24);
  const confirmNonceHash = await sha256Hex(confirmNonce);

  if (runtime.stripeSecretKey) {
    const client = createStripeClient(runtime.stripeSecretKey, runtime.fetchImpl ?? fetch);
    const session = await client.createCheckoutSession({
      successUrl: withSessionPlaceholder(successUrl),
      cancelUrl,
    });
    await runtime.store.saveCheckoutSession({
      sessionId: session.id,
      successUrl,
      cancelUrl,
      amountCents: PLUS_PRICE_CENTS,
      currency: PLUS_CURRENCY.toLowerCase(),
      status: 'open',
      confirmNonceHash,
      createdAt: now,
    });
    return json(
      { sessionId: session.id, url: session.url, amountCents: PLUS_PRICE_CENTS, confirmNonce },
      200,
      cors,
    );
  }

  if (!runtime.allowLocalCheckout) {
    return json({ error: 'checkout_unavailable' }, 503, cors);
  }

  const sessionId = `cs_test_local_${randomToken(12)}`;
  await runtime.store.saveCheckoutSession({
    sessionId,
    successUrl,
    cancelUrl,
    amountCents: PLUS_PRICE_CENTS,
    currency: PLUS_CURRENCY.toLowerCase(),
    status: 'open',
    confirmNonceHash,
    createdAt: now,
  });
  const checkoutUrl = new URL('/local/checkout', request.url);
  checkoutUrl.searchParams.set('session_id', sessionId);
  return json(
    { sessionId, url: checkoutUrl.toString(), amountCents: PLUS_PRICE_CENTS, confirmNonce },
    200,
    cors,
  );
}

async function confirmCheckout(request: Request, runtime: PlusRuntime, cors: HeadersInit): Promise<Response> {
  const body = await readJson(request);
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId : '';
  const nonce = typeof body.nonce === 'string' ? body.nonce : '';
  if (!sessionId) return json({ error: 'missing_session' }, 400, cors);
  if (!nonce) return json({ error: 'missing_nonce', plus: false }, 400, cors);

  const session = await runtime.store.getCheckoutSession(sessionId);
  if (!session) return json({ error: 'unknown_session', plus: false }, 404, cors);
  const nonceHash = await sha256Hex(nonce);
  if (!timingSafeEqual(nonceHash, session.confirmNonceHash)) {
    return json({ error: 'invalid_nonce', plus: false }, 403, cors);
  }

  const purchase = await runtime.store.getPurchaseBySession(sessionId);
  if (!purchase) {
    return json({ status: 'pending', plus: false }, 200, cors);
  }
  if (purchase.status !== 'paid') {
    return json({ status: 'refunded', plus: false }, 200, cors);
  }
  return json(await entitlementPayload(purchase, runtime), 200, cors);
}

async function handleWebhook(request: Request, runtime: PlusRuntime, cors: HeadersInit): Promise<Response> {
  const payload = await request.text();
  const verified = await verifyStripeSignature({
    secret: runtime.stripeWebhookSecret,
    payload,
    header: request.headers.get('Stripe-Signature'),
    nowMs: nowMs(runtime),
  });
  if (!verified.ok) {
    return json({ error: verified.reason === 'replayed' ? 'replayed_webhook' : 'forged_webhook' }, 400, cors);
  }

  let event: StripeEvent;
  try {
    event = JSON.parse(payload) as StripeEvent;
  } catch {
    return json({ error: 'invalid_event' }, 400, cors);
  }

  if (event.livemode === true) {
    return json({ error: 'live_mode_rejected' }, 400, cors);
  }
  if (!event.id || !event.type) {
    return json({ error: 'invalid_event' }, 400, cors);
  }
  if (await runtime.store.hasEvent(event.id)) {
    return json({ received: true, duplicate: true }, 200, cors);
  }

  const applied = await applyEvent(event, runtime);
  await runtime.store.recordEvent(event.id, nowMs(runtime));
  return json({ received: true, applied: applied.applied, reason: applied.reason }, 200, cors);
}

async function applyEvent(
  event: StripeEvent,
  runtime: PlusRuntime,
): Promise<{ applied: boolean; reason: string }> {
  const object = event.data?.object ?? {};
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    return grantFromCheckout(object, runtime);
  }
  if (event.type === 'charge.refunded') {
    return revokeFromRefund(object, runtime);
  }
  return { applied: false, reason: 'ignored' };
}

async function grantFromCheckout(
  object: Record<string, unknown>,
  runtime: PlusRuntime,
): Promise<{ applied: boolean; reason: string }> {
  const session = object as unknown as StripeCheckoutSession;
  if (session.livemode === true) return { applied: false, reason: 'live_mode_rejected' };
  if (session.payment_status !== 'paid') return { applied: false, reason: 'unpaid' };
  const amount = Number(session.amount_total);
  const currency = String(session.currency ?? '').toLowerCase();
  if (amount !== PLUS_PRICE_CENTS || currency !== PLUS_CURRENCY.toLowerCase()) {
    return { applied: false, reason: 'wrong_amount' };
  }
  if (session.metadata?.product !== PLUS_PRODUCT_METADATA) {
    return { applied: false, reason: 'wrong_product' };
  }
  if (!session.id) return { applied: false, reason: 'missing_email' };
  const created = await runtime.store.getCheckoutSession(session.id);
  if (!created) return { applied: false, reason: 'unknown_session' };

  const email = sessionEmail(session);
  if (!email) return { applied: false, reason: 'missing_email' };

  const existing = await runtime.store.getPurchaseBySession(session.id);
  if (existing?.status === 'refunded') return { applied: false, reason: 'already_refunded' };
  if (existing?.status === 'paid') return { applied: true, reason: 'already_paid' };

  const granted = await runtime.store.grantPurchase({
    sessionId: session.id,
    paymentIntentId: paymentIntentId(session.payment_intent),
    emailHash: await hashEmail(email, runtime.emailPepper),
    amountCents: amount,
    currency,
    status: 'paid',
    purchasedAt: nowMs(runtime),
    refundedAt: null,
  });
  await runtime.store.updateCheckoutSession(session.id, granted.status === 'paid' ? 'paid' : 'canceled');
  if (granted.status === 'refunded') return { applied: false, reason: 'already_refunded' };
  return { applied: true, reason: 'granted' };
}

async function revokeFromRefund(
  object: Record<string, unknown>,
  runtime: PlusRuntime,
): Promise<{ applied: boolean; reason: string }> {
  const amount = Number(object.amount ?? 0);
  const refunded = Number(object.amount_refunded ?? 0);
  const fullyRefunded = object.refunded === true || (amount > 0 && refunded >= amount);
  if (!fullyRefunded) return { applied: false, reason: 'partial_refund' };

  const paymentIntent =
    typeof object.payment_intent === 'string'
      ? object.payment_intent
      : object.payment_intent && typeof object.payment_intent === 'object'
        ? String((object.payment_intent as { id?: string }).id ?? '')
        : '';
  if (!paymentIntent) return { applied: false, reason: 'unknown_purchase' };

  await runtime.store.savePendingRefund(paymentIntent, nowMs(runtime));
  await runtime.store.markRefundedByPaymentIntent(paymentIntent, nowMs(runtime));
  const purchase = await runtime.store.getPurchaseByPaymentIntent(paymentIntent);
  if (purchase) return { applied: true, reason: 'revoked' };
  return { applied: true, reason: 'refund_stored' };
}

async function startRestore(request: Request, runtime: PlusRuntime, cors: HeadersInit): Promise<Response> {
  if (!runtime.emailSender.configured) {
    return json({ error: 'email_sender_not_configured' }, 503, cors);
  }

  const startedWall = Date.now();
  const body = await readJson(request);
  const email = typeof body.email === 'string' ? body.email : '';
  const ip = clientIp(request, runtime);
  const work = processRestoreStart(runtime, email, ip);
  if (runtime.waitUntil) runtime.waitUntil(work);
  else void work;

  await settleDelay(startedWall, runtime.restoreMinResponseMs ?? PLUS_RESTORE_MIN_RESPONSE_MS);
  return json({ ok: true, message: RESTORE_GENERIC_MESSAGE }, 200, cors);
}

async function processRestoreStart(runtime: PlusRuntime, email: string, ip: string): Promise<void> {
  const started = nowMs(runtime);
  await runtime.store.deleteExpiredRestoreTokens(started);
  const globalAllowed = await runtime.store.allowRateLimit('restore-global', 60, 15 * 60 * 1000, started);
  const ipAllowed = globalAllowed
    ? await runtime.store.allowRateLimit(`restore-ip:${ip}`, 8, 15 * 60 * 1000, started)
    : false;
  if (!ipAllowed || !isPlausibleEmail(email)) return;

  const emailHash = await hashEmail(email, runtime.emailPepper);
  const emailAllowed = await runtime.store.allowRateLimit(`restore-email:${emailHash}`, 4, 60 * 60 * 1000, started);
  if (!emailAllowed) return;

  const purchase = await runtime.store.getPaidPurchaseByEmailHash(emailHash);
  if (!purchase) return;

  const token = randomToken(32);
  const tokenHash = await sha256Hex(token);
  await runtime.store.saveRestoreToken(tokenHash, emailHash, started + 30 * 60 * 1000);
  try {
    await runtime.emailSender.sendRestoreLink(email, restoreLink(runtime.publicAppUrl, token));
  } catch {
    /* a send failure must not change the public restore response */
  }
}

async function finishRestore(request: Request, runtime: PlusRuntime, cors: HeadersInit): Promise<Response> {
  const body = await readJson(request);
  const token = typeof body.token === 'string' ? body.token : '';
  if (!token) return json({ ok: false, plus: false, message: 'That restore link is not valid.' }, 400, cors);
  const emailHash = await runtime.store.consumeRestoreToken(await sha256Hex(token), nowMs(runtime));
  if (!emailHash) {
    return json({ ok: false, plus: false, message: 'That restore link is not valid.' }, 400, cors);
  }
  const purchase = await runtime.store.getPaidPurchaseByEmailHash(emailHash);
  if (!purchase) {
    return json({ ok: false, plus: false, message: 'That restore link is not valid.' }, 400, cors);
  }
  return json({ ok: true, ...(await entitlementPayload(purchase, runtime)) }, 200, cors);
}

async function checkEntitlement(request: Request, runtime: PlusRuntime, cors: HeadersInit): Promise<Response> {
  const body = await readJson(request);
  const token = typeof body.token === 'string' ? body.token : '';
  const parsed = token ? await readEntitlementToken(runtime.entitlementSigningKey, token) : null;
  if (!parsed) return json({ plus: false }, 200, cors);
  if (nowMs(runtime) - parsed.originAt > PLUS_TOKEN_REFRESH_MAX_MS) {
    return json({ plus: false }, 200, cors);
  }
  const purchase = await runtime.store.getPurchaseBySession(parsed.receiptId);
  if (!purchase || purchase.status !== 'paid') return json({ plus: false }, 200, cors);
  return json(await entitlementPayload(purchase, runtime, parsed.originAt), 200, cors);
}

async function localCheckoutPage(url: URL, runtime: PlusRuntime, cors: HeadersInit): Promise<Response> {
  const sessionId = url.searchParams.get('session_id') ?? '';
  const session = await runtime.store.getCheckoutSession(sessionId);
  if (!session || session.status !== 'open') {
    return new Response('Checkout session is not available.', { status: 404, headers: cors });
  }
  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>WordSeek Plus test checkout</title>
    <style>
      body { font-family: sans-serif; margin: 0; background: #f3efe6; color: #1c1917; }
      main { max-width: 420px; margin: 48px auto; padding: 24px; background: white; border-radius: 16px; }
      label, input, button { display: block; width: 100%; }
      input, button { margin-top: 8px; padding: 12px; font: inherit; }
      button { margin-top: 16px; background: #6d28d9; color: white; border: 0; border-radius: 12px; }
      p { color: #57534e; }
    </style>
  </head>
  <body>
    <main>
      <p>Test mode. No card is charged.</p>
      <h1>${PLUS_PRODUCT_NAME}</h1>
      <p>${formatPlusPrice()} ${PLUS_CURRENCY} one-time.</p>
      <form method="post" action="/local/checkout/pay">
        <input type="hidden" name="session_id" value="${escapeHtml(session.sessionId)}" />
        <label>Email for the receipt and restore
          <input type="email" name="email" required autocomplete="email" />
        </label>
        <button type="submit">Pay ${formatPlusPrice()} in test mode</button>
      </form>
    </main>
  </body>
</html>`;
  return new Response(html, { status: 200, headers: { ...cors, 'Content-Type': 'text/html; charset=utf-8' } });
}

async function payLocalCheckout(request: Request, runtime: PlusRuntime, cors: HeadersInit): Promise<Response> {
  const form = await request.formData();
  const sessionId = String(form.get('session_id') ?? '');
  const email = String(form.get('email') ?? '');
  const session = await runtime.store.getCheckoutSession(sessionId);
  if (!session || session.status !== 'open' || !isPlausibleEmail(email)) {
    return json({ error: 'invalid_checkout' }, 400, cors);
  }

  const event = {
    id: `evt_test_local_${randomToken(8)}`,
    type: 'checkout.session.completed',
    livemode: false,
    data: {
      object: {
        id: session.sessionId,
        object: 'checkout.session',
        amount_total: PLUS_PRICE_CENTS,
        currency: PLUS_CURRENCY.toLowerCase(),
        payment_status: 'paid',
        status: 'complete',
        livemode: false,
        payment_intent: `pi_test_local_${session.sessionId.slice(-12)}`,
        customer_details: { email },
        metadata: { product: PLUS_PRODUCT_METADATA },
      },
    },
  };
  const payload = JSON.stringify(event);
  const timestamp = Math.floor(nowMs(runtime) / 1000);
  const signature = await signStripePayload(runtime.stripeWebhookSecret, payload, timestamp);
  const webhookResponse = await handleWebhook(
    new Request(new URL('/v1/webhooks/stripe', request.url), {
      method: 'POST',
      headers: { 'Stripe-Signature': signature, 'Content-Type': 'application/json' },
      body: payload,
    }),
    runtime,
    cors,
  );
  if (!webhookResponse.ok) {
    return json({ error: 'webhook_failed' }, 500, cors);
  }

  const success = new URL(session.successUrl);
  success.searchParams.set('session_id', session.sessionId);
  return Response.redirect(success.toString(), 303);
}

async function entitlementPayload(purchase: PurchaseRecord, runtime: PlusRuntime, originAt?: number) {
  const issuedAt = nowMs(runtime);
  const expiresAt = issuedAt + PLUS_TOKEN_TTL_MS;
  const firstIssuedAt = originAt ?? issuedAt;
  return {
    status: 'paid',
    plus: true,
    receiptId: purchase.sessionId,
    purchasedAt: purchase.purchasedAt,
    verifiedAt: issuedAt,
    expiresAt,
    token: await signEntitlementToken(runtime.entitlementSigningKey, {
      receiptId: purchase.sessionId,
      issuedAt,
      expiresAt,
      originAt: firstIssuedAt,
    }),
  };
}

function restoreLink(publicAppUrl: string, token: string): string {
  const url = new URL(publicAppUrl);
  url.searchParams.set('plus', '1');
  url.searchParams.set('restore', token);
  return url.toString();
}

function withSessionPlaceholder(successUrl: string): string {
  const url = new URL(successUrl);
  if (!url.searchParams.has('session_id')) {
    url.searchParams.set('session_id', '{CHECKOUT_SESSION_ID}');
  }
  return url.toString().replace('%7BCHECKOUT_SESSION_ID%7D', '{CHECKOUT_SESSION_ID}');
}

function isAllowedReturnUrl(value: string, runtime: PlusRuntime): boolean {
  try {
    const url = new URL(value);
    const allowed = runtime.allowedOrigins ?? (runtime.deployed ? DEPLOYED_ALLOWED_ORIGINS : LOCAL_ALLOWED_ORIGINS);
    return allowed.includes(url.origin) && url.pathname.startsWith('/word-search');
  } catch {
    return false;
  }
}

function corsHeaders(origin: string | null, runtime: PlusRuntime): Record<string, string> {
  const allowed = runtime.allowedOrigins ?? (runtime.deployed ? DEPLOYED_ALLOWED_ORIGINS : LOCAL_ALLOWED_ORIGINS);
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Stripe-Signature',
    Vary: 'Origin',
  };
  if (origin && allowed.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

function clientIp(request: Request, runtime: PlusRuntime): string {
  if (runtime.deployed) {
    return request.headers.get('CF-Connecting-IP') ?? 'unknown';
  }
  return request.headers.get('CF-Connecting-IP') ?? 'local';
}

function json(body: unknown, status: number, cors: HeadersInit): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const parsed = (await request.json()) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function nowMs(runtime: PlusRuntime): number {
  return runtime.now ? runtime.now() : Date.now();
}

async function settleDelay(started: number, delayMs: number): Promise<void> {
  const remaining = delayMs - (Date.now() - started);
  if (remaining > 0) {
    await new Promise((resolve) => setTimeout(resolve, remaining));
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
