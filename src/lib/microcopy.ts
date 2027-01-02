export function isFlawlessResult(input: {
  wrongAttempts: number;
  usedHint?: boolean;
  revealed?: boolean;
}): boolean {
  return input.wrongAttempts === 0 && !input.usedHint && !input.revealed;
}

export function getCompletionMessage(wrongAttempts: number, timeMs: number, hinted = false): string {
  if (hinted) return timeMs < 180000 ? 'A swift finish.' : 'Board cleared.';
  if (wrongAttempts === 0 && timeMs < 120000) return 'Clean and quick.';
  if (wrongAttempts === 0) return 'Every letter. No misses.';
  if (timeMs < 180000) return 'A swift finish.';
  if (wrongAttempts <= 2) return 'Almost flawless.';
  return 'Board cleared.';
}

export function revealLabel(count: number): string {
  return count === 1 ? 'Reveal' : 'Reveals';
}

export function getWordFoundMessage(word: string): string {
  const short = ['Nice.', 'Got it.', 'There.', 'Found.'];
  const long = ['Well spotted.', 'Long one.', 'There it is.'];
  return word.length >= 7
    ? long[word.charCodeAt(0) % long.length]
    : short[word.charCodeAt(0) % short.length];
}

export function getEmptyStatsMessage(): string {
  return 'Finish a puzzle and your stats will live here.';
}

export function getBlitzEndMessage(found: number, highScore: number): string {
  if (found >= highScore && found > 0) return 'New blitz best.';
  if (found >= 10) return 'Fast hands.';
  if (found >= 5) return 'Solid sprint.';
  return 'Another minute, another try.';
}