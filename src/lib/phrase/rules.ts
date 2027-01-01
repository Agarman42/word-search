import { addDaysToDateString } from '../rng';

/** Today is free. Earlier archive dates need Plus while review commerce is on. */
export function canPlayPhraseDate(
  date: string,
  today: string,
  commerceEnabled: boolean,
  hasPlus: boolean,
  archiveDays: number,
): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  if (date > today) return false;
  const oldest = addDaysToDateString(today, -(archiveDays - 1));
  if (date < oldest) return false;
  if (date === today) return true;
  if (!commerceEnabled) return true;
  return hasPlus;
}

export function canPlayPhraseTrio(commerceEnabled: boolean, hasPlus: boolean): boolean {
  if (!commerceEnabled) return true;
  return hasPlus;
}
