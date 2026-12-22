import type { Stats } from '../types';
import { todayString } from './rng';

export function dailyDateFromRecord(dailyDate: string | undefined, completedAt: number): string {
  if (dailyDate && /^\d{4}-\d{2}-\d{2}$/.test(dailyDate)) return dailyDate;
  return todayString(new Date(completedAt));
}

export function isTodayDaily(dailyDate: string | undefined, today: string = todayString()): boolean {
  return (dailyDate ?? today) === today;
}

/** Record a finished daily date without treating archive catch-up as today's streak. */
export function markDailyDateComplete(stats: Stats, dateStr: string): Stats {
  if (stats.completedDailyDates.includes(dateStr)) return stats;
  return {
    ...stats,
    completedDailyDates: [...stats.completedDailyDates, dateStr],
  };
}
