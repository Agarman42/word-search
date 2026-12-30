import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { privacyDraft, termsDraft } from '../legalCopy';
import { resolvePlusCommerceEnabled } from './flags';
import { getPaymentAdapter } from './payments';

describe('production hiding', () => {
  it('keeps Plus commerce off and the test adapter in the default client', () => {
    expect(resolvePlusCommerceEnabled({})).toBe(false);
    expect(getPaymentAdapter().id).toBe('test');
  });

  it('keeps purchase data wording out of production drafts', () => {
    const production = [...privacyDraft(false), ...termsDraft(false)].join(' ');
    expect(production).not.toMatch(/hashed checkout email|one-time link|purchase receipt/i);
    expect(production).not.toContain('Plus');
    expect(production).not.toContain('$4.99');
  });

  it('shows purchase data wording only in review drafts', () => {
    const review = privacyDraft(true).join(' ');
    expect(review).toMatch(/hashed checkout email/);
    expect(review).toMatch(/one-time link/);
    expect(review).toContain('WordSeek works without an account.');
  });

  it('does not ship live Stripe keys or webhook secrets', () => {
    const files = [
      'src/lib/plus/payments.ts',
      'src/lib/plus/offerConfig.ts',
      'workers/plus/src/handler.ts',
      'workers/plus/wrangler.toml',
      'docs/PLUS.md',
    ];
    for (const file of files) {
      const text = readFileSync(resolve(file), 'utf8');
      expect(text).not.toMatch(/sk_live_[A-Za-z0-9]/);
      expect(text).not.toMatch(/rk_live_[A-Za-z0-9]/);
      expect(text.includes('\u2014')).toBe(false);
    }
  });
});
