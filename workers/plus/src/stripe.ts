import { PLUS_PRODUCT_NAME } from '../../../src/lib/plus/catalog.ts';
import { PLUS_CURRENCY, PLUS_PRICE_CENTS, PLUS_PRODUCT_METADATA } from '../../../src/lib/plus/offerConfig.ts';
import { isLiveStripeKey, isTestStripeKey } from './crypto.ts';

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
  }): Promise<{ id: string; url: string }>;
}

export function assertTestStripeKey(secretKey: string | undefined): void {
  if (isLiveStripeKey(secretKey)) {
    throw new Error('live_key_rejected');
  }
  if (secretKey && !isTestStripeKey(secretKey)) {
    throw new Error('invalid_stripe_key');
  }
}

export function createStripeClient(secretKey: string, fetchImpl: typeof fetch = fetch): StripeClient {
  assertTestStripeKey(secretKey);
  return {
    async createCheckoutSession(input) {
      const body = new URLSearchParams();
      body.set('mode', 'payment');
      body.set('success_url', input.successUrl);
      body.set('cancel_url', input.cancelUrl);
      body.set('customer_creation', 'always');
      body.set('line_items[0][quantity]', '1');
      body.set('line_items[0][price_data][currency]', PLUS_CURRENCY.toLowerCase());
      body.set('line_items[0][price_data][unit_amount]', String(PLUS_PRICE_CENTS));
      body.set('line_items[0][price_data][product_data][name]', PLUS_PRODUCT_NAME);
      body.set('metadata[product]', PLUS_PRODUCT_METADATA);

      const response = await fetchImpl('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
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
  };
}

export function paymentIntentId(value: StripeCheckoutSession['payment_intent']): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value;
  return typeof value.id === 'string' ? value.id : null;
}

export function sessionEmail(session: {
  customer_details?: { email?: string | null } | null;
  customer_email?: string | null;
}): string | null {
  const email = session.customer_details?.email ?? session.customer_email ?? null;
  return email && email.trim() ? email : null;
}
