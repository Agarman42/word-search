import { getDailyNumber } from '../daily';
import { addDaysToDateString } from '../rng';
import { difficultyBands, weekdayIndex } from './difficulty';
import { TRIO_SIZE, type PhrasePuzzle } from './model';
import { PUZZLES, TRIO_PUZZLES } from './puzzles';

export const ARCHIVE_DAYS = PUZZLES.length;

const DAILY_BANDS = difficultyBands(PUZZLES);

export function puzzleForDate(date: string): PhrasePuzzle {
  const band = DAILY_BANDS[weekdayIndex(date)] ?? DAILY_BANDS[0];
  const slot = Math.floor(getDailyNumber(date) / 7);
  const index = ((slot % band.length) + band.length) % band.length;
  return band[index];
}

export function trioForDate(date: string): PhrasePuzzle[] {
  const count = TRIO_PUZZLES.length;
  const start = ((getDailyNumber(date) % count) + count) % count;
  return Array.from({ length: TRIO_SIZE }, (_, step) => TRIO_PUZZLES[(start + step) % count]);
}

export function archiveDates(today: string, days = ARCHIVE_DAYS): string[] {
  return Array.from({ length: days }, (_, index) => addDaysToDateString(today, -index));
}
