import { addDaysToDateString } from '../rng';

export const WHEEL_STORAGE_KEY = 'wordseek-wheel-v1';

export interface WheelRun {
  seed: string;
  kind: 'daily' | 'level';
  key: string;
  found: string[];
  bonus: string[];
  hintsUsed: number;
  revealed: string[];
  elapsedMs: number;
  letterOrder: string[];
}

export interface WheelClear {
  timeMs: number;
  bonus: number;
  hints: number;
  completedAt: number;
}

export interface WheelStats {
  solved: number;
  bonusFound: number;
  hintsUsed: number;
  totalTimeMs: number;
  bestDailyMs: number | null;
}

export interface WheelState {
  unlockedLevel: number;
  clears: Record<string, WheelClear>;
  active: WheelRun | null;
  stats: WheelStats;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function dailyKey(date: string): string {
  return `daily:${date}`;
}

export function levelKey(level: number): string {
  return `level:${Math.max(1, Math.floor(level))}`;
}

/** Consecutive cleared dailies ending today, or yesterday when today is still open. */
export function wheelDailyStreak(state: WheelState, today: string): number {
  let cursor = state.clears[dailyKey(today)] ? today : addDaysToDateString(today, -1);
  let count = 0;
  while (count < 5000 && state.clears[dailyKey(cursor)]) {
    count += 1;
    cursor = addDaysToDateString(cursor, -1);
  }
  return count;
}

export function emptyWheelState(): WheelState {
  return {
    unlockedLevel: 1,
    clears: {},
    active: null,
    stats: {
      solved: 0,
      bonusFound: 0,
      hintsUsed: 0,
      totalTimeMs: 0,
      bestDailyMs: null,
    },
  };
}

function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

function parseRun(value: unknown): WheelRun | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<WheelRun>;
  if (raw.kind !== 'daily' && raw.kind !== 'level') return null;
  if (typeof raw.seed !== 'string' || typeof raw.key !== 'string') return null;
  const letterOrder = asStringList(raw.letterOrder).filter((letter) => /^[A-Z]$/.test(letter));
  if (letterOrder.length < 5) return null;
  return {
    seed: raw.seed,
    kind: raw.kind,
    key: raw.key,
    found: asStringList(raw.found),
    bonus: asStringList(raw.bonus),
    hintsUsed: typeof raw.hintsUsed === 'number' && raw.hintsUsed > 0 ? Math.floor(raw.hintsUsed) : 0,
    revealed: asStringList(raw.revealed),
    elapsedMs: typeof raw.elapsedMs === 'number' && raw.elapsedMs > 0 ? Math.floor(raw.elapsedMs) : 0,
    letterOrder,
  };
}

function parseClear(value: unknown): WheelClear | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<WheelClear>;
  if (typeof raw.timeMs !== 'number') return null;
  return {
    timeMs: Math.max(0, Math.floor(raw.timeMs)),
    bonus: typeof raw.bonus === 'number' ? Math.max(0, Math.floor(raw.bonus)) : 0,
    hints: typeof raw.hints === 'number' ? Math.max(0, Math.floor(raw.hints)) : 0,
    completedAt: typeof raw.completedAt === 'number' ? raw.completedAt : 0,
  };
}

export function parseWheelState(raw: string | null): WheelState {
  if (!raw) return emptyWheelState();
  try {
    const parsed = JSON.parse(raw) as Partial<WheelState>;
    const clears: Record<string, WheelClear> = {};
    if (parsed.clears && typeof parsed.clears === 'object') {
      for (const [key, value] of Object.entries(parsed.clears)) {
        const clear = parseClear(value);
        if (clear) clears[key] = clear;
      }
    }
    const stats: Partial<WheelStats> = parsed.stats ?? {};
    const unlocked = typeof parsed.unlockedLevel === 'number' ? Math.floor(parsed.unlockedLevel) : 1;
    return {
      unlockedLevel: Math.max(1, unlocked),
      clears,
      active: parseRun(parsed.active),
      stats: {
        solved: typeof stats.solved === 'number' ? Math.max(0, Math.floor(stats.solved)) : 0,
        bonusFound: typeof stats.bonusFound === 'number' ? Math.max(0, Math.floor(stats.bonusFound)) : 0,
        hintsUsed: typeof stats.hintsUsed === 'number' ? Math.max(0, Math.floor(stats.hintsUsed)) : 0,
        totalTimeMs: typeof stats.totalTimeMs === 'number' ? Math.max(0, Math.floor(stats.totalTimeMs)) : 0,
        bestDailyMs: typeof stats.bestDailyMs === 'number' ? Math.max(0, Math.floor(stats.bestDailyMs)) : null,
      },
    };
  } catch {
    return emptyWheelState();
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
      localStorage.setItem(WHEEL_STORAGE_KEY + ':probe', '1');
      localStorage.removeItem(WHEEL_STORAGE_KEY + ':probe');
      return localStorage;
    }
  } catch {
    /* private mode */
  }
  return memoryStore;
}

export function loadWheelProgress(store: KeyValueStore = defaultStore()): WheelState {
  try {
    return parseWheelState(store.getItem(WHEEL_STORAGE_KEY));
  } catch {
    return emptyWheelState();
  }
}

export function saveWheelProgress(state: WheelState, store: KeyValueStore = defaultStore()): void {
  try {
    store.setItem(WHEEL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* quota or private mode */
  }
}

function sameBag(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const left = [...a].sort().join('');
  const right = [...b].sort().join('');
  return left === right;
}

export function resumeOrStart(
  state: WheelState,
  input: { seed: string; kind: 'daily' | 'level'; key: string; letters: string[] },
): WheelState {
  const active = state.active;
  if (
    active &&
    active.seed === input.seed &&
    active.key === input.key &&
    sameBag(active.letterOrder, input.letters)
  ) {
    return state;
  }
  return {
    ...state,
    active: {
      seed: input.seed,
      kind: input.kind,
      key: input.key,
      found: [],
      bonus: [],
      hintsUsed: 0,
      revealed: [],
      elapsedMs: 0,
      letterOrder: [...input.letters],
    },
  };
}

export function withActive(state: WheelState, run: WheelRun): WheelState {
  return { ...state, active: run };
}

export function finishWheelSession(state: WheelState, run: WheelRun, now = 0): WheelState {
  const already = state.clears[run.key];
  let unlockedLevel = state.unlockedLevel;
  let stats = { ...state.stats };
  let clears = state.clears;
  if (!already) {
    clears = {
      ...clears,
      [run.key]: {
        timeMs: Math.max(0, Math.floor(run.elapsedMs)),
        bonus: run.bonus.length,
        hints: run.hintsUsed,
        completedAt: now,
      },
    };
    stats = {
      solved: stats.solved + 1,
      bonusFound: stats.bonusFound + run.bonus.length,
      hintsUsed: stats.hintsUsed + run.hintsUsed,
      totalTimeMs: stats.totalTimeMs + Math.max(0, Math.floor(run.elapsedMs)),
      bestDailyMs:
        run.kind === 'daily'
          ? stats.bestDailyMs == null
            ? run.elapsedMs
            : Math.min(stats.bestDailyMs, run.elapsedMs)
          : stats.bestDailyMs,
    };
    if (run.kind === 'level') {
      const level = Number(run.key.slice('level:'.length));
      if (level === state.unlockedLevel) unlockedLevel += 1;
    }
  } else if (run.elapsedMs >= 0 && run.elapsedMs < already.timeMs) {
    clears = {
      ...clears,
      [run.key]: { ...already, timeMs: Math.floor(run.elapsedMs), completedAt: now },
    };
    if (run.kind === 'daily') {
      stats = {
        ...stats,
        bestDailyMs:
          stats.bestDailyMs == null ? run.elapsedMs : Math.min(stats.bestDailyMs, run.elapsedMs),
      };
    }
  }
  return { ...state, unlockedLevel, clears, stats, active: null };
}
