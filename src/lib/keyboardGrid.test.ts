import { describe, expect, it } from 'vitest';
import { cellAriaLabel, lineBetween, moveCursor } from './keyboardGrid';

describe('keyboard grid', () => {
  it('moves and clamps the cursor', () => {
    expect(moveCursor({ row: 0, col: 0 }, 'ArrowLeft', 10)).toEqual({ row: 0, col: 0 });
    expect(moveCursor({ row: 0, col: 0 }, 'ArrowRight', 10)).toEqual({ row: 0, col: 1 });
    expect(moveCursor({ row: 9, col: 9 }, 'ArrowDown', 10)).toEqual({ row: 9, col: 9 });
  });

  it('builds a straight line and rejects a bent path', () => {
    expect(lineBetween({ row: 1, col: 1 }, { row: 1, col: 4 }, 10)?.map((c) => c.col)).toEqual([1, 2, 3, 4]);
    expect(lineBetween({ row: 0, col: 0 }, { row: 2, col: 2 }, 10)).toHaveLength(3);
    expect(lineBetween({ row: 0, col: 0 }, { row: 1, col: 2 }, 10)).toBeNull();
  });

  it('names a cell for a screen reader, including found and selected', () => {
    expect(cellAriaLabel('W', { row: 0, col: 0 }, true, false)).toBe('W, row 1, column 1, found');
  });
});
