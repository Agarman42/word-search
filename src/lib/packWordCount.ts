/** Words shown on the completion card. Blitz counts finds. Every other mode counts the dealt board. */
export function completionWordCount(input: {
  isBlitz: boolean;
  foundCount: number;
  boardWords: readonly string[];
}): number {
  if (input.isBlitz) return Math.max(0, input.foundCount);
  if (input.boardWords.length > 0) return input.boardWords.length;
  return Math.max(0, input.foundCount);
}
