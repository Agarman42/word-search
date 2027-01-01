import { describe, expect, it } from 'vitest';
import {
  dailyKey,
  emptyWheelState,
  finishWheelSession,
  levelKey,
  wheelDailyStreak,
  loadWheelProgress,
  parseWheelState,
  resumeOrStart,
  saveWheelProgress,
  withActive,
  type KeyValueStore,
  type WheelRun,
} from './storage';

function memoryStore(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

function run(partial: Partial<WheelRun> = {}): WheelRun {
  return {
    seed: 'wheel-level-1',
    kind: 'level',
    key: levelKey(1),
    found: ['CAT'],
    bonus: ['ACT'],
    hintsUsed: 1,
    revealed: ['0,0'],
    elapsedMs: 5000,
    letterOrder: ['C', 'A', 'T', 'E', 'S'],
    ...partial,
  };
}

describe('wheel storage', () => {
  it('round-trips progress and ignores corrupt payloads', () => {
    const store = memoryStore();
    expect(parseWheelState('{').unlockedLevel).toBe(1);
    const started = resumeOrStart(emptyWheelState(), {
      seed: 'wheel-level-1',
      kind: 'level',
      key: levelKey(1),
      letters: ['C', 'A', 'T', 'E', 'S'],
    });
    const playing = withActive(started, run());
    saveWheelProgress(playing, store);
    const loaded = loadWheelProgress(store);
    expect(loaded.active?.found).toEqual(['CAT']);
    const resumed = resumeOrStart(loaded, {
      seed: 'wheel-level-1',
      kind: 'level',
      key: levelKey(1),
      letters: ['S', 'E', 'T', 'A', 'C'],
    });
    expect(resumed.active?.found).toEqual(['CAT']);
  });

  it('counts a clear once and only unlocks the frontier', () => {
    const first = finishWheelSession(emptyWheelState(), run(), 1000);
    expect(first.stats.solved).toBe(1);
    expect(first.stats.bonusFound).toBe(1);
    expect(first.unlockedLevel).toBe(2);
    expect(first.active).toBeNull();
    const replay = finishWheelSession(
      first,
      run({ elapsedMs: 9000, bonus: ['ACT', 'SEA'], hintsUsed: 2 }),
      2000,
    );
    expect(replay.stats.solved).toBe(1);
    expect(replay.stats.bonusFound).toBe(1);
    expect(replay.stats.hintsUsed).toBe(1);
    expect(replay.unlockedLevel).toBe(2);
    const skipped = finishWheelSession(first, run({ key: levelKey(4), seed: 'wheel-level-4' }), 3000);
    expect(skipped.unlockedLevel).toBe(2);
    expect(skipped.stats.solved).toBe(2);
  });

  it('keeps the faster daily time without adding another solve', () => {
    const key = dailyKey('2026-04-02');
    const first = finishWheelSession(
      emptyWheelState(),
      run({ kind: 'daily', key, seed: 'wheel-daily-2026-04-02', elapsedMs: 8000 }),
      1000,
    );
    expect(first.stats.bestDailyMs).toBe(8000);
    const slower = finishWheelSession(
      first,
      run({ kind: 'daily', key, seed: 'wheel-daily-2026-04-02', elapsedMs: 9000, bonus: [] }),
      2000,
    );
    expect(slower.stats.solved).toBe(1);
    expect(slower.stats.bestDailyMs).toBe(8000);
    const faster = finishWheelSession(
      slower,
      run({ kind: 'daily', key, seed: 'wheel-daily-2026-04-02', elapsedMs: 4000, bonus: [] }),
      3000,
    );
    expect(faster.stats.solved).toBe(1);
    expect(faster.stats.bestDailyMs).toBe(4000);
    expect(faster.clears[key].timeMs).toBe(4000);
  });

  it('keeps a faster level time and counts a daily streak', () => {
    const first = finishWheelSession(emptyWheelState(), run({ elapsedMs: 8000 }), 1);
    const faster = finishWheelSession(first, run({ elapsedMs: 3000 }), 2);
    expect(faster.stats.solved).toBe(1);
    expect(faster.clears[levelKey(1)].timeMs).toBe(3000);
    let state = emptyWheelState();
    state = finishWheelSession(state, run({ kind: 'daily', key: dailyKey('2026-04-01'), seed: 'a' }), 1);
    state = finishWheelSession(state, run({ kind: 'daily', key: dailyKey('2026-04-02'), seed: 'b' }), 2);
    expect(wheelDailyStreak(state, '2026-04-02')).toBe(2);
    expect(wheelDailyStreak(state, '2026-04-03')).toBe(2);
    expect(wheelDailyStreak(state, '2026-04-04')).toBe(0);
  });
});
