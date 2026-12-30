export const CHECKOUT_PENDING_KEY = 'wordseek-plus-checkout-pending-v1';

export interface PendingCheckout {
  sessionId: string;
  nonce: string;
}

export function savePendingCheckout(pending: PendingCheckout): void {
  try {
    localStorage.setItem(CHECKOUT_PENDING_KEY, JSON.stringify(pending));
  } catch {
    /* quota or private mode */
  }
}

export function loadPendingCheckout(): PendingCheckout | null {
  try {
    const raw = localStorage.getItem(CHECKOUT_PENDING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingCheckout>;
    if (typeof parsed.sessionId !== 'string' || typeof parsed.nonce !== 'string') return null;
    return { sessionId: parsed.sessionId, nonce: parsed.nonce };
  } catch {
    return null;
  }
}

export function clearPendingCheckout(): void {
  try {
    localStorage.removeItem(CHECKOUT_PENDING_KEY);
  } catch {
    /* quota or private mode */
  }
}
