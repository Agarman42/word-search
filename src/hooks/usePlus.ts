import { useCallback, useMemo, useState } from 'react';
import { trackEvent } from '../lib/plus/analytics';
import { loadEntitlement, type PlusEntitlement } from '../lib/plus/entitlement';
import { isPlusCommerceEnabled } from '../lib/plus/flags';
import { getPaymentAdapter } from '../lib/plus/payments';

export function usePlus() {
  const commerceEnabled = useMemo(() => isPlusCommerceEnabled(), []);
  const [entitlement, setEntitlement] = useState<PlusEntitlement>(() => loadEntitlement());
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const adapter = useMemo(() => getPaymentAdapter(), []);
  const hasPlus = commerceEnabled && entitlement.plus;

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

  const restore = useCallback(async () => {
    setBusy(true);
    setStatus(null);
    try {
      const result = await adapter.restorePurchases();
      setEntitlement(result.entitlement);
      setStatus(result.message);
      return result.ok;
    } finally {
      setBusy(false);
    }
  }, [adapter]);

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
