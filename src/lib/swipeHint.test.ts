import { describe, expect, it } from 'vitest';
import { shouldShowSwipeHint } from './swipeHint';

describe('swipe hint', () => {
  it('shows on a brand new first puzzle before any word is found', () => {
    expect(
      shouldShowSwipeHint({
        totalPuzzlesCompleted: 0,
        foundCount: 0,
        completed: false,
        dismissed: false,
      }),
    ).toBe(true);
  });

  it('stays through the first find so the board does not jump, then hides after dismiss or history', () => {
    expect(
      shouldShowSwipeHint({
        totalPuzzlesCompleted: 0,
        foundCount: 0,
        completed: false,
        dismissed: true,
      }),
    ).toBe(false);
    expect(
      shouldShowSwipeHint({
        totalPuzzlesCompleted: 0,
        foundCount: 1,
        completed: false,
        dismissed: false,
      }),
    ).toBe(true);
    expect(
      shouldShowSwipeHint({
        totalPuzzlesCompleted: 2,
        foundCount: 0,
        completed: false,
        dismissed: false,
      }),
    ).toBe(false);
  });
});
