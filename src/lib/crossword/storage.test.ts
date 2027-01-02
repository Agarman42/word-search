import { describe, expect, it } from 'vitest';
import { blankPlay } from './play';
import { MIDI_PUZZLES, MINI_PUZZLES, PUZZLES } from './puzzles';
import type { BuiltPuzzle } from './model';
import { addDaysToDateString, todayString } from '../rng';
import { isSaturday } from './select';
import {
  classicKey,
  crosswordClassicStreak,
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
  setCrosswordSkipFilled,
  withActive,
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
    revision: PUZZLES[0].revision,
    ...partial,
  };
}

function openRun(puzzle: BuiltPuzzle, key: string, letter: string, elapsedMs: number, revealsUsed: number): CrosswordRun {
  const count = puzzle.size * puzzle.size;
  const letters = Array.from({ length: count }, () => '');
  letters[0] = letter;
  const marks = Array.from({ length: count }, () => false);
  marks[1] = true;
  const revealed = Array.from({ length: count }, () => false);
  revealed[2] = true;
  return {
    key,
    puzzleId: puzzle.id,
    letters,
    revealed,
    marks,
    row: 2,
    col: 1,
    dir: 'down',
    skipFilled: true,
    revealsUsed,
    elapsedMs,
    done: false,
    revision: puzzle.revision,
  };
}

function expectKept(saved: CrosswordRun | undefined, source: CrosswordRun) {
  expect(saved?.letters).toEqual(source.letters);
  expect(saved?.marks).toEqual(source.marks);
  expect(saved?.revealed).toEqual(source.revealed);
  expect(saved?.revealsUsed).toBe(source.revealsUsed);
  expect(saved?.elapsedMs).toBe(source.elapsedMs);
}

describe('mini crossword storage', () => {
  it('round-trips progress and ignores corrupt saves', () => {
    const store = memory();
    const state = finishCrosswordSession(emptyCrosswordState(), run(), 10);
    saveCrosswordProgress(state, store);
    expect(loadCrosswordProgress(store).stats.solved).toBe(1);
    expect(parseCrosswordState('{').stats.solved).toBe(0);
    expect(parseCrosswordState(null).actives).toEqual({});
  });

  it('saves skip filled without dropping clears', () => {
    const store = memory();
    saveCrosswordProgress(finishCrosswordSession(emptyCrosswordState(), run(), 10), store);
    expect(setCrosswordSkipFilled(false, store).skipFilled).toBe(false);
    const loaded = loadCrosswordProgress(store);
    expect(loaded.skipFilled).toBe(false);
    expect(loaded.stats.solved).toBe(1);
    expect(loaded.clears[dailyKey('2027-01-01')]?.timeMs).toBeGreaterThan(0);
  });

  it('resumes a matching run and counts a daily streak once', () => {
    const fresh = run({ done: false, elapsedMs: 1000 });
    const resumed = resumeOrStart(emptyCrosswordState(), fresh);
    expect(resumeOrStart(resumed, fresh).actives[fresh.puzzleId]?.elapsedMs).toBe(1000);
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

  it('migrates a single active run into the per-puzzle map', () => {
    const mini = openRun(MINI_PUZZLES[0], dailyKey('2027-01-02'), 'R', 4500, 1);
    const legacy = { ...mini } as Omit<CrosswordRun, 'revision'> & { revision?: number };
    delete legacy.revision;
    const parsed = parseCrosswordState(JSON.stringify({ active: legacy, clears: {}, stats: { solved: 2 } }));
    expectKept(parsed.actives[mini.puzzleId], { ...mini, revision: 1 });
    expect(parsed.stats.solved).toBe(2);
    const midi = openRun(MIDI_PUZZLES[0], midiKey('2027-01-02'), 'C', 8000, 0);
    const both = parseCrosswordState(JSON.stringify({ active: legacy, actives: { [midi.puzzleId]: midi } }));
    expectKept(both.actives[mini.puzzleId], { ...mini, revision: 1 });
    expectKept(both.actives[midi.puzzleId], midi);
  });

  it('keeps Mini progress when a Midi is opened, and the reverse', () => {
    const mini = openRun(MINI_PUZZLES[0], dailyKey('2027-01-02'), 'R', 4500, 1);
    const midi = openRun(MIDI_PUZZLES[0], midiKey('2027-01-02'), 'C', 9100, 2);
    const store = memory();

    let state = withActive(emptyCrosswordState(), mini);
    state = resumeOrStart(state, midi);
    expectKept(state.actives[mini.puzzleId], mini);
    expectKept(state.actives[midi.puzzleId], midi);
    state = resumeOrStart(state, { ...mini, letters: Array(mini.letters.length).fill(''), elapsedMs: 0, revealsUsed: 0, marks: Array(mini.marks.length).fill(false), revealed: Array(mini.revealed.length).fill(false) });
    expectKept(state.actives[mini.puzzleId], mini);
    expectKept(state.actives[midi.puzzleId], midi);

    saveCrosswordProgress(state, store);
    const loaded = loadCrosswordProgress(store);
    expectKept(loaded.actives[mini.puzzleId], mini);
    expectKept(loaded.actives[midi.puzzleId], midi);

    const midiFirst = resumeOrStart(withActive(emptyCrosswordState(), midi), mini);
    expectKept(midiFirst.actives[midi.puzzleId], midi);
    expectKept(midiFirst.actives[mini.puzzleId], mini);
    const blankMidi = {
      ...midi,
      letters: Array(midi.letters.length).fill(''),
      marks: Array(midi.marks.length).fill(false),
      revealed: Array(midi.revealed.length).fill(false),
      elapsedMs: 0,
      revealsUsed: 0,
    };
    const backToMidi = resumeOrStart(midiFirst, blankMidi);
    expectKept(backToMidi.actives[midi.puzzleId], midi);
    expectKept(backToMidi.actives[mini.puzzleId], mini);

    const finished = finishCrosswordSession(backToMidi, midi, 9);
    expect(finished.actives[midi.puzzleId]).toBeUndefined();
    expectKept(finished.actives[mini.puzzleId], mini);
  });

  it('does not count a reveal as a solve, streak, or personal best', () => {
    const revealed = finishCrosswordSession(emptyCrosswordState(), run({ revealsUsed: 2, elapsedMs: 4000 }), 10);
    expect(revealed.stats.solved).toBe(0);
    expect(revealed.stats.bestDailyMs).toBeNull();
    expect(revealed.clears[dailyKey('2027-01-01')].outcome).toBe('revealed');
    expect(crosswordDailyStreak(revealed, '2027-01-01')).toBe(0);
    const clean = finishCrosswordSession(revealed, run({ revealsUsed: 0, elapsedMs: 9000 }), 11);
    expect(clean.stats.solved).toBe(1);
    expect(clean.stats.bestDailyMs).toBe(9000);
    expect(clean.clears[dailyKey('2027-01-01')].outcome).toBe('solved');
    const again = finishCrosswordSession(clean, run({ revealsUsed: 3, elapsedMs: 1000 }), 12);
    expect(again.stats.solved).toBe(1);
    expect(again.stats.bestDailyMs).toBe(9000);
    expect(again.clears[dailyKey('2027-01-01')].outcome).toBe('solved');
    expect(again.clears[dailyKey('2027-01-01')].timeMs).toBe(9000);
  });

  it('keeps a legacy clear without outcome as a solve', () => {
    const parsed = parseCrosswordState(JSON.stringify({
      clears: { [dailyKey('2027-01-01')]: { timeMs: 4000, reveals: 2, completedAt: 1 } },
      stats: { solved: 1, revealsUsed: 2, totalTimeMs: 4000, bestDailyMs: 4000 },
    }));
    expect(parsed.clears[dailyKey('2027-01-01')].outcome).toBe('solved');
    expect(crosswordDailyStreak(parsed, '2027-01-01')).toBe(1);
    expect(parsed.stats.solved).toBe(1);
  });

  it('counts a classic streak from clean solves on consecutive days', () => {
    const today = todayString();
    const yesterday = addDaysToDateString(today, -1);
    const noon = (date: string) => {
      const [year, month, day] = date.split('-').map(Number);
      return new Date(year, (month ?? 1) - 1, day ?? 1, 12).getTime();
    };
    let state = finishCrosswordSession(
      emptyCrosswordState(),
      run({ key: classicKey('a'), elapsedMs: 8000 }),
      noon(yesterday),
    );
    state = finishCrosswordSession(state, run({ key: classicKey('b'), elapsedMs: 7000 }), noon(today));
    expect(crosswordClassicStreak(state, today)).toBe(2);
    expect(crosswordDailyStreak(state, today)).toBe(0);
    const assisted = finishCrosswordSession(
      emptyCrosswordState(),
      run({ key: classicKey('c'), revealsUsed: 2, elapsedMs: 1000 }),
      noon(today),
    );
    expect(crosswordClassicStreak(assisted, today)).toBe(0);
    expect(assisted.stats.solved).toBe(0);
  });

  it('drops saved letters when the puzzle grid revision changes', () => {
    const mini = openRun(MINI_PUZZLES[0], dailyKey('2027-01-02'), 'R', 4500, 1);
    const midi = openRun(MIDI_PUZZLES[0], midiKey('2027-01-02'), 'C', 9100, 2);
    const state = withActive(withActive(emptyCrosswordState(), mini), midi);
    const refilled = { ...midi, revision: midi.revision + 1, letters: Array(midi.letters.length).fill(''), marks: Array(midi.marks.length).fill(false), revealed: Array(midi.revealed.length).fill(false), elapsedMs: 0, revealsUsed: 0 };
    const next = resumeOrStart(state, refilled);
    expect(next.actives[midi.puzzleId]?.letters.every((letter) => letter === '')).toBe(true);
    expect(next.actives[midi.puzzleId]?.elapsedMs).toBe(0);
    expect(next.actives[midi.puzzleId]?.revealsUsed).toBe(0);
    expectKept(next.actives[mini.puzzleId], mini);
  });
});
