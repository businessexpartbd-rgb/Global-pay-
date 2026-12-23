-- Layer 2 SMS TrxID Auto-Verification + non-blocking 3-strike warning counter.
CREATE TABLE IF NOT EXISTS gp_sms_transactions (
 id TEXT PRIMARY KEY,
 provider TEXT NOT NULL CHECK(provider IN ('bkash','nagad','rocket','upay')),
 trx TEXT NOT NULL,
 amount INTEGER NOT NULL,
 sender TEXT NOT NULL DEFAULT '',
 receiver TEXT NOT NULL DEFAULT '',
 fee INTEGER NOT NULL DEFAULT 0,
 balance INTEGER NOT NULL DEFAULT 0,
 sms_time TEXT NOT NULL DEFAULT '',
 raw_text TEXT NOT NULL DEFAULT '',
 sender_id TEXT NOT NULL DEFAULT '',
 is_test INTEGER NOT NULL DEFAULT 0,
 received_at INTEGER NOT NULL,
 used_order_type TEXT,
 used_order_id TEXT,
 used_at INTEGER,
 UNIQUE(provider, trx)
);
-- statement
CREATE INDEX IF NOT EXISTS gp_sms_tx_lookup ON gp_sms_transactions(provider, trx, is_test, used_order_id);
-- statement
CREATE INDEX IF NOT EXISTS gp_sms_tx_recent ON gp_sms_transactions(received_at DESC);
-- statement
CREATE TABLE IF NOT EXISTS gp_sms_settings (
 id INTEGER PRIMARY KEY CHECK(id = 1),
 enforce_mode TEXT NOT NULL DEFAULT 'off' CHECK(enforce_mode IN ('off','strict')),
 secret_hash TEXT NOT NULL DEFAULT '',
 secret_hint TEXT NOT NULL DEFAULT '',
 updated_at INTEGER NOT NULL DEFAULT 0
);
-- statement
INSERT OR IGNORE INTO gp_sms_settings(id, enforce_mode, secret_hash, secret_hint, updated_at) VALUES (1, 'off', '', '', 0);
-- statement
CREATE TABLE IF NOT EXISTS gp_trx_fail_counts (
 uid TEXT NOT NULL,
 pack TEXT NOT NULL,
 fail_count INTEGER NOT NULL DEFAULT 0,
 last_failed_at INTEGER NOT NULL DEFAULT 0,
 last_notified_at INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(uid, pack)
);
-- statement
ALTER TABLE gp_mobile_pack_orders ADD COLUMN sms_verified INTEGER NOT NULL DEFAULT 0;
-- statement
ALTER TABLE gp_mobile_pack_orders ADD COLUMN sms_tx_id TEXT;
