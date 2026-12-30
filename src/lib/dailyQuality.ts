import type { Cell, PlacedWord } from '../types';

const DIRS: { dr: number; dc: number }[] = [
  { dr: 0, dc: 1 },
  { dr: 1, dc: 0 },
  { dr: 1, dc: 1 },
  { dr: 1, dc: -1 },
  { dr: 0, dc: -1 },
  { dr: -1, dc: 0 },
  { dr: -1, dc: -1 },
  { dr: -1, dc: 1 },
];

/** Accidental grid runs that should not appear on later Dailies. */
export const DAILY_BLOCKED_RUNS = [
  'FUCK', 'SHIT', 'CUNT', 'DICK', 'COCK', 'PISS', 'SLUT', 'TWAT', 'WANK',
  'FAGGOT', 'NIGGER', 'NIGGA', 'KIKE', 'SPIC', 'CHINK', 'GOOK', 'RAPE',
  'NAZI', 'PORN', 'SEMEN', 'WHORE', 'BITCH', 'DYKE', 'PUSSY', 'TITTY',
  'TITS', 'ANUS', 'SLAG', 'PRICK', 'BASTARD', 'JIZZ', 'PENIS', 'VAGINA',
  'HORNY', 'FAG',
] as const;

export function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => i);
  for (let j = 1; j <= b.length; j++) {
    let prev = dp[0];
    dp[0] = j;
    for (let i = 1; i <= a.length; i++) {
      const tmp = dp[i];
      dp[i] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[i], dp[i - 1]);
      prev = tmp;
    }
  }
  return dp[a.length];
}

export function wordsAreNearDuplicates(a: string, b: string): boolean {
  const left = a.toUpperCase();
  const right = b.toUpperCase();
  if (left === right) return true;
  if (left.includes(right) || right.includes(left)) return true;
  const maxLen = Math.max(left.length, right.length);
  return levenshtein(left, right) <= (maxLen >= 7 ? 2 : 1);
}

export function listHasNearDuplicates(words: readonly string[]): boolean {
  for (let i = 0; i < words.length; i++) {
    for (let j = i + 1; j < words.length; j++) {
      if (wordsAreNearDuplicates(words[i], words[j])) return true;
    }
  }
  return false;
}

export function filterNearDuplicatePool(pool: readonly string[]): string[] {
  const unique = [...new Set(pool.map((w) => w.toUpperCase()))];
  unique.sort((a, b) => b.length - a.length || a.localeCompare(b));
  const kept: string[] = [];
  for (const word of unique) {
    if (kept.some((other) => wordsAreNearDuplicates(word, other))) continue;
    kept.push(word);
  }
  return kept;
}

function readRun(grid: string[][], row: number, col: number, dr: number, dc: number, len: number): string | null {
  const size = grid.length;
  let out = '';
  for (let i = 0; i < len; i++) {
    const r = row + dr * i;
    const c = col + dc * i;
    if (r < 0 || r >= size || c < 0 || c >= size) return null;
    out += grid[r][c];
  }
  return out;
}

export function findWordOccurrences(grid: string[][], word: string): Cell[][] {
  const size = grid.length;
  const hits: Cell[][] = [];
  const target = word.toUpperCase();
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      for (const { dr, dc } of DIRS) {
        const run = readRun(grid, r, c, dr, dc, target.length);
        if (run !== target) continue;
        const cells: Cell[] = [];
        for (let i = 0; i < target.length; i++) {
          cells.push({ row: r + dr * i, col: c + dc * i });
        }
        hits.push(cells);
      }
    }
  }
  return hits;
}

function samePath(a: Cell[], b: Cell[]): boolean {
  if (a.length !== b.length) return false;
  const forward = a.every((cell, i) => cell.row === b[i].row && cell.col === b[i].col);
  if (forward) return true;
  return a.every((cell, i) => cell.row === b[b.length - 1 - i].row && cell.col === b[b.length - 1 - i].col);
}

export function extraListedCopies(grid: string[][], placed: PlacedWord[]): string[] {
  const extras: string[] = [];
  for (const word of placed) {
    const hits = findWordOccurrences(grid, word.word);
    const unexpected = hits.filter((path) => !placed.some((p) => p.word === word.word && samePath(path, p.cells)));
    if (unexpected.length > 0) extras.push(word.word);
  }
  return extras;
}

export function accidentalBlockedRuns(grid: string[][], placed: PlacedWord[]): string[] {
  const listed = new Set(placed.map((p) => p.word.toUpperCase()));
  const hits = new Set<string>();
  const size = grid.length;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      for (const { dr, dc } of DIRS) {
        let run = '';
        for (let i = 0; i < 8; i++) {
          const rr = r + dr * i;
          const cc = c + dc * i;
          if (rr < 0 || rr >= size || cc < 0 || cc >= size) break;
          run += grid[rr][cc];
          if (run.length < 3) continue;
          if (!(DAILY_BLOCKED_RUNS as readonly string[]).includes(run)) continue;
          if (listed.has(run)) continue;
          hits.add(run);
        }
      }
    }
  }
  return [...hits];
}

export function puzzleHasQualityIssues(grid: string[][], placed: PlacedWord[]): boolean {
  if (listHasNearDuplicates(placed.map((p) => p.word))) return true;
  if (extraListedCopies(grid, placed).length > 0) return true;
  if (accidentalBlockedRuns(grid, placed).length > 0) return true;
  return false;
}
