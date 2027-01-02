import { addDaysToDateString } from '../rng';
import { DIFFICULTY_IDS, type DifficultyId } from './difficulty';
import type { PhraseSession } from './model';
import { potentialScore } from './score';

export const PHRASE_STORAGE_KEY = 'wordseek-phrase-v1';

/** Letter Wheel saves. Removed without touching any other key. */
export const RETIRED_WHEEL_KEYS = ['wordseek-wheel-v1', 'wordseek-wheel-v1:probe'];

export type PhraseOutcome = 'solved' | 'failed';
export type PhraseKind = 'daily' | 'archive' | 'trio';

export interface PhraseRecap {
  text: string;
  letters: number;
}

export interface PhraseClear {
  score: number;
  lettersUsed: number;
  strikes: number;
  vowelsBought: number;
  completedAt: number;
  outcome: PhraseOutcome;
  /** Wall-clock time. Older clears omit it. */
  timeMs?: number;
  /** Per-phrase letters for a Trio. Older clears omit it. */
  phrases?: PhraseRecap[];
}

export interface PhraseRun {
  key: string;
  puzzleId: string;
  mode: PhraseKind;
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
  /** Weekday ramp captured when the run started. Missing Trio saves stay Moderate. */
  level?: DifficultyId;
  /** Phrases already solved in this Trio. Older runs omit it. */
  trioPhrases?: PhraseRecap[];
}

export interface PhraseStats {
  solved: number;
  bestDailyScore: number | null;
  bestStrikes: number | null;
  bestVowels: number | null;
  trios: number;
}

export interface PhraseState {
  clears: Record<string, PhraseClear>;
  actives: Record<string, PhraseRun>;
  stats: PhraseStats;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export type PersonalBestKind = 'score' | 'strikes' | 'vowels';

export function dailyKey(date: string): string {
  return `daily:${date}`;
}

export function archiveKey(date: string): string {
  return `archive:${date}`;
}

export function trioKey(date: string): string {
  return `trio:${date}`;
}

function solvedDaily(clear: PhraseClear | undefined): boolean {
  return Boolean(clear && clear.outcome !== 'failed');
}

export function phraseDailyStreak(state: PhraseState, today: string): number {
  let cursor = solvedDaily(state.clears[dailyKey(today)]) ? today : addDaysToDateString(today, -1);
  let count = 0;
  while (count < 5000 && solvedDaily(state.clears[dailyKey(cursor)])) {
    count += 1;
    cursor = addDaysToDateString(cursor, -1);
  }
  return count;
}

export function emptyPhraseState(): PhraseState {
  return {
    clears: {},
    actives: {},
    stats: { solved: 0, bestDailyScore: null, bestStrikes: null, bestVowels: null, trios: 0 },
  };
}

export function newPersonalBests(before: PhraseStats, after: PhraseStats): PersonalBestKind[] {
  const found: PersonalBestKind[] = [];
  if (after.bestDailyScore != null && (before.bestDailyScore == null || after.bestDailyScore > before.bestDailyScore)) {
    found.push('score');
  }
  if (after.bestStrikes != null && (before.bestStrikes == null || after.bestStrikes < before.bestStrikes)) {
    found.push('strikes');
  }
  if (after.bestVowels != null && (before.bestVowels == null || after.bestVowels < before.bestVowels)) {
    found.push('vowels');
  }
  return found;
}

export function withActive(state: PhraseState, run: PhraseRun): PhraseState {
  return { ...state, actives: { ...state.actives, [run.key]: run } };
}

export function withoutActive(state: PhraseState, key: string): PhraseState {
  if (!state.actives[key]) return state;
  const actives = { ...state.actives };
  delete actives[key];
  return { ...state, actives };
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

function parseRecapList(value: unknown): PhraseRecap[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const list: PhraseRecap[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as { text?: unknown; letters?: unknown };
    if (typeof raw.text !== 'string') continue;
    const text = raw.text.replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!text) continue;
    const letters = typeof raw.letters === 'number' && Number.isFinite(raw.letters)
      ? Math.max(0, Math.floor(raw.letters))
      : 0;
    list.push({ text, letters });
  }
  return list.length > 0 ? list : undefined;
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
  if (raw.mode !== 'daily' && raw.mode !== 'archive' && raw.mode !== 'trio') return null;
  const called = parseCalled(raw.called);
  if (!called) return null;
  const run: PhraseRun = {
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
  if (typeof raw.level === 'string' && (DIFFICULTY_IDS as readonly string[]).includes(raw.level)) {
    run.level = raw.level as DifficultyId;
  }
  const trioPhrases = parseRecapList(raw.trioPhrases);
  if (trioPhrases) run.trioPhrases = trioPhrases;
  return run;
}

function parseClear(value: unknown): PhraseClear | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<PhraseClear>;
  if (typeof raw.score !== 'number') return null;
  const clear: PhraseClear = {
    score: Math.max(0, Math.floor(raw.score)),
    lettersUsed: typeof raw.lettersUsed === 'number' ? Math.max(0, Math.floor(raw.lettersUsed)) : 0,
    strikes: typeof raw.strikes === 'number' ? Math.max(0, Math.floor(raw.strikes)) : 0,
    vowelsBought: typeof raw.vowelsBought === 'number' ? Math.max(0, Math.floor(raw.vowelsBought)) : 0,
    completedAt: typeof raw.completedAt === 'number' ? raw.completedAt : 0,
    outcome: raw.outcome === 'failed' ? 'failed' : 'solved',
  };
  if (typeof raw.timeMs === 'number' && Number.isFinite(raw.timeMs)) {
    clear.timeMs = Math.max(0, Math.floor(raw.timeMs));
  }
  const phrases = parseRecapList(raw.phrases);
  if (phrases) clear.phrases = phrases;
  return clear;
}

function bestsFromClears(clears: Record<string, PhraseClear>): Pick<PhraseStats, 'bestStrikes' | 'bestVowels'> {
  let bestStrikes: number | null = null;
  let bestVowels: number | null = null;
  for (const [key, clear] of Object.entries(clears)) {
    if (!key.startsWith('daily:') || clear.outcome === 'failed') continue;
    bestStrikes = bestStrikes == null ? clear.strikes : Math.min(bestStrikes, clear.strikes);
    bestVowels = bestVowels == null ? clear.vowelsBought : Math.min(bestVowels, clear.vowelsBought);
  }
  return { bestStrikes, bestVowels };
}

function readCount(value: unknown, fallback: number | null): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, Math.floor(value));
  if (value === null) return null;
  return fallback;
}

function parseActives(parsed: { actives?: unknown; active?: unknown }): Record<string, PhraseRun> {
  const actives: Record<string, PhraseRun> = {};
  if (parsed.actives && typeof parsed.actives === 'object' && !Array.isArray(parsed.actives)) {
    for (const value of Object.values(parsed.actives as Record<string, unknown>)) {
      const run = parseRun(value);
      if (run) actives[run.key] = run;
    }
    return actives;
  }
  const legacy = parseRun(parsed.active);
  if (legacy) actives[legacy.key] = legacy;
  return actives;
}

export function parsePhraseState(raw: string | null): PhraseState {
  if (!raw) return emptyPhraseState();
  try {
    const parsed = JSON.parse(raw) as Partial<PhraseState> & { active?: unknown };
    const clears: Record<string, PhraseClear> = {};
    if (parsed.clears && typeof parsed.clears === 'object') {
      for (const [key, value] of Object.entries(parsed.clears)) {
        const clear = parseClear(value);
        if (clear) clears[key] = clear;
      }
    }
    const stats: Partial<PhraseStats> = parsed.stats ?? {};
    const backfill = bestsFromClears(clears);
    return {
      clears,
      actives: parseActives(parsed),
      stats: {
        solved: typeof stats.solved === 'number' ? Math.max(0, Math.floor(stats.solved)) : 0,
        bestDailyScore: typeof stats.bestDailyScore === 'number' ? Math.max(0, Math.floor(stats.bestDailyScore)) : null,
        bestStrikes: readCount(stats.bestStrikes, backfill.bestStrikes),
        bestVowels: readCount(stats.bestVowels, backfill.bestVowels),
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
    free: [],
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
  mode: PhraseKind,
  session: PhraseSession,
  extra: Pick<PhraseRun, 'elapsedMs' | 'trioIndex' | 'trioScore' | 'trioLetters' | 'trioStrikes' | 'trioSolved' | 'trioVowels' | 'level' | 'trioPhrases'>,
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

function dropActive(actives: Record<string, PhraseRun>, key: string): Record<string, PhraseRun> {
  if (!actives[key]) return actives;
  const next = { ...actives };
  delete next[key];
  return next;
}

function considerDailyBests(stats: PhraseStats, clear: PhraseClear): PhraseStats {
  return {
    ...stats,
    bestDailyScore: stats.bestDailyScore == null ? clear.score : Math.max(stats.bestDailyScore, clear.score),
    bestStrikes: stats.bestStrikes == null ? clear.strikes : Math.min(stats.bestStrikes, clear.strikes),
    bestVowels: stats.bestVowels == null ? clear.vowelsBought : Math.min(stats.bestVowels, clear.vowelsBought),
  };
}

export function finishPhraseSession(
  state: PhraseState,
  key: string,
  clear: PhraseClear,
  kind: PhraseKind,
): PhraseState {
  const already = state.clears[key];
  const actives = dropActive(state.actives, key);
  const outcome: PhraseOutcome = clear.outcome === 'failed' ? 'failed' : 'solved';
  if (already?.outcome === 'failed' || (already && outcome === 'failed')) {
    return { ...state, actives };
  }
  if (outcome === 'failed') {
    return {
      ...state,
      clears: { ...state.clears, [key]: { ...clear, outcome: 'failed', score: 0 } },
      actives,
    };
  }
  const stored: PhraseClear = { ...clear, outcome: 'solved' };
  if (!already) {
    let stats = state.stats;
    if (kind === 'daily') stats = { ...considerDailyBests(stats, stored), solved: stats.solved + 1 };
    else if (kind === 'trio') stats = { ...stats, trios: stats.trios + 1 };
    return { ...state, clears: { ...state.clears, [key]: stored }, stats, actives };
  }
  let clears = state.clears;
  let stats = state.stats;
  if (stored.score > already.score) {
    clears = {
      ...clears,
      [key]: {
        ...already,
        score: stored.score,
        lettersUsed: stored.lettersUsed,
        strikes: stored.strikes,
        vowelsBought: stored.vowelsBought,
        outcome: 'solved',
        ...(typeof stored.timeMs === 'number' ? { timeMs: stored.timeMs } : {}),
        ...(stored.phrases ? { phrases: stored.phrases } : already.phrases ? { phrases: already.phrases } : {}),
      },
    };
  } else if (stored.phrases && !already.phrases) {
    clears = { ...clears, [key]: { ...already, phrases: stored.phrases } };
  }
  if (kind === 'daily') stats = considerDailyBests(stats, stored);
  return { ...state, clears, stats, actives };
}
