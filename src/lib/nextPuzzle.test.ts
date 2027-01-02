import { describe, expect, it } from 'vitest';
import { addDaysToDateString } from './rng';
import { nextCrosswordDate, nextPhrasePlay, type ClearState } from './nextPuzzle';

const today = '2026-06-15';
const open = (): ClearState => 'open';

describe('play another', () => {
  it('does not offer a future puzzle or a locked archive date', () => {
    const next = nextPhrasePlay({
      today,
      date: today,
      mode: 'daily',
      hasPlus: false,
      commerceEnabled: true,
      dailyState: open,
      trioState: open,
    });
    expect(next).toBeNull();

    const unlocked = nextPhrasePlay({
      today,
      date: today,
      mode: 'daily',
      hasPlus: true,
      commerceEnabled: true,
      dailyState: (date) => (date === addDaysToDateString(today, -1) ? 'open' : 'solved'),
      trioState: () => 'solved',
    });
    expect(unlocked).toEqual({ date: addDaysToDateString(today, -1), mode: 'daily' });
    expect(unlocked && unlocked.date <= today).toBe(true);

    const crossword = nextCrosswordDate({
      today,
      date: today,
      hasPlus: false,
      commerceEnabled: true,
      solved: () => false,
    });
    expect(crossword).toBeNull();
  });

  it('starts another open puzzle after Trio without replacing today', () => {
    const next = nextPhrasePlay({
      today,
      date: today,
      mode: 'trio',
      hasPlus: false,
      commerceEnabled: true,
      dailyState: open,
      trioState: () => 'solved',
    });
    expect(next).toEqual({ date: today, mode: 'daily' });
  });
});
