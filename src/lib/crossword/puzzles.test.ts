import { describe, expect, it } from 'vitest';
import { addDaysToDateString } from '../rng';
import { CLUES, MIDI_CLUES, clueFor, midiClueFor } from './lexicon';
import { buildPuzzle } from './model';
import { CLASSIC_PUZZLES, MIDI_PUZZLES, MINI_PUZZLES, PUZZLES } from './puzzles';
import { isSaturday, midiForDate, puzzleForDate, puzzleIndexForDate } from './select';
import { isConnected, isSymmetric, validatePuzzle } from './validate';

describe('mini crossword puzzles', () => {
  it('drops the plain leftover clues', () => {
    const banned = [
      'The invisible stuff in a balloon',
      'The thing a barcode identifies',
      'Brothers on the family thread',
    ];
    const shipped = [...Object.values(CLUES), ...Object.values(MIDI_CLUES)];
    for (const clue of banned) expect(shipped).not.toContain(clue);
  });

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

  it('caps each 3-letter midi answer at three uses', () => {
    expect(MIDI_PUZZLES.length).toBeGreaterThanOrEqual(24);
    const counts = new Map<string, number>();
    for (const puzzle of MIDI_PUZZLES) {
      for (const entry of puzzle.entries) {
        if (entry.answer.length !== 3) continue;
        counts.set(entry.answer, (counts.get(entry.answer) ?? 0) + 1);
      }
    }
    const highest = Math.max(...counts.values());
    expect(highest).toBeLessThanOrEqual(3);
  });

  it('gives every 7x7 its own clue and more than one block pattern', () => {
    const shared = new Set<string>();
    for (const puzzle of [...MINI_PUZZLES, ...CLASSIC_PUZZLES]) {
      for (const entry of puzzle.entries) shared.add(entry.answer);
    }
    const masks = new Map<string, number>();
    const layouts = new Set<string>();
    for (const puzzle of MIDI_PUZZLES) {
      expect(puzzle.revision).toBe(2);
      const mask = puzzle.grid.map((row) => row.map((cell) => (cell === '#' ? '#' : '.')).join('')).join('/');
      masks.set(mask, (masks.get(mask) ?? 0) + 1);
      const rows = puzzle.grid.map((row) => row.join('')).join('/');
      const cols = puzzle.grid[0].map((_, col) => puzzle.grid.map((row) => row[col]).join('')).join('/');
      layouts.add([rows, cols].sort().join('|'));
      for (const entry of puzzle.entries) {
        expect(entry.clue).toBe(midiClueFor(entry.answer));
        if (shared.has(entry.answer)) expect(entry.clue).not.toBe(clueFor(entry.answer));
      }
    }
    expect(layouts.size).toBe(MIDI_PUZZLES.length);
    expect(masks.size).toBeGreaterThanOrEqual(2);
    for (const count of masks.values()) expect(count).toBeGreaterThanOrEqual(4);
  });
});
