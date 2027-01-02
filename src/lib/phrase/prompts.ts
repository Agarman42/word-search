import { MAX_STRIKES, VOWEL_BUDGET } from './model';
import { remainingLetters, type CallResult, type SolveResult } from './play';

export const OUT_OF_COINS = 'Out of coins. Know it? Tap Solve.';
export const WRONG_SOLVE_CONTINUE = 'Not quite. 1 strike. Keep going.';
export const NEARLY_FULL = 'Almost there. Tap Solve if you know it.';
export const NEARLY_FULL_LETTERS = 3;

export function strikesLeftLabel(left: number): string {
  const count = Math.max(0, left);
  return count === 1 ? '1 strike left' : `${count} strikes left`;
}

export function vowelCoinsLabel(left: number): string {
  const count = Math.max(0, left);
  return count === 1 ? '1 vowel coin left' : `${count} vowel coins left`;
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

export function callPrompt(result: CallResult, answer: string): string {
  const next = result.session;
  if (result.kind === 'failed') return 'Out of strikes.';
  if (result.kind === 'broke') return OUT_OF_COINS;
  const coinsLeft = Math.max(0, VOWEL_BUDGET - next.vowelsBought);
  if (next.status === 'playing' && result.vowel && coinsLeft === 0) return OUT_OF_COINS;
  if (result.kind === 'miss') {
    const strikes = Math.max(0, MAX_STRIKES - next.strikes);
    const coinNote = result.vowel ? ` ${plural(coinsLeft, 'coin')} left.` : '';
    return `No ${result.letter}.${coinNote} ${plural(strikes, 'strike')} left.`;
  }
  if (result.kind === 'hit' && next.status === 'playing') {
    const hidden = remainingLetters(answer, next).length;
    if (hidden > 0 && hidden <= NEARLY_FULL_LETTERS) return NEARLY_FULL;
  }
  if (result.kind === 'hit' || result.kind === 'solved') {
    const tiles = `${result.letter} flipped ${plural(result.count, 'tile')}.`;
    if (!result.vowel) return tiles;
    return `${tiles} ${plural(coinsLeft, 'coin')} left.`;
  }
  return '';
}

export function solvePrompt(kind: SolveResult['kind']): string {
  if (kind === 'wrong') return WRONG_SOLVE_CONTINUE;
  if (kind === 'incomplete') return 'Fill every blank, then check.';
  if (kind === 'failed') return 'Out of strikes.';
  if (kind === 'solved') return 'Solved.';
  return '';
}

export function phraseStatusTone(status: string): 'bad' | 'nudge' | 'good' {
  if (
    status.startsWith('No ') ||
    status.startsWith('Not ') ||
    status.startsWith('Out of strikes')
  ) {
    return 'bad';
  }
  if (status.startsWith('Out of coins') || status.startsWith('Almost')) return 'nudge';
  return 'good';
}
