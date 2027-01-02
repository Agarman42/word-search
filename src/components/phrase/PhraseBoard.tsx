import { useEffect, useRef } from 'react';
import type { PhraseLayout } from '../../lib/phrase/layout';

interface PhraseBoardProps {
  layout: PhraseLayout;
  category: string;
  revealed: ReadonlySet<string>;
  guess: string;
  revealAll: boolean;
  shake: boolean;
  reduceMotion: boolean;
}

function motionOff(reduceMotion: boolean): boolean {
  if (reduceMotion) return true;
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function PhraseBoard({
  layout,
  category,
  revealed,
  guess,
  revealAll,
  shake,
  reduceMotion,
}: PhraseBoardProps) {
  const previous = useRef<Set<string> | null>(null);
  const still = motionOff(reduceMotion);
  const fresh = new Set<string>();
  if (previous.current && !still) {
    for (const letter of revealed) {
      if (!previous.current.has(letter)) fresh.add(letter);
    }
  }

  useEffect(() => {
    previous.current = new Set(revealed);
  });

  let guessAt = 0;

  return (
    <div
      className={`pf-board${shake && !still ? ' is-shake' : ''}`}
      data-pf-board
      role="group"
      aria-label={`Phrase board. ${category}.`}
    >
      {layout.rows.map((row, rowIndex) => (
        <div className="pf-row" key={rowIndex}>
          {row.map((cell, colIndex) => {
            const key = `${rowIndex}-${colIndex}`;
            if (cell.type === 'blank') return <span key={key} className="pf-gap" aria-hidden="true" />;
            if (cell.type === 'mark') {
              return (
                <span key={key} className="pf-mark" aria-hidden="true">
                  {cell.mark}
                </span>
              );
            }
            const open = revealAll || revealed.has(cell.letter);
            let shown = '';
            let tentative = false;
            if (open) {
              shown = cell.letter;
            } else if (guessAt < guess.length) {
              shown = guess[guessAt] ?? '';
              guessAt += 1;
              tentative = Boolean(shown);
            }
            const flipping = open && fresh.has(cell.letter);
            return (
              <span
                key={key}
                className={`pf-tile${open ? ' is-open' : ''}${tentative ? ' is-guess' : ''}${flipping ? ' is-flip' : ''}`}
                data-pf-tile={open ? cell.letter : tentative ? 'guess' : 'blank'}
                aria-hidden="true"
              >
                <span className="pf-tile-letter">{shown}</span>
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}
