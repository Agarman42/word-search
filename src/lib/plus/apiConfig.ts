export function plusApiUrl(): string | null {
  const value = import.meta.env.VITE_PLUS_API_URL;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().replace(/\/$/, '');
  return trimmed.length > 0 ? trimmed : null;
}

export function checkoutReturnUrls(origin = window.location.origin): {
  successUrl: string;
  cancelUrl: string;
} {
  return {
    successUrl: `${origin}/word-search/?plus=1&checkout=success`,
    cancelUrl: `${origin}/word-search/?plus=1&checkout=cancel`,
  };
}
