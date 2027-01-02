export type ClueBankName = 'mini' | 'midi';

/** A lively clue that may break a mechanical rule on purpose. */
export type ClueLintAllowance = {
  bank: ClueBankName;
  answer: string;
  clue: string;
  reason: string;
};

/**
 * Named exceptions. Each entry is one exact clue plus why the wordplay earns a pass.
 * The fill-in pattern `, as in "not ___"` is allowed in the checker itself, not here.
 */
export const CLUE_LINT_ALLOWLIST: ClueLintAllowance[] = [];

export type ClueLintProblem = {
  bank: ClueBankName;
  answer: string;
  clue: string;
  rule: string;
};

const DICTIONARY_LABELS: { name: string; pattern: RegExp }[] = [
  { name: 'informally', pattern: /\binformally\b/i },
  { name: 'casually', pattern: /\bcasually\b/i },
  { name: 'Kind of', pattern: /\bkind of\b/i },
  { name: 'in Britain', pattern: /\bin Britain\b/i },
  { name: 'in Scotland', pattern: /\bin Scotland\b/i },
  { name: 'in a poem', pattern: /\bin a poem\b/i },
];

export function isSingleWordClue(clue: string): boolean {
  return clue.trim().split(/\s+/).filter(Boolean).length < 2;
}

/** `, as a`, `, as an`, and other dictionary `, as ...` tags. A quoted blank after `, as in` stays. */
export function hasDictionaryAsPattern(clue: string): boolean {
  const fillIn = /,\s*as in\s+["“'][^"”']*___[^"”']*["”']/gi;
  const withoutFillIn = clue.replace(fillIn, '');
  return /,\s*as\b/i.test(withoutFillIn);
}

/** Whole word only, so "milestone" does not contain STONE and "doctor" does not contain DOC. */
export function answerAppearsInClue(answer: string, clue: string): boolean {
  const escaped = answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![A-Za-z])${escaped}(?![A-Za-z])`, 'i').test(clue);
}

export function clueLintRules(answer: string, clue: string): string[] {
  const rules: string[] = [];
  if (isSingleWordClue(clue)) rules.push('single-word clue');
  if (hasDictionaryAsPattern(clue)) rules.push('dictionary ", as ..." pattern');
  for (const label of DICTIONARY_LABELS) {
    if (label.pattern.test(clue)) rules.push(`dictionary label: ${label.name}`);
  }
  if (answerAppearsInClue(answer, clue)) rules.push('answer appears in clue');
  return rules;
}

export function lintClueBank(
  bank: ClueBankName,
  clues: Record<string, string>,
  allowlist: ClueLintAllowance[] = CLUE_LINT_ALLOWLIST,
): ClueLintProblem[] {
  const problems: ClueLintProblem[] = [];
  for (const [answer, clue] of Object.entries(clues)) {
    const allowed = allowlist.some(
      (entry) =>
        entry.bank === bank &&
        entry.answer.toUpperCase() === answer.toUpperCase() &&
        entry.clue === clue &&
        entry.reason.trim().length > 0,
    );
    if (allowed) continue;
    for (const rule of clueLintRules(answer, clue)) {
      problems.push({ bank, answer, clue, rule });
    }
  }
  return problems;
}
