import { useCallback, useEffect, useMemo, useState } from 'react';
import { trackEvent } from '../lib/plus/analytics';
import { clearPendingCheckout } from '../lib/plus/checkoutPending';
import {
  applyOfflineGrace,
  loadEntitlementForRender,
  type PlusEntitlement,
} from '../lib/plus/entitlement';
import { isCurrentReviewSession, isPlusCommerceEnabled } from '../lib/plus/flags';
import { coversGame, GAME_IDS, type GameId, type PlanId } from '../lib/plus/plans';
import { applyReviewUnlock, grantsReviewPlus, readReviewUnlock } from '../lib/reviewUnlock';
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

export function bindPlusForegroundRefresh(commerceEnabled: boolean, refresh: () => void): () => void {
  if (!commerceEnabled || typeof window === 'undefined' || typeof document === 'undefined') {
    return () => undefined;
  }
  const onReturn = () => {
    if (document.visibilityState === 'visible') refresh();
  };
  window.addEventListener('focus', onReturn);
  document.addEventListener('visibilitychange', onReturn);
  return () => {
    window.removeEventListener('focus', onReturn);
    document.removeEventListener('visibilitychange', onReturn);
  };
}

export function usePlus() {
  const commerceEnabled = useMemo(() => isPlusCommerceEnabled(), []);
  const reviewMode = useMemo(() => isCurrentReviewSession(), []);
  const [reviewUnlock, setReviewUnlockState] = useState(() => readReviewUnlock());
  const [entitlement, setEntitlement] = useState<PlusEntitlement>(() => loadEntitlementForRender());
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const adapter = useMemo(() => getPaymentAdapter(), []);
  const hasGame = useCallback(
    (game: GameId) => {
      if (grantsReviewPlus(reviewMode, reviewUnlock)) return true;
      if (!commerceEnabled || !entitlement.plus) return false;
      return coversGame(entitlement.grants, game, Date.now());
    },
    [commerceEnabled, entitlement, reviewMode, reviewUnlock],
  );
  const hasAnyPlus = GAME_IDS.some((game) => hasGame(game));
  const hasPlus = hasGame('word-search');
  const setReviewUnlock = useCallback((on: boolean) => {
    setReviewUnlockState(applyReviewUnlock(reviewMode, on));
  }, [reviewMode]);

  const refreshEntitlement = useCallback(async () => {
    const locked = applyOfflineGrace(loadEntitlementForRender());
    setEntitlement(locked);
    if (!adapter.syncEntitlement) return locked;
    const next = await adapter.syncEntitlement();
    setEntitlement(next);
    return next;
  }, [adapter]);

  useEffect(() => {
    if (!commerceEnabled) return;
    let cancelled = false;

    const run = async () => {
      const returned = readCheckoutReturn();
      if (returned.cancel) {
        if (returned.sessionId) clearPendingCheckout(returned.sessionId);
        else clearPendingCheckout();
        setStatus('Checkout was canceled. No charge was made.');
        stripCheckoutParams();
        if (!cancelled) await refreshEntitlement();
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
      if (!cancelled) await refreshEntitlement();
    };

    void run();

    const unbind = bindPlusForegroundRefresh(commerceEnabled, () => {
      void refreshEntitlement();
    });
    return () => {
      cancelled = true;
      unbind();
    };
  }, [adapter, commerceEnabled, refreshEntitlement]);

  const purchase = useCallback(async (plan: PlanId) => {
    trackEvent('plus_tap', { surface: 'plus_screen', plan });
    setBusy(true);
    setStatus(null);
    try {
      const result = await adapter.purchasePlus(plan);
      setEntitlement(result.entitlement);
      setStatus(result.message);
      if (result.ok) {
        trackEvent('test_purchase', { adapter: adapter.id, plan });
      }
      return result.ok;
    } finally {
      setBusy(false);
    }
  }, [adapter]);

  const openPortal = useCallback(async () => {
    if (!adapter.openPortal) {
      setStatus('Billing portal is not available on this checkout.');
      return false;
    }
    setBusy(true);
    setStatus(null);
    try {
      const result = await adapter.openPortal();
      setStatus(result.message);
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
    reviewMode,
    reviewUnlock,
    setReviewUnlock,
    hasPlus,
    hasAnyPlus,
    hasGame,
    entitlement,
    adapter,
    busy,
    status,
    purchase,
    restore,
    openPortal,
    replaceEntitlement: setEntitlement,
  };
}
