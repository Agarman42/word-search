import type { Stats } from '../types';
import { addDaysToDateString, todayString } from './rng';

export const STREAK_FREEZE_RESTORE_DAYS = 3;

export function getStreakFreezes(stats: Stats): number {
  return stats.streakFreezes ?? 1;
}

export function getStreakFreezeRestore(stats: Stats): number {
  return stats.streakFreezeRestore ?? 0;
}

/** Streak the player still owns today, including a freeze-protected miss. */
export function getVisibleDailyStreak(stats: Stats, today = todayString()): number {
  if (!stats.lastDailyDate || stats.dailyStreak <= 0) return 0;
  if (stats.lastDailyDate === today) return stats.dailyStreak;
  if (stats.lastDailyDate === addDaysToDateString(today, -1)) return stats.dailyStreak;
  if (
    stats.lastDailyDate === addDaysToDateString(today, -2) &&
    getStreakFreezes(stats) > 0
  ) {
    return stats.dailyStreak;
  }
  return 0;
}

export function freezeWouldSaveStreak(stats: Stats, today = todayString()): boolean {
  return (
    !!stats.lastDailyDate &&
    stats.dailyStreak > 0 &&
    stats.lastDailyDate === addDaysToDateString(today, -2) &&
    getStreakFreezes(stats) > 0
  );
}

export function freezeSavedToday(stats: Stats, today = todayString()): boolean {
  return stats.lastStreakFreezeDate === today;
}

export function getStreakFreezeLabel(stats: Stats, today = todayString()): string {
  const freezes = getStreakFreezes(stats);
  if (freezeSavedToday(stats, today)) return 'Streak freeze saved your streak';
  if (freezeWouldSaveStreak(stats, today)) return 'Missed yesterday. A freeze will save this streak';
  if (freezes > 0) return '1 streak freeze ready';
  const left = Math.max(0, STREAK_FREEZE_RESTORE_DAYS - getStreakFreezeRestore(stats));
  if (left <= 0) return '1 streak freeze ready';
  return left === 1
    ? 'Play 1 more daily to earn a freeze back'
    : `Play ${left} more dailies to earn a freeze back`;
}

export function getStreakFreezeDetail(stats: Stats): string {
  if (getStreakFreezes(stats) > 0) {
    return 'Miss one day and your streak stays.';
  }
  return 'Finish dailies on consecutive days to restore it.';
}

export function updateDailyStreak(stats: Stats, today = todayString()): Stats {
  if (stats.lastDailyDate === today) return stats;

  const yesterday = addDaysToDateString(today, -1);
  const twoDaysAgo = addDaysToDateString(today, -2);
  let freezes = getStreakFreezes(stats);
  let restore = getStreakFreezeRestore(stats);
  let freezeDate = stats.lastStreakFreezeDate ?? null;
  let streak = 1;
  let usedFreeze = false;

  if (stats.lastDailyDate === yesterday) {
    streak = stats.dailyStreak + 1;
  } else if (
    stats.lastDailyDate === twoDaysAgo &&
    stats.dailyStreak > 0 &&
    freezes > 0
  ) {
    streak = stats.dailyStreak + 1;
    freezes = 0;
    restore = 1;
    freezeDate = today;
    usedFreeze = true;
  }

  if (!usedFreeze) {
    if (freezes > 0) {
      restore = 0;
    } else if (stats.lastDailyDate === yesterday) {
      restore += 1;
    } else {
      restore = 1;
    }
    if (restore >= STREAK_FREEZE_RESTORE_DAYS) {
      freezes = 1;
      restore = 0;
    }
  }

  return {
    ...stats,
    dailyStreak: streak,
    longestDailyStreak: Math.max(stats.longestDailyStreak, streak),
    lastDailyDate: today,
    streakFreezes: freezes,
    streakFreezeRestore: restore,
    lastStreakFreezeDate: freezeDate,
    completedDailyDates: stats.completedDailyDates.includes(today)
      ? stats.completedDailyDates
      : [...stats.completedDailyDates, today],
  };
}
