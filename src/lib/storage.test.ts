import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkAchievements, createDefaultAchievements } from './achievements';
import { shareTextForHomeDaily } from './share';
import {
  SCHEMA_VERSION,
  STORAGE_BACKUP_KEY,
  STORAGE_KEY,
  loadAppState,
  recordGameCompletion,
  saveAppState,
} from './storage';
import type { GameRecord, Stats } from '../types';

function dailyRecord(overrides: Partial<GameRecord> = {}): GameRecord {
  return {
    id: 'd1',
    category: 'books',
    mode: 'daily',
    gridSize: 10,
    wordCount: 12,
    timeMs: 90000,
    wrongAttempts: 1,
    completedAt: Date.parse('2026-12-29T18:00:00'),
    isDaily: true,
    dailyDate: '2026-12-29',
    wordLengths: [7, 6, 8],
    ...overrides,
  };
}

describe('storage resilience', () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('migrates older saves and rebuilds daily results from recent games', () => {
    store.set(
      STORAGE_KEY,
      JSON.stringify({
        settings: { lightBackground: true },
        stats: {
          totalPuzzlesCompleted: 1,
          completedDailyDates: ['2026-12-29'],
          recentGames: [dailyRecord()],
        },
        achievements: [],
      }),
    );

    const state = loadAppState();
    expect(state.schemaVersion).toBe(SCHEMA_VERSION);
    expect(state.stats.dailyResults?.['2026-12-29']?.timeMs).toBe(90000);
    expect(state.stats.dailyResults?.['2026-12-29']?.wordLengths).toEqual([7, 6, 8]);
    expect(state.stats.streakFreezes).toBe(1);
  });

  it('restores the backup when the primary save is corrupt', () => {
    const good = loadAppState();
    saveAppState(good);
    store.set(STORAGE_BACKUP_KEY, store.get(STORAGE_KEY)!);
    store.set(STORAGE_KEY, '{not-json');

    const restored = loadAppState();
    expect(restored.stats.totalPuzzlesCompleted).toBe(0);
    expect(store.get(STORAGE_KEY)).toContain(`"schemaVersion":${SCHEMA_VERSION}`);
  });

  it('counts a light hint as a solve and keeps the personal best', () => {
    const start = loadAppState().stats;
    const hinted = recordGameCompletion(start, dailyRecord({
      usedHint: true,
      timeMs: 20000,
      wrongAttempts: 0,
      mode: 'timed',
      isDaily: false,
      packId: 'starter',
      packLevel: 0,
    }));
    expect(hinted.totalPuzzlesCompleted).toBe(1);
    expect(hinted.bestTimes.books).toBe(20000);
    expect(hinted.bestTimes.overall).toBe(20000);
    expect(hinted.recentGames[0]?.usedHint).toBe(true);
    expect(hinted.recentGames[0]?.revealed).toBeUndefined();
    expect(hinted.packStars?.starter?.[0]).toBe(2);
    expect(hinted.packProgress.starter).toBe(1);

    const daily = recordGameCompletion(hinted, dailyRecord({ usedHint: true, timeMs: 18000, id: 'daily-hint' }));
    expect(daily.totalPuzzlesCompleted).toBe(2);
    expect(daily.completedDailyDates).toContain('2026-12-29');
    expect(daily.dailyResults?.['2026-12-29']?.timeMs).toBe(18000);
    expect(daily.dailyResults?.['2026-12-29']?.usedHint).toBe(true);

    const unlocked = checkAchievements(
      createDefaultAchievements(),
      daily,
      dailyRecord({ usedHint: true, mode: 'timed', timeMs: 20000, wrongAttempts: 0 }),
    );
    expect(unlocked.find((item) => item.id === 'hint_used')?.unlockedAt).toBeTruthy();
    expect(unlocked.find((item) => item.id === 'first_puzzle')?.unlockedAt).toBeTruthy();
    expect(unlocked.find((item) => item.id === 'perfect')?.unlockedAt ?? null).toBeNull();
    expect(unlocked.find((item) => item.id === 'speed_5')?.unlockedAt).toBeTruthy();

    const kept = checkAchievements(
      unlocked.map((item) => (item.id === 'perfect' ? { ...item, unlockedAt: 50 } : item)),
      daily,
      dailyRecord({ usedHint: true, mode: 'timed', timeMs: 20000, wrongAttempts: 0 }),
    );
    expect(kept.find((item) => item.id === 'perfect')?.unlockedAt).toBe(50);

    const clean = checkAchievements(
      createDefaultAchievements(),
      daily,
      dailyRecord({ mode: 'timed', timeMs: 20000, wrongAttempts: 0 }),
    );
    expect(clean.find((item) => item.id === 'perfect')?.unlockedAt).toBeTruthy();
  });

  it('does not count a full reveal as a solve or personal best', () => {
    const start = loadAppState().stats;
    const revealed = recordGameCompletion(start, dailyRecord({
      revealed: true,
      timeMs: 15000,
      wrongAttempts: 0,
      mode: 'timed',
      isDaily: false,
    }));
    expect(revealed.totalPuzzlesCompleted).toBe(0);
    expect(revealed.bestTimes).toEqual({});
    expect(revealed.completedDailyDates).toEqual([]);
    expect(revealed.dailyResults).toEqual({});
    expect(revealed.recentGames[0]?.revealed).toBe(true);

    const daily = recordGameCompletion(start, dailyRecord({ revealed: true, timeMs: 15000 }));
    expect(daily.totalPuzzlesCompleted).toBe(0);
    expect(daily.completedDailyDates).toEqual([]);
    expect(daily.dailyResults).toEqual({});

    const achievements = checkAchievements(
      createDefaultAchievements(),
      daily,
      dailyRecord({ revealed: true, mode: 'timed', timeMs: 10000, wrongAttempts: 0 }),
    );
    expect(achievements.find((item) => item.id === 'perfect')?.unlockedAt ?? null).toBeNull();
    expect(achievements.find((item) => item.id === 'speed_2')?.unlockedAt ?? null).toBeNull();
    expect(achievements.find((item) => item.id === 'first_puzzle')?.unlockedAt ?? null).toBeNull();
  });

  it('shares a hinted daily from Home after reload and keeps a clean daily flawless', () => {
    const empty = loadAppState();
    let stats = recordGameCompletion(empty.stats, dailyRecord({
      id: 'clean',
      dailyDate: '2026-12-28',
      completedAt: Date.parse('2026-12-28T18:00:00'),
      wrongAttempts: 0,
      timeMs: 30000,
    }));
    stats = recordGameCompletion(stats, dailyRecord({
      id: 'hinted',
      usedHint: true,
      wrongAttempts: 0,
      timeMs: 40000,
    }));
    expect(stats.dailyResults?.['2026-12-29']?.usedHint).toBe(true);
    expect(stats.dailyResults?.['2026-12-29']?.revealed).toBe(false);
    expect(stats.dailyResults?.['2026-12-28']?.usedHint).toBe(false);

    saveAppState({ ...empty, stats });
    const reloaded = loadAppState().stats;
    const hintedText = shareTextForHomeDaily('2026-12-29', reloaded, 4);
    const cleanText = shareTextForHomeDaily('2026-12-28', reloaded, 3, '2026-12-29');
    expect(hintedText).toContain('0 misses');
    expect(hintedText?.toLowerCase()).not.toContain('flawless');
    expect(hintedText?.toLowerCase()).not.toContain('perfect');
    expect(hintedText).not.toContain('💎');
    expect(cleanText).toContain('flawless');
    expect(cleanText).toContain('💎');
  });

  it('backfills a hint onto an older daily result and Home copy uses it', () => {
    const completedAt = Date.parse('2026-12-29T18:00:00');
    store.set(
      STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 3,
        settings: {},
        achievements: [],
        stats: {
          completedDailyDates: ['2026-12-29'],
          dailyResults: {
            '2026-12-29': {
              timeMs: 40000,
              wrongAttempts: 0,
              completedAt,
              wordLengths: [7, 6],
              dailyNumber: 363,
            },
          },
          recentGames: [dailyRecord({
            usedHint: true,
            wrongAttempts: 0,
            timeMs: 40000,
            completedAt,
            wordLengths: [7, 6],
          })],
        },
      }),
    );

    const reloaded = loadAppState().stats;
    expect(reloaded.dailyResults?.['2026-12-29']?.timeMs).toBe(40000);
    expect(reloaded.dailyResults?.['2026-12-29']?.usedHint).toBe(true);
    const text = shareTextForHomeDaily('2026-12-29', reloaded, 2);
    expect(text).toContain('0 misses');
    expect(text).not.toContain('💎');

    const unsaved = shareTextForHomeDaily('2026-12-29', {
      dailyResults: {
        '2026-12-29': {
          timeMs: 40000,
          wrongAttempts: 0,
          completedAt,
          wordLengths: [7, 6],
          dailyNumber: 363,
        },
      },
      recentGames: [dailyRecord({
        usedHint: true,
        wrongAttempts: 0,
        timeMs: 40000,
        completedAt,
      })],
    }, 2);
    expect(unsaved).not.toContain('💎');
    expect(unsaved?.toLowerCase()).not.toContain('flawless');
  });

  it('records the first daily result and keeps it on replay', () => {
    const start = loadAppState().stats;
    const first = recordGameCompletion(start, dailyRecord());
    expect(first.dailyResults?.['2026-12-29']?.timeMs).toBe(90000);
    const replay = recordGameCompletion(first, dailyRecord({ timeMs: 12000, id: 'd2' }));
    expect(replay.dailyResults?.['2026-12-29']?.timeMs).toBe(90000);
    expect(replay.totalPuzzlesCompleted).toBe(first.totalPuzzlesCompleted);
  });

  it('keeps existing stats fields when new keys are missing', () => {
    const stats = loadAppState().stats as Stats;
    expect(stats.packStars).toEqual({});
    expect(stats.dailyResults).toEqual({});
  });

  it('loads a v2.13.0 save and keeps progress, streaks, and stats', () => {
    store.set(
      STORAGE_KEY,
      JSON.stringify({
        schemaVersion: 3,
        settings: {
          lightBackground: false,
          sound: true,
          haptics: true,
          reduceMotion: false,
          colorblindMode: false,
        },
        stats: {
          totalPuzzlesCompleted: 8,
          totalWordsFound: 96,
          totalPlayTimeMs: 540000,
          totalWrongAttempts: 3,
          dailyStreak: 4,
          longestDailyStreak: 6,
          lastDailyDate: '2026-12-29',
          streakFreezes: 1,
          completedDailyDates: ['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29'],
          dailyResults: {
            '2026-12-29': {
              timeMs: 88000,
              wrongAttempts: 0,
              completedAt: Date.parse('2026-12-29T18:00:00'),
              wordLengths: [7, 6, 8],
              dailyNumber: 363,
            },
          },
          recentGames: [dailyRecord()],
          favoriteWords: ['JUNO'],
          recentWords: ['LOKI'],
          packProgress: { 'ocean-creatures': 2 },
          packStars: { 'ocean-creatures': { 0: 3 } },
        },
        achievements: [],
      }),
    );

    const state = loadAppState();
    expect(state.stats.dailyStreak).toBe(4);
    expect(state.stats.longestDailyStreak).toBe(6);
    expect(state.stats.completedDailyDates).toEqual([
      '2026-12-26',
      '2026-12-27',
      '2026-12-28',
      '2026-12-29',
    ]);
    expect(state.stats.dailyResults?.['2026-12-29']?.timeMs).toBe(88000);
    expect(state.stats.favoriteWords).toEqual(['JUNO']);
    expect(state.stats.packProgress?.['ocean-creatures']).toBe(2);
    expect(state.settings.lightBackground).toBe(false);
  });
});
