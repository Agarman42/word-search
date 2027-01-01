import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { layoutPhrase } from './layout';
import {
  beginSolve,
  blankSession,
  callLetter,
  remainingLetters,
  submitSolve,
  typeSolveLetter,
} from './play';
import { PHRASE_NOTES, PUZZLES } from './puzzles';
import { phraseReviewMarkdown } from './reviewDoc';
import { puzzleForDate, trioForDate } from './select';
import { lettersUsed, potentialScore } from './score';
import { validatePuzzleBank } from './validate';

function solveNow(answer: string, session = blankSession('x')) {
  let next = beginSolve(session);
  for (const letter of remainingLetters(answer, next)) {
    next = typeSolveLetter(next, answer, letter);
  }
  return submitSolve(next, answer);
}

describe('phrase board play', () => {
  it('flips a free consonant and ignores a second call', () => {
    const first = callLetter(blankSession('x'), 'SPILL THE BEANS', 'l');
    expect(first.kind).toBe('hit');
    expect(first.count).toBe(2);
    expect(first.session.called.L).toBe('hit');
    expect(first.session.score).toBe(970);
    expect(callLetter(first.session, 'SPILL THE BEANS', 'L').kind).toBe('ignore');
  });

  it('spends a vowel coin and blocks the budget', () => {
    let session = blankSession('x');
    for (const vowel of ['A', 'E', 'I']) {
      const result = callLetter(session, 'ONCE UPON A TIME', vowel);
      expect(result.kind).toBe('hit');
      expect(result.vowel).toBe(true);
      session = result.session;
    }
    expect(session.vowelsBought).toBe(3);
    expect(session.score).toBe(1000 - 240);
    expect(callLetter(session, 'ONCE UPON A TIME', 'O').kind).toBe('broke');
  });

  it('charges a coin and a strike when a vowel misses', () => {
    const result = callLetter(blankSession('x'), 'TOY STORY', 'A');
    expect(result.kind).toBe('miss');
    expect(result.session.vowelsBought).toBe(1);
    expect(result.session.strikes).toBe(1);
    expect(lettersUsed(result.session)).toBe(0);
    expect(result.session.score).toBe(1000 - 80 - 100);
  });

  it('fails on the fifth miss and scores zero', () => {
    let session = blankSession('x');
    for (const letter of ['Z', 'Q', 'X', 'J']) {
      session = callLetter(session, 'TOY STORY', letter).session;
      expect(session.status).toBe('playing');
    }
    const last = callLetter(session, 'TOY STORY', 'V');
    expect(last.kind).toBe('failed');
    expect(last.session.status).toBe('failed');
    expect(last.session.score).toBe(0);
  });

  it('scores a clean solve above a solve that spent letters', () => {
    const early = solveNow('PIECE OF CAKE');
    expect(early.kind).toBe('solved');
    expect(early.session.score).toBe(1000);
    let spent = blankSession('x');
    for (const letter of ['P', 'C', 'F', 'K', 'A', 'E', 'I']) {
      spent = callLetter(spent, 'PIECE OF CAKE', letter).session;
    }
    const late = solveNow('PIECE OF CAKE', spent);
    expect(late.kind).toBe('solved');
    expect(late.session.score).toBeLessThan(early.session.score);
    expect(potentialScore(spent)).toBe(late.session.score);
  });

  it('costs a strike for a wrong solve and keeps the revealed tiles', () => {
    const opened = callLetter(blankSession('x'), 'TOY STORY', 'T').session;
    let solving = beginSolve(opened);
    for (const letter of remainingLetters('TOY STORY', solving)) {
      solving = typeSolveLetter(solving, 'TOY STORY', 'Z');
      void letter;
    }
    const wrong = submitSolve(solving, 'TOY STORY');
    expect(wrong.kind).toBe('wrong');
    expect(wrong.session.strikes).toBe(1);
    expect(wrong.session.called.T).toBe('hit');
    expect(wrong.session.solving).toBe(false);
  });

  it('wraps on word boundaries and centers a short phrase', () => {
    const board = layoutPhrase('KEEP CALM AND CARRY ON');
    expect(board).not.toBeNull();
    const letters = board!.rows.map((row) => row.filter((cell) => cell.type === 'letter').map((cell) => cell.letter).join(''));
    expect(letters.filter(Boolean)).toEqual(['KEEPCALMAND', 'CARRYON']);
    const cake = layoutPhrase('PIECE OF CAKE');
    expect(cake!.rows[0].every((cell) => cell.type === 'blank')).toBe(true);
    expect(cake!.rows[3].every((cell) => cell.type === 'blank')).toBe(true);
    expect(layoutPhrase('SUPERCALIFRAGILISTICEXPIALIDOCIOUS THING')).toBeNull();
  });

  it('picks the same daily for a date and a trio that is not that daily', () => {
    expect(puzzleForDate('2027-01-01').id).toBe(puzzleForDate('2027-01-01').id);
    const daily = puzzleForDate('2027-01-01');
    const trio = trioForDate('2027-01-01');
    expect(trio).toHaveLength(3);
    expect(trio.map((puzzle) => puzzle.id)).not.toContain(daily.id);
    expect(new Set(trio.map((puzzle) => puzzle.id)).size).toBe(3);
  });
});

describe('phrase board puzzles', () => {
  it('accepts the hand-made bank', () => {
    expect(validatePuzzleBank(PUZZLES)).toEqual([]);
    expect(PUZZLES.length).toBe(225);
  });

  it('lists every puzzle in the review doc', () => {
    const doc = readFileSync(new URL('../../../docs/phrase-board-review.md', import.meta.url), 'utf8');
    expect(doc).toBe(phraseReviewMarkdown(PUZZLES, PHRASE_NOTES));
  });
});
