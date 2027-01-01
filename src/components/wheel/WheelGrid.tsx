import type { CSSProperties } from 'react';
import type { WheelPuzzle } from '../../lib/wheel/generate';
import { cellKey, coveredCells } from '../../lib/wheel/rules';

interface WheelGridProps {
  puzzle: WheelPuzzle;
  found: readonly string[];
  revealed: readonly string[];
}

export function WheelGrid({ puzzle, found, revealed }: WheelGridProps) {
  const covered = coveredCells(puzzle, found);
  const revealedSet = new Set(revealed);
  return (
    <div
      className="wheel-grid"
      role="grid"
      aria-label="Target words"
      style={{
        gridTemplateColumns: `repeat(${puzzle.cols}, var(--wheel-cell))`,
        '--wheel-cols': puzzle.cols,
        '--wheel-rows': puzzle.rows,
      } as CSSProperties}
    >
      {puzzle.grid.map((row, r) =>
        row.map((letter, c) => {
          const key = cellKey(r, c);
          const filled = Boolean(letter);
          const shown = filled && (covered.has(key) || revealedSet.has(key));
          const hint = shown && revealedSet.has(key) && !covered.has(key);
          if (!filled) {
            return <div key={key} className="wheel-cell is-empty" aria-hidden="true" />;
          }
          return (
            <div
              key={key}
              role="gridcell"
              className={`wheel-cell${shown ? ' is-shown' : ''}${hint ? ' is-hint' : ''}`}
              aria-label={shown ? letter : 'Hidden letter'}
            >
              {shown ? letter : ''}
            </div>
          );
        }),
      )}
    </div>
  );
}
