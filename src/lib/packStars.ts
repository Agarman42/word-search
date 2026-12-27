import type { Stats } from '../types';

export type StarRating = 1 | 2 | 3;

export function scoreLevelStars(opts: {
  wrongAttempts: number;
  usedHint?: boolean;
}): StarRating {
  const misses = Math.max(0, opts.wrongAttempts);
  const hinted = !!opts.usedHint;
  if (misses === 0 && !hinted) return 3;
  if ((misses === 0 && hinted) || (misses <= 2 && !hinted)) return 2;
  return 1;
}

export function getPackStars(stats: Stats, packId: string): number[] {
  return stats.packStars?.[packId] ?? [];
}

export function getLevelStars(stats: Stats, packId: string, level: number): number {
  return getPackStars(stats, packId)[level] ?? 0;
}

export function getPackStarTotal(stats: Stats, packId: string): number {
  return getPackStars(stats, packId).reduce((sum, n) => sum + (n || 0), 0);
}

export function getAllStarTotal(stats: Stats): number {
  return Object.values(stats.packStars ?? {}).reduce(
    (sum, levels) => sum + (levels ?? []).reduce((inner, n) => inner + (n || 0), 0),
    0,
  );
}

export function recordPackStars(
  stats: Stats,
  packId: string,
  level: number,
  stars: StarRating,
): Stats {
  const prev = [...getPackStars(stats, packId)];
  while (prev.length <= level) prev.push(0);
  prev[level] = Math.max(prev[level] ?? 0, stars);
  return {
    ...stats,
    packStars: {
      ...(stats.packStars ?? {}),
      [packId]: prev,
    },
  };
}

export function formatStarRow(stars: number, max = 3): string {
  const filled = Math.max(0, Math.min(max, Math.round(stars)));
  return `${'★'.repeat(filled)}${'☆'.repeat(max - filled)}`;
}
