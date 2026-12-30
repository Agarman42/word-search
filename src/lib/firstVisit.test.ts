import { describe, expect, it } from 'vitest';
import { shouldShowBlockingOnboarding } from './firstVisit';

describe('first visit', () => {
  it('does not block the home Daily button with onboarding', () => {
    expect(shouldShowBlockingOnboarding()).toBe(false);
  });
});
