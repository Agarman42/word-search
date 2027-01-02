import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ENTITLEMENT_STORAGE_KEY,
  entitlementNeedsServerCheck,
  grantPlusEntitlement,
  loadEntitlement,
  parseEntitlement,
} from './entitlement';
import { PLUS_OFFLINE_GRACE_MS } from './offerConfig';

describe('plus entitlement', () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('starts locked and persists a test grant', () => {
    expect(loadEntitlement().plus).toBe(false);
    const granted = grantPlusEntitlement('test', 'test_abc', 1000);
    expect(granted.plus).toBe(true);
    expect(loadEntitlement().receiptId).toBe('test_abc');
    expect(store.get(ENTITLEMENT_STORAGE_KEY)).toContain('test_abc');
  });

  it('treats broken storage as locked', () => {
    expect(parseEntitlement('not-json').plus).toBe(false);
  });

  it('asks for a later server check on non-test grants', () => {
    expect(
      entitlementNeedsServerCheck({
        plus: true,
        grants: [],
        source: 'stripe',
        purchasedAt: 1,
        receiptId: 'cs_123',
        verifiedAt: null,
        token: null,
        expiresAt: null,
      }),
    ).toBe(true);
    expect(
      entitlementNeedsServerCheck({
        plus: true,
        grants: [],
        source: 'test',
        purchasedAt: 1,
        receiptId: 'test_1',
        verifiedAt: 1,
        token: null,
        expiresAt: null,
      }),
    ).toBe(false);
  });

  it('keeps a locked server token after the offline grace period', () => {
    const locked = parseEntitlement(
      JSON.stringify({
        plus: false,
        grants: [{ game: 'all', periodEnd: null, cancelAtPeriodEnd: false, legacy: true }],
        source: 'server',
        purchasedAt: 1,
        receiptId: 'cs_1',
        verifiedAt: 1,
        token: 'signed_token',
        expiresAt: 2,
      }),
    );
    expect(locked.plus).toBe(false);
    expect(locked.token).toBe('signed_token');
    expect(locked.grants[0]?.legacy).toBe(true);

    const earlier = parseEntitlement(
      JSON.stringify({ plus: true, source: 'test', purchasedAt: 1, receiptId: 'old_plus' }),
    );
    expect(earlier.plus).toBe(true);
    expect(earlier.grants).toEqual([
      { game: 'all', periodEnd: null, cancelAtPeriodEnd: false, legacy: true },
    ]);
    expect(PLUS_OFFLINE_GRACE_MS).toBeGreaterThan(0);
  });
});
