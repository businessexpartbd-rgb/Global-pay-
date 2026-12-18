-- Bank receipts, fixed exchange quotes, confirmed credit and owner settlement.
CREATE TABLE IF NOT EXISTS gp_bank_rates(country TEXT PRIMARY KEY, currency TEXT NOT NULL, rate_paisa INTEGER NOT NULL CHECK(rate_paisa BETWEEN 1 AND 10000000), updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS gp_bank_receipts(
 id TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES gp_wallet_users(id), bank_id TEXT NOT NULL REFERENCES gp_wallet_international_banks(id),
 country TEXT NOT NULL, currency TEXT NOT NULL, amount_minor INTEGER NOT NULL CHECK(amount_minor BETWEEN 1 AND 1000000000),
 rate_paisa INTEGER NOT NULL CHECK(rate_paisa>0), bdt_paisa INTEGER NOT NULL CHECK(bdt_paisa>0),
 transfer_ref TEXT NOT NULL, created INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','settled')),
 reviewed INTEGER, reviewer TEXT, approval_ref TEXT, settlement_ref TEXT, settled INTEGER,
 UNIQUE(bank_id,transfer_ref)
);
CREATE INDEX IF NOT EXISTS gp_bank_receipts_user ON gp_bank_receipts(uid,created);
CREATE INDEX IF NOT EXISTS gp_bank_receipts_status ON gp_bank_receipts(status,created);
CREATE TABLE IF NOT EXISTS gp_bank_postings(
 receipt_id TEXT NOT NULL REFERENCES gp_bank_receipts(id), phase TEXT NOT NULL CHECK(phase IN ('credit','settlement')),
 debit TEXT NOT NULL, credit TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0), created INTEGER NOT NULL,
 PRIMARY KEY(receipt_id,phase), CHECK(debit<>credit)
);
CREATE UNIQUE INDEX IF NOT EXISTS gp_bank_approval_unique ON gp_bank_receipts(approval_ref) WHERE approval_ref IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS gp_bank_settlement_unique ON gp_bank_receipts(settlement_ref) WHERE settlement_ref IS NOT NULL;
DROP VIEW IF EXISTS gp_wallet_balances;
CREATE VIEW gp_wallet_balances AS SELECT account,SUM(delta) AS balance FROM (
 SELECT debit AS account,-amount AS delta FROM gp_wallet_journal
 UNION ALL SELECT credit AS account,amount AS delta FROM gp_wallet_journal
 UNION ALL SELECT debit AS account,-amount AS delta FROM gp_bank_postings
 UNION ALL SELECT credit AS account,amount AS delta FROM gp_bank_postings
) GROUP BY account;
CREATE TRIGGER IF NOT EXISTS gp_bank_posting_guard BEFORE INSERT ON gp_bank_postings BEGIN
 SELECT CASE WHEN NEW.debit NOT LIKE 'clearing:%' AND COALESCE((SELECT balance FROM gp_wallet_balances WHERE account=NEW.debit),0)<NEW.amount THEN RAISE(ABORT,'insufficient_balance') END;
END;
CREATE TRIGGER IF NOT EXISTS gp_bank_receipt_approve AFTER UPDATE OF status ON gp_bank_receipts WHEN OLD.status='pending' AND NEW.status='approved' BEGIN
 INSERT INTO gp_bank_postings(receipt_id,phase,debit,credit,amount,created) VALUES(NEW.id,'credit','clearing:bank:'||NEW.bank_id,'user:'||NEW.uid,NEW.bdt_paisa,NEW.reviewed);
END;
CREATE TRIGGER IF NOT EXISTS gp_bank_receipt_settle AFTER UPDATE OF status ON gp_bank_receipts WHEN OLD.status='approved' AND NEW.status='settled' BEGIN
 INSERT INTO gp_bank_postings(receipt_id,phase,debit,credit,amount,created) VALUES(NEW.id,'settlement','user:'||NEW.uid,'clearing:owner',NEW.bdt_paisa,NEW.settled);
END;
