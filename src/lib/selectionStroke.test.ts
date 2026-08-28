import { describe, expect, it } from 'vitest';
import {
  cellCenterPercent,
  polylinePoints,
  previewAnchorPercent,
  ribbonWidthPercent,
  selectionLetters,
} from './selectionStroke';

describe('ribbonWidthPercent', () => {
  it('reads as a marker stroke on a 10-cell board, not a fat bar', () => {
    const cell = 10;
    const width = ribbonWidthPercent(10);
    expect(width).toBeGreaterThan(cell * 0.45);
    expect(width).toBeLessThan(cell * 0.68);
  });

  it('is thicker on an 8-cell board than a 15-cell board', () => {
    expect(ribbonWidthPercent(8)).toBeGreaterThan(ribbonWidthPercent(15));
  });

  it('never exceeds a full cell, and 15×15 is not a hairline', () => {
    expect(ribbonWidthPercent(8)).toBeLessThan(100 / 8);
    expect(ribbonWidthPercent(15)).toBeLessThan(100 / 15);
    expect(ribbonWidthPercent(15)).toBeGreaterThan(3.2);
  });
});

describe('cellCenterPercent', () => {
  it('places the first cell at the center of the first slot', () => {
    expect(cellCenterPercent({ row: 0, col: 0 }, 10)).toEqual({ x: 5, y: 5 });
  });

  it('places the last cell at the center of the last slot', () => {
    expect(cellCenterPercent({ row: 9, col: 9 }, 10)).toEqual({ x: 95, y: 95 });
  });
});

describe('polylinePoints', () => {
  it('joins cell centers as an SVG polyline', () => {
    expect(
      polylinePoints(
        [
          { row: 0, col: 0 },
          { row: 0, col: 1 },
          { row: 0, col: 2 },
        ],
        10,
      ),
    ).toBe('5,5 15,5 25,5');
  });
});

describe('selectionLetters', () => {
  it('reads the live preview string in swipe order', () => {
    const grid = [
      ['C', 'A', 'T'],
      ['D', 'O', 'G'],
    ];
    expect(
      selectionLetters(grid, [
        { row: 0, col: 0 },
        { row: 0, col: 1 },
        { row: 0, col: 2 },
      ]),
    ).toBe('CAT');
  });
});

describe('previewAnchorPercent', () => {
  it('sits beside the stroke toward the board interior, not on the selected cells', () => {
    const cells = [
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 0, col: 2 },
    ];
    const last = cellCenterPercent(cells[2], 10);
    const anchor = previewAnchorPercent(cells, 10);
    expect(anchor.y).toBeGreaterThan(last.y);
    expect(Math.abs(anchor.x - last.x)).toBeLessThan(6);
  });

  it('only depends on the last two cells so it does not jitter with pointer noise', () => {
    const a = previewAnchorPercent(
      [
        { row: 5, col: 0 },
        { row: 5, col: 1 },
        { row: 5, col: 2 },
      ],
      10,
    );
    const b = previewAnchorPercent(
      [
        { row: 9, col: 9 },
        { row: 5, col: 1 },
        { row: 5, col: 2 },
      ],
      10,
    );
    expect(a).toEqual(b);
  });
});
