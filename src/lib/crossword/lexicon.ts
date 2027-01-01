import raw from './clues.tsv?raw';

export function parseClueBank(text: string): Record<string, string> {
  const clues: Record<string, string> = {};
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const tab = trimmed.indexOf('\t');
    if (tab < 0) continue;
    const word = trimmed.slice(0, tab).trim().toUpperCase();
    const clue = trimmed.slice(tab + 1).trim();
    if (!/^[A-Z]+$/.test(word) || !clue) continue;
    clues[word] = clue;
  }
  return clues;
}

export const CLUES: Record<string, string> = parseClueBank(raw);

export function isCuratedWord(word: string): boolean {
  return Object.prototype.hasOwnProperty.call(CLUES, word);
}

export function clueFor(word: string): string {
  return CLUES[word.toUpperCase()] ?? '';
}

/** Letters only, so "milestone" counts as containing STONE. */
export function clueContainsAnswer(answer: string, clue: string): boolean {
  const letters = clue.toUpperCase().replace(/[^A-Z]/g, '');
  return letters.includes(answer.toUpperCase());
}
