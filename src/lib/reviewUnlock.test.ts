/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import { ENTITLEMENT_STORAGE_KEY } from './plus/entitlement';
import { reviewSessionFrom } from './plus/flags';
import {
  REVIEW_UNLOCK_KEY,
  applyReviewUnlock,
  effectiveHasPlus,
  readReviewUnlock,
} from './reviewUnlock';

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe('review unlock gate', () => {
  it('only treats plus=1 and the stored review bit as review mode', () => {
    expect(reviewSessionFrom({ search: '?plus=1', storedReview: null })).toBe(true);
    expect(reviewSessionFrom({ search: '?plus=review', storedReview: null })).toBe(true);
    expect(reviewSessionFrom({ search: '', storedReview: '1' })).toBe(true);
    expect(reviewSessionFrom({ search: '', storedReview: null, envFlag: 'true' })).toBe(false);
    expect(reviewSessionFrom({ search: '?plus=0', storedReview: '1' })).toBe(false);
    expect(reviewSessionFrom({ search: '', storedReview: null })).toBe(false);
  });

  it('ignores a stored unlock outside review mode and never writes entitlements', () => {
    localStorage.setItem(REVIEW_UNLOCK_KEY, '1');
    localStorage.setItem(ENTITLEMENT_STORAGE_KEY, JSON.stringify({ plus: true, source: 'stripe' }));
    const before = localStorage.getItem(ENTITLEMENT_STORAGE_KEY);

    expect(effectiveHasPlus({
      commerceEnabled: false,
      entitlementPlus: true,
      reviewMode: false,
      storedUnlock: true,
    })).toBe(false);
    expect(effectiveHasPlus({
      commerceEnabled: true,
      entitlementPlus: false,
      reviewMode: false,
      storedUnlock: readReviewUnlock(),
    })).toBe(false);
    expect(applyReviewUnlock(false, false)).toBe(true);
    expect(localStorage.getItem(REVIEW_UNLOCK_KEY)).toBe('1');
    expect(localStorage.getItem(ENTITLEMENT_STORAGE_KEY)).toBe(before);

    expect(effectiveHasPlus({
      commerceEnabled: true,
      entitlementPlus: false,
      reviewMode: true,
      storedUnlock: true,
    })).toBe(true);
    expect(applyReviewUnlock(true, false)).toBe(false);
    expect(localStorage.getItem(REVIEW_UNLOCK_KEY)).toBeNull();
    expect(localStorage.getItem(ENTITLEMENT_STORAGE_KEY)).toBe(before);
    expect(effectiveHasPlus({
      commerceEnabled: true,
      entitlementPlus: true,
      reviewMode: true,
      storedUnlock: false,
    })).toBe(true);
  });
});
