import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PLUS_CHECKOUT_PENDING_TTL_MS } from './offerConfig';
import {
  CHECKOUT_PENDING_KEY,
  clearPendingCheckout,
  loadPendingCheckout,
  savePendingCheckout,
} from './checkoutPending';

describe('pending checkout storage', () => {
  const local = new Map<string, string>();
  const session = new Map<string, string>();

  beforeEach(() => {
    local.clear();
    session.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => local.get(key) ?? null,
      setItem: (key: string, value: string) => {
        local.set(key, value);
      },
      removeItem: (key: string) => {
        local.delete(key);
      },
    });
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => session.get(key) ?? null,
      setItem: (key: string, value: string) => {
        session.set(key, value);
      },
      removeItem: (key: string) => {
        session.delete(key);
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('stores nonces by session id and supports two tabs worth of sessions', () => {
    expect(savePendingCheckout({ sessionId: 'cs_a', nonce: 'nonce_a' }, 1000)).toBe(true);
    expect(savePendingCheckout({ sessionId: 'cs_b', nonce: 'nonce_b' }, 1000)).toBe(true);
    expect(loadPendingCheckout('cs_a', 1000)?.nonce).toBe('nonce_a');
    expect(loadPendingCheckout('cs_b', 1000)?.nonce).toBe('nonce_b');
  });

  it('expires a pending nonce and clears one session on cancel', () => {
    savePendingCheckout({ sessionId: 'cs_a', nonce: 'nonce_a' }, 1000);
    expect(loadPendingCheckout('cs_a', 1000 + PLUS_CHECKOUT_PENDING_TTL_MS + 1)).toBeNull();
    savePendingCheckout({ sessionId: 'cs_b', nonce: 'nonce_b' }, 2000);
    clearPendingCheckout('cs_b');
    expect(loadPendingCheckout('cs_b', 2000)).toBeNull();
  });

  it('returns false when the nonce cannot be saved', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => undefined,
    });
    expect(savePendingCheckout({ sessionId: 'cs_a', nonce: 'nonce_a' })).toBe(false);
    expect(local.get(CHECKOUT_PENDING_KEY)).toBeUndefined();
  });
});
