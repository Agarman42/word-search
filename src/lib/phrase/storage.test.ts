import { describe, expect, it } from 'vitest';
import {
  PHRASE_STORAGE_KEY,
  RETIRED_WHEEL_KEYS,
  clearRetiredWheelStorage,
  dailyKey,
  finishPhraseSession,
  loadPhraseProgress,
  parsePhraseState,
  phraseDailyStreak,
  savePhraseProgress,
  type KeyValueStore,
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
      { score: 800, lettersUsed: 4, strikes: 0, vowelsBought: 1, completedAt: 1 },
      'daily',
    );
    state = finishPhraseSession(
      state,
      dailyKey('2026-12-31'),
      { score: 700, lettersUsed: 5, strikes: 1, vowelsBought: 0, completedAt: 1 },
      'daily',
    );
    savePhraseProgress(state, store);
    const again = loadPhraseProgress(store);
    expect(phraseDailyStreak(again, '2027-01-01')).toBe(2);
    expect(again.stats.solved).toBe(2);
    expect(again.stats.bestDailyScore).toBe(800);
  });
});
