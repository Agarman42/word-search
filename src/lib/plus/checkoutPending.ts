import { PLUS_CHECKOUT_PENDING_TTL_MS } from './offerConfig';

export const CHECKOUT_PENDING_KEY = 'wordseek-plus-checkout-pending-v1';

export interface PendingCheckout {
  sessionId: string;
  nonce: string;
  expiresAt: number;
}

type PendingMap = Record<string, PendingCheckout>;

function readMap(): PendingMap {
  try {
    const raw = sessionStorage.getItem(CHECKOUT_PENDING_KEY) ?? localStorage.getItem(CHECKOUT_PENDING_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    if ('sessionId' in parsed && 'nonce' in parsed) {
      const legacy = parsed as Partial<PendingCheckout>;
      if (typeof legacy.sessionId === 'string' && typeof legacy.nonce === 'string') {
        return {
          [legacy.sessionId]: {
            sessionId: legacy.sessionId,
            nonce: legacy.nonce,
            expiresAt: typeof legacy.expiresAt === 'number' ? legacy.expiresAt : Date.now() + PLUS_CHECKOUT_PENDING_TTL_MS,
          },
        };
      }
    }
    const next: PendingMap = {};
    for (const [sessionId, value] of Object.entries(parsed as Record<string, Partial<PendingCheckout>>)) {
      if (typeof value?.nonce === 'string' && typeof value.expiresAt === 'number') {
        next[sessionId] = { sessionId, nonce: value.nonce, expiresAt: value.expiresAt };
      }
    }
    return next;
  } catch {
    return {};
  }
}

function writeMap(map: PendingMap): boolean {
  const payload = JSON.stringify(map);
  try {
    sessionStorage.setItem(CHECKOUT_PENDING_KEY, payload);
  } catch {
    /* private mode */
  }
  try {
    localStorage.setItem(CHECKOUT_PENDING_KEY, payload);
    return localStorage.getItem(CHECKOUT_PENDING_KEY) === payload;
  } catch {
    return false;
  }
}

function prune(map: PendingMap, now = Date.now()): PendingMap {
  const next: PendingMap = {};
  for (const [sessionId, value] of Object.entries(map)) {
    if (value.expiresAt >= now) next[sessionId] = value;
  }
  return next;
}

export function savePendingCheckout(pending: { sessionId: string; nonce: string }, now = Date.now()): boolean {
  const map = prune(readMap(), now);
  map[pending.sessionId] = {
    sessionId: pending.sessionId,
    nonce: pending.nonce,
    expiresAt: now + PLUS_CHECKOUT_PENDING_TTL_MS,
  };
  return writeMap(map);
}

export function loadPendingCheckout(sessionId: string, now = Date.now()): PendingCheckout | null {
  const map = prune(readMap(), now);
  writeMap(map);
  return map[sessionId] ?? null;
}

export function clearPendingCheckout(sessionId?: string): void {
  if (!sessionId) {
    try {
      sessionStorage.removeItem(CHECKOUT_PENDING_KEY);
    } catch {
      /* private mode */
    }
    try {
      localStorage.removeItem(CHECKOUT_PENDING_KEY);
    } catch {
      /* private mode */
    }
    return;
  }
  const map = prune(readMap());
  delete map[sessionId];
  writeMap(map);
}
