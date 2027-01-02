import { layoutPhrase } from './layout';
import { CATEGORY_LABEL, PHRASE_CATEGORIES, type PhraseCategory, type PhrasePuzzle } from './model';

const BANNED_WORDS = new Set([
  'SHIT', 'FUCK', 'DAMN', 'HELL', 'PORN', 'SLUT', 'PISS', 'CRAP', 'ASS', 'DICK', 'COCK',
  'SEXY', 'SEX', 'DRUGS', 'MURDER',
]);

const BANNED_PHRASES = new Set([
  'WHEEL OF FORTUNE',
  'LET IT GO',
  'SHAKE IT OFF',
  'HAPPY BIRTHDAY TO YOU',
]);

const ANSWER_RE = /^[A-Z]+(?:'[A-Z]+)*(?:-[A-Z]+)*(?: [A-Z]+(?:'[A-Z]+)*(?:-[A-Z]+)*)+$/;

function bare(word: string): string {
  return word.replace(/[^A-Z]/g, '');
}

export function validatePuzzle(puzzle: PhrasePuzzle): string[] {
  const errors: string[] = [];
  const { id, category, answer } = puzzle;
  if (!PHRASE_CATEGORIES.includes(category)) errors.push(`${id}: missing category`);
  if (!ANSWER_RE.test(answer)) errors.push(`${id}: characters or shape`);
  if (BANNED_PHRASES.has(answer)) errors.push(`${id}: banned phrase`);
  const words = answer.split(' ');
  if (words.length < 2 || words.length > 5) errors.push(`${id}: word count ${words.length}`);
  if (category === 'mash-up' && words.length < 3) errors.push(`${id}: mash-up needs three words`);
  for (const word of words) {
    const token = bare(word);
    if (BANNED_WORDS.has(token)) errors.push(`${id}: banned word ${token}`);
  }
  if (category === 'alliteration') {
    const first = words[0]?.[0];
    if (!first || words.some((word) => word[0] !== first)) errors.push(`${id}: alliteration`);
  }
  if (!layoutPhrase(answer)) errors.push(`${id}: board fit`);
  if (!CATEGORY_LABEL[category as PhraseCategory]) errors.push(`${id}: category label`);
  return errors;
}

export function validatePuzzleBank(
  puzzles: PhrasePuzzle[],
  options: { minTotal?: number; minEach?: number } = {},
): string[] {
  const minTotal = options.minTotal ?? 200;
  const minEach = options.minEach ?? 20;
  const errors: string[] = [];
  if (puzzles.length < minTotal) errors.push(`expected at least ${minTotal} puzzles, saw ${puzzles.length}`);
  const answers = new Set<string>();
  const ids = new Set<string>();
  const counts = new Map<PhraseCategory, number>();
  for (const puzzle of puzzles) {
    errors.push(...validatePuzzle(puzzle));
    if (answers.has(puzzle.answer)) errors.push(`${puzzle.id}: duplicate answer`);
    answers.add(puzzle.answer);
    if (ids.has(puzzle.id)) errors.push(`${puzzle.id}: duplicate id`);
    ids.add(puzzle.id);
    counts.set(puzzle.category, (counts.get(puzzle.category) ?? 0) + 1);
  }
  for (const category of PHRASE_CATEGORIES) {
    const count = counts.get(category) ?? 0;
    if (count < minEach) errors.push(`${category}: only ${count}`);
  }
  return errors;
}
