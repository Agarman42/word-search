import { useEffect, useMemo, useRef, useState } from 'react';
import type { SoundPack } from '../../types';
import {
  playCompleteSound,
  playFoundSound,
  playHintSound,
  playNotWordSound,
  triggerHaptic,
  type SoundSettings,
} from '../../lib/feedback';
import { formatTime } from '../../lib/gameLogic';
import { createRng } from '../../lib/rng';
import { generateDailyWheel, generateLevelWheel, judgeWord, type WheelPuzzle } from '../../lib/wheel/generate';
import {
  emptyGesture,
  gestureBackspace,
  gestureClear,
  gestureDown,
  gestureEnter,
  gestureNudge,
  gestureType,
  gestureUp,
  type GestureState,
} from '../../lib/wheel/gesture';
import { canPlayWheelLevel, hintsRemaining, nextHintCell, shuffleOrder } from '../../lib/wheel/rules';
import {
  dailyKey,
  finishWheelSession,
  levelKey,
  loadWheelProgress,
  resumeOrStart,
  saveWheelProgress,
  withActive,
  type WheelRun,
} from '../../lib/wheel/storage';
import { IconBack, IconHint, IconShuffle } from '../Icons';
import { LetterWheel } from './LetterWheel';
import { WheelComplete } from './WheelComplete';
import { WheelGrid } from './WheelGrid';

interface PlaySession {
  found: string[];
  bonus: string[];
  hintsUsed: number;
  revealed: string[];
  elapsedMs: number;
  letters: string[];
  done: boolean;
}

interface WheelPlayProps {
  mode: 'daily' | 'level';
  date: string;
  level: number;
  hasPlus: boolean;
  commerceEnabled: boolean;
  haptics: boolean;
  sound: boolean;
  soundPack: SoundPack;
  onBack: () => void;
  onNextLevel: (level: number) => void;
  onOpenPlus: () => void;
  onPlayLevel: () => void;
}

function bootSession(puzzle: WheelPuzzle, mode: 'daily' | 'level', key: string): PlaySession {
  const loaded = loadWheelProgress();
  const next = resumeOrStart(loaded, {
    seed: puzzle.seed,
    kind: mode,
    key,
    letters: puzzle.letters,
  });
  const active = next.active;
  if (!active) {
    return {
      found: [],
      bonus: [],
      hintsUsed: 0,
      revealed: [],
      elapsedMs: 0,
      letters: [...puzzle.letters],
      done: false,
    };
  }
  const done = puzzle.targets.every((target) => active.found.includes(target.word));
  return {
    found: active.found,
    bonus: active.bonus,
    hintsUsed: active.hintsUsed,
    revealed: active.revealed,
    elapsedMs: active.elapsedMs,
    letters: active.letterOrder,
    done,
  };
}

export function WheelPlay(props: WheelPlayProps) {
  const { mode, date, level, hasPlus, commerceEnabled, haptics, sound, soundPack } = props;
  const puzzle = useMemo(
    () => (mode === 'daily' ? generateDailyWheel(date) : generateLevelWheel(level)),
    [mode, date, level],
  );
  const key = mode === 'daily' ? dailyKey(date) : levelKey(level);
  const [session, setSession] = useState<PlaySession>(() => bootSession(puzzle, mode, key));
  const [path, setPath] = useState<number[]>([]);
  const [note, setNote] = useState('');
  const [tone, setTone] = useState<'good' | 'bad' | 'info'>('info');
  const [shake, setShake] = useState(0);
  const [bonusOpen, setBonusOpen] = useState(false);
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const toastSerial = useRef(0);
  const gestureRef = useRef<GestureState>(emptyGesture());
  const sessionRef = useRef(session);
  const bonusRef = useRef(bonusOpen);
  const closeRef = useRef<HTMLButtonElement>(null);
  const nonce = useRef(0);
  sessionRef.current = session;
  bonusRef.current = bonusOpen;

  const sounds: SoundSettings = useMemo(() => ({ sound, soundPack }), [sound, soundPack]);

  const toRun = (current: PlaySession): WheelRun => ({
    seed: puzzle.seed,
    kind: mode,
    key,
    found: current.found,
    bonus: current.bonus,
    hintsUsed: current.hintsUsed,
    revealed: current.revealed,
    elapsedMs: current.elapsedMs,
    letterOrder: current.letters,
  });

  const writeSession = (current: PlaySession) => {
    const run = toRun(current);
    const state = loadWheelProgress();
    saveWheelProgress(current.done ? finishWheelSession(state, run, Date.now()) : withActive(state, run));
  };

  const applyGesture = (next: GestureState) => {
    gestureRef.current = next;
    setPath(next.path);
  };

  const show = (text: string, nextTone: 'good' | 'bad' | 'info') => {
    setNote(text);
    setTone(nextTone);
    if (nextTone === 'bad') setShake((value) => value + 1);
  };

  const flash = (text: string) => {
    const id = toastSerial.current + 1;
    toastSerial.current = id;
    setToast({ id, text });
    window.setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, 1400);
  };

  const accept = (indices: number[]) => {
    const current = sessionRef.current;
    if (current.done) return;
    const word = indices.map((index) => current.letters[index] ?? '').join('');
    const judgement = judgeWord(puzzle, word, current.found, current.bonus);
    if (judgement === 'short') {
      show('Too short', 'bad');
      triggerHaptic(haptics, 'light');
      return;
    }
    if (judgement === 'duplicate') {
      show('Already found', 'bad');
      flash('Already found');
      triggerHaptic(haptics, 'light');
      applyGesture(emptyGesture());
      return;
    }
    if (judgement === 'invalid') {
      show('Not a word', 'bad');
      playNotWordSound(sounds);
      triggerHaptic(haptics, 'light');
      applyGesture(emptyGesture());
      return;
    }
    if (judgement === 'bonus') {
      const next = { ...current, bonus: [...current.bonus, word] };
      setSession(next);
      show('Bonus word', 'good');
      flash('Bonus word');
      playFoundSound(sounds, next.bonus.length, word.length);
      triggerHaptic(haptics, 'medium');
      applyGesture(emptyGesture());
      return;
    }
    const found = [...current.found, word];
    const done = puzzle.targets.every((target) => found.includes(target.word));
    const next = { ...current, found, done };
    setSession(next);
    applyGesture(emptyGesture());
    if (done) {
      writeSession(next);
      show('Nice', 'good');
      playCompleteSound(sounds, found.length);
      triggerHaptic(haptics, 'success');
      return;
    }
    show('Nice', 'good');
    playFoundSound(sounds, found.length, word.length);
    triggerHaptic(haptics, 'success');
  };

  const hint = () => {
    const current = sessionRef.current;
    if (current.done || bonusRef.current) return;
    const left = hintsRemaining(hasPlus, current.bonus.length, current.hintsUsed);
    if (left <= 0) {
      show('No hints left', 'info');
      return;
    }
    const cell = nextHintCell(puzzle, current.found, current.revealed);
    if (!cell) return;
    const revealed = [...current.revealed, `${cell.row},${cell.col}`];
    const next = { ...current, hintsUsed: current.hintsUsed + 1, revealed };
    setSession(next);
    show('Letter revealed', 'info');
    playHintSound(sounds);
    triggerHaptic(haptics, 'light');
  };

  const shuffle = () => {
    const current = sessionRef.current;
    if (current.done || bonusRef.current) return;
    nonce.current += 1;
    const letters = shuffleOrder(current.letters, createRng(`${puzzle.seed}:shuffle:${nonce.current}`));
    const next = { ...current, letters };
    setSession(next);
    applyGesture(emptyGesture());
    triggerHaptic(haptics, 'light');
  };

  useEffect(() => {
    if (session.done) return;
    const id = window.setInterval(() => {
      setSession((current) => (current.done ? current : { ...current, elapsedMs: current.elapsedMs + 1000 }));
    }, 1000);
    return () => window.clearInterval(id);
  }, [session.done]);

  useEffect(() => {
    writeSession(session);
    // The latest run is the source of truth, including the ticking clock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  useEffect(() => {
    return () => writeSession(sessionRef.current);
    // Flush progress if the player leaves before the next paint.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (bonusOpen) closeRef.current?.focus();
  }, [bonusOpen]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (bonusRef.current) {
        if (event.key === 'Escape') {
          event.preventDefault();
          setBonusOpen(false);
        }
        return;
      }
      if (sessionRef.current.done) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        applyGesture(gestureClear());
        return;
      }
      if (event.key === 'Backspace') {
        event.preventDefault();
        applyGesture(gestureBackspace(gestureRef.current));
        return;
      }
      if (event.key === 'Enter') {
        if (target?.closest('[data-wheel-letter]')) return;
        const button = target?.closest('button');
        if (button && !button.hasAttribute('data-wheel-preview')) return;
        event.preventDefault();
        const currentPath = gestureRef.current.path;
        applyGesture(emptyGesture());
        accept(currentPath);
        return;
      }
      if (event.altKey && (event.key === 's' || event.key === 'S')) {
        event.preventDefault();
        shuffle();
        return;
      }
      if (event.altKey && (event.key === 'h' || event.key === 'H')) {
        event.preventDefault();
        hint();
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (!/^[a-zA-Z]$/.test(event.key)) return;
      const letter = event.key.toUpperCase();
      const index = sessionRef.current.letters.indexOf(letter);
      if (index < 0) return;
      event.preventDefault();
      applyGesture(gestureType(gestureRef.current, index));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const preview = path.map((index) => session.letters[index] ?? '').join('');
  const hintsLeft = hintsRemaining(hasPlus, session.bonus.length, session.hintsUsed);
  const hintOpen = !session.done && hintsLeft > 0 && nextHintCell(puzzle, session.found, session.revealed) != null;
  const nextLevel = level + 1;
  const nextLocked = mode === 'level' && !canPlayWheelLevel(nextLevel, commerceEnabled, hasPlus);

  return (
    <div
      className="wheel-play"
      data-wheel-play
      data-wheel-mode={mode}
      data-wheel-found={session.found.length}
      data-wheel-done={session.done ? '1' : '0'}
    >
      <header className="wheel-top">
        <button type="button" className="btn-icon-only" aria-label="Back" onClick={props.onBack}>
          <IconBack />
        </button>
        <div className="wheel-top-center">
          <div className="wheel-top-title display-font">{mode === 'daily' ? 'Daily' : `Level ${level}`}</div>
          <div className="wheel-top-chips">
            <span className="game-chip count-chip">
              {session.found.length}/{puzzle.targets.length}
            </span>
            <button
              type="button"
              className="game-chip count-chip wheel-chip"
              aria-haspopup="dialog"
              aria-expanded={bonusOpen}
              onClick={() => setBonusOpen(true)}
            >
              Bonus {session.bonus.length}
            </button>
            <span className="game-chip count-chip">{formatTime(session.elapsedMs)}</span>
          </div>
        </div>
        <button type="button" className="btn-icon-only" aria-label="Shuffle letters" data-wheel-shuffle disabled={session.done} onClick={shuffle}>
          <IconShuffle />
        </button>
        <button
          type="button"
          className={`btn-hint-v2${hintOpen ? '' : ' used'}`}
          data-wheel-hint
          aria-label={Number.isFinite(hintsLeft) ? `Hint, ${hintsLeft} left` : 'Hint, unlimited'}
          disabled={!hintOpen}
          onClick={hint}
        >
          {hintOpen && <span className="hint-ring" aria-hidden="true" />}
          <IconHint />
          {Number.isFinite(hintsLeft) && <span className="hint-label">{hintsLeft}</span>}
        </button>
      </header>
      <p className={`wheel-status is-${tone}`} role="status" aria-live="polite">
        {note || ' '}
      </p>
      <div className="wheel-board">
      <div className="wheel-grid-wrap">
        <WheelGrid puzzle={puzzle} found={session.found} revealed={session.revealed} />
      </div>
      <div className="wheel-stage">
        <button
          type="button"
          key={shake}
          className={`wheel-preview${preview ? '' : ' is-empty'}${tone === 'bad' && shake ? ' is-shake' : ''}`}
          data-wheel-preview
          disabled={session.done || preview.length < 3}
          aria-label={preview.length >= 3 ? `Submit ${preview}` : 'Current word'}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
          }}
          onClick={() => {
            const currentPath = gestureRef.current.path;
            applyGesture(emptyGesture());
            accept(currentPath);
          }}
        >
          {preview || 'Trace a word'}
        </button>
        <LetterWheel
          letters={session.letters}
          path={path}
          shakeKey={shake}
          disabled={session.done}
          onDown={(index) => applyGesture(gestureDown(gestureRef.current, index))}
          onEnter={(index) => applyGesture(gestureEnter(gestureRef.current, index))}
          onNudge={() => applyGesture(gestureNudge(gestureRef.current))}
          onUp={() => {
            const ended = gestureUp(gestureRef.current);
            applyGesture(ended.state);
            if (ended.submit) accept(ended.submit);
          }}
          onType={(index) => applyGesture(gestureType(gestureRef.current, index))}
        />
      </div>
      </div>
      {toast && (
        <p className="wheel-toast" aria-hidden="true">
          {toast.text}
        </p>
      )}
      {bonusOpen && (
        <div className="wheel-dialog-back" onClick={() => setBonusOpen(false)}>
          <div
            className="panel-card wheel-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Bonus words"
            data-wheel-bonus
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className="wheel-dialog-title">Bonus words</h2>
            {session.bonus.length === 0 ? (
              <p className="wheel-dialog-empty">None yet.</p>
            ) : (
              <ul className="wheel-bonus-list">
                {session.bonus.map((word) => (
                  <li key={word}>{word}</li>
                ))}
              </ul>
            )}
            <button ref={closeRef} type="button" className="btn btn-primary wheel-action" onClick={() => setBonusOpen(false)}>
              Close
            </button>
          </div>
        </div>
      )}
      {session.done && (
        <WheelComplete
          kind={mode}
          date={date}
          level={level}
          elapsedMs={session.elapsedMs}
          words={session.found.length}
          bonusWords={session.bonus}
          hints={session.hintsUsed}
          nextLocked={nextLocked}
          onNext={() => (nextLocked ? props.onOpenPlus() : props.onNextLevel(nextLevel))}
          onHome={props.onBack}
          onPlayLevel={props.onPlayLevel}
        />
      )}
    </div>
  );
}
