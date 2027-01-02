import { useState } from 'react';
import type { PlusEntitlement } from '../lib/plus/entitlement';
import { plusRefundLine, plusRenewalLine } from '../lib/plus/offerConfig';
import { planLabel, type GameId, type PlanId } from '../lib/plus/plans';
import { cancelTestPlanAtPeriodEnd } from '../lib/plus/payments';
import { IconBack } from './Icons';
import { ScreenHeader } from './ScreenHeader';

interface ManageScreenProps {
  entitlement: PlusEntitlement;
  busy: boolean;
  status: string | null;
  onBack: () => void;
  onOpenPortal: () => void;
  onEntitlement?: (entitlement: PlusEntitlement) => void;
}

function grantTitle(game: GameId | 'all', legacy: boolean): string {
  if (legacy) return 'Earlier Plus purchase';
  if (game === 'all') return planLabel('all-access');
  return planLabel(game as PlanId);
}

function formatWhen(ms: number | null): string {
  if (ms == null) return 'Does not expire';
  return new Date(ms).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function ManageScreen({ entitlement, busy, status, onBack, onOpenPortal, onEntitlement }: ManageScreenProps) {
  const [localStatus, setLocalStatus] = useState<string | null>(null);
  const grants = entitlement.plus ? entitlement.grants : [];
  const canCancelHere = entitlement.source === 'test' && grants.some((grant) => !grant.legacy && !grant.cancelAtPeriodEnd);

  return (
    <div className="screen plus-screen manage-screen">
      <div className="plus-top">
        <button type="button" className="btn-icon-only" onClick={onBack} aria-label="Back">
          <IconBack />
        </button>
        <ScreenHeader title="Manage Plus" subtitle="Billing stays with the checkout customer." />
      </div>

      <section className="plus-hero panel-card">
        {grants.length === 0 ? (
          <p className="plus-hero-copy">No yearly plan on this device yet.</p>
        ) : (
          <div className="manage-grid">
            {grants.map((grant) => (
              <article key={`${grant.game}-${grant.legacy ? 'legacy' : 'plan'}`} className="manage-card">
                <h3>{grantTitle(grant.game, grant.legacy)}</h3>
                <p>{grant.legacy ? 'Kept from the earlier one-time checkout.' : `Renews ${formatWhen(grant.periodEnd)}`}</p>
                <p>{grant.cancelAtPeriodEnd ? 'Cancels when the paid period ends.' : 'Access is on.'}</p>
              </article>
            ))}
          </div>
        )}
        <p className="plus-refund-line">{plusRenewalLine()}</p>
        <p className="plus-refund-line">{plusRefundLine()} A refund removes only the access that purchase granted.</p>
        <button type="button" className="btn btn-primary btn-glow plus-buy" onClick={onOpenPortal} disabled={busy}>
          {busy ? 'Working...' : 'Open billing portal'}
        </button>
        {canCancelHere && (
          <button
            type="button"
            className="btn btn-glass plus-restore"
            onClick={() => {
              const next = cancelTestPlanAtPeriodEnd();
              onEntitlement?.(next);
              setLocalStatus('Cancellation is set. Access stays until the paid period ends.');
            }}
          >
            Cancel at period end
          </button>
        )}
        {(localStatus || status) && <p className="plus-status">{localStatus ?? status}</p>}
      </section>
    </div>
  );
}
