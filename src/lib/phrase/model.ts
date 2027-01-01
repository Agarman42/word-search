export const BOARD_COLS = 14;
export const BOARD_ROWS = 4;
export const MAX_STRIKES = 5;
export const VOWEL_BUDGET = 3;
export const TRIO_SIZE = 3;
export const TRIO_MS = 180_000;
export const SCORE_BASE = 1000;
export const SCORE_CONSONANT = 30;
export const SCORE_VOWEL = 80;
export const SCORE_STRIKE = 100;

export const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);

export const PHRASE_CATEGORIES = [
  'phrase',
  'thing',
  'place',
  'person',
  'before-and-after',
  'food-and-drink',
  'rhyme-time',
  'same-letter',
  'movie-title',
] as const;

export type PhraseCategory = (typeof PHRASE_CATEGORIES)[number];

export const CATEGORY_LABEL: Record<PhraseCategory, string> = {
  phrase: 'Phrase',
  thing: 'Thing',
  place: 'Place',
  person: 'Person',
  'before-and-after': 'Before and After',
  'food-and-drink': 'Food and Drink',
  'rhyme-time': 'Rhyme Time',
  'same-letter': 'Same Letter',
  'movie-title': 'Movie Title',
};

export interface PhrasePuzzle {
  id: string;
  category: PhraseCategory;
  answer: string;
}

export type LetterMark = 'hit' | 'miss';

export type PhraseStatus = 'playing' | 'solved' | 'failed';

export interface PhraseSession {
  puzzleId: string;
  called: Record<string, LetterMark>;
  vowelsBought: number;
  strikes: number;
  solving: boolean;
  guess: string;
  status: PhraseStatus;
  score: number;
}

export function isVowel(letter: string): boolean {
  return VOWELS.has(letter);
}

export function puzzleId(answer: string): string {
  return answer.toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}
