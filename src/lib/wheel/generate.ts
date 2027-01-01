import { getWheelLexicon, isCuratedTarget, isWheelDictionaryWord, type ReadyWheel } from './dict';
import { createRng } from '../rng';

export const WHEEL_MAX_COLS = 7;
export const WHEEL_MAX_ROWS = 6;

export interface WheelSpec {
  letters: 5 | 6 | 7;
  minTargets: number;
  maxTargets: number;
  minLen: number;
  maxLen: number;
  /** Distinct target lengths required, including the full-letter word. */
  minLengths: number;
  /** Preferred minimum bonus words. Generation keeps a thinner puzzle only if nothing richer exists. */
  minBonus: number;
}

export interface WheelTarget {
  word: string;
  dir: 'H' | 'V';
  row: number;
  col: number;
}

export interface WheelPuzzle {
  seed: string;
  letters: string[];
  targets: WheelTarget[];
  bonus: string[];
  rows: number;
  cols: number;
  grid: string[][];
}

export interface WheelValidation {
  ok: boolean;
  reason?: string;
}

interface Placement {
  word: string;
  dir: 'H' | 'V';
  row: number;
  col: number;
}

interface Slot {
  row: number;
  col: number;
  dir: 'H' | 'V';
  score: number;
}

const poolCache = new Map<string, ReadyWheel[]>();

export function wheelLevelSpec(level: number): WheelSpec {
  const n = Math.max(1, Math.floor(level));
  if (n <= 4) return { letters: 5, minTargets: 4, maxTargets: 6, minLen: 3, maxLen: 5, minLengths: 2, minBonus: 0 };
  if (n <= 12) return { letters: 5, minTargets: 5, maxTargets: 7, minLen: 3, maxLen: 5, minLengths: 2, minBonus: 0 };
  if (n <= 30) return { letters: 6, minTargets: 7, maxTargets: 9, minLen: 3, maxLen: 6, minLengths: 2, minBonus: 1 };
  if (n <= 52) return { letters: 6, minTargets: 8, maxTargets: 10, minLen: 3, maxLen: 6, minLengths: 2, minBonus: 1 };
  return { letters: 7, minTargets: 7, maxTargets: 9, minLen: 3, maxLen: 7, minLengths: 2, minBonus: 1 };
}

export function dailyWheelSpec(): WheelSpec {
  return { letters: 6, minTargets: 7, maxTargets: 10, minLen: 3, maxLen: 6, minLengths: 2, minBonus: 1 };
}

export function dailyWheelSeed(date: string): string {
  return `wheel-daily-${date}`;
}

export function levelWheelSeed(level: number): string {
  return `wheel-level-${Math.max(1, Math.floor(level))}`;
}

export function generateDailyWheel(date: string): WheelPuzzle {
  return createWheelPuzzle(dailyWheelSeed(date), dailyWheelSpec());
}

export function generateLevelWheel(level: number): WheelPuzzle {
  const n = Math.max(1, Math.floor(level));
  return createWheelPuzzle(levelWheelSeed(n), wheelLevelSpec(n));
}

function eligibleWords(wheel: ReadyWheel, spec: WheelSpec): string[] {
  return wheel.subs.filter((word) => word.length >= spec.minLen && word.length <= spec.maxLen);
}

function poolFor(spec: WheelSpec): ReadyWheel[] {
  const key = `${spec.letters}:${spec.minLen}:${spec.maxLen}:${spec.minTargets}:${spec.minLengths}`;
  const hit = poolCache.get(key);
  if (hit) return hit;
  const lex = getWheelLexicon();
  const list = lex.wheels[spec.letters].filter((wheel) => {
    const words = eligibleWords(wheel, spec);
    if (words.length < spec.minTargets) return false;
    if (!words.includes(wheel.core)) return false;
    if (spec.minLengths <= 1) return true;
    const lengths = new Set(words.map((word) => word.length));
    return lengths.size >= spec.minLengths;
  });
  poolCache.set(key, list);
  return list;
}

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const swap = next[i];
    next[i] = next[j];
    next[j] = swap;
  }
  return next;
}

function cellKey(row: number, col: number): string {
  return `${row},${col}`;
}

function boxSize(
  grid: Map<string, string>,
  extra?: { word: string; row: number; col: number; dir: 'H' | 'V' },
): { w: number; h: number; area: number } {
  let minR = Infinity;
  let maxR = -Infinity;
  let minC = Infinity;
  let maxC = -Infinity;
  const consider = (row: number, col: number) => {
    if (row < minR) minR = row;
    if (row > maxR) maxR = row;
    if (col < minC) minC = col;
    if (col > maxC) maxC = col;
  };
  for (const key of grid.keys()) {
    const comma = key.indexOf(',');
    consider(Number(key.slice(0, comma)), Number(key.slice(comma + 1)));
  }
  if (extra) {
    const dr = extra.dir === 'V' ? 1 : 0;
    const dc = extra.dir === 'H' ? 1 : 0;
    for (let i = 0; i < extra.word.length; i++) consider(extra.row + dr * i, extra.col + dc * i);
  }
  if (!Number.isFinite(minR)) return { w: 0, h: 0, area: 0 };
  const w = maxC - minC + 1;
  const h = maxR - minR + 1;
  return { w, h, area: w * h };
}

/** Crossings, or -1 when the placement is illegal. */
function canPlace(
  grid: Map<string, string>,
  word: string,
  row: number,
  col: number,
  dir: 'H' | 'V',
): number {
  const dr = dir === 'V' ? 1 : 0;
  const dc = dir === 'H' ? 1 : 0;
  const pr = dc;
  const pc = dr;
  if (grid.has(cellKey(row - dr, col - dc))) return -1;
  if (grid.has(cellKey(row + dr * word.length, col + dc * word.length))) return -1;
  let crossings = 0;
  let prevExisting = false;
  for (let i = 0; i < word.length; i++) {
    const r = row + dr * i;
    const c = col + dc * i;
    const existing = grid.get(cellKey(r, c));
    if (existing) {
      if (existing !== word[i] || prevExisting) return -1;
      prevExisting = true;
      crossings += 1;
    } else {
      prevExisting = false;
      if (grid.has(cellKey(r + pr, c + pc)) || grid.has(cellKey(r - pr, c - pc))) return -1;
    }
  }
  if (crossings === 0 || crossings === word.length) return -1;
  const box = boxSize(grid, { word, row, col, dir });
  if (box.w > WHEEL_MAX_COLS || box.h > WHEEL_MAX_ROWS) return -1;
  return crossings;
}

function collectSlots(grid: Map<string, string>, word: string): Slot[] {
  const found: Slot[] = [];
  const seen = new Set<string>();
  for (const [key, letter] of grid) {
    const comma = key.indexOf(',');
    const r0 = Number(key.slice(0, comma));
    const c0 = Number(key.slice(comma + 1));
    for (let i = 0; i < word.length; i++) {
      if (word[i] !== letter) continue;
      for (const dir of ['H', 'V'] as const) {
        const dr = dir === 'V' ? 1 : 0;
        const dc = dir === 'H' ? 1 : 0;
        const row = r0 - dr * i;
        const col = c0 - dc * i;
        const id = `${row},${col},${dir}`;
        if (seen.has(id)) continue;
        const crossings = canPlace(grid, word, row, col, dir);
        if (crossings < 0) continue;
        seen.add(id);
        const box = boxSize(grid, { word, row, col, dir });
        found.push({
          row,
          col,
          dir,
          score: box.area * 1000 + box.h * 20 + box.w - crossings * 8,
        });
      }
    }
  }
  found.sort((a, b) => a.score - b.score || a.row - b.row || a.col - b.col || (a.dir === 'H' ? -1 : 1));
  return found.slice(0, 3);
}

function applyWord(grid: Map<string, string>, word: string, slot: Slot): string[] {
  const fresh: string[] = [];
  const dr = slot.dir === 'V' ? 1 : 0;
  const dc = slot.dir === 'H' ? 1 : 0;
  for (let i = 0; i < word.length; i++) {
    const key = cellKey(slot.row + dr * i, slot.col + dc * i);
    if (!grid.has(key)) {
      grid.set(key, word[i]);
      fresh.push(key);
    }
  }
  return fresh;
}

function distinctLengths(placed: readonly Placement[]): number {
  return new Set(placed.map((item) => item.word.length)).size;
}

function placeGreedy(core: string, order: readonly string[], limit: number): Placement[] {
  const grid = new Map<string, string>();
  for (let i = 0; i < core.length; i++) grid.set(cellKey(0, i), core[i]);
  const placed: Placement[] = [{ word: core, dir: 'H', row: 0, col: 0 }];
  const used = new Set<string>([core]);
  while (placed.length < limit) {
    let best: { word: string; slot: Slot } | null = null;
    let scanned = 0;
    for (const word of order) {
      if (used.has(word)) continue;
      scanned += 1;
      const slots = collectSlots(grid, word);
      if (slots.length > 0) {
        const slot = slots[0];
        if (!best || slot.score < best.slot.score) best = { word, slot };
      }
      if (scanned >= 12 && best) break;
      if (scanned >= 24) break;
    }
    if (!best) break;
    applyWord(grid, best.word, best.slot);
    placed.push({ word: best.word, dir: best.slot.dir, row: best.slot.row, col: best.slot.col });
    used.add(best.word);
  }
  return placed;
}

function grow(wheel: ReadyWheel, rng: () => number, spec: WheelSpec): Placement[] | null {
  const extras = eligibleWords(wheel, spec).filter((word) => word !== wheel.core);
  const reserve = wheel.subs.length > spec.minTargets ? 1 : 0;
  const limit = Math.min(spec.maxTargets, Math.max(spec.minTargets, eligibleWords(wheel, spec).length - reserve));
  let best: Placement[] | null = null;
  for (let attempt = 0; attempt < 6; attempt++) {
    const order = shuffle(extras, rng);
    if (attempt % 2 === 0) order.sort((a, b) => a.length - b.length || a.localeCompare(b));
    const placed = placeGreedy(wheel.core, order, limit);
    if (placed.length < spec.minTargets) continue;
    if (distinctLengths(placed) < spec.minLengths) continue;
    if (!placed.some((item) => item.word.length === wheel.core.length)) continue;
    if (!best || placed.length > best.length) best = placed;
    if (placed.length >= limit) return placed;
  }
  return best;
}

function materialize(placed: Placement[]): { targets: WheelTarget[]; grid: string[][]; rows: number; cols: number } {
  let minR = Infinity;
  let maxR = -Infinity;
  let minC = Infinity;
  let maxC = -Infinity;
  for (const place of placed) {
    const dr = place.dir === 'V' ? 1 : 0;
    const dc = place.dir === 'H' ? 1 : 0;
    for (let i = 0; i < place.word.length; i++) {
      const row = place.row + dr * i;
      const col = place.col + dc * i;
      if (row < minR) minR = row;
      if (row > maxR) maxR = row;
      if (col < minC) minC = col;
      if (col > maxC) maxC = col;
    }
  }
  const rows = maxR - minR + 1;
  const cols = maxC - minC + 1;
  const grid = Array.from({ length: rows }, () => Array<string>(cols).fill(''));
  const targets: WheelTarget[] = placed.map((place) => ({
    word: place.word,
    dir: place.dir,
    row: place.row - minR,
    col: place.col - minC,
  }));
  for (const target of targets) {
    const dr = target.dir === 'V' ? 1 : 0;
    const dc = target.dir === 'H' ? 1 : 0;
    for (let i = 0; i < target.word.length; i++) {
      grid[target.row + dr * i][target.col + dc * i] = target.word[i];
    }
  }
  return { targets, grid, rows, cols };
}

function bonusFor(mask: number, targets: Set<string>): string[] {
  const out: string[] = [];
  for (const entry of getWheelLexicon().entries) {
    if (targets.has(entry.word)) continue;
    if ((entry.mask & mask) !== entry.mask) continue;
    out.push(entry.word);
  }
  return out;
}

function displayLetters(core: string, rng: () => number): string[] {
  const chars = core.split('');
  const reversed = [...chars].reverse().join('');
  let next = chars;
  for (let i = 0; i < 8; i++) {
    next = shuffle(chars, rng);
    const joined = next.join('');
    if (joined !== core && joined !== reversed) return next;
  }
  return next;
}

function finish(seed: string, wheel: ReadyWheel, placed: Placement[], rng: () => number): WheelPuzzle {
  const mat = materialize(placed);
  const targetSet = new Set(mat.targets.map((target) => target.word));
  return {
    seed,
    letters: displayLetters(wheel.core, rng),
    targets: mat.targets,
    bonus: bonusFor(wheel.mask, targetSet),
    rows: mat.rows,
    cols: mat.cols,
    grid: mat.grid,
  };
}

function meetsShape(puzzle: WheelPuzzle, spec: WheelSpec): boolean {
  if (puzzle.targets.length < spec.minTargets || puzzle.targets.length > spec.maxTargets) return false;
  if (distinctLengths(puzzle.targets) < spec.minLengths) return false;
  if (!puzzle.targets.some((target) => target.word.length === puzzle.letters.length)) return false;
  for (const target of puzzle.targets) {
    if (target.word.length < spec.minLen || target.word.length > spec.maxLen) return false;
  }
  return validateWheelPuzzle(puzzle).ok;
}

export function createWheelPuzzle(seed: string, spec: WheelSpec): WheelPuzzle {
  const rng = createRng(seed);
  const pool = poolFor(spec);
  if (pool.length === 0) throw new Error(`No letter wheels for ${seed}`);
  const start = Math.floor(rng() * pool.length);
  const limit = Math.min(pool.length, 18);
  let fallback: WheelPuzzle | null = null;
  for (let i = 0; i < limit; i++) {
    const wheel = pool[(start + i) % pool.length];
    for (let attempt = 0; attempt < 2; attempt++) {
      const placed = grow(wheel, rng, spec);
      if (!placed) continue;
      const puzzle = finish(seed, wheel, placed, rng);
      if (!meetsShape(puzzle, spec)) continue;
      if (puzzle.bonus.length >= spec.minBonus) return puzzle;
      if (!fallback || puzzle.bonus.length > fallback.bonus.length) fallback = puzzle;
    }
  }
  if (fallback) return fallback;
  throw new Error(`Could not build a wheel puzzle for ${seed}`);
}

function counts(word: string): Map<string, number> {
  const map = new Map<string, number>();
  for (const ch of word) map.set(ch, (map.get(ch) ?? 0) + 1);
  return map;
}

function runsOf(grid: string[][]): string[] {
  const out: string[] = [];
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  for (let r = 0; r < rows; r++) {
    let c = 0;
    while (c < cols) {
      if (!grid[r][c]) {
        c += 1;
        continue;
      }
      let end = c;
      let word = '';
      while (end < cols && grid[r][end]) {
        word += grid[r][end];
        end += 1;
      }
      if (word.length >= 2) out.push(word);
      c = end;
    }
  }
  for (let c = 0; c < cols; c++) {
    let r = 0;
    while (r < rows) {
      if (!grid[r][c]) {
        r += 1;
        continue;
      }
      let end = r;
      let word = '';
      while (end < rows && grid[end][c]) {
        word += grid[end][c];
        end += 1;
      }
      if (word.length >= 2) out.push(word);
      r = end;
    }
  }
  return out;
}

function connected(targets: WheelTarget[]): boolean {
  if (targets.length === 0) return false;
  const cells = targets.map((target) => {
    const set = new Set<string>();
    const dr = target.dir === 'V' ? 1 : 0;
    const dc = target.dir === 'H' ? 1 : 0;
    for (let i = 0; i < target.word.length; i++) set.add(cellKey(target.row + dr * i, target.col + dc * i));
    return set;
  });
  const seen = new Set<number>([0]);
  const stack = [0];
  while (stack.length) {
    const index = stack.pop() as number;
    for (let j = 0; j < targets.length; j++) {
      if (seen.has(j)) continue;
      for (const key of cells[index]) {
        if (cells[j].has(key)) {
          seen.add(j);
          stack.push(j);
          break;
        }
      }
    }
  }
  return seen.size === targets.length;
}

export function validateWheelPuzzle(puzzle: WheelPuzzle): WheelValidation {
  const letters = puzzle.letters.join('');
  if (puzzle.letters.length < 5 || puzzle.letters.length > 7) return { ok: false, reason: 'letters' };
  if (new Set(puzzle.letters).size !== puzzle.letters.length) return { ok: false, reason: 'letters' };
  if (!/^[A-Z]+$/.test(letters)) return { ok: false, reason: 'letters' };
  if (puzzle.targets.length < 3) return { ok: false, reason: 'targets' };
  if (puzzle.rows > WHEEL_MAX_ROWS || puzzle.cols > WHEEL_MAX_COLS) return { ok: false, reason: 'bounds' };
  if (puzzle.grid.length !== puzzle.rows) return { ok: false, reason: 'grid' };
  const wheelCounts = counts(letters);
  const used = new Set<string>();
  const targetWords: string[] = [];
  for (const target of puzzle.targets) {
    if (!isCuratedTarget(target.word)) return { ok: false, reason: 'curated' };
    if (target.word.length < 3) return { ok: false, reason: 'targets' };
    const need = counts(target.word);
    for (const [ch, n] of need) {
      if ((wheelCounts.get(ch) ?? 0) < n) return { ok: false, reason: 'spell' };
      used.add(ch);
    }
    targetWords.push(target.word);
    const dr = target.dir === 'V' ? 1 : 0;
    const dc = target.dir === 'H' ? 1 : 0;
    for (let i = 0; i < target.word.length; i++) {
      const row = target.row + dr * i;
      const col = target.col + dc * i;
      if (!puzzle.grid[row] || puzzle.grid[row][col] !== target.word[i]) return { ok: false, reason: 'grid' };
    }
  }
  for (const ch of puzzle.letters) {
    if (!used.has(ch)) return { ok: false, reason: 'coverage' };
  }
  for (let r = 0; r < puzzle.rows; r++) {
    if (puzzle.grid[r].length !== puzzle.cols) return { ok: false, reason: 'grid' };
    for (let c = 0; c < puzzle.cols; c++) {
      if (!puzzle.grid[r][c]) continue;
      const covered = puzzle.targets.some((target) => {
        const dr = target.dir === 'V' ? 1 : 0;
        const dc = target.dir === 'H' ? 1 : 0;
        for (let i = 0; i < target.word.length; i++) {
          if (target.row + dr * i === r && target.col + dc * i === c) return true;
        }
        return false;
      });
      if (!covered) return { ok: false, reason: 'grid' };
    }
  }
  const runs = runsOf(puzzle.grid).sort();
  const expected = [...targetWords].sort();
  if (runs.length !== expected.length || runs.some((word, i) => word !== expected[i])) {
    return { ok: false, reason: 'runs' };
  }
  if (!connected(puzzle.targets)) return { ok: false, reason: 'connect' };
  const targetSet = new Set(targetWords);
  const bonus = bonusFor(
    puzzle.letters.reduce((mask, ch) => mask | (1 << (ch.charCodeAt(0) - 65)), 0),
    targetSet,
  );
  if (bonus.length !== puzzle.bonus.length || bonus.some((word, i) => word !== puzzle.bonus[i])) {
    return { ok: false, reason: 'bonus' };
  }
  for (const word of puzzle.bonus) {
    if (!isWheelDictionaryWord(word) || targetSet.has(word)) return { ok: false, reason: 'bonus' };
  }
  return { ok: true };
}

export type WordJudgement = 'short' | 'target' | 'bonus' | 'duplicate' | 'invalid';

export function canSpell(letters: readonly string[], word: string): boolean {
  const countsLeft = counts(letters.join(''));
  for (const ch of word) {
    const n = countsLeft.get(ch) ?? 0;
    if (n <= 0) return false;
    countsLeft.set(ch, n - 1);
  }
  return true;
}

export function judgeWord(
  puzzle: WheelPuzzle,
  raw: string,
  foundTargets: readonly string[],
  foundBonus: readonly string[],
): WordJudgement {
  const word = raw.toUpperCase().replace(/[^A-Z]/g, '');
  if (word.length < 3) return 'short';
  if (!canSpell(puzzle.letters, word)) return 'invalid';
  if (foundTargets.includes(word) || foundBonus.includes(word)) return 'duplicate';
  if (puzzle.targets.some((target) => target.word === word)) return 'target';
  if (isWheelDictionaryWord(word)) return 'bonus';
  return 'invalid';
}
