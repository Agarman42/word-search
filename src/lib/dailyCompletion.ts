import type { DailyResult, GameRecord, Stats } from '../types';
import { getDailyNumber } from './daily';
import { todayString } from './rng';

export function dailyDateFromRecord(dailyDate: string | undefined, completedAt: number): string {
  if (dailyDate && /^\d{4}-\d{2}-\d{2}$/.test(dailyDate)) return dailyDate;
  return todayString(new Date(completedAt));
}

export function isTodayDaily(dailyDate: string | undefined, today: string = todayString()): boolean {
  return (dailyDate ?? today) === today;
}

export function recordedDailyResult(record: GameRecord, dateStr: string): DailyResult {
  return {
    timeMs: record.timeMs,
    wrongAttempts: record.wrongAttempts,
    completedAt: record.completedAt,
    wordLengths: record.wordLengths ?? [],
    dailyNumber: getDailyNumber(dateStr),
    usedHint: !!record.usedHint,
    revealed: !!record.revealed,
  };
}

export function dailyResultHasShareFlags(result: DailyResult): boolean {
  return result.usedHint !== undefined || result.revealed !== undefined;
}

/** Copy hint and reveal from the recent game that produced this result. */
export function backfillDailyResultFlags(
  dateStr: string,
  result: DailyResult,
  recentGames: GameRecord[] | undefined,
): DailyResult {
  if (dailyResultHasShareFlags(result)) return result;
  const match = (recentGames ?? []).find((game) => {
    if (!game.isDaily) return false;
    if (game.completedAt !== result.completedAt) return false;
    return dailyDateFromRecord(game.dailyDate, game.completedAt) === dateStr;
  });
  if (!match || (match.usedHint === undefined && match.revealed === undefined)) return result;
  return {
    ...result,
    usedHint: !!match.usedHint,
    revealed: !!match.revealed,
  };
}

/** Record a finished daily date without treating archive catch-up as today's streak. */
export function markDailyDateComplete(stats: Stats, dateStr: string): Stats {
  if (stats.completedDailyDates.includes(dateStr)) return stats;
  return {
    ...stats,
    completedDailyDates: [...stats.completedDailyDates, dateStr],
  };
}
