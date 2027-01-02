import type { CategoryId } from '../types';

export const IN_PROGRESS_KEY = 'wordseek-in-progress-v1';
const MAX_ENTRIES = 12;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface InProgressPuzzle {
  key: string;
  seed: string;
  category: CategoryId;
  isDaily: boolean;
  dailyDate?: string;
  packId?: string;
  packLevel?: number;
  packReplayRound?: number;
  challengeSeed?: string;
  found: { word: string; color: string; pattern: number }[];
  /** First-letter hint. Missing on older saves, which means the hint was not used. */
  hintUsed: boolean;
  /** Full word or puzzle reveal. Missing on older saves, which means it was not revealed. */
  revealed?: boolean;
  hintWord: string | null;
  wrongAttempts: number;
  elapsedMs: number;
  blitzRemainingMs?: number;
  startedAt: number;
  savedAt: number;
}

export interface ProgressKeyInput {
  category: CategoryId;
  isDaily?: boolean;
  dailyDate?: string | null;
  packId?: string;
  packLevel?: number;
  packReplayRound?: number;
  challengeSeed?: string | null;
}

type ProgressMap = Record<string, InProgressPuzzle>;

function canUseStorage(): boolean {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function readMap(): ProgressMap {
  if (!canUseStorage()) return {};
  try {
    const raw = localStorage.getItem(IN_PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as ProgressMap;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed;
  } catch {
    return {};
  }
}

function writeMap(map: ProgressMap): void {
  if (!canUseStorage()) return;
  try {
    localStorage.setItem(IN_PROGRESS_KEY, JSON.stringify(map));
  } catch {
    /* quota or private mode */
  }
}

function prune(map: ProgressMap, now = Date.now()): ProgressMap {
  const next: ProgressMap = {};
  const entries = Object.values(map)
    .filter((entry) => entry && typeof entry.key === 'string' && now - (entry.savedAt ?? 0) < MAX_AGE_MS)
    .sort((a, b) => b.savedAt - a.savedAt)
    .slice(0, MAX_ENTRIES);
  for (const entry of entries) next[entry.key] = entry;
  return next;
}

export function makeProgressKey(input: ProgressKeyInput): string {
  if (input.challengeSeed) return `challenge:${input.challengeSeed}`;
  if (input.isDaily && input.dailyDate) return `daily:${input.dailyDate}`;
  if (input.packId != null && input.packLevel != null) {
    return `pack:${input.packId}:${input.packLevel}:${input.packReplayRound ?? 0}`;
  }
  return `free:${input.category}`;
}

export function loadInProgress(key: string, now = Date.now()): InProgressPuzzle | null {
  const map = prune(readMap(), now);
  const entry = map[key];
  if (!entry || !entry.seed || !Array.isArray(entry.found)) return null;
  return entry;
}

export function saveInProgress(entry: InProgressPuzzle, now = Date.now()): void {
  const map = prune(readMap(), now);
  map[entry.key] = { ...entry, savedAt: now };
  writeMap(prune(map, now));
}

export function clearInProgress(key: string): void {
  const map = readMap();
  if (!(key in map)) return;
  delete map[key];
  writeMap(map);
}

export function getDailyInProgress(date: string): InProgressPuzzle | null {
  return loadInProgress(`daily:${date}`);
}

export function foundCountLabel(entry: InProgressPuzzle | null, total = 12): string | null {
  if (!entry || entry.found.length === 0) return null;
  return `${entry.found.length}/${total} found`;
}
