import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { addDaysToDateString } from '../rng';
import {
  DIFFICULTY_IDS,
  FREE_REVEAL_COUNT,
  difficultyBands,
  difficultyForDate,
  freeRevealLetters,
  resumeDifficulty,
  phraseWeight,
} from './difficulty';
import { layoutPhrase } from './layout';
import {
  SCORE_BASE,
  SCORE_CLEAN_BONUS,
  SCORE_CONSONANT,
  SCORE_STRIKE,
  SCORE_VOWEL,
  SCORE_VOWEL_BONUS,
} from './model';
import {
  beginSolve,
  blankSession,
  callLetter,
  remainingLetters,
  revealedLetters,
  submitSolve,
  typeSolveLetter,
} from './play';
import { PHRASE_NOTES, PUZZLES, TRIO_PUZZLES } from './puzzles';
import { phraseReviewMarkdown } from './reviewDoc';
import { canPlayPhraseDate } from './rules';
import { puzzleForDate, trioForDate } from './select';
import { lettersCalled, lettersUsed, lossHeadline, potentialScore, revealPercent, solveNowLabel } from './score';
import { validatePuzzleBank } from './validate';

const FRESH = SCORE_BASE + SCORE_CLEAN_BONUS + SCORE_VOWEL_BONUS;

function answerCount(answer: string): number {
  return answer.replace(/[^A-Z]/g, '').length;
}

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
    expect(first.session.score).toBe(FRESH - SCORE_CONSONANT);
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
    expect(session.score).toBe(SCORE_BASE - 3 * SCORE_VOWEL + SCORE_CLEAN_BONUS);
    expect(callLetter(session, 'ONCE UPON A TIME', 'O').kind).toBe('broke');
  });

  it('charges a coin and a strike when a vowel misses', () => {
    const result = callLetter(blankSession('x'), 'TOY STORY', 'A');
    expect(result.kind).toBe('miss');
    expect(result.session.vowelsBought).toBe(1);
    expect(result.session.strikes).toBe(1);
    expect(lettersUsed(result.session)).toBe(0);
    expect(result.session.score).toBe(SCORE_BASE - SCORE_VOWEL - SCORE_STRIKE);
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

  it('counts typed solve letters without changing the score', () => {
    const early = solveNow('LEANING TOWER OF PISA');
    expect(lettersUsed(early.session)).toBe(0);
    expect(lettersCalled('LEANING TOWER OF PISA', early.session)).toBe(answerCount('LEANING TOWER OF PISA'));
    expect(early.session.score).toBe(FRESH);
    const called = callLetter(blankSession('x', ['E']), 'LEANING TOWER OF PISA', 'L').session;
    const solved = solveNow('LEANING TOWER OF PISA', called);
    expect(lettersCalled('LEANING TOWER OF PISA', solved.session)).toBe(1 + answerCount('LEANING TOWER OF PISA') - 2 - 1);
    expect(revealPercent('LEANING TOWER OF PISA', called)).toBe(Math.round((3 / answerCount('LEANING TOWER OF PISA')) * 100));
  });

  it('tiers a loss by how much of the answer is open', () => {
    expect(lossHeadline(71)).toBe('So close');
    expect(lossHeadline(70)).toBe('Keep at it');
    expect(lossHeadline(40)).toBe('Keep at it');
    expect(lossHeadline(39)).toBe('Not this time');
    expect(lossHeadline(0)).toBe('Not this time');
  });

  it('scores a clean solve above a solve that spent letters', () => {
    const early = solveNow('PIECE OF CAKE');
    expect(early.kind).toBe('solved');
    expect(early.session.score).toBe(FRESH);
    let spent = blankSession('x');
    for (const letter of ['P', 'C', 'F', 'K', 'A', 'E', 'I']) {
      spent = callLetter(spent, 'PIECE OF CAKE', letter).session;
    }
    const late = solveNow('PIECE OF CAKE', spent);
    expect(late.kind).toBe('solved');
    expect(late.session.score).toBeLessThan(early.session.score);
    expect(potentialScore(spent)).toBe(late.session.score);
    expect(solveNowLabel(60)).toBe('Solve now: +60');
    expect(solveNowLabel(potentialScore(blankSession('x')))).toMatch(/^Solve now: \+\d+$/);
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
    expect(cake!.rows[1][0]).toEqual({ type: 'letter', letter: 'P' });
    expect(cake!.rows[1].length).toBeLessThan(14);
    expect(layoutPhrase('SUPERCALIFRAGILISTICEXPIALIDOCIOUS THING')).toBeNull();
  });

  it('ignores a free letter and keeps the opening score', () => {
    const session = blankSession('x', ['T']);
    expect(session.score).toBe(FRESH);
    expect(revealedLetters(session).has('T')).toBe(true);
    expect(callLetter(session, 'TOY STORY', 'T').kind).toBe('ignore');
  });

  it('picks the same daily for a date and a trio from a separate pool', () => {
    expect(puzzleForDate('2027-01-01').id).toBe(puzzleForDate('2027-01-01').id);
    const dailyIds = new Set(PUZZLES.map((puzzle) => puzzle.id));
    const dailyAnswers = new Set(PUZZLES.map((puzzle) => puzzle.answer));
    expect(TRIO_PUZZLES.every((puzzle) => !dailyIds.has(puzzle.id) && !dailyAnswers.has(puzzle.answer))).toBe(true);
    const trio = trioForDate('2027-01-01');
    expect(trio).toHaveLength(3);
    expect(new Set(trio.map((puzzle) => puzzle.id)).size).toBe(3);
    expect(trio.every((puzzle) => !dailyIds.has(puzzle.id))).toBe(true);
    for (let step = 0; step < 14; step += 1) {
      const date = addDaysToDateString('2027-01-01', step);
      expect(dailyIds.has(puzzleForDate(date).id)).toBe(true);
      expect(trioForDate(date).every((puzzle) => !dailyIds.has(puzzle.id))).toBe(true);
    }
  });

  it('gives consecutive days separate Trio puzzles', () => {
    const sets = Array.from({ length: 24 }, (_, step) => trioForDate(addDaysToDateString('2027-01-01', step)));
    const ids = sets.map((trio) => trio.map((puzzle) => puzzle.id));
    for (const trio of ids) {
      expect(trio).toHaveLength(3);
      expect(new Set(trio).size).toBe(3);
    }
    for (let step = 0; step < ids.length - 1; step += 1) {
      expect(ids[step].some((id) => ids[step + 1].includes(id))).toBe(false);
    }
    expect(new Set(ids.flat()).size).toBe(72);
    const wrapped = trioForDate(addDaysToDateString('2027-01-01', 24)).map((puzzle) => puzzle.id);
    expect(wrapped).toEqual(ids[0]);
    expect(wrapped.some((id) => ids[23].includes(id))).toBe(false);
  });

  it('ramps difficulty from Monday to Sunday and keeps free letters from solving', () => {
    const week = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];
    expect(week.map((date) => difficultyForDate(date))).toEqual([...DIFFICULTY_IDS]);
    const bands = difficultyBands(PUZZLES);
    expect(bands[0].some((puzzle) => puzzle.id === puzzleForDate('2026-12-28').id)).toBe(true);
    expect(bands[6].some((puzzle) => puzzle.id === puzzleForDate('2027-01-03').id)).toBe(true);
    for (let index = 0; index < 6; index += 1) {
      const prev = phraseWeight(bands[index][bands[index].length - 1].answer);
      const next = phraseWeight(bands[index + 1][0].answer);
      expect(prev).toBeLessThanOrEqual(next);
    }
    for (const date of week) {
      const puzzle = puzzleForDate(date);
      const free = freeRevealLetters(puzzle.answer, FREE_REVEAL_COUNT[difficultyForDate(date)]);
      const unique = new Set(puzzle.answer.replace(/[^A-Z]/g, ''));
      expect(unique.size - free.length).toBeGreaterThanOrEqual(2);
      expect(free.every((letter) => !'AEIOU'.includes(letter))).toBe(true);
    }
    expect(freeRevealLetters(puzzleForDate('2027-01-03').answer, FREE_REVEAL_COUNT.expert)).toEqual([]);
    expect(resumeDifficulty('trio', '2027-01-03', undefined, false)).toBe('expert');
    expect(resumeDifficulty('trio', '2027-01-03', undefined, true)).toBe('moderate');
    expect(resumeDifficulty('trio', '2027-01-03', 'easy', true)).toBe('easy');
    expect(canPlayPhraseDate(addDaysToDateString('2027-01-01', 1), '2027-01-01', true, true, PUZZLES.length)).toBe(false);
  });
});

describe('phrase board puzzles', () => {
  it('accepts the hand-made bank', () => {
    expect(validatePuzzleBank(PUZZLES)).toEqual([]);
    expect(PUZZLES.length).toBe(225);
    expect(validatePuzzleBank(TRIO_PUZZLES, { minTotal: 60, minEach: 8 })).toEqual([]);
    expect(TRIO_PUZZLES.length).toBeGreaterThanOrEqual(72);
    expect(PUZZLES.length + TRIO_PUZZLES.length).toBeGreaterThanOrEqual(225);
  });

  it('lists every puzzle in the review doc', () => {
    const doc = readFileSync(new URL('../../../docs/phrase-board-review.md', import.meta.url), 'utf8');
    expect(doc).toBe(phraseReviewMarkdown(PUZZLES, TRIO_PUZZLES, PHRASE_NOTES));
  });
});
