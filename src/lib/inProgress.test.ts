import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  IN_PROGRESS_KEY,
  clearInProgress,
  foundCountLabel,
  getDailyInProgress,
  loadInProgress,
  makeProgressKey,
  saveInProgress,
  type InProgressPuzzle,
} from './inProgress';

function sample(overrides: Partial<InProgressPuzzle> = {}): InProgressPuzzle {
  return {
    key: 'daily:2026-12-28',
    seed: 'daily-2026-12-28',
    category: 'space',
    isDaily: true,
    dailyDate: '2026-12-28',
    found: [{ word: 'MARTIAN', color: '#7c3aed', pattern: 0 }],
    hintUsed: false,
    hintWord: null,
    wrongAttempts: 1,
    elapsedMs: 12000,
    startedAt: 1,
    savedAt: 1,
    ...overrides,
  };
}

describe('in-progress puzzles', () => {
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

  it('keys daily, pack, challenge, and free play separately', () => {
    expect(makeProgressKey({ category: 'space', isDaily: true, dailyDate: '2026-12-28' })).toBe(
      'daily:2026-12-28',
    );
    expect(
      makeProgressKey({
        category: 'animals',
        packId: 'ocean-creatures',
        packLevel: 2,
        packReplayRound: 1,
      }),
    ).toBe('pack:ocean-creatures:2:1');
    expect(makeProgressKey({ category: 'food', challengeSeed: 'abc' })).toBe('challenge:abc');
    expect(makeProgressKey({ category: 'music' })).toBe('free:music');
  });

  it('round-trips a daily board without touching the main save', () => {
    const now = Date.now();
    saveInProgress(sample({ savedAt: now }), now);
    const loaded = getDailyInProgress('2026-12-28');
    expect(loaded?.found).toHaveLength(1);
    expect(loaded?.wrongAttempts).toBe(1);
    expect(store.has(IN_PROGRESS_KEY)).toBe(true);
    expect(foundCountLabel(loaded)).toBe('1/12 found');
  });

  it('keeps a first-letter hint when an older save has no reveal flag', () => {
    const now = Date.now();
    const entry = sample({ hintUsed: true, hintWord: 'MARTIAN', savedAt: now });
    saveInProgress(entry, now);
    const loaded = getDailyInProgress('2026-12-28');
    expect(loaded?.hintUsed).toBe(true);
    expect(loaded?.revealed).toBeUndefined();
    expect(loaded?.found).toHaveLength(1);
  });

  it('round-trips a full reveal separately from a light hint', () => {
    const now = Date.now();
    saveInProgress(sample({ hintUsed: true, revealed: true, savedAt: now }), now);
    const loaded = getDailyInProgress('2026-12-28');
    expect(loaded?.hintUsed).toBe(true);
    expect(loaded?.revealed).toBe(true);
  });

  it('clears a finished board and ignores stale entries', () => {
    const now = Date.now();
    saveInProgress(sample({ savedAt: now }), now);
    clearInProgress('daily:2026-12-28');
    expect(loadInProgress('daily:2026-12-28', now)).toBeNull();

    saveInProgress(sample({ savedAt: now }), now);
    const weekLater = now + 8 * 24 * 60 * 60 * 1000;
    expect(loadInProgress('daily:2026-12-28', weekLater)).toBeNull();
  });
});
