import { clueContainsAnswer, clueFor } from './lexicon';

export type Direction = 'across' | 'down';

export interface CellPos {
  row: number;
  col: number;
}

export interface CrosswordEntry {
  id: string;
  dir: Direction;
  number: number;
  row: number;
  col: number;
  answer: string;
  clue: string;
  cells: CellPos[];
}

export interface BuiltPuzzle {
  id: string;
  size: number;
  grid: string[][];
  entries: CrosswordEntry[];
  /** Bumped when the answer grid changes so old letter saves are not reused. */
  revision: number;
}

export interface PuzzleSource {
  id: string;
  grid: readonly string[];
  revision?: number;
}

export function isBlack(cell: string): boolean {
  return cell === '#';
}

function runsInRow(grid: string[][], row: number): CellPos[][] {
  const runs: CellPos[][] = [];
  let current: CellPos[] = [];
  for (let col = 0; col < grid[row].length; col++) {
    if (isBlack(grid[row][col])) {
      if (current.length) runs.push(current);
      current = [];
    } else {
      current.push({ row, col });
    }
  }
  if (current.length) runs.push(current);
  return runs;
}

function runsInCol(grid: string[][], col: number): CellPos[][] {
  const runs: CellPos[][] = [];
  let current: CellPos[] = [];
  for (let row = 0; row < grid.length; row++) {
    if (isBlack(grid[row][col])) {
      if (current.length) runs.push(current);
      current = [];
    } else {
      current.push({ row, col });
    }
  }
  if (current.length) runs.push(current);
  return runs;
}

export function cellKey(row: number, col: number): string {
  return `${row},${col}`;
}

export function buildPuzzle(source: PuzzleSource, lookup: (word: string) => string = clueFor): BuiltPuzzle {
  const grid = source.grid.map((row) => row.split(''));
  const size = grid.length;
  const numbers = Array.from({ length: size }, () => Array(size).fill(0));
  let next = 0;
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < grid[row].length; col++) {
      if (isBlack(grid[row][col])) continue;
      const startsAcross = (col === 0 || isBlack(grid[row][col - 1])) && col + 1 < grid[row].length && !isBlack(grid[row][col + 1]);
      const startsDown = (row === 0 || isBlack(grid[row - 1][col])) && row + 1 < size && !isBlack(grid[row + 1][col]);
      if (startsAcross || startsDown) {
        next += 1;
        numbers[row][col] = next;
      }
    }
  }

  const entries: CrosswordEntry[] = [];
  const push = (dir: Direction, cells: CellPos[]) => {
    if (cells.length < 2) return;
    const start = cells[0];
    const answer = cells.map((cell) => grid[cell.row][cell.col]).join('');
    const number = numbers[start.row][start.col];
    entries.push({
      id: `${dir === 'across' ? 'A' : 'D'}${number}`,
      dir,
      number,
      row: start.row,
      col: start.col,
      answer,
      clue: lookup(answer),
      cells,
    });
  };

  for (let row = 0; row < size; row++) {
    for (const run of runsInRow(grid, row)) push('across', run);
  }
  for (let col = 0; col < grid[0].length; col++) {
    for (const run of runsInCol(grid, col)) push('down', run);
  }

  const revision = source.revision && source.revision > 0 ? Math.floor(source.revision) : 1;
  return { id: source.id, size, grid, entries, revision };
}

export function orderedEntries(puzzle: BuiltPuzzle): CrosswordEntry[] {
  const across = puzzle.entries.filter((entry) => entry.dir === 'across').sort((a, b) => a.number - b.number || a.row - b.row);
  const down = puzzle.entries.filter((entry) => entry.dir === 'down').sort((a, b) => a.number - b.number || a.col - b.col);
  return [...across, ...down];
}

export function entryAt(puzzle: BuiltPuzzle, row: number, col: number, dir: Direction): CrosswordEntry | null {
  return puzzle.entries.find((entry) => entry.dir === dir && entry.cells.some((cell) => cell.row === row && cell.col === col)) ?? null;
}

export function answerLetters(answer: string, clue: string): boolean {
  return clueContainsAnswer(answer, clue);
}
