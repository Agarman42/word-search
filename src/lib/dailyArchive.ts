import type { CategoryId } from '../types';
import { getDailyCategory, getDailyNumber } from './daily';
import { addDaysToDateString, todayString } from './rng';
import { getCategory } from './wordLists';

/** How many recent days the free archive lists, including today. */
export const DAILY_ARCHIVE_DAYS = 14;
/** Plus archive window, including today. */
export const PLUS_ARCHIVE_DAYS = 90;

export interface DailyArchiveEntry {
  date: string;
  dailyNumber: number;
  category: CategoryId;
  categoryName: string;
  weekday: string;
  label: string;
  isToday: boolean;
  completed: boolean;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatArchiveDate(dateStr: string): string {
  const d = new Date(dateStr + 'T12:00:00');
  return `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

export function isPlayableDailyDate(
  dateStr: string,
  today: string = todayString(),
  days: number = DAILY_ARCHIVE_DAYS,
): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  if (dateStr > today) return false;
  const oldest = addDaysToDateString(today, -(days - 1));
  return dateStr >= oldest;
}

/**
 * Recent daily puzzles, newest first. Entries never include the hidden words,
 * so an unsolved board stays unspoiled in the list.
 */
export function getDailyArchive(
  completedDates: readonly string[],
  today: string = todayString(),
  days: number = DAILY_ARCHIVE_DAYS,
): DailyArchiveEntry[] {
  const done = new Set(completedDates);
  const entries: DailyArchiveEntry[] = [];

  for (let i = 0; i < days; i++) {
    const date = addDaysToDateString(today, -i);
    const category = getDailyCategory(date);
    entries.push({
      date,
      dailyNumber: getDailyNumber(date),
      category,
      categoryName: getCategory(category).name,
      weekday: WEEKDAYS[new Date(date + 'T12:00:00').getDay()],
      label: i === 0 ? 'Today' : i === 1 ? 'Yesterday' : formatArchiveDate(date),
      isToday: i === 0,
      completed: done.has(date),
    });
  }

  return entries;
}

export function getArchiveSummary(entries: DailyArchiveEntry[]): {
  completed: number;
  total: number;
  pastOpen: number;
} {
  const completed = entries.filter((e) => e.completed).length;
  const pastOpen = entries.filter((e) => !e.isToday && !e.completed).length;
  return { completed, total: entries.length, pastOpen };
}
