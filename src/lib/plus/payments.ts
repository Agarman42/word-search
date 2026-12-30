import {
  grantPlusEntitlement,
  loadEntitlement,
  type PlusEntitlement,
} from './entitlement';
import { formatPlusPrice } from './offerConfig';

export type PaymentAdapterId = 'test' | 'stripe-checkout' | 'stripe-payment-link';

export interface PurchaseResult {
  ok: boolean;
  entitlement: PlusEntitlement;
  message: string;
}

export interface RestoreResult {
  ok: boolean;
  entitlement: PlusEntitlement;
  message: string;
}

export interface PaymentAdapter {
  id: PaymentAdapterId;
  label: string;
  isTest: boolean;
  purchasePlus: () => Promise<PurchaseResult>;
  restorePurchases: () => Promise<RestoreResult>;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** Local simulator. No network calls and no real charges. */
export const testPaymentAdapter: PaymentAdapter = {
  id: 'test',
  label: 'Test checkout',
  isTest: true,
  async purchasePlus() {
    await wait(450);
    const receiptId = `test_${Date.now().toString(36)}`;
    const entitlement = grantPlusEntitlement('test', receiptId);
    return {
      ok: true,
      entitlement,
      message: `Test checkout for ${formatPlusPrice()} complete. No charge was made.`,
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

/**
 * Swap this factory when Stripe Checkout or Payment Links are ready.
 * Keep the rest of the app on PaymentAdapter so UI does not change.
 */
export function getPaymentAdapter(): PaymentAdapter {
  return testPaymentAdapter;
}
