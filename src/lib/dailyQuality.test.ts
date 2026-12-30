import { describe, expect, it } from 'vitest';
import {
  accidentalBlockedRuns,
  extraListedCopies,
  filterNearDuplicatePool,
  wordsAreNearDuplicates,
} from './dailyQuality';

describe('daily quality helpers', () => {
  it('treats contained and close spellings as near duplicates', () => {
    expect(wordsAreNearDuplicates('NOIR', 'NEONNOIR')).toBe(true);
    expect(wordsAreNearDuplicates('ROME', 'ROSE')).toBe(true);
    expect(wordsAreNearDuplicates('TIGER', 'EAGLE')).toBe(false);
  });

  it('drops the shorter near duplicate from a pool', () => {
    expect(filterNearDuplicatePool(['NOIR', 'NEONNOIR', 'SCENE'])).toEqual(['NEONNOIR', 'SCENE']);
  });

  it('flags a second copy of a listed word', () => {
    const grid = [
      ['C', 'A', 'T', 'X'],
      ['C', 'A', 'T', 'Y'],
      ['Q', 'Q', 'Q', 'Q'],
      ['Z', 'Z', 'Z', 'Z'],
    ];
    const placed = [{
      word: 'CAT',
      direction: 'right',
      cells: [{ row: 0, col: 0 }, { row: 0, col: 1 }, { row: 0, col: 2 }],
    }];
    expect(extraListedCopies(grid, placed)).toEqual(['CAT']);
  });

  it('flags an accidental blocked run that is not a listed word', () => {
    const grid = [
      ['S', 'H', 'I', 'T'],
      ['A', 'B', 'C', 'D'],
      ['E', 'F', 'G', 'H'],
      ['I', 'J', 'K', 'L'],
    ];
    expect(accidentalBlockedRuns(grid, [])).toContain('SHIT');
  });
});
