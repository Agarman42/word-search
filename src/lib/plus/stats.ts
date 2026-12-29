import type { Stats } from '../../types';
import { addDaysToDateString, todayString } from '../rng';

export interface PlusStatsSummary {
  dailyRate30: number;
  dailiesSolved30: number;
  averageDailyMs: number | null;
  favoriteCategory: string | null;
  accuracy: number;
}

export function getPlusStatsSummary(stats: Stats, today: string = todayString()): PlusStatsSummary {
  const windowStart = addDaysToDateString(today, -29);
  const solved = stats.completedDailyDates.filter((date) => date >= windowStart && date <= today);
  const times = solved
    .map((date) => stats.dailyResults?.[date]?.timeMs)
    .filter((ms): ms is number => typeof ms === 'number');
  const averageDailyMs = times.length
    ? Math.round(times.reduce((sum, ms) => sum + ms, 0) / times.length)
    : null;

  let favoriteCategory: string | null = null;
  let bestCount = 0;
  for (const [category, count] of Object.entries(stats.categoryCompletions)) {
    if ((count ?? 0) > bestCount) {
      bestCount = count ?? 0;
      favoriteCategory = category;
    }
  }

  const attempts = stats.totalWordsFound + stats.totalWrongAttempts;
  const accuracy = attempts > 0 ? Math.round((stats.totalWordsFound / attempts) * 100) : 100;

  return {
    dailyRate30: Math.round((solved.length / 30) * 100),
    dailiesSolved30: solved.length,
    averageDailyMs,
    favoriteCategory,
    accuracy,
  };
}
