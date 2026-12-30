import type { Cell } from '../types';

export function clampCell(cell: Cell, gridSize: number): Cell {
  return {
    row: Math.min(gridSize - 1, Math.max(0, cell.row)),
    col: Math.min(gridSize - 1, Math.max(0, cell.col)),
  };
}

export function moveCursor(cell: Cell, key: string, gridSize: number): Cell {
  const next = { ...cell };
  if (key === 'ArrowRight') next.col += 1;
  if (key === 'ArrowLeft') next.col -= 1;
  if (key === 'ArrowDown') next.row += 1;
  if (key === 'ArrowUp') next.row -= 1;
  return clampCell(next, gridSize);
}

export function lineBetween(start: Cell, end: Cell, gridSize: number): Cell[] | null {
  const dr = end.row - start.row;
  const dc = end.col - start.col;
  if (dr === 0 && dc === 0) return [start];
  const aligned = dr === 0 || dc === 0 || Math.abs(dr) === Math.abs(dc);
  if (!aligned) return null;
  const stepR = Math.sign(dr);
  const stepC = Math.sign(dc);
  const length = Math.max(Math.abs(dr), Math.abs(dc));
  const cells: Cell[] = [];
  for (let i = 0; i <= length; i++) {
    const row = start.row + stepR * i;
    const col = start.col + stepC * i;
    if (row < 0 || row >= gridSize || col < 0 || col >= gridSize) return null;
    cells.push({ row, col });
  }
  return cells;
}

export function cellAriaLabel(
  letter: string,
  cell: Cell,
  found: boolean,
  selected: boolean,
): string {
  const bits = [`${letter}, row ${cell.row + 1}, column ${cell.col + 1}`];
  if (found) bits.push('found');
  if (selected) bits.push('selected');
  return bits.join(', ');
}
