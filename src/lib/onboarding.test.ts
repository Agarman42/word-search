import { describe, expect, it } from 'vitest';
import { ONBOARDING_STEPS } from './onboarding';

describe('ONBOARDING_STEPS', () => {
  it('is at most three screens so a new player can skip or start quickly', () => {
    expect(ONBOARDING_STEPS.length).toBeLessThanOrEqual(3);
  });

  it('includes a skippable welcome and a swipe demo', () => {
    expect(ONBOARDING_STEPS.map((s) => s.type)).toEqual(
      expect.arrayContaining(['welcome', 'demo-swipe']),
    );
  });

  it('does not use landing-page filler', () => {
    const text = ONBOARDING_STEPS.map((s) => `${s.title} ${s.body}`).join(' ').toLowerCase();
    expect(text).not.toMatch(/premium word search built for/);
  });
});
