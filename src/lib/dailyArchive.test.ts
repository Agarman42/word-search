import { describe, expect, it } from 'vitest';
import { getDailyCategory, getDailyNumber } from './daily';
import {
  DAILY_ARCHIVE_DAYS,
  getArchiveSummary,
  getDailyArchive,
  isPlayableDailyDate,
} from './dailyArchive';

describe('daily archive', () => {
  const today = '2026-12-22';

  it('lists recent days newest first, including today', () => {
    const entries = getDailyArchive([], today);
    expect(entries).toHaveLength(DAILY_ARCHIVE_DAYS);
    expect(entries[0].date).toBe(today);
    expect(entries[0].isToday).toBe(true);
    expect(entries[0].label).toBe('Today');
    expect(entries[1].label).toBe('Yesterday');
    expect(entries[1].date).toBe('2026-12-21');
    expect(entries[entries.length - 1].date).toBe('2026-12-09');
  });

  it('marks completed dailies without revealing puzzle words', () => {
    const entries = getDailyArchive(['2026-12-22', '2026-12-20'], today);
    expect(entries[0].completed).toBe(true);
    expect(entries[1].completed).toBe(false);
    expect(entries[2].completed).toBe(true);

    for (const entry of entries) {
      expect(entry).not.toHaveProperty('words');
      expect(JSON.stringify(entry)).not.toMatch(/words/i);
      expect(entry.category).toBe(getDailyCategory(entry.date));
      expect(entry.dailyNumber).toBe(getDailyNumber(entry.date));
      expect(entry.categoryName.length).toBeGreaterThan(0);
    }
  });

  it('counts open past dailies for a comeback cue', () => {
    const entries = getDailyArchive(['2026-12-22'], today);
    const summary = getArchiveSummary(entries);
    expect(summary.completed).toBe(1);
    expect(summary.total).toBe(DAILY_ARCHIVE_DAYS);
    expect(summary.pastOpen).toBe(DAILY_ARCHIVE_DAYS - 1);
  });

  it('only allows today and recent past dates', () => {
    expect(isPlayableDailyDate('2026-12-22', today)).toBe(true);
    expect(isPlayableDailyDate('2026-12-09', today)).toBe(true);
    expect(isPlayableDailyDate('2026-12-08', today)).toBe(false);
    expect(isPlayableDailyDate('2026-12-23', today)).toBe(false);
    expect(isPlayableDailyDate('not-a-date', today)).toBe(false);
  });

  it('lets Plus open a longer archive window', () => {
    expect(isPlayableDailyDate('2026-09-24', today, 90)).toBe(true);
    expect(isPlayableDailyDate('2026-09-23', today, 90)).toBe(false);
  });
});
