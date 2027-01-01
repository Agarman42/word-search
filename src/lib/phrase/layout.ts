import { BOARD_COLS, BOARD_ROWS } from './model';

export type MarkChar = "'" | '-';

export interface LetterCell {
  type: 'letter';
  letter: string;
}

export interface MarkCell {
  type: 'mark';
  mark: MarkChar;
}

export interface BlankCell {
  type: 'blank';
}

export type BoardCell = LetterCell | MarkCell | BlankCell;

export interface PhraseLayout {
  rows: BoardCell[][];
  letterCount: number;
}

function tokenCells(word: string): BoardCell[] | null {
  const cells: BoardCell[] = [];
  for (const ch of word) {
    if (ch === "'" || ch === '-') cells.push({ type: 'mark', mark: ch });
    else if (/[A-Z]/.test(ch)) cells.push({ type: 'letter', letter: ch });
    else return null;
  }
  if (cells.length === 0 || cells.length > BOARD_COLS) return null;
  if (cells[0]?.type === 'mark' || cells[cells.length - 1]?.type === 'mark') return null;
  return cells;
}

function blankRow(): BoardCell[] {
  return Array.from({ length: BOARD_COLS }, () => ({ type: 'blank' }));
}

/** Words stay whole. Rows and the block are centered on a 14 by 4 board. */
export function layoutPhrase(answer: string): PhraseLayout | null {
  const words = answer.split(' ');
  if (words.length < 2 || words.some((word) => word.length === 0)) return null;
  const tokens: BoardCell[][] = [];
  for (const word of words) {
    const cells = tokenCells(word);
    if (!cells) return null;
    tokens.push(cells);
  }

  const lines: BoardCell[][] = [];
  let line: BoardCell[] = [];
  for (const token of tokens) {
    const gap = line.length === 0 ? 0 : 1;
    if (line.length + gap + token.length > BOARD_COLS) {
      if (line.length === 0) return null;
      lines.push(line);
      line = [...token];
    } else {
      if (gap) line.push({ type: 'blank' });
      line.push(...token);
    }
  }
  if (line.length) lines.push(line);
  if (lines.length === 0 || lines.length > BOARD_ROWS) return null;

  const padded = lines.map((row) => {
    const pad = BOARD_COLS - row.length;
    const left = Math.floor(pad / 2);
    const cells: BoardCell[] = Array.from({ length: left }, () => ({ type: 'blank' as const }));
    cells.push(...row);
    while (cells.length < BOARD_COLS) cells.push({ type: 'blank' });
    return cells;
  });

  const top = Math.floor((BOARD_ROWS - padded.length) / 2);
  const rows: BoardCell[][] = [];
  for (let i = 0; i < top; i += 1) rows.push(blankRow());
  rows.push(...padded);
  while (rows.length < BOARD_ROWS) rows.push(blankRow());

  let letterCount = 0;
  for (const row of rows) {
    for (const cell of row) if (cell.type === 'letter') letterCount += 1;
  }
  return { rows, letterCount };
}

export function answerLetters(answer: string): string[] {
  return answer.replace(/[^A-Z]/g, '').split('');
}
