import { addDaysToDateString, todayString } from './rng';
import { isPlayableDailyDate } from './dailyArchive';

export const WEEKDAY_SHORT = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;
export const WEEKDAY_LONG = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export interface CalendarDay {
  date: string;
  day: number;
  weekday: string;
  inMonth: boolean;
  isToday: boolean;
  isFuture: boolean;
  completed: boolean;
  playable: boolean;
}

export interface MonthCalendar {
  year: number;
  month: number;
  title: string;
  days: CalendarDay[];
  completedCount: number;
}

function parseDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function weekdayShort(dateStr: string): string {
  return WEEKDAY_SHORT[parseDate(dateStr).getDay()];
}

export function monthTitle(year: number, month: number): string {
  return `${MONTHS[month]} ${year}`;
}

export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const d = new Date(year, month + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

/** Last 7 local days, oldest first, including today. */
export function getRecentDailyStrip(
  completedDates: readonly string[],
  today: string = todayString(),
): CalendarDay[] {
  const done = new Set(completedDates);
  const days: CalendarDay[] = [];
  for (let i = 6; i >= 0; i--) {
    const date = addDaysToDateString(today, -i);
    const parsed = parseDate(date);
    days.push({
      date,
      day: parsed.getDate(),
      weekday: WEEKDAY_SHORT[parsed.getDay()],
      inMonth: true,
      isToday: date === today,
      isFuture: false,
      completed: done.has(date),
      playable: isPlayableDailyDate(date, today),
    });
  }
  return days;
}

export function getMonthCalendar(
  completedDates: readonly string[],
  year: number,
  month: number,
  today: string = todayString(),
): MonthCalendar {
  const done = new Set(completedDates);
  const first = new Date(year, month, 1);
  const startPad = first.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const days: CalendarDay[] = [];

  for (let i = 0; i < startPad; i++) {
    const padDate = addDaysToDateString(todayString(first), i - startPad);
    const parsed = parseDate(padDate);
    days.push({
      date: padDate,
      day: parsed.getDate(),
      weekday: WEEKDAY_SHORT[parsed.getDay()],
      inMonth: false,
      isToday: padDate === today,
      isFuture: padDate > today,
      completed: done.has(padDate),
      playable: isPlayableDailyDate(padDate, today),
    });
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const date = todayString(new Date(year, month, day));
    days.push({
      date,
      day,
      weekday: WEEKDAY_SHORT[new Date(year, month, day).getDay()],
      inMonth: true,
      isToday: date === today,
      isFuture: date > today,
      completed: done.has(date),
      playable: isPlayableDailyDate(date, today),
    });
  }

  while (days.length % 7 !== 0) {
    const last = days[days.length - 1];
    const next = addDaysToDateString(last.date, 1);
    const parsed = parseDate(next);
    days.push({
      date: next,
      day: parsed.getDate(),
      weekday: WEEKDAY_SHORT[parsed.getDay()],
      inMonth: false,
      isToday: next === today,
      isFuture: next > today,
      completed: done.has(next),
      playable: isPlayableDailyDate(next, today),
    });
  }

  const completedCount = days.filter((d) => d.inMonth && d.completed).length;
  return {
    year,
    month,
    title: monthTitle(year, month),
    days,
    completedCount,
  };
}

export function currentMonthParts(today: string = todayString()): { year: number; month: number } {
  const d = parseDate(today);
  return { year: d.getFullYear(), month: d.getMonth() };
}
