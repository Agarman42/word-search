import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { BoardCell, PhraseLayout } from '../../lib/phrase/layout';

interface PhraseBoardProps {
  layout: PhraseLayout;
  category: string;
  revealed: ReadonlySet<string>;
  guess: string;
  revealAll: boolean;
  shake: boolean;
  reduceMotion: boolean;
}

function visibleRows(rows: BoardCell[][]): BoardCell[][] {
  return rows
    .map((row) => {
      let start = 0;
      let end = row.length;
      while (start < end && row[start]?.type === 'blank') start += 1;
      while (end > start && row[end - 1]?.type === 'blank') end -= 1;
      return row.slice(start, end);
    })
    .filter((row) => row.some((cell) => cell.type !== 'blank'));
}

function tileBox(width: number, height: number, cols: number, rows: number): { w: number; h: number } {
  if (width < 40 || height < 40) return { w: 32, h: 36 };
  const wide = Math.floor((width - 4 * Math.max(0, cols - 1)) / Math.max(1, cols));
  const tall = Math.floor((height - 6 * Math.max(0, rows - 1)) / Math.max(1, rows));
  let tileW = Math.min(76, Math.max(0, wide));
  let tileH = Math.min(84, Math.max(0, tall));
  if (tileW < 8 || tileH < 8) return { w: 32, h: 36 };
  if (tileH > tileW * 1.45) tileH = Math.round(tileW * 1.45);
  if (tileW > tileH) tileW = tileH;
  return { w: tileW, h: tileH };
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
  const rows = visibleRows(layout.rows);
  const cols = Math.max(1, ...rows.map((row) => row.length));
  const boardRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 32, h: 36 });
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

  useLayoutEffect(() => {
    const node = boardRef.current;
    if (!node) return;
    const measure = () => {
      const next = tileBox(node.clientWidth, node.clientHeight, cols, rows.length);
      setBox((prev) => (prev.w === next.w && prev.h === next.h ? prev : next));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [cols, rows.length]);

  let guessAt = 0;

  return (
    <div
      ref={boardRef}
      className={`pf-board${shake && !still ? ' is-shake' : ''}`}
      data-pf-board
      data-pf-cols={cols}
      data-pf-rows={rows.length}
      style={{ '--pf-tile': `${box.h}px` } as CSSProperties}
      role="group"
      aria-label={`Phrase board. ${category}.`}
    >
      {rows.map((row, rowIndex) => (
        <div className="pf-row" key={rowIndex}>
          {row.map((cell, colIndex) => {
            const key = `${rowIndex}-${colIndex}`;
            const cellStyle = { width: box.w, height: box.h };
            if (cell.type === 'blank') return <span key={key} className="pf-gap" style={cellStyle} aria-hidden="true" />;
            if (cell.type === 'mark') {
              return (
                <span key={key} className="pf-mark" style={cellStyle} aria-hidden="true">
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
                style={cellStyle}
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
