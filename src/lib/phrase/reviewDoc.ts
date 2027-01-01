import { CATEGORY_LABEL, PHRASE_CATEGORIES, type PhrasePuzzle } from './model';

export function phraseReviewMarkdown(puzzles: PhrasePuzzle[], notes: Record<string, string>): string {
  const lines = [
    '# Phrase Flip puzzle review',
    '',
    `${puzzles.length} hand-made puzzles. Read each one as a player. The category is the only hint, every letter starts hidden, and a fair answer is one a family would already know.`,
    '',
    'Before and After answers share a middle word. The note after each one is the two phrases a solver is meant to see. It is not shown in the game.',
    '',
    'Song lyrics are not used. Movie titles are names of well-known films.',
    '',
  ];
  for (const category of PHRASE_CATEGORIES) {
    lines.push(`## ${CATEGORY_LABEL[category]}`, '');
    for (const puzzle of puzzles.filter((item) => item.category === category)) {
      const note = notes[puzzle.answer];
      lines.push(note ? `- ${puzzle.answer} (${note})` : `- ${puzzle.answer}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}
