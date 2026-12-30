import { describe, expect, it } from 'vitest';
import type { PlacedWord } from '../types';
import { flushPendingFind, foundWordsForSave } from './pendingFind';

const word: PlacedWord = {
  word: 'JUNO',
  direction: 'right',
  cells: [
    { row: 8, col: 1 },
    { row: 8, col: 2 },
    { row: 8, col: 3 },
    { row: 8, col: 4 },
  ],
};

describe('pending find flush', () => {
  it('calls both found and reveal-complete when a swipe is flushed', () => {
    const found: string[] = [];
    const revealed: string[] = [];
    flushPendingFind(word, {
      onWordFound: (item) => found.push(item.word),
      onRevealComplete: (item) => revealed.push(item.word),
    });
    expect(found).toEqual(['JUNO']);
    expect(revealed).toEqual(['JUNO']);
  });

  it('still finishes the puzzle when the flushed word is the last one', () => {
    const found = new Set(['A', 'B']);
    let finished = false;
    flushPendingFind(word, {
      onWordFound: (item) => {
        found.add(item.word);
        if (found.size === 3) finished = true;
      },
    });
    expect(finished).toBe(true);
  });

  it('keeps a word found just before leaving in the save list', () => {
    expect(foundWordsForSave(['JUNO'], word)).toEqual(['JUNO']);
    expect(foundWordsForSave(['LOKI'], word)).toEqual(['LOKI', 'JUNO']);
  });
});
