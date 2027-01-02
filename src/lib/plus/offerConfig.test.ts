import { describe, expect, it } from 'vitest';
import {
  PLUS_CURRENCY,
  PLUS_PRICE_AMOUNT,
  PLUS_PRICE_CENTS,
  PLUS_REFUND_DAYS,
  SELLER_NAME,
  SUPPORT_EMAIL,
  formatAllAccessPrice,
  formatPlusPrice,
  plusCheckoutLabel,
  plusPriceLine,
  plusRefundLine,
  plusRenewalLine,
  shouldShowPlusPrice,
  supportMailtoHref,
} from './offerConfig';
import { resolvePlusCommerceEnabled } from './flags';
import { shouldShowPlusOffer } from './placement';

describe('plus offer config', () => {
  it('keeps price, refund, support, and seller in one place', () => {
    expect(PLUS_PRICE_AMOUNT).toBe(4.99);
    expect(PLUS_PRICE_CENTS).toBe(499);
    expect(PLUS_CURRENCY).toBe('USD');
    expect(PLUS_REFUND_DAYS).toBe(14);
    expect(SUPPORT_EMAIL).toBe('agarman.938@mail.grokbot.com');
    expect(SELLER_NAME).toBe('AWG Rentals');
    expect(SELLER_NAME).not.toMatch(/LLC|Inc|Corp/i);
    expect(formatPlusPrice()).toBe('$4.99');
    expect(formatAllAccessPrice()).toBe('$9.99');
    expect(plusPriceLine()).toBe('One game $4.99 per year, or All Access $9.99 per year.');
    expect(plusPriceLine()).not.toMatch(/No subscription|one-time unlock/i);
    expect(plusRenewalLine()).toMatch(/Canceling keeps access until the paid period ends/);
    expect(plusRefundLine()).toBe(
      'Full refund within 14 days of purchase, on request to support.',
    );
    expect(plusCheckoutLabel(true)).toBe('Unlock Plus for $4.99 per year (test, no charge)');
    expect(supportMailtoHref()).toBe('mailto:agarman.938@mail.grokbot.com');
  });

  it('hides price and paywall copy in production', () => {
    const production = resolvePlusCommerceEnabled({});
    expect(production).toBe(false);
    expect(shouldShowPlusPrice(production)).toBe(false);
    expect(
      shouldShowPlusOffer({
        commerceEnabled: production,
        hasPlus: false,
        hasFinishedDaily: true,
        surface: 'complete',
        justFinishedDaily: true,
      }),
    ).toBe(false);
  });

  it('shows the decided price and refund line in review mode', () => {
    const review = resolvePlusCommerceEnabled({ search: '?plus=1' });
    expect(review).toBe(true);
    expect(shouldShowPlusPrice(review)).toBe(true);
    expect(plusPriceLine()).toContain('$4.99');
    expect(plusRefundLine()).toContain('14 days');
  });
});
