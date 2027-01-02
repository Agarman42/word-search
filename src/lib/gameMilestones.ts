import { addDaysToDateString } from './rng';
import type { CrosswordClear, CrosswordState } from './crossword/storage';
import type { PhraseClear, PhraseState } from './phrase/storage';

export interface EarnedMilestone {
  id: string;
  title: string;
}

const PHRASE_TOTAL = 5;
const CROSSWORD_TOTAL = 5;
const HIGH_SCORE = 1000;
const FAST_MS = 180_000;

/** Longest run of dates separated by exactly stepDays. ISO dates sort in order. */
export function longestStepStreak(dates: string[], stepDays: number): number {
  const unique = [...new Set(dates)].sort();
  if (unique.length === 0) return 0;
  let best = 1;
  let run = 1;
  for (let i = 1; i < unique.length; i += 1) {
    if (unique[i] === addDaysToDateString(unique[i - 1], stepDays)) {
      run += 1;
      best = Math.max(best, run);
    } else {
      run = 1;
    }
  }
  return best;
}

function solvedPhrase(clear: PhraseClear | undefined): boolean {
  return Boolean(clear && clear.outcome !== 'failed');
}

export function phraseBestStreak(state: PhraseState): number {
  const dates = Object.entries(state.clears)
    .filter(([key, clear]) => key.startsWith('daily:') && solvedPhrase(clear))
    .map(([key]) => key.slice(6));
  return longestStepStreak(dates, 1);
}

function solvedDates(state: CrosswordState, prefix: string): string[] {
  return Object.entries(state.clears)
    .filter(([key, clear]) => key.startsWith(prefix) && clear.outcome !== 'revealed')
    .map(([key]) => key.slice(prefix.length));
}

export function crosswordBestStreak(state: CrosswordState): number {
  return longestStepStreak(solvedDates(state, 'daily:'), 1);
}

export function midiBestStreak(state: CrosswordState): number {
  return longestStepStreak(solvedDates(state, 'midi:'), 7);
}

/** A midi or midi puzzle cleared with zero reveals, and not by Reveal Puzzle. */
export function midiNoRevealBadge(state: CrosswordState): boolean {
  return Object.entries(state.clears).some(
    ([key, clear]) =>
      (key.startsWith('midi:') || key.startsWith('midipuzzle:')) &&
      clear.outcome !== 'revealed' &&
      clear.reveals === 0,
  );
}

export function phraseMilestones(state: PhraseState): EarnedMilestone[] {
  const earned: EarnedMilestone[] = [];
  const dailies = Object.entries(state.clears).filter(([key, clear]) => key.startsWith('daily:') && solvedPhrase(clear));
  const anySolved = Object.values(state.clears).some(solvedPhrase) || state.stats.solved > 0 || state.stats.trios > 0;
  const trioSolved = state.stats.trios > 0 || Object.entries(state.clears).some(([key, clear]) => key.startsWith('trio:') && solvedPhrase(clear));
  if (anySolved) earned.push({ id: 'first', title: 'First flip' });
  if (dailies.some(([, clear]) => clear.strikes === 0)) earned.push({ id: 'clean', title: 'Clean board' });
  if (dailies.some(([, clear]) => clear.score >= HIGH_SCORE) || (state.stats.bestDailyScore ?? 0) >= HIGH_SCORE) {
    earned.push({ id: 'high', title: 'High score' });
  }
  if (phraseBestStreak(state) >= 3) earned.push({ id: 'streak', title: 'Three-day run' });
  if (trioSolved) earned.push({ id: 'trio', title: 'Trio clear' });
  return earned;
}

function crosswordClears(state: CrosswordState, prefix: string): CrosswordClear[] {
  return Object.entries(state.clears)
    .filter(([key, clear]) => key.startsWith(prefix) && clear.outcome !== 'revealed')
    .map(([, clear]) => clear);
}

export function crosswordMilestones(state: CrosswordState): EarnedMilestone[] {
  const earned: EarnedMilestone[] = [];
  const minis = [
    ...crosswordClears(state, 'daily:'),
    ...crosswordClears(state, 'classic:'),
  ];
  const midis = [
    ...crosswordClears(state, 'midi:'),
    ...crosswordClears(state, 'midipuzzle:'),
  ];
  const all = [...minis, ...midis];
  if (minis.length > 0 || state.stats.solved > 0) earned.push({ id: 'first', title: 'First grid' });
  if (all.some((clear) => clear.reveals === 0)) earned.push({ id: 'clean', title: 'No reveals' });
  if (all.some((clear) => clear.timeMs < FAST_MS)) earned.push({ id: 'fast', title: 'Under three' });
  if (crosswordBestStreak(state) >= 7) earned.push({ id: 'week', title: 'Full week' });
  if (midis.length > 0 || state.midiStats.solved > 0) earned.push({ id: 'midi', title: 'Midi done' });
  return earned;
}

export function milestoneSummary(earned: EarnedMilestone[], total: number): string {
  const titles = earned.slice(0, 2).map((item) => item.title);
  const head = `Milestones ${earned.length}/${total}`;
  return titles.length ? `${head} · ${titles.join(' · ')}` : head;
}

export function phraseMilestoneLine(state: PhraseState): string {
  const best = phraseBestStreak(state);
  return `${milestoneSummary(phraseMilestones(state), PHRASE_TOTAL)} · Best streak ${best}`;
}

export function crosswordMilestoneLine(state: CrosswordState, kind: 'mini' | 'midi'): string {
  const best = kind === 'midi' ? midiBestStreak(state) : crosswordBestStreak(state);
  return `${milestoneSummary(crosswordMilestones(state), CROSSWORD_TOTAL)} · Best streak ${best}`;
}

const MILESTONE_LINE: Record<string, string> = {
  'First grid': 'first grid solved',
  'No reveals': 'solved with no reveals',
  'Under three': 'solved in under three minutes',
  'Full week': 'a full week of grids',
  'Midi done': 'a midi solved',
  'First flip': 'first flip solved',
  'Clean board': 'a clean board',
  'High score': 'a high score',
  'Three-day run': 'a three-day run',
  'Trio clear': 'a trio clear',
};

const MILESTONE_TAIL: Record<string, string> = {
  'No reveals': 'with no reveals',
  'Clean board': 'with a clean board',
  'Under three': 'in under three minutes',
};

function milestoneClause(title: string, asTail: boolean): string {
  if (asTail && MILESTONE_TAIL[title]) return MILESTONE_TAIL[title];
  const line = MILESTONE_LINE[title] ?? title.toLowerCase();
  return asTail ? `and ${line}` : line;
}

/** Natural language for milestones this finish newly earned, capped at two. */
export function freshMilestoneNote(before: EarnedMilestone[], after: EarnedMilestone[]): string {
  const seen = new Set(before.map((item) => item.id));
  const titles = after.filter((item) => !seen.has(item.id)).slice(0, 2).map((item) => item.title);
  if (titles.length === 0) return '';
  if (titles[0] === 'First grid' && titles[1] === 'No reveals') {
    return 'New milestone: first grid solved with no reveals';
  }
  if (titles[0] === 'First flip' && titles[1] === 'Clean board') {
    return 'New milestone: first flip solved with a clean board';
  }
  if (titles.length === 1) return `New milestone: ${milestoneClause(titles[0], false)}`;
  return `New milestone: ${milestoneClause(titles[0], false)} ${milestoneClause(titles[1], true)}`;
}

export function phraseCleanSolves(state: PhraseState): number {
  return Object.entries(state.clears).filter(([key, clear]) => key.startsWith('daily:') && solvedPhrase(clear) && clear.strikes === 0).length;
}

export function crosswordCleanSolves(state: CrosswordState): number {
  return Object.values(state.clears).filter((clear) => clear.outcome !== 'revealed' && clear.reveals === 0).length;
}
