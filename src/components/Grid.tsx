import { useCallback, useEffect, useRef, useState } from 'react';
import type { CategoryId, Cell, PlacedWord, Settings } from '../types';
import {
  cellKey,
  directionFromPath,
  findMatchingWord,
  pointerDistanceCells,
  shouldCommitDirectionLock,
  snapLineFromPointer,
  getRevealCells,
} from '../lib/gameLogic';
import { flushPendingFind } from '../lib/pendingFind';
import { cellAriaLabel, lineBetween, moveCursor } from '../lib/keyboardGrid';
import { getCategoryFoundColor } from '../lib/categoryThemes';
import {
  cellCenterPercent,
  polylinePoints,
  previewAnchorPercent,
  ribbonWidthPercent,
  selectionLetters,
} from '../lib/selectionStroke';
import {
  playFoundSound,
  playNotWordSound,
  playRevealTick,
  triggerHaptic,
  triggerHapticByLength,
  type SoundSettings,
} from '../lib/feedback';

interface GridProps {
  grid: string[][];
  placedWords: PlacedWord[];
  foundWords: Map<string, string>;
  foundPatterns: Map<string, number>;
  settings: Settings;
  category: CategoryId;
  hintCell?: Cell | null;
  pulseCells?: Cell[];
  onWordFound: (word: PlacedWord) => void;
  onWrongAttempt: () => void;
  onRevealComplete?: (word: PlacedWord) => void;
}

interface RevealAnim {
  cells: Cell[];
  step: number;
  color: string;
}

function soundFromSettings(settings: Settings): SoundSettings {
  return { sound: settings.sound, soundPack: settings.soundPack };
}

function Ribbon({
  cells,
  gridSize,
  color,
  width,
  className,
  opacity = 0.9,
}: {
  cells: Cell[];
  gridSize: number;
  color: string;
  width: number;
  className?: string;
  opacity?: number;
}) {
  if (cells.length === 0) return null;
  const start = cellCenterPercent(cells[0], gridSize);
  if (cells.length === 1) {
    return (
      <circle
        className={className}
        cx={start.x}
        cy={start.y}
        r={width / 2}
        fill={color}
        opacity={opacity}
      />
    );
  }
  return (
    <polyline
      className={className}
      points={polylinePoints(cells, gridSize)}
      fill="none"
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={opacity}
    />
  );
}

export function Grid({
  grid,
  placedWords,
  foundWords,
  foundPatterns,
  settings,
  category,
  hintCell,
  pulseCells = [],
  onWordFound,
  onWrongAttempt,
  onRevealComplete,
}: GridProps) {
  const gridSize = grid.length;
  const gridRef = useRef<HTMLDivElement>(null);
  const [selecting, setSelecting] = useState(false);
  const [currentCells, setCurrentCells] = useState<Cell[]>([]);
  const [revealAnim, setRevealAnim] = useState<RevealAnim | null>(null);
  const [shaking, setShaking] = useState(false);
  const [wrongFlash, setWrongFlash] = useState<Cell[]>([]);
  const [popWord, setPopWord] = useState<string | null>(null);
  const [commitTrail, setCommitTrail] = useState<{ word: string; cells: Cell[]; color: string } | null>(
    null,
  );
  const pointerIdRef = useRef<number | null>(null);
  const startCellRef = useRef<Cell | null>(null);
  const lockedDirRef = useRef<{ dr: number; dc: number } | null>(null);
  const currentCellsRef = useRef<Cell[]>([]);
  const [cursor, setCursor] = useState<Cell>({ row: 0, col: 0 });
  const [keyboardAnchor, setKeyboardAnchor] = useState<Cell | null>(null);
  const [gridFocused, setGridFocused] = useState(false);
  const revealTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const pendingFindRef = useRef<PlacedWord | null>(null);
  const onWordFoundRef = useRef(onWordFound);
  const onRevealCompleteRef = useRef(onRevealComplete);
  onWordFoundRef.current = onWordFound;
  onRevealCompleteRef.current = onRevealComplete;
  const sound = soundFromSettings(settings);
  const ribbonWidth = ribbonWidthPercent(gridSize);

  const clearRevealTimers = () => {
    revealTimersRef.current.forEach((t) => {
      clearTimeout(t as ReturnType<typeof setTimeout>);
      clearInterval(t as ReturnType<typeof setInterval>);
    });
    revealTimersRef.current = [];
  };

  const commitPendingFind = () => {
    const pending = pendingFindRef.current;
    if (!pending) return;
    pendingFindRef.current = null;
    clearRevealTimers();
    setRevealAnim(null);
    setCommitTrail(null);
    setPopWord(null);
    flushPendingFind(pending, {
      onWordFound: (word) => onWordFoundRef.current(word),
      onRevealComplete: (word) => onRevealCompleteRef.current?.(word),
    });
  };

  useEffect(() => {
    const onLeave = () => commitPendingFind();
    window.addEventListener('pagehide', onLeave);
    return () => {
      window.removeEventListener('pagehide', onLeave);
      commitPendingFind();
      clearRevealTimers();
    };
    // Mount and unmount only. Latest callbacks live in refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getCellFromPoint = useCallback(
    (clientX: number, clientY: number): Cell | null => {
      const el = gridRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      if (x < 0 || y < 0 || x > rect.width || y > rect.height) return null;
      const col = Math.min(gridSize - 1, Math.max(0, Math.floor((x / rect.width) * gridSize)));
      const row = Math.min(gridSize - 1, Math.max(0, Math.floor((y / rect.height) * gridSize)));
      return { row, col };
    },
    [gridSize],
  );

  const runRevealAnimation = useCallback(
    (word: PlacedWord, selectedCells: Cell[], onDone: () => void) => {
      if (settings.reduceMotion) {
        onDone();
        return;
      }

      const cells = getRevealCells(word, selectedCells);
      const color = getCategoryFoundColor(category, foundWords.size);
      const tickMs = 42;

      const tick = (step: number) => {
        setRevealAnim({ cells, step, color });
        playRevealTick(sound, step);
      };

      tick(0);
      setPopWord(word.word);
      const popTimer = setTimeout(() => setPopWord(null), 520);
      revealTimersRef.current.push(popTimer);

      let step = 1;
      const interval = setInterval(() => {
        if (step < cells.length) {
          tick(step);
          step++;
        } else {
          clearInterval(interval);
          const doneTimer = setTimeout(() => {
            setRevealAnim(null);
            onDone();
          }, 80);
          revealTimersRef.current.push(doneTimer);
        }
      }, tickMs);
      revealTimersRef.current.push(interval);
    },
    [settings.reduceMotion, sound, category, foundWords.size],
  );

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    commitPendingFind();
    const cell = getCellFromPoint(e.clientX, e.clientY);
    if (!cell) return;
    e.preventDefault();
    gridRef.current?.setPointerCapture(e.pointerId);
    pointerIdRef.current = e.pointerId;
    startCellRef.current = cell;
    lockedDirRef.current = null;
    currentCellsRef.current = [cell];
    setCursor(cell);
    setKeyboardAnchor(null);
    setSelecting(true);
    setCurrentCells([cell]);
    triggerHaptic(settings.haptics, 'light');
  };

  const pathFromPointer = (clientX: number, clientY: number): Cell[] | null => {
    const el = gridRef.current;
    const start = startCellRef.current;
    if (!el || !start) return null;
    const rect = el.getBoundingClientRect();
    return snapLineFromPointer(
      start,
      clientX - rect.left,
      clientY - rect.top,
      rect.width,
      rect.height,
      gridSize,
      lockedDirRef.current,
    );
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!selecting || !startCellRef.current || pointerIdRef.current !== e.pointerId) return;
    const path = pathFromPointer(e.clientX, e.clientY);
    if (!path) return;
    if (path.length !== currentCellsRef.current.length) {
      triggerHaptic(settings.haptics, 'light');
    }
    const dir = directionFromPath(path);
    const distance = pointerDistanceCells(
      startCellRef.current,
      e.clientX - (gridRef.current?.getBoundingClientRect().left ?? 0),
      e.clientY - (gridRef.current?.getBoundingClientRect().top ?? 0),
      gridRef.current?.getBoundingClientRect().width ?? 1,
      gridRef.current?.getBoundingClientRect().height ?? 1,
      gridSize,
    );
    if (dir && !lockedDirRef.current && shouldCommitDirectionLock(path.length, distance)) {
      lockedDirRef.current = dir;
    } else if (
      dir &&
      lockedDirRef.current &&
      (dir.dr !== lockedDirRef.current.dr || dir.dc !== lockedDirRef.current.dc)
    ) {
      lockedDirRef.current = dir;
    }
    currentCellsRef.current = path;
    setCurrentCells(path);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!selecting || pointerIdRef.current !== e.pointerId) return;
    gridRef.current?.releasePointerCapture(e.pointerId);
    pointerIdRef.current = null;
    setSelecting(false);

    commitSelection([...currentCellsRef.current]);

    startCellRef.current = null;
    lockedDirRef.current = null;
    currentCellsRef.current = [];
    setCurrentCells([]);
  };

  const commitSelection = (matchedCells: Cell[]) => {
    const foundSet = new Set(foundWords.keys());
    if (pendingFindRef.current) foundSet.add(pendingFindRef.current.word);
    const match = findMatchingWord(grid, matchedCells, placedWords, foundSet);

    if (match) {
      const color = getCategoryFoundColor(category, foundWords.size);
      const cells = getRevealCells(match, matchedCells);
      setCommitTrail({ word: match.word, cells, color });
      playFoundSound(sound, foundWords.size, match.word.length);
      triggerHapticByLength(settings.haptics, match.word.length);
      pendingFindRef.current = match;
      runRevealAnimation(match, matchedCells, () => {
        if (pendingFindRef.current?.word !== match.word) return;
        pendingFindRef.current = null;
        triggerHaptic(settings.haptics, 'success');
        onWordFoundRef.current(match);
        onRevealCompleteRef.current?.(match);
        setCommitTrail(null);
      });
    } else if (matchedCells.length >= 2) {
      playNotWordSound(sound);
      triggerHaptic(settings.haptics, 'light');
      setShaking(true);
      setWrongFlash([...matchedCells]);
      const t1 = setTimeout(() => setShaking(false), 280);
      const t2 = setTimeout(() => setWrongFlash([]), 340);
      revealTimersRef.current.push(t1, t2);
      onWrongAttempt();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    commitPendingFind();
    const key = e.key;
    if (key.startsWith('Arrow')) {
      e.preventDefault();
      const next = moveCursor(cursor, key, gridSize);
      setCursor(next);
      if (keyboardAnchor) {
        const line = lineBetween(keyboardAnchor, next, gridSize);
        if (line) {
          setSelecting(true);
          setCurrentCells(line);
          currentCellsRef.current = line;
        }
      }
      return;
    }
    if (key === 'Enter' || key === ' ') {
      e.preventDefault();
      if (!keyboardAnchor) {
        setKeyboardAnchor(cursor);
        setSelecting(true);
        setCurrentCells([cursor]);
        currentCellsRef.current = [cursor];
        startCellRef.current = cursor;
        triggerHaptic(settings.haptics, 'light');
        return;
      }
      const line = lineBetween(keyboardAnchor, cursor, gridSize) ?? currentCellsRef.current;
      setSelecting(false);
      setKeyboardAnchor(null);
      commitSelection(line);
      setCurrentCells([]);
      currentCellsRef.current = [];
      startCellRef.current = null;
      return;
    }
    if (key === 'Escape') {
      e.preventDefault();
      setKeyboardAnchor(null);
      setSelecting(false);
      setCurrentCells([]);
      currentCellsRef.current = [];
    }
  };

  const selectedSet = new Set(currentCells.map(cellKey));
  const hintKey = hintCell ? cellKey(hintCell) : null;
  const pulseSet = new Set(pulseCells.map(cellKey));
  const liveWord = selecting && currentCells.length >= 2 ? selectionLetters(grid, currentCells) : '';
  const previewAnchor =
    liveWord.length > 0 ? previewAnchorPercent(currentCells, gridSize) : null;

  const revealedKeys = new Set<string>();
  if (revealAnim) {
    for (let i = 0; i <= revealAnim.step; i++) {
      revealedKeys.add(cellKey(revealAnim.cells[i]));
    }
  }

  const foundCellMeta = new Map<string, { color: string; pattern: number; count: number }>();
  for (const [word, color] of foundWords) {
    const placed = placedWords.find((p) => p.word === word);
    const pattern = foundPatterns.get(word) ?? 0;
    if (placed) {
      for (const c of placed.cells) {
        const key = cellKey(c);
        const prev = foundCellMeta.get(key);
        foundCellMeta.set(key, {
          color: prev ? prev.color : color,
          pattern,
          count: (prev?.count ?? 0) + 1,
        });
      }
    }
  }

  const trailCells =
    selecting && currentCells.length >= 1
      ? currentCells
      : wrongFlash.length >= 1
        ? wrongFlash
        : [];
  const isWrongTrail = wrongFlash.length >= 2;
  const revealCells = revealAnim ? revealAnim.cells.slice(0, revealAnim.step + 1) : [];
  const popPlaced = popWord ? placedWords.find((p) => p.word === popWord) : null;

  return (
    <div className={`grid-container cat-bg-${category}`}>
      <div className={`grid-frame ${shaking ? 'shake' : ''}`}>
        <div className="grid-board-wrap">
          <svg className="found-words-overlay" viewBox="0 0 100 100" preserveAspectRatio="none">
            {Array.from(foundWords.entries()).map(([word, color]) => {
              const placed = placedWords.find((p) => p.word === word);
              if (!placed) return null;
              return (
                <Ribbon
                  key={word}
                  cells={placed.cells}
                  gridSize={gridSize}
                  color={color}
                  width={ribbonWidth}
                  className={popWord === word ? 'found-line-pop' : ''}
                  opacity={0.82}
                />
              );
            })}
            {commitTrail && !foundWords.has(commitTrail.word) && (
              <Ribbon
                key={commitTrail.word}
                cells={commitTrail.cells}
                gridSize={gridSize}
                color={commitTrail.color}
                width={ribbonWidth}
                className="found-line-pop"
                opacity={0.9}
              />
            )}
            {revealAnim && !commitTrail && (
              <Ribbon
                cells={revealCells}
                gridSize={gridSize}
                color={revealAnim.color}
                width={ribbonWidth}
                className="reveal-line-trail"
                opacity={0.82}
              />
            )}
          </svg>

          {trailCells.length >= 1 && !commitTrail && (
            <svg
              className={`selection-trail ${isWrongTrail ? 'wrong' : ''}`}
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
            >
              <Ribbon
                cells={trailCells}
                gridSize={gridSize}
                color={isWrongTrail ? 'var(--text-muted)' : '#7c3aed'}
                width={ribbonWidth}
                opacity={isWrongTrail ? 0.55 : 0.92}
              />
            </svg>
          )}

          {!settings.reduceMotion && popPlaced && (
            <div className="found-sparkles" aria-hidden="true">
              {popPlaced.cells.map((c, i) => {
                const p = cellCenterPercent(c, gridSize);
                return (
                  <span
                    key={`${popPlaced.word}-${i}`}
                    className="found-spark"
                    style={{ left: `${p.x}%`, top: `${p.y}%`, animationDelay: `${i * 28}ms` }}
                  />
                );
              })}
            </div>
          )}

          {liveWord && previewAnchor && (
            <div
              className="selection-preview"
              aria-live="polite"
              style={{ left: `${previewAnchor.x}%`, top: `${previewAnchor.y}%` }}
            >
              {liveWord}
            </div>
          )}

          <div
            ref={gridRef}
            className={`grid-board ${gridFocused ? 'is-focused' : ''}`}
            role="grid"
            tabIndex={0}
            aria-label="Word search grid. Arrow keys move. Enter starts and finishes a word. Escape cancels."
            aria-rowcount={gridSize}
            aria-colcount={gridSize}
            style={{
              gridTemplateColumns: `repeat(${gridSize}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${gridSize}, minmax(0, 1fr))`,
              '--font-scale': settings.fontScale,
              touchAction: 'none',
              userSelect: 'none',
            } as React.CSSProperties}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onKeyDown={handleKeyDown}
            onFocus={() => setGridFocused(true)}
            onBlur={() => setGridFocused(false)}
          >
            {grid.map((row, r) =>
              row.map((letter, c) => {
                const key = cellKey({ row: r, col: c });
                const isSelected = selectedSet.has(key);
                const meta = foundCellMeta.get(key);
                const isFound = !!meta;
                const isRevealing = revealedKeys.has(key);
                const isHint = hintKey === key;
                const isCursor = gridFocused && cursor.row === r && cursor.col === c;
                const revealColor = revealAnim?.color;
                return (
                  <div
                    key={key}
                    role="gridcell"
                    aria-label={cellAriaLabel(letter, { row: r, col: c }, isFound, isSelected)}
                    aria-selected={isSelected}
                    className={[
                      'grid-cell',
                      isSelected && 'selecting',
                      isFound && 'found',
                      isFound && (meta?.count ?? 0) > 1 && 'found-overlap',
                      isRevealing && 'revealing',
                      isHint && 'hint-pulse',
                      isCursor && 'kb-cursor',
                      pulseSet.has(key) && 'word-pulse',
                      isFound && settings.colorblindMode && `cb-pattern-${meta.pattern % 6}`,
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={{
                      ...(isFound
                        ? {
                            '--found-bg': meta.color,
                            ...(settings.colorblindMode
                              ? { background: meta.color, color: '#1a1a24' }
                              : {}),
                          }
                        : isRevealing && revealColor
                          ? {
                              '--found-bg': revealColor,
                            }
                          : {}),
                    } as React.CSSProperties}
                  >
                    <span className="grid-letter">{letter}</span>
                    {isFound && <span className="found-mark" aria-hidden="true" />}
                    {isFound && settings.colorblindMode && (
                      <span className="cb-overlay" aria-hidden="true" />
                    )}
                  </div>
                );
              }),
            )}
          </div>
        </div>
      </div>
      <div className={`category-fx cat-fx-${category}`} aria-hidden="true" />
    </div>
  );
}

export function getFoundColor(index: number, category?: CategoryId): string {
  if (category) return getCategoryFoundColor(category, index);
  const fallback = ['#fde68a', '#bbf7d0', '#bfdbfe', '#fbcfe8', '#fed7aa', '#ddd6fe'];
  return fallback[index % fallback.length];
}

export function getFoundPattern(index: number): number {
  return index % 6;
}
