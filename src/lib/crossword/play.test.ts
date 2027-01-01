import { describe, expect, it } from 'vitest';
import { orderedEntries } from './model';
import {
  backspace,
  blankPlay,
  checkGrid,
  moveArrow,
  moveClue,
  revealLetter,
  revealPuzzle,
  revealWord,
  selectCell,
  setSkipFilled,
  typeLetter,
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
