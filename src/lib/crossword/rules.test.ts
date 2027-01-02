import { describe, expect, it } from 'vitest';
import { addDaysToDateString } from '../rng';
import { canPlayCrosswordDate, canPlayCrosswordSelection, canReveal, revealsRemaining } from './rules';
import { isSaturday } from './select';

describe('mini crossword access', () => {
  it('gives today to everyone and the archive to Plus', () => {
    expect(canPlayCrosswordDate('2027-01-01', '2027-01-01', true, false, 64)).toBe(true);
    expect(canPlayCrosswordDate('2026-12-31', '2027-01-01', true, false, 64)).toBe(false);
    expect(canPlayCrosswordDate('2026-12-31', '2027-01-01', true, true, 64)).toBe(true);
    expect(canPlayCrosswordDate('2027-01-02', '2027-01-01', true, true, 64)).toBe(false);
    expect(canPlayCrosswordDate('2020-01-01', '2027-01-01', true, true, 64)).toBe(false);
    expect(canPlayCrosswordDate('nope', '2027-01-01', true, true, 64)).toBe(false);
    expect(canPlayCrosswordDate('2026-12-31', '2027-01-01', false, false, 64)).toBe(true);
  });

  it('keeps the free midi to the current Saturday', () => {
    let saturday = '2027-01-01';
    for (let i = 0; i < 7 && !isSaturday(saturday); i++) saturday = addDaysToDateString(saturday, 1);
    const weekday = addDaysToDateString(saturday, 1);
    expect(canPlayCrosswordSelection({ kind: 'mini', date: saturday }, saturday, true, false, 40)).toBe(true);
    expect(canPlayCrosswordSelection({ kind: 'midi', date: saturday }, saturday, true, false, 40)).toBe(true);
    expect(canPlayCrosswordSelection({ kind: 'midi', date: weekday }, weekday, true, false, 40)).toBe(false);
    expect(canPlayCrosswordSelection({ kind: 'midi-puzzle', id: '065' }, weekday, true, false, 40)).toBe(false);
    expect(canPlayCrosswordSelection({ kind: 'midi-puzzle', id: '065' }, saturday, true, true, 40)).toBe(true);
    expect(canPlayCrosswordSelection({ kind: 'classic', id: '042' }, saturday, true, false, 40)).toBe(false);
    expect(canPlayCrosswordSelection({ kind: 'classic', id: '042' }, saturday, true, true, 40)).toBe(true);
  });

  it('limits free reveals without shaming Plus', () => {
    expect(revealsRemaining(false, 0)).toBe(2);
    expect(revealsRemaining(false, 2)).toBe(0);
    expect(canReveal(false, 2)).toBe(false);
    expect(canReveal(true, 9)).toBe(true);
  });
});
