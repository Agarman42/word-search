import { getDailyNumber } from '../daily';
import { addDaysToDateString } from '../rng';
import type { BuiltPuzzle } from './model';
import { PUZZLES } from './puzzles';

export const ARCHIVE_DAYS = PUZZLES.length;

export function puzzleIndexForDate(date: string): number {
  const count = PUZZLES.length;
  const n = getDailyNumber(date);
  return ((n % count) + count) % count;
}

export function puzzleForDate(date: string): BuiltPuzzle {
  return PUZZLES[puzzleIndexForDate(date)];
}

export function archiveDates(today: string, days = ARCHIVE_DAYS): string[] {
  return Array.from({ length: days }, (_, index) => addDaysToDateString(today, -index));
}
