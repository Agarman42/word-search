import { describe, expect, it } from 'vitest';
import { addDaysToDateString } from './rng';
import { getDailyCategory } from './daily';
import {
  DAILY_QUALITY_START,
  generateDailyPuzzle,
  getDailyPuzzleConfig,
  isFrozenDaily,
} from './dailyPuzzle';
import {
  accidentalBlockedRuns,
  extraListedCopies,
  listHasNearDuplicates,
} from './dailyQuality';
import { DAILY_PUZZLE_CONFIG, generatePuzzle, getDailySeed } from './puzzleGenerator';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const FROZEN = {
  '2026-12-28': {
    category: 'space',
    words: ['CRESCENT', 'UNIVERSE', 'WORMHOLE', 'MARTIAN', 'MERCURY', 'MISSION', 'PIONEER', 'SPITZER', 'TRANSIT', 'JOVIAN', 'ROCKET', 'WMAP'],
    grid: ['UMISSIONRC', 'HNZXWJMORP', 'VRIMOECEMH', 'UNAVRKSPAS', 'HPICECLIRP', 'VAUTERGOTI', 'NRDNAASNIT', 'YBTUQJSEAZ', 'WORMHOLENE', 'TRANSITRYR'],
  },
  '2026-12-29': {
    category: 'books',
    words: ['FOREWORD', 'PRINTING', 'UNIVERSE', 'ARTICLE', 'EDITION', 'SUMMARY', 'TRAGEDY', 'TRILOGY', 'BOOKER', 'SIMILE', 'SONNET', 'WRITER'],
    grid: ['EGBSONNETA', 'SDFOREWORD', 'IRIAORITAK', 'MGGTIKIIGT', 'IEYTICECER', 'LREVLOMRDI', 'ERAEPVNPYL', 'UNIVERSEEO', 'KAPRINTING', 'XSUMMARYAY'],
  },
  '2026-12-30': {
    category: 'mythology',
    words: ['BEOWULF', 'CHIMERA', 'MIDGARD', 'MINERVA', 'WARRIOR', 'HELMET', 'KRAKEN', 'MUNINN', 'PONTUS', 'JUNO', 'LOKI', 'STYX'],
    grid: ['WCPZLYRKSV', 'IHSOFOROTM', 'EIRDNAKOYU', 'MMWEKTNIXN', 'IEBEOWULFI', 'DRNDJNWSBN', 'GAWARRIORN', 'AMINERVACJ', 'RJUNOLVLKK', 'DDEZHELMET'],
  },
} as const;

describe('daily puzzle freeze and quality', () => {
  it('keeps Dailies dated today or earlier identical to v2.13.0 boards', () => {
    for (const [date, expected] of Object.entries(FROZEN)) {
      expect(isFrozenDaily(date)).toBe(true);
      const puzzle = generateDailyPuzzle(date);
      expect(getDailyCategory(date)).toBe(expected.category);
      expect(puzzle.words.map((w) => w.word).sort()).toEqual([...expected.words].sort());
      expect(puzzle.grid.map((row) => row.join(''))).toEqual([...expected.grid]);
      const legacy = generatePuzzle(
        expected.category,
        DAILY_PUZZLE_CONFIG.gridSize,
        DAILY_PUZZLE_CONFIG.wordCount,
        getDailySeed(date),
        DAILY_PUZZLE_CONFIG.options,
      );
      expect(puzzle.grid).toEqual(legacy.grid);
    }
  });

  it('starts quality Dailies on 2026-12-31', () => {
    expect(DAILY_QUALITY_START).toBe('2026-12-31');
    expect(isFrozenDaily('2026-12-31')).toBe(false);
  });

  it('uses a predictable weekday difficulty rhythm after the freeze', () => {
    expect(getDailyPuzzleConfig('2026-12-28').difficultyLabel).toBe('Standard');
    expect(getDailyPuzzleConfig('2027-01-04').difficultyLabel).toBe('Easy start');
    expect(getDailyPuzzleConfig('2027-01-06').difficultyLabel).toBe('Standard');
    expect(getDailyPuzzleConfig('2027-01-08').difficultyLabel).toBe('Friday stretch');
    expect(getDailyPuzzleConfig('2027-01-09').difficultyLabel).toBe('Weekend hunt');
    expect(getDailyPuzzleConfig('2027-01-10').difficultyLabel).toBe('Sunday calm');
  });

  it('keeps the next 60 Dailies free of near duplicates, extra copies, and blocked runs', () => {
    const categories: string[] = [];
    for (let i = 0; i < 60; i++) {
      const date = addDaysToDateString(DAILY_QUALITY_START, i);
      const puzzle = generateDailyPuzzle(date);
      const words = puzzle.words.map((w) => w.word);
      expect(words.length).toBe(12);
      expect(listHasNearDuplicates(words)).toBe(false);
      expect(extraListedCopies(puzzle.grid, puzzle.words)).toEqual([]);
      expect(accidentalBlockedRuns(puzzle.grid, puzzle.words)).toEqual([]);
      categories.push(puzzle.category);
      if (i > 0) expect(categories[i]).not.toBe(categories[i - 1]);
    }
    expect(new Set(categories).size).toBeGreaterThanOrEqual(12);
  });

  it('is the only Daily board source used by play, replay, and resume', () => {
    const game = readFileSync(resolve('src/components/Game.tsx'), 'utf8');
    expect(game).toContain('generateDailyPuzzle(dailyDate)');
    expect(game).toContain('? generateDailyPuzzle(dailyDate)');
    expect(game).toContain(': generatePuzzle(');
    const landing = readFileSync(resolve('src/landing/LandingApp.tsx'), 'utf8');
    expect(landing).not.toContain('generatePuzzle');
    expect(landing).not.toContain('DAILY_PUZZLE_CONFIG');
    const share = readFileSync(resolve('src/lib/share.ts'), 'utf8');
    expect(share).not.toContain('generatePuzzle');
    const archive = readFileSync(resolve('src/components/DailyArchive.tsx'), 'utf8');
    expect(archive).not.toContain('generatePuzzle');
  });
});
