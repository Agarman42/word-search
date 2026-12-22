import { describe, expect, it } from 'vitest';
import type { GameRecord, Stats } from '../types';
import { updateDailyStreak } from './achievements';
import { dailyDateFromRecord, isTodayDaily, markDailyDateComplete } from './dailyCompletion';
import { recordGameCompletion } from './storage';

const baseStats: Stats = {
  totalPuzzlesCompleted: 2,
  totalWordsFound: 20,
  totalPlayTimeMs: 1000,
  totalWrongAttempts: 1,
  bestTimes: {},
  categoryCompletions: {},
  categoryMastery: {},
  dailyStreak: 3,
  longestDailyStreak: 3,
  lastDailyDate: '2026-12-21',
  streakFreezes: 1,
  streakFreezeRestore: 0,
  lastStreakFreezeDate: null,
  completedDailyDates: ['2026-12-21'],
  recentGames: [],
  favoriteWords: [],
  recentWords: [],
  blitzHighScore: 0,
  weekWordsFound: 0,
  weekStartDate: '2026-12-21',
  packProgress: {},
  packReplayRound: {},
};

function dailyRecord(dailyDate: string): GameRecord {
  return {
    id: '1',
    category: 'animals',
    mode: 'daily',
    gridSize: 10,
    wordCount: 12,
    timeMs: 40000,
    wrongAttempts: 0,
    completedAt: Date.parse('2026-12-22T18:00:00'),
    isDaily: true,
    dailyDate,
  };
}

describe('daily completion', () => {
  it('reads the puzzle date from the record', () => {
    expect(dailyDateFromRecord('2026-12-20', Date.now())).toBe('2026-12-20');
    expect(isTodayDaily('2026-12-22', '2026-12-22')).toBe(true);
    expect(isTodayDaily('2026-12-20', '2026-12-22')).toBe(false);
  });

  it('marks an archive daily done without changing the live streak fields by itself', () => {
    const next = markDailyDateComplete(baseStats, '2026-12-20');
    expect(next.completedDailyDates).toContain('2026-12-20');
    expect(next.dailyStreak).toBe(3);
    expect(next.lastDailyDate).toBe('2026-12-21');
  });

  it('credits a past daily without rewriting today as the streak day', () => {
    const afterArchive = recordGameCompletion(baseStats, dailyRecord('2026-12-20'));
    expect(afterArchive.completedDailyDates).toContain('2026-12-20');
    expect(afterArchive.lastDailyDate).toBe('2026-12-21');
    expect(afterArchive.dailyStreak).toBe(3);
    expect(afterArchive.totalPuzzlesCompleted).toBe(3);
  });

  it('does not recount a daily that is already done', () => {
    const once = recordGameCompletion(baseStats, dailyRecord('2026-12-20'));
    const twice = recordGameCompletion(once, dailyRecord('2026-12-20'));
    expect(twice.totalPuzzlesCompleted).toBe(once.totalPuzzlesCompleted);
    expect(twice.completedDailyDates.filter((d) => d === '2026-12-20')).toHaveLength(1);
  });

  it('still advances the streak when today is finished', () => {
    const today = dailyDateFromRecord(undefined, Date.now());
    const stats = {
      ...baseStats,
      lastDailyDate: null,
      completedDailyDates: [],
      dailyStreak: 0,
    };
    const recorded = recordGameCompletion(
      stats,
      { ...dailyRecord(today), completedAt: Date.now() },
    );
    const streaked = updateDailyStreak(recorded);
    expect(streaked.completedDailyDates).toContain(today);
    expect(streaked.lastDailyDate).toBe(today);
    expect(streaked.dailyStreak).toBe(1);
  });
});
