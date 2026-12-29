import { describe, expect, it } from 'vitest';
import { getMonthCalendar, getRecentDailyStrip, weekdayShort } from './dailyCalendar';

describe('daily calendar', () => {
  it('builds a Sunday-start December 2026 grid', () => {
    const cal = getMonthCalendar(['2026-12-22', '2026-12-29'], 2026, 11, '2026-12-29');
    expect(cal.title).toBe('December 2026');
    expect(cal.days.length % 7).toBe(0);
    expect(cal.days[0].weekday).toBe('Su');
    const dec1 = cal.days.find((d) => d.date === '2026-12-01' && d.inMonth);
    expect(dec1?.day).toBe(1);
    expect(cal.completedCount).toBe(2);
    const today = cal.days.find((d) => d.date === '2026-12-29');
    expect(today?.isToday).toBe(true);
    expect(today?.completed).toBe(true);
    expect(today?.playable).toBe(true);
    const future = cal.days.find((d) => d.date === '2026-12-30');
    expect(future?.isFuture).toBe(true);
    expect(future?.playable).toBe(false);
  });

  it('shows a 7-day strip with two-letter weekdays', () => {
    const strip = getRecentDailyStrip(['2026-12-28'], '2026-12-29');
    expect(strip).toHaveLength(7);
    expect(strip[0].date).toBe('2026-12-23');
    expect(strip[6].date).toBe('2026-12-29');
    expect(strip[6].isToday).toBe(true);
    expect(strip[5].completed).toBe(true);
    expect(strip.map((d) => d.weekday)).toEqual(['We', 'Th', 'Fr', 'Sa', 'Su', 'Mo', 'Tu']);
    expect(weekdayShort('2026-12-29')).toBe('Tu');
  });
});
