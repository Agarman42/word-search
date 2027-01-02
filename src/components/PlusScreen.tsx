import { useEffect, useState } from 'react';
import { PLUS_PRODUCT_NAME } from '../lib/plus/catalog';
import {
  formatAllAccessPrice,
  formatPlusPrice,
  plusRefundLine,
  plusRenewalLine,
} from '../lib/plus/offerConfig';
import { ALL_ACCESS_SAVE_LABEL, PLAN_IDS, planLabel, type PlanId } from '../lib/plus/plans';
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
  onPurchase: (plan: PlanId) => void;
  onRestore: (email?: string) => void;
  onManage: () => void;
  onOpenPrivacy: () => void;
  onOpenTerms: () => void;
}

const PLAN_COPY: Record<PlanId, string> = {
  'word-search': 'Archive, packs, large boards, themes, stats',
  crossword: 'Archive, weekday midi, classic, reveals',
  'phrase-flip': 'Archive dates and Trio',
  'all-access': 'Every game, including future games',
};

export function PlusScreen({
  hasPlus,
  busy,
  status,
  adapter,
  onBack,
  onPurchase,
  onRestore,
  onManage,
  onOpenPrivacy,
  onOpenTerms,
}: PlusScreenProps) {
  const [plan, setPlan] = useState<PlanId>('all-access');
  const [restoreEmail, setRestoreEmail] = useState('');
  const price = plan === 'all-access' ? formatAllAccessPrice() : formatPlusPrice();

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
          subtitle="Today's daily stays free. Plus extras follow the games you choose."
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
        <p className="plus-kicker">{hasPlus ? 'Unlocked' : 'Yearly plans'}</p>
        <h3 className="plus-hero-title">{hasPlus ? 'Plus is on for this device' : 'Pick one game, or every game'}</h3>
        <div className="plus-plan-grid" role="listbox" aria-label="Plus plans">
          {PLAN_IDS.map((id) => {
            const selected = plan === id;
            return (
              <button
                key={id}
                type="button"
                role="option"
                aria-selected={selected}
                className={`plus-plan ${selected ? 'is-selected' : ''} ${id === 'all-access' ? 'is-best' : ''}`}
                onClick={() => setPlan(id)}
              >
                <span className="plus-plan-name">{planLabel(id)}</span>
                {id === 'all-access' && (
                  <span className="plus-plan-badge">
                    Best value · {ALL_ACCESS_SAVE_LABEL}
                  </span>
                )}
                <span className="plus-plan-price">
                  {id === 'all-access' ? formatAllAccessPrice() : formatPlusPrice()} / year
                </span>
                <span className="plus-plan-detail">{PLAN_COPY[id]}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className="btn btn-primary btn-glow plus-buy"
          aria-label={`Unlock Plus ${planLabel(plan)}`}
          onClick={() => onPurchase(plan)}
          disabled={busy}
        >
          {busy ? 'Working...' : `Unlock ${planLabel(plan)} for ${price} per year`}
        </button>
        <p className="plus-refund-line">{plusRenewalLine()}</p>
        <p className="plus-refund-line">{plusRefundLine()}</p>
        <button type="button" className="btn btn-glass plus-restore" onClick={onManage} disabled={busy}>
          Manage or cancel
        </button>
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
        <p className="plus-restore-hint">The same reply is sent for every email.</p>
        {status && <p className="plus-status">{status}</p>}
      </section>

      <p className="plus-free-note">Today's daily stays free in every game. Plus extras apply only to games you have paid for.</p>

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
