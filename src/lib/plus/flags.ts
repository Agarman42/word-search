const REVIEW_STORAGE_KEY = 'wordseek-plus-review';

export interface PlusFlagInput {
  envFlag?: string;
  search?: string;
  storedReview?: string | null;
}

/** Production stays off unless a review query, stored review bit, or env flag is set. */
export function resolvePlusCommerceEnabled(input: PlusFlagInput): boolean {
  if (input.envFlag === 'true' || input.envFlag === '1') return true;
  const params = new URLSearchParams(input.search ?? '');
  const query = params.get('plus');
  if (query === '1' || query === 'review' || query === 'true') return true;
  if (query === '0' || query === 'off') return false;
  return input.storedReview === '1';
}

function readStoredReview(): string | null {
  try {
    return sessionStorage.getItem(REVIEW_STORAGE_KEY);
  } catch {
    return null;
  }
}

function persistReviewFromQuery(search: string): void {
  try {
    const query = new URLSearchParams(search).get('plus');
    if (query === '1' || query === 'review' || query === 'true') {
      sessionStorage.setItem(REVIEW_STORAGE_KEY, '1');
    } else if (query === '0' || query === 'off') {
      sessionStorage.removeItem(REVIEW_STORAGE_KEY);
    }
  } catch {
    /* private mode */
  }
}

export function isPlusCommerceEnabled(): boolean {
  if (typeof window === 'undefined') {
    return resolvePlusCommerceEnabled({
      envFlag: import.meta.env.VITE_PLUS_ENABLED,
    });
  }
  persistReviewFromQuery(window.location.search);
  return resolvePlusCommerceEnabled({
    envFlag: import.meta.env.VITE_PLUS_ENABLED,
    search: window.location.search,
    storedReview: readStoredReview(),
  });
}

export function isPlusReviewQuery(search: string): boolean {
  const query = new URLSearchParams(search).get('plus');
  return query === '1' || query === 'review' || query === 'true';
}

/** plus=1, plus=review, or the in-tab review bit. An env flag alone is not review mode. */
export function reviewSessionFrom(input: PlusFlagInput): boolean {
  const query = new URLSearchParams(input.search ?? '').get('plus');
  if (query === '0' || query === 'off') return false;
  if (query === '1' || query === 'review' || query === 'true') return true;
  return input.storedReview === '1';
}

export function isCurrentReviewSession(): boolean {
  if (typeof window === 'undefined') return false;
  persistReviewFromQuery(window.location.search);
  return reviewSessionFrom({
    search: window.location.search,
    storedReview: readStoredReview(),
  });
}
