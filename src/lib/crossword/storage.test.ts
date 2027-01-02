import { describe, expect, it } from 'vitest';
import { blankPlay } from './play';
import { PUZZLES } from './puzzles';
import { addDaysToDateString } from '../rng';
import { isSaturday } from './select';
import {
  crosswordDailyStreak,
  crosswordMidiStreak,
  dailyKey,
  emptyCrosswordState,
  finishCrosswordSession,
  loadCrosswordProgress,
  midiKey,
  parseCrosswordState,
  resumeOrStart,
  saveCrosswordProgress,
  type CrosswordRun,
  type KeyValueStore,
} from './storage';

function memory(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

function run(partial: Partial<CrosswordRun> = {}): CrosswordRun {
  const play = blankPlay(PUZZLES[0]);
  return {
    key: dailyKey('2027-01-01'),
    puzzleId: PUZZLES[0].id,
    letters: play.letters,
    revealed: play.revealed,
    marks: play.marks,
    row: play.row,
    col: play.col,
    dir: play.dir,
    skipFilled: true,
    revealsUsed: 0,
    elapsedMs: 12000,
    done: true,
    ...partial,
  };
}

describe('mini crossword storage', () => {
  it('round-trips progress and ignores corrupt saves', () => {
    const store = memory();
    const state = finishCrosswordSession(emptyCrosswordState(), run(), 10);
    saveCrosswordProgress(state, store);
    expect(loadCrosswordProgress(store).stats.solved).toBe(1);
    expect(parseCrosswordState('{').stats.solved).toBe(0);
    expect(parseCrosswordState(null).active).toBeNull();
  });

  it('resumes a matching run and counts a daily streak once', () => {
    const fresh = run({ done: false, elapsedMs: 1000 });
    const resumed = resumeOrStart(emptyCrosswordState(), fresh);
    expect(resumeOrStart(resumed, fresh).active?.elapsedMs).toBe(1000);
    let state = finishCrosswordSession(emptyCrosswordState(), run({ key: dailyKey('2026-12-31'), elapsedMs: 5000 }), 1);
    state = finishCrosswordSession(state, run({ elapsedMs: 8000 }), 2);
    expect(state.stats.solved).toBe(2);
    expect(crosswordDailyStreak(state, '2027-01-01')).toBe(2);
    const replay = finishCrosswordSession(state, run({ elapsedMs: 3000 }), 3);
    expect(replay.stats.solved).toBe(2);
    expect(replay.clears[dailyKey('2027-01-01')].timeMs).toBe(3000);
  });

  it('keeps old mini stats and counts midi streaks on Saturdays', () => {
    const legacy = JSON.stringify({
      clears: { [dailyKey('2027-01-01')]: { timeMs: 4000, reveals: 0, completedAt: 1 } },
      stats: { solved: 3, revealsUsed: 1, totalTimeMs: 9000, bestDailyMs: 4000 },
    });
    const parsed = parseCrosswordState(legacy);
    expect(parsed.stats.solved).toBe(3);
    expect(parsed.midiStats.solved).toBe(0);
    let saturday = '2027-01-01';
    for (let i = 0; i < 7 && !isSaturday(saturday); i++) saturday = addDaysToDateString(saturday, 1);
    const prior = addDaysToDateString(saturday, -7);
    let state = finishCrosswordSession(parsed, run({ key: midiKey(prior), elapsedMs: 20000 }), 4);
    state = finishCrosswordSession(state, run({ key: midiKey(saturday), elapsedMs: 15000 }), 5);
    expect(state.stats.solved).toBe(3);
    expect(state.midiStats.solved).toBe(2);
    expect(crosswordMidiStreak(state, saturday)).toBe(2);
    expect(crosswordDailyStreak(state, '2027-01-01')).toBe(1);
  });
});
