import { describe, expect, it } from 'vitest';
import { addDaysToDateString } from '../rng';
import { buildPuzzle } from './model';
import { CLASSIC_PUZZLES, MIDI_PUZZLES, MINI_PUZZLES, PUZZLES } from './puzzles';
import { isSaturday, midiForDate, puzzleForDate, puzzleIndexForDate } from './select';
import { isConnected, isSymmetric, validatePuzzle } from './validate';

describe('mini crossword puzzles', () => {
  it('ships at least 60 fully checked puzzles', () => {
    expect(PUZZLES.length).toBeGreaterThanOrEqual(60);
    const errors = PUZZLES.flatMap((puzzle) => validatePuzzle(puzzle));
    expect(errors).toEqual([]);
  });

  it('numbers a blocked grid in reading order', () => {
    const puzzle = buildPuzzle(
      {
        id: 'num',
        grid: ['#CAT#', 'DOGSE', 'FISHY', 'BIRDS', '#EYE#'],
      },
      (word) => `clue ${word}`,
    );
    const label = (entry: { number: number; answer: string }) => `${entry.number} ${entry.answer}`;
    const across = puzzle.entries.filter((entry) => entry.dir === 'across').sort((a, b) => a.number - b.number).map(label);
    const down = puzzle.entries.filter((entry) => entry.dir === 'down').sort((a, b) => a.number - b.number).map(label);
    expect(across).toEqual(['1 CAT', '4 DOGSE', '6 FISHY', '7 BIRDS', '8 EYE']);
    expect(down).toEqual(['1 COIIE', '2 AGSRY', '3 TSHDE', '4 DFB', '5 EYS']);
  });

  it('keeps every shipped grid symmetric and connected', () => {
    for (const puzzle of PUZZLES) {
      expect(isSymmetric(puzzle.grid)).toBe(true);
      expect(isConnected(puzzle.grid)).toBe(true);
    }
  });

  it('accepts the 7x7 midi block pattern', () => {
    const grid = ['RAW#FAT', 'ICE#LIE', 'BEDTIME', '##DUG##', 'HEIGHTS', 'OWN#TOE', 'PEG#SPA'].map((row) => row.split(''));
    expect(grid).toHaveLength(7);
    expect(isSymmetric(grid)).toBe(true);
    expect(isConnected(grid)).toBe(true);
    const blacks = grid.flat().filter((cell) => cell === '#').length;
    expect(blacks).toBeGreaterThanOrEqual(8);
    expect(blacks).toBeLessThanOrEqual(12);
  });

  it('picks the same daily puzzle for everyone on a date', () => {
    expect(puzzleForDate('2027-01-01').id).toBe(puzzleForDate('2027-01-01').id);
    expect(puzzleForDate('2027-01-01').size).toBe(5);
    expect(puzzleIndexForDate('2027-01-01')).toBeGreaterThanOrEqual(0);
    expect(puzzleIndexForDate('2027-01-01')).toBeLessThan(MINI_PUZZLES.length);
    const seen = new Set<string>();
    let cursor = '2027-01-01';
    for (let i = 0; i < MINI_PUZZLES.length; i++) {
      const puzzle = puzzleForDate(cursor);
      expect(puzzle.size).toBe(5);
      seen.add(puzzle.id);
      cursor = addDaysToDateString(cursor, 1);
    }
    expect(seen.size).toBe(MINI_PUZZLES.length);
    const classicIds = new Set(CLASSIC_PUZZLES.map((puzzle) => puzzle.id));
    expect([...seen].some((id) => classicIds.has(id))).toBe(false);
  });

  it('gives Saturday a free midi and keeps other days on the 5x5', () => {
    let cursor = '2027-01-01';
    for (let i = 0; i < 7 && !isSaturday(cursor); i++) cursor = addDaysToDateString(cursor, 1);
    expect(isSaturday(cursor)).toBe(true);
    expect(puzzleForDate(cursor).size).toBe(5);
    expect(midiForDate(cursor).size).toBe(7);
    const seen = new Set<string>();
    for (let i = 0; i < MIDI_PUZZLES.length; i++) {
      seen.add(midiForDate(cursor).id);
      cursor = addDaysToDateString(cursor, 7);
    }
    expect(seen.size).toBe(MIDI_PUZZLES.length);
  });
});
