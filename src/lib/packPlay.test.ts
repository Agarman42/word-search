import { describe, expect, it } from 'vitest';
import type { Stats } from '../types';
import { getPackSeed, getPublicPacks, isPersonalPack } from './packs';
import {
  bumpPackReplayRound,
  canOpenPackOnPublicSurface,
  getPackPlaySeed,
  getPackPlayState,
} from './packPlay';

const emptyStats: Stats = {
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
  recentGames: [],
  favoriteWords: [],
  recentWords: [],
  blitzHighScore: 0,
  weekWordsFound: 0,
  weekStartDate: null,
  packProgress: {},
  packReplayRound: {},
};

describe('public pack play state', () => {
  it('shows a clear not-started, in-progress, or complete state', () => {
    const fresh = getPackPlayState(emptyStats, 'ocean-creatures');
    expect(fresh?.status).toBe('not-started');
    expect(fresh?.statusLabel).toBe('Not started');
    expect(fresh?.ctaLabel).toBe('Start pack');

    const mid = getPackPlayState(
      { ...emptyStats, packProgress: { 'ocean-creatures': 3 } },
      'ocean-creatures',
    );
    expect(mid?.status).toBe('in-progress');
    expect(mid?.statusLabel).toBe('In progress');
    expect(mid?.ctaLabel).toBe('Continue level 4');
    expect(mid?.progress).toBe(3);

    const done = getPackPlayState(
      { ...emptyStats, packProgress: { 'ocean-creatures': 10 } },
      'ocean-creatures',
    );
    expect(done?.status).toBe('complete');
    expect(done?.statusLabel).toBe('Complete');
    expect(done?.ctaLabel).toBe('Replay with a new board');
  });

  it('replays a finished pack on a different seed than the first board', () => {
    const original = getPackPlaySeed('ocean-creatures', 0, 0);
    const replay = getPackPlaySeed('ocean-creatures', 0, 1);
    expect(original).toBe(getPackSeed('ocean-creatures', 0));
    expect(replay).not.toBe(original);
    expect(getPackPlaySeed('ocean-creatures', 1, 1)).not.toBe(
      getPackPlaySeed('ocean-creatures', 1, 0),
    );
  });

  it('bumps the replay round so the next run is fresh again', () => {
    const once = bumpPackReplayRound(emptyStats, 'ocean-creatures');
    const twice = bumpPackReplayRound(once, 'ocean-creatures');
    expect(once.packReplayRound?.['ocean-creatures']).toBe(1);
    expect(twice.packReplayRound?.['ocean-creatures']).toBe(2);
    expect(getPackPlaySeed('ocean-creatures', 0, 1)).not.toBe(
      getPackPlaySeed('ocean-creatures', 0, 2),
    );
  });

  it('keeps personal packs off public surfaces', () => {
    expect(canOpenPackOnPublicSurface('family-member-names')).toBe(false);
    expect(canOpenPackOnPublicSurface('pet-names')).toBe(false);
    expect(canOpenPackOnPublicSurface('vacation-destinations')).toBe(false);
    expect(canOpenPackOnPublicSurface('stadiums')).toBe(false);
    expect(canOpenPackOnPublicSurface('ocean-creatures')).toBe(true);
    expect(canOpenPackOnPublicSurface('night-market')).toBe(false);
    expect(canOpenPackOnPublicSurface('night-market', true)).toBe(true);
    for (const pack of getPublicPacks()) {
      expect(isPersonalPack(pack.id)).toBe(false);
      expect(canOpenPackOnPublicSurface(pack.id)).toBe(true);
    }
  });
});
