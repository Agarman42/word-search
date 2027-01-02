import { getDailyNumber } from '../daily';
import { addDaysToDateString } from '../rng';
import type { BuiltPuzzle } from './model';
import { CLASSIC_PUZZLES, MIDI_PUZZLES, MINI_PUZZLES, puzzleById } from './puzzles';

export const ARCHIVE_DAYS = MINI_PUZZLES.length;

export type CrosswordSelection =
  | { kind: 'mini'; date: string }
  | { kind: 'midi'; date: string }
  | { kind: 'midi-puzzle'; id: string }
  | { kind: 'classic'; id: string };

export function isSaturday(date: string): boolean {
  const [year, month, day] = date.split('-').map(Number);
  if (!year || !month || !day) return false;
  return new Date(year, month - 1, day).getDay() === 6;
}

function indexFor(date: string, count: number): number {
  const safe = Math.max(1, count);
  const n = getDailyNumber(date);
  return ((n % safe) + safe) % safe;
}

export function puzzleIndexForDate(date: string): number {
  return indexFor(date, MINI_PUZZLES.length);
}

export function puzzleForDate(date: string): BuiltPuzzle {
  return MINI_PUZZLES[puzzleIndexForDate(date)];
}

export function midiIndexForDate(date: string): number {
  return indexFor(date, MIDI_PUZZLES.length);
}

export function midiForDate(date: string): BuiltPuzzle {
  return MIDI_PUZZLES[midiIndexForDate(date)];
}

export function puzzleForSelection(selection: CrosswordSelection): BuiltPuzzle {
  if (selection.kind === 'mini') return puzzleForDate(selection.date);
  if (selection.kind === 'midi') return midiForDate(selection.date);
  const found = puzzleById(selection.id);
  if (!found) return selection.kind === 'classic' ? CLASSIC_PUZZLES[0] : MIDI_PUZZLES[0];
  return found;
}

export function archiveDates(today: string, days = ARCHIVE_DAYS): string[] {
  return Array.from({ length: days }, (_, index) => addDaysToDateString(today, -index));
}
