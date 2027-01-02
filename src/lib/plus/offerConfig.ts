/** Seller display name. AWG Rentals, LLC was confirmed Active in Indiana on December 31, 2026. Keep the legal suffix out of this constant. */
export const SELLER_NAME = 'AWG Rentals';

export const SUPPORT_EMAIL = 'agarman.938@mail.grokbot.com';

export const PLUS_PRICE_AMOUNT = 4.99;
export const ALL_ACCESS_PRICE_AMOUNT = 9.99;
export const PLUS_CURRENCY = 'USD';
export const PLUS_PRICE_CENTS = Math.round(PLUS_PRICE_AMOUNT * 100);
export const ALL_ACCESS_PRICE_CENTS = Math.round(ALL_ACCESS_PRICE_AMOUNT * 100);
export const PLUS_REFUND_DAYS = 14;
export const PLUS_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
export const PLUS_TOKEN_REFRESH_MAX_MS = 30 * 24 * 60 * 60 * 1000;
export const PLUS_OFFLINE_GRACE_MS = 7 * 24 * 60 * 60 * 1000;
export const PLUS_CHECKOUT_PENDING_TTL_MS = 2 * 60 * 60 * 1000;
export const PLUS_PRODUCT_METADATA = 'wordseek_plus';
export const PLUS_RESTORE_MIN_RESPONSE_MS = 200;

export function formatPlusPrice(): string {
  return `$${PLUS_PRICE_AMOUNT.toFixed(2)}`;
}

export function formatAllAccessPrice(): string {
  return `$${ALL_ACCESS_PRICE_AMOUNT.toFixed(2)}`;
}

export function plusPriceLine(): string {
  return `One game ${formatPlusPrice()} per year, or All Access ${formatAllAccessPrice()} per year.`;
}

export function plusRefundLine(): string {
  return `Full refund within ${PLUS_REFUND_DAYS} days of purchase, on request to support.`;
}

export function plusRenewalLine(): string {
  return 'Renews yearly until you cancel. Canceling keeps access until the paid period ends.';
}

export function plusCheckoutLabel(isTest: boolean): string {
  return isTest
    ? `Unlock Plus for ${formatPlusPrice()} per year (test, no charge)`
    : `Unlock Plus for ${formatPlusPrice()} per year`;
}

export function supportMailtoHref(): string {
  return `mailto:${SUPPORT_EMAIL}`;
}

export function shouldShowPlusPrice(commerceEnabled: boolean): boolean {
  return commerceEnabled;
}
