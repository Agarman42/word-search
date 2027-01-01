import { getDailyNumber } from '../daily';
import { addDaysToDateString } from '../rng';
import { TRIO_SIZE, type PhrasePuzzle } from './model';
import { PUZZLES } from './puzzles';

export const ARCHIVE_DAYS = PUZZLES.length;

export function puzzleIndexForDate(date: string): number {
  const count = PUZZLES.length;
  const n = getDailyNumber(date);
  return ((n % count) + count) % count;
}

export function puzzleForDate(date: string): PhrasePuzzle {
  return PUZZLES[puzzleIndexForDate(date)];
}

export function trioForDate(date: string): PhrasePuzzle[] {
  const daily = puzzleIndexForDate(date);
  const out: PhrasePuzzle[] = [];
  let step = 1;
  while (out.length < TRIO_SIZE && step < PUZZLES.length + 2) {
    out.push(PUZZLES[(daily + step) % PUZZLES.length]);
    step += 1;
  }
  return out;
}

export function archiveDates(today: string, days = ARCHIVE_DAYS): string[] {
  return Array.from({ length: days }, (_, index) => addDaysToDateString(today, -index));
}
