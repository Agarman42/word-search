import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadEntitlement } from './entitlement';
import { getPaymentAdapter, testPaymentAdapter } from './payments';

describe('test payment adapter', () => {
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

  it('ships only the test adapter', () => {
    expect(getPaymentAdapter().id).toBe('test');
    expect(getPaymentAdapter().isTest).toBe(true);
    expect(getPaymentAdapter().needsRestoreEmail).toBe(false);
  });

  it('simulates purchase and restore without a network call', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const bought = await testPaymentAdapter.purchasePlus('word-search');
    expect(bought.ok).toBe(true);
    expect(bought.entitlement.plus).toBe(true);
    expect(bought.entitlement.grants.map((grant) => grant.game)).toEqual(['word-search']);
    expect(bought.entitlement.source).toBe('test');
    expect(loadEntitlement().plus).toBe(true);

    const allAccess = await testPaymentAdapter.purchasePlus('all-access');
    expect(allAccess.entitlement.grants.some((grant) => grant.game === 'all' && !grant.legacy)).toBe(true);

    const restored = await testPaymentAdapter.restorePurchases();
    expect(restored.ok).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
