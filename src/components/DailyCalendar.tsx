import { useMemo, useState } from 'react';
import type { DailyResult } from '../types';
import {
  WEEKDAY_SHORT,
  currentMonthParts,
  getMonthCalendar,
  shiftMonth,
} from '../lib/dailyCalendar';
import { todayString } from '../lib/rng';
import { formatTime } from '../lib/gameLogic';

interface DailyCalendarProps {
  completedDates: readonly string[];
  dailyResults?: Partial<Record<string, DailyResult>>;
  onPlayDate?: (date: string) => void;
  archiveDays?: number;
  lockedDates?: ReadonlySet<string>;
  onLockedDate?: (date: string) => void;
}

export function DailyCalendar({
  completedDates,
  dailyResults,
  onPlayDate,
  archiveDays,
  lockedDates,
  onLockedDate,
}: DailyCalendarProps) {
  const today = todayString();
  const initial = currentMonthParts(today);
  const [cursor, setCursor] = useState(initial);
  const calendar = useMemo(
    () => getMonthCalendar(completedDates, cursor.year, cursor.month, today, archiveDays, lockedDates),
    [completedDates, cursor.year, cursor.month, today, archiveDays, lockedDates],
  );
  const atCurrentMonth = cursor.year === initial.year && cursor.month === initial.month;

  return (
    <section className="daily-calendar panel-card" aria-label="Daily completion calendar">
      <div className="daily-calendar-head">
        <button
          type="button"
          className="btn btn-glass daily-calendar-nav"
          onClick={() => setCursor((c) => shiftMonth(c.year, c.month, -1))}
          aria-label="Previous month"
        >
          Prev
        </button>
        <div className="daily-calendar-title-wrap">
          <h3 className="daily-calendar-title">{calendar.title}</h3>
          <p className="daily-calendar-meta">{calendar.completedCount} solved this month</p>
        </div>
        <button
          type="button"
          className="btn btn-glass daily-calendar-nav"
          onClick={() => setCursor((c) => shiftMonth(c.year, c.month, 1))}
          aria-label="Next month"
          disabled={atCurrentMonth}
        >
          Next
        </button>
      </div>
      <div className="daily-calendar-weekdays" aria-hidden="true">
        {WEEKDAY_SHORT.map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      <div className="daily-calendar-grid">
        {calendar.days.map((day) => {
          const result = dailyResults?.[day.date];
          const label = [
            day.date,
            day.completed ? 'solved' : day.playable ? 'open' : day.isFuture ? 'upcoming' : 'closed',
            result ? formatTime(result.timeMs) : '',
          ]
            .filter(Boolean)
            .join(', ');
          const className = [
            'daily-calendar-day',
            !day.inMonth && 'is-out',
            day.isToday && 'is-today',
            day.completed && 'is-done',
            day.playable && !day.completed && 'is-open',
            day.isFuture && 'is-future',
            day.locked && 'is-locked',
          ]
            .filter(Boolean)
            .join(' ');

          if (day.locked && onLockedDate) {
            return (
              <button
                key={`${day.date}-${day.inMonth ? 'in' : 'out'}`}
                type="button"
                className={className}
                onClick={() => onLockedDate(day.date)}
                aria-label={`${day.date}, locked, Plus archive`}
              >
                {day.day}
              </button>
            );
          }

          if (day.playable && onPlayDate) {
            return (
              <button
                key={`${day.date}-${day.inMonth ? 'in' : 'out'}`}
                type="button"
                className={className}
                onClick={() => onPlayDate(day.date)}
                aria-label={label}
              >
                {day.day}
              </button>
            );
          }

          return (
            <span
              key={`${day.date}-${day.inMonth ? 'in' : 'out'}`}
              className={className}
              aria-label={label}
            >
              {day.day}
            </span>
          );
        })}
      </div>
    </section>
  );
}
