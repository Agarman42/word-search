import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PLUS_OFFLINE_GRACE_MS } from './offerConfig';
import {
  applyOfflineGrace,
  grantPlusEntitlement,
  grantServerEntitlement,
  loadEntitlement,
  loadEntitlementForRender,
} from './entitlement';
import { createStripeCheckoutAdapter } from './payments';

describe('offline grace and server errors', () => {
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

  it('does not lock an existing local test unlock with the offline grace', () => {
    grantPlusEntitlement('test', 'test_abc', 1_000);
    const kept = applyOfflineGrace(loadEntitlement(), 1_000 + PLUS_OFFLINE_GRACE_MS + 1);
    expect(kept.plus).toBe(true);
    expect(kept.source).toBe('test');
  });

  it('locks Plus after 7 days offline but keeps the signed token', () => {
    grantServerEntitlement({
      receiptId: 'cs_1',
      purchasedAt: 1,
      verifiedAt: 1_000,
      token: 'signed_token',
      expiresAt: 2_000,
    });
    const locked = applyOfflineGrace(loadEntitlement(), 1_000 + PLUS_OFFLINE_GRACE_MS + 1);
    expect(locked.plus).toBe(false);
    expect(locked.token).toBe('signed_token');
    expect(loadEntitlementForRender(1_000 + PLUS_OFFLINE_GRACE_MS + 1).token).toBe('signed_token');
  });

  it('keeps the entitlement on 5xx, 429, and network errors', async () => {
    grantServerEntitlement({
      receiptId: 'cs_1',
      purchasedAt: 1,
      verifiedAt: Date.now(),
      token: 'signed_token',
    });
    const adapter = createStripeCheckoutAdapter('http://127.0.0.1:8787');

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: 'server_error' }), { status: 500 })),
    );
    expect((await adapter.syncEntitlement?.())?.plus).toBe(true);

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: 'rate_limited' }), { status: 429 })),
    );
    expect((await adapter.syncEntitlement?.())?.token).toBe('signed_token');

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline');
      }),
    );
    expect((await adapter.syncEntitlement?.())?.plus).toBe(true);
  });

  it('clears the entitlement only when a successful response says plus is false', async () => {
    grantServerEntitlement({
      receiptId: 'cs_1',
      purchasedAt: 1,
      verifiedAt: Date.now(),
      token: 'signed_token',
    });
    const adapter = createStripeCheckoutAdapter('http://127.0.0.1:8787');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ plus: false }), { status: 200 })),
    );
    expect((await adapter.syncEntitlement?.())?.plus).toBe(false);
    expect(loadEntitlement().token).toBeNull();
  });
});
