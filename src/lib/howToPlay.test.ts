/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import { HOW_TO, hasSeenHowTo, howToStorageKey, markHowToSeen, resetHowToSeenForTests, type HowToGame } from './howToPlay';

const GAMES: HowToGame[] = ['word-search', 'phrase', 'crossword'];

afterEach(() => {
  resetHowToSeenForTests();
  localStorage.clear();
});

describe('how to play memory', () => {
  it('remembers each game separately and can reopen after it is seen', () => {
    for (const game of GAMES) expect(hasSeenHowTo(game)).toBe(false);
    markHowToSeen('phrase');
    expect(hasSeenHowTo('phrase')).toBe(true);
    expect(localStorage.getItem(howToStorageKey('phrase'))).toBe('1');
    expect(hasSeenHowTo('crossword')).toBe(false);
    expect(hasSeenHowTo('word-search')).toBe(false);
    markHowToSeen('crossword');
    markHowToSeen('word-search');
    resetHowToSeenForTests();
    expect(hasSeenHowTo('phrase')).toBe(true);
    expect(hasSeenHowTo('crossword')).toBe(true);
    expect(hasSeenHowTo('word-search')).toBe(true);
  });

  it('fails gracefully when storage is unavailable', () => {
    const original = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('blocked');
      },
    });
    try {
      expect(() => markHowToSeen('phrase')).not.toThrow();
      expect(hasSeenHowTo('phrase')).toBe(true);
      resetHowToSeenForTests();
      expect(hasSeenHowTo('phrase')).toBe(false);
    } finally {
      Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: original });
    }
  });

  it('keeps every card to a short set of rows', () => {
    for (const game of GAMES) {
      const rows = HOW_TO[game].rows;
      expect(rows.length).toBeGreaterThanOrEqual(4);
      expect(rows.length).toBeLessThanOrEqual(6);
      for (const row of rows) {
        expect(row.title.length).toBeGreaterThan(0);
        expect(row.body.length).toBeLessThan(180);
        expect(row.body.includes('\u2014')).toBe(false);
      }
    }
    expect(HOW_TO.phrase.rows.map((row) => row.title)).toEqual([
      '5 strikes',
      '3 vowel coins',
      'Consonants are free',
      'Solve',
      'Score',
      'Trio',
    ]);
  });
});
