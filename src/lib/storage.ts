import type { AppState, DailyResult, GameRecord, Settings, Stats } from '../types';
import { DEFAULT_SETTINGS } from '../types';
import { createDefaultAchievements } from './achievements';
import { getDailyNumber, getWeekStart } from './daily';
import { dailyDateFromRecord } from './dailyCompletion';
import { updateCategoryMastery } from './mastery';
import { hapticsDefaultOn } from './feedback';
import { recordPackStars, scoreLevelStars } from './packStars';

export const STORAGE_KEY = 'lexis-app-state-v2';
export const STORAGE_BACKUP_KEY = 'lexis-app-state-backup';
export const SCHEMA_VERSION = 3;

const DEFAULT_STATS: Stats = {
  totalPuzzlesCompleted: 0,
  totalWordsFound: 0,
  totalPlayTimeMs: 0,
  totalWrongAttempts: 0,
  bestTimes: {},
  categoryCompletions: {},
  categoryMastery: {},
  dailyStreak: 0,
  longestDailyStreak: 0,
  lastDailyDate: null,
  streakFreezes: 1,
  streakFreezeRestore: 0,
  lastStreakFreezeDate: null,
  completedDailyDates: [],
  dailyResults: {},
  recentGames: [],
  favoriteWords: [],
  recentWords: [],
  blitzHighScore: 0,
  weekWordsFound: 0,
  weekStartDate: getWeekStart(),
  packProgress: {},
  packReplayRound: {},
  packStars: {},
};

function resultsFromRecentGames(
  recentGames: GameRecord[] | undefined,
  existing: Partial<Record<string, DailyResult>> | undefined,
): Partial<Record<string, DailyResult>> {
  const next: Partial<Record<string, DailyResult>> = { ...(existing ?? {}) };
  for (const game of recentGames ?? []) {
    if (!game.isDaily || game.revealed) continue;
    const dateStr = dailyDateFromRecord(game.dailyDate, game.completedAt);
    if (next[dateStr]) continue;
    next[dateStr] = {
      timeMs: game.timeMs,
      wrongAttempts: game.wrongAttempts,
      completedAt: game.completedAt,
      wordLengths: game.wordLengths ?? [],
      dailyNumber: getDailyNumber(dateStr),
    };
  }
  return next;
}

function migrateStats(raw: Partial<Stats>): Stats {
  const recentGames = raw.recentGames ?? [];
  return {
    ...DEFAULT_STATS,
    ...raw,
    packReplayRound: raw.packReplayRound ?? {},
    packStars: raw.packStars ?? {},
    streakFreezes: raw.streakFreezes ?? 1,
    streakFreezeRestore: raw.streakFreezeRestore ?? 0,
    lastStreakFreezeDate: raw.lastStreakFreezeDate ?? null,
    dailyResults: resultsFromRecentGames(recentGames, raw.dailyResults),
    completedDailyDates: raw.completedDailyDates ?? [],
    recentGames,
  };
}

function emptyState(): AppState {
  return {
    settings: { ...DEFAULT_SETTINGS, haptics: hapticsDefaultOn() },
    stats: { ...DEFAULT_STATS, dailyResults: {} },
    achievements: createDefaultAchievements(),
    schemaVersion: SCHEMA_VERSION,
  };
}

function parseState(raw: string): AppState | null {
  try {
    const parsed = JSON.parse(raw) as AppState;
    if (!parsed || typeof parsed !== 'object') return null;
    const settings = migrateSettings({ ...DEFAULT_SETTINGS, ...parsed.settings });
    return {
      settings,
      stats: migrateStats(parsed.stats ?? {}),
      achievements: mergeAchievements(parsed.achievements ?? []),
      schemaVersion: SCHEMA_VERSION,
    };
  } catch {
    return null;
  }
}

function migrateSettings(raw: Partial<Settings> & { themeMode?: string }): Settings {
  const s = { ...DEFAULT_SETTINGS, ...raw };
  if ('themeMode' in raw && !('lightBackground' in raw)) {
    s.lightBackground = raw.themeMode === 'day';
  }
  if (!raw.wordLengthPreset) {
    s.wordLengthPreset = 'mixed';
  }
  if (!raw.boardTheme) {
    s.boardTheme = 'classic';
  }
  return s;
}

export function loadAppState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const state = parseState(raw);
      if (state) return state;
    } else {
      const legacy = localStorage.getItem('lexis-app-state-v1');
      if (legacy) {
        const parsed = JSON.parse(legacy) as AppState;
        const state = {
          settings: migrateSettings({ ...DEFAULT_SETTINGS, ...parsed.settings }),
          stats: migrateStats(parsed.stats ?? {}),
          achievements: mergeAchievements(parsed.achievements ?? []),
          schemaVersion: SCHEMA_VERSION,
        };
        saveAppState(state);
        return state;
      }
      return emptyState();
    }

    const backup = localStorage.getItem(STORAGE_BACKUP_KEY);
    if (backup) {
      const restored = parseState(backup);
      if (restored) {
        saveAppState(restored);
        return restored;
      }
    }
    return emptyState();
  } catch {
    try {
      const backup = localStorage.getItem(STORAGE_BACKUP_KEY);
      if (backup) {
        const restored = parseState(backup);
        if (restored) return restored;
      }
    } catch {
      /* ignore */
    }
    return emptyState();
  }
}

function mergeAchievements(saved: AppState['achievements']): AppState['achievements'] {
  const defaults = createDefaultAchievements();
  const savedMap = new Map(saved.map((a) => [a.id, a]));
  return defaults.map((d) => {
    const s = savedMap.get(d.id);
    return s ? { ...d, unlockedAt: s.unlockedAt } : d;
  });
}

export function saveAppState(state: AppState): void {
  try {
    const prev = localStorage.getItem(STORAGE_KEY);
    if (prev) {
      const parsed = parseState(prev);
      if (parsed) localStorage.setItem(STORAGE_BACKUP_KEY, prev);
    }
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...state, schemaVersion: SCHEMA_VERSION }),
    );
  } catch {
    /* quota or private mode */
  }
}

function rollWeek(stats: Stats): Stats {
  const currentWeek = getWeekStart();
  if (stats.weekStartDate === currentWeek) return stats;
  return { ...stats, weekStartDate: currentWeek, weekWordsFound: 0 };
}

function applyPackProgress(stats: Stats, record: GameRecord): Stats {
  if (record.packId == null || record.packLevel == null) return stats;
  let s = stats;
  const current = s.packProgress[record.packId] ?? 0;
  const nextLevel = record.packLevel + 1;
  if (nextLevel > current) {
    s = {
      ...s,
      packProgress: { ...s.packProgress, [record.packId]: nextLevel },
    };
  }
  return recordPackStars(
    s,
    record.packId,
    record.packLevel,
    scoreLevelStars({
      wrongAttempts: record.wrongAttempts,
      usedHint: record.usedHint || record.revealed,
    }),
  );
}

export function recordGameCompletion(stats: Stats, record: GameRecord): Stats {
  let s = rollWeek(stats);

  // Don't re-count a daily that is already marked done, including archive catch-up.
  if (record.isDaily) {
    const dateStr = dailyDateFromRecord(record.dailyDate, record.completedAt);
    if (stats.completedDailyDates.includes(dateStr)) {
      return s;
    }
  }

  // A full reveal is not a solve. A first-letter hint still records stats below.
  if (record.revealed) {
    return applyPackProgress(
      { ...s, recentGames: [record, ...s.recentGames].slice(0, 30) },
      record,
    );
  }

  const bestKey = record.isDaily ? 'overall' : record.category;
  const prevBest = s.bestTimes[bestKey];
  const newBestTimes = { ...s.bestTimes };
  if (record.mode === 'timed' && (!prevBest || record.timeMs < prevBest)) {
    newBestTimes[bestKey] = record.timeMs;
    if (!record.isDaily) {
      const overall = s.bestTimes.overall;
      if (!overall || record.timeMs < overall) {
        newBestTimes.overall = record.timeMs;
      }
    }
  }

  const recentGames = [record, ...s.recentGames].slice(0, 30);
  const played = (record.wordsPlayed ?? [])
    .map((w) => w.toUpperCase())
    .filter((w) => w.length >= 3);
  const recentWords = played.length
    ? [
        ...played,
        ...(s.recentWords ?? []).filter((w) => !played.includes(w.toUpperCase())),
      ].slice(0, 140)
    : (s.recentWords ?? []);
  s = {
    ...s,
    totalPuzzlesCompleted: s.totalPuzzlesCompleted + 1,
    totalPlayTimeMs: s.totalPlayTimeMs + record.timeMs,
    totalWrongAttempts: s.totalWrongAttempts + record.wrongAttempts,
    bestTimes: newBestTimes,
    categoryCompletions: {
      ...s.categoryCompletions,
      [record.category]: (s.categoryCompletions[record.category] ?? 0) + 1,
    },
    recentGames,
    recentWords,
  };

  if (record.mode === 'blitz' && (record.wordsFound ?? 0) > s.blitzHighScore) {
    s = { ...s, blitzHighScore: record.wordsFound! };
  }

  s = applyPackProgress(s, record);

  if (record.isDaily) {
    const dateStr = dailyDateFromRecord(record.dailyDate, record.completedAt);
    if (!s.completedDailyDates.includes(dateStr)) {
      s = {
        ...s,
        completedDailyDates: [...s.completedDailyDates, dateStr],
      };
    }
    const prevResult = s.dailyResults?.[dateStr];
    if (!prevResult) {
      s = {
        ...s,
        dailyResults: {
          ...(s.dailyResults ?? {}),
          [dateStr]: {
            timeMs: record.timeMs,
            wrongAttempts: record.wrongAttempts,
            completedAt: record.completedAt,
            wordLengths: record.wordLengths ?? [],
            dailyNumber: getDailyNumber(dateStr),
          },
        },
      };
    }
  }

  return updateCategoryMastery(s, record.category);
}

export function undoWrongAttempt(stats: Stats): Stats {
  return {
    ...stats,
    totalWrongAttempts: Math.max(0, stats.totalWrongAttempts - 1),
  };
}

export function recordWordFound(stats: Stats): Stats {
  const s = rollWeek(stats);
  return {
    ...s,
    totalWordsFound: s.totalWordsFound + 1,
    weekWordsFound: s.weekWordsFound + 1,
  };
}

export function recordWrongAttempt(stats: Stats): Stats {
  return { ...stats, totalWrongAttempts: stats.totalWrongAttempts + 1 };
}

export function toggleFavoriteWord(stats: Stats, word: string): Stats {
  const upper = word.toUpperCase();
  const exists = stats.favoriteWords.includes(upper);
  return {
    ...stats,
    favoriteWords: exists
      ? stats.favoriteWords.filter((w) => w !== upper)
      : [...stats.favoriteWords, upper].slice(0, 50),
  };
}

export function updateSettings(current: Settings, patch: Partial<Settings>): Settings {
  return { ...current, ...patch };
}