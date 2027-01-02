import { clueSignalsAbbreviation, isAbbreviationAnswer, isBannedWord } from './banned';
import { clueContainsAnswer, isCuratedWord } from './lexicon';
import { buildPuzzle, isBlack, type BuiltPuzzle } from './model';

export function isSymmetric(grid: string[][]): boolean {
  const size = grid.length;
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const black = isBlack(grid[row][col]);
      const opposite = isBlack(grid[size - 1 - row]?.[size - 1 - col] ?? '');
      if (black !== opposite) return false;
    }
  }
  return true;
}

export function isConnected(grid: string[][]): boolean {
  const size = grid.length;
  let start: [number, number] | null = null;
  let whites = 0;
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (isBlack(grid[row][col])) continue;
      whites += 1;
      if (!start) start = [row, col];
    }
  }
  if (!start) return false;
  const seen = new Set<string>();
  const stack: Array<[number, number]> = [start];
  while (stack.length) {
    const next = stack.pop();
    if (!next) break;
    const [row, col] = next;
    const key = `${row},${col}`;
    if (row < 0 || col < 0 || row >= size || col >= size || isBlack(grid[row][col]) || seen.has(key)) continue;
    seen.add(key);
    stack.push([row + 1, col], [row - 1, col], [row, col + 1], [row, col - 1]);
  }
  return seen.size === whites;
}

export function validatePuzzle(puzzle: BuiltPuzzle): string[] {
  const errors: string[] = [];
  const size = puzzle.size;
  if (size !== 4 && size !== 5 && size !== 7) errors.push(`${puzzle.id}: size ${size}`);
  if (puzzle.grid.length !== size) errors.push(`${puzzle.id}: row count`);

  for (const row of puzzle.grid) {
    if (row.length !== size) errors.push(`${puzzle.id}: ragged row`);
    for (const cell of row) {
      if (cell !== '#' && !/^[A-Z]$/.test(cell)) errors.push(`${puzzle.id}: bad cell ${cell}`);
    }
  }

  const answers = new Set<string>();
  const clueTexts = new Set<string>();
  const across = new Set<string>();
  const down = new Set<string>();

  for (const entry of puzzle.entries) {
    if (entry.answer.length < 3) errors.push(`${puzzle.id}: short ${entry.answer}`);
    if (answers.has(entry.answer)) errors.push(`${puzzle.id}: duplicate ${entry.answer}`);
    answers.add(entry.answer);
    if (!isCuratedWord(entry.answer)) errors.push(`${puzzle.id}: uncurated ${entry.answer}`);
    if (isBannedWord(entry.answer)) errors.push(`${puzzle.id}: banned ${entry.answer}`);
    if (isAbbreviationAnswer(entry.answer) && !clueSignalsAbbreviation(entry.clue)) {
      errors.push(`${puzzle.id}: abbreviation ${entry.answer}`);
    }
    if (!entry.clue.trim()) errors.push(`${puzzle.id}: missing clue ${entry.answer}`);
    if (clueContainsAnswer(entry.answer, entry.clue)) errors.push(`${puzzle.id}: answer in clue ${entry.answer}`);
    const clueKey = entry.clue.trim().toLowerCase();
    if (clueTexts.has(clueKey)) errors.push(`${puzzle.id}: duplicate clue ${entry.clue}`);
    clueTexts.add(clueKey);
    const spelled = entry.cells.map((cell) => puzzle.grid[cell.row][cell.col]).join('');
    if (spelled !== entry.answer) errors.push(`${puzzle.id}: mismatch ${entry.id}`);
    for (const cell of entry.cells) {
      const key = `${cell.row},${cell.col}`;
      if (entry.dir === 'across') across.add(key);
      else down.add(key);
    }
  }

  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (isBlack(puzzle.grid[row][col])) continue;
      const key = `${row},${col}`;
      if (!across.has(key) || !down.has(key)) errors.push(`${puzzle.id}: unchecked ${key}`);
    }
  }

  const rebuilt = buildPuzzle({ id: puzzle.id, grid: puzzle.grid.map((row) => row.join('')) });
  const signature = (entries: BuiltPuzzle['entries']) =>
    entries
      .map((entry) => `${entry.id}:${entry.number}:${entry.answer}`)
      .sort()
      .join('|');
  if (signature(puzzle.entries) !== signature(rebuilt.entries)) errors.push(`${puzzle.id}: numbering`);

  if (!isSymmetric(puzzle.grid)) errors.push(`${puzzle.id}: symmetry`);
  if (!isConnected(puzzle.grid)) errors.push(`${puzzle.id}: disconnected`);
  if (size === 7) {
    let blacks = 0;
    for (const row of puzzle.grid) for (const cell of row) if (isBlack(cell)) blacks += 1;
    if (blacks < 8 || blacks > 12) errors.push(`${puzzle.id}: blacks ${blacks}`);
  }

  return errors;
}
