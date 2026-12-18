-- Owner-authorized manual wallet credits, holds and customer-visible messages.
CREATE TABLE gp_manual_credits(
 id TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES gp_wallet_users(id),
 amount INTEGER NOT NULL CHECK(amount BETWEEN 100 AND 10000000),
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 note TEXT NOT NULL CHECK(length(note) BETWEEN 1 AND 500),
 created INTEGER NOT NULL, reviewed INTEGER, reviewer TEXT
);
CREATE INDEX gp_manual_credits_user ON gp_manual_credits(uid,created DESC);
CREATE INDEX gp_manual_credits_status ON gp_manual_credits(status,created DESC);
CREATE TABLE gp_manual_postings(
 credit_id TEXT PRIMARY KEY REFERENCES gp_manual_credits(id),
 debit TEXT NOT NULL, credit TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0), created INTEGER NOT NULL,
 CHECK(debit<>credit)
);
DROP VIEW gp_wallet_balances;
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
 )
) GROUP BY account;
CREATE TRIGGER gp_manual_credit_post AFTER UPDATE OF status ON gp_manual_credits
WHEN OLD.status='pending' AND NEW.status='approved' BEGIN
 INSERT INTO gp_manual_postings(credit_id,debit,credit,amount,created)
 VALUES(NEW.id,'clearing:admin-credit','user:'||NEW.uid,NEW.amount,NEW.reviewed);
END;
CREATE TRIGGER gp_manual_credit_guard BEFORE INSERT ON gp_manual_postings BEGIN
 SELECT CASE WHEN NEW.debit NOT LIKE 'clearing:%' AND COALESCE((SELECT balance FROM gp_wallet_balances WHERE account=NEW.debit),0)<NEW.amount THEN RAISE(ABORT,'insufficient_balance') END;
END;
CREATE TABLE gp_wallet_messages(
 id TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES gp_wallet_users(id),
 credit_id TEXT REFERENCES gp_manual_credits(id), message TEXT NOT NULL CHECK(length(message) BETWEEN 1 AND 500),
 created INTEGER NOT NULL
);
CREATE INDEX gp_wallet_messages_user ON gp_wallet_messages(uid,created DESC);
