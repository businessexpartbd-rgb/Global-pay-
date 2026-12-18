-- Bill requests: provider settlement is manual until an authenticated biller API is connected.
CREATE TABLE gp_bill_catalog(id TEXT PRIMARY KEY,category TEXT NOT NULL,name TEXT NOT NULL,logo_url TEXT NOT NULL DEFAULT '',enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN(0,1)),updated INTEGER NOT NULL);
CREATE TABLE gp_bill_orders(id TEXT PRIMARY KEY,uid TEXT NOT NULL REFERENCES gp_wallet_users(id),biller_id TEXT NOT NULL REFERENCES gp_bill_catalog(id),account TEXT NOT NULL CHECK(length(account) BETWEEN 4 AND 80),amount INTEGER NOT NULL CHECK(amount BETWEEN 100 AND 10000000),status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','completed','refunded')),reference TEXT,admin_note TEXT NOT NULL DEFAULT '',created INTEGER NOT NULL,updated INTEGER NOT NULL,nonce TEXT NOT NULL,UNIQUE(uid,nonce));
CREATE INDEX gp_bill_orders_user ON gp_bill_orders(uid,created DESC);
CREATE TABLE gp_bill_postings(order_id TEXT NOT NULL REFERENCES gp_bill_orders(id),phase TEXT NOT NULL CHECK(phase IN ('reserve','settle','refund')),debit TEXT NOT NULL,credit TEXT NOT NULL,amount INTEGER NOT NULL CHECK(amount>0),created INTEGER NOT NULL,PRIMARY KEY(order_id,phase),CHECK(debit<>credit));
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
  UNION ALL SELECT debit AS account,-amount AS delta FROM gp_bill_postings
  UNION ALL SELECT credit AS account,amount AS delta FROM gp_bill_postings
 )
) GROUP BY account;
CREATE TRIGGER gp_bill_guard BEFORE INSERT ON gp_bill_postings BEGIN SELECT CASE WHEN NEW.debit NOT LIKE 'clearing:%' AND COALESCE((SELECT balance FROM gp_wallet_balances WHERE account=NEW.debit),0)<NEW.amount THEN RAISE(ABORT,'insufficient_balance') END; END;
CREATE TRIGGER gp_bill_reserve AFTER INSERT ON gp_bill_orders BEGIN INSERT INTO gp_bill_postings VALUES(NEW.id,'reserve','user:'||NEW.uid,'reserve:bill:'||NEW.id,NEW.amount,NEW.created); END;
CREATE TRIGGER gp_bill_settle AFTER UPDATE OF status ON gp_bill_orders WHEN OLD.status='processing' AND NEW.status='completed' BEGIN INSERT INTO gp_bill_postings VALUES(NEW.id,'settle','reserve:bill:'||NEW.id,'clearing:bill:'||NEW.biller_id,NEW.amount,NEW.updated); END;
CREATE TRIGGER gp_bill_refund AFTER UPDATE OF status ON gp_bill_orders WHEN OLD.status IN ('pending','processing') AND NEW.status='refunded' BEGIN INSERT INTO gp_bill_postings VALUES(NEW.id,'refund','reserve:bill:'||NEW.id,'user:'||NEW.uid,NEW.amount,NEW.updated); END;
