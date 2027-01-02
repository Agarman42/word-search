import { describe, expect, it } from 'vitest';
import { emptyCrosswordState, finishCrosswordSession, type CrosswordRun } from './crossword/storage';
import {
  crosswordMilestones,
  freshMilestoneNote,
  longestStepStreak,
  phraseBestStreak,
  phraseMilestones,
} from './gameMilestones';
import { emptyPhraseState, finishPhraseSession } from './phrase/storage';

function run(key: string, elapsedMs: number, revealsUsed: number): CrosswordRun {
  return {
    key,
    puzzleId: 'p',
    letters: Array.from({ length: 16 }, () => 'A'),
    revealed: Array.from({ length: 16 }, () => false),
    marks: Array.from({ length: 16 }, () => false),
    row: 0,
    col: 0,
    dir: 'across',
    skipFilled: true,
    revealsUsed,
    elapsedMs,
    done: true,
    revision: 1,
  };
}

describe('game milestones', () => {
  it('counts a streak only when the dates step exactly', () => {
    expect(longestStepStreak(['2027-01-01', '2027-01-02', '2027-01-04'], 1)).toBe(2);
    expect(longestStepStreak(['2027-01-02', '2027-01-09', '2027-01-16'], 7)).toBe(3);
    expect(longestStepStreak([], 1)).toBe(0);
  });

  it('derives phrase milestones from existing clears', () => {
    let state = emptyPhraseState();
    expect(phraseMilestones(state)).toEqual([]);
    state = finishPhraseSession(state, 'daily:2027-01-01', {
      score: 1100,
      lettersUsed: 4,
      strikes: 0,
      vowelsBought: 0,
      completedAt: 1,
      outcome: 'solved',
    }, 'daily');
    state = finishPhraseSession(state, 'daily:2027-01-02', {
      score: 800,
      lettersUsed: 6,
      strikes: 1,
      vowelsBought: 1,
      completedAt: 2,
      outcome: 'solved',
    }, 'daily');
    state = finishPhraseSession(state, 'daily:2027-01-03', {
      score: 700,
      lettersUsed: 6,
      strikes: 1,
      vowelsBought: 0,
      completedAt: 3,
      outcome: 'solved',
    }, 'daily');
    state = finishPhraseSession(state, 'trio:2027-01-03', {
      score: 400,
      lettersUsed: 8,
      strikes: 1,
      vowelsBought: 0,
      completedAt: 4,
      outcome: 'solved',
    }, 'trio');
    expect(phraseMilestones(state).map((item) => item.id)).toEqual(['first', 'clean', 'high', 'streak', 'trio']);
    expect(phraseBestStreak(state)).toBe(3);
  });

  it('keeps a broken streak as the personal best', () => {
    let state = emptyPhraseState();
    for (const date of ['2027-01-01', '2027-01-02', '2027-01-04']) {
      state = finishPhraseSession(state, `daily:${date}`, {
        score: 500,
        lettersUsed: 5,
        strikes: 1,
        vowelsBought: 0,
        completedAt: 1,
        outcome: 'solved',
      }, 'daily');
    }
    expect(phraseBestStreak(state)).toBe(2);
  });

  it('names only the milestones this finish newly earned', () => {
    const before = phraseMilestones(emptyPhraseState());
    const after = [{ id: 'first', title: 'First flip' }, { id: 'clean', title: 'Clean board' }];
    expect(freshMilestoneNote(before, after)).toBe('New milestone: first flip solved with a clean board');
    expect(freshMilestoneNote(after, after)).toBe('');
    expect(freshMilestoneNote([], [{ id: 'first', title: 'First grid' }, { id: 'clean', title: 'No reveals' }])).toBe(
      'New milestone: first grid solved with no reveals',
    );
    expect(freshMilestoneNote([], [{ id: 'fast', title: 'Under three' }])).toBe(
      'New milestone: solved in under three minutes',
    );
  });

  it('derives crossword milestones without a stored achievement list', () => {
    let state = emptyCrosswordState();
    state = finishCrosswordSession(state, run('daily:2027-01-01', 90_000, 0));
    state = finishCrosswordSession(state, run('midi:2027-01-02', 200_000, 0));
    expect(crosswordMilestones(state).map((item) => item.id)).toEqual(['first', 'clean', 'fast', 'midi']);
  });

  it('skips milestones when the finish used a reveal', () => {
    const revealed = finishCrosswordSession(emptyCrosswordState(), run('daily:2027-01-01', 60_000, 2));
    expect(revealed.stats.solved).toBe(0);
    expect(crosswordMilestones(revealed)).toEqual([]);
    const midi = finishCrosswordSession(emptyCrosswordState(), run('midipuzzle:shore', 90_000, 1));
    expect(midi.midiStats.solved).toBe(0);
    expect(crosswordMilestones(midi)).toEqual([]);
  });
});
