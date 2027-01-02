import type { CSSProperties } from 'react';
import type { BuiltPuzzle } from '../../lib/crossword/model';
import { entryAt, isBlack } from '../../lib/crossword/model';
import { cellIndex, type XwPlay } from '../../lib/crossword/play';

interface CrosswordGridProps {
  puzzle: BuiltPuzzle;
  play: XwPlay;
  onSelect: (row: number, col: number) => void;
}

export function CrosswordGrid({ puzzle, play, onSelect }: CrosswordGridProps) {
  const active = entryAt(puzzle, play.row, play.col, play.dir);
  const activeKeys = new Set(active?.cells.map((cell) => `${cell.row},${cell.col}`) ?? []);
  const numbers = new Map<string, number>();
  for (const entry of puzzle.entries) {
    const key = `${entry.row},${entry.col}`;
    if (!numbers.has(key)) numbers.set(key, entry.number);
  }

  return (
    <div className="xw-board">
      <div
        className="xw-grid"
        role="grid"
        aria-label={`${puzzle.size} by ${puzzle.size} crossword`}
        aria-rowcount={puzzle.size}
        aria-colcount={puzzle.size}
        style={{ '--n': puzzle.size } as CSSProperties}
      >
        {puzzle.grid.map((row, rowIndex) => (
          <div className="xw-row" role="row" key={rowIndex} aria-rowindex={rowIndex + 1}>
            {row.map((cell, colIndex) => {
              const black = isBlack(cell);
              const index = cellIndex(puzzle.size, rowIndex, colIndex);
              const selected = play.row === rowIndex && play.col === colIndex;
              const number = numbers.get(`${rowIndex},${colIndex}`);
              const letter = play.letters[index] ?? '';
              const marked = play.marks[index];
              const revealed = play.revealed[index];
              const inWord = activeKeys.has(`${rowIndex},${colIndex}`);
              return (
                <div
                  key={`${rowIndex}-${colIndex}`}
                  role="gridcell"
                  aria-rowindex={rowIndex + 1}
                  aria-colindex={colIndex + 1}
                  aria-selected={black ? undefined : selected}
                  aria-disabled={black || undefined}
                  aria-invalid={marked || undefined}
                  aria-label={
                    black
                      ? 'Black square'
                      : `${number ? `${number}. ` : ''}${letter || 'blank'}${selected ? `, ${play.dir}` : ''}`
                  }
                  tabIndex={selected ? 0 : -1}
                  className={[
                    'xw-cell',
                    black && 'is-black',
                    selected && 'is-selected',
                    inWord && !black && 'is-word',
                    marked && 'is-check',
                    revealed && 'is-revealed',
                  ].filter(Boolean).join(' ')}
                  data-xw-cell={black ? undefined : `${rowIndex},${colIndex}`}
                  onClick={() => {
                    if (!black) onSelect(rowIndex, colIndex);
                  }}
                >
                  {number ? <span className="xw-num">{number}</span> : null}
                  {!black && <span className="xw-letter">{letter}</span>}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
