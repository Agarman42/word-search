import { describe, expect, it } from 'vitest';
import { PRIVACY_DRAFT, TERMS_DRAFT } from './legalCopy';
import { SELLER_NAME, SUPPORT_EMAIL, formatPlusPrice } from './plus/offerConfig';

describe('legal drafts', () => {
  const privacy = PRIVACY_DRAFT.join(' ');
  const terms = TERMS_DRAFT.join(' ');

  it('stays marked as drafts and avoids placeholder brackets', () => {
    expect(privacy).toMatch(/draft/i);
    expect(terms).toMatch(/draft/i);
    expect(privacy).not.toMatch(/\[.+\]/);
    expect(terms).not.toMatch(/\[.+\]/);
  });

  it('matches what the app actually does', () => {
    expect(privacy).toMatch(/Google Fonts/);
    expect(privacy).toMatch(/GitHub Pages/);
    expect(privacy).toMatch(/session storage/);
    expect(privacy).toMatch(/test simulator/);
    expect(privacy).toMatch(/no-op/);
    expect(terms).toMatch(/Production currently hides Plus/);
    expect(terms).toContain(formatPlusPrice());
    expect(terms).toMatch(/one-time unlock/);
    expect(terms).toMatch(/no subscription/i);
  });

  it('includes the decided seller, support contact, and refund policy', () => {
    expect(privacy).toContain(SELLER_NAME);
    expect(terms).toContain(SELLER_NAME);
    expect(privacy).toContain(SUPPORT_EMAIL);
    expect(terms).toContain(SUPPORT_EMAIL);
    expect(terms).toMatch(/Full refund within 14 days/);
    expect(privacy).not.toMatch(/LLC|street address|phone number/i);
    expect(terms).not.toMatch(/LLC|street address|phone number/i);
  });

  it('does not use em dashes', () => {
    expect(privacy.includes('\u2014')).toBe(false);
    expect(terms.includes('\u2014')).toBe(false);
  });
});
