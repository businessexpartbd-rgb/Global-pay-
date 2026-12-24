-- Auto-Recharge requests (PIN/Biometric verified intent -> 10s countdown -> pending_approval -> Admin atomic ledger deduction).
-- Provider delivery hook is disabled by default; balance is deducted ONLY on Admin approval.
-- statement
CREATE TABLE IF NOT EXISTS gp_auto_recharge_requests (
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES gp_wallet_users(id),
 operator TEXT NOT NULL CHECK(operator IN ('gp','robi','airtel','banglalink','teletalk')),
 phone TEXT NOT NULL,
 amount_paisa INTEGER NOT NULL CHECK(amount_paisa BETWEEN 1000 AND 1000000),
 auth_mode TEXT NOT NULL CHECK(auth_mode IN ('pin','biometric')),
 intent_hash TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'prepared' CHECK(status IN ('prepared','pending_approval','approved','rejected','cancelled')),
 idempotency_key TEXT UNIQUE,
 approved_source TEXT NOT NULL DEFAULT '' CHECK(approved_source IN ('','main_balance','manual_credit')),
 approved_amount_paisa INTEGER NOT NULL DEFAULT 0 CHECK(approved_amount_paisa >= 0),
 admin_note TEXT NOT NULL DEFAULT '',
 admin_actor TEXT NOT NULL DEFAULT '',
 provider_ref TEXT,
 created_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 submitted_at INTEGER,
 decided_at INTEGER
);
-- statement
CREATE INDEX IF NOT EXISTS gp_auto_recharge_user_idx ON gp_auto_recharge_requests(user_id, created_at DESC);
-- statement
CREATE INDEX IF NOT EXISTS gp_auto_recharge_status_idx ON gp_auto_recharge_requests(status, submitted_at DESC, created_at DESC);
-- statement
CREATE TABLE IF NOT EXISTS gp_auto_recharge_postings (
 request_id TEXT PRIMARY KEY REFERENCES gp_auto_recharge_requests(id),
 source_bucket TEXT NOT NULL CHECK(source_bucket IN ('main_balance','manual_credit')),
 debit TEXT NOT NULL,
 credit TEXT NOT NULL,
 amount INTEGER NOT NULL CHECK(amount > 0),
 created INTEGER NOT NULL,
 CHECK(debit <> credit)
);
-- statement
DROP VIEW IF EXISTS gp_wallet_balances;
-- statement
CREATE VIEW gp_wallet_balances AS SELECT account,SUM(delta) AS balance FROM (
 SELECT account,delta FROM (
  SELECT debit AS account,-amount AS delta FROM gp_wallet_journal
  UNION ALL SELECT credit AS account,amount AS delta FROM gp_wallet_journal
  UNION ALL SELECT debit AS account,-amount AS delta FROM gp_bank_postings
  UNION ALL SELECT credit AS account,amount AS delta FROM gp_bank_postings
 )
 UNION ALL
 SELECT account,delta FROM (
  SELECT debit AS account,-amount AS delta FROM gp_manual_postings
  UNION ALL SELECT credit AS account,amount AS delta FROM gp_manual_postings
  UNION ALL SELECT debit AS account,-amount AS delta FROM gp_bill_postings
  UNION ALL SELECT credit AS account,amount AS delta FROM gp_bill_postings
 )
 UNION ALL
 SELECT account,delta FROM (
  SELECT debit AS account,-amount AS delta FROM gp_auto_recharge_postings
  UNION ALL SELECT credit AS account,amount AS delta FROM gp_auto_recharge_postings
 )
) GROUP BY account;
-- statement
CREATE TRIGGER IF NOT EXISTS gp_auto_recharge_guard BEFORE INSERT ON gp_auto_recharge_postings BEGIN
 SELECT CASE WHEN NEW.debit NOT LIKE 'clearing:%' AND
 coalesce((SELECT balance FROM gp_wallet_balances WHERE account=NEW.debit),0) < NEW.amount
 THEN RAISE(ABORT,'insufficient_balance') END;
END;
-- statement
CREATE TRIGGER IF NOT EXISTS gp_admin_notif_on_auto_recharge_submit AFTER UPDATE OF status ON gp_auto_recharge_requests
WHEN NEW.status='pending_approval' AND OLD.status='prepared'
BEGIN
 INSERT INTO gp_admin_notifications(created, kind, title, detail, amount, actor)
 VALUES(coalesce(NEW.submitted_at, NEW.created_at), 'other', 'অটো রিচার্জ অনুরোধ', upper(NEW.operator)||' · '||NEW.phone||' · '||NEW.auth_mode, NEW.amount_paisa, NEW.user_id);
END;

-- Allow biometric unlock/tx/tx_verified challenges alongside register/login
DROP TABLE IF EXISTS gp_wallet_passkey_challenges;
CREATE TABLE gp_wallet_passkey_challenges (
  hash TEXT PRIMARY KEY,
  challenge TEXT NOT NULL,
  origin TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK(purpose IN ('register','login','unlock','tx','tx_verified')),
  uid TEXT,
  session_hash TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX gp_wallet_passkey_challenges_exp ON gp_wallet_passkey_challenges(expires);
