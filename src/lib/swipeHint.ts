const SWIPE_HINT_KEY = 'wordseek-swipe-hint-dismissed';

export function isSwipeHintDismissed(): boolean {
  try {
    return localStorage.getItem(SWIPE_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissSwipeHint(): void {
  try {
    localStorage.setItem(SWIPE_HINT_KEY, '1');
  } catch {
    /* ignore */
  }
}

/** First puzzle only. The hint sits beside the board and never covers it. */
export function shouldShowSwipeHint(input: {
  totalPuzzlesCompleted: number;
  foundCount: number;
  completed: boolean;
  dismissed: boolean;
}): boolean {
  if (input.dismissed || input.completed) return false;
  if (input.totalPuzzlesCompleted > 0) return false;
  return input.foundCount === 0;
}
