export const ENTITLEMENT_STORAGE_KEY = 'wordseek-plus-entitlement-v1';

export type EntitlementSource = 'none' | 'test' | 'stripe' | 'server';

export interface PlusEntitlement {
  plus: boolean;
  source: EntitlementSource;
  purchasedAt: number | null;
  receiptId: string | null;
  /** Reserved for a later server check. Local test grants skip this. */
  verifiedAt: number | null;
}

export const EMPTY_ENTITLEMENT: PlusEntitlement = {
  plus: false,
  source: 'none',
  purchasedAt: null,
  receiptId: null,
  verifiedAt: null,
};

function isSource(value: unknown): value is EntitlementSource {
  return value === 'none' || value === 'test' || value === 'stripe' || value === 'server';
}

export function parseEntitlement(raw: string | null): PlusEntitlement {
  if (!raw) return { ...EMPTY_ENTITLEMENT };
  try {
    const parsed = JSON.parse(raw) as Partial<PlusEntitlement>;
    if (!parsed || typeof parsed !== 'object') return { ...EMPTY_ENTITLEMENT };
    const plus = parsed.plus === true;
    return {
      plus,
      source: plus && isSource(parsed.source) ? parsed.source : plus ? 'test' : 'none',
      purchasedAt: typeof parsed.purchasedAt === 'number' ? parsed.purchasedAt : null,
      receiptId: typeof parsed.receiptId === 'string' ? parsed.receiptId : null,
      verifiedAt: typeof parsed.verifiedAt === 'number' ? parsed.verifiedAt : null,
    };
  } catch {
    return { ...EMPTY_ENTITLEMENT };
  }
}

export function loadEntitlement(): PlusEntitlement {
  try {
    return parseEntitlement(localStorage.getItem(ENTITLEMENT_STORAGE_KEY));
  } catch {
    return { ...EMPTY_ENTITLEMENT };
  }
}

export function saveEntitlement(entitlement: PlusEntitlement): void {
  try {
    localStorage.setItem(ENTITLEMENT_STORAGE_KEY, JSON.stringify(entitlement));
  } catch {
    /* quota or private mode */
  }
}

export function grantPlusEntitlement(
  source: EntitlementSource,
  receiptId: string,
  purchasedAt = Date.now(),
): PlusEntitlement {
  const next: PlusEntitlement = {
    plus: true,
    source,
    purchasedAt,
    receiptId,
    verifiedAt: source === 'test' ? purchasedAt : null,
  };
  saveEntitlement(next);
  return next;
}

export function clearPlusEntitlement(): PlusEntitlement {
  saveEntitlement({ ...EMPTY_ENTITLEMENT });
  return { ...EMPTY_ENTITLEMENT };
}

/**
 * Later server verification should:
 * 1. Send receiptId to a trusted endpoint.
 * 2. Accept Plus only when the server confirms a paid Checkout Session.
 * 3. Write source "server" and verifiedAt after that check.
 * This client never calls a payment network. See docs/PLUS.md.
 */
export function entitlementNeedsServerCheck(entitlement: PlusEntitlement): boolean {
  return entitlement.plus && entitlement.source !== 'test' && entitlement.verifiedAt == null;
}
