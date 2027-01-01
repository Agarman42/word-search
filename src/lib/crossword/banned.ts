/** Crosswordese and other fill that does not belong in a family mini. */
export const BANNED_WORDS = [
  'ESNE', 'ALEE', 'ETUI', 'ANOA', 'ERNE', 'OLEO', 'SMEE', 'ESSE', 'NENE', 'STOA',
  'AIT', 'EFT', 'OCA', 'UTE', 'SERA', 'EPEE', 'ADIT', 'AMAH', 'ANIL', 'APER',
  'AAL', 'ALA', 'NTH', 'ETH', 'ESS', 'ERS', 'EDH', 'AINE', 'OKE',
  'SHIT', 'FUCK', 'DAMN', 'HELL', 'PORN', 'SLUT', 'PISS', 'CRAP', 'DICK', 'COCK',
] as const;

/** Answers that are abbreviations and need an explicit clue signal. */
export const ABBREVIATION_ANSWERS = [
  'ATM', 'GPS', 'CIA', 'FBI', 'NBA', 'NFL', 'MLB', 'CEO', 'ETA', 'UFO', 'DNA', 'RNA',
  'RSVP', 'ASAP', 'DIY', 'FAQ', 'PDF', 'USB', 'VIP', 'OK', 'PM', 'AM', 'TV', 'PC',
] as const;

const BANNED = new Set<string>(BANNED_WORDS);
const ABBR = new Set<string>(ABBREVIATION_ANSWERS);

export function isBannedWord(word: string): boolean {
  return BANNED.has(word.toUpperCase());
}

export function isAbbreviationAnswer(word: string): boolean {
  return ABBR.has(word.toUpperCase());
}

export function clueSignalsAbbreviation(clue: string): boolean {
  return /\b(abbr\.?|abbreviation|for short|briefly|in brief|letters)\b/i.test(clue);
}
