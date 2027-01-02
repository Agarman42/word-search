import { describe, expect, it } from 'vitest';
import {
  PHRASE_STORAGE_KEY,
  RETIRED_WHEEL_KEYS,
  archiveKey,
  clearRetiredWheelStorage,
  dailyKey,
  emptyPhraseState,
  finishPhraseSession,
  loadPhraseProgress,
  newPersonalBests,
  parsePhraseState,
  phraseDailyStreak,
  savePhraseProgress,
  trioKey,
  withActive,
  type KeyValueStore,
  type PhraseRun,
} from './storage';

function memoryStore(seed: Record<string, string> = {}): KeyValueStore & { data: Map<string, string> } {
  const data = new Map(Object.entries(seed));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

describe('phrase storage', () => {
  it('drops letter wheel keys and leaves other saves alone', () => {
    const store = memoryStore({
      [RETIRED_WHEEL_KEYS[0]]: '{"unlockedLevel":4}',
      [RETIRED_WHEEL_KEYS[1]]: '1',
      'wordseek-settings': 'keep',
      'wordseek-crossword-v1': 'keep',
      [PHRASE_STORAGE_KEY]: '{"clears":{}}',
    });
    const loaded = loadPhraseProgress(store);
    expect(store.data.has(RETIRED_WHEEL_KEYS[0])).toBe(false);
    expect(store.data.has(RETIRED_WHEEL_KEYS[1])).toBe(false);
    expect(store.data.get('wordseek-settings')).toBe('keep');
    expect(store.data.get('wordseek-crossword-v1')).toBe('keep');
    expect(loaded.clears).toEqual({});
    clearRetiredWheelStorage(store);
    expect(store.data.get('wordseek-settings')).toBe('keep');
  });

  it('repairs bad json and keeps a daily streak', () => {
    expect(parsePhraseState('nope').stats.solved).toBe(0);
    const store = memoryStore();
    let state = finishPhraseSession(
      loadPhraseProgress(store),
      dailyKey('2027-01-01'),
      { score: 800, lettersUsed: 4, strikes: 0, vowelsBought: 1, completedAt: 1, outcome: 'solved' },
      'daily',
    );
    state = finishPhraseSession(
      state,
      dailyKey('2026-12-31'),
      { score: 700, lettersUsed: 5, strikes: 1, vowelsBought: 0, completedAt: 1, outcome: 'solved' },
      'daily',
    );
    savePhraseProgress(state, store);
    const again = loadPhraseProgress(store);
    expect(phraseDailyStreak(again, '2027-01-01')).toBe(2);
    expect(again.stats.solved).toBe(2);
    expect(again.stats.bestDailyScore).toBe(800);
    expect(again.stats.bestStrikes).toBe(0);
    expect(again.stats.bestVowels).toBe(0);
  });

  it('migrates one unfinished game and backfills bests from solved dailies', () => {
    const state = parsePhraseState(JSON.stringify({
      clears: {
        'daily:2026-12-31': { score: 900, lettersUsed: 3, strikes: 1, vowelsBought: 2, completedAt: 1 },
      },
      active: {
        key: 'daily:2027-01-01',
        puzzleId: 'piece-of-cake',
        mode: 'daily',
        called: { T: 'hit' },
        vowelsBought: 0,
        strikes: 0,
        solving: false,
        guess: '',
        elapsedMs: 0,
        trioIndex: 0,
        trioScore: 0,
        trioLetters: 0,
        trioStrikes: 0,
        trioSolved: 0,
      },
      stats: { solved: 1, bestDailyScore: 900, trios: 0 },
    }));
    expect(state.actives[dailyKey('2027-01-01')]?.puzzleId).toBe('piece-of-cake');
    expect(state.clears[dailyKey('2026-12-31')].outcome).toBe('solved');
    expect(state.stats.bestStrikes).toBe(1);
    expect(state.stats.bestVowels).toBe(2);
    expect(phraseDailyStreak(state, '2027-01-01')).toBe(1);
  });

  it('keeps a recorded loss from repairing the streak or the bests', () => {
    let state = finishPhraseSession(emptyPhraseState(), dailyKey('2027-01-01'), {
      score: 0, lettersUsed: 4, strikes: 5, vowelsBought: 1, completedAt: 1, outcome: 'failed',
    }, 'daily');
    const replay = finishPhraseSession(state, dailyKey('2027-01-01'), {
      score: 1200, lettersUsed: 2, strikes: 0, vowelsBought: 0, completedAt: 2, outcome: 'solved',
    }, 'daily');
    expect(replay.clears[dailyKey('2027-01-01')].outcome).toBe('failed');
    expect(replay.stats.solved).toBe(0);
    expect(replay.stats.bestDailyScore).toBeNull();
    expect(phraseDailyStreak(replay, '2027-01-01')).toBe(0);
    state = finishPhraseSession(replay, dailyKey('2026-12-31'), {
      score: 800, lettersUsed: 3, strikes: 0, vowelsBought: 0, completedAt: 1, outcome: 'solved',
    }, 'daily');
    expect(phraseDailyStreak(state, '2027-01-01')).toBe(1);
  });

  it('keeps a Trio loss from becoming a counted win', () => {
    const lost = finishPhraseSession(emptyPhraseState(), trioKey('2027-01-01'), {
      score: 0, lettersUsed: 4, strikes: 5, vowelsBought: 1, completedAt: 1, outcome: 'failed',
    }, 'trio');
    const replay = finishPhraseSession(lost, trioKey('2027-01-01'), {
      score: 900, lettersUsed: 2, strikes: 0, vowelsBought: 0, completedAt: 2, outcome: 'solved',
    }, 'trio');
    expect(replay.clears[trioKey('2027-01-01')].outcome).toBe('failed');
    expect(replay.clears[trioKey('2027-01-01')].score).toBe(0);
    expect(replay.stats.trios).toBe(0);
    expect(phraseDailyStreak(replay, '2027-01-01')).toBe(0);
  });

  it('keeps archive play off the daily streak and the official bests', () => {
    let state = finishPhraseSession(emptyPhraseState(), dailyKey('2026-12-30'), {
      score: 800, lettersUsed: 3, strikes: 0, vowelsBought: 0, completedAt: 1, outcome: 'solved',
    }, 'daily');
    state = finishPhraseSession(state, dailyKey('2027-01-01'), {
      score: 700, lettersUsed: 4, strikes: 1, vowelsBought: 1, completedAt: 2, outcome: 'solved',
    }, 'daily');
    const before = state.stats;
    state = finishPhraseSession(state, archiveKey('2026-12-31'), {
      score: 1400, lettersUsed: 1, strikes: 0, vowelsBought: 0, completedAt: 3, outcome: 'solved',
    }, 'archive');
    expect(phraseDailyStreak(state, '2027-01-01')).toBe(1);
    expect(state.stats.solved).toBe(2);
    expect(state.stats.bestDailyScore).toBe(before.bestDailyScore);
    expect(newPersonalBests(before, state.stats)).toEqual([]);
  });

  it('saves each unfinished game on its own key', () => {
    const run = (key: string, mode: PhraseRun['mode']): PhraseRun => ({
      key,
      puzzleId: key,
      mode,
      called: {},
      vowelsBought: 0,
      strikes: 0,
      solving: false,
      guess: '',
      elapsedMs: 0,
      trioIndex: 0,
      trioScore: 0,
      trioLetters: 0,
      trioStrikes: 0,
      trioSolved: 0,
      trioVowels: 0,
    });
    let state = withActive(emptyPhraseState(), run(dailyKey('2027-01-01'), 'daily'));
    state = withActive(state, run(archiveKey('2026-12-31'), 'archive'));
    state = withActive(state, run(trioKey('2027-01-01'), 'trio'));
    const store = memoryStore();
    savePhraseProgress(state, store);
    const loaded = loadPhraseProgress(store);
    expect(Object.keys(loaded.actives)).toEqual([
      dailyKey('2027-01-01'),
      archiveKey('2026-12-31'),
      trioKey('2027-01-01'),
    ]);
  });

  it('records a personal best only from an official daily solve', () => {
    const before = emptyPhraseState().stats;
    const won = finishPhraseSession(emptyPhraseState(), dailyKey('2027-01-01'), {
      score: 1100, lettersUsed: 4, strikes: 1, vowelsBought: 1, completedAt: 1, outcome: 'solved',
    }, 'daily');
    expect(newPersonalBests(before, won.stats)).toEqual(['score', 'strikes', 'vowels']);
    const replay = finishPhraseSession(won, dailyKey('2027-01-01'), {
      score: 1200, lettersUsed: 3, strikes: 0, vowelsBought: 0, completedAt: 2, outcome: 'solved', timeMs: 45000,
    }, 'daily');
    expect(replay.stats.bestDailyScore).toBe(1200);
    expect(replay.stats.bestStrikes).toBe(0);
    expect(replay.stats.bestVowels).toBe(0);
    expect(newPersonalBests(won.stats, replay.stats)).toEqual(['score', 'strikes', 'vowels']);
    expect(replay.stats.solved).toBe(1);
    expect(replay.clears[dailyKey('2027-01-01')].timeMs).toBe(45000);
  });

  it('keeps a clear that has no time and stores one when present', () => {
    const legacy = parsePhraseState(JSON.stringify({
      clears: {
        [dailyKey('2027-01-01')]: { score: 900, lettersUsed: 2, strikes: 0, vowelsBought: 0, completedAt: 1 },
      },
    }));
    expect(legacy.clears[dailyKey('2027-01-01')].timeMs).toBeUndefined();
    expect(legacy.clears[dailyKey('2027-01-01')].outcome).toBe('solved');
    const timed = finishPhraseSession(legacy, dailyKey('2027-01-02'), {
      score: 800, lettersUsed: 1, strikes: 0, vowelsBought: 0, completedAt: 2, outcome: 'solved', timeMs: 12000,
    }, 'daily');
    expect(timed.clears[dailyKey('2027-01-02')].timeMs).toBe(12000);
    expect(timed.actives).toEqual({});
  });
});
