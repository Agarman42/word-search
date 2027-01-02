import { PLUS_OFFLINE_GRACE_MS } from './offerConfig';
import { hasActiveGrant, legacyGrant, type GameGrant, type GameId } from './plans';

export const ENTITLEMENT_STORAGE_KEY = 'wordseek-plus-entitlement-v1';

export type EntitlementSource = 'none' | 'test' | 'stripe' | 'server';

export interface PlusEntitlement {
  plus: boolean;
  /** Empty when locked. A missing list on an older Plus save is read as legacy access to every game. */
  grants: GameGrant[];
  source: EntitlementSource;
  purchasedAt: number | null;
  receiptId: string | null;
  /** Set after a trusted server check. Local test grants use the purchase time. */
  verifiedAt: number | null;
  /** Signed server token. Absent for local test grants. */
  token: string | null;
  /** Server token expiry. Local test grants leave this null. */
  expiresAt: number | null;
}

export const EMPTY_ENTITLEMENT: PlusEntitlement = {
  plus: false,
  grants: [],
  source: 'none',
  purchasedAt: null,
  receiptId: null,
  verifiedAt: null,
  token: null,
  expiresAt: null,
};

function isGrantGame(value: unknown): value is GameId | 'all' {
  return value === 'all' || value === 'word-search' || value === 'crossword' || value === 'phrase-flip';
}

export function parseGrants(value: unknown, plus: boolean): GameGrant[] {
  if (!Array.isArray(value)) return plus ? [legacyGrant()] : [];
  const grants: GameGrant[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Partial<GameGrant>;
    if (!isGrantGame(raw.game)) continue;
    grants.push({
      game: raw.game,
      periodEnd: typeof raw.periodEnd === 'number' ? raw.periodEnd : null,
      cancelAtPeriodEnd: raw.cancelAtPeriodEnd === true,
      legacy: raw.legacy === true,
    });
  }
  if (grants.length === 0 && plus) return [legacyGrant()];
  return grants;
}

function isSource(value: unknown): value is EntitlementSource {
  return value === 'none' || value === 'test' || value === 'stripe' || value === 'server';
}

export function parseEntitlement(raw: string | null): PlusEntitlement {
  if (!raw) return { ...EMPTY_ENTITLEMENT };
  try {
    const parsed = JSON.parse(raw) as Partial<PlusEntitlement>;
    if (!parsed || typeof parsed !== 'object') return { ...EMPTY_ENTITLEMENT };
    const storedPlus = parsed.plus === true;
    const token = typeof parsed.token === 'string' ? parsed.token : null;
    const source = isSource(parsed.source)
      ? parsed.source
      : storedPlus
        ? 'test'
        : token
          ? 'server'
          : 'none';
    const grants = parseGrants(parsed.grants, storedPlus);
    const plus = storedPlus && hasActiveGrant(grants, Date.now());
    return {
      plus,
      grants,
      source,
      purchasedAt: typeof parsed.purchasedAt === 'number' ? parsed.purchasedAt : null,
      receiptId: typeof parsed.receiptId === 'string' ? parsed.receiptId : null,
      verifiedAt: typeof parsed.verifiedAt === 'number' ? parsed.verifiedAt : null,
      token,
      expiresAt: typeof parsed.expiresAt === 'number' ? parsed.expiresAt : null,
    };
  } catch {
    return { ...EMPTY_ENTITLEMENT };
  }
}

export function loadEntitlement(): PlusEntitlement {
  try {
    return parseEntitlement(localStorage.getItem(ENTITLEMENT_STORAGE_KEY));
  } catch {
    return { ...EMPTY_ENTITLEMENT };
  }
}

export function applyOfflineGrace(entitlement: PlusEntitlement, now = Date.now()): PlusEntitlement {
  if (entitlement.source !== 'server' || !entitlement.token || entitlement.verifiedAt == null) {
    return entitlement;
  }
  if (now - entitlement.verifiedAt <= PLUS_OFFLINE_GRACE_MS) return entitlement;
  const locked = { ...entitlement, plus: false };
  saveEntitlement(locked);
  return locked;
}

export function loadEntitlementForRender(now = Date.now()): PlusEntitlement {
  return applyOfflineGrace(loadEntitlement(), now);
}

export function saveEntitlement(entitlement: PlusEntitlement): void {
  try {
    localStorage.setItem(ENTITLEMENT_STORAGE_KEY, JSON.stringify(entitlement));
  } catch {
    /* quota or private mode */
  }
}

export function grantPlusEntitlement(
  source: EntitlementSource,
  receiptId: string,
  purchasedAt = Date.now(),
  extras: {
    verifiedAt?: number | null;
    token?: string | null;
    expiresAt?: number | null;
    grants?: GameGrant[];
  } = {},
): PlusEntitlement {
  const grants = extras.grants ?? [legacyGrant()];
  const next: PlusEntitlement = {
    plus: hasActiveGrant(grants, purchasedAt),
    grants,
    source,
    purchasedAt,
    receiptId,
    verifiedAt: extras.verifiedAt ?? (source === 'test' ? purchasedAt : null),
    token: extras.token ?? null,
    expiresAt: extras.expiresAt ?? null,
  };
  saveEntitlement(next);
  return next;
}

export function grantServerEntitlement(input: {
  receiptId: string;
  purchasedAt: number;
  verifiedAt: number;
  token: string;
  expiresAt?: number | null;
  grants?: GameGrant[];
}): PlusEntitlement {
  return grantPlusEntitlement('server', input.receiptId, input.purchasedAt, {
    verifiedAt: input.verifiedAt,
    token: input.token,
    expiresAt: input.expiresAt ?? null,
    grants: input.grants,
  });
}

export function clearPlusEntitlement(): PlusEntitlement {
  saveEntitlement({ ...EMPTY_ENTITLEMENT });
  return { ...EMPTY_ENTITLEMENT };
}

/**
 * Server grants stay locked until a trusted check writes verifiedAt.
 * Local test grants skip that step.
 */
export function entitlementNeedsServerCheck(entitlement: PlusEntitlement): boolean {
  return entitlement.plus && entitlement.source !== 'test' && entitlement.verifiedAt == null;
}
