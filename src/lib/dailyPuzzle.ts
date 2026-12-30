import type { CategoryId, Puzzle, PuzzleOptions } from '../types';
import { getDailyCategory } from './daily';
import {
  filterNearDuplicatePool,
  listHasNearDuplicates,
  puzzleHasQualityIssues,
} from './dailyQuality';
import { DAILY_PUZZLE_CONFIG, generatePuzzle, getDailySeed } from './puzzleGenerator';
import { createRng } from './rng';
import { WORD_BANKS } from './wordBanks';

/** First Daily that may use the v2.14 quality rules. Today and earlier stay frozen. */
export const DAILY_QUALITY_START = '2026-12-31';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export interface DailyPuzzleConfig {
  gridSize: number;
  wordCount: number;
  options: PuzzleOptions;
  difficultyLabel: string;
}

export function isFrozenDaily(dateStr: string): boolean {
  return dateStr <= '2026-12-30';
}

/**
 * Predictable weekly rhythm for Dailies on and after DAILY_QUALITY_START.
 * Monday starts easier, midweek is standard, Saturday is the long hunt.
 */
export function getDailyPuzzleConfig(dateStr: string): DailyPuzzleConfig {
  if (isFrozenDaily(dateStr)) {
    return {
      gridSize: DAILY_PUZZLE_CONFIG.gridSize,
      wordCount: DAILY_PUZZLE_CONFIG.wordCount,
      options: { ...DAILY_PUZZLE_CONFIG.options },
      difficultyLabel: 'Standard',
    };
  }

  const weekday = new Date(dateStr + 'T12:00:00').getDay();
  if (weekday === 1) {
    return {
      gridSize: 10,
      wordCount: 12,
      options: { allowBackwards: false, minWordLength: 4, maxWordLength: 6 },
      difficultyLabel: 'Easy start',
    };
  }
  if (weekday === 0) {
    return {
      gridSize: 10,
      wordCount: 12,
      options: { allowBackwards: false, minWordLength: 4, maxWordLength: 7 },
      difficultyLabel: 'Sunday calm',
    };
  }
  if (weekday === 6) {
    return {
      gridSize: 10,
      wordCount: 12,
      options: { allowBackwards: true, minWordLength: 5, maxWordLength: 8 },
      difficultyLabel: 'Weekend hunt',
    };
  }
  if (weekday === 5) {
    return {
      gridSize: 10,
      wordCount: 12,
      options: { allowBackwards: false, minWordLength: 5, maxWordLength: 8 },
      difficultyLabel: 'Friday stretch',
    };
  }
  return {
    gridSize: 10,
    wordCount: 12,
    options: { allowBackwards: false, minWordLength: 4, maxWordLength: 8 },
    difficultyLabel: 'Standard',
  };
}

function placementMask(puzzle: Puzzle): (string | null)[][] {
  const size = puzzle.gridSize;
  const mask: (string | null)[][] = Array.from({ length: size }, () => Array(size).fill(null));
  for (const word of puzzle.words) {
    for (let i = 0; i < word.cells.length; i++) {
      const cell = word.cells[i];
      mask[cell.row][cell.col] = word.word[i];
    }
  }
  return mask;
}

function fillConstrained(mask: (string | null)[][], rng: () => number): string[][] {
  return mask.map((row) =>
    row.map((cell) => cell ?? LETTERS[Math.floor(rng() * 26)]),
  );
}

function dailyWordPool(category: CategoryId, options: PuzzleOptions): string[] {
  const filtered = filterNearDuplicatePool(WORD_BANKS[category]).filter(
    (w) => w.length >= options.minWordLength && w.length <= options.maxWordLength,
  );
  return filtered;
}

function legacyDailyPuzzle(dateStr: string): Puzzle {
  const category = getDailyCategory(dateStr);
  return generatePuzzle(
    category,
    DAILY_PUZZLE_CONFIG.gridSize,
    DAILY_PUZZLE_CONFIG.wordCount,
    getDailySeed(dateStr),
    DAILY_PUZZLE_CONFIG.options,
  );
}

export function generateDailyPuzzle(dateStr: string): Puzzle {
  if (isFrozenDaily(dateStr)) return legacyDailyPuzzle(dateStr);

  const category = getDailyCategory(dateStr);
  const config = getDailyPuzzleConfig(dateStr);
  const pool = dailyWordPool(category, config.options);
  const baseSeed = getDailySeed(dateStr);

  let best: Puzzle | null = null;
  for (let attempt = 0; attempt < 24; attempt++) {
    const seed = attempt === 0 ? `${baseSeed}-q` : `${baseSeed}-q-${attempt}`;
    const puzzle = generatePuzzle(
      category,
      config.gridSize,
      config.wordCount,
      seed,
      config.options,
      0,
      pool.length >= config.wordCount ? pool : undefined,
    );
    puzzle.seed = baseSeed;

    if (puzzle.words.length < config.wordCount) {
      if (!best || puzzle.words.length > best.words.length) best = puzzle;
      continue;
    }
    if (listHasNearDuplicates(puzzle.words.map((w) => w.word))) continue;

    const mask = placementMask(puzzle);
    for (let fill = 0; fill < 36; fill++) {
      const rng = createRng(`${seed}-fill-${fill}`);
      const grid = fillConstrained(mask, rng);
      const candidate: Puzzle = { ...puzzle, grid, seed: baseSeed };
      if (!puzzleHasQualityIssues(grid, candidate.words)) return candidate;
      if (!best) best = candidate;
    }
  }

  if (best) return best;
  return generatePuzzle(
    category,
    config.gridSize,
    config.wordCount,
    `${baseSeed}-q-fallback`,
    config.options,
  );
}
