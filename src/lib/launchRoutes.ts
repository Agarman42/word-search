export const GAME_BASE_PATH = '/word-search/';
export const LANDING_PATH = '/word-search/landing/';

export function withBase(path: string, base = GAME_BASE_PATH): string {
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const trimmed = path.replace(/^\//, '');
  return `${normalizedBase}${trimmed}`;
}

export function gameHomeHref(search = ''): string {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  params.delete('daily');
  params.delete('legal');
  params.delete('open');
  params.delete('packs');
  const query = params.toString();
  return query ? `${GAME_BASE_PATH}?${query}` : GAME_BASE_PATH;
}

export function browsePacksHref(search = ''): string {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  params.set('packs', '1');
  params.delete('daily');
  params.delete('legal');
  params.delete('open');
  return `${GAME_BASE_PATH}?${params.toString()}`;
}

export function playDailyHref(search = ''): string {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  params.set('daily', '1');
  params.delete('legal');
  params.delete('packs');
  params.delete('open');
  return `${GAME_BASE_PATH}?${params.toString()}`;
}

export function withPlusReview(search = '', commerceEnabled = false): string {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  if (commerceEnabled && params.get('plus') !== '0' && params.get('plus') !== 'off') {
    params.set('plus', '1');
  }
  const query = params.toString();
  return query ? `?${query}` : '';
}

export function landingHref(search = ''): string {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  params.delete('daily');
  params.delete('legal');
  const query = params.toString();
  return query ? `${LANDING_PATH}?${query}` : LANDING_PATH;
}

export function landingLegalHref(kind: 'privacy' | 'terms', search = ''): string {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  params.set('legal', kind);
  params.delete('daily');
  return `${LANDING_PATH}?${params.toString()}`;
}

export function plusScreenHref(search = ''): string {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  params.set('plus', '1');
  params.set('open', 'plus');
  params.delete('daily');
  params.delete('legal');
  return `${GAME_BASE_PATH}?${params.toString()}`;
}

export function readLaunchIntent(search: string): {
  daily: boolean;
  legal: 'privacy' | 'terms' | null;
  openPlus: boolean;
  packs: boolean;
} {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const legal = params.get('legal');
  return {
    daily: params.get('daily') === '1',
    legal: legal === 'privacy' || legal === 'terms' ? legal : null,
    openPlus: params.get('open') === 'plus',
    packs: params.get('packs') === '1',
  };
}

export function stripLaunchParams(search: string): string {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  params.delete('daily');
  params.delete('legal');
  params.delete('open');
  params.delete('packs');
  const query = params.toString();
  return query ? `?${query}` : '';
}

export function isLandingPath(pathname: string): boolean {
  return pathname === '/word-search/landing' || pathname.startsWith('/word-search/landing/');
}
