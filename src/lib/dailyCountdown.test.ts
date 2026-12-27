import { describe, expect, it } from 'vitest';
import { formatCountdown, msUntilNextLocalMidnight } from './daily';

describe('daily return countdown', () => {
  it('counts down to the next local midnight', () => {
    const now = new Date(2026, 11, 27, 21, 30, 0);
    expect(msUntilNextLocalMidnight(now)).toBe(2.5 * 60 * 60 * 1000);
  });

  it('formats hours and minutes without extra punctuation', () => {
    expect(formatCountdown(2.5 * 60 * 60 * 1000)).toBe('2h 30m');
    expect(formatCountdown(45 * 60 * 1000)).toBe('45m');
    expect(formatCountdown(3 * 60 * 60 * 1000)).toBe('3h');
  });
});
