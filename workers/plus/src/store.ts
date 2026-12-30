export type PurchaseStatus = 'paid' | 'refunded';

export interface PurchaseRecord {
  sessionId: string;
  paymentIntentId: string | null;
  emailHash: string;
  amountCents: number;
  currency: string;
  status: PurchaseStatus;
  purchasedAt: number;
  refundedAt: number | null;
}

export interface CheckoutSessionRecord {
  sessionId: string;
  successUrl: string;
  cancelUrl: string;
  amountCents: number;
  currency: string;
  status: 'open' | 'paid' | 'canceled';
  confirmNonceHash: string;
  createdAt: number;
}

export interface MailboxEntry {
  id: string;
  restoreUrl: string;
  createdAt: number;
}

export interface SqlRunResult {
  changes: number;
}

export interface PlusStore {
  getPurchaseBySession(sessionId: string): Promise<PurchaseRecord | null>;
  getPurchaseByPaymentIntent(paymentIntentId: string): Promise<PurchaseRecord | null>;
  getPaidPurchaseByEmailHash(emailHash: string): Promise<PurchaseRecord | null>;
  grantPurchase(record: PurchaseRecord): Promise<PurchaseRecord>;
  markRefunded(sessionId: string, refundedAt: number): Promise<void>;
  savePendingRefund(paymentIntentId: string, refundedAt: number): Promise<void>;
  getPendingRefund(paymentIntentId: string): Promise<number | null>;
  hasEvent(eventId: string): Promise<boolean>;
  recordEvent(eventId: string, processedAt: number): Promise<void>;
  saveCheckoutSession(session: CheckoutSessionRecord): Promise<void>;
  getCheckoutSession(sessionId: string): Promise<CheckoutSessionRecord | null>;
  updateCheckoutSession(sessionId: string, status: CheckoutSessionRecord['status']): Promise<void>;
  saveRestoreToken(tokenHash: string, emailHash: string, expiresAt: number): Promise<void>;
  consumeRestoreToken(tokenHash: string, now: number): Promise<string | null>;
  deleteExpiredRestoreTokens(now: number): Promise<void>;
  countRestoreTokens(): Promise<number>;
  markRefundedByPaymentIntent(paymentIntentId: string, refundedAt: number): Promise<void>;
  allowRateLimit(key: string, limit: number, windowMs: number, now: number): Promise<boolean>;
  saveMailboxEntry(entry: MailboxEntry): Promise<void>;
  listMailbox(): Promise<MailboxEntry[]>;
}

function refundedCopy(record: PurchaseRecord, refundedAt: number): PurchaseRecord {
  return { ...record, status: 'refunded', refundedAt };
}

export class MemoryPlusStore implements PlusStore {
  purchases = new Map<string, PurchaseRecord>();
  pendingRefunds = new Map<string, number>();
  events = new Set<string>();
  sessions = new Map<string, CheckoutSessionRecord>();
  tokens = new Map<string, { emailHash: string; expiresAt: number; usedAt: number | null }>();
  limits = new Map<string, { count: number; windowStart: number }>();
  mailbox: MailboxEntry[] = [];

  async getPurchaseBySession(sessionId: string): Promise<PurchaseRecord | null> {
    return this.purchases.get(sessionId) ?? null;
  }

  async getPurchaseByPaymentIntent(paymentIntentId: string): Promise<PurchaseRecord | null> {
    for (const record of this.purchases.values()) {
      if (record.paymentIntentId === paymentIntentId) return record;
    }
    return null;
  }

  async getPaidPurchaseByEmailHash(emailHash: string): Promise<PurchaseRecord | null> {
    for (const record of this.purchases.values()) {
      if (record.emailHash === emailHash && record.status === 'paid') return record;
    }
    return null;
  }

  async grantPurchase(record: PurchaseRecord): Promise<PurchaseRecord> {
    const existing = this.purchases.get(record.sessionId);
    if (existing?.status === 'refunded') return existing;
    const pendingAt = record.paymentIntentId ? this.pendingRefunds.get(record.paymentIntentId) : undefined;
    const next =
      pendingAt != null ? refundedCopy(record, pendingAt) : { ...record, status: 'paid' as const, refundedAt: null };
    this.purchases.set(record.sessionId, next);
    return next;
  }

  async markRefunded(sessionId: string, refundedAt: number): Promise<void> {
    const current = this.purchases.get(sessionId);
    if (!current) return;
    this.purchases.set(sessionId, refundedCopy(current, current.refundedAt ?? refundedAt));
  }

  async savePendingRefund(paymentIntentId: string, refundedAt: number): Promise<void> {
    if (!this.pendingRefunds.has(paymentIntentId)) {
      this.pendingRefunds.set(paymentIntentId, refundedAt);
    }
  }

  async getPendingRefund(paymentIntentId: string): Promise<number | null> {
    return this.pendingRefunds.get(paymentIntentId) ?? null;
  }

  async hasEvent(eventId: string): Promise<boolean> {
    return this.events.has(eventId);
  }

  async recordEvent(eventId: string): Promise<void> {
    this.events.add(eventId);
  }

  async saveCheckoutSession(session: CheckoutSessionRecord): Promise<void> {
    this.sessions.set(session.sessionId, { ...session });
  }

  async getCheckoutSession(sessionId: string): Promise<CheckoutSessionRecord | null> {
    return this.sessions.get(sessionId) ?? null;
  }

  async updateCheckoutSession(sessionId: string, status: CheckoutSessionRecord['status']): Promise<void> {
    const current = this.sessions.get(sessionId);
    if (!current) return;
    this.sessions.set(sessionId, { ...current, status });
  }

  async saveRestoreToken(tokenHash: string, emailHash: string, expiresAt: number): Promise<void> {
    this.tokens.set(tokenHash, { emailHash, expiresAt, usedAt: null });
  }

  async consumeRestoreToken(tokenHash: string, now: number): Promise<string | null> {
    const current = this.tokens.get(tokenHash);
    if (!current || current.usedAt != null || current.expiresAt < now) return null;
    this.tokens.set(tokenHash, { ...current, usedAt: now });
    return current.emailHash;
  }

  async deleteExpiredRestoreTokens(now: number): Promise<void> {
    for (const [hash, token] of this.tokens) {
      if (token.expiresAt < now) this.tokens.delete(hash);
    }
  }

  async countRestoreTokens(): Promise<number> {
    return this.tokens.size;
  }

  async markRefundedByPaymentIntent(paymentIntentId: string, refundedAt: number): Promise<void> {
    for (const record of this.purchases.values()) {
      if (record.paymentIntentId === paymentIntentId) {
        this.purchases.set(record.sessionId, refundedCopy(record, record.refundedAt ?? refundedAt));
      }
    }
  }

  async allowRateLimit(key: string, limit: number, windowMs: number, now: number): Promise<boolean> {
    const current = this.limits.get(key);
    if (!current || now - current.windowStart >= windowMs) {
      this.limits.set(key, { count: 1, windowStart: now });
      return true;
    }
    if (current.count >= limit) return false;
    this.limits.set(key, { count: current.count + 1, windowStart: current.windowStart });
    return true;
  }

  async saveMailboxEntry(entry: MailboxEntry): Promise<void> {
    this.mailbox.push(entry);
  }

  async listMailbox(): Promise<MailboxEntry[]> {
    return [...this.mailbox];
  }
}

export interface SqlStatement {
  bind(...params: unknown[]): SqlStatement;
  first<T>(): Promise<T | null>;
  run(): Promise<unknown>;
  all<T>(): Promise<{ results: T[] }>;
}

export interface SqlDatabase {
  prepare(sql: string): SqlStatement;
  exec?(sql: string): Promise<unknown>;
}

function asPurchase(row: Record<string, unknown> | null): PurchaseRecord | null {
  if (!row) return null;
  return {
    sessionId: String(row.session_id),
    paymentIntentId: row.payment_intent_id == null ? null : String(row.payment_intent_id),
    emailHash: String(row.email_hash),
    amountCents: Number(row.amount_cents),
    currency: String(row.currency),
    status: row.status === 'refunded' ? 'refunded' : 'paid',
    purchasedAt: Number(row.purchased_at),
    refundedAt: row.refunded_at == null ? null : Number(row.refunded_at),
  };
}

function changesOf(result: unknown): number {
  if (!result || typeof result !== 'object') return 0;
  const row = result as { changes?: unknown; meta?: { changes?: unknown } };
  if (typeof row.changes === 'number') return row.changes;
  if (typeof row.meta?.changes === 'number') return row.meta.changes;
  return 0;
}

export class SqlPlusStore implements PlusStore {
  constructor(private readonly db: SqlDatabase) {}

  async getPurchaseBySession(sessionId: string): Promise<PurchaseRecord | null> {
    const row = await this.db.prepare('SELECT * FROM purchases WHERE session_id = ?').bind(sessionId).first<Record<string, unknown>>();
    return asPurchase(row);
  }

  async getPurchaseByPaymentIntent(paymentIntentId: string): Promise<PurchaseRecord | null> {
    const row = await this.db
      .prepare('SELECT * FROM purchases WHERE payment_intent_id = ?')
      .bind(paymentIntentId)
      .first<Record<string, unknown>>();
    return asPurchase(row);
  }

  async getPaidPurchaseByEmailHash(emailHash: string): Promise<PurchaseRecord | null> {
    const row = await this.db
      .prepare("SELECT * FROM purchases WHERE email_hash = ? AND status = 'paid' ORDER BY purchased_at DESC")
      .bind(emailHash)
      .first<Record<string, unknown>>();
    return asPurchase(row);
  }

  async grantPurchase(record: PurchaseRecord): Promise<PurchaseRecord> {
    const paymentIntentId = record.paymentIntentId ?? '';
    await this.db
      .prepare(
        `INSERT INTO purchases (
          session_id, payment_intent_id, email_hash, amount_cents, currency, status, purchased_at, refunded_at
        ) VALUES (
          ?, ?, ?, ?, ?,
          CASE WHEN EXISTS (SELECT 1 FROM pending_refunds WHERE payment_intent_id = ?) THEN 'refunded' ELSE 'paid' END,
          ?,
          (SELECT refunded_at FROM pending_refunds WHERE payment_intent_id = ?)
        )
        ON CONFLICT(session_id) DO UPDATE SET
          payment_intent_id = excluded.payment_intent_id,
          email_hash = excluded.email_hash,
          amount_cents = excluded.amount_cents,
          currency = excluded.currency,
          purchased_at = CASE WHEN purchases.status = 'refunded' THEN purchases.purchased_at ELSE excluded.purchased_at END,
          status = CASE
            WHEN purchases.status = 'refunded' THEN 'refunded'
            WHEN EXISTS (SELECT 1 FROM pending_refunds WHERE payment_intent_id = excluded.payment_intent_id) THEN 'refunded'
            ELSE 'paid'
          END,
          refunded_at = CASE
            WHEN purchases.status = 'refunded' THEN purchases.refunded_at
            WHEN EXISTS (SELECT 1 FROM pending_refunds WHERE payment_intent_id = excluded.payment_intent_id)
              THEN (SELECT refunded_at FROM pending_refunds WHERE payment_intent_id = excluded.payment_intent_id)
            ELSE NULL
          END`,
      )
      .bind(
        record.sessionId,
        record.paymentIntentId,
        record.emailHash,
        record.amountCents,
        record.currency,
        paymentIntentId,
        record.purchasedAt,
        paymentIntentId,
      )
      .run();
    return (await this.getPurchaseBySession(record.sessionId)) ?? record;
  }

  async markRefunded(sessionId: string, refundedAt: number): Promise<void> {
    await this.db
      .prepare("UPDATE purchases SET status = 'refunded', refunded_at = COALESCE(refunded_at, ?) WHERE session_id = ?")
      .bind(refundedAt, sessionId)
      .run();
  }

  async savePendingRefund(paymentIntentId: string, refundedAt: number): Promise<void> {
    await this.db
      .prepare('INSERT OR IGNORE INTO pending_refunds (payment_intent_id, refunded_at) VALUES (?, ?)')
      .bind(paymentIntentId, refundedAt)
      .run();
  }

  async getPendingRefund(paymentIntentId: string): Promise<number | null> {
    const row = await this.db
      .prepare('SELECT refunded_at FROM pending_refunds WHERE payment_intent_id = ?')
      .bind(paymentIntentId)
      .first<{ refunded_at: number }>();
    return row ? Number(row.refunded_at) : null;
  }

  async hasEvent(eventId: string): Promise<boolean> {
    const row = await this.db.prepare('SELECT event_id FROM webhook_events WHERE event_id = ?').bind(eventId).first();
    return row != null;
  }

  async recordEvent(eventId: string, processedAt: number): Promise<void> {
    await this.db
      .prepare('INSERT OR IGNORE INTO webhook_events (event_id, processed_at) VALUES (?, ?)')
      .bind(eventId, processedAt)
      .run();
  }

  async saveCheckoutSession(session: CheckoutSessionRecord): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO checkout_sessions (
          session_id, success_url, cancel_url, amount_cents, currency, status, confirm_nonce_hash, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        session.sessionId,
        session.successUrl,
        session.cancelUrl,
        session.amountCents,
        session.currency,
        session.status,
        session.confirmNonceHash,
        session.createdAt,
      )
      .run();
  }

  async getCheckoutSession(sessionId: string): Promise<CheckoutSessionRecord | null> {
    const row = await this.db
      .prepare('SELECT * FROM checkout_sessions WHERE session_id = ?')
      .bind(sessionId)
      .first<Record<string, unknown>>();
    if (!row) return null;
    return {
      sessionId: String(row.session_id),
      successUrl: String(row.success_url),
      cancelUrl: String(row.cancel_url),
      amountCents: Number(row.amount_cents),
      currency: String(row.currency),
      status: row.status === 'paid' || row.status === 'canceled' ? row.status : 'open',
      confirmNonceHash: String(row.confirm_nonce_hash ?? ''),
      createdAt: Number(row.created_at),
    };
  }

  async updateCheckoutSession(sessionId: string, status: CheckoutSessionRecord['status']): Promise<void> {
    await this.db.prepare('UPDATE checkout_sessions SET status = ? WHERE session_id = ?').bind(status, sessionId).run();
  }

  async saveRestoreToken(tokenHash: string, emailHash: string, expiresAt: number): Promise<void> {
    await this.db
      .prepare('INSERT INTO restore_tokens (token_hash, email_hash, expires_at, used_at) VALUES (?, ?, ?, NULL)')
      .bind(tokenHash, emailHash, expiresAt)
      .run();
  }

  async consumeRestoreToken(tokenHash: string, now: number): Promise<string | null> {
    const result = await this.db
      .prepare(
        'UPDATE restore_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at >= ?',
      )
      .bind(now, tokenHash, now)
      .run();
    if (changesOf(result) !== 1) return null;
    const row = await this.db
      .prepare('SELECT email_hash FROM restore_tokens WHERE token_hash = ?')
      .bind(tokenHash)
      .first<{ email_hash: string }>();
    return row?.email_hash ?? null;
  }

  async deleteExpiredRestoreTokens(now: number): Promise<void> {
    await this.db.prepare('DELETE FROM restore_tokens WHERE expires_at < ?').bind(now).run();
  }

  async countRestoreTokens(): Promise<number> {
    const row = await this.db.prepare('SELECT COUNT(*) AS count FROM restore_tokens').first<{ count: number }>();
    return Number(row?.count ?? 0);
  }

  async markRefundedByPaymentIntent(paymentIntentId: string, refundedAt: number): Promise<void> {
    await this.db
      .prepare(
        "UPDATE purchases SET status = 'refunded', refunded_at = COALESCE(refunded_at, ?) WHERE payment_intent_id = ?",
      )
      .bind(refundedAt, paymentIntentId)
      .run();
  }

  async allowRateLimit(key: string, limit: number, windowMs: number, now: number): Promise<boolean> {
    const row = await this.db
      .prepare('SELECT count, window_start FROM rate_limits WHERE key = ?')
      .bind(key)
      .first<{ count: number; window_start: number }>();
    if (!row || now - Number(row.window_start) >= windowMs) {
      await this.db
        .prepare(
          `INSERT INTO rate_limits (key, count, window_start) VALUES (?, 1, ?)
           ON CONFLICT(key) DO UPDATE SET count = 1, window_start = excluded.window_start`,
        )
        .bind(key, now)
        .run();
      return true;
    }
    if (Number(row.count) >= limit) return false;
    await this.db.prepare('UPDATE rate_limits SET count = count + 1 WHERE key = ?').bind(key).run();
    return true;
  }

  async saveMailboxEntry(entry: MailboxEntry): Promise<void> {
    await this.db
      .prepare('INSERT INTO local_mailbox (id, restore_url, created_at) VALUES (?, ?, ?)')
      .bind(entry.id, entry.restoreUrl, entry.createdAt)
      .run();
  }

  async listMailbox(): Promise<MailboxEntry[]> {
    const result = await this.db
      .prepare('SELECT id, restore_url, created_at FROM local_mailbox ORDER BY created_at ASC')
      .all<{ id: string; restore_url: string; created_at: number }>();
    return result.results.map((row) => ({
      id: row.id,
      restoreUrl: row.restore_url,
      createdAt: Number(row.created_at),
    }));
  }
}
