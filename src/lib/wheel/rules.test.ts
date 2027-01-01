import { describe, expect, it } from 'vitest';
import { createRng } from '../rng';
import type { WheelPuzzle } from './generate';
import { canPlayWheelLevel, hintsRemaining, nextHintCell, shuffleOrder } from './rules';

const puzzle: WheelPuzzle = {
  seed: 'test',
  letters: ['C', 'A', 'T', 'E', 'S'],
  targets: [
    { word: 'CAT', dir: 'H', row: 0, col: 0 },
    { word: 'TEA', dir: 'V', row: 0, col: 2 },
  ],
  bonus: [],
  rows: 3,
  cols: 3,
  grid: [
    ['C', 'A', 'T'],
    ['', '', 'E'],
    ['', '', 'A'],
  ],
};

describe('wheel rules', () => {
  it('gives two free hints and earns up to two more', () => {
    expect(hintsRemaining(false, 0, 0)).toBe(2);
    expect(hintsRemaining(false, 1, 0)).toBe(2);
    expect(hintsRemaining(false, 2, 0)).toBe(3);
    expect(hintsRemaining(false, 8, 0)).toBe(4);
    expect(hintsRemaining(false, 8, 4)).toBe(0);
    expect(hintsRemaining(true, 0, 12)).toBe(Number.POSITIVE_INFINITY);
  });

  it('keeps levels 1 to 20 free and gates the rest when review commerce is on', () => {
    expect(canPlayWheelLevel(1, true, false)).toBe(true);
    expect(canPlayWheelLevel(20, true, false)).toBe(true);
    expect(canPlayWheelLevel(21, true, false)).toBe(false);
    expect(canPlayWheelLevel(21, true, true)).toBe(true);
    expect(canPlayWheelLevel(40, false, false)).toBe(true);
  });

  it('reveals the first letter of the shortest hidden word, then a gap', () => {
    expect(nextHintCell(puzzle, [], [])).toEqual({ row: 0, col: 0 });
    expect(nextHintCell(puzzle, ['CAT'], [])).toEqual({ row: 1, col: 2 });
    expect(nextHintCell(puzzle, ['CAT', 'TEA'], [])).toBeNull();
  });

  it('shuffles into a different order', () => {
    const rng = createRng('shuffle-test');
    const next = shuffleOrder(['A', 'B', 'C', 'D', 'E'], rng);
    expect(next).toHaveLength(5);
    expect([...next].sort().join('')).toBe('ABCDE');
    expect(next.join('')).not.toBe('ABCDE');
  });
});
