import type { CategoryId, ChallengeParams, DailyResult, GameRecord, PuzzleOptions } from '../types';
import { getDailyNumber } from './daily';
import { backfillDailyResultFlags } from './dailyCompletion';
import { APP_NAME } from './brand';
import { encodeChallengePayload } from './challenge';
import { formatTime } from './gameLogic';
import { isFlawlessResult } from './microcopy';
import { buildShareEmojiGrid } from './shareGrid';

export interface ShareTextExtras {
  streak?: number;
  wordLengths?: number[];
}

export function generateShareText(
  record: GameRecord,
  dailyNumber?: number,
  extras: ShareTextExtras = {},
): string {
  const clean = isFlawlessResult(record);
  const emoji = clean ? '💎' : '✦';
  const time = formatTime(record.timeMs);
  const mistakes = clean
    ? 'flawless'
    : `${record.wrongAttempts} miss${record.wrongAttempts === 1 ? '' : 'es'}`;
  const grid = extras.wordLengths?.length ? `${buildShareEmojiGrid(extras.wordLengths)}\n` : '';
  const streak =
    extras.streak && extras.streak > 0 ? ` · ${extras.streak}-day streak` : '';

  if (record.isDaily && dailyNumber) {
    const url = typeof window !== 'undefined' ? window.location.href.split('#')[0] : '';
    return `${APP_NAME} Daily #${dailyNumber} ${emoji}\n${grid}${time} · ${mistakes}${streak}\n${url}`.trim();
  }

  return `${APP_NAME} ${record.category} ${emoji}\n${grid}${time} · ${record.wordCount} words · ${mistakes}${streak}`;
}

export function generateDailyShareText(
  dateStr: string,
  result: {
    timeMs: number;
    wrongAttempts: number;
    wordLengths?: number[];
    dailyNumber?: number;
    usedHint?: boolean;
    revealed?: boolean;
  },
  streak = 0,
): string {
  const record: GameRecord = {
    id: dateStr,
    category: 'books',
    mode: 'daily',
    gridSize: 10,
    wordCount: result.wordLengths?.length || 12,
    timeMs: result.timeMs,
    wrongAttempts: result.wrongAttempts,
    completedAt: Date.now(),
    isDaily: true,
    dailyDate: dateStr,
    ...(result.usedHint ? { usedHint: true } : {}),
    ...(result.revealed ? { revealed: true } : {}),
  };
  return generateShareText(record, result.dailyNumber ?? getDailyNumber(dateStr), {
    streak,
    wordLengths: result.wordLengths,
  });
}

/** Home Copy result. A current-day result with no stored flag can still use its recent game. */
export function shareTextForHomeDaily(
  dateStr: string,
  stats: {
    dailyResults?: Partial<Record<string, DailyResult | undefined>>;
    recentGames?: GameRecord[];
  },
  streak = 0,
  today = dateStr,
): string | null {
  const stored = stats.dailyResults?.[dateStr];
  if (!stored) return null;
  const result = dateStr === today
    ? backfillDailyResultFlags(dateStr, stored, stats.recentGames)
    : stored;
  return generateDailyShareText(dateStr, result, streak);
}

export function generateChallengeUrl(
  seed: string,
  category: CategoryId,
  extras?: {
    gridSize: number;
    wordCount: number;
    options: PuzzleOptions;
  },
): string {
  const base =
    typeof window !== 'undefined' ? window.location.origin + window.location.pathname : '';
  const payload: ChallengeParams = {
    seed,
    category,
    ...(extras
      ? {
          gridSize: extras.gridSize,
          wordCount: extras.wordCount,
          allowBackwards: extras.options.allowBackwards,
          minWordLength: extras.options.minWordLength,
          maxWordLength: extras.options.maxWordLength,
        }
      : {}),
  };
  return `${base}#challenge=${encodeChallengePayload(payload)}`;
}

export function currentShareUrl(): string {
  if (typeof window === 'undefined') return '';
  return window.location.href.split('#')[0];
}

export function crosswordShareText(input: {
  label: string;
  size: number;
  grid: string[][];
  elapsedMs: number;
  reveals: number;
}): string {
  const kind = input.size === 7 ? 'Midi' : input.size === 4 ? 'Classic' : 'Mini';
  const title = input.label === 'Daily' ? `${APP_NAME} Daily ${kind}` : `${APP_NAME} ${kind}`;
  const rows = input.grid.map((row) => row.map((cell) => (cell === '#' ? '⬛' : '🟪')).join(''));
  const reveals = input.reveals === 0 ? 'no reveals' : `${input.reveals} reveal${input.reveals === 1 ? '' : 's'}`;
  const url = currentShareUrl();
  return `${title}\n${rows.join('\n')}\n${formatTime(input.elapsedMs)} · ${reveals}${url ? `\n${url}` : ''}`.trim();
}

export function phraseShareText(input: {
  label: string;
  wordLengths: number[];
  score: number;
  strikes: number;
}): string {
  const title = input.label === 'Daily' ? `${APP_NAME} Phrase Flip · Daily` : `${APP_NAME} Phrase Flip`;
  const grid = input.wordLengths.length ? `${buildShareEmojiGrid(input.wordLengths)}\n` : '';
  const strikes = input.strikes === 0 ? 'no strikes' : `${input.strikes} strike${input.strikes === 1 ? '' : 's'}`;
  const url = currentShareUrl();
  return `${title}\n${grid}${input.score} · ${strikes}${url ? `\n${url}` : ''}`.trim();
}

export function phraseWordLengths(answer: string): number[] {
  return answer
    .split(' ')
    .map((word) => word.replace(/[^A-Za-z]/g, '').length)
    .filter((len) => len > 0);
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export async function shareOrCopy(text: string): Promise<'shared' | 'copied' | 'failed'> {
  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({ text });
      return 'shared';
    } catch {
      /* fall through to copy */
    }
  }
  const ok = await copyToClipboard(text);
  return ok ? 'copied' : 'failed';
}