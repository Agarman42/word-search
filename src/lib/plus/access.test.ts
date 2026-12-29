import { describe, expect, it } from 'vitest';
import {
  canPlayDailyDate,
  canPlayPack,
  canUseBoardTheme,
  canUseDifficulty,
  getArchiveWindowDays,
  isDailyDateLocked,
} from './access';

describe('plus access', () => {
  const today = '2026-12-29';

  it('keeps the current free archive when commerce is off', () => {
    expect(getArchiveWindowDays(false, false)).toBe(14);
    expect(canPlayDailyDate('2026-12-16', today, false, false)).toBe(true);
    expect(isDailyDateLocked('2026-12-01', today, false, false)).toBe(false);
  });

  it('locks older archive days until Plus is on', () => {
    expect(canPlayDailyDate('2026-12-16', today, true, false)).toBe(true);
    expect(isDailyDateLocked('2026-12-10', today, true, false)).toBe(true);
    expect(canPlayDailyDate('2026-12-10', today, true, false)).toBe(false);
    expect(canPlayDailyDate('2026-12-10', today, true, true)).toBe(true);
    expect(getArchiveWindowDays(true, true)).toBe(90);
  });

  it('gates Plus packs, boards, and themes only in review mode', () => {
    expect(canPlayPack('ocean-creatures', true, false)).toBe(true);
    expect(canPlayPack('night-market', false, false)).toBe(false);
    expect(canPlayPack('night-market', true, false)).toBe(false);
    expect(canPlayPack('night-market', true, true)).toBe(true);
    expect(canUseDifficulty('expert', true, false)).toBe(true);
    expect(canUseDifficulty('giant', true, false)).toBe(false);
    expect(canUseDifficulty('giant', true, true)).toBe(true);
    expect(canUseBoardTheme('classic', true, false)).toBe(true);
    expect(canUseBoardTheme('forest', true, false)).toBe(false);
    expect(canUseBoardTheme('forest', true, true)).toBe(true);
  });
});
