import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CATEGORIES } from './wordLists';
import { WORD_BANKS } from './wordBanks';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const bankPath = join(root, 'src/lib/wordBanks.ts');

function parseBanks(source: string): Record<string, string[]> {
  const banks: Record<string, string[]> = {};
  let cat: string | null = null;
  for (const line of source.split('\n')) {
    const start = line.match(/^  (\w+): \[/);
    if (start) {
      cat = start[1];
      banks[cat] = [];
      continue;
    }
    if (!cat) continue;
    for (const match of line.matchAll(/'([A-Z]+)'/g)) {
      banks[cat].push(match[1]);
    }
    if (line.includes('],')) cat = null;
  }
  return banks;
}

describe('word bank rebuild', () => {
  it('keeps every current category, including the four added after the original 12', () => {
    const before = readFileSync(bankPath, 'utf8');
    try {
      const result = spawnSync('node', ['scripts/build-word-banks.mjs'], {
        cwd: root,
        encoding: 'utf8',
      });
      expect(result.status).toBe(0);
      const after = parseBanks(readFileSync(bankPath, 'utf8'));
      const expected = CATEGORIES.map((c) => c.id).sort();
      expect(Object.keys(after).sort()).toEqual(expected);
      for (const id of ['mythology', 'history', 'travel', 'technology'] as const) {
        expect(after[id].length).toBeGreaterThan(50);
        expect(WORD_BANKS[id].length).toBeGreaterThan(50);
      }
    } finally {
      writeFileSync(bankPath, before);
    }
  });

  it('drops obvious misspellings and split fragments', () => {
    const all = Object.values(WORD_BANKS).flat();
    for (const bad of ['GHANDI', 'MARITIAN', 'AUTCLAVE', 'MAGNA', 'CARTA', 'FIELDSHOLL']) {
      expect(all).not.toContain(bad);
    }
    expect(WORD_BANKS.history).toContain('GANDHI');
    expect(WORD_BANKS.history).toContain('MAGNACARTA');
    expect(WORD_BANKS.history).toContain('BILLOFRIGHTS');
    expect(WORD_BANKS.science).toContain('AUTOCLAVE');
    expect(WORD_BANKS.space).toContain('MARTIAN');
    expect(WORD_BANKS.music).toContain('RIFF');
    expect(WORD_BANKS.music).not.toContain('RIFT');
    expect(WORD_BANKS.geography).toContain('CHICHENITZA');
  });

  it('does not reintroduce split phrases or odd filler after a rebuild', () => {
    const before = readFileSync(bankPath, 'utf8');
    try {
      const result = spawnSync('node', ['scripts/build-word-banks.mjs'], {
        cwd: root,
        encoding: 'utf8',
      });
      expect(result.status).toBe(0);
      const after = parseBanks(readFileSync(bankPath, 'utf8'));
      const all = Object.values(after).flat();
      for (const bad of ['ROTTEN', 'TOMATOES', 'BOARDING', 'BAGGAGE', 'CLAUS', 'NEONFISH', 'BIGHT']) {
        expect(all).not.toContain(bad);
      }
      expect(after.travel).not.toContain('PASS');
      expect(after.holiday).not.toContain('TABLE');
      expect(after.holiday).not.toContain('SETTING');
      expect(after.movies).not.toContain('SPOILER');
      expect(after.movies).not.toContain('ALERT');
      expect(after.movies).toContain('ROTTENTOMATOES');
      expect(after.travel).toContain('BOARDINGPASS');
      expect(after.travel).toContain('BAGGAGECLAIM');
      expect(after.holiday).toContain('SANTACLAUS');
      expect(after.holiday).toContain('TABLESETTING');
      expect(after.animals).toContain('NEONTETRA');
      expect(after.geography).toContain('CHICHENITZA');
      expect(after.geography).toContain('LIBERTYISLAND');
      expect(after.geography).toContain('TROPICCAPRICORN');
      expect(after.geography).toContain('SANTODOMINGO');
      expect(after.geography).not.toContain('LIBERTYSTATUE');
      expect(after.geography).not.toContain('DOMINICANREP');
      expect(after.technology).toContain('VIRTUALREALITY');
      expect(after.technology).not.toContain('AUGMENTED');
      expect(after.travel).toContain('HANGGLIDING');
      expect(after.travel).toContain('SKYDIVING');
      expect(after.travel).not.toContain('HANGGLIDE');
      expect(after.travel).not.toContain('SKYDIVE');
      expect(after.technology).toContain('SCHEMA');
      expect(after.technology).not.toContain('TABLE');
      expect(Object.keys(after).sort()).toEqual(CATEGORIES.map((c) => c.id).sort());
    } finally {
      writeFileSync(bankPath, before);
    }
  });
});
