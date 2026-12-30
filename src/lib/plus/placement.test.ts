import { describe, expect, it } from 'vitest';
import { hasFinishedFirstDaily, shouldShowPlusOffer } from './placement';

describe('plus placement', () => {
  it('treats any finished daily as the first Daily gate', () => {
    expect(hasFinishedFirstDaily([])).toBe(false);
    expect(hasFinishedFirstDaily(['2026-12-30'])).toBe(true);
  });

  it('never shows a sales prompt in production', () => {
    expect(
      shouldShowPlusOffer({
        commerceEnabled: false,
        hasPlus: false,
        hasFinishedDaily: true,
        surface: 'complete',
        justFinishedDaily: true,
      }),
    ).toBe(false);
  });

  it('hides home, stats, and complete offers before the first Daily', () => {
    const base = { commerceEnabled: true, hasPlus: false, hasFinishedDaily: false };
    expect(shouldShowPlusOffer({ ...base, surface: 'home' })).toBe(false);
    expect(shouldShowPlusOffer({ ...base, surface: 'stats' })).toBe(false);
    expect(shouldShowPlusOffer({ ...base, surface: 'complete' })).toBe(false);
  });

  it('allows archive, locked content, settings, and review landing before the first Daily', () => {
    const base = { commerceEnabled: true, hasPlus: false, hasFinishedDaily: false };
    expect(shouldShowPlusOffer({ ...base, surface: 'archive' })).toBe(true);
    expect(shouldShowPlusOffer({ ...base, surface: 'locked' })).toBe(true);
    expect(shouldShowPlusOffer({ ...base, surface: 'settings' })).toBe(true);
    expect(shouldShowPlusOffer({ ...base, surface: 'landing' })).toBe(true);
  });

  it('offers Plus after the first Daily is finished', () => {
    const base = { commerceEnabled: true, hasPlus: false, hasFinishedDaily: true };
    expect(shouldShowPlusOffer({ ...base, surface: 'home' })).toBe(true);
    expect(shouldShowPlusOffer({ ...base, surface: 'complete' })).toBe(true);
    expect(
      shouldShowPlusOffer({
        commerceEnabled: true,
        hasPlus: false,
        hasFinishedDaily: false,
        surface: 'complete',
        justFinishedDaily: true,
      }),
    ).toBe(true);
  });
});
