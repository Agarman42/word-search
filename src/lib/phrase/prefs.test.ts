import { describe, expect, it } from 'vitest';
import { loadPhrasePrefs, savePhrasePrefs, type PrefStore } from './prefs';

function memory(): PrefStore {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

describe('phrase prefs', () => {
  it('keeps large keys off until the player turns them on', () => {
    const store = memory();
    expect(loadPhrasePrefs(store)).toEqual({ largeKeys: false });
    savePhrasePrefs({ largeKeys: true }, store);
    expect(loadPhrasePrefs(store).largeKeys).toBe(true);
    savePhrasePrefs({ largeKeys: false }, store);
    expect(loadPhrasePrefs(store).largeKeys).toBe(false);
  });
});
