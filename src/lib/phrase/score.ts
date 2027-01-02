import { answerLetters } from './layout';
import {
  SCORE_BASE,
  SCORE_CLEAN_BONUS,
  SCORE_CONSONANT,
  SCORE_STRIKE,
  SCORE_VOWEL,
  SCORE_VOWEL_BONUS,
  type PhraseSession,
} from './model';

export function consonantHits(session: Pick<PhraseSession, 'called'>): number {
  return Object.entries(session.called).filter(([letter, mark]) => mark === 'hit' && !'AEIOU'.includes(letter)).length;
}

export function lettersUsed(session: Pick<PhraseSession, 'called'>): number {
  return Object.values(session.called).filter((mark) => mark === 'hit').length;
}

function knownLetters(session: Pick<PhraseSession, 'called' | 'free'>): Set<string> {
  const known = new Set(session.free);
  for (const [letter, mark] of Object.entries(session.called)) {
    if (mark === 'hit') known.add(letter);
  }
  return known;
}

/** Calls the player made, plus letters they typed to finish a solve. Free letters stay free. */
export function lettersCalled(answer: string, session: Pick<PhraseSession, 'called' | 'free' | 'status'>): number {
  const calls = Object.keys(session.called).length;
  if (session.status !== 'solved') return calls;
  const known = knownLetters(session);
  const typed = answerLetters(answer).filter((letter) => !known.has(letter)).length;
  return calls + typed;
}

/** Share of answer letters already open, from 0 to 100. */
export function revealPercent(answer: string, session: Pick<PhraseSession, 'called' | 'free'>): number {
  const letters = answerLetters(answer);
  if (letters.length === 0) return 0;
  const known = knownLetters(session);
  const open = letters.filter((letter) => known.has(letter)).length;
  return Math.round((open / letters.length) * 100);
}

/** Loss headline. "So close" is only for a board more than 70% open. */
export function lossHeadline(percent: number): string {
  if (percent > 70) return 'So close';
  if (percent >= 40) return 'Keep at it';
  return 'Not this time';
}

/** Higher when the solve uses fewer called letters, fewer vowel coins, and fewer strikes. */
export function potentialScore(session: Pick<PhraseSession, 'called' | 'vowelsBought' | 'strikes' | 'status'>): number {
  if (session.status === 'failed') return 0;
  const raw =
    SCORE_BASE -
    consonantHits(session) * SCORE_CONSONANT -
    session.vowelsBought * SCORE_VOWEL -
    session.strikes * SCORE_STRIKE;
  let bonus = raw;
  if (session.strikes === 0) bonus += SCORE_CLEAN_BONUS;
  if (session.vowelsBought === 0) bonus += SCORE_VOWEL_BONUS;
  return Math.max(0, bonus);
}

export function trioTimeBonus(solvedAll: boolean, remainingMs: number): number {
  if (!solvedAll || remainingMs <= 0) return 0;
  return Math.floor(remainingMs / 1000) * 2;
}

/** Live points if the player solves before calling another consonant. */
export function solveNowLabel(score: number): string {
  const gain = Math.max(0, Math.floor(score));
  return `Solve now: +${gain}`;
}
