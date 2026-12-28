import type { Stats } from '../types';
import { hasCompletedOnboarding } from './onboarding';
/** Versioned so a future wave can show again without reviving this one. */
export const NEW_PACKS_WAVE_KEY = 'wordseek:new-packs:2026-12-featured';

/** Public featured hunts a new player would actually want to open. */
export const FEATURED_NEW_PACK_IDS = [
  'ocean-creatures',
  'myths-legends',
  'passport-stamps',
  'digital-frontier',
] as const;

export function isReturningVisitor(stats: Stats): boolean {
  if (stats.totalPuzzlesCompleted > 0) return true;
  if (stats.totalWordsFound > 0) return true;
  if (stats.dailyStreak > 0) return true;
  if (stats.lastDailyDate) return true;
  if ((stats.recentGames?.length ?? 0) > 0) return true;
  if (Object.keys(stats.packProgress ?? {}).length > 0) return true;
  return hasCompletedOnboarding();
}

export function isNewPacksWaveDismissed(): boolean {
  try {
    return localStorage.getItem(NEW_PACKS_WAVE_KEY) === '1';
  } catch {
    return true;
  }
}

export function dismissNewPacksWave(): void {
  try {
    localStorage.setItem(NEW_PACKS_WAVE_KEY, '1');
  } catch {
    /* ignore */
  }
}

export function shouldShowNewPacksPopup(
  stats: Stats,
  opts: { onboardingVisible?: boolean } = {},
): boolean {
  if (opts.onboardingVisible) return false;
  if (isNewPacksWaveDismissed()) return false;
  if (stats.totalPuzzlesCompleted < 1) return false;
  return isReturningVisitor(stats);
}
