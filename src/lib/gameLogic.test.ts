import { describe, expect, it } from 'vitest';
import {
  pathContains,
  selectionMatchesWord,
  getRevealCells,
  findMatchingWord,
  getLineCells,
  snapLineFromPointer,
  snapLineFromVector,
  SELECTION_GRACE,
} from './gameLogic';
import type { PlacedWord } from '../types';

const cat: PlacedWord = {
  word: 'CAT',
  cells: [
    { row: 0, col: 0 },
    { row: 0, col: 1 },
    { row: 0, col: 2 },
  ],
  direction: 'H',
};

describe('pathContains / selectionMatchesWord', () => {
  it('matches exact forward path', () => {
    expect(pathContains(cat.cells, cat.cells)).toBe(true);
    expect(selectionMatchesWord(cat.cells, cat)).toBe(true);
  });

  it('matches reverse swipe', () => {
    const rev = [...cat.cells].reverse();
    expect(selectionMatchesWord(rev, cat)).toBe(true);
  });

  it('allows grace overshoot at end', () => {
    const over = [...cat.cells, { row: 0, col: 3 }];
    expect(pathContains(over, cat.cells, SELECTION_GRACE)).toBe(true);
    expect(selectionMatchesWord(over, cat)).toBe(true);
  });

  it('rejects too much overshoot', () => {
    const over = [
      ...cat.cells,
      { row: 0, col: 3 },
      { row: 0, col: 4 },
      { row: 0, col: 5 },
    ];
    expect(pathContains(over, cat.cells, SELECTION_GRACE)).toBe(false);
  });

  it('rejects undershoot', () => {
    expect(pathContains(cat.cells.slice(0, 2), cat.cells)).toBe(false);
  });
});

describe('getRevealCells', () => {
  it('returns forward cells for forward swipe', () => {
    expect(getRevealCells(cat, cat.cells)).toEqual(cat.cells);
  });

  it('returns reverse cells for reverse swipe', () => {
    const rev = [...cat.cells].reverse();
    expect(getRevealCells(cat, rev)).toEqual(rev);
  });
});

describe('snapLineFromVector', () => {
  const start = { row: 4, col: 4 };

  it('stays on the start cell inside the dead zone', () => {
    expect(snapLineFromVector(start, 4, 4, 36, 55, 10)).toEqual([start]);
  });

  it('locks a visual 45 degree drag onto a diagonal even when cells are tall', () => {
    // Phone-like cells: 36 wide, 55 tall. A 45 degree finger path is not 45 degrees in cell index space.
    const path = snapLineFromVector(start, 72, 72, 36, 55, 10);
    expect(path[0]).toEqual(start);
    expect(path.length).toBeGreaterThan(1);
    const last = path[path.length - 1];
    expect(last.row - start.row).toBe(last.col - start.col);
    expect(last.row).toBeGreaterThan(start.row);
  });

  it('still prefers a straight horizontal swipe', () => {
    const path = snapLineFromVector(start, 110, 8, 36, 55, 10);
    expect(path.every((c) => c.row === start.row)).toBe(true);
    expect(path[path.length - 1].col).toBeGreaterThan(start.col);
  });

  it('maps pointer coordinates through the grid box', () => {
    const path = snapLineFromPointer(start, 4.5 * 36, 6.5 * 55, 360, 550, 10);
    expect(path[0]).toEqual(start);
    expect(path[path.length - 1]).toEqual({ row: 6, col: 4 });
  });

  it('keeps a locked diagonal when the finger lifts slightly off line', () => {
    const locked = snapLineFromPointer(start, 4.5 * 36 + 70, 4.5 * 55 + 78, 360, 550, 10, {
      dr: 1,
      dc: 1,
    });
    expect(locked[0]).toEqual(start);
    const last = locked[locked.length - 1];
    expect(last.row - start.row).toBe(last.col - start.col);
  });

  it('keeps cell-index snapping for square steps', () => {
    expect(getLineCells({ row: 0, col: 0 }, { row: 2, col: 2 }, 8)).toEqual([
      { row: 0, col: 0 },
      { row: 1, col: 1 },
      { row: 2, col: 2 },
    ]);
  });
});

describe('findMatchingWord', () => {
  it('finds reverse selection', () => {
    const grid = [['C', 'A', 'T']];
    const match = findMatchingWord(grid, [...cat.cells].reverse(), [cat], new Set());
    expect(match?.word).toBe('CAT');
  });

  it('skips already found', () => {
    const grid = [['C', 'A', 'T']];
    const match = findMatchingWord(grid, cat.cells, [cat], new Set(['CAT']));
    expect(match).toBeNull();
  });
});