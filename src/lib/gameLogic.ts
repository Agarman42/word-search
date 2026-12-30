import type { Cell, PlacedWord } from '../types';

/** Extra cells allowed before/after a word when swiping (mobile forgiveness). */
export const SELECTION_GRACE = 2;

export function cellKey(cell: Cell): string {
  return `${cell.row},${cell.col}`;
}

export function cellsEqual(a: Cell, b: Cell): boolean {
  return a.row === b.row && a.col === b.col;
}

/** Dead zone before a drag leaves the start cell, in cell units. */
export const SNAP_DEADZONE = 0.32;

/**
 * Diagonals get a slightly wider cone than axes so a finger that is close
 * to 45 degrees still locks onto the diagonal hunt.
 */
const DIAGONAL_CONE_DEG = 28;

const SNAP_DIRS: { deg: number; dr: number; dc: number }[] = [
  { deg: 0, dr: 0, dc: 1 },
  { deg: 45, dr: 1, dc: 1 },
  { deg: 90, dr: 1, dc: 0 },
  { deg: 135, dr: 1, dc: -1 },
  { deg: 180, dr: 0, dc: -1 },
  { deg: 225, dr: -1, dc: -1 },
  { deg: 270, dr: -1, dc: 0 },
  { deg: 315, dr: -1, dc: 1 },
];

function angleDelta(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

function pickSnapDirection(nx: number, ny: number): { dr: number; dc: number } {
  let angle = (Math.atan2(ny, nx) * 180) / Math.PI;
  if (angle < 0) angle += 360;
  let best = SNAP_DIRS[0];
  let bestScore = Infinity;
  for (const dir of SNAP_DIRS) {
    const half = dir.deg % 90 === 0 ? 45 - DIAGONAL_CONE_DEG : DIAGONAL_CONE_DEG;
    const score = angleDelta(angle, dir.deg) / half;
    if (score < bestScore) {
      bestScore = score;
      best = dir;
    }
  }
  return { dr: best.dr, dc: best.dc };
}

export function getLineCells(start: Cell, end: Cell, gridSize: number): Cell[] {
  const dr = end.row - start.row;
  const dc = end.col - start.col;

  if (dr === 0 && dc === 0) return [start];

  let stepR = 0;
  let stepC = 0;
  const absDr = Math.abs(dr);
  const absDc = Math.abs(dc);

  if (dr === 0) {
    stepC = Math.sign(dc);
  } else if (dc === 0) {
    stepR = Math.sign(dr);
  } else if (absDr === absDc) {
    stepR = Math.sign(dr);
    stepC = Math.sign(dc);
  } else if (absDr > absDc) {
    stepR = Math.sign(dr);
  } else {
    stepC = Math.sign(dc);
  }

  const length = stepR !== 0 && stepC !== 0 ? Math.max(absDr, absDc) : stepR !== 0 ? absDr : absDc;

  const cells: Cell[] = [];
  for (let i = 0; i <= length; i++) {
    const r = start.row + stepR * i;
    const c = start.col + stepC * i;
    if (r >= 0 && r < gridSize && c >= 0 && c < gridSize) {
      cells.push({ row: r, col: c });
    }
  }

  return cells;
}

/**
 * Snap a pointer drag using real cell size. Tall phone cells no longer
 * force a 45 degree finger path to read as vertical.
 */
export function snapLineFromVector(
  start: Cell,
  dxPx: number,
  dyPx: number,
  cellW: number,
  cellH: number,
  gridSize: number,
): Cell[] {
  const width = Math.max(cellW, 1);
  const height = Math.max(cellH, 1);
  const dx = dxPx / width;
  const dy = dyPx / height;
  const dist = Math.hypot(dx, dy);
  if (dist < SNAP_DEADZONE) return [start];

  const dir = pickSnapDirection(dx / dist, dy / dist);
  const stepLenSq = dir.dc * dir.dc + dir.dr * dir.dr;
  const projected = (dx * dir.dc + dy * dir.dr) / stepLenSq;
  const steps = Math.max(0, Math.round(projected));

  const cells: Cell[] = [];
  for (let i = 0; i <= steps; i++) {
    const r = start.row + dir.dr * i;
    const c = start.col + dir.dc * i;
    if (r >= 0 && r < gridSize && c >= 0 && c < gridSize) {
      cells.push({ row: r, col: c });
    } else {
      break;
    }
  }
  return cells.length > 0 ? cells : [start];
}

/** Switch off a locked line once the finger is about 31 degrees away. */
export const LOCK_SWITCH_ALIGN = 0.12;

/** Do not commit a lock until the path is long enough to trust. */
export const LOCK_COMMIT_CELLS = 3;
export const LOCK_COMMIT_DISTANCE = 1.5;

export function directionAlign(
  dx: number,
  dy: number,
  dir: { dr: number; dc: number },
): number {
  const dist = Math.hypot(dx, dy) || 1;
  const len = Math.hypot(dir.dc, dir.dr) || 1;
  return (dx * dir.dc + dy * dir.dr) / (dist * len);
}

export function pointerDistanceCells(
  start: Cell,
  pointerX: number,
  pointerY: number,
  gridWidth: number,
  gridHeight: number,
  gridSize: number,
): number {
  const cellW = Math.max(gridWidth / gridSize, 1);
  const cellH = Math.max(gridHeight / gridSize, 1);
  const startX = (start.col + 0.5) * cellW;
  const startY = (start.row + 0.5) * cellH;
  return Math.hypot((pointerX - startX) / cellW, (pointerY - startY) / cellH);
}

export function shouldCommitDirectionLock(pathLength: number, distanceCells: number): boolean {
  return pathLength >= LOCK_COMMIT_CELLS || distanceCells >= LOCK_COMMIT_DISTANCE;
}

export function snapLineFromPointer(
  start: Cell,
  pointerX: number,
  pointerY: number,
  gridWidth: number,
  gridHeight: number,
  gridSize: number,
  lockedDir?: { dr: number; dc: number } | null,
): Cell[] {
  const cellW = gridWidth / gridSize;
  const cellH = gridHeight / gridSize;
  const startX = (start.col + 0.5) * cellW;
  const startY = (start.row + 0.5) * cellH;
  const dxPx = pointerX - startX;
  const dyPx = pointerY - startY;
  if (lockedDir && (lockedDir.dr !== 0 || lockedDir.dc !== 0)) {
    const locked = snapAlongDirection(start, dxPx, dyPx, cellW, cellH, gridSize, lockedDir);
    const free = snapLineFromVector(start, dxPx, dyPx, cellW, cellH, gridSize);
    if (free.length < 2) return locked;
    const freeDir = {
      dr: Math.sign(free[1].row - free[0].row),
      dc: Math.sign(free[1].col - free[0].col),
    };
    if (freeDir.dr === lockedDir.dr && freeDir.dc === lockedDir.dc) return locked;
    const width = Math.max(cellW, 1);
    const height = Math.max(cellH, 1);
    const dx = dxPx / width;
    const dy = dyPx / height;
    const lockedAlign = directionAlign(dx, dy, lockedDir);
    const freeAlign = directionAlign(dx, dy, freeDir);
    if (freeAlign - lockedAlign < LOCK_SWITCH_ALIGN) return locked;
    return free;
  }
  return snapLineFromVector(start, dxPx, dyPx, cellW, cellH, gridSize);
}

export function directionFromPath(cells: Cell[]): { dr: number; dc: number } | null {
  if (cells.length < 2) return null;
  return {
    dr: Math.sign(cells[1].row - cells[0].row),
    dc: Math.sign(cells[1].col - cells[0].col),
  };
}

function snapAlongDirection(
  start: Cell,
  dxPx: number,
  dyPx: number,
  cellW: number,
  cellH: number,
  gridSize: number,
  dir: { dr: number; dc: number },
): Cell[] {
  const width = Math.max(cellW, 1);
  const height = Math.max(cellH, 1);
  const dx = dxPx / width;
  const dy = dyPx / height;
  const dist = Math.hypot(dx, dy);
  if (dist < SNAP_DEADZONE) return [start];
  const stepLenSq = dir.dc * dir.dc + dir.dr * dir.dr;
  const projected = (dx * dir.dc + dy * dir.dr) / stepLenSq;
  const steps = Math.max(0, Math.round(projected));
  const cells: Cell[] = [];
  for (let i = 0; i <= steps; i++) {
    const r = start.row + dir.dr * i;
    const c = start.col + dir.dc * i;
    if (r >= 0 && r < gridSize && c >= 0 && c < gridSize) {
      cells.push({ row: r, col: c });
    } else {
      break;
    }
  }
  return cells.length > 0 ? cells : [start];
}

export function getWordFromCells(grid: string[][], cells: Cell[]): string {
  return cells.map((c) => grid[c.row][c.col]).join('');
}

/**
 * True if `needle` appears as a contiguous run inside `haystack`.
 * Allows `haystack` to be up to `grace` cells longer (overshoot at either end).
 */
export function pathContains(
  haystack: Cell[],
  needle: Cell[],
  grace: number = SELECTION_GRACE,
): boolean {
  if (needle.length < 2) return false;
  if (haystack.length < needle.length) return false;
  if (haystack.length > needle.length + grace) return false;

  for (let i = 0; i <= haystack.length - needle.length; i++) {
    let match = true;
    for (let j = 0; j < needle.length; j++) {
      if (!cellsEqual(haystack[i + j], needle[j])) {
        match = false;
        break;
      }
    }
    if (match) return true;
  }
  return false;
}

/**
 * Whether the selection covers this placed word (forward or reverse),
 * with a little room for overshooting start/end on mobile.
 */
export function selectionMatchesWord(
  selected: Cell[],
  placed: PlacedWord,
  grace: number = SELECTION_GRACE,
): boolean {
  if (selected.length < 2) return false;
  const forward = placed.cells;
  const reverse = [...placed.cells].reverse();
  return pathContains(selected, forward, grace) || pathContains(selected, reverse, grace);
}

/** Cells in the order the player swiped through the word (forward or reverse). */
export function getRevealCells(match: PlacedWord, selected: Cell[]): Cell[] {
  const forward = match.cells;
  const reverse = [...match.cells].reverse();

  if (pathContains(selected, forward, SELECTION_GRACE)) return forward;
  if (pathContains(selected, reverse, SELECTION_GRACE)) return reverse;

  // Fallback: first selected cell that belongs to the word decides direction
  const firstHit = selected.find((c) =>
    match.cells.some((m) => cellsEqual(m, c)),
  );
  if (firstHit && cellsEqual(firstHit, reverse[0])) return reverse;
  return forward;
}

export function findMatchingWord(
  _grid: string[][],
  cells: Cell[],
  placedWords: PlacedWord[],
  foundWords: Set<string>,
  grace: number = SELECTION_GRACE,
): PlacedWord | null {
  if (cells.length < 2) return null;

  for (const placed of placedWords) {
    if (foundWords.has(placed.word)) continue;
    if (selectionMatchesWord(cells, placed, grace)) {
      return placed;
    }
  }

  return null;
}

export function formatTime(ms: number): string {
  const totalSec = Math.floor(Math.max(0, ms) / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, '0')}`;
}

export function formatDuration(ms: number): string {
  if (ms < 60000) return `${Math.round(ms / 1000)}s`;
  const min = Math.floor(ms / 60000);
  const sec = Math.round((ms % 60000) / 1000);
  return sec > 0 ? `${min}m ${sec}s` : `${min}m`;
}