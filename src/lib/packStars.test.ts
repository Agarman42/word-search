import { describe, expect, it } from 'vitest';
import type { Stats } from '../types';
import {
  formatStarRow,
  getAllStarTotal,
  getLevelStars,
  getPackStarTotal,
  recordPackStars,
  scoreLevelStars,
} from './packStars';

const emptyStats = {
  packStars: {},
} as Stats;

describe('pack stars', () => {
  it('awards three stars for a flawless hunt with no hint', () => {
    expect(scoreLevelStars({ wrongAttempts: 0 })).toBe(3);
    expect(scoreLevelStars({ wrongAttempts: 0, usedHint: false })).toBe(3);
  });

  it('awards two stars for a near-clean hunt or a hinted flawless run', () => {
    expect(scoreLevelStars({ wrongAttempts: 1 })).toBe(2);
    expect(scoreLevelStars({ wrongAttempts: 2 })).toBe(2);
    expect(scoreLevelStars({ wrongAttempts: 0, usedHint: true })).toBe(2);
  });

  it('awards one star when misses pile up', () => {
    expect(scoreLevelStars({ wrongAttempts: 3 })).toBe(1);
    expect(scoreLevelStars({ wrongAttempts: 4, usedHint: true })).toBe(1);
  });

  it('keeps the best rating when a level is replayed', () => {
    const first = recordPackStars(emptyStats, 'ocean-creatures', 0, 1);
    const better = recordPackStars(first, 'ocean-creatures', 0, 3);
    const worse = recordPackStars(better, 'ocean-creatures', 0, 2);
    expect(getLevelStars(worse, 'ocean-creatures', 0)).toBe(3);
    expect(getPackStarTotal(worse, 'ocean-creatures')).toBe(3);
  });

  it('does not invent stars for older saves', () => {
    expect(getPackStarTotal({} as Stats, 'ocean-creatures')).toBe(0);
    expect(getAllStarTotal({} as Stats)).toBe(0);
  });

  it('formats a compact star row', () => {
    expect(formatStarRow(2)).toBe('★★☆');
    expect(formatStarRow(0)).toBe('☆☆☆');
  });
});
