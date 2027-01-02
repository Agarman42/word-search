import { useEffect, useMemo, useRef, useState } from 'react';
import { APP_NAME } from '../../lib/brand';
import { formatTime } from '../../lib/gameLogic';
import { DIFFICULTY_LABEL, FREE_REVEAL_COUNT, difficultyForDate, freeRevealLetters, resumeDifficulty, type DifficultyId } from '../../lib/phrase/difficulty';
import { layoutPhrase } from '../../lib/phrase/layout';
import {
  CATEGORY_LABEL,
  MAX_STRIKES,
  TRIO_MS,
  TRIO_SIZE,
  VOWEL_BUDGET,
  type PhrasePuzzle,
  type PhraseSession,
} from '../../lib/phrase/model';
import {
  backspaceSolve,
  beginSolve,
  blankSession,
  callLetter,
  cancelSolve,
  revealedLetters,
  submitSolve,
  typeSolveLetter,
} from '../../lib/phrase/play';
import { triggerHaptic } from '../../lib/feedback';
import { freshMilestoneNote, phraseMilestones } from '../../lib/gameMilestones';
import { lettersCalled, lettersUsed, potentialScore, revealPercent, solveNowLabel, trioTimeBonus } from '../../lib/phrase/score';
import { callPrompt, phraseStatusTone, solvePrompt, strikesLeftLabel, vowelCoinsLabel } from '../../lib/phrase/prompts';
import { puzzleForDate, trioForDate } from '../../lib/phrase/select';
import {
  archiveKey,
  dailyKey,
  finishPhraseSession,
  loadPhraseProgress,
  newPersonalBests,
  runFromSession,
  savePhraseProgress,
  sessionFromRun,
  trioKey,
  withActive,
  withoutActive,
  type PhraseClear,
  type PhraseKind,
  type PhraseRecap,
  type PhraseRun,
} from '../../lib/phrase/storage';
import { nextPhrasePlay, type ClearState } from '../../lib/nextPuzzle';
import { IconBack, LogoMark } from '../Icons';
import { HowToButton, HowToPlay, useHowToIntro } from '../HowToPlay';
import { loadPhrasePrefs } from '../../lib/phrase/prefs';
import { PhraseBoard } from './PhraseBoard';
import { PhraseComplete } from './PhraseComplete';
import { PhraseKeyboard } from './PhraseKeyboard';

interface PhrasePlayProps {
  mode: 'daily' | 'trio';
  date: string;
  today: string;
  hasPlus: boolean;
  commerceEnabled?: boolean;
  haptics: boolean;
  reduceMotion: boolean;
  onBack: () => void;
  onArchive: () => void;
  onPlayTarget?: (date: string, mode: 'daily' | 'trio') => void;
  onHome: () => void;
}

type Phase = 'play' | 'solved' | 'failed' | 'time';

interface Tally {
  score: number;
  letters: number;
  strikes: number;
  solved: number;
  vowels: number;
}

const EMPTY_TALLY: Tally = { score: 0, letters: 0, strikes: 0, solved: 0, vowels: 0 };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function shortDate(iso: string): string {
  const parts = iso.split('-').map(Number);
  return `${MONTHS[(parts[1] ?? 1) - 1] ?? ''} ${parts[2] ?? ''}`.trim();
}

function playKindFor(mode: 'daily' | 'trio', date: string, today: string): PhraseKind {
  if (mode === 'trio') return 'trio';
  return date === today ? 'daily' : 'archive';
}

function storageKeyFor(kind: PhraseKind, date: string): string {
  if (kind === 'trio') return trioKey(date);
  if (kind === 'archive') return archiveKey(date);
  return dailyKey(date);
}

function openingStatus(free: string[]): string {
  const cost = 'Call a consonant. Vowels cost 1 coin.';
  if (!free.length) return cost;
  return `Free ${free.join(', ')}. ${cost}`;
}

function priced(session: PhraseSession): PhraseSession {
  if (session.status === 'failed') return { ...session, score: 0 };
  return { ...session, score: potentialScore(session) };
}

interface Boot {
  session: PhraseSession;
  index: number;
  tally: Tally;
  remainingMs: number;
  resumeElapsedMs: number;
  phase: Phase;
  ended: boolean;
  level: DifficultyId;
  phrases: PhraseRecap[];
}

function upsertPhrase(lines: PhraseRecap[], line: PhraseRecap): PhraseRecap[] {
  return [...lines.filter((item) => item.text !== line.text), line];
}

function boot(mode: 'daily' | 'trio', date: string, today: string, puzzles: PhrasePuzzle[]): Boot {
  const kind = playKindFor(mode, date, today);
  const key = storageKeyFor(kind, date);
  const loaded = loadPhraseProgress();
  const opener = puzzles[0];
  const freshLevel = difficultyForDate(date);
  const freshFree = opener ? freeRevealLetters(opener.answer, FREE_REVEAL_COUNT[freshLevel]) : [];
  const fresh: Boot = {
    session: blankSession(opener?.id ?? 'phrase', freshFree),
    index: 0,
    tally: EMPTY_TALLY,
    remainingMs: TRIO_MS,
    resumeElapsedMs: 0,
    phase: 'play',
    ended: false,
    level: freshLevel,
    phrases: [],
  };
  const failed = loaded.clears[key];
  if (failed?.outcome === 'failed' && opener) {
    return {
      ...fresh,
      session: priced({
        ...fresh.session,
        status: 'failed',
        strikes: failed.strikes,
        vowelsBought: failed.vowelsBought,
      }),
      tally: {
        score: 0,
        letters: failed.lettersUsed,
        strikes: failed.strikes,
        solved: 0,
        vowels: failed.vowelsBought,
      },
      phase: 'failed',
      ended: true,
      phrases: failed.phrases ?? [],
    };
  }
  const active = loaded.actives[key] ?? (kind === 'archive' ? loaded.actives[dailyKey(date)] : undefined);
  if (!active) return fresh;
  const index = kind === 'trio' ? Math.min(puzzles.length - 1, active.trioIndex) : 0;
  const puzzle = puzzles[index];
  if (!puzzle || active.puzzleId !== puzzle.id) return fresh;
  const level = resumeDifficulty(kind, date, active.level, true);
  const free = freeRevealLetters(puzzle.answer, FREE_REVEAL_COUNT[level]);
  return {
    session: priced({ ...sessionFromRun(active), free }),
    index,
    tally: {
      score: active.trioScore,
      letters: active.trioLetters,
      strikes: active.trioStrikes,
      solved: active.trioSolved,
      vowels: active.trioVowels,
    },
    remainingMs: kind === 'trio' ? Math.max(0, TRIO_MS - active.elapsedMs) : TRIO_MS,
    resumeElapsedMs: kind === 'trio' ? 0 : active.elapsedMs,
    phase: 'play',
    ended: false,
    level,
    phrases: active.trioPhrases ?? [],
  };
}

function clearState(clear: PhraseClear | undefined): ClearState {
  if (!clear) return 'open';
  return clear.outcome === 'failed' ? 'failed' : 'solved';
}

export function PhrasePlay({
  mode,
  date,
  today,
  hasPlus,
  commerceEnabled = false,
  haptics,
  reduceMotion,
  onBack,
  onArchive,
  onPlayTarget,
  onHome,
}: PhrasePlayProps) {
  const puzzles = useMemo(
    () => (mode === 'trio' ? trioForDate(date) : [puzzleForDate(date)]),
    [mode, date],
  );
  const playKind = playKindFor(mode, date, today);
  const started = useRef(boot(mode, date, today, puzzles)).current;
  const level = started.level;
  const [index, setIndex] = useState(started.index);
  const [session, setSession] = useState<PhraseSession>(started.session);
  const [tally, setTally] = useState<Tally>(started.tally);
  const [phase, setPhase] = useState<Phase>(started.phase);
  const [status, setStatus] = useState(openingStatus(started.session.free));
  const [shake, setShake] = useState(false);
  const [remaining, setRemaining] = useState(started.remainingMs);
  const [personalBest, setPersonalBest] = useState(false);
  const [milestoneNote, setMilestoneNote] = useState('');
  const [phraseLines, setPhraseLines] = useState<PhraseRecap[]>(started.phrases);
  const [largeKeys] = useState(() => loadPhrasePrefs().largeKeys);
  const help = useHowToIntro('phrase');
  const pauseStartedRef = useRef<number | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const sessionRef = useRef(session);
  const tallyRef = useRef(tally);
  const indexRef = useRef(index);
  const phaseRef = useRef(phase);
  const endedRef = useRef(started.ended);
  const phrasesRef = useRef<PhraseRecap[]>(started.phrases);
  const startedAtRef = useRef(
    Date.now() - (mode === 'trio' ? TRIO_MS - started.remainingMs : started.resumeElapsedMs),
  );
  const puzzle = puzzles[index] ?? puzzles[0];
  const puzzleRef = useRef(puzzle);
  sessionRef.current = session;
  tallyRef.current = tally;
  indexRef.current = index;
  phaseRef.current = phase;
  puzzleRef.current = puzzle;

  const layout = useMemo(() => (puzzle ? layoutPhrase(puzzle.answer) : null), [puzzle]);
  const storageKey = storageKeyFor(playKind, date);

  const buzz = (kind: string) => {
    const style = kind === 'solved' ? 'success' : kind === 'hit' ? 'light' : 'medium';
    triggerHaptic(haptics, style);
  };

  const elapsed = () => {
    const raw = Math.max(0, Date.now() - startedAtRef.current);
    return mode === 'trio' ? Math.min(TRIO_MS, raw) : raw;
  };

  const persist = (next: PhraseSession, nextIndex = indexRef.current, nextTally = tallyRef.current) => {
    if (endedRef.current) return;
    const run: PhraseRun = runFromSession(storageKey, playKind, next, {
      elapsedMs: elapsed(),
      trioIndex: nextIndex,
      trioScore: nextTally.score,
      trioLetters: nextTally.letters,
      trioStrikes: nextTally.strikes,
      trioSolved: nextTally.solved,
      trioVowels: nextTally.vowels,
      level,
      trioPhrases: phrasesRef.current,
    });
    let state = withActive(loadPhraseProgress(), run);
    if (playKind === 'archive') state = withoutActive(state, dailyKey(date));
    savePhraseProgress(state);
  };

  const trioLines = (): PhraseRecap[] => {
    const current = puzzleRef.current;
    const seeded = current
      ? upsertPhrase(phrasesRef.current, { text: current.answer, letters: lettersCalled(sessionRef.current) })
      : phrasesRef.current;
    const called = new Map(seeded.map((line) => [line.text, line.letters]));
    return puzzles.map((item) => ({ text: item.answer, letters: called.get(item.answer) ?? 0 }));
  };

  const saveTrio = (kind: 'solved' | 'failed' | 'time', finalTally: Tally) => {
    if (endedRef.current) return;
    endedRef.current = true;
    const state = loadPhraseProgress();
    const before = phraseMilestones(state);
    const bonus = kind === 'solved' && finalTally.solved >= TRIO_SIZE
      ? trioTimeBonus(true, Math.max(0, TRIO_MS - elapsed()))
      : 0;
    const shown = { ...finalTally, score: finalTally.score + bonus };
    const outcome = shown.solved > 0 ? 'solved' as const : 'failed' as const;
    const lines = trioLines();
    phrasesRef.current = lines;
    setPhraseLines(lines);
    const nextState = finishPhraseSession(state, storageKey, {
      score: outcome === 'failed' ? 0 : shown.score,
      lettersUsed: shown.letters,
      strikes: shown.strikes,
      vowelsBought: shown.vowels,
      completedAt: Date.now(),
      outcome,
      timeMs: elapsed(),
      phrases: lines,
    }, 'trio');
    savePhraseProgress(nextState);
    if (outcome === 'solved') setMilestoneNote(freshMilestoneNote(before, phraseMilestones(nextState)));
    setTally(shown);
    setPhase(kind);
  };

  const finishRun = (next: PhraseSession) => {
    if (endedRef.current) return;
    endedRef.current = true;
    const state = loadPhraseProgress();
    const before = phraseMilestones(state);
    const solved = next.status === 'solved';
    const shownLetters = lettersCalled(next);
    const clear = {
      score: solved ? next.score : 0,
      lettersUsed: lettersUsed(next),
      strikes: next.strikes,
      vowelsBought: next.vowelsBought,
      completedAt: Date.now(),
      outcome: solved ? 'solved' as const : 'failed' as const,
      timeMs: elapsed(),
    };
    let nextState = finishPhraseSession(state, storageKey, clear, playKind === 'archive' ? 'archive' : 'daily');
    if (playKind === 'archive') nextState = withoutActive(nextState, dailyKey(date));
    savePhraseProgress(nextState);
    if (solved && playKind === 'daily') setPersonalBest(newPersonalBests(state.stats, nextState.stats).length > 0);
    if (solved) setMilestoneNote(freshMilestoneNote(before, phraseMilestones(nextState)));
    setTally({
      score: clear.score,
      letters: shownLetters,
      strikes: clear.strikes,
      solved: solved ? 1 : 0,
      vowels: clear.vowelsBought,
    });
    setPhase(solved ? 'solved' : 'failed');
  };

  const onSolved = (next: PhraseSession, keepStatus = false) => {
    sessionRef.current = next;
    setSession(next);
    if (!keepStatus) setStatus('Solved.');
    buzz('solved');
    if (mode === 'daily') {
      finishRun(next);
      return;
    }
    const answer = puzzleRef.current?.answer ?? '';
    if (answer) {
      phrasesRef.current = upsertPhrase(phrasesRef.current, { text: answer, letters: lettersCalled(next) });
    }
    const nextTally: Tally = {
      score: tallyRef.current.score + next.score,
      letters: tallyRef.current.letters + lettersCalled(next),
      strikes: tallyRef.current.strikes + next.strikes,
      solved: tallyRef.current.solved + 1,
      vowels: tallyRef.current.vowels + next.vowelsBought,
    };
    tallyRef.current = nextTally;
    setTally(nextTally);
    if (indexRef.current + 1 >= puzzles.length) {
      saveTrio('solved', nextTally);
      return;
    }
    const nextIndex = indexRef.current + 1;
    indexRef.current = nextIndex;
    const nextPuzzle = puzzles[nextIndex];
    const fresh = blankSession(
      nextPuzzle?.id ?? 'phrase',
      nextPuzzle ? freeRevealLetters(nextPuzzle.answer, FREE_REVEAL_COUNT[level]) : [],
    );
    setIndex(nextIndex);
    setSession(fresh);
    setStatus(openingStatus(fresh.free));
    persist(fresh, nextIndex, nextTally);
  };

  const onFailed = (next: PhraseSession) => {
    sessionRef.current = next;
    setSession(next);
    setStatus('Out of strikes.');
    setShake(true);
    buzz('failed');
    if (mode === 'daily') finishRun(next);
    else saveTrio('failed', tallyRef.current);
  };

  const handleLetter = (raw: string) => {
    if (endedRef.current || phaseRef.current !== 'play') return;
    const current = sessionRef.current;
    const answer = puzzleRef.current?.answer ?? '';
    if (current.solving) {
      const next = typeSolveLetter(current, answer, raw);
      if (next === current) return;
      setSession(next);
      persist(next);
      return;
    }
    const result = callLetter(current, answer, raw);
    if (result.kind === 'ignore') return;
    if (result.kind === 'broke') {
      setStatus(callPrompt(result, answer));
      return;
    }
    setSession(result.session);
    setStatus(callPrompt(result, answer));
    if (result.kind === 'miss') {
      setShake(true);
      buzz('miss');
    } else if (result.kind === 'hit') {
      buzz('hit');
    }
    if (result.kind === 'solved') onSolved(result.session, true);
    else if (result.kind === 'failed') onFailed(result.session);
    else persist(result.session);
  };

  const handleCheck = () => {
    if (endedRef.current || phaseRef.current !== 'play' || !sessionRef.current.solving) return;
    const result = submitSolve(sessionRef.current, puzzleRef.current?.answer ?? '');
    if (result.kind === 'incomplete') {
      setStatus(solvePrompt('incomplete'));
      return;
    }
    if (result.kind === 'wrong') {
      setSession(result.session);
      setShake(true);
      buzz('miss');
      setStatus(solvePrompt('wrong'));
      persist(result.session);
      return;
    }
    if (result.kind === 'solved') onSolved(result.session);
    else onFailed(result.session);
  };

  const handleCancel = () => {
    if (!sessionRef.current.solving || phaseRef.current !== 'play') return;
    const next = cancelSolve(sessionRef.current);
    setSession(next);
    setStatus(openingStatus(next.free));
    persist(next);
  };

  const handleBackspace = () => {
    if (!sessionRef.current.solving || phaseRef.current !== 'play') return;
    const next = backspaceSolve(sessionRef.current);
    if (next === sessionRef.current) return;
    setSession(next);
    persist(next);
  };

  const handleSolve = () => {
    if (endedRef.current || phaseRef.current !== 'play' || sessionRef.current.solving) return;
    const next = beginSolve(sessionRef.current);
    setSession(next);
    setStatus('Type the phrase, then check.');
    persist(next);
    rootRef.current?.focus();
  };

  const actionsRef = useRef({
    letter: handleLetter,
    check: handleCheck,
    cancel: handleCancel,
    backspace: handleBackspace,
  });
  actionsRef.current = {
    letter: handleLetter,
    check: handleCheck,
    cancel: handleCancel,
    backspace: handleBackspace,
  };

  useEffect(() => {
    if (help.open) {
      if (pauseStartedRef.current == null) pauseStartedRef.current = Date.now();
      return;
    }
    if (pauseStartedRef.current != null) {
      startedAtRef.current += Date.now() - pauseStartedRef.current;
      pauseStartedRef.current = null;
    }
  }, [help.open]);

  useEffect(() => {
    if (help.open || phase !== 'play') return;
    rootRef.current?.focus({ preventScroll: true });
  }, [phase, puzzle?.id, help.open]);

  useEffect(() => {
    if (!shake) return;
    const id = window.setTimeout(() => setShake(false), 340);
    return () => window.clearTimeout(id);
  }, [shake]);

  useEffect(() => {
    if (mode !== 'trio') return;
    const tick = () => {
      if (endedRef.current || phaseRef.current !== 'play' || help.openRef.current || pauseStartedRef.current != null) return;
      const left = Math.max(0, TRIO_MS - (Date.now() - startedAtRef.current));
      if (left <= 0) {
        setRemaining(0);
        setStatus('Time is up.');
        saveTrio('time', tallyRef.current);
        return;
      }
      setRemaining((prev) => (Math.floor(prev / 1000) === Math.floor(left / 1000) ? prev : left));
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [mode, date]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (help.openRef.current) return;
      if (endedRef.current || phaseRef.current !== 'play') return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target : null;
      const onControl = Boolean(target?.closest('button, a, input, textarea, select'));
      const onKeypad = Boolean(target?.closest('.pf-keys'));
      if (event.key === 'Escape') {
        if (sessionRef.current.solving) {
          event.preventDefault();
          actionsRef.current.cancel();
        }
        return;
      }
      if (event.key === 'Enter') {
        if (onControl) return;
        if (sessionRef.current.solving) {
          event.preventDefault();
          actionsRef.current.check();
        }
        return;
      }
      if (event.key === ' ') {
        if (!onControl) event.preventDefault();
        return;
      }
      if (event.key === 'Backspace') {
        if (onControl && !onKeypad) return;
        if (sessionRef.current.solving) {
          event.preventDefault();
          actionsRef.current.backspace();
        }
        return;
      }
      if (/^[a-zA-Z]$/.test(event.key)) {
        if (onControl && !onKeypad) return;
        event.preventDefault();
        actionsRef.current.letter(event.key);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!puzzle || !layout) return null;

  const revealed = revealedLetters(session);
  const revealAll = phase !== 'play' || session.status !== 'playing';
  const vowelsLeft = Math.max(0, VOWEL_BUDGET - session.vowelsBought);
  const strikesLeft = Math.max(0, MAX_STRIKES - session.strikes);
  const levelLabel = DIFFICULTY_LABEL[level];
  const kicker = mode === 'trio'
    ? `${index + 1} of ${TRIO_SIZE} · ${formatTime(remaining)} · ${levelLabel}`
    : `Phrase Flip · ${levelLabel}`;
  const showScore = mode === 'trio' && phase !== 'play' ? tally.score : session.score;
  const cardLetters = phase !== 'play' ? tally.letters : lettersUsed(session);
  const cardStrikes = phase !== 'play' && (mode === 'trio' || phase === 'failed') ? tally.strikes : session.strikes;
  const label = mode === 'trio' ? 'Trio' : date === today ? 'Daily' : shortDate(date);
  const progress = phase === 'play' ? null : loadPhraseProgress();
  const another = !progress || !onPlayTarget
    ? null
    : nextPhrasePlay({
        today,
        date,
        mode,
        hasPlus,
        commerceEnabled,
        dailyState: (item) => {
          const clear = item === today
            ? progress.clears[dailyKey(item)]
            : progress.clears[archiveKey(item)] ?? progress.clears[dailyKey(item)];
          return clearState(clear);
        },
        trioState: (item) => clearState(progress.clears[trioKey(item)]),
      });
  const shownCalled = { ...session.called };
  for (const letter of session.free) {
    if (!shownCalled[letter]) shownCalled[letter] = 'hit';
  }

  return (
    <div
      ref={rootRef}
      className={`pf-play${largeKeys ? ' pf-large-keys' : ''}`}
      tabIndex={-1}
      data-pf-play
      data-pf-mode={mode}
      data-pf-done={phase === 'play' ? '0' : '1'}
      data-pf-solving={session.solving ? '1' : '0'}
      {...(phase !== 'play' || help.open ? { inert: '' as const } : {})}
    >
      <header className="pf-brand home-brand">
        <div className="home-brand-mark">
          <LogoMark size={32} />
          <div>
            <p className="home-brand-name display-font">{APP_NAME}</p>
            <p className="home-brand-welcome">Phrase Flip</p>
          </div>
        </div>
      </header>
      <div className="pf-stage">
        <section className="pf-board-card panel-card" aria-label="Phrase board">
          <header className="pf-top">
            <button
              type="button"
              className="btn-icon-only"
              aria-label="Back to puzzles"
              onClick={() => {
                if (phaseRef.current === 'play') persist(sessionRef.current);
                onBack();
              }}
            >
              <IconBack />
            </button>
            <div className="pf-top-copy">
              <p className="pf-kicker" data-pf-difficulty={level}>{kicker}</p>
              <h1 className="pf-category display-font">{CATEGORY_LABEL[puzzle.category]}</h1>
            </div>
            <p className="pf-score" data-pf-score={showScore} aria-label={`Score ${showScore}`}>{showScore}</p>
            <HowToButton open={help.open} onClick={help.show} buttonRef={help.buttonRef} />
          </header>
          <PhraseBoard
            key={puzzle.id}
            layout={layout}
            category={CATEGORY_LABEL[puzzle.category]}
            revealed={revealed}
            guess={session.solving ? session.guess : ''}
            revealAll={revealAll}
            shake={shake}
            reduceMotion={reduceMotion}
          />
        </section>
        <section className="pf-side-card panel-card" aria-label="Letter controls">
          <div className="pf-meters">
            <div className="pf-strikes" data-pf-strikes={strikesLeft}>
              <b className="pf-meter-label">{strikesLeftLabel(strikesLeft)}</b>
              <span className="pf-pips" aria-hidden="true">
                {Array.from({ length: MAX_STRIKES }, (_, pip) => (
                  <span key={pip} className={pip < session.strikes ? 'is-out' : ''} />
                ))}
              </span>
            </div>
            <div className="pf-vowels" data-pf-vowels={vowelsLeft}>
              <b className="pf-meter-label">{vowelCoinsLabel(vowelsLeft)}</b>
              <span className="pf-pips" aria-hidden="true">
                {Array.from({ length: VOWEL_BUDGET }, (_, pip) => (
                  <span key={pip} className={pip < vowelsLeft ? 'is-left' : 'is-spent'} />
                ))}
              </span>
            </div>
          </div>
          <div className="pf-hint-solve">
          <p className={`pf-status is-${phraseStatusTone(status)}`} data-pf-status role="status" aria-live="polite" aria-atomic="true">
            {status}
          </p>
          <div className="pf-actions">
            {session.solving ? (
              <>
                <button type="button" className="btn btn-primary pf-action" data-pf-check onClick={handleCheck}>Check</button>
                <button type="button" className="btn btn-glass pf-action" data-pf-cancel onClick={handleCancel}>Cancel</button>
              </>
            ) : (
              <button type="button" className="btn btn-primary pf-action" data-pf-solve onClick={handleSolve} disabled={phase !== 'play'}>
                {solveNowLabel(session.score)}
              </button>
            )}
          </div>
          </div>
          <PhraseKeyboard
            called={shownCalled}
            solving={session.solving}
            vowelsLeft={vowelsLeft}
            locked={phase !== 'play'}
            onLetter={handleLetter}
            onBackspace={handleBackspace}
          />
        </section>
      </div>
      {phase !== 'play' && (
        <PhraseComplete
          date={today}
          label={label}
          outcome={phase}
          score={phase === 'failed' && tally.solved === 0 ? 0 : showScore}
          letters={cardLetters}
          strikes={cardStrikes}
          phrase={puzzle.answer}
          phrases={mode === 'trio' ? phraseLines : undefined}
          hasPlus={hasPlus}
          personalBest={personalBest}
          milestoneNote={milestoneNote}
          revealRatio={puzzle ? revealPercent(puzzle.answer, session) : 0}
          reduceMotion={reduceMotion}
          onArchive={onArchive}
          onPlayAnother={another && onPlayTarget ? () => onPlayTarget(another.date, another.mode) : undefined}
          onHome={onHome}
        />
      )}
      {help.open && <HowToPlay game="phrase" onClose={help.close} />}
    </div>
  );
}
