import type { PlacedWord } from '../types';

export interface PendingFindHandlers {
  onWordFound: (word: PlacedWord) => void;
  onRevealComplete?: (word: PlacedWord) => void;
}

/** Finish a find that is still revealing, including the last word of a puzzle. */
export function flushPendingFind(
  pending: PlacedWord | null,
  handlers: PendingFindHandlers,
): PlacedWord | null {
  if (!pending) return null;
  handlers.onWordFound(pending);
  handlers.onRevealComplete?.(pending);
  return pending;
}

export function foundWordsForSave(
  found: Iterable<string>,
  pending: PlacedWord | null,
): string[] {
  const words = [...found];
  if (pending && !words.includes(pending.word)) words.push(pending.word);
  return words;
}
