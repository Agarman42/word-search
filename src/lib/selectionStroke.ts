import type { Cell } from '../types';

/** Marker-stroke coverage as a fraction of one cell. */
export const RIBBON_COVERAGE = 0.56;

/** Stroke width in 0–100 SVG units so 8×8 is a marker and 15×15 is not a hairline. */
export function ribbonWidthPercent(gridSize: number, coverage = RIBBON_COVERAGE): number {
  if (gridSize <= 0) return 0;
  const tuned = coverage + Math.max(0, gridSize - 10) * 0.008;
  return (100 / gridSize) * Math.min(tuned, 0.68);
}

export function cellCenterPercent(cell: Cell, gridSize: number): { x: number; y: number } {
  return {
    x: ((cell.col + 0.5) / gridSize) * 100,
    y: ((cell.row + 0.5) / gridSize) * 100,
  };
}

export function polylinePoints(cells: Cell[], gridSize: number): string {
  return cells
    .map((c) => {
      const p = cellCenterPercent(c, gridSize);
      return `${p.x},${p.y}`;
    })
    .join(' ');
}

export function selectionLetters(grid: string[][], cells: Cell[]): string {
  return cells.map((c) => grid[c.row]?.[c.col] ?? '').join('');
}

/** Stable pill position: last two cells only, parked beyond the stroke. */
export function previewAnchorPercent(
  cells: Cell[],
  gridSize: number,
): { x: number; y: number } {
  if (cells.length === 0) return { x: 50, y: -6 };
  const last = cells[cells.length - 1];
  const lastC = cellCenterPercent(last, gridSize);
  const step = 100 / gridSize;
  if (cells.length === 1) {
    return { x: lastC.x, y: Math.max(-8, lastC.y - step * 0.85) };
  }
  const prevC = cellCenterPercent(cells[cells.length - 2], gridSize);
  const dx = lastC.x - prevC.x;
  const dy = lastC.y - prevC.y;
  const len = Math.hypot(dx, dy) || 1;
  let px = -dy / len;
  let py = dx / len;
  const towardCenterX = 50 - lastC.x;
  const towardCenterY = 50 - lastC.y;
  if (px * towardCenterX + py * towardCenterY < 0) {
    px = -px;
    py = -py;
  }
  const pad = 16;
  return {
    x: Math.min(100 - pad, Math.max(pad, lastC.x + px * step * 0.92)),
    y: Math.min(100 - pad, Math.max(pad, lastC.y + py * step * 0.92)),
  };
}
