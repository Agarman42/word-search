import { describe, expect, it } from 'vitest';
import { bucketSolveTimes, crosswordSolveTimes, phraseSolveTimes, wordSearchSolveTimes } from './solveTimes';

describe('solve time buckets', () => {
  it('groups clean times and skips bad values', () => {
    expect(bucketSolveTimes([0, 59_999, 60_000, 179_999, 180_000, 299_999, 300_000, Number.NaN, -1])).toEqual([
      2, 2, 2, 1,
    ]);
  });

  it('counts a light hint and skips a full reveal', () => {
    expect(wordSearchSolveTimes({
      dailyResults: { '2027-01-01': { timeMs: 50_000 } },
      recentGames: [
        { timeMs: 20_000, isDaily: true },
        { timeMs: 90_000, usedHint: true },
        { timeMs: 70_000, revealed: true },
        { timeMs: 120_000 },
      ],
    })).toEqual([50_000, 90_000, 120_000]);
    expect(crosswordSolveTimes({
      a: { timeMs: 80_000, outcome: 'solved' },
      b: { timeMs: 10_000, outcome: 'revealed' },
    })).toEqual([80_000]);
    expect(phraseSolveTimes({
      a: { outcome: 'solved', timeMs: 40_000 },
      b: { outcome: 'failed', timeMs: 90_000 },
      c: { outcome: 'solved' },
    })).toEqual([40_000]);
  });
});
