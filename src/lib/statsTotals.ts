export type StatsGameFilter = 'all' | 'word-search' | 'crossword' | 'phrase';

export interface StatsTotals {
  finished: number;
  /** Index 0 is six days ago, index 6 is today. Counts finished games, not words. */
  weekly: number[];
  playTimeMs: number;
}

export interface DatedClear {
  completedAt: number;
  timeMs?: number;
  outcome?: string;
}

function emptyWeek(): number[] {
  return Array.from({ length: 7 }, () => 0);
}

export function weekIndex(completedAt: number, now: number): number | null {
  if (!Number.isFinite(completedAt) || !Number.isFinite(now)) return null;
  const diffDays = Math.floor((now - completedAt) / 86400000);
  if (diffDays < 0 || diffDays >= 7) return null;
  return 6 - diffDays;
}

function addFinished(weekly: number[], completedAt: number, now: number): void {
  const index = weekIndex(completedAt, now);
  if (index != null) weekly[index] += 1;
}

export function wordSearchTotals(
  finished: number,
  playTimeMs: number,
  recent: readonly { completedAt: number }[],
  now: number,
): StatsTotals {
  const weekly = emptyWeek();
  for (const game of recent) addFinished(weekly, game.completedAt, now);
  return {
    finished: Math.max(0, finished),
    weekly,
    playTimeMs: Math.max(0, playTimeMs),
  };
}

export function crosswordTotals(
  solved: number,
  midiSolved: number,
  playTimeMs: number,
  clears: readonly DatedClear[],
  now: number,
): StatsTotals {
  const weekly = emptyWeek();
  for (const clear of clears) {
    if (clear.outcome === 'revealed') continue;
    addFinished(weekly, clear.completedAt, now);
  }
  return {
    finished: Math.max(0, solved) + Math.max(0, midiSolved),
    weekly,
    playTimeMs: Math.max(0, playTimeMs),
  };
}

export function phraseTotals(clears: readonly DatedClear[], now: number): StatsTotals {
  const weekly = emptyWeek();
  let finished = 0;
  let playTimeMs = 0;
  for (const clear of clears) {
    if (clear.outcome === 'failed') continue;
    finished += 1;
    playTimeMs += Number.isFinite(clear.timeMs) ? Math.max(0, clear.timeMs ?? 0) : 0;
    addFinished(weekly, clear.completedAt, now);
  }
  return { finished, weekly, playTimeMs };
}

export function sumTotals(parts: readonly StatsTotals[]): StatsTotals {
  const weekly = emptyWeek();
  let finished = 0;
  let playTimeMs = 0;
  for (const part of parts) {
    finished += part.finished;
    playTimeMs += part.playTimeMs;
    part.weekly.forEach((count, index) => {
      weekly[index] += count;
    });
  }
  return { finished, weekly, playTimeMs };
}

export function totalsForFilter(
  filter: StatsGameFilter,
  parts: { wordSearch: StatsTotals; crossword: StatsTotals; phrase: StatsTotals },
): StatsTotals {
  if (filter === 'word-search') return parts.wordSearch;
  if (filter === 'crossword') return parts.crossword;
  if (filter === 'phrase') return parts.phrase;
  return sumTotals([parts.wordSearch, parts.crossword, parts.phrase]);
}
