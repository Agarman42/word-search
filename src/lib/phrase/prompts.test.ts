import { describe, expect, it } from 'vitest';
import { blankSession, callLetter, submitSolve, beginSolve, typeSolveLetter, remainingLetters } from './play';
import {
  NEARLY_FULL,
  OUT_OF_COINS,
  WRONG_SOLVE_CONTINUE,
  callPrompt,
  solvePrompt,
  strikesLeftLabel,
  vowelCoinsLabel,
} from './prompts';

describe('phrase counters and prompts', () => {
  it('labels remaining strikes and vowel coins with singular and plural', () => {
    expect(strikesLeftLabel(5)).toBe('5 strikes left');
    expect(strikesLeftLabel(1)).toBe('1 strike left');
    expect(strikesLeftLabel(0)).toBe('0 strikes left');
    expect(vowelCoinsLabel(3)).toBe('3 vowel coins left');
    expect(vowelCoinsLabel(2)).toBe('2 vowel coins left');
    expect(vowelCoinsLabel(1)).toBe('1 vowel coin left');
    expect(vowelCoinsLabel(0)).toBe('0 vowel coins left');
  });

  it('explains an empty coin purse and a vowel tap with none left', () => {
    let session = blankSession('x');
    let last = callLetter(session, 'TOY STORY', 'A');
    session = last.session;
    last = callLetter(session, 'TOY STORY', 'E');
    session = last.session;
    last = callLetter(session, 'TOY STORY', 'I');
    expect(last.session.vowelsBought).toBe(3);
    expect(last.session.status).toBe('playing');
    expect(callPrompt(last, 'TOY STORY')).toBe(OUT_OF_COINS);
    const broke = callLetter(last.session, 'TOY STORY', 'U');
    expect(broke.kind).toBe('broke');
    expect(callPrompt(broke, 'TOY STORY')).toBe(OUT_OF_COINS);
  });

  it('keeps going after a wrong solve and ends on the fifth strike', () => {
    let session = beginSolve(blankSession('x'));
    const answer = 'TOY STORY';
    const room = remainingLetters(answer, session).length;
    for (let i = 0; i < room; i += 1) session = typeSolveLetter(session, answer, 'Q');
    const wrong = submitSolve(session, answer);
    expect(wrong.kind).toBe('wrong');
    expect(solvePrompt(wrong.kind)).toBe(WRONG_SOLVE_CONTINUE);
    expect(wrong.session.status).toBe('playing');

    let failing = blankSession('x');
    failing = { ...failing, strikes: 4 };
    let guess = beginSolve(failing);
    const needed = remainingLetters(answer, guess).length;
    for (let i = 0; i < needed; i += 1) guess = typeSolveLetter(guess, answer, 'Q');
    const ended = submitSolve(guess, answer);
    expect(ended.kind).toBe('failed');
    expect(solvePrompt(ended.kind)).toBe('Out of strikes.');
    expect(solvePrompt(ended.kind)).not.toContain('Keep going');
  });

  it('nudges toward Solve when the board is nearly full', () => {
    let session = blankSession('x');
    const answer = 'BLACK CAT';
    let result = callLetter(session, answer, 'B');
    for (const letter of ['L', 'C', 'K']) {
      session = result.session;
      result = callLetter(session, answer, letter);
    }
    session = result.session;
    result = callLetter(session, answer, 'T');
    expect(result.kind).toBe('hit');
    expect(result.session.status).toBe('playing');
    expect(remainingLetters(answer, result.session).length).toBeLessThanOrEqual(3);
    expect(callPrompt(result, answer)).toBe(NEARLY_FULL);
  });
});
