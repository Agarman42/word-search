import { describe, expect, it } from 'vitest';
import { pickHomeAnnouncements } from './homeAnnouncements';

describe('pickHomeAnnouncements', () => {
  it('returns nothing when there is nothing to show', () => {
    expect(
      pickHomeAnnouncements({
        canInstall: false,
        showDailyNudge: true,
        dailyCompleted: false,
        hasSeason: false,
      }),
    ).toEqual([]);
  });

  it('never stacks the daily nudge — Daily is already the home hero', () => {
    expect(
      pickHomeAnnouncements({
        canInstall: false,
        showDailyNudge: true,
        dailyCompleted: false,
        hasSeason: false,
      }),
    ).not.toContain('daily');
  });

  it('prefers a seasonal hook over the install prompt', () => {
    expect(
      pickHomeAnnouncements({
        canInstall: true,
        showDailyNudge: true,
        dailyCompleted: false,
        hasSeason: true,
      }),
    ).toEqual(['seasonal']);
  });

  it('falls back to install when there is no season', () => {
    expect(
      pickHomeAnnouncements({
        canInstall: true,
        showDailyNudge: false,
        dailyCompleted: true,
        hasSeason: false,
      }),
    ).toEqual(['install']);
  });
});
