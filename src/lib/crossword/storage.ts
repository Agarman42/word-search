import { addDaysToDateString } from '../rng';
import type { Direction } from './model';
import type { CrosswordSelection } from './select';
import { isSaturday } from './select';

export const CROSSWORD_STORAGE_KEY = 'wordseek-crossword-v1';

export interface CrosswordRun {
  key: string;
  puzzleId: string;
  letters: string[];
  revealed: boolean[];
  marks: boolean[];
  row: number;
  col: number;
  dir: Direction;
  skipFilled: boolean;
  revealsUsed: number;
  elapsedMs: number;
  done: boolean;
  /** Matches BuiltPuzzle.revision. Missing legacy saves are revision 1. */
  revision: number;
}

export interface CrosswordClear {
  timeMs: number;
  reveals: number;
  completedAt: number;
}

export interface CrosswordStats {
  solved: number;
  revealsUsed: number;
  totalTimeMs: number;
  bestDailyMs: number | null;
}

export interface CrosswordState {
  clears: Record<string, CrosswordClear>;
  /** Unfinished runs keyed by puzzle id, so Mini and Midi can both stay open. */
  actives: Record<string, CrosswordRun>;
  stats: CrosswordStats;
  midiStats: CrosswordStats;
  skipFilled: boolean;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function dailyKey(date: string): string {
  return `daily:${date}`;
}

export function midiKey(date: string): string {
  return `midi:${date}`;
}

export function midiPuzzleKey(id: string): string {
  return `midipuzzle:${id}`;
}

export function classicKey(id: string): string {
  return `classic:${id}`;
}

export function selectionKey(selection: CrosswordSelection): string {
  if (selection.kind === 'mini') return dailyKey(selection.date);
  if (selection.kind === 'midi') return midiKey(selection.date);
  if (selection.kind === 'midi-puzzle') return midiPuzzleKey(selection.id);
  return classicKey(selection.id);
}

function isMidiStorageKey(key: string): boolean {
  return key.startsWith('midi:') || key.startsWith('midipuzzle:');
}

export function crosswordDailyStreak(state: CrosswordState, today: string): number {
  let cursor = state.clears[dailyKey(today)] ? today : addDaysToDateString(today, -1);
  let count = 0;
  while (count < 5000 && state.clears[dailyKey(cursor)]) {
    count += 1;
    cursor = addDaysToDateString(cursor, -1);
  }
  return count;
}

function recentSaturday(today: string): string {
  let cursor = today;
  for (let step = 0; step < 7; step += 1) {
    if (isSaturday(cursor)) return cursor;
    cursor = addDaysToDateString(cursor, -1);
  }
  return today;
}

/** Midi streaks step from Saturday to Saturday. */
export function crosswordMidiStreak(state: CrosswordState, today: string): number {
  let cursor = recentSaturday(today);
  if (isSaturday(today) && !state.clears[midiKey(today)]) cursor = addDaysToDateString(today, -7);
  let count = 0;
  while (count < 5000 && state.clears[midiKey(cursor)]) {
    count += 1;
    cursor = addDaysToDateString(cursor, -7);
  }
  return count;
}

function emptyStats(): CrosswordStats {
  return { solved: 0, revealsUsed: 0, totalTimeMs: 0, bestDailyMs: null };
}

export function emptyCrosswordState(): CrosswordState {
  return {
    clears: {},
    actives: {},
    skipFilled: true,
    stats: emptyStats(),
    midiStats: emptyStats(),
  };
}

function boolList(value: unknown, length: number): boolean[] | null {
  if (!Array.isArray(value) || value.length !== length) return null;
  return value.map((item) => item === true);
}

function letterList(value: unknown, length: number): string[] | null {
  if (!Array.isArray(value) || value.length !== length) return null;
  return value.map((item) => (typeof item === 'string' && /^[A-Z]$/.test(item) ? item : ''));
}

function parseRun(value: unknown): CrosswordRun | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<CrosswordRun>;
  if (typeof raw.key !== 'string' || typeof raw.puzzleId !== 'string') return null;
  if (!Array.isArray(raw.letters) || raw.letters.length < 16) return null;
  const letters = letterList(raw.letters, raw.letters.length);
  const revealed = boolList(raw.revealed, raw.letters.length);
  const marks = boolList(raw.marks, raw.letters.length);
  if (!letters || !revealed || !marks) return null;
  if (raw.dir !== 'across' && raw.dir !== 'down') return null;
  return {
    key: raw.key,
    puzzleId: raw.puzzleId,
    letters,
    revealed,
    marks,
    row: typeof raw.row === 'number' ? Math.max(0, Math.floor(raw.row)) : 0,
    col: typeof raw.col === 'number' ? Math.max(0, Math.floor(raw.col)) : 0,
    dir: raw.dir,
    skipFilled: raw.skipFilled !== false,
    revealsUsed: typeof raw.revealsUsed === 'number' ? Math.max(0, Math.floor(raw.revealsUsed)) : 0,
    elapsedMs: typeof raw.elapsedMs === 'number' ? Math.max(0, Math.floor(raw.elapsedMs)) : 0,
    done: raw.done === true,
    revision: typeof raw.revision === 'number' && raw.revision > 0 ? Math.floor(raw.revision) : 1,
  };
}

function parseActives(parsed: { actives?: unknown; active?: unknown }): Record<string, CrosswordRun> {
  const actives: Record<string, CrosswordRun> = {};
  if (parsed.actives && typeof parsed.actives === 'object' && !Array.isArray(parsed.actives)) {
    for (const value of Object.values(parsed.actives as Record<string, unknown>)) {
      const run = parseRun(value);
      if (run && !run.done) actives[run.puzzleId] = run;
    }
  }
  const legacy = parseRun(parsed.active);
  if (legacy && !legacy.done && !actives[legacy.puzzleId]) actives[legacy.puzzleId] = legacy;
  return actives;
}

function withoutPuzzle(actives: Record<string, CrosswordRun>, puzzleId: string): Record<string, CrosswordRun> {
  if (!actives[puzzleId]) return actives;
  const next = { ...actives };
  delete next[puzzleId];
  return next;
}

function parseStats(value: unknown): CrosswordStats {
  const stats: Partial<CrosswordStats> = value && typeof value === 'object' ? (value as Partial<CrosswordStats>) : {};
  return {
    solved: typeof stats.solved === 'number' ? Math.max(0, Math.floor(stats.solved)) : 0,
    revealsUsed: typeof stats.revealsUsed === 'number' ? Math.max(0, Math.floor(stats.revealsUsed)) : 0,
    totalTimeMs: typeof stats.totalTimeMs === 'number' ? Math.max(0, Math.floor(stats.totalTimeMs)) : 0,
    bestDailyMs: typeof stats.bestDailyMs === 'number' ? Math.max(0, Math.floor(stats.bestDailyMs)) : null,
  };
}

function parseClear(value: unknown): CrosswordClear | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<CrosswordClear>;
  if (typeof raw.timeMs !== 'number') return null;
  return {
    timeMs: Math.max(0, Math.floor(raw.timeMs)),
    reveals: typeof raw.reveals === 'number' ? Math.max(0, Math.floor(raw.reveals)) : 0,
    completedAt: typeof raw.completedAt === 'number' ? raw.completedAt : 0,
  };
}

export function parseCrosswordState(raw: string | null): CrosswordState {
  if (!raw) return emptyCrosswordState();
  try {
    const parsed = JSON.parse(raw) as Partial<CrosswordState> & { active?: unknown };
    const clears: Record<string, CrosswordClear> = {};
    if (parsed.clears && typeof parsed.clears === 'object') {
      for (const [key, value] of Object.entries(parsed.clears)) {
        const clear = parseClear(value);
        if (clear) clears[key] = clear;
      }
    }
    return {
      clears,
      actives: parseActives(parsed),
      skipFilled: parsed.skipFilled !== false,
      stats: parseStats(parsed.stats),
      midiStats: parseStats(parsed.midiStats),
    };
  } catch {
    return emptyCrosswordState();
  }
}

const memory = new Map<string, string>();
const memoryStore: KeyValueStore = {
  getItem: (key) => memory.get(key) ?? null,
  setItem: (key, value) => {
    memory.set(key, value);
  },
};

function defaultStore(): KeyValueStore {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CROSSWORD_STORAGE_KEY + ':probe', '1');
      localStorage.removeItem(CROSSWORD_STORAGE_KEY + ':probe');
      return localStorage;
    }
  } catch {
    /* private mode */
  }
  return memoryStore;
}

export function loadCrosswordProgress(store: KeyValueStore = defaultStore()): CrosswordState {
  try {
    return parseCrosswordState(store.getItem(CROSSWORD_STORAGE_KEY));
  } catch {
    return emptyCrosswordState();
  }
}

export function saveCrosswordProgress(state: CrosswordState, store: KeyValueStore = defaultStore()): void {
  try {
    store.setItem(CROSSWORD_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* quota or private mode */
  }
}

export function resumeOrStart(state: CrosswordState, run: CrosswordRun): CrosswordState {
  const saved = state.actives[run.puzzleId];
  if (saved && !saved.done && saved.letters.length === run.letters.length && saved.revision === run.revision) {
    if (saved.key === run.key) return state;
    return { ...state, actives: { ...state.actives, [run.puzzleId]: { ...saved, key: run.key } } };
  }
  return { ...state, actives: { ...state.actives, [run.puzzleId]: run } };
}

export function withActive(state: CrosswordState, run: CrosswordRun): CrosswordState {
  return { ...state, actives: { ...state.actives, [run.puzzleId]: run }, skipFilled: run.skipFilled };
}

export function finishCrosswordSession(state: CrosswordState, run: CrosswordRun, now = 0): CrosswordState {
  const already = state.clears[run.key];
  const midi = isMidiStorageKey(run.key);
  const trackBest = midi || run.key.startsWith('daily:');
  let clears = state.clears;
  let stats = { ...(midi ? state.midiStats : state.stats) };
  if (!already) {
    clears = {
      ...clears,
      [run.key]: {
        timeMs: Math.max(0, Math.floor(run.elapsedMs)),
        reveals: run.revealsUsed,
        completedAt: now,
      },
    };
    stats = {
      solved: stats.solved + 1,
      revealsUsed: stats.revealsUsed + run.revealsUsed,
      totalTimeMs: stats.totalTimeMs + Math.max(0, Math.floor(run.elapsedMs)),
      bestDailyMs: trackBest
        ? stats.bestDailyMs == null
          ? run.elapsedMs
          : Math.min(stats.bestDailyMs, run.elapsedMs)
        : stats.bestDailyMs,
    };
  } else if (run.elapsedMs >= 0 && run.elapsedMs < already.timeMs) {
    clears = {
      ...clears,
      [run.key]: { ...already, timeMs: Math.floor(run.elapsedMs), completedAt: now },
    };
    if (trackBest) {
      stats = {
        ...stats,
        bestDailyMs: stats.bestDailyMs == null ? run.elapsedMs : Math.min(stats.bestDailyMs, run.elapsedMs),
      };
    }
  }
  return {
    ...state,
    clears,
    stats: midi ? state.stats : stats,
    midiStats: midi ? stats : state.midiStats,
    actives: withoutPuzzle(state.actives, run.puzzleId),
    skipFilled: run.skipFilled,
  };
}
