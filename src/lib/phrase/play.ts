import { answerLetters } from './layout';
import {
  MAX_STRIKES,
  VOWEL_BUDGET,
  isVowel,
  type PhraseSession,
  type PhraseStatus,
} from './model';
import { potentialScore } from './score';

export type CallKind = 'ignore' | 'hit' | 'miss' | 'broke' | 'solved' | 'failed';

export interface CallResult {
  session: PhraseSession;
  kind: CallKind;
  letter: string;
  count: number;
  vowel: boolean;
}

export interface SolveResult {
  session: PhraseSession;
  kind: 'incomplete' | 'wrong' | 'solved' | 'failed';
}

export function blankSession(puzzleId: string, free: string[] = []): PhraseSession {
  const session: PhraseSession = {
    puzzleId,
    called: {},
    free,
    vowelsBought: 0,
    strikes: 0,
    solving: false,
    guess: '',
    status: 'playing',
    score: 0,
  };
  return { ...session, score: potentialScore(session) };
}

function withScore(session: PhraseSession, status: PhraseStatus = session.status): PhraseSession {
  const next = { ...session, status };
  return { ...next, score: potentialScore(next) };
}

export function revealedLetters(session: PhraseSession): Set<string> {
  const open = new Set(session.free);
  for (const [letter, mark] of Object.entries(session.called)) {
    if (mark === 'hit') open.add(letter);
  }
  return open;
}

export function letterCount(answer: string, letter: string): number {
  return answerLetters(answer).filter((item) => item === letter).length;
}

export function remainingLetters(answer: string, session: PhraseSession): string[] {
  const open = revealedLetters(session);
  return answerLetters(answer).filter((letter) => !open.has(letter));
}

function allRevealed(answer: string, session: PhraseSession): boolean {
  return remainingLetters(answer, session).length === 0;
}

export function callLetter(session: PhraseSession, answer: string, raw: string): CallResult {
  const letter = raw.toUpperCase();
  const vowel = isVowel(letter);
  if (
    session.status !== 'playing' ||
    session.solving ||
    !/^[A-Z]$/.test(letter) ||
    session.called[letter] ||
    session.free.includes(letter)
  ) {
    return { session, kind: 'ignore', letter, count: 0, vowel };
  }
  if (vowel && session.vowelsBought >= VOWEL_BUDGET) {
    return { session, kind: 'broke', letter, count: 0, vowel };
  }
  const count = letterCount(answer, letter);
  const called = { ...session.called, [letter]: count > 0 ? 'hit' as const : 'miss' as const };
  let next = withScore({
    ...session,
    called,
    vowelsBought: session.vowelsBought + (vowel ? 1 : 0),
    strikes: session.strikes + (count > 0 ? 0 : 1),
    guess: '',
  });
  if (count > 0 && allRevealed(answer, next)) {
    next = withScore({ ...next, solving: false, status: 'solved' });
    return { session: next, kind: 'solved', letter, count, vowel };
  }
  if (count === 0 && next.strikes >= MAX_STRIKES) {
    next = withScore({ ...next, solving: false, status: 'failed' });
    return { session: next, kind: 'failed', letter, count, vowel };
  }
  return { session: next, kind: count > 0 ? 'hit' : 'miss', letter, count, vowel };
}

export function beginSolve(session: PhraseSession): PhraseSession {
  if (session.status !== 'playing') return session;
  return { ...session, solving: true, guess: '' };
}

export function cancelSolve(session: PhraseSession): PhraseSession {
  if (!session.solving) return session;
  return { ...session, solving: false, guess: '' };
}

export function typeSolveLetter(session: PhraseSession, answer: string, raw: string): PhraseSession {
  const letter = raw.toUpperCase();
  if (!session.solving || session.status !== 'playing' || !/^[A-Z]$/.test(letter)) return session;
  if (session.called[letter] === 'hit' || session.free.includes(letter)) return session;
  const room = remainingLetters(answer, session).length;
  if (session.guess.length >= room) return session;
  return { ...session, guess: session.guess + letter };
}

export function backspaceSolve(session: PhraseSession): PhraseSession {
  if (!session.solving || session.guess.length === 0) return session;
  return { ...session, guess: session.guess.slice(0, -1) };
}

export function submitSolve(session: PhraseSession, answer: string): SolveResult {
  if (!session.solving || session.status !== 'playing') return { session, kind: 'incomplete' };
  const needed = remainingLetters(answer, session);
  if (session.guess.length < needed.length) return { session, kind: 'incomplete' };
  if (session.guess === needed.join('')) {
    const solved = withScore({ ...session, solving: false, guess: '', status: 'solved' });
    return { session: solved, kind: 'solved' };
  }
  const strikes = session.strikes + 1;
  const failed = strikes >= MAX_STRIKES;
  const next = withScore({
    ...session,
    strikes,
    guess: '',
    solving: false,
    status: failed ? 'failed' : 'playing',
  });
  return { session: next, kind: failed ? 'failed' : 'wrong' };
}
