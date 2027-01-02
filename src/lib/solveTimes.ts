export const SOLVE_TIME_LABELS = ['<1m', '1-3m', '3-5m', '5m+'] as const;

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
