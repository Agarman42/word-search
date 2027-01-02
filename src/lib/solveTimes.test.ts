import { describe, expect, it } from 'vitest';
import { bucketSolveTimes } from './solveTimes';

describe('solve time buckets', () => {
  it('groups clean times and skips bad values', () => {
    expect(bucketSolveTimes([0, 59_999, 60_000, 179_999, 180_000, 299_999, 300_000, Number.NaN, -1])).toEqual([
      2, 2, 2, 1,
    ]);
  });
});
