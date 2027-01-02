import { useEffect, useMemo, useRef, useState } from 'react';
import { formatTime } from '../../lib/gameLogic';
import { triggerHaptic } from '../../lib/feedback';
import { crosswordShareText } from '../../lib/share';
import { entryAt } from '../../lib/crossword/model';
import {
  backspace,
  blankPlay,
  cellIndex,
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
import { puzzleForSelection, type CrosswordSelection } from '../../lib/crossword/select';
import { nextCrosswordDate } from '../../lib/nextPuzzle';
import {
  dailyKey,
  finishCrosswordSession,
  loadCrosswordProgress,
  resumeOrStart,
  saveCrosswordProgress,
  selectionKey,
  withActive,
  type CrosswordRun,
} from '../../lib/crossword/storage';
import { crosswordMilestones, freshMilestoneNote } from '../../lib/gameMilestones';
import { IconBack, IconSettings } from '../Icons';
import { HowToButton, HowToPlay, useHowToIntro } from '../HowToPlay';
import { CrosswordComplete } from './CrosswordComplete';
import { CrosswordGrid } from './CrosswordGrid';
import { CrosswordKeyboard } from './CrosswordKeyboard';

interface CrosswordPlayProps {
  selection: CrosswordSelection;
  today: string;
  hasPlus: boolean;
  commerceEnabled?: boolean;
  onBack: () => void;
  onArchive: () => void;
  onPlayAnother?: (date: string) => void;
  onHome: () => void;
  onOpenPlus: () => void;
  haptics?: boolean;
  reduceMotion?: boolean;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function shortDate(iso: string): string {
  const parts = iso.split('-').map(Number);
  return `${MONTHS[(parts[1] ?? 1) - 1] ?? ''} ${parts[2] ?? ''}`.trim();
}

function toRun(key: string, puzzleId: string, play: XwPlay, revision: number): CrosswordRun {
  return {
    key,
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
    revision,
  };
}

function bootPlay(key: string, puzzleId: string, size: number, revision: number, fresh: XwPlay): XwPlay {
  const loaded = loadCrosswordProgress();
  const start = { ...fresh, skipFilled: loaded.skipFilled };
  const probe = toRun(key, puzzleId, start, revision);
  const existing = loaded.actives[puzzleId];
  const seeded = resumeOrStart(loaded, probe);
  const active = seeded.actives[puzzleId];
  const restored =
    !!existing &&
    !existing.done &&
    existing.revision === revision &&
    existing.letters.length === fresh.letters.length &&
    !!active;
  if (!restored || !active) {
    saveCrosswordProgress(withActive(loaded, probe));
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

function clockShouldRun(play: XwPlay): boolean {
  return play.elapsedMs > 0 || play.revealsUsed > 0 || play.letters.some((letter) => letter !== '');
}

export function CrosswordPlay({
  selection,
  today,
  hasPlus,
  commerceEnabled = false,
  onBack,
  onArchive,
  onPlayAnother,
  onHome,
  onOpenPlus,
  haptics = false,
  reduceMotion = false,
}: CrosswordPlayProps) {
  const puzzle = useMemo(() => puzzleForSelection(selection), [selection]);
  const storageKey = selectionKey(selection);
  const [play, setPlay] = useState<XwPlay>(() => bootPlay(storageKey, puzzle.id, puzzle.size, puzzle.revision, blankPlay(puzzle)));
  const [note, setNote] = useState('');
  const [personalBest, setPersonalBest] = useState(false);
  const [milestoneNote, setMilestoneNote] = useState('');
  const [menu, setMenu] = useState(false);
  const [settings, setSettings] = useState(false);
  const help = useHowToIntro('crossword');
  const playRef = useRef(play);
  const closedRef = useRef(false);
  const clockRef = useRef<{ on: boolean; anchor: number; held: boolean } | null>(null);
  if (clockRef.current === null) {
    clockRef.current = { on: clockShouldRun(play), anchor: Date.now(), held: help.open };
  }
  playRef.current = play;

  const persist = (next: XwPlay) => {
    if (!next.done && closedRef.current) return;
    const state = loadCrosswordProgress();
    const run = toRun(storageKey, puzzle.id, next, puzzle.revision);
    if (next.done) {
      closedRef.current = true;
      const midi = storageKey.startsWith('midi:') || storageKey.startsWith('midipuzzle:');
      const beforeStats = midi ? state.midiStats : state.stats;
      const beforeMiles = crosswordMilestones(state);
      const nextState = finishCrosswordSession(state, run, Date.now());
      const afterStats = midi ? nextState.midiStats : nextState.stats;
      const trackBest = midi || storageKey.startsWith('daily:');
      const beforeMs = beforeStats.bestDailyMs;
      const afterMs = afterStats.bestDailyMs;
      const assisted = run.revealsUsed > 0;
      setPersonalBest(!assisted && trackBest && afterMs != null && (beforeMs == null || afterMs < beforeMs));
      setMilestoneNote(assisted ? '' : freshMilestoneNote(beforeMiles, crosswordMilestones(nextState)));
      saveCrosswordProgress(nextState);
      return;
    }
    saveCrosswordProgress(withActive(state, run));
  };

  const commit = (next: XwPlay) => {
    playRef.current = next;
    setPlay(next);
    persist(next);
  };

  const armClock = () => {
    const clock = clockRef.current;
    if (!clock || clock.on) return;
    clock.on = true;
    clock.anchor = Date.now();
  };

  const flushElapsed = (current: XwPlay): XwPlay => {
    const clock = clockRef.current;
    if (!clock?.on || current.done || closedRef.current) return current;
    const now = Date.now();
    const extra = Math.max(0, now - clock.anchor);
    clock.anchor = now;
    if (extra === 0) return current;
    return { ...current, elapsedMs: current.elapsedMs + extra };
  };

  const input = (mutate: (current: XwPlay) => XwPlay) => {
    if (playRef.current.done || closedRef.current) return;
    armClock();
    commit(mutate(flushElapsed(playRef.current)));
  };

  const filledEntries = (state: XwPlay) => puzzle.entries.filter((entry) => (
    entry.cells.every((cell) => state.letters[cellIndex(puzzle.size, cell.row, cell.col)] !== '')
  )).length;

  const typeAndBuzz = (letter: string) => {
    input((current) => {
      const next = typeLetter(puzzle, current, letter);
      if (next.letters.join('') === current.letters.join('')) return next;
      if (next.done && !current.done) triggerHaptic(haptics, 'success');
      else if (filledEntries(next) > filledEntries(current)) triggerHaptic(haptics, 'medium');
      else triggerHaptic(haptics, 'light');
      return next;
    });
  };
  const typeRef = useRef(typeAndBuzz);
  typeRef.current = typeAndBuzz;

  useEffect(() => {
    const tick = () => {
      const current = playRef.current;
      const clock = clockRef.current;
      if (!clock?.on || clock.held || help.openRef.current || current.done || closedRef.current || document.hidden) return;
      const pending = current.elapsedMs + Math.max(0, Date.now() - clock.anchor);
      if (Math.floor(pending / 1000) === Math.floor(current.elapsedMs / 1000)) return;
      const now = Date.now();
      const extra = Math.max(0, now - clock.anchor);
      clock.anchor = now;
      if (extra <= 0) return;
      commit({ ...current, elapsedMs: current.elapsedMs + extra });
    };
    const onVisibility = () => {
      const current = playRef.current;
      const clock = clockRef.current;
      if (!clock) return;
      if (document.hidden) {
        if (!clock.on || clock.held || help.openRef.current || current.done || closedRef.current) return;
        const now = Date.now();
        const extra = Math.max(0, now - clock.anchor);
        clock.anchor = now;
        if (extra > 0) commit({ ...current, elapsedMs: current.elapsedMs + extra });
        return;
      }
      clock.anchor = Date.now();
    };
    const id = window.setInterval(tick, 250);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [storageKey, puzzle.id]);

  useEffect(() => {
    const clock = clockRef.current;
    if (!clock) return;
    if (help.open) {
      if (clock.on && !playRef.current.done && !closedRef.current) {
        const now = Date.now();
        const extra = Math.max(0, now - clock.anchor);
        clock.anchor = now;
        if (extra > 0) {
          const next = { ...playRef.current, elapsedMs: playRef.current.elapsedMs + extra };
          playRef.current = next;
          setPlay(next);
          persist(next);
        }
      }
      clock.held = true;
      return;
    }
    clock.held = false;
    clock.anchor = Date.now();
  }, [help.open]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (help.openRef.current) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest('button, a, input, textarea, select') && !target.closest('.xw-clue')) return;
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
        input((state) => backspace(puzzle, state));
        return;
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault();
        const arrow = event.key === 'ArrowLeft' ? 'left' : event.key === 'ArrowRight' ? 'right' : event.key === 'ArrowUp' ? 'up' : 'down';
        commit(moveArrow(puzzle, playRef.current, arrow));
        return;
      }
      if (/^[a-zA-Z]$/.test(event.key)) {
        event.preventDefault();
        typeRef.current(event.key);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [puzzle]);

  useEffect(() => {
    if (!menu && !settings) return;
    const onPointerDown = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('.xw-reveal-wrap, .xw-settings-wrap')) return;
      setMenu(false);
      setSettings(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [menu, settings]);

  useEffect(() => {
    const node = document.querySelector(`[data-xw-cell="${play.row},${play.col}"]`) as HTMLElement | null;
    const active = document.activeElement as HTMLElement | null;
    if (help.openRef.current) return;
    if (active?.closest('button, a, input, textarea, select') && !active.closest('.xw-clue, .xw-keys')) return;
    node?.focus();
  }, [play.row, play.col, play.dir, help.open]);

  const active = entryAt(puzzle, play.row, play.col, play.dir);
  const left = revealsRemaining(hasPlus, play.revealsUsed);
  const direction = active?.dir === 'down' ? 'Down' : 'Across';
  const clueLabel = active ? `${active.number} ${direction}` : 'Clue';
  const clueText = active?.clue ?? '';
  const revealsLabel = hasPlus ? 'Unlimited reveals' : `${left} reveals left`;
  const crosswordProgress = play.done ? loadCrosswordProgress() : null;
  const anotherDate = crosswordProgress
    ? nextCrosswordDate({
        today,
        date: selection.kind === 'mini' ? selection.date : '',
        hasPlus,
        commerceEnabled,
        solved: (item) => Boolean(crosswordProgress.clears[dailyKey(item)]),
      })
    : null;

  const runReveal = (kind: 'letter' | 'word' | 'puzzle') => {
    setMenu(false);
    setSettings(false);
    const current = playRef.current;
    if (!canReveal(hasPlus, current.revealsUsed)) {
      onOpenPlus();
      return;
    }
    armClock();
    const stamped = flushElapsed(current);
    const result = kind === 'letter'
      ? revealLetter(puzzle, stamped, hasPlus, FREE_REVEALS)
      : kind === 'word'
        ? revealWord(puzzle, stamped, hasPlus, FREE_REVEALS)
        : revealPuzzle(puzzle, stamped, hasPlus, FREE_REVEALS);
    if (result.blocked) {
      onOpenPlus();
      return;
    }
    if (result.state.revealsUsed !== stamped.revealsUsed) setNote('Filled in');
    commit(result.state);
  };

  return (
    <div
      className="xw-play"
      data-xw-play
      data-xw-size={puzzle.size}
      data-xw-dir={play.dir}
      data-xw-entry={active?.id ?? ''}
      data-xw-done={play.done ? '1' : '0'}
      data-xw-date={'date' in selection ? selection.date : puzzle.id}
      {...(help.open ? { inert: '' as const } : {})}
    >
      <header className="xw-top">
        <button type="button" className="btn-icon-only" aria-label="Back to puzzles" onClick={onBack}>
          <IconBack />
        </button>
        <div className="xw-top-center">
          <h1 className="xw-title display-font">{puzzle.size === 7 ? 'Midi' : puzzle.size === 4 ? 'Classic' : 'Mini'}</h1>
          <p className="xw-timer">{formatTime(play.elapsedMs)}</p>
        </div>
        <div className="xw-top-tools">
          <span className="game-chip count-chip xw-reveals" data-xw-reveals role="status" aria-label={revealsLabel}>
            {hasPlus ? 'Unlimited' : `${left} reveals left`}
          </span>
          <HowToButton open={help.open} onClick={help.show} buttonRef={help.buttonRef} />
        </div>
      </header>
      {note ? <p className="xw-note" role="status">{note}</p> : null}
      <CrosswordGrid
        puzzle={puzzle}
        play={play}
        reduceMotion={reduceMotion}
        onSelect={(row, col) => {
          if (play.done) return;
          commit(selectCell(puzzle, playRef.current, row, col));
        }}
      />
      <div className={`xw-clue is-${play.dir}`} aria-live="polite" data-xw-clue>
        <button type="button" className="xw-clue-nav" data-xw-prev aria-label="Previous clue" onClick={() => commit(moveClue(puzzle, playRef.current, -1))}>
          <span aria-hidden="true">‹</span>
        </button>
        <button
          type="button"
          className="xw-clue-body"
          aria-label={`${clueLabel}. ${clueText}. Toggle direction`}
          onClick={() => {
            if (play.done) return;
            const current = playRef.current;
            commit(selectCell(puzzle, current, current.row, current.col));
          }}
        >
          <span className="xw-clue-kicker">{clueLabel}</span>
          <span className="xw-clue-text">{clueText}</span>
        </button>
        <button type="button" className="xw-clue-nav" data-xw-next aria-label="Next clue" onClick={() => commit(moveClue(puzzle, playRef.current, 1))}>
          <span aria-hidden="true">›</span>
        </button>
      </div>
      <div className="xw-tools">
        <button
          type="button"
          className="btn btn-glass xw-tool"
          data-xw-check
          onClick={() => {
            setMenu(false);
            setSettings(false);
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
            aria-haspopup="menu"
            onClick={() => {
              setSettings(false);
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
            <div className="xw-reveal-menu" role="menu" aria-label="Reveal">
              <button type="button" className="btn btn-glass" role="menuitem" data-xw-reveal-letter onClick={() => runReveal('letter')}>Letter</button>
              <button type="button" className="btn btn-glass" role="menuitem" data-xw-reveal-word onClick={() => runReveal('word')}>Word</button>
              <button type="button" className="btn btn-glass" role="menuitem" data-xw-reveal-puzzle onClick={() => runReveal('puzzle')}>Puzzle</button>
            </div>
          )}
        </div>
        <div className="xw-settings-wrap">
          <button
            type="button"
            className="btn-icon-only"
            aria-label="Settings"
            aria-expanded={settings}
            aria-haspopup="dialog"
            onClick={() => {
              setMenu(false);
              setSettings((open) => !open);
            }}
          >
            <IconSettings size={20} />
          </button>
          {settings && (
            <div className="xw-settings-menu" role="dialog" aria-label="Settings">
              <label className="toggle-row">
                <span>Skip filled</span>
                <input
                  type="checkbox"
                  data-xw-skip
                  checked={play.skipFilled}
                  onChange={(event) => commit(setSkipFilled(playRef.current, event.target.checked))}
                />
              </label>
            </div>
          )}
        </div>
      </div>
      <CrosswordKeyboard
        onLetter={(letter) => typeAndBuzz(letter)}
        onBackspace={() => input((current) => backspace(puzzle, current))}
      />
      {play.done && (
        <CrosswordComplete
          date={today}
          kind={selection.kind === 'classic' ? 'classic' : selection.kind === 'mini' ? 'mini' : 'midi'}
          label={
            selection.kind === 'mini'
              ? selection.date === today
                ? 'Daily'
                : shortDate(selection.date)
              : selection.kind === 'classic'
                ? 'Classic'
                : 'Midi'
          }
          elapsedMs={play.elapsedMs}
          reveals={play.revealsUsed}
          revealed={play.revealsUsed > 0}
          personalBest={personalBest}
          milestoneNote={milestoneNote}
          reduceMotion={reduceMotion}
          shareText={crosswordShareText({
            label: selection.kind === 'mini' && selection.date === today
              ? 'Daily'
              : selection.kind === 'classic'
                ? 'Classic'
                : selection.kind === 'midi'
                  ? 'Midi'
                  : 'Mini',
            size: puzzle.size,
            grid: puzzle.grid,
            elapsedMs: play.elapsedMs,
            reveals: play.revealsUsed,
          })}
          hasPlus={hasPlus}
          onArchive={onArchive}
          onPlayAnother={anotherDate && onPlayAnother ? () => onPlayAnother(anotherDate) : undefined}
          onHome={onHome}
        />
      )}
      {help.open && <HowToPlay game="crossword" onClose={help.close} />}
    </div>
  );
}
