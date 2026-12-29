import { describe, expect, it } from 'vitest';
import { resolvePlusCommerceEnabled } from './flags';

describe('plus feature flag', () => {
  it('stays off in production by default', () => {
    expect(resolvePlusCommerceEnabled({})).toBe(false);
    expect(resolvePlusCommerceEnabled({ envFlag: 'false', search: '' })).toBe(false);
  });

  it('turns on with the review query or env flag', () => {
    expect(resolvePlusCommerceEnabled({ search: '?plus=1' })).toBe(true);
    expect(resolvePlusCommerceEnabled({ search: 'plus=review' })).toBe(true);
    expect(resolvePlusCommerceEnabled({ envFlag: 'true' })).toBe(true);
    expect(resolvePlusCommerceEnabled({ storedReview: '1' })).toBe(true);
  });

  it('lets plus=0 turn review mode off', () => {
    expect(resolvePlusCommerceEnabled({ search: '?plus=0', storedReview: '1' })).toBe(false);
  });
});
