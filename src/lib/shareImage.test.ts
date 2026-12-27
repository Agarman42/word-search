import { describe, expect, it } from 'vitest';
import { foundCellKeys, foundWordLengths, type ShareFoundPath } from './shareImage';

describe('foundCellKeys', () => {
  it('marks every cell on each found path', () => {
    const found: ShareFoundPath[] = [
      {
        word: 'CAT',
        color: '#fde68a',
        cells: [
          { row: 0, col: 0 },
          { row: 0, col: 1 },
          { row: 0, col: 2 },
        ],
      },
      {
        word: 'GO',
        color: '#bbf7d0',
        cells: [
          { row: 0, col: 2 },
          { row: 1, col: 2 },
        ],
      },
    ];
    const keys = foundCellKeys(found);
    expect(keys.has('0,0')).toBe(true);
    expect(keys.has('0,2')).toBe(true);
    expect(keys.has('1,2')).toBe(true);
    expect(keys.has('1,0')).toBe(false);
  });

  it('reads found word lengths for the spoiler-free share grid', () => {
    expect(
      foundWordLengths({
        grid: [],
        categoryLabel: 'Nature',
        found: [
          { word: 'BREEZE', color: '#7c3aed', cells: [] },
          { word: 'MIST', color: '#0891b2', cells: [] },
        ],
      }),
    ).toEqual([6, 4]);
  });
});
