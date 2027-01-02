import { ARCHIVE_DAYS as XW_ARCHIVE_DAYS, archiveDates as crosswordDates } from './crossword/select';
import { canPlayCrosswordDate } from './crossword/rules';
import { ARCHIVE_DAYS as PF_ARCHIVE_DAYS, archiveDates as phraseDates } from './phrase/select';
import { canPlayPhraseDate, canPlayPhraseTrio } from './phrase/rules';

export interface PhrasePlayTarget {
  date: string;
  mode: 'daily' | 'trio';
}

export type ClearState = 'open' | 'solved' | 'failed';

function releasedDates(today: string, days: number, list: (today: string, days?: number) => string[]): string[] {
  return list(today, days).filter((date) => date <= today);
}

export function nextPhrasePlay(input: {
  today: string;
  date: string;
  mode: 'daily' | 'trio';
  hasPlus: boolean;
  commerceEnabled: boolean;
  dailyState: (date: string) => ClearState;
  trioState: (date: string) => ClearState;
}): PhrasePlayTarget | null {
  const dates = releasedDates(input.today, PF_ARCHIVE_DAYS, phraseDates);
  const playable = (date: string) =>
    canPlayPhraseDate(date, input.today, input.commerceEnabled, input.hasPlus, PF_ARCHIVE_DAYS);
  const sameDaily = (date: string) => input.mode === 'daily' && date === input.date;

  const fresh = dates.find((date) => playable(date) && !sameDaily(date) && input.dailyState(date) === 'open');
  if (fresh) return { date: fresh, mode: 'daily' };

  const trioOpen = canPlayPhraseTrio(input.commerceEnabled, input.hasPlus);
  if (input.mode !== 'trio' && trioOpen && input.trioState(input.today) === 'open') {
    return { date: input.today, mode: 'trio' };
  }

  const replay = dates.find((date) => playable(date) && !sameDaily(date) && input.dailyState(date) === 'solved');
  if (replay) return { date: replay, mode: 'daily' };
  return null;
}

export function nextCrosswordDate(input: {
  today: string;
  date: string;
  hasPlus: boolean;
  commerceEnabled: boolean;
  solved: (date: string) => boolean;
}): string | null {
  const dates = releasedDates(input.today, XW_ARCHIVE_DAYS, crosswordDates);
  const playable = (date: string) =>
    date !== input.date &&
    canPlayCrosswordDate(date, input.today, input.commerceEnabled, input.hasPlus, XW_ARCHIVE_DAYS);
  return (
    dates.find((date) => playable(date) && !input.solved(date)) ??
    dates.find((date) => playable(date)) ??
    null
  );
}
