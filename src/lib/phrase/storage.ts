import { addDaysToDateString } from '../rng';
import type { PhraseSession } from './model';
import { potentialScore } from './score';

export const PHRASE_STORAGE_KEY = 'wordseek-phrase-v1';

/** Letter Wheel saves. Removed without touching any other key. */
export const RETIRED_WHEEL_KEYS = ['wordseek-wheel-v1', 'wordseek-wheel-v1:probe'];

export interface PhraseClear {
  score: number;
  lettersUsed: number;
  strikes: number;
  vowelsBought: number;
  completedAt: number;
}

export interface PhraseRun {
  key: string;
  puzzleId: string;
  mode: 'daily' | 'trio';
  called: Record<string, 'hit' | 'miss'>;
  vowelsBought: number;
  strikes: number;
  solving: boolean;
  guess: string;
  elapsedMs: number;
  trioIndex: number;
  trioScore: number;
  trioLetters: number;
  trioStrikes: number;
  trioSolved: number;
  trioVowels: number;
}

export interface PhraseStats {
  solved: number;
  bestDailyScore: number | null;
  trios: number;
}

export interface PhraseState {
  clears: Record<string, PhraseClear>;
  active: PhraseRun | null;
  stats: PhraseStats;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export function dailyKey(date: string): string {
  return `daily:${date}`;
}

export function trioKey(date: string): string {
  return `trio:${date}`;
}

export function phraseDailyStreak(state: PhraseState, today: string): number {
  let cursor = state.clears[dailyKey(today)] ? today : addDaysToDateString(today, -1);
  let count = 0;
  while (count < 5000 && state.clears[dailyKey(cursor)]) {
    count += 1;
    cursor = addDaysToDateString(cursor, -1);
  }
  return count;
}

export function emptyPhraseState(): PhraseState {
  return { clears: {}, active: null, stats: { solved: 0, bestDailyScore: null, trios: 0 } };
}

export function clearRetiredWheelStorage(store?: KeyValueStore | null): void {
  if (!store?.removeItem) return;
  for (const key of RETIRED_WHEEL_KEYS) {
    try {
      store.removeItem(key);
    } catch {
      /* private mode */
    }
  }
}

function parseCalled(value: unknown): Record<string, 'hit' | 'miss'> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const called: Record<string, 'hit' | 'miss'> = {};
  for (const [letter, mark] of Object.entries(value)) {
    if (!/^[A-Z]$/.test(letter)) continue;
    if (mark === 'hit' || mark === 'miss') called[letter] = mark;
  }
  return called;
}

function parseRun(value: unknown): PhraseRun | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<PhraseRun>;
  if (typeof raw.key !== 'string' || typeof raw.puzzleId !== 'string') return null;
  if (raw.mode !== 'daily' && raw.mode !== 'trio') return null;
  const called = parseCalled(raw.called);
  if (!called) return null;
  return {
    key: raw.key,
    puzzleId: raw.puzzleId,
    mode: raw.mode,
    called,
    vowelsBought: typeof raw.vowelsBought === 'number' ? Math.max(0, Math.floor(raw.vowelsBought)) : 0,
    strikes: typeof raw.strikes === 'number' ? Math.max(0, Math.floor(raw.strikes)) : 0,
    solving: raw.solving === true,
    guess: typeof raw.guess === 'string' ? raw.guess.replace(/[^A-Z]/g, '').slice(0, 80) : '',
    elapsedMs: typeof raw.elapsedMs === 'number' ? Math.max(0, Math.floor(raw.elapsedMs)) : 0,
    trioIndex: typeof raw.trioIndex === 'number' ? Math.max(0, Math.floor(raw.trioIndex)) : 0,
    trioScore: typeof raw.trioScore === 'number' ? Math.max(0, Math.floor(raw.trioScore)) : 0,
    trioLetters: typeof raw.trioLetters === 'number' ? Math.max(0, Math.floor(raw.trioLetters)) : 0,
    trioStrikes: typeof raw.trioStrikes === 'number' ? Math.max(0, Math.floor(raw.trioStrikes)) : 0,
    trioSolved: typeof raw.trioSolved === 'number' ? Math.max(0, Math.floor(raw.trioSolved)) : 0,
    trioVowels: typeof raw.trioVowels === 'number' ? Math.max(0, Math.floor(raw.trioVowels)) : 0,
  };
}

function parseClear(value: unknown): PhraseClear | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<PhraseClear>;
  if (typeof raw.score !== 'number') return null;
  return {
    score: Math.max(0, Math.floor(raw.score)),
    lettersUsed: typeof raw.lettersUsed === 'number' ? Math.max(0, Math.floor(raw.lettersUsed)) : 0,
    strikes: typeof raw.strikes === 'number' ? Math.max(0, Math.floor(raw.strikes)) : 0,
    vowelsBought: typeof raw.vowelsBought === 'number' ? Math.max(0, Math.floor(raw.vowelsBought)) : 0,
    completedAt: typeof raw.completedAt === 'number' ? raw.completedAt : 0,
  };
}

export function parsePhraseState(raw: string | null): PhraseState {
  if (!raw) return emptyPhraseState();
  try {
    const parsed = JSON.parse(raw) as Partial<PhraseState>;
    const clears: Record<string, PhraseClear> = {};
    if (parsed.clears && typeof parsed.clears === 'object') {
      for (const [key, value] of Object.entries(parsed.clears)) {
        const clear = parseClear(value);
        if (clear) clears[key] = clear;
      }
    }
    const stats: Partial<PhraseStats> = parsed.stats ?? {};
    return {
      clears,
      active: parseRun(parsed.active),
      stats: {
        solved: typeof stats.solved === 'number' ? Math.max(0, Math.floor(stats.solved)) : 0,
        bestDailyScore: typeof stats.bestDailyScore === 'number' ? Math.max(0, Math.floor(stats.bestDailyScore)) : null,
        trios: typeof stats.trios === 'number' ? Math.max(0, Math.floor(stats.trios)) : 0,
      },
    };
  } catch {
    return emptyPhraseState();
  }
}

const memory = new Map<string, string>();
const memoryStore: KeyValueStore = {
  getItem: (key) => memory.get(key) ?? null,
  setItem: (key, value) => {
    memory.set(key, value);
  },
  removeItem: (key) => {
    memory.delete(key);
  },
};

function defaultStore(): KeyValueStore {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PHRASE_STORAGE_KEY + ':probe', '1');
      localStorage.removeItem(PHRASE_STORAGE_KEY + ':probe');
      return localStorage;
    }
  } catch {
    /* private mode */
  }
  return memoryStore;
}

export function loadPhraseProgress(store: KeyValueStore = defaultStore()): PhraseState {
  clearRetiredWheelStorage(store);
  try {
    return parsePhraseState(store.getItem(PHRASE_STORAGE_KEY));
  } catch {
    return emptyPhraseState();
  }
}

export function savePhraseProgress(state: PhraseState, store: KeyValueStore = defaultStore()): void {
  try {
    store.setItem(PHRASE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* quota or private mode */
  }
}

export function sessionFromRun(run: PhraseRun): PhraseSession {
  const session: PhraseSession = {
    puzzleId: run.puzzleId,
    called: run.called,
    vowelsBought: run.vowelsBought,
    strikes: run.strikes,
    solving: run.solving,
    guess: run.guess,
    status: 'playing',
    score: 0,
  };
  return { ...session, score: potentialScore(session) };
}

export function runFromSession(
  key: string,
  mode: 'daily' | 'trio',
  session: PhraseSession,
  extra: Pick<PhraseRun, 'elapsedMs' | 'trioIndex' | 'trioScore' | 'trioLetters' | 'trioStrikes' | 'trioSolved' | 'trioVowels'>,
): PhraseRun {
  return {
    key,
    puzzleId: session.puzzleId,
    mode,
    called: session.called,
    vowelsBought: session.vowelsBought,
    strikes: session.strikes,
    solving: session.solving,
    guess: session.guess,
    ...extra,
  };
}

export function finishPhraseSession(
  state: PhraseState,
  key: string,
  clear: PhraseClear,
  kind: 'daily' | 'trio',
): PhraseState {
  const already = state.clears[key];
  let clears = state.clears;
  let stats = { ...state.stats };
  if (!already) {
    clears = { ...clears, [key]: clear };
    stats = {
      solved: stats.solved + (kind === 'daily' ? 1 : 0),
      bestDailyScore:
        kind === 'daily'
          ? stats.bestDailyScore == null
            ? clear.score
            : Math.max(stats.bestDailyScore, clear.score)
          : stats.bestDailyScore,
      trios: stats.trios + (kind === 'trio' ? 1 : 0),
    };
  } else if (clear.score > already.score) {
    clears = { ...clears, [key]: { ...already, score: clear.score, lettersUsed: clear.lettersUsed, strikes: clear.strikes, vowelsBought: clear.vowelsBought } };
    if (kind === 'daily') {
      stats = {
        ...stats,
        bestDailyScore: stats.bestDailyScore == null ? clear.score : Math.max(stats.bestDailyScore, clear.score),
      };
    }
  }
  return { ...state, clears, stats, active: null };
}
