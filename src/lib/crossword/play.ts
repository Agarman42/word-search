import { entryAt, isBlack, orderedEntries, type BuiltPuzzle, type CellPos, type Direction } from './model';

export interface XwPlay {
  letters: string[];
  revealed: boolean[];
  marks: boolean[];
  row: number;
  col: number;
  dir: Direction;
  skipFilled: boolean;
  revealsUsed: number;
  elapsedMs: number;
  done: boolean;
}

export interface RevealResult {
  state: XwPlay;
  blocked: boolean;
}

export function cellIndex(size: number, row: number, col: number): number {
  return row * size + col;
}

export function isSolved(puzzle: BuiltPuzzle, state: XwPlay): boolean {
  for (let row = 0; row < puzzle.size; row++) {
    for (let col = 0; col < puzzle.size; col++) {
      if (isBlack(puzzle.grid[row][col])) continue;
      if (state.letters[cellIndex(puzzle.size, row, col)] !== puzzle.grid[row][col]) return false;
    }
  }
  return true;
}

function firstCell(puzzle: BuiltPuzzle): CellPos {
  const entry = orderedEntries(puzzle)[0];
  return { row: entry.row, col: entry.col };
}

export function blankPlay(puzzle: BuiltPuzzle, skipFilled = true): XwPlay {
  const count = puzzle.size * puzzle.size;
  const start = firstCell(puzzle);
  return {
    letters: Array(count).fill(''),
    revealed: Array(count).fill(false),
    marks: Array(count).fill(false),
    row: start.row,
    col: start.col,
    dir: 'across',
    skipFilled,
    revealsUsed: 0,
    elapsedMs: 0,
    done: false,
  };
}

function withDone(puzzle: BuiltPuzzle, state: XwPlay): XwPlay {
  if (state.done || !isSolved(puzzle, state)) return state;
  return { ...state, done: true, marks: state.marks.map(() => false) };
}

function openCell(puzzle: BuiltPuzzle, entryCells: CellPos[], letters: string[], revealed: boolean[], skipFilled: boolean): CellPos {
  if (!skipFilled) return entryCells[0];
  for (const cell of entryCells) {
    const index = cellIndex(puzzle.size, cell.row, cell.col);
    if (!letters[index] && !revealed[index]) return cell;
  }
  return entryCells[0];
}

function moveEntry(puzzle: BuiltPuzzle, state: XwPlay, delta: number): XwPlay {
  const list = orderedEntries(puzzle);
  const current = entryAt(puzzle, state.row, state.col, state.dir) ?? list[0];
  const index = Math.max(0, list.findIndex((entry) => entry.id === current.id));
  const next = list[(index + delta + list.length) % list.length];
  const cell = openCell(puzzle, next.cells, state.letters, state.revealed, state.skipFilled);
  return { ...state, dir: next.dir, row: cell.row, col: cell.col };
}

function stepInEntry(puzzle: BuiltPuzzle, state: XwPlay, from: CellPos, delta: number): XwPlay {
  const entry = entryAt(puzzle, from.row, from.col, state.dir);
  if (!entry) return state;
  const index = entry.cells.findIndex((cell) => cell.row === from.row && cell.col === from.col);
  let cursor = index + delta;
  while (cursor >= 0 && cursor < entry.cells.length) {
    const cell = entry.cells[cursor];
    const at = cellIndex(puzzle.size, cell.row, cell.col);
    const filled = state.letters[at] !== '' || state.revealed[at];
    if (!state.skipFilled || !filled) {
      return { ...state, row: cell.row, col: cell.col };
    }
    cursor += delta;
  }
  return moveEntry(puzzle, { ...state, row: from.row, col: from.col }, delta > 0 ? 1 : -1);
}

function advanceAfterOverwrite(puzzle: BuiltPuzzle, state: XwPlay, from: CellPos): XwPlay {
  const entry = entryAt(puzzle, from.row, from.col, state.dir);
  if (!entry) return state;
  const index = entry.cells.findIndex((cell) => cell.row === from.row && cell.col === from.col);
  if (index < 0) return state;
  const open = (cell: CellPos) => state.letters[cellIndex(puzzle.size, cell.row, cell.col)] === '';
  for (let cursor = index + 1; cursor < entry.cells.length; cursor += 1) {
    const cell = entry.cells[cursor];
    if (open(cell)) return { ...state, row: cell.row, col: cell.col };
  }
  for (let cursor = 0; cursor < index; cursor += 1) {
    const cell = entry.cells[cursor];
    if (open(cell)) return { ...state, row: cell.row, col: cell.col };
  }
  if (index + 1 < entry.cells.length) {
    const cell = entry.cells[index + 1];
    return { ...state, row: cell.row, col: cell.col };
  }
  return { ...state, row: from.row, col: from.col };
}

export function selectCell(puzzle: BuiltPuzzle, state: XwPlay, row: number, col: number): XwPlay {
  if (state.done || isBlack(puzzle.grid[row][col])) return state;
  if (state.row === row && state.col === col) {
    const other: Direction = state.dir === 'across' ? 'down' : 'across';
    if (!entryAt(puzzle, row, col, other)) return state;
    return { ...state, dir: other };
  }
  const dir = entryAt(puzzle, row, col, state.dir) ? state.dir : state.dir === 'across' ? 'down' : 'across';
  return { ...state, row, col, dir };
}

export function moveArrow(puzzle: BuiltPuzzle, state: XwPlay, arrow: 'left' | 'right' | 'up' | 'down'): XwPlay {
  if (state.done) return state;
  const dir: Direction = arrow === 'left' || arrow === 'right' ? 'across' : 'down';
  const dr = arrow === 'up' ? -1 : arrow === 'down' ? 1 : 0;
  const dc = arrow === 'left' ? -1 : arrow === 'right' ? 1 : 0;
  let row = state.row + dr;
  let col = state.col + dc;
  while (row >= 0 && col >= 0 && row < puzzle.size && col < puzzle.size && isBlack(puzzle.grid[row][col])) {
    row += dr;
    col += dc;
  }
  if (row < 0 || col < 0 || row >= puzzle.size || col >= puzzle.size) return { ...state, dir };
  return { ...state, row, col, dir };
}

export function moveClue(puzzle: BuiltPuzzle, state: XwPlay, delta: number): XwPlay {
  if (state.done) return state;
  return moveEntry(puzzle, state, delta);
}

export function typeLetter(puzzle: BuiltPuzzle, state: XwPlay, raw: string): XwPlay {
  if (state.done) return state;
  const letter = raw.toUpperCase();
  if (!/^[A-Z]$/.test(letter)) return state;
  let cursor = { row: state.row, col: state.col, dir: state.dir, letters: state.letters, revealed: state.revealed, skipFilled: state.skipFilled };
  let guard = 0;
  while (guard < puzzle.size * puzzle.size) {
    guard += 1;
    const index = cellIndex(puzzle.size, cursor.row, cursor.col);
    if (!cursor.revealed[index]) break;
    const stepped = stepInEntry(puzzle, { ...state, ...cursor }, cursor, 1);
    if (stepped.row === cursor.row && stepped.col === cursor.col && stepped.dir === cursor.dir) return state;
    cursor = stepped;
  }
  const index = cellIndex(puzzle.size, cursor.row, cursor.col);
  if (cursor.revealed[index]) return state;
  const overwriting = state.letters[index] !== '';
  const letters = state.letters.slice();
  const marks = state.marks.slice();
  letters[index] = letter;
  marks[index] = false;
  const typed: XwPlay = { ...state, letters, marks, row: cursor.row, col: cursor.col, dir: cursor.dir };
  const from = { row: cursor.row, col: cursor.col };
  const advanced = overwriting ? advanceAfterOverwrite(puzzle, typed, from) : stepInEntry(puzzle, typed, from, 1);
  return withDone(puzzle, advanced);
}

export function backspace(puzzle: BuiltPuzzle, state: XwPlay): XwPlay {
  if (state.done) return state;
  const index = cellIndex(puzzle.size, state.row, state.col);
  const letters = state.letters.slice();
  const marks = state.marks.slice();
  if (letters[index] && !state.revealed[index]) {
    letters[index] = '';
    marks[index] = false;
    return { ...state, letters, marks };
  }
  const entry = entryAt(puzzle, state.row, state.col, state.dir);
  if (!entry) return state;
  const at = entry.cells.findIndex((cell) => cell.row === state.row && cell.col === state.col);
  for (let i = at - 1; i >= 0; i--) {
    const cell = entry.cells[i];
    const prev = cellIndex(puzzle.size, cell.row, cell.col);
    if (state.revealed[prev]) continue;
    letters[prev] = '';
    marks[prev] = false;
    return { ...state, letters, marks, row: cell.row, col: cell.col };
  }
  return state;
}

export function checkGrid(puzzle: BuiltPuzzle, state: XwPlay): XwPlay {
  if (state.done) return state;
  const marks = state.marks.slice();
  for (let row = 0; row < puzzle.size; row++) {
    for (let col = 0; col < puzzle.size; col++) {
      const index = cellIndex(puzzle.size, row, col);
      if (isBlack(puzzle.grid[row][col]) || !state.letters[index]) {
        marks[index] = false;
        continue;
      }
      marks[index] = state.letters[index] !== puzzle.grid[row][col];
    }
  }
  return withDone(puzzle, { ...state, marks });
}

function canSpend(hasPlus: boolean, used: number, freeReveals: number): boolean {
  return hasPlus || used < freeReveals;
}

function writeCells(puzzle: BuiltPuzzle, state: XwPlay, cells: CellPos[], hasPlus: boolean, freeReveals: number): RevealResult {
  if (state.done) return { state, blocked: false };
  if (!canSpend(hasPlus, state.revealsUsed, freeReveals)) return { state, blocked: true };
  const letters = state.letters.slice();
  const revealed = state.revealed.slice();
  const marks = state.marks.slice();
  let changed = false;
  for (const cell of cells) {
    const index = cellIndex(puzzle.size, cell.row, cell.col);
    const solution = puzzle.grid[cell.row][cell.col];
    if (letters[index] === solution && revealed[index]) continue;
    if (letters[index] !== solution || !revealed[index]) changed = true;
    letters[index] = solution;
    revealed[index] = true;
    marks[index] = false;
  }
  const next: XwPlay = {
    ...state,
    letters,
    revealed,
    marks,
    revealsUsed: changed ? state.revealsUsed + 1 : state.revealsUsed,
  };
  return { state: withDone(puzzle, next), blocked: false };
}

export function revealLetter(puzzle: BuiltPuzzle, state: XwPlay, hasPlus: boolean, freeReveals: number): RevealResult {
  return writeCells(puzzle, state, [{ row: state.row, col: state.col }], hasPlus, freeReveals);
}

export function revealWord(puzzle: BuiltPuzzle, state: XwPlay, hasPlus: boolean, freeReveals: number): RevealResult {
  const entry = entryAt(puzzle, state.row, state.col, state.dir);
  if (!entry) return { state, blocked: false };
  return writeCells(puzzle, state, entry.cells, hasPlus, freeReveals);
}

export function revealPuzzle(puzzle: BuiltPuzzle, state: XwPlay, hasPlus: boolean, freeReveals: number): RevealResult {
  const cells: CellPos[] = [];
  for (let row = 0; row < puzzle.size; row++) {
    for (let col = 0; col < puzzle.size; col++) {
      if (!isBlack(puzzle.grid[row][col])) cells.push({ row, col });
    }
  }
  return writeCells(puzzle, state, cells, hasPlus, freeReveals);
}

export function setSkipFilled(state: XwPlay, skipFilled: boolean): XwPlay {
  return { ...state, skipFilled };
}
