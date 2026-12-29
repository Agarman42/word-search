import type { Stats } from '../types';
import { getPack, getPackSeed, getPackShuffleSeed, isPersonalPack, isPlusPack } from './packs';

export type PackStatus = 'not-started' | 'in-progress' | 'complete';

export interface PackPlayState {
  status: PackStatus;
  progress: number;
  puzzleCount: number;
  pct: number;
  nextLevel: number;
  statusLabel: string;
  ctaLabel: string;
  replayRound: number;
}

export function getPackProgressValue(stats: Stats, packId: string): number {
  return stats.packProgress[packId] ?? 0;
}

export function getPackReplayRound(stats: Stats, packId: string): number {
  return stats.packReplayRound?.[packId] ?? 0;
}

export function getPackStatus(progress: number, puzzleCount: number): PackStatus {
  if (progress <= 0) return 'not-started';
  if (progress >= puzzleCount) return 'complete';
  return 'in-progress';
}

export function getPackPlayState(stats: Stats, packId: string): PackPlayState | null {
  const pack = getPack(packId);
  if (!pack) return null;

  const progress = Math.min(getPackProgressValue(stats, packId), pack.puzzleCount);
  const status = getPackStatus(progress, pack.puzzleCount);
  const pct = Math.round((progress / pack.puzzleCount) * 100);
  const nextLevel = status === 'complete' ? 0 : Math.min(progress, pack.puzzleCount - 1);
  const replayRound = getPackReplayRound(stats, packId);

  const statusLabel =
    status === 'complete'
      ? 'Complete'
      : status === 'in-progress'
        ? 'In progress'
        : 'Not started';

  const ctaLabel =
    status === 'complete'
      ? 'Replay with a new board'
      : pack.puzzleCount === 1
        ? 'Play this hunt'
        : status === 'in-progress'
          ? `Continue level ${nextLevel + 1}`
          : 'Start pack';

  return {
    status,
    progress,
    puzzleCount: pack.puzzleCount,
    pct,
    nextLevel,
    statusLabel,
    ctaLabel,
    replayRound,
  };
}

/** First playthrough keeps the shared pack seed. A finished pack replay uses a fresh board. */
export function getPackPlaySeed(
  packId: string,
  level: number,
  replayRound: number,
  layoutKey = 0,
): string {
  if (replayRound > 0) {
    return getPackShuffleSeed(packId, level, replayRound * 1000 + layoutKey);
  }
  if (layoutKey === 0) return getPackSeed(packId, level);
  return getPackShuffleSeed(packId, level, layoutKey);
}

export function canOpenPackOnPublicSurface(
  packId: string,
  commerceEnabled = false,
): boolean {
  if (!getPack(packId) || isPersonalPack(packId)) return false;
  if (isPlusPack(packId)) return commerceEnabled;
  return true;
}

export function bumpPackReplayRound(stats: Stats, packId: string): Stats {
  const current = getPackReplayRound(stats, packId);
  return {
    ...stats,
    packReplayRound: {
      ...(stats.packReplayRound ?? {}),
      [packId]: current + 1,
    },
  };
}
