import { plusApiUrl, checkoutReturnUrls } from './apiConfig';
import { clearPendingCheckout, loadPendingCheckout, savePendingCheckout } from './checkoutPending';
import {
  clearPlusEntitlement,
  grantPlusEntitlement,
  grantServerEntitlement,
  loadEntitlement,
  parseGrants,
  saveEntitlement,
  type PlusEntitlement,
} from './entitlement';
import { isPlusCommerceEnabled } from './flags';
import { formatPlusPrice } from './offerConfig';
import { planLabel, YEAR_MS, type GameGrant, type PlanId } from './plans';

export type PaymentAdapterId = 'test' | 'stripe-checkout' | 'stripe-payment-link';

export interface PurchaseResult {
  ok: boolean;
  entitlement: PlusEntitlement;
  message: string;
}

export interface RestoreInput {
  email?: string;
  token?: string;
}

export interface RestoreResult {
  ok: boolean;
  entitlement: PlusEntitlement;
  message: string;
}

export interface PortalResult {
  ok: boolean;
  url?: string;
  message: string;
}

export interface PaymentAdapter {
  id: PaymentAdapterId;
  label: string;
  isTest: boolean;
  needsRestoreEmail: boolean;
  purchasePlus: (plan: PlanId) => Promise<PurchaseResult>;
  restorePurchases: (input?: RestoreInput) => Promise<RestoreResult>;
  completeCheckout?: (sessionId: string) => Promise<PurchaseResult>;
  syncEntitlement?: () => Promise<PlusEntitlement>;
  openPortal?: () => Promise<PortalResult>;
}

function grantForPlan(plan: PlanId, purchasedAt: number): GameGrant {
  const periodEnd = purchasedAt + YEAR_MS;
  if (plan === 'all-access') {
    return { game: 'all', periodEnd, cancelAtPeriodEnd: false, legacy: false };
  }
  return { game: plan, periodEnd, cancelAtPeriodEnd: false, legacy: false };
}

function mergeGrant(current: GameGrant[], next: GameGrant): GameGrant[] {
  if (next.game === 'all' && !next.legacy) {
    const legacy = current.filter((grant) => grant.legacy);
    return [...legacy, next];
  }
  const rest = current.filter((grant) => grant.game !== next.game);
  return [...rest, next];
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    const parsed = (await response.json()) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function applyServerGrant(body: Record<string, unknown>): PlusEntitlement | null {
  if (body.plus !== true) return null;
  if (typeof body.receiptId !== 'string' || typeof body.token !== 'string') return null;
  const purchasedAt = typeof body.purchasedAt === 'number' ? body.purchasedAt : Date.now();
  const verifiedAt = typeof body.verifiedAt === 'number' ? body.verifiedAt : Date.now();
  return grantServerEntitlement({
    receiptId: body.receiptId,
    purchasedAt,
    verifiedAt,
    token: body.token,
    expiresAt: typeof body.expiresAt === 'number' ? body.expiresAt : null,
    grants: parseGrants(body.grants, true),
  });
}

/** Local simulator. No network calls and no real charges. */
export const testPaymentAdapter: PaymentAdapter = {
  id: 'test',
  label: 'Test checkout',
  isTest: true,
  needsRestoreEmail: false,
  async purchasePlus(plan) {
    await wait(450);
    const purchasedAt = Date.now();
    const current = loadEntitlement();
    const receiptId = `test_${purchasedAt.toString(36)}`;
    const entitlement = grantPlusEntitlement('test', receiptId, purchasedAt, {
      grants: mergeGrant(current.grants, grantForPlan(plan, purchasedAt)),
    });
    const price = plan === 'all-access' ? '$9.99' : formatPlusPrice();
    return {
      ok: true,
      entitlement,
      message: `Test checkout for ${planLabel(plan)} at ${price} per year complete. No charge was made.`,
    };
  },
  async openPortal() {
    return {
      ok: false,
      message: 'This device is on the local test checkout. Open Manage or cancel to set the period end.',
    };
  },
  async restorePurchases() {
    await wait(280);
    const current = loadEntitlement();
    if (current.plus) {
      return {
        ok: true,
        entitlement: current,
        message: 'Plus is already unlocked on this device.',
      };
    }
    return {
      ok: false,
      entitlement: current,
      message: 'No Plus purchase was found on this device.',
    };
  },
};

export function createStripeCheckoutAdapter(apiUrl: string): PaymentAdapter {
  return {
    id: 'stripe-checkout',
    label: 'Test checkout',
    isTest: true,
    needsRestoreEmail: true,
    async purchasePlus(plan) {
      const current = loadEntitlement();
      try {
        const urls = checkoutReturnUrls();
        const response = await fetch(`${apiUrl}/v1/checkout`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            successUrl: urls.successUrl,
            cancelUrl: urls.cancelUrl,
            plan,
          }),
        });
        const body = await readJson(response);
        if (
          !response.ok ||
          typeof body.url !== 'string' ||
          typeof body.sessionId !== 'string' ||
          typeof body.confirmNonce !== 'string'
        ) {
          return {
            ok: false,
            entitlement: current,
            message: 'Checkout could not start. Try again in a moment.',
          };
        }
        if (!savePendingCheckout({ sessionId: body.sessionId, nonce: body.confirmNonce })) {
          return {
            ok: false,
            entitlement: current,
            message: 'Checkout could not save the confirm nonce on this device.',
          };
        }
        window.location.assign(body.url);
        return {
          ok: false,
          entitlement: current,
          message: 'Opening test checkout.',
        };
      } catch {
        return {
          ok: false,
          entitlement: current,
          message: 'Checkout could not start. Try again in a moment.',
        };
      }
    },
    async completeCheckout(sessionId: string) {
      const current = loadEntitlement();
      const pending = loadPendingCheckout(sessionId);
      const nonce = pending?.nonce ?? '';
      if (!nonce) {
        return {
          ok: false,
          entitlement: current,
          message: 'Checkout could not be confirmed on this device. Restore with the checkout email.',
        };
      }
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const response = await fetch(`${apiUrl}/v1/checkout/confirm`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId, nonce }),
        });
        const body = await readJson(response);
        const granted = applyServerGrant(body);
        if (granted) {
          clearPendingCheckout(sessionId);
          return {
            ok: true,
            entitlement: granted,
            message: 'Test checkout complete. No live charge was made.',
          };
        }
        if (body.status === 'refunded') {
          return {
            ok: false,
            entitlement: clearPlusEntitlement(),
            message: 'This purchase was refunded, so Plus is locked.',
          };
        }
        await wait(250);
      }
      return {
        ok: false,
        entitlement: current,
        message: 'Payment is still confirming. Restore with the checkout email if Plus stays locked.',
      };
    },
    async restorePurchases(input = {}) {
      const current = loadEntitlement();
      if (input.token) {
        const response = await fetch(`${apiUrl}/v1/restore/finish`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: input.token }),
        });
        const body = await readJson(response);
        const granted = applyServerGrant(body);
        if (granted) {
          return {
            ok: true,
            entitlement: granted,
            message: 'Plus is restored on this device.',
          };
        }
        return {
          ok: false,
          entitlement: current,
          message: 'That restore link is not valid.',
        };
      }

      const email = input.email?.trim() ?? '';
      if (!email) {
        return {
          ok: false,
          entitlement: current,
          message: 'Enter the email from checkout to restore Plus.',
        };
      }

      const response = await fetch(`${apiUrl}/v1/restore/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const body = await readJson(response);
      return {
        ok: false,
        entitlement: current,
        message:
          typeof body.message === 'string'
            ? body.message
            : 'If a Plus purchase is on file for that email, a restore link is on its way.',
      };
    },
    async syncEntitlement() {
      const current = loadEntitlement();
      if (current.source === 'test' || !current.token) return current;
      try {
        const response = await fetch(`${apiUrl}/v1/entitlement`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: current.token }),
        });
        if (!response.ok) return current;
        const body = await readJson(response);
        const granted = applyServerGrant(body);
        if (granted) return granted;
        if (body.plus === false) return clearPlusEntitlement();
        return current;
      } catch {
        return current;
      }
    },
    async openPortal() {
      const current = loadEntitlement();
      if (!current.token) {
        return { ok: false, message: 'Restore Plus before opening the billing portal.' };
      }
      try {
        const response = await fetch(`${apiUrl}/v1/billing/portal`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            token: current.token,
            returnUrl: window.location.href,
          }),
        });
        const body = await readJson(response);
        if (!response.ok || typeof body.url !== 'string') {
          return { ok: false, message: 'The billing portal could not open. Try again in a moment.' };
        }
        window.location.assign(body.url);
        return { ok: true, url: body.url, message: 'Opening the billing portal.' };
      } catch {
        return { ok: false, message: 'The billing portal could not open. Try again in a moment.' };
      }
    },
  };
}

export function cancelTestPlanAtPeriodEnd(): PlusEntitlement {
  const current = loadEntitlement();
  const grants = current.grants.map((grant) => (grant.legacy ? grant : { ...grant, cancelAtPeriodEnd: true }));
  const next = { ...current, grants };
  saveEntitlement(next);
  return next;
}

/**
 * Production stays on the local test adapter and keeps Plus hidden.
 * Review mode uses Stripe Checkout through the Plus worker when VITE_PLUS_API_URL is set.
 */
export function getPaymentAdapter(): PaymentAdapter {
  const apiUrl = plusApiUrl();
  if (apiUrl && isPlusCommerceEnabled()) {
    return createStripeCheckoutAdapter(apiUrl);
  }
  return testPaymentAdapter;
}
