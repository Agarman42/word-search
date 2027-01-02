-- One-time columns for yearly plans. Fresh installs already have these in schema.sql.
-- Run once on an existing D1 database. A second run fails on duplicate columns, which means it already applied.
-- Do not deploy from this repo. This file is the operator note for a later test-mode update.

ALTER TABLE purchases ADD COLUMN plan TEXT NOT NULL DEFAULT 'legacy';
ALTER TABLE purchases ADD COLUMN kind TEXT NOT NULL DEFAULT 'legacy';
ALTER TABLE purchases ADD COLUMN subscription_id TEXT;
ALTER TABLE purchases ADD COLUMN customer_id TEXT;
ALTER TABLE purchases ADD COLUMN current_period_end INTEGER;
ALTER TABLE purchases ADD COLUMN cancel_at_period_end INTEGER NOT NULL DEFAULT 0;
ALTER TABLE purchases ADD COLUMN refundable_until INTEGER;
ALTER TABLE checkout_sessions ADD COLUMN plan TEXT NOT NULL DEFAULT 'legacy';
CREATE INDEX IF NOT EXISTS idx_purchases_subscription ON purchases(subscription_id);
CREATE INDEX IF NOT EXISTS idx_purchases_customer ON purchases(customer_id);
