export const SOLVE_TIME_LABELS = ['<1m', '1-3m', '3-5m', '5m+'] as const;

export function wordSearchSolveTimes(stats: {
  dailyResults?: Partial<Record<string, { timeMs?: number } | undefined>>;
  recentGames?: { timeMs: number; usedHint?: boolean; revealed?: boolean; isDaily?: boolean }[];
}): number[] {
  const daily = Object.values(stats.dailyResults ?? {})
    .filter((row): row is { timeMs: number } => typeof row?.timeMs === 'number')
    .map((row) => row.timeMs);
  const other = (stats.recentGames ?? [])
    .filter((game) => !game.revealed && !game.isDaily)
    .map((game) => game.timeMs);
  return [...daily, ...other];
}

export function crosswordSolveTimes(clears: Record<string, { timeMs: number; outcome?: string }>): number[] {
  return Object.values(clears)
    .filter((clear) => clear.outcome !== 'revealed')
    .map((clear) => clear.timeMs);
}

export function phraseSolveTimes(clears: Record<string, { outcome?: string; timeMs?: number }>): number[] {
  return Object.values(clears)
    .filter((clear) => clear.outcome !== 'failed' && typeof clear.timeMs === 'number')
    .map((clear) => clear.timeMs as number);
}

const ONE_MIN = 60_000;
const THREE_MIN = 180_000;
const FIVE_MIN = 300_000;

/** Counts of clean solve times in <1m, 1-3m, 3-5m, and 5m+. */
export function bucketSolveTimes(timesMs: number[]): number[] {
  const counts = [0, 0, 0, 0];
  for (const ms of timesMs) {
    if (!Number.isFinite(ms) || ms < 0) continue;
    if (ms < ONE_MIN) counts[0] += 1;
    else if (ms < THREE_MIN) counts[1] += 1;
    else if (ms < FIVE_MIN) counts[2] += 1;
    else counts[3] += 1;
  }
  return counts;
}
