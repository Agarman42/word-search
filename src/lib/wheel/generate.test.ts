import { describe, expect, it } from 'vitest';
import { addDaysToDateString } from '../rng';
import { getWheelLexicon, parseWheelWords } from './dict';
import {
  dailyWheelSpec,
  generateDailyWheel,
  generateLevelWheel,
  judgeWord,
  validateWheelPuzzle,
  wheelLevelSpec,
} from './generate';
import { WHEEL_DENY } from './lexicon';

describe('wheel words', () => {
  it('keeps unique curated words and drops denied or repeated ones', () => {
    const words = parseWheelWords('APPLE CAT CATS A CRACK BUGGER SUPERCALI ABC');
    expect(words).toContain('CAT');
    expect(words).not.toContain('APPLE');
    expect(words).not.toContain('CRACK');
    expect(words).not.toContain('BUGGER');
    expect(words).not.toContain('SUPERCALI');
  });

  it('keeps the deny list out of targets and the bonus dictionary', () => {
    const lex = getWheelLexicon();
    for (const word of WHEEL_DENY) {
      expect(lex.targets.has(word), word).toBe(false);
      expect(lex.dictionary.has(word), word).toBe(false);
    }
    expect(lex.targets.size).toBeGreaterThan(1000);
  });
});

describe('wheel generator', () => {
  it('raises the letter count and the target range as levels climb', () => {
    expect(wheelLevelSpec(1)).toMatchObject({ letters: 5, minTargets: 4, maxTargets: 6 });
    expect(wheelLevelSpec(5)).toMatchObject({ letters: 5, minTargets: 5, maxTargets: 7 });
    expect(wheelLevelSpec(13)).toMatchObject({ letters: 6, minTargets: 7, maxTargets: 9 });
    expect(wheelLevelSpec(40)).toMatchObject({ letters: 6, minTargets: 8, maxTargets: 10 });
    expect(wheelLevelSpec(60)).toMatchObject({ letters: 7, minTargets: 7, maxTargets: 9 });
    expect(wheelLevelSpec(80)).toMatchObject({ letters: 7, minTargets: 7, maxTargets: 9 });
    expect(dailyWheelSpec()).toMatchObject({ letters: 6, minTargets: 7, maxTargets: 10, minLengths: 2 });
  });

  it('builds a deterministic solvable puzzle for thousands of seeds', () => {
    let date = '2016-01-01';
    const signatures = new Set<string>();
    let dailiesWithBonus = 0;
    for (let i = 0; i < 3000; i++) {
      const puzzle = generateDailyWheel(date);
      expect(generateDailyWheel(date)).toEqual(puzzle);
      const check = validateWheelPuzzle(puzzle);
      expect(check.ok, `${date} ${check.reason ?? ''}`).toBe(true);
      expect(puzzle.letters).toHaveLength(6);
      expect(puzzle.targets.length).toBeGreaterThanOrEqual(7);
      expect(puzzle.targets.length).toBeLessThanOrEqual(10);
      expect(puzzle.targets.some((target) => target.word.length === puzzle.letters.length)).toBe(true);
      expect(new Set(puzzle.targets.map((target) => target.word.length)).size).toBeGreaterThanOrEqual(2);
      expect(puzzle.rows).toBeLessThanOrEqual(6);
      expect(puzzle.cols).toBeLessThanOrEqual(7);
      if (puzzle.bonus.length > 0) dailiesWithBonus += 1;
      signatures.add(puzzle.letters.join(''));
      date = addDaysToDateString(date, 1);
    }
    expect(signatures.size).toBeGreaterThan(100);
    expect(dailiesWithBonus).toBeGreaterThan(2700);

    for (let level = 1; level <= 3000; level++) {
      const puzzle = generateLevelWheel(level);
      if (level === 1 || level % 250 === 0) {
        expect(generateLevelWheel(level)).toEqual(puzzle);
      }
      const check = validateWheelPuzzle(puzzle);
      expect(check.ok, `level ${level} ${check.reason ?? ''}`).toBe(true);
      const spec = wheelLevelSpec(level);
      expect(puzzle.letters).toHaveLength(spec.letters);
      expect(puzzle.targets.length).toBeGreaterThanOrEqual(spec.minTargets);
      expect(puzzle.targets.length).toBeLessThanOrEqual(spec.maxTargets);
      expect(puzzle.targets.some((target) => target.word.length === puzzle.letters.length)).toBe(true);
      expect(new Set(puzzle.targets.map((target) => target.word.length)).size).toBeGreaterThanOrEqual(spec.minLengths);
      for (const target of puzzle.targets) {
        expect(target.word.length).toBeGreaterThanOrEqual(spec.minLen);
        expect(target.word.length).toBeLessThanOrEqual(spec.maxLen);
      }
    }
  }, 180000);

  it('judges targets, bonus words, duplicates, and misses', () => {
    const puzzle = generateLevelWheel(1);
    const target = puzzle.targets[0].word;
    expect(judgeWord(puzzle, target.toLowerCase(), [], [])).toBe('target');
    expect(judgeWord(puzzle, target, [target], [])).toBe('duplicate');
    expect(judgeWord(puzzle, 'ab', [], [])).toBe('short');
    expect(judgeWord(puzzle, 'ZZZ', [], [])).toBe('invalid');
    if (puzzle.bonus[0]) {
      expect(judgeWord(puzzle, puzzle.bonus[0], [], [])).toBe('bonus');
      expect(judgeWord(puzzle, puzzle.bonus[0], [], [puzzle.bonus[0]])).toBe('duplicate');
    }
  });
});
