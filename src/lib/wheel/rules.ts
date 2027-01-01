import type { WheelPuzzle, WheelTarget } from './generate';

export const FREE_WHEEL_LEVELS = 20;
const FREE_HINTS = 2;
const EARNED_HINT_CAP = 2;

export function hintsRemaining(hasPlus: boolean, bonusFound: number, used: number): number {
  if (hasPlus) return Number.POSITIVE_INFINITY;
  const earned = Math.min(EARNED_HINT_CAP, Math.floor(Math.max(0, bonusFound) / 2));
  return Math.max(0, FREE_HINTS + earned - used);
}

export function canPlayWheelLevel(level: number, commerceEnabled: boolean, hasPlus: boolean): boolean {
  const n = Math.max(1, Math.floor(level));
  if (n <= FREE_WHEEL_LEVELS) return true;
  if (!commerceEnabled) return true;
  return hasPlus;
}

export function cellKey(row: number, col: number): string {
  return `${row},${col}`;
}

export function shuffleOrder(letters: readonly string[], rng: () => number): string[] {
  const next = [...letters];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const swap = next[i];
    next[i] = next[j];
    next[j] = swap;
  }
  if (next.join('') === letters.join('') && next.length > 1) {
    const swap = next[0];
    next[0] = next[1];
    next[1] = swap;
  }
  return next;
}

function cellsOf(target: WheelTarget): { row: number; col: number }[] {
  const dr = target.dir === 'V' ? 1 : 0;
  const dc = target.dir === 'H' ? 1 : 0;
  const cells: { row: number; col: number }[] = [];
  for (let i = 0; i < target.word.length; i++) {
    cells.push({ row: target.row + dr * i, col: target.col + dc * i });
  }
  return cells;
}

export function coveredCells(puzzle: WheelPuzzle, found: readonly string[]): Set<string> {
  const foundSet = new Set(found);
  const shown = new Set<string>();
  for (const target of puzzle.targets) {
    if (!foundSet.has(target.word)) continue;
    for (const cell of cellsOf(target)) shown.add(cellKey(cell.row, cell.col));
  }
  return shown;
}

/** Prefer the unfound word with the most letters already showing. Ties go to the shorter word. */
export function nextHintCell(
  puzzle: WheelPuzzle,
  found: readonly string[],
  revealed: readonly string[],
): { row: number; col: number } | null {
  const shown = coveredCells(puzzle, found);
  for (const key of revealed) shown.add(key);
  let best: { shownCount: number; length: number; cell: { row: number; col: number } } | null = null;
  for (const target of puzzle.targets) {
    if (found.includes(target.word)) continue;
    const cells = cellsOf(target);
    let visible = 0;
    let hidden: { row: number; col: number } | null = null;
    for (const cell of cells) {
      if (shown.has(cellKey(cell.row, cell.col))) visible += 1;
      else if (!hidden) hidden = cell;
    }
    if (!hidden) continue;
    if (
      !best ||
      visible > best.shownCount ||
      (visible === best.shownCount && target.word.length < best.length)
    ) {
      best = { shownCount: visible, length: target.word.length, cell: hidden };
    }
  }
  return best ? best.cell : null;
}
