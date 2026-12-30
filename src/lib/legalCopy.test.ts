import { describe, expect, it } from 'vitest';
import { PRIVACY_DRAFT, TERMS_DRAFT } from './legalCopy';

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
    expect(terms).toMatch(/price is not set/);
  });

  it('does not invent a support contact, business name, or refund policy', () => {
    expect(privacy).not.toMatch(/@/);
    expect(terms).not.toMatch(/refund policy/i);
    expect(privacy).toMatch(/support contact is not listed/);
    expect(terms).toMatch(/Refund handling is not defined/);
  });

  it('does not use em dashes', () => {
    expect(privacy.includes('\u2014')).toBe(false);
    expect(terms.includes('\u2014')).toBe(false);
  });
});
