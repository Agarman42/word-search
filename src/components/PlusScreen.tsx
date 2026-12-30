import { useEffect, useState } from 'react';
import { PLUS_FEATURES, PLUS_PRODUCT_NAME } from '../lib/plus/catalog';
import { plusCheckoutLabel, plusPriceLine, plusRefundLine } from '../lib/plus/offerConfig';
import { trackEvent } from '../lib/plus/analytics';
import type { PaymentAdapter } from '../lib/plus/payments';
import { IconBack } from './Icons';
import { ScreenHeader } from './ScreenHeader';

interface PlusScreenProps {
  hasPlus: boolean;
  busy: boolean;
  status: string | null;
  adapter: PaymentAdapter;
  onBack: () => void;
  onPurchase: () => void;
  onRestore: (email?: string) => void;
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
}

export function PlusScreen({
  hasPlus,
  busy,
  status,
  adapter,
  onBack,
  onPurchase,
  onRestore,
  onOpenPrivacy,
  onOpenTerms,
}: PlusScreenProps) {
  const [restoreEmail, setRestoreEmail] = useState('');

  useEffect(() => {
    trackEvent('paywall_view', { source: 'plus_screen' });
  }, []);

  return (
    <div className="screen plus-screen">
      <div className="plus-top">
        <button type="button" className="btn-icon-only" onClick={onBack} aria-label="Back">
          <IconBack />
        </button>
        <ScreenHeader
          title={PLUS_PRODUCT_NAME}
          subtitle="Keep today's daily free. Unlock the extra shelf when you want more."
        />
      </div>

      {adapter.isTest && (
        <p className="plus-test-banner" role="status">
          {adapter.id === 'stripe-checkout'
            ? 'Test mode. Checkout uses the Plus worker. No live payment is taken.'
            : 'Test mode. Purchases are simulated on this device. No payment is taken.'}
        </p>
      )}

      <section className="plus-hero panel-card">
        <p className="plus-kicker">{hasPlus ? 'Unlocked' : 'One-time unlock'}</p>
        <h3 className="plus-hero-title">{hasPlus ? 'Plus is on for this device' : 'More puzzles, same calm game'}</h3>
        <p className="plus-hero-copy">{plusPriceLine()}</p>
        {!hasPlus && (
          <button
            type="button"
            className="btn btn-primary btn-glow plus-buy"
            onClick={onPurchase}
            disabled={busy}
          >
            {busy ? 'Working...' : plusCheckoutLabel(adapter.isTest)}
          </button>
        )}
        <p className="plus-refund-line">{plusRefundLine()}</p>
        {adapter.needsRestoreEmail && (
          <label className="plus-restore-field">
            Checkout email
            <input
              type="email"
              name="restore-email"
              autoComplete="email"
              value={restoreEmail}
              onChange={(event) => setRestoreEmail(event.target.value)}
              placeholder="name@example.com"
            />
          </label>
        )}
        <button
          type="button"
          className="btn btn-glass plus-restore"
          onClick={() => onRestore(adapter.needsRestoreEmail ? restoreEmail : undefined)}
          disabled={busy}
        >
          Restore purchase
        </button>
        {adapter.needsRestoreEmail && (
          <p className="plus-restore-hint">We never say whether that email bought Plus.</p>
        )}
        {status && <p className="plus-status">{status}</p>}
      </section>

      <section className="plus-feature-list" aria-label="What Plus includes">
        {PLUS_FEATURES.map((feature) => (
          <article key={feature.id} className="plus-feature panel-card">
            <h3>{feature.title}</h3>
            <p>{feature.detail}</p>
          </article>
        ))}
      </section>

      <p className="plus-free-note">
        Today's daily, streaks, sharing, categories, and the current packs stay free.
      </p>

      <div className="plus-legal-links">
        <button type="button" className="plus-text-link" onClick={onOpenPrivacy}>
          Privacy draft
        </button>
        <button type="button" className="plus-text-link" onClick={onOpenTerms}>
          Terms draft
        </button>
      </div>
    </div>
  );
}
