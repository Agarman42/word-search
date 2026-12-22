import { describe, expect, it } from 'vitest';
import type { Stats } from '../types';
import {
  freezeWouldSaveStreak,
  getStreakFreezeLabel,
  getVisibleDailyStreak,
  updateDailyStreak,
} from './streakFreeze';

const base: Stats = {
  totalPuzzlesCompleted: 4,
  totalWordsFound: 40,
  totalPlayTimeMs: 1000,
  totalWrongAttempts: 0,
  bestTimes: {},
  categoryCompletions: {},
  categoryMastery: {},
  dailyStreak: 4,
  longestDailyStreak: 4,
  lastDailyDate: '2026-12-20',
  streakFreezes: 1,
  streakFreezeRestore: 0,
  lastStreakFreezeDate: null,
  completedDailyDates: ['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'],
  recentGames: [],
  favoriteWords: [],
  recentWords: [],
  blitzHighScore: 0,
  weekWordsFound: 0,
  weekStartDate: '2026-12-20',
  packProgress: {},
  packReplayRound: {},
};

describe('streak freeze', () => {
  it('keeps the streak after one missed day when a freeze is ready', () => {
    expect(freezeWouldSaveStreak(base, '2026-12-22')).toBe(true);
    expect(getVisibleDailyStreak(base, '2026-12-22')).toBe(4);
    const next = updateDailyStreak(base, '2026-12-22');
    expect(next.dailyStreak).toBe(5);
    expect(next.streakFreezes).toBe(0);
    expect(next.lastStreakFreezeDate).toBe('2026-12-22');
    expect(next.streakFreezeRestore).toBe(1);
  });

  it('resets the streak after one missed day when no freeze remains', () => {
    const used = { ...base, streakFreezes: 0, streakFreezeRestore: 1 };
    expect(getVisibleDailyStreak(used, '2026-12-22')).toBe(0);
    const next = updateDailyStreak(used, '2026-12-22');
    expect(next.dailyStreak).toBe(1);
    expect(next.streakFreezes).toBe(0);
  });

  it('does not let a freeze cover two missed days', () => {
    expect(getVisibleDailyStreak(base, '2026-12-23')).toBe(0);
    const next = updateDailyStreak(base, '2026-12-23');
    expect(next.dailyStreak).toBe(1);
    expect(next.streakFreezes).toBe(1);
  });

  it('breaks the streak if a second day is missed before the freeze is restored', () => {
    const afterFreeze = updateDailyStreak(base, '2026-12-22');
    expect(afterFreeze.dailyStreak).toBe(5);
    expect(afterFreeze.streakFreezes).toBe(0);
    expect(getVisibleDailyStreak(afterFreeze, '2026-12-24')).toBe(0);
    const broken = updateDailyStreak(afterFreeze, '2026-12-24');
    expect(broken.dailyStreak).toBe(1);
    expect(broken.streakFreezes).toBe(0);
  });

  it('restores the freeze after 3 consecutive daily finishes', () => {
    const afterFreeze = updateDailyStreak(base, '2026-12-22');
    const day2 = updateDailyStreak(afterFreeze, '2026-12-23');
    expect(day2.streakFreezes).toBe(0);
    expect(day2.streakFreezeRestore).toBe(2);
    const day3 = updateDailyStreak(day2, '2026-12-24');
    expect(day3.dailyStreak).toBe(7);
    expect(day3.streakFreezes).toBe(1);
    expect(day3.streakFreezeRestore).toBe(0);
    expect(getStreakFreezeLabel(day3, '2026-12-24')).toBe('1 streak freeze ready');
  });
});
