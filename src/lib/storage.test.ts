import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
});
