import { ALL_ACCESS_PRICE_CENTS, PLUS_PRICE_CENTS } from './offerConfig';

export const GAME_IDS = ['word-search', 'crossword', 'phrase-flip'] as const;
export type GameId = (typeof GAME_IDS)[number];

export const PLAN_IDS = ['word-search', 'crossword', 'phrase-flip', 'all-access'] as const;
export type PlanId = (typeof PLAN_IDS)[number];
export type StoredPlan = PlanId | 'legacy';

export const YEAR_MS = 365 * 24 * 60 * 60 * 1000;
export const ALL_ACCESS_SAVE_LABEL = 'Save $4.98';

export interface GameGrant {
  game: GameId | 'all';
  periodEnd: number | null;
  cancelAtPeriodEnd: boolean;
  legacy: boolean;
}

export function isPlanId(value: unknown): value is PlanId {
  return value === 'word-search' || value === 'crossword' || value === 'phrase-flip' || value === 'all-access';
}

export function isGameId(value: unknown): value is GameId {
  return value === 'word-search' || value === 'crossword' || value === 'phrase-flip';
}

export function isStoredPlan(value: unknown): value is StoredPlan {
  return value === 'legacy' || isPlanId(value);
}

export function planAmountCents(plan: PlanId): number {
  return plan === 'all-access' ? ALL_ACCESS_PRICE_CENTS : PLUS_PRICE_CENTS;
}

export function planLabel(plan: PlanId): string {
  if (plan === 'word-search') return 'Word Search';
  if (plan === 'crossword') return 'Crossword';
  if (plan === 'phrase-flip') return 'Phrase Flip';
  return 'All Access';
}

export function legacyGrant(): GameGrant {
  return { game: 'all', periodEnd: null, cancelAtPeriodEnd: false, legacy: true };
}

export function grantIsActive(grant: GameGrant, now: number): boolean {
  return grant.periodEnd == null || now < grant.periodEnd;
}

/** All Access and legacy Plus cover every game, including games added later. */
export function coversGame(grants: GameGrant[], game: string, now: number): boolean {
  return grants.some((grant) => grantIsActive(grant, now) && (grant.game === 'all' || grant.game === game));
}

export function hasActiveGrant(grants: GameGrant[], now: number): boolean {
  return grants.some((grant) => grantIsActive(grant, now));
}
