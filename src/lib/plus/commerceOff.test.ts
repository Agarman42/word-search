import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bindPlusForegroundRefresh } from '../../hooks/usePlus';
import { getPaymentAdapter } from './payments';

describe('commerce off', () => {
  const listeners = {
    window: [] as string[],
    document: [] as string[],
  };

  beforeEach(() => {
    listeners.window = [];
    listeners.document = [];
    vi.stubGlobal('window', {
      location: { search: '' },
      addEventListener: (type: string) => {
        listeners.window.push(type);
      },
      removeEventListener: () => undefined,
    });
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      addEventListener: (type: string) => {
        listeners.document.push(type);
      },
      removeEventListener: () => undefined,
    });
    vi.stubGlobal('sessionStorage', {
      getItem: () => null,
      setItem: () => undefined,
      removeItem: () => undefined,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('adds no focus or visibility listener and makes no network call', () => {
    const refresh = vi.fn();
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const unbind = bindPlusForegroundRefresh(false, refresh);
    expect(listeners.window).toEqual([]);
    expect(listeners.document).toEqual([]);
    expect(getPaymentAdapter().syncEntitlement).toBeUndefined();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
    unbind();
  });
});
