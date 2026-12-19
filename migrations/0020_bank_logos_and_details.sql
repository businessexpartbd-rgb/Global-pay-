-- Expand bank directory to support Bangladesh (BD/BDT) + 6 international countries,
-- Savings/Current account type, Routing Number, optional SWIFT, and auto/custom bank logos.
-- statement
CREATE TABLE _tmp_int_banks AS SELECT * FROM gp_wallet_international_banks;
-- statement
CREATE TABLE _tmp_bank_receipts AS SELECT * FROM gp_bank_receipts;
-- statement
CREATE TABLE _tmp_bank_postings AS SELECT * FROM gp_bank_postings;
-- statement
DROP TRIGGER IF EXISTS gp_bank_posting_guard;
-- statement
DROP TRIGGER IF EXISTS gp_bank_receipt_approve;
-- statement
DROP TRIGGER IF EXISTS gp_bank_receipt_settle;
-- statement
DROP VIEW IF EXISTS gp_wallet_balances;
-- statement
DROP TABLE gp_bank_postings;
-- statement
DROP TABLE gp_bank_receipts;
-- statement
DROP TABLE gp_wallet_international_banks;
-- statement
CREATE TABLE gp_wallet_international_banks (
 id TEXT PRIMARY KEY,
 country TEXT NOT NULL CHECK(country IN ('BD','MY','SA','AE','OM','QA','KW')),
 bank_name TEXT NOT NULL CHECK(length(bank_name) BETWEEN 2 AND 100),
 account_type TEXT NOT NULL DEFAULT 'savings' CHECK(account_type IN ('savings','current')),
 beneficiary TEXT NOT NULL CHECK(length(beneficiary) BETWEEN 2 AND 150),
 account_number TEXT NOT NULL CHECK(length(account_number) BETWEEN 4 AND 80),
 routing_number TEXT NOT NULL DEFAULT '',
 iban TEXT NOT NULL DEFAULT '',
 swift TEXT NOT NULL DEFAULT '' CHECK(swift='' OR length(swift) IN (8,11)),
 branch TEXT NOT NULL DEFAULT '',
 instructions TEXT NOT NULL DEFAULT '',
 logo_url TEXT NOT NULL DEFAULT '',
 logo_key TEXT NOT NULL DEFAULT '',
 logo_data TEXT NOT NULL DEFAULT '' CHECK(length(logo_data)<=180000),
 currency TEXT NOT NULL CHECK(currency IN ('BDT','MYR','SAR','AED','OMR','QAR','KWD')),
 enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
 updated INTEGER NOT NULL
);
-- statement
CREATE INDEX gp_wallet_int_banks_country ON gp_wallet_international_banks(country,enabled);
-- statement
CREATE TABLE gp_bank_receipts(
 id TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES gp_wallet_users(id), bank_id TEXT NOT NULL REFERENCES gp_wallet_international_banks(id),
 country TEXT NOT NULL, currency TEXT NOT NULL, amount_minor INTEGER NOT NULL CHECK(amount_minor BETWEEN 1 AND 1000000000),
 rate_paisa INTEGER NOT NULL CHECK(rate_paisa>0), bdt_paisa INTEGER NOT NULL CHECK(bdt_paisa>0),
 transfer_ref TEXT NOT NULL, created INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','settled')),
 reviewed INTEGER, reviewer TEXT, approval_ref TEXT, settlement_ref TEXT, settled INTEGER,
 UNIQUE(bank_id,transfer_ref)
);
-- statement
CREATE INDEX gp_bank_receipts_user ON gp_bank_receipts(uid,created);
-- statement
CREATE INDEX gp_bank_receipts_status ON gp_bank_receipts(status,created);
-- statement
CREATE UNIQUE INDEX gp_bank_approval_unique ON gp_bank_receipts(approval_ref) WHERE approval_ref IS NOT NULL;
-- statement
CREATE UNIQUE INDEX gp_bank_settlement_unique ON gp_bank_receipts(settlement_ref) WHERE settlement_ref IS NOT NULL;
-- statement
CREATE TABLE gp_bank_postings(
 receipt_id TEXT NOT NULL REFERENCES gp_bank_receipts(id), phase TEXT NOT NULL CHECK(phase IN ('credit','settlement')),
 debit TEXT NOT NULL, credit TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0), created INTEGER NOT NULL,
 PRIMARY KEY(receipt_id,phase), CHECK(debit<>credit)
);
-- statement
INSERT INTO gp_wallet_international_banks(id,country,bank_name,account_type,beneficiary,account_number,routing_number,iban,swift,branch,instructions,logo_url,logo_key,logo_data,currency,enabled,updated)
SELECT id,country,bank_name,'savings',beneficiary,account_number,'',iban,swift,branch,instructions,logo_url,'','',currency,enabled,updated FROM _tmp_int_banks;
-- statement
INSERT INTO gp_bank_receipts SELECT * FROM _tmp_bank_receipts;
-- statement
INSERT INTO gp_bank_postings SELECT * FROM _tmp_bank_postings;
-- statement
DROP TABLE _tmp_bank_postings;
-- statement
DROP TABLE _tmp_bank_receipts;
-- statement
DROP TABLE _tmp_int_banks;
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
) GROUP BY account;
-- statement
CREATE TRIGGER gp_bank_posting_guard BEFORE INSERT ON gp_bank_postings BEGIN
 SELECT CASE WHEN NEW.debit NOT LIKE 'clearing:%' AND COALESCE((SELECT balance FROM gp_wallet_balances WHERE account=NEW.debit),0)<NEW.amount THEN RAISE(ABORT,'insufficient_balance') END;
END;
-- statement
CREATE TRIGGER gp_bank_receipt_approve AFTER UPDATE OF status ON gp_bank_receipts WHEN OLD.status='pending' AND NEW.status='approved' BEGIN
 INSERT INTO gp_bank_postings(receipt_id,phase,debit,credit,amount,created) VALUES(NEW.id,'credit','clearing:bank:'||NEW.bank_id,'user:'||NEW.uid,NEW.bdt_paisa,NEW.reviewed);
END;
-- statement
CREATE TRIGGER gp_bank_receipt_settle AFTER UPDATE OF status ON gp_bank_receipts WHEN OLD.status='approved' AND NEW.status='settled' BEGIN
 INSERT INTO gp_bank_postings(receipt_id,phase,debit,credit,amount,created) VALUES(NEW.id,'settlement','clearing:bank:'||NEW.bank_id,'clearing:owner',NEW.bdt_paisa,NEW.settled);
END;
-- statement
INSERT OR IGNORE INTO gp_bank_rates(country,currency,rate_paisa,updated) VALUES('BD','BDT',100,unixepoch()*1000);
