import { describe, expect, it } from 'vitest';
import { canPlayCrosswordDate, canReveal, revealsRemaining } from './rules';

describe('mini crossword access', () => {
  it('gives today to everyone and the archive to Plus', () => {
    expect(canPlayCrosswordDate('2027-01-01', '2027-01-01', true, false, 64)).toBe(true);
    expect(canPlayCrosswordDate('2026-12-31', '2027-01-01', true, false, 64)).toBe(false);
    expect(canPlayCrosswordDate('2026-12-31', '2027-01-01', true, true, 64)).toBe(true);
    expect(canPlayCrosswordDate('2027-01-02', '2027-01-01', true, true, 64)).toBe(false);
    expect(canPlayCrosswordDate('2020-01-01', '2027-01-01', true, true, 64)).toBe(false);
    expect(canPlayCrosswordDate('nope', '2027-01-01', true, true, 64)).toBe(false);
    expect(canPlayCrosswordDate('2026-12-31', '2027-01-01', false, false, 64)).toBe(true);
  });

  it('limits free reveals without shaming Plus', () => {
    expect(revealsRemaining(false, 0)).toBe(2);
    expect(revealsRemaining(false, 2)).toBe(0);
    expect(canReveal(false, 2)).toBe(false);
    expect(canReveal(true, 9)).toBe(true);
  });
});
