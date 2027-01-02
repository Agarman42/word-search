import { describe, expect, it } from 'vitest';
import miniRaw from './clues.tsv?raw';
import {
  CLUE_LINT_ALLOWLIST,
  type ClueLintAllowance,
  clueLintRules,
  lintClueBank,
} from './clueLint';
import { parseClueBank } from './lexicon';
import midiRaw from './midi-clues.tsv?raw';

describe('clue lint rules', () => {
  it('rejects single-word clues', () => {
    expect(clueLintRules('NONE', 'Zilch')).toContain('single-word clue');
    expect(clueLintRules('TINY', 'Ant-sized')).toContain('single-word clue');
    expect(clueLintRules('ACE', 'Perfect tennis serve')).not.toContain('single-word clue');
  });

  it('rejects dictionary ", as ..." tags and keeps a fill-in blank', () => {
    expect(clueLintRules('FLAT', 'Flat, as a noun')).toContain('dictionary ", as ..." pattern');
    expect(clueLintRules('FLAT', 'Flat, as an apartment')).toContain('dictionary ", as ..." pattern');
    expect(clueLintRules('GONE', 'Gone, as they say')).toContain('dictionary ", as ..." pattern');
    expect(clueLintRules('YET', 'Still on the way, as in "not ___"')).not.toContain('dictionary ", as ..." pattern');
    expect(clueLintRules('YET', 'Still on the way, as in "not ___"')).toEqual([]);
    expect(clueLintRules('CLAM', 'Happy as a ___')).toEqual([]);
    expect(clueLintRules('NEAT', 'Tidy as a pin')).toEqual([]);
  });

  it('rejects dictionary labels', () => {
    expect(clueLintRules('POP', 'Dad, informally')).toContain('dictionary label: informally');
    expect(clueLintRules('DOC', 'Physician, casually')).toContain('dictionary label: casually');
    expect(clueLintRules('ALE', 'Kind of beer poured in a pub')).toContain('dictionary label: Kind of');
    expect(clueLintRules('LAD', 'Boy, in Britain')).toContain('dictionary label: in Britain');
    expect(clueLintRules('WEE', 'Teeny, in Scotland')).toContain('dictionary label: in Scotland');
    expect(clueLintRules('VALE', 'Valley, in a poem')).toContain('dictionary label: in a poem');
    expect(clueLintRules('PIC', 'Casual snapshot')).toEqual([]);
  });

  it('rejects a whole-word answer and ignores unrelated substrings', () => {
    expect(clueLintRules('COW', 'A cow says moo')).toContain('answer appears in clue');
    expect(clueLintRules('POP', "Pop's day at the grill")).toContain('answer appears in clue');
    expect(clueLintRules('STONE', 'A milestone on the trail')).toEqual([]);
    expect(clueLintRules('AREA', 'Shaded areas on the map')).toEqual([]);
    expect(clueLintRules('DOC', 'The doctor says ahh')).toEqual([]);
    expect(clueLintRules('COLT', "Indianapolis's NFL team")).toEqual([]);
  });

  it('accepts playful clues that are not definitions', () => {
    expect(clueLintRules('BEE', 'Contest where the best speller takes the trophy')).toEqual([]);
    expect(clueLintRules('PIG', 'Wilbur, in the barn classic')).toEqual([]);
    expect(clueLintRules('CROW', 'Black bird that caws from the wire')).toEqual([]);
    expect(clueLintRules('HART', 'White ___ of an old fairy tale')).toEqual([]);
  });

  it('accepts a named allowlist entry only for that bank and clue', () => {
    const allow: ClueLintAllowance[] = [
      {
        bank: 'mini',
        answer: 'NONE',
        clue: 'Zilch',
        reason: 'Fixture: a one-word joke kept on purpose.',
      },
    ];
    expect(lintClueBank('mini', { NONE: 'Zilch' }, allow)).toEqual([]);
    expect(lintClueBank('mini', { NONE: 'Zilch' }, [])).toEqual([
      { bank: 'mini', answer: 'NONE', clue: 'Zilch', rule: 'single-word clue' },
    ]);
    expect(lintClueBank('midi', { NONE: 'Zilch' }, allow)).toHaveLength(1);
    const blankReason: ClueLintAllowance[] = [{ bank: 'mini', answer: 'NONE', clue: 'Zilch', reason: '   ' }];
    expect(lintClueBank('mini', { NONE: 'Zilch' }, blankReason)).toHaveLength(1);
  });
});

describe('shipped crossword clue banks', () => {
  const mini = parseClueBank(miniRaw);
  const midi = parseClueBank(midiRaw);

  it('checks clues.tsv and midi-clues.tsv', () => {
    expect(Object.keys(mini).length).toBeGreaterThan(800);
    expect(Object.keys(midi).length).toBeGreaterThan(300);
    expect(lintClueBank('mini', mini)).toEqual([]);
    expect(lintClueBank('midi', midi)).toEqual([]);
  });

  it('names every allowlisted clue and keeps that exact text in its bank', () => {
    const banks = { mini, midi };
    for (const entry of CLUE_LINT_ALLOWLIST) {
      expect(entry.answer.trim().length).toBeGreaterThan(0);
      expect(entry.reason.trim().length).toBeGreaterThan(0);
      expect(banks[entry.bank][entry.answer.toUpperCase()]).toBe(entry.clue);
      expect(clueLintRules(entry.answer, entry.clue).length).toBeGreaterThan(0);
    }
  });
});
