import { describe, expect, it } from 'vitest';
import { generateShareText } from './share';
import type { GameRecord } from '../types';

const daily: GameRecord = {
  id: '1',
  category: 'books',
  mode: 'daily',
  gridSize: 10,
  wordCount: 12,
  timeMs: 125000,
  wrongAttempts: 0,
  completedAt: 1,
  isDaily: true,
  dailyDate: '2026-12-29',
};

describe('share text', () => {
  it('builds spoiler-free daily copy with time and streak', () => {
    const text = generateShareText(daily, 363, { streak: 4, wordLengths: [7, 6] });
    expect(text).toContain('WordSeek Daily #363');
    expect(text).toContain('2:05');
    expect(text).toContain('flawless');
    expect(text).toContain('4-day streak');
    expect(text).toContain('🟪🟪🟪🟪🟪🟪🟪');
    expect(text).not.toMatch(/ARTICLE|BOOKER|SONNET/);
  });

  it('keeps free-play results letter-free', () => {
    const text = generateShareText(
      { ...daily, isDaily: false, mode: 'relaxed', category: 'animals' },
      undefined,
      { wordLengths: [4, 5] },
    );
    expect(text).toContain('WordSeek animals');
    expect(text).not.toMatch(/[A-Z]{4,}/);
  });
});
