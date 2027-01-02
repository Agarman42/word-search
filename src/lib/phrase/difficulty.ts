import { isVowel, type PhrasePuzzle } from './model';

export const DIFFICULTY_IDS = ['easy', 'casual', 'moderate', 'tricky', 'hard', 'tough', 'expert'] as const;

export type DifficultyId = (typeof DIFFICULTY_IDS)[number];

export const DIFFICULTY_LABEL: Record<DifficultyId, string> = {
  easy: 'Easy',
  casual: 'Casual',
  moderate: 'Moderate',
  tricky: 'Tricky',
  hard: 'Hard',
  tough: 'Tough',
  expert: 'Expert',
};

/** Monday opens the most letters. Sunday opens none. */
export const FREE_REVEAL_COUNT: Record<DifficultyId, number> = {
  easy: 3,
  casual: 2,
  moderate: 2,
  tricky: 1,
  hard: 1,
  tough: 1,
  expert: 0,
};

const RARE = new Set(['J', 'Q', 'X', 'Z', 'K', 'V']);

export function weekdayIndex(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  const utc = new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1));
  const sunday = utc.getUTCDay();
  return sunday === 0 ? 6 : sunday - 1;
}

export function difficultyForDate(date: string): DifficultyId {
  return DIFFICULTY_IDS[weekdayIndex(date)] ?? 'moderate';
}

/**
 * New games follow the weekday ramp. An in-progress Trio from before the ramp
 * has no saved level and stays Moderate, so a resume does not change its free letters.
 */
export function resumeDifficulty(
  kind: 'daily' | 'archive' | 'trio',
  date: string,
  saved: string | undefined,
  hasActive: boolean,
): DifficultyId {
  if (saved && (DIFFICULTY_IDS as readonly string[]).includes(saved)) return saved as DifficultyId;
  if (kind === 'trio' && hasActive) return 'moderate';
  return difficultyForDate(date);
}

export function phraseWeight(answer: string): number {
  const letters = answer.replace(/[^A-Z]/g, '');
  const words = answer.split(' ').filter(Boolean).length;
  let rare = 0;
  for (const letter of letters) if (RARE.has(letter)) rare += 1;
  return letters.length * 2 + words * 4 + rare * 10;
}

/** Seven bands, Monday first, ordered from short common phrases to long rare ones. */
export function difficultyBands(puzzles: PhrasePuzzle[]): PhrasePuzzle[][] {
  const sorted = [...puzzles].sort((a, b) => phraseWeight(a.answer) - phraseWeight(b.answer) || a.id.localeCompare(b.id));
  const bands: PhrasePuzzle[][] = Array.from({ length: 7 }, () => []);
  sorted.forEach((puzzle, index) => {
    const band = Math.min(6, Math.floor((index * 7) / sorted.length));
    bands[band].push(puzzle);
  });
  return bands;
}

/**
 * Consonants shown before the first call.
 * At least two different letters stay hidden, so the opening never solves the puzzle.
 */
export function freeRevealLetters(answer: string, count: number): string[] {
  const unique = [...new Set(answer.replace(/[^A-Z]/g, '').split(''))];
  const freq = new Map<string, number>();
  for (const letter of answer) {
    if (!/^[A-Z]$/.test(letter)) continue;
    freq.set(letter, (freq.get(letter) ?? 0) + 1);
  }
  const consonants = unique.filter((letter) => !isVowel(letter));
  consonants.sort((a, b) => (freq.get(b) ?? 0) - (freq.get(a) ?? 0) || a.localeCompare(b));
  const room = Math.max(0, unique.length - 2);
  return consonants.slice(0, Math.max(0, Math.min(count, room, consonants.length)));
}
