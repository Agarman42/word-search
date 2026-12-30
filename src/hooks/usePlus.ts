import { useCallback, useEffect, useMemo, useState } from 'react';
import { trackEvent } from '../lib/plus/analytics';
import { loadEntitlement, type PlusEntitlement } from '../lib/plus/entitlement';
import { isPlusCommerceEnabled } from '../lib/plus/flags';
import { getPaymentAdapter } from '../lib/plus/payments';

function readCheckoutReturn(): { sessionId: string | null; restoreToken: string | null; cancel: boolean } {
  if (typeof window === 'undefined') {
    return { sessionId: null, restoreToken: null, cancel: false };
  }
  const params = new URLSearchParams(window.location.search);
  return {
    sessionId: params.get('checkout') === 'success' ? params.get('session_id') : null,
    restoreToken: params.get('restore'),
    cancel: params.get('checkout') === 'cancel',
  };
}

function stripCheckoutParams(): void {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams(window.location.search);
  params.delete('checkout');
  params.delete('session_id');
  params.delete('restore');
  const query = params.toString();
  const next = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
  window.history.replaceState(null, '', next);
}

export function usePlus() {
  const commerceEnabled = useMemo(() => isPlusCommerceEnabled(), []);
  const [entitlement, setEntitlement] = useState<PlusEntitlement>(() => loadEntitlement());
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const adapter = useMemo(() => getPaymentAdapter(), []);
  const hasPlus = commerceEnabled && entitlement.plus;

  useEffect(() => {
    if (!commerceEnabled) return;
    let cancelled = false;

    const run = async () => {
      const returned = readCheckoutReturn();
      if (returned.cancel) {
        setStatus('Checkout was canceled. No charge was made.');
        stripCheckoutParams();
        return;
      }
      if (returned.sessionId && adapter.completeCheckout) {
        setBusy(true);
        try {
          const result = await adapter.completeCheckout(returned.sessionId);
          if (!cancelled) {
            setEntitlement(result.entitlement);
            setStatus(result.message);
          }
        } finally {
          if (!cancelled) setBusy(false);
          stripCheckoutParams();
        }
        return;
      }
      if (returned.restoreToken) {
        setBusy(true);
        try {
          const result = await adapter.restorePurchases({ token: returned.restoreToken });
          if (!cancelled) {
            setEntitlement(result.entitlement);
            setStatus(result.message);
          }
        } finally {
          if (!cancelled) setBusy(false);
          stripCheckoutParams();
        }
        return;
      }
      if (adapter.syncEntitlement) {
        const next = await adapter.syncEntitlement();
        if (!cancelled) setEntitlement(next);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [adapter, commerceEnabled]);

  const purchase = useCallback(async () => {
    trackEvent('plus_tap', { surface: 'plus_screen' });
    setBusy(true);
    setStatus(null);
    try {
      const result = await adapter.purchasePlus();
      setEntitlement(result.entitlement);
      setStatus(result.message);
      if (result.ok) {
        trackEvent('test_purchase', { adapter: adapter.id });
      }
      return result.ok;
    } finally {
      setBusy(false);
    }
  }, [adapter]);

  const restore = useCallback(
    async (email?: string) => {
      setBusy(true);
      setStatus(null);
      try {
        const result = await adapter.restorePurchases({ email });
        setEntitlement(result.entitlement);
        setStatus(result.message);
        return result.ok;
      } finally {
        setBusy(false);
      }
    },
    [adapter],
  );

  return {
    commerceEnabled,
    hasPlus,
    entitlement,
    adapter,
    busy,
    status,
    purchase,
    restore,
  };
}
