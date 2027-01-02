import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getCompletionMessage, isFlawlessResult, revealLabel } from './microcopy';
import { completionWordCount } from './packWordCount';
import { parsePhraseState, dailyKey } from './phrase/storage';
import {
  crosswordTotals,
  phraseTotals,
  sumTotals,
  totalsForFilter,
  wordSearchTotals,
} from './statsTotals';

function channel(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  return [
    Number.parseInt(value.slice(0, 2), 16),
    Number.parseInt(value.slice(2, 4), 16),
    Number.parseInt(value.slice(4, 6), 16),
  ];
}

function luminance(hex: string): number {
  const linear = channel(hex).map((part) => {
    const s = part / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(a: string, b: string): number {
  const left = luminance(a);
  const right = luminance(b);
  const [hi, lo] = left > right ? [left, right] : [right, left];
  return (hi + 0.05) / (lo + 0.05);
}

function mix(base: string, tint: string, amount: number): string {
  const from = channel(base);
  const to = channel(tint);
  const mixed = from.map((part, index) => Math.round(part + (to[index] - part) * amount));
  return `#${mixed.map((part) => part.toString(16).padStart(2, '0')).join('')}`;
}

describe('quality pass 4 contrast', () => {
  const crossword = readFileSync(new URL('../crossword.css', import.meta.url), 'utf8');
  const index = readFileSync(new URL('../index.css', import.meta.url), 'utf8');

  it('separates dark crossword blocks from open cells by at least 1.6:1', () => {
    expect(crossword).toContain('background: #050507');
    expect(crossword).toContain('background: #343242');
    expect(crossword).toContain('rgba(255, 255, 255, 0.10)');
    expect(contrast('#050507', '#343242')).toBeGreaterThanOrEqual(1.6);
  });

  it('keeps the light nav label and selected setting text at 4.5:1 or better', () => {
    expect(index).toContain('color: #6d28d9');
    expect(index).toContain('color: #4a453c');
    expect(index).toContain('color: #c8c4d4');
    const indicator = mix('#fffdf8', '#8b5cf6', 0.16);
    expect(contrast('#6d28d9', '#fffdf8')).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#6d28d9', indicator)).toBeGreaterThanOrEqual(4.5);
    const lightCard = mix('#fffdf8', '#8b5cf6', 0.08);
    const darkCard = mix('#14141e', '#a78bfa', 0.18);
    const darkNav = mix('#16161f', '#a78bfa', 0.16);
    expect(contrast('#4a453c', lightCard)).toBeGreaterThanOrEqual(4.5);
    expect(contrast('#c8c4d4', darkCard)).toBeGreaterThanOrEqual(4.5);
    expect(index).toContain('html.theme-dark .bottom-nav .nav-item.active');
    expect(contrast('#a78bfa', darkNav)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('quality pass 4 stats and pack counts', () => {
  const now = Date.parse('2027-01-02T12:00:00Z');
  const day = 86400000;

  it('sums every game for the All filter', () => {
    const wordSearch = wordSearchTotals(2, 30_000, [{ completedAt: now }, { completedAt: now - day }], now);
    const crossword = crosswordTotals(
      1,
      1,
      20_000,
      [
        { completedAt: now, outcome: 'solved', timeMs: 10_000 },
        { completedAt: now, outcome: 'revealed', timeMs: 9_000 },
      ],
      now,
    );
    const phrase = phraseTotals(
      [
        { completedAt: now, outcome: 'solved', timeMs: 5_000 },
        { completedAt: now - 2 * day, outcome: 'failed', timeMs: 4_000 },
        { completedAt: now - day, outcome: 'solved', timeMs: 7_000 },
      ],
      now,
    );
    const all = totalsForFilter('all', { wordSearch, crossword, phrase });
    expect(all.finished).toBe(2 + 2 + 2);
    expect(all.playTimeMs).toBe(30_000 + 20_000 + 12_000);
    expect(all.weekly).toEqual(sumTotals([wordSearch, crossword, phrase]).weekly);
    expect(all.weekly[6]).toBe(1 + 1 + 1);
    expect(all.weekly[5]).toBe(1 + 0 + 1);
    expect(crossword.weekly[6]).toBe(1);
    expect(phrase.finished).toBe(2);
    expect(totalsForFilter('word-search', { wordSearch, crossword, phrase }).finished).toBe(2);
    expect(totalsForFilter('crossword', { wordSearch, crossword, phrase }).playTimeMs).toBe(20_000);
    expect(totalsForFilter('phrase', { wordSearch, crossword, phrase }).finished).toBe(2);
  });

  it('counts the dealt pack list after the found set is cleared', () => {
    expect(completionWordCount({
      isBlitz: false,
      foundCount: 0,
      boardWords: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'],
    })).toBe(8);
    expect(completionWordCount({ isBlitz: true, foundCount: 3, boardWords: ['A'] })).toBe(3);
  });

  it('hides flawless praise once a hint or reveal was used', () => {
    expect(getCompletionMessage(0, 40_000, true)).toBe('A swift finish.');
    expect(getCompletionMessage(0, 180_000, true)).toBe('Board cleared.');
    expect(getCompletionMessage(1, 200_000, true)).toBe('Board cleared.');
    expect(getCompletionMessage(0, 40_000)).toBe('Clean and quick.');
    expect(getCompletionMessage(0, 180_000)).toBe('Every letter. No misses.');
    expect(getCompletionMessage(1, 200_000)).toBe('Almost flawless.');
    expect(isFlawlessResult({ wrongAttempts: 0 })).toBe(true);
    expect(isFlawlessResult({ wrongAttempts: 0, usedHint: true })).toBe(false);
    expect(isFlawlessResult({ wrongAttempts: 0, revealed: true })).toBe(false);
    expect(isFlawlessResult({ wrongAttempts: 2 })).toBe(false);
  });

  it('pluralizes a single reveal', () => {
    expect(revealLabel(1)).toBe('Reveal');
    expect(revealLabel(2)).toBe('Reveals');
  });

  it('keeps an older phrase save and a trio recap', () => {
    const legacy = parsePhraseState(JSON.stringify({
      clears: {
        [dailyKey('2027-01-01')]: { score: 10, lettersUsed: 2, strikes: 0, vowelsBought: 0, completedAt: 1 },
      },
    }));
    expect(legacy.clears[dailyKey('2027-01-01')].phrases).toBeUndefined();
    const next = parsePhraseState(JSON.stringify({
      clears: {
        'trio:2027-01-02': {
          score: 4,
          lettersUsed: 3,
          strikes: 1,
          vowelsBought: 0,
          completedAt: 2,
          outcome: 'solved',
          phrases: [{ text: 'RED SKY', letters: 4 }, { text: '', letters: 2 }, 'nope'],
        },
      },
      actives: {
        'trio:2027-01-03': {
          key: 'trio:2027-01-03',
          puzzleId: 'p',
          mode: 'trio',
          called: { R: 'hit' },
          trioPhrases: [{ text: 'OLD BOOK', letters: 2 }],
        },
      },
    }));
    expect(next.clears['trio:2027-01-02'].phrases).toEqual([{ text: 'RED SKY', letters: 4 }]);
    expect(next.actives['trio:2027-01-03'].trioPhrases).toEqual([{ text: 'OLD BOOK', letters: 2 }]);
  });
});
