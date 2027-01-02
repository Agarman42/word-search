import { describe, expect, it } from 'vitest';
import { entryAt, orderedEntries, type BuiltPuzzle, type CrosswordEntry } from './model';
import {
  backspace,
  blankPlay,
  cellIndex,
  checkGrid,
  moveArrow,
  moveClue,
  revealLetter,
  revealPuzzle,
  revealWord,
  selectCell,
  setSkipFilled,
  typeLetter,
  type XwPlay,
} from './play';
import { PUZZLES } from './puzzles';
import { FREE_REVEALS } from './rules';

const puzzle = PUZZLES[0];

function typeWord(state: ReturnType<typeof blankPlay>, answer: string) {
  let next = state;
  for (const letter of answer) next = typeLetter(puzzle, next, letter);
  return next;
}

describe('mini crossword play', () => {
  it('solves by typing across entries and auto-advancing', () => {
    let state = blankPlay(puzzle);
    const across = orderedEntries(puzzle).filter((entry) => entry.dir === 'across');
    for (const entry of across) {
      if (state.dir !== 'across' || state.row !== entry.row || state.col !== entry.col) {
        state = selectCell(puzzle, state, entry.row, entry.col);
        if (state.dir !== 'across') state = selectCell(puzzle, state, entry.row, entry.col);
      }
      state = typeWord(state, entry.answer);
    }
    expect(state.done).toBe(true);
    expect(state.marks.some(Boolean)).toBe(false);
  });

  it('toggles direction, moves with arrows, and clears with backspace', () => {
    let state = blankPlay(puzzle);
    const start = { row: state.row, col: state.col };
    state = selectCell(puzzle, state, start.row, start.col);
    expect(state.dir).toBe('down');
    state = selectCell(puzzle, state, start.row, start.col);
    expect(state.dir).toBe('across');
    state = typeLetter(puzzle, state, 'z');
    state = backspace(puzzle, state);
    expect(state.letters.every((letter) => letter === '')).toBe(true);
    const moved = moveArrow(puzzle, state, 'right');
    expect(moved.dir).toBe('across');
    expect(moved.col).toBeGreaterThanOrEqual(state.col);
  });

  it('skips filled cells and can turn that off', () => {
    let state = blankPlay(puzzle, true);
    state = typeLetter(puzzle, state, 's');
    const after = typeLetter(puzzle, { ...state, row: state.row, col: 1 }, 'o');
    expect(after.letters.some((letter) => letter === 'S' || letter === 'O')).toBe(true);
    const kept = setSkipFilled(state, false);
    expect(kept.skipFilled).toBe(false);
    const cycled = moveClue(puzzle, state, 1);
    expect(cycled.dir === 'across' || cycled.dir === 'down').toBe(true);
  });

  it('checks gently and spends a limited reveal budget', () => {
    let state = blankPlay(puzzle);
    state = typeLetter(puzzle, state, 'q');
    const marked = checkGrid(puzzle, state);
    expect(marked.marks.some(Boolean)).toBe(true);
    expect(marked.revealsUsed).toBe(0);
    const first = revealLetter(puzzle, marked, false, FREE_REVEALS);
    const second = revealWord(puzzle, first.state, false, FREE_REVEALS);
    const blocked = revealPuzzle(puzzle, second.state, false, FREE_REVEALS);
    expect(blocked.blocked).toBe(true);
    expect(blocked.state.revealsUsed).toBe(2);
    const plus = revealPuzzle(puzzle, second.state, true, FREE_REVEALS);
    expect(plus.blocked).toBe(false);
    expect(plus.state.done).toBe(true);
  });
});

function puzzleById(id: string): BuiltPuzzle {
  const found = PUZZLES.find((item) => item.id === id);
  if (!found) throw new Error(`missing puzzle ${id}`);
  return found;
}

function entryBy(puzzle: BuiltPuzzle, dir: 'across' | 'down', answer: string): CrosswordEntry {
  const found = puzzle.entries.find((entry) => entry.dir === dir && entry.answer === answer);
  if (!found) throw new Error(`missing ${dir} ${answer} in ${puzzle.id}`);
  return found;
}

function place(puzzle: BuiltPuzzle, entry: CrosswordEntry, pattern: string, at: number, skipFilled: boolean): XwPlay {
  const state = blankPlay(puzzle, skipFilled);
  const letters = state.letters.slice();
  entry.cells.forEach((cell, index) => {
    const letter = pattern[index] ?? '';
    if (letter && letter !== '.') letters[cellIndex(puzzle.size, cell.row, cell.col)] = letter;
  });
  const cell = entry.cells[at];
  return { ...state, letters, row: cell.row, col: cell.col, dir: entry.dir, skipFilled };
}

function onCell(entry: CrosswordEntry, state: XwPlay, index: number) {
  const cell = entry.cells[index];
  expect(state.dir).toBe(entry.dir);
  expect(state.row).toBe(cell.row);
  expect(state.col).toBe(cell.col);
}

describe('overwriting a filled square', () => {
  const boards = [
    { puzzle: puzzleById('001'), across: 'ACTOR', down: 'SCARF' },
    { puzzle: puzzleById('042'), across: 'ALSO', down: 'AMID' },
    { puzzle: puzzleById('065'), across: 'SERVICE', down: 'WAS' },
  ];

  for (const board of boards) {
    for (const dir of ['across', 'down'] as const) {
      const entry = entryBy(board.puzzle, dir, dir === 'across' ? board.across : board.down);
      const answer = entry.answer;

      for (const skipFilled of [true, false]) {
        it(`stays in ${board.puzzle.id} ${dir} ${answer} when skip filled is ${skipFilled ? 'on' : 'off'}`, () => {
          const at = (index: number) => cellIndex(board.puzzle.size, entry.cells[index].row, entry.cells[index].col);

          let state = place(board.puzzle, entry, answer, 0, skipFilled);
          state = typeLetter(board.puzzle, state, 'Z');
          expect(state.letters[at(0)]).toBe('Z');
          onCell(entry, state, 1);

          state = place(board.puzzle, entry, answer, answer.length - 1, skipFilled);
          state = typeLetter(board.puzzle, state, 'Q');
          expect(state.letters[at(answer.length - 1)]).toBe('Q');
          onCell(entry, state, answer.length - 1);

          const later = answer.split('');
          later[2] = '.';
          state = place(board.puzzle, entry, later.join(''), 0, skipFilled);
          state = typeLetter(board.puzzle, state, 'M');
          expect(state.letters[at(0)]).toBe('M');
          expect(state.letters[at(2)]).toBe('');
          onCell(entry, state, 2);

          const earlier = answer.split('');
          earlier[1] = '.';
          state = place(board.puzzle, entry, earlier.join(''), answer.length - 1, skipFilled);
          state = typeLetter(board.puzzle, state, 'K');
          expect(state.letters[at(answer.length - 1)]).toBe('K');
          expect(state.letters[at(1)]).toBe('');
          onCell(entry, state, 1);
        });
      }

      it(`backspace on an empty square stays inside ${board.puzzle.id} ${dir} ${answer}`, () => {
        const pattern = `${answer[0]}${'.'.repeat(answer.length - 1)}`;
        let state = place(board.puzzle, entry, pattern, 1, true);
        const first = cellIndex(board.puzzle.size, entry.cells[0].row, entry.cells[0].col);
        expect(state.letters[first]).toBe(answer[0]);
        state = backspace(board.puzzle, state);
        expect(state.letters[first]).toBe('');
        onCell(entry, state, 0);

        state = place(board.puzzle, entry, '.'.repeat(answer.length), 0, false);
        state = backspace(board.puzzle, state);
        onCell(entry, state, 0);
        expect(state.letters.every((letter) => letter === '')).toBe(true);
      });

      it(`still leaves ${board.puzzle.id} ${dir} ${answer} after a fresh last letter`, () => {
        let state = blankPlay(board.puzzle, true);
        state = selectCell(board.puzzle, state, entry.row, entry.col);
        if (state.dir !== entry.dir) state = selectCell(board.puzzle, state, entry.row, entry.col);
        for (let index = 0; index < answer.length; index += 1) {
          state = typeLetter(board.puzzle, state, answer[index]);
          if (index < answer.length - 1) onCell(entry, state, index + 1);
        }
        const landed = entryAt(board.puzzle, state.row, state.col, state.dir);
        expect(landed?.id).not.toBe(entry.id);
      });
    }
  }
});
