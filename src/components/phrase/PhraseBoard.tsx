import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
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

function wordsFrom(rows: BoardCell[][]): BoardCell[][] {
  const words: BoardCell[][] = [];
  let word: BoardCell[] = [];
  const flush = () => {
    if (word.length === 0) return;
    words.push(word);
    word = [];
  };
  for (const row of rows) {
    for (const cell of row) {
      if (cell.type === 'blank') flush();
      else word.push(cell);
    }
    flush();
  }
  return words;
}

/** Pack whole words so a phone width gets fewer, larger tiles. */
function packWords(words: BoardCell[][], maxCols: number): BoardCell[][] {
  const lines: BoardCell[][] = [];
  let line: BoardCell[] = [];
  for (const token of words) {
    const gap = line.length === 0 ? 0 : 1;
    if (line.length > 0 && line.length + gap + token.length > maxCols) {
      lines.push(line);
      line = [...token];
    } else {
      if (gap) line.push({ type: 'blank' });
      line.push(...token);
    }
  }
  if (line.length) lines.push(line);
  return lines.length ? lines : [[]];
}

function columnsFor(width: number, words: BoardCell[][]): number {
  const longest = Math.max(1, ...words.map((word) => word.length));
  const fit = width >= 700 ? 14 : Math.max(longest, Math.min(14, Math.floor((width + 4) / 48)));
  let cols = Math.max(longest, Math.min(14, fit));
  while (cols < 14 && packWords(words, cols).length > 4) cols += 1;
  while (cols > longest) {
    const wide = Math.floor((width - 4 * Math.max(0, cols - 1)) / cols);
    if (wide >= 44) break;
    if (packWords(words, cols - 1).length > 4) break;
    cols -= 1;
  }
  return cols;
}

function tileBox(width: number, cols: number, rows: number, room: number, narrow: boolean): { w: number; h: number } {
  if (width < 40 || cols < 1) return { w: 32, h: 36 };
  const wide = Math.floor((width - 4 * Math.max(0, cols - 1)) / cols);
  const cap = narrow ? 68 : 56;
  let tileW = Math.min(cap, Math.max(0, wide));
  let tileH = Math.min(cap, Math.round(tileW * 1.16));
  if (narrow && room > 0) {
    const tall = Math.floor((room - 6 * Math.max(0, rows - 1)) / Math.max(1, rows));
    if (tall < tileH) tileH = Math.max(22, tall);
    if (tileW > tileH) tileW = tileH;
  }
  if (tileW < 16 || tileH < 16) return { w: 28, h: 32 };
  return { w: tileW, h: tileH };
}

function tileRoom(node: HTMLElement): number {
  const stage = node.closest('.pf-stage');
  if (!(stage instanceof HTMLElement)) return 10_000;
  const style = getComputedStyle(stage);
  const gap = Number.parseFloat(style.rowGap || style.gap) || 0;
  let others = 0;
  let count = 0;
  for (const child of Array.from(stage.children)) {
    if (!(child instanceof HTMLElement) || child === node) continue;
    if (getComputedStyle(child).display === 'none' || child.getClientRects().length === 0) continue;
    others += child.offsetHeight;
    count += 1;
  }
  return Math.max(72, stage.clientHeight - others - gap * count);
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
  const words = useMemo(() => wordsFrom(layout.rows), [layout]);
  const [rows, setRows] = useState<BoardCell[][]>(() => packWords(words, 14));
  const cols = Math.max(1, ...rows.map((row) => row.length));
  const boardRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 32, h: 36 });
  const previous = useRef<Set<string> | null>(null);
  const wasReveal = useRef(revealAll);
  const [celebrate, setCelebrate] = useState(false);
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

  useEffect(() => {
    const justSolved = revealAll && !wasReveal.current;
    wasReveal.current = revealAll;
    if (!justSolved || motionOff(reduceMotion)) return;
    setCelebrate(true);
    const id = window.setTimeout(() => setCelebrate(false), 700);
    return () => window.clearTimeout(id);
  }, [revealAll, reduceMotion]);

  useLayoutEffect(() => {
    const node = boardRef.current;
    if (!node) return;
    const measure = () => {
      const width = node.clientWidth;
      const narrow = window.innerWidth < 900;
      const packed = packWords(words, columnsFor(width, words));
      const nextCols = Math.max(1, ...packed.map((row) => row.length));
      const next = tileBox(width, nextCols, packed.length, narrow ? tileRoom(node) : 10_000, narrow);
      const signature = packed.map((row) => row.map((cell) => (cell.type === 'letter' ? cell.letter : cell.type === 'mark' ? cell.mark : ' ')).join('')).join('/');
      setRows((prev) => {
        const prevSignature = prev.map((row) => row.map((cell) => (cell.type === 'letter' ? cell.letter : cell.type === 'mark' ? cell.mark : ' ')).join('')).join('/');
        return prevSignature === signature ? prev : packed;
      });
      setBox((prev) => (prev.w === next.w && prev.h === next.h ? prev : next));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    const stage = node.closest('.pf-stage');
    if (stage) observer.observe(stage);
    return () => observer.disconnect();
  }, [words]);

  let guessAt = 0;

  return (
    <div
      ref={boardRef}
      className={`pf-board${shake && !still ? ' is-shake' : ''}${celebrate ? ' is-solved' : ''}`}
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
                style={flipping ? { ...cellStyle, animationDelay: `${(rowIndex * 8 + colIndex) * 22}ms` } : cellStyle}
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
