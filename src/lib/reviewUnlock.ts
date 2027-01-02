export const REVIEW_UNLOCK_KEY = 'wordseek-review-unlock';

export function readReviewUnlock(): boolean {
  try {
    return globalThis.localStorage?.getItem(REVIEW_UNLOCK_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeReviewUnlock(on: boolean): void {
  try {
    if (on) globalThis.localStorage?.setItem(REVIEW_UNLOCK_KEY, '1');
    else globalThis.localStorage?.removeItem(REVIEW_UNLOCK_KEY);
  } catch {
    /* storage unavailable */
  }
}

/** Writes the local flag only while review mode is on. Never touches entitlements. */
export function applyReviewUnlock(reviewMode: boolean, on: boolean): boolean {
  if (!reviewMode) return readReviewUnlock();
  writeReviewUnlock(on);
  return readReviewUnlock();
}

export function grantsReviewPlus(reviewMode: boolean, storedUnlock: boolean): boolean {
  return reviewMode && storedUnlock;
}

export function effectiveHasPlus(input: {
  commerceEnabled: boolean;
  entitlementPlus: boolean;
  reviewMode: boolean;
  storedUnlock: boolean;
}): boolean {
  const real = input.commerceEnabled && input.entitlementPlus;
  return real || grantsReviewPlus(input.reviewMode, input.storedUnlock);
}
