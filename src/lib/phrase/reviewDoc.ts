import { CATEGORY_LABEL, PHRASE_CATEGORIES, type PhrasePuzzle } from './model';

function appendPool(lines: string[], puzzles: PhrasePuzzle[], notes: Record<string, string>): void {
  for (const category of PHRASE_CATEGORIES) {
    lines.push(`## ${CATEGORY_LABEL[category]}`, '');
    for (const puzzle of puzzles.filter((item) => item.category === category)) {
      const note = notes[puzzle.answer];
      lines.push(note ? `- ${puzzle.answer} (${note})` : `- ${puzzle.answer}`);
    }
    lines.push('');
  }
}

export function phraseReviewMarkdown(
  daily: PhrasePuzzle[],
  trio: PhrasePuzzle[],
  notes: Record<string, string>,
): string {
  const lines = [
    '# Phrase Flip puzzle review',
    '',
    `${daily.length} hand-made daily puzzles and ${trio.length} Trio puzzles. Read each one as a player. The category is the only hint, every letter starts hidden, and a fair answer is one a family would already know.`,
    '',
    'Mash-Up answers share a middle word. The note after each one is the two phrases a solver is meant to see. It is not shown in the game.',
    '',
    'Song lyrics are not used. Movie titles are names of well-known films.',
    '',
    '## Daily pool',
    '',
  ];
  appendPool(lines, daily, notes);
  lines.push('## Trio pool', '');
  appendPool(lines, trio, notes);
  return lines.join('\n');
}
