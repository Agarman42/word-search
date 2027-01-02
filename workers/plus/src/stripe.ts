import { PLUS_PRODUCT_NAME } from '../../../src/lib/plus/catalog.ts';
import { PLUS_CURRENCY, PLUS_PRODUCT_METADATA } from '../../../src/lib/plus/offerConfig.ts';
import { planAmountCents, planLabel, type PlanId } from '../../../src/lib/plus/plans.ts';
import { isLiveStripeKey, isTestStripeKey } from './crypto.ts';

/**
 * Pinned request version. Basil moved subscription periods, invoice subscription
 * ids, and invoice payment intents. Webhook endpoints should use this version.
 * The Worker still accepts the older field names.
 */
export const STRIPE_API_VERSION = '2025-03-31.basil';

export interface StripeCheckoutSession {
  id: string;
  url: string | null;
  amount_total: number | null;
  currency: string | null;
  payment_status: string | null;
  status: string | null;
  livemode: boolean;
  payment_intent: string | { id?: string } | null;
  customer_details?: { email?: string | null } | null;
  customer_email?: string | null;
  metadata?: { product?: string | null } | null;
}

export interface StripeClient {
  createCheckoutSession(input: {
    successUrl: string;
    cancelUrl: string;
    plan: PlanId;
  }): Promise<{ id: string; url: string }>;
  createPortalSession(input: { customerId: string; returnUrl: string }): Promise<{ url: string }>;
  paymentIntentForInvoice(invoiceId: string): Promise<string | null>;
  invoiceIdForPaymentIntent(paymentIntent: string): Promise<string | null>;
  retrieveInvoice(invoiceId: string): Promise<Record<string, unknown> | null>;
  retrieveSubscription(subscriptionId: string): Promise<Record<string, unknown> | null>;
}

export function assertTestStripeKey(secretKey: string | undefined): void {
  if (isLiveStripeKey(secretKey)) {
    throw new Error('live_key_rejected');
  }
  if (secretKey && !isTestStripeKey(secretKey)) {
    throw new Error('invalid_stripe_key');
  }
}

function stripeAuthHeaders(secretKey: string, jsonBody: boolean): HeadersInit {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${secretKey}`,
    'Stripe-Version': STRIPE_API_VERSION,
  };
  if (jsonBody) headers['Content-Type'] = 'application/x-www-form-urlencoded';
  return headers;
}

export function createStripeClient(secretKey: string, fetchImpl: typeof fetch = fetch): StripeClient {
  assertTestStripeKey(secretKey);

  async function stripeGet(path: string): Promise<Record<string, unknown> | null> {
    const response = await fetchImpl(`https://api.stripe.com${path}`, {
      method: 'GET',
      headers: stripeAuthHeaders(secretKey, false),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as Record<string, unknown>;
    assertTestPayload(body);
    return body;
  }

  return {
    async createCheckoutSession(input) {
      const body = new URLSearchParams();
      body.set('mode', 'subscription');
      body.set('success_url', input.successUrl);
      body.set('cancel_url', input.cancelUrl);
      body.set('line_items[0][quantity]', '1');
      body.set('line_items[0][price_data][currency]', PLUS_CURRENCY.toLowerCase());
      body.set('line_items[0][price_data][unit_amount]', String(planAmountCents(input.plan)));
      body.set('line_items[0][price_data][recurring][interval]', 'year');
      body.set('line_items[0][price_data][product_data][name]', `${PLUS_PRODUCT_NAME} ${planLabel(input.plan)}`);
      body.set('metadata[product]', PLUS_PRODUCT_METADATA);
      body.set('metadata[plan]', input.plan);
      body.set('subscription_data[metadata][product]', PLUS_PRODUCT_METADATA);
      body.set('subscription_data[metadata][plan]', input.plan);

      const response = await fetchImpl('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: stripeAuthHeaders(secretKey, true),
        body,
      });
      if (!response.ok) {
        throw new Error('stripe_checkout_failed');
      }
      const session = (await response.json()) as StripeCheckoutSession;
      if (session.livemode) {
        throw new Error('live_mode_rejected');
      }
      if (!session.id || !session.url) {
        throw new Error('stripe_checkout_failed');
      }
      return { id: session.id, url: session.url };
    },
    async createPortalSession(input) {
      const body = new URLSearchParams();
      body.set('customer', input.customerId);
      body.set('return_url', input.returnUrl);
      const response = await fetchImpl('https://api.stripe.com/v1/billing_portal/sessions', {
        method: 'POST',
        headers: stripeAuthHeaders(secretKey, true),
        body,
      });
      if (!response.ok) {
        throw new Error('stripe_portal_failed');
      }
      const session = (await response.json()) as { url?: string; livemode?: boolean };
      if (session.livemode) {
        throw new Error('live_mode_rejected');
      }
      if (!session.url) {
        throw new Error('stripe_portal_failed');
      }
      return { url: session.url };
    },
    async paymentIntentForInvoice(invoiceId) {
      const params = new URLSearchParams({ invoice: invoiceId, limit: '10' });
      const list = await stripeGet(`/v1/invoice_payments?${params.toString()}`);
      return paymentIntentFromPaymentList(list);
    },
    async invoiceIdForPaymentIntent(paymentIntent) {
      const params = new URLSearchParams({
        limit: '10',
        'payment[type]': 'payment_intent',
        'payment[payment_intent]': paymentIntent,
      });
      const list = await stripeGet(`/v1/invoice_payments?${params.toString()}`);
      return invoiceIdFromPaymentList(list);
    },
    async retrieveInvoice(invoiceId) {
      return stripeGet(`/v1/invoices/${encodeURIComponent(invoiceId)}`);
    },
    async retrieveSubscription(subscriptionId) {
      return stripeGet(`/v1/subscriptions/${encodeURIComponent(subscriptionId)}`);
    },
  };
}

function assertTestPayload(body: Record<string, unknown>): void {
  if (body.livemode === true) throw new Error('live_mode_rejected');
  const data = body.data;
  if (!Array.isArray(data)) return;
  for (const entry of data) {
    if (entry && typeof entry === 'object' && (entry as { livemode?: boolean }).livemode === true) {
      throw new Error('live_mode_rejected');
    }
  }
}

export function stripeId(value: unknown): string | null {
  if (typeof value === 'string' && value) return value;
  if (value && typeof value === 'object' && typeof (value as { id?: unknown }).id === 'string') {
    const id = (value as { id: string }).id;
    return id || null;
  }
  return null;
}

export function paymentIntentId(value: unknown): string | null {
  return stripeId(value);
}

export function sessionEmail(session: {
  customer_details?: { email?: string | null } | null;
  customer_email?: string | null;
}): string | null {
  const email = session.customer_details?.email ?? session.customer_email ?? null;
  return email && email.trim() ? email : null;
}

function boundedPeriodEndMs(record: {
  current_period_start?: unknown;
  current_period_end?: unknown;
}): number | null {
  if (typeof record.current_period_end !== 'number') return null;
  if (
    typeof record.current_period_start === 'number' &&
    record.current_period_start > record.current_period_end
  ) {
    return null;
  }
  return record.current_period_end * 1000;
}

/** Top-level period on older subscriptions, or the soonest item period on Basil. */
export function subscriptionPeriodEndMs(subscription: unknown): number | null {
  if (!subscription || typeof subscription !== 'object') return null;
  const record = subscription as {
    current_period_start?: unknown;
    current_period_end?: unknown;
    items?: { data?: unknown };
  };
  const top = boundedPeriodEndMs(record);
  if (top != null) return top;
  const data = record.items?.data;
  if (!Array.isArray(data)) return null;
  let soonest: number | null = null;
  for (const item of data) {
    if (!item || typeof item !== 'object') continue;
    const end = boundedPeriodEndMs(item as { current_period_start?: unknown; current_period_end?: unknown });
    if (end == null) continue;
    if (soonest == null || end < soonest) soonest = end;
  }
  return soonest;
}

/** `invoice.subscription`, or Basil `invoice.parent.subscription_details.subscription`. */
export function invoiceSubscriptionId(invoice: unknown): string | null {
  if (!invoice || typeof invoice !== 'object') return null;
  const record = invoice as Record<string, unknown>;
  const direct = stripeId(record.subscription);
  if (direct) return direct;
  const parent = record.parent;
  if (!parent || typeof parent !== 'object') return null;
  const typed = parent as { type?: unknown; subscription_details?: { subscription?: unknown } };
  if (typed.type !== 'subscription_details') return null;
  return stripeId(typed.subscription_details?.subscription);
}

/** `invoice.payment_intent`, or `payments.data[].payment.payment_intent`. */
export function invoicePaymentIntentId(invoice: unknown): string | null {
  if (!invoice || typeof invoice !== 'object') return null;
  const record = invoice as Record<string, unknown>;
  return paymentIntentId(record.payment_intent) ?? paymentIntentFromPaymentList(record.payments);
}

export function paymentIntentFromPaymentList(list: unknown): string | null {
  if (!list || typeof list !== 'object') return null;
  const data = (list as { data?: unknown }).data;
  if (!Array.isArray(data)) return null;
  for (const entry of data) {
    const id = invoicePaymentEntryIntent(entry);
    if (id) return id;
  }
  return null;
}

function invoicePaymentEntryIntent(entry: unknown): string | null {
  if (!entry || typeof entry !== 'object') return null;
  const record = entry as { payment?: { payment_intent?: unknown }; payment_intent?: unknown };
  const nested =
    record.payment && typeof record.payment === 'object' ? stripeId(record.payment.payment_intent) : null;
  return nested ?? stripeId(record.payment_intent);
}

function invoiceIdFromPaymentList(list: unknown): string | null {
  if (!list || typeof list !== 'object') return null;
  const data = (list as { data?: unknown }).data;
  if (!Array.isArray(data)) return null;
  for (const entry of data) {
    if (!entry || typeof entry !== 'object') continue;
    const invoice = stripeId((entry as { invoice?: unknown }).invoice);
    if (invoice) return invoice;
  }
  return null;
}
