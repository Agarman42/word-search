import type { Screen } from '../types';
import { resolvePlusCommerceEnabled, type PlusFlagInput } from './plus/flags';

export function canShowReviewGames(input: PlusFlagInput = {}): boolean {
  return resolvePlusCommerceEnabled(input);
}

export interface ReviewBootIntent {
  legal: 'privacy' | 'terms' | null;
  openPlus: boolean;
  daily: boolean;
  packs: boolean;
  commerceEnabled: boolean;
}

/** Where a cold load would land if no later launch effect ran. */
export function selectInitialScreen(intent: ReviewBootIntent): Screen {
  if (intent.legal) return intent.legal;
  if (intent.openPlus && intent.commerceEnabled) return 'plus';
  if (intent.daily || intent.packs) return 'home';
  if (intent.commerceEnabled) return 'games';
  return 'home';
}

/**
 * Launch intents (daily, packs, plus, legal) are applied by the existing effect,
 * which also fills in category and return screens. Defer those to that effect.
 */
export function bootScreen(
  intent: Pick<ReviewBootIntent, 'legal' | 'openPlus' | 'daily' | 'packs'>,
  commerceEnabled: boolean,
): Screen {
  if (intent.legal || intent.openPlus || intent.daily || intent.packs) return 'home';
  return selectInitialScreen({
    legal: null,
    openPlus: false,
    daily: false,
    packs: false,
    commerceEnabled,
  });
}

export function coerceReviewScreen(screen: Screen, commerceEnabled: boolean): Screen {
  if (!commerceEnabled && (screen === 'games' || screen === 'phrase' || screen === 'crossword' || screen === 'manage')) return 'home';
  return screen;
}
