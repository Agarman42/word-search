import { useEffect, useMemo, useRef, useState } from 'react';
import { formatTime } from '../../lib/gameLogic';
import { entryAt } from '../../lib/crossword/model';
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
  type XwPlay,
} from '../../lib/crossword/play';
import { FREE_REVEALS, canReveal, revealsRemaining } from '../../lib/crossword/rules';
import { puzzleForDate } from '../../lib/crossword/select';
import {
  dailyKey,
  finishCrosswordSession,
  loadCrosswordProgress,
  resumeOrStart,
  saveCrosswordProgress,
  withActive,
  type CrosswordRun,
} from '../../lib/crossword/storage';
import { IconBack } from '../Icons';
import { CrosswordComplete } from './CrosswordComplete';
import { CrosswordGrid } from './CrosswordGrid';
import { CrosswordKeyboard } from './CrosswordKeyboard';

interface CrosswordPlayProps {
  date: string;
  today: string;
  hasPlus: boolean;
  onBack: () => void;
  onOpenPlus: () => void;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function shortDate(iso: string): string {
  const parts = iso.split('-').map(Number);
  return `${MONTHS[(parts[1] ?? 1) - 1] ?? ''} ${parts[2] ?? ''}`.trim();
}

function toRun(date: string, puzzleId: string, play: XwPlay): CrosswordRun {
  return {
    key: dailyKey(date),
    puzzleId,
    letters: play.letters,
    revealed: play.revealed,
    marks: play.marks,
    row: play.row,
    col: play.col,
    dir: play.dir,
    skipFilled: play.skipFilled,
    revealsUsed: play.revealsUsed,
    elapsedMs: play.elapsedMs,
    done: play.done,
  };
}

function bootPlay(date: string, puzzleId: string, size: number, fresh: XwPlay): XwPlay {
  const loaded = loadCrosswordProgress();
  const seeded = resumeOrStart(loaded, toRun(date, puzzleId, fresh));
  const active = seeded.active;
  if (!active || active.done || active.puzzleId !== puzzleId || active.letters.length !== fresh.letters.length) {
    const start = { ...fresh, skipFilled: loaded.skipFilled };
    saveCrosswordProgress({ ...seeded, active: toRun(date, puzzleId, start), skipFilled: start.skipFilled });
    return start;
  }
  if (seeded !== loaded) saveCrosswordProgress(seeded);
  return {
    letters: active.letters,
    revealed: active.revealed,
    marks: active.marks,
    row: Math.min(size - 1, Math.max(0, active.row)),
    col: Math.min(size - 1, Math.max(0, active.col)),
    dir: active.dir,
    skipFilled: active.skipFilled,
    revealsUsed: active.revealsUsed,
    elapsedMs: active.elapsedMs,
    done: false,
  };
}

export function CrosswordPlay({ date, today, hasPlus, onBack, onOpenPlus }: CrosswordPlayProps) {
  const puzzle = useMemo(() => puzzleForDate(date), [date]);
  const [play, setPlay] = useState<XwPlay>(() => bootPlay(date, puzzle.id, puzzle.size, blankPlay(puzzle)));
  const [note, setNote] = useState('');
  const [menu, setMenu] = useState(false);
  const playRef = useRef(play);
  const closedRef = useRef(false);
  playRef.current = play;

  const persist = (next: XwPlay) => {
    if (!next.done && closedRef.current) return;
    const state = loadCrosswordProgress();
    const run = toRun(date, puzzle.id, next);
    if (next.done) {
      closedRef.current = true;
      saveCrosswordProgress(finishCrosswordSession(state, run, Date.now()));
      return;
    }
    saveCrosswordProgress(withActive(state, run));
  };

  const commit = (next: XwPlay) => {
    playRef.current = next;
    setPlay(next);
    persist(next);
  };

  useEffect(() => {
    const id = window.setInterval(() => {
      const current = playRef.current;
      if (current.done || closedRef.current) return;
      commit({ ...current, elapsedMs: current.elapsedMs + 1000 });
    }, 1000);
    return () => window.clearInterval(id);
  }, [date, puzzle.id]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('button, a, input, textarea, select')) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const current = playRef.current;
      if (current.done) return;
      if (event.key === 'Tab') {
        event.preventDefault();
        commit(moveClue(puzzle, current, event.shiftKey ? -1 : 1));
        return;
      }
      if (event.key === 'Backspace') {
        event.preventDefault();
        commit(backspace(puzzle, current));
        return;
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault();
        const arrow = event.key === 'ArrowLeft' ? 'left' : event.key === 'ArrowRight' ? 'right' : event.key === 'ArrowUp' ? 'up' : 'down';
        commit(moveArrow(puzzle, current, arrow));
        return;
      }
      if (/^[a-zA-Z]$/.test(event.key)) {
        event.preventDefault();
        commit(typeLetter(puzzle, current, event.key));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [puzzle]);

  useEffect(() => {
    const node = document.querySelector(`[data-xw-cell="${play.row},${play.col}"]`) as HTMLElement | null;
    const active = document.activeElement as HTMLElement | null;
    if (active?.closest('button, a, input, textarea, select')) return;
    node?.focus();
  }, [play.row, play.col, play.dir]);

  const active = entryAt(puzzle, play.row, play.col, play.dir);
  const left = revealsRemaining(hasPlus, play.revealsUsed);
  const clueLabel = active ? `${active.number} ${active.dir === 'across' ? 'Across' : 'Down'}` : 'Clue';

  const runReveal = (kind: 'letter' | 'word' | 'puzzle') => {
    const current = playRef.current;
    if (!canReveal(hasPlus, current.revealsUsed)) {
      setMenu(false);
      onOpenPlus();
      return;
    }
    const result = kind === 'letter'
      ? revealLetter(puzzle, current, hasPlus, FREE_REVEALS)
      : kind === 'word'
        ? revealWord(puzzle, current, hasPlus, FREE_REVEALS)
        : revealPuzzle(puzzle, current, hasPlus, FREE_REVEALS);
    setMenu(false);
    if (result.blocked) {
      onOpenPlus();
      return;
    }
    if (result.state.revealsUsed !== current.revealsUsed) setNote('Filled in');
    commit(result.state);
  };

  return (
    <div
      className="xw-play"
      data-xw-play
      data-xw-dir={play.dir}
      data-xw-entry={active?.id ?? ''}
      data-xw-done={play.done ? '1' : '0'}
      data-xw-date={date}
    >
      <header className="xw-top">
        <button type="button" className="btn-icon-only" aria-label="Back to puzzles" onClick={onBack}>
          <IconBack />
        </button>
        <div className="xw-top-center">
          <h1 className="xw-title display-font">Mini</h1>
          <p className="xw-timer">{formatTime(play.elapsedMs)}</p>
        </div>
        <span className="xw-budget">{hasPlus ? 'Plus' : `${left} left`}</span>
      </header>
      <p className="xw-note" role="status">{note}</p>
      <CrosswordGrid
        puzzle={puzzle}
        play={play}
        onSelect={(row, col) => {
          if (play.done) return;
          commit(selectCell(puzzle, playRef.current, row, col));
        }}
      />
      <div className="xw-clue" aria-live="polite" data-xw-clue>
        <button type="button" className="xw-clue-nav" data-xw-prev aria-label="Previous clue" onClick={() => commit(moveClue(puzzle, playRef.current, -1))}>
          ‹
        </button>
        <p className="xw-clue-text" title={active?.clue ?? ''}>
          <span className="xw-clue-kicker">{clueLabel}</span>
          {active?.clue ?? ''}
        </p>
        <button type="button" className="xw-clue-nav" data-xw-next aria-label="Next clue" onClick={() => commit(moveClue(puzzle, playRef.current, 1))}>
          ›
        </button>
      </div>
      <div className="xw-tools">
        <button
          type="button"
          className="btn btn-glass xw-tool"
          data-xw-check
          onClick={() => {
            const next = checkGrid(puzzle, playRef.current);
            if (!next.done) setNote(next.marks.some(Boolean) ? 'Have another look' : 'Looking good');
            commit(next);
          }}
        >
          Check
        </button>
        <div className="xw-reveal-wrap">
          <button
            type="button"
            className="btn btn-glass xw-tool"
            data-xw-reveal
            aria-expanded={menu}
            onClick={() => {
              if (!canReveal(hasPlus, playRef.current.revealsUsed)) {
                onOpenPlus();
                return;
              }
              setMenu((open) => !open);
            }}
          >
            Reveal
          </button>
          {menu && (
            <div className="xw-reveal-menu" role="menu">
              <button type="button" data-xw-reveal-letter onClick={() => runReveal('letter')}>Letter</button>
              <button type="button" data-xw-reveal-word onClick={() => runReveal('word')}>Word</button>
              <button type="button" data-xw-reveal-puzzle onClick={() => runReveal('puzzle')}>Puzzle</button>
            </div>
          )}
        </div>
        <label className="xw-skip">
          <input
            type="checkbox"
            data-xw-skip
            checked={play.skipFilled}
            onChange={(event) => commit(setSkipFilled(playRef.current, event.target.checked))}
          />
          Skip filled
        </label>
      </div>
      <CrosswordKeyboard
        onLetter={(letter) => commit(typeLetter(puzzle, playRef.current, letter))}
        onBackspace={() => commit(backspace(puzzle, playRef.current))}
      />
      {play.done && (
        <CrosswordComplete
          date={today}
          label={date === today ? 'Daily' : shortDate(date)}
          elapsedMs={play.elapsedMs}
          reveals={play.revealsUsed}
          onHub={onBack}
        />
      )}
    </div>
  );
}
