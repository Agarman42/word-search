CREATE TABLE IF NOT EXISTS purchases (
  session_id TEXT PRIMARY KEY,
  payment_intent_id TEXT,
  email_hash TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL,
  purchased_at INTEGER NOT NULL,
  refunded_at INTEGER,
  plan TEXT NOT NULL DEFAULT 'legacy',
  kind TEXT NOT NULL DEFAULT 'legacy',
  subscription_id TEXT,
  customer_id TEXT,
  current_period_end INTEGER,
  cancel_at_period_end INTEGER NOT NULL DEFAULT 0,
  refundable_until INTEGER
);

CREATE INDEX IF NOT EXISTS idx_purchases_email ON purchases(email_hash);
CREATE INDEX IF NOT EXISTS idx_purchases_payment_intent ON purchases(payment_intent_id);
CREATE INDEX IF NOT EXISTS idx_purchases_subscription ON purchases(subscription_id);
CREATE INDEX IF NOT EXISTS idx_purchases_customer ON purchases(customer_id);

CREATE TABLE IF NOT EXISTS pending_refunds (
  payment_intent_id TEXT PRIMARY KEY,
  refunded_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS webhook_events (
  event_id TEXT PRIMARY KEY,
  processed_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS checkout_sessions (
  session_id TEXT PRIMARY KEY,
  success_url TEXT NOT NULL,
  cancel_url TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL,
  confirm_nonce_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  plan TEXT NOT NULL DEFAULT 'legacy'
);

CREATE TABLE IF NOT EXISTS restore_tokens (
  token_hash TEXT PRIMARY KEY,
  email_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_start INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS local_mailbox (
  id TEXT PRIMARY KEY,
  restore_url TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
