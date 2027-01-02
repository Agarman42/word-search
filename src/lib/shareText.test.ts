import { describe, expect, it } from 'vitest';
import { crosswordShareText, generateDailyShareText, generateShareText, phraseShareText, phraseWordLengths, shareTextForHomeDaily } from './share';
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
    expect(text).toContain('💎');
    expect(text).toContain('4-day streak');
    expect(text).toContain('🟪🟪🟪🟪🟪🟪🟪');
    expect(text).not.toMatch(/ARTICLE|BOOKER|SONNET/);
  });

  it('uses neutral miss copy after a hint or reveal', () => {
    const hinted = generateShareText({ ...daily, usedHint: true }, 363, { streak: 4 });
    const revealed = generateShareText({ ...daily, revealed: true }, 363);
    const hintedDaily = generateDailyShareText('2026-12-29', {
      timeMs: 125000,
      wrongAttempts: 0,
      wordLengths: [7],
      dailyNumber: 363,
      usedHint: true,
    }, 4);
    const revealedDaily = generateDailyShareText('2026-12-29', {
      timeMs: 125000,
      wrongAttempts: 0,
      revealed: true,
    });
    for (const text of [hinted, revealed, hintedDaily, revealedDaily]) {
      expect(text.toLowerCase()).not.toContain('flawless');
      expect(text.toLowerCase()).not.toContain('perfect');
      expect(text).not.toContain('💎');
      expect(text).toContain('0 misses');
    }
  });

  it('lets Home copy a stored clean daily as flawless', () => {
    const text = shareTextForHomeDaily('2026-12-29', {
      dailyResults: {
        '2026-12-29': {
          timeMs: 125000,
          wrongAttempts: 0,
          completedAt: 1,
          wordLengths: [7],
          dailyNumber: 363,
          usedHint: false,
          revealed: false,
        },
      },
      recentGames: [{ ...daily, usedHint: true, completedAt: 1 }],
    }, 4);
    expect(text).toContain('flawless');
    expect(text).toContain('💎');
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

  it('shares a crossword as a block grid without the answers', () => {
    const text = crosswordShareText({
      label: 'Daily',
      size: 5,
      grid: [
        ['S', 'O', 'N', '#'],
        ['A', 'C', 'T', 'O', 'R'],
      ],
      elapsedMs: 65000,
      reveals: 0,
    });
    expect(text.startsWith('WordSeek Daily Mini')).toBe(true);
    expect(text).toContain('🟪🟪🟪⬛');
    expect(text).toContain('1:05 · no reveals');
    expect(text).not.toMatch(/SON|ACTOR/);
  });

  it('shares Phrase Flip as word lengths without the phrase', () => {
    const phrase = 'OPEN SESAME';
    const text = phraseShareText({
      label: 'Daily',
      wordLengths: phraseWordLengths(phrase),
      score: 900,
      strikes: 0,
    });
    expect(text).toContain('WordSeek Phrase Flip · Daily');
    expect(text).toContain('🟪🟪🟪🟪');
    expect(text).toContain('🟦🟦🟦🟦🟦🟦');
    expect(text).toContain('900 · no strikes');
    expect(text).not.toMatch(/OPEN|SESAME/);
  });
});
