import { addDaysToDateString } from '../rng';

export const FREE_REVEALS = 2;

export function revealsRemaining(hasPlus: boolean, used: number): number {
  if (hasPlus) return Number.POSITIVE_INFINITY;
  return Math.max(0, FREE_REVEALS - Math.max(0, Math.floor(used)));
}

export function canReveal(hasPlus: boolean, used: number): boolean {
  return revealsRemaining(hasPlus, used) > 0;
}

/** Today is free. Earlier dates in the archive need Plus while review commerce is on. */
export function canPlayCrosswordDate(date: string, today: string, commerceEnabled: boolean, hasPlus: boolean, archiveDays: number): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  if (date > today) return false;
  const oldest = addDaysToDateString(today, -(archiveDays - 1));
  if (date < oldest) return false;
  if (date === today) return true;
  if (!commerceEnabled) return true;
  return hasPlus;
}
