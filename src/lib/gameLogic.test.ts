import { describe, expect, it } from 'vitest';
import {
  pathContains,
  selectionMatchesWord,
  getRevealCells,
  findMatchingWord,
  getLineCells,
  snapLineFromPointer,
  snapLineFromVector,
  directionFromPath,
  pointerDistanceCells,
  shouldCommitDirectionLock,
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

const LOCK_DIRS = [
  { dr: 0, dc: 1 },
  { dr: 1, dc: 1 },
  { dr: 1, dc: 0 },
  { dr: 1, dc: -1 },
  { dr: 0, dc: -1 },
  { dr: -1, dc: -1 },
  { dr: -1, dc: 0 },
  { dr: -1, dc: 1 },
];

function neighborDir(dir: { dr: number; dc: number }) {
  const idx = LOCK_DIRS.findIndex((item) => item.dr === dir.dr && item.dc === dir.dc);
  return LOCK_DIRS[(idx + 1) % LOCK_DIRS.length];
}

function cellPoint(
  start: { row: number; col: number },
  dir: { dr: number; dc: number },
  steps: number,
  cellW: number,
  cellH: number,
) {
  return {
    x: (start.col + 0.5 + dir.dc * steps) * cellW,
    y: (start.row + 0.5 + dir.dr * steps) * cellH,
  };
}

function swipeWithLock(
  start: { row: number; col: number },
  points: { x: number; y: number }[],
  cellW: number,
  cellH: number,
  gridSize: number,
) {
  const gridW = cellW * gridSize;
  const gridH = cellH * gridSize;
  let lock: { dr: number; dc: number } | null = null;
  let path = [start];
  for (const point of points) {
    path = snapLineFromPointer(start, point.x, point.y, gridW, gridH, gridSize, lock);
    const dir = directionFromPath(path);
    const distance = pointerDistanceCells(start, point.x, point.y, gridW, gridH, gridSize);
    if (dir && !lock && shouldCommitDirectionLock(path.length, distance)) lock = dir;
    else if (dir && lock && (dir.dr !== lock.dr || dir.dc !== lock.dc)) lock = dir;
  }
  return path;
}

describe('direction lock', () => {
  const start = { row: 4, col: 4 };
  const boards = [
    { name: 'square', cellW: 40, cellH: 40 },
    { name: 'tall', cellW: 36, cellH: 55 },
  ];

  for (const board of boards) {
    for (const dir of LOCK_DIRS) {
      it(`recovers ${board.name} ${dir.dr},${dir.dc} after a noisy first step`, () => {
        const noise = neighborDir(dir);
        const path = swipeWithLock(
          start,
          [
            cellPoint(start, noise, 0.7, board.cellW, board.cellH),
            cellPoint(start, dir, 2.2, board.cellW, board.cellH),
            cellPoint(start, dir, 4, board.cellW, board.cellH),
          ],
          board.cellW,
          board.cellH,
          10,
        );
        const last = path[path.length - 1];
        expect(Math.sign(last.row - start.row)).toBe(dir.dr);
        expect(Math.sign(last.col - start.col)).toBe(dir.dc);
      });

      it(`keeps a small wobble on ${board.name} ${dir.dr},${dir.dc}`, () => {
        const wobble = neighborDir(dir);
        const path = swipeWithLock(
          start,
          [
            cellPoint(start, dir, 2.2, board.cellW, board.cellH),
            cellPoint(start, dir, 3.4, board.cellW, board.cellH),
            {
              x: cellPoint(start, dir, 4, board.cellW, board.cellH).x + wobble.dc * board.cellW * 0.18,
              y: cellPoint(start, dir, 4, board.cellW, board.cellH).y + wobble.dr * board.cellH * 0.18,
            },
          ],
          board.cellW,
          board.cellH,
          10,
        );
        const last = path[path.length - 1];
        expect(Math.sign(last.row - start.row)).toBe(dir.dr);
        expect(Math.sign(last.col - start.col)).toBe(dir.dc);
      });
    }

    it(`switches ${board.name} straight to diagonal and back`, () => {
      const straight = { dr: 0, dc: 1 };
      const diagonal = { dr: 1, dc: 1 };
      const toDiagonal = swipeWithLock(
        start,
        [
          cellPoint(start, straight, 2.4, board.cellW, board.cellH),
          cellPoint(start, diagonal, 4, board.cellW, board.cellH),
        ],
        board.cellW,
        board.cellH,
        10,
      );
      const diagLast = toDiagonal[toDiagonal.length - 1];
      expect(diagLast.row - start.row).toBe(diagLast.col - start.col);
      expect(diagLast.row).toBeGreaterThan(start.row);

      const toStraight = swipeWithLock(
        start,
        [
          cellPoint(start, diagonal, 2.4, board.cellW, board.cellH),
          cellPoint(start, straight, 4, board.cellW, board.cellH),
        ],
        board.cellW,
        board.cellH,
        10,
      );
      const straightLast = toStraight[toStraight.length - 1];
      expect(straightLast.row).toBe(start.row);
      expect(straightLast.col).toBeGreaterThan(start.col);
    });
  }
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