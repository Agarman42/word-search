import { BONUS_LEXICON, TARGET_LEXICON, WHEEL_DENY } from './lexicon';

export interface LexEntry {
  word: string;
  mask: number;
  len: number;
}

export interface ReadyWheel {
  core: string;
  mask: number;
  subs: string[];
}

export interface WheelLexicon {
  targets: Set<string>;
  dictionary: Set<string>;
  entries: LexEntry[];
  wheels: Record<5 | 6 | 7, ReadyWheel[]>;
}

let cached: WheelLexicon | null = null;

export function parseWheelWords(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[^A-Za-z]+/)) {
    const word = part.toUpperCase();
    if (word.length < 3 || word.length > 7) continue;
    if (WHEEL_DENY.has(word)) continue;
    let mask = 0;
    let unique = true;
    for (let i = 0; i < word.length; i++) {
      const bit = 1 << (word.charCodeAt(i) - 65);
      if (mask & bit) {
        unique = false;
        break;
      }
      mask |= bit;
    }
    if (!unique) continue;
    if (seen.has(word)) continue;
    seen.add(word);
    out.push(word);
  }
  return out;
}

function maskOf(word: string): number {
  let mask = 0;
  for (let i = 0; i < word.length; i++) mask |= 1 << (word.charCodeAt(i) - 65);
  return mask;
}

export function getWheelLexicon(): WheelLexicon {
  if (cached) return cached;
  const targetList = parseWheelWords(TARGET_LEXICON);
  const targetSet = new Set(targetList);
  const bonusList = parseWheelWords(BONUS_LEXICON).filter((word) => !targetSet.has(word));
  const dictionary = new Set<string>([...targetList, ...bonusList]);
  const entries: LexEntry[] = [];
  for (const word of dictionary) {
    entries.push({ word, mask: maskOf(word), len: word.length });
  }
  entries.sort((a, b) => a.word.localeCompare(b.word));

  const wheels: Record<5 | 6 | 7, ReadyWheel[]> = { 5: [], 6: [], 7: [] };
  const targetEntries = entries.filter((entry) => targetSet.has(entry.word));
  for (const length of [5, 6, 7] as const) {
    for (const core of targetEntries) {
      if (core.len !== length) continue;
      const subs: string[] = [];
      for (const entry of targetEntries) {
        if ((entry.mask & core.mask) === entry.mask) subs.push(entry.word);
      }
      if (subs.length >= 8) wheels[length].push({ core: core.word, mask: core.mask, subs });
    }
  }

  cached = { targets: targetSet, dictionary, entries, wheels };
  return cached;
}

export function isCuratedTarget(word: string): boolean {
  return getWheelLexicon().targets.has(word.toUpperCase());
}

export function isWheelDictionaryWord(word: string): boolean {
  return getWheelLexicon().dictionary.has(word.toUpperCase());
}
