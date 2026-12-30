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
  createdAt: number;
}

export interface MailboxEntry {
  id: string;
  restoreUrl: string;
  createdAt: number;
}

export interface PlusStore {
  getPurchaseBySession(sessionId: string): Promise<PurchaseRecord | null>;
  getPurchaseByPaymentIntent(paymentIntentId: string): Promise<PurchaseRecord | null>;
  getPaidPurchaseByEmailHash(emailHash: string): Promise<PurchaseRecord | null>;
  upsertPurchase(record: PurchaseRecord): Promise<void>;
  markRefunded(sessionId: string, refundedAt: number): Promise<void>;
  hasEvent(eventId: string): Promise<boolean>;
  recordEvent(eventId: string, processedAt: number): Promise<void>;
  saveCheckoutSession(session: CheckoutSessionRecord): Promise<void>;
  getCheckoutSession(sessionId: string): Promise<CheckoutSessionRecord | null>;
  updateCheckoutSession(sessionId: string, status: CheckoutSessionRecord['status']): Promise<void>;
  saveRestoreToken(tokenHash: string, emailHash: string, expiresAt: number): Promise<void>;
  consumeRestoreToken(tokenHash: string, now: number): Promise<string | null>;
  allowRateLimit(key: string, limit: number, windowMs: number, now: number): Promise<boolean>;
  saveMailboxEntry(entry: MailboxEntry): Promise<void>;
  listMailbox(): Promise<MailboxEntry[]>;
}

export class MemoryPlusStore implements PlusStore {
  purchases = new Map<string, PurchaseRecord>();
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

  async upsertPurchase(record: PurchaseRecord): Promise<void> {
    this.purchases.set(record.sessionId, { ...record });
  }

  async markRefunded(sessionId: string, refundedAt: number): Promise<void> {
    const current = this.purchases.get(sessionId);
    if (!current) return;
    this.purchases.set(sessionId, { ...current, status: 'refunded', refundedAt });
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

  async upsertPurchase(record: PurchaseRecord): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO purchases (
          session_id, payment_intent_id, email_hash, amount_cents, currency, status, purchased_at, refunded_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(session_id) DO UPDATE SET
          payment_intent_id = excluded.payment_intent_id,
          email_hash = excluded.email_hash,
          amount_cents = excluded.amount_cents,
          currency = excluded.currency,
          status = excluded.status,
          purchased_at = excluded.purchased_at,
          refunded_at = excluded.refunded_at`,
      )
      .bind(
        record.sessionId,
        record.paymentIntentId,
        record.emailHash,
        record.amountCents,
        record.currency,
        record.status,
        record.purchasedAt,
        record.refundedAt,
      )
      .run();
  }

  async markRefunded(sessionId: string, refundedAt: number): Promise<void> {
    await this.db
      .prepare("UPDATE purchases SET status = 'refunded', refunded_at = ? WHERE session_id = ?")
      .bind(refundedAt, sessionId)
      .run();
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
          session_id, success_url, cancel_url, amount_cents, currency, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        session.sessionId,
        session.successUrl,
        session.cancelUrl,
        session.amountCents,
        session.currency,
        session.status,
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
    const row = await this.db
      .prepare('SELECT email_hash, expires_at, used_at FROM restore_tokens WHERE token_hash = ?')
      .bind(tokenHash)
      .first<{ email_hash: string; expires_at: number; used_at: number | null }>();
    if (!row || row.used_at != null || Number(row.expires_at) < now) return null;
    await this.db.prepare('UPDATE restore_tokens SET used_at = ? WHERE token_hash = ?').bind(now, tokenHash).run();
    return row.email_hash;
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
