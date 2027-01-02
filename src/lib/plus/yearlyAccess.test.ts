import { describe, expect, it } from 'vitest';
import { canPlayDailyDate } from './access';
import { coversGame, type GameGrant } from './plans';

describe('yearly access', () => {
  it('keeps today free and limits a single-game grant', () => {
    expect(canPlayDailyDate('2027-01-02', '2027-01-02', true, false)).toBe(true);
    const wordSearch: GameGrant[] = [
      { game: 'word-search', periodEnd: null, cancelAtPeriodEnd: false, legacy: false },
    ];
    expect(coversGame(wordSearch, 'word-search', 1)).toBe(true);
    expect(coversGame(wordSearch, 'crossword', 1)).toBe(false);
    expect(coversGame(wordSearch, 'phrase-flip', 1)).toBe(false);
  });

  it('lets All Access cover a game that does not exist yet', () => {
    const allAccess: GameGrant[] = [
      { game: 'all', periodEnd: 10, cancelAtPeriodEnd: false, legacy: false },
    ];
    expect(coversGame(allAccess, 'future-game', 9)).toBe(true);
    expect(coversGame(allAccess, 'word-search', 10)).toBe(false);
  });
});
