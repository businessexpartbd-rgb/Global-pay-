-- Independent from the anonymous demo tables. Amounts are integer poisha.
CREATE TABLE gp_wallet_users (
 id TEXT PRIMARY KEY, salt TEXT NOT NULL, verifier TEXT NOT NULL, created INTEGER NOT NULL
);
CREATE TABLE gp_wallet_sessions (
 hash TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES gp_wallet_users(id), expires INTEGER NOT NULL
);
CREATE INDEX gp_wallet_sessions_uid ON gp_wallet_sessions(uid);
CREATE TABLE gp_wallet_channels (
 provider TEXT PRIMARY KEY CHECK(provider IN ('bkash','nagad','rocket')),
 destination TEXT NOT NULL CHECK(length(destination) BETWEEN 11 AND 12),
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)), changed INTEGER NOT NULL
);
CREATE TABLE gp_wallet_orders (
 seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE,
 uid TEXT NOT NULL REFERENCES gp_wallet_users(id), nonce TEXT NOT NULL, created INTEGER NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('deposit','internal','external','recharge')),
 provider TEXT NOT NULL, destination TEXT NOT NULL, sender TEXT NOT NULL DEFAULT '',
 trx TEXT NOT NULL DEFAULT '', plan TEXT NOT NULL DEFAULT '',
 amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount BETWEEN 100 AND 10000000),
 UNIQUE(uid,nonce),
 CHECK((kind='deposit' AND provider IN ('bkash','nagad','rocket') AND trx<>'' AND sender<>'' AND plan='')
 OR (kind='internal' AND provider='globalpay' AND destination<>uid AND trx='' AND sender='' AND plan='')
 OR (kind='external' AND provider IN ('bkash','nagad','rocket') AND trx='' AND sender='' AND plan='')
 OR (kind='recharge' AND provider IN ('gp','robi','airtel','banglalink','teletalk') AND plan IN ('prepaid','postpaid') AND trx='' AND sender=''))
);
CREATE UNIQUE INDEX gp_wallet_unique_deposit ON gp_wallet_orders(provider,trx) WHERE kind='deposit';
CREATE INDEX gp_wallet_order_uid ON gp_wallet_orders(uid,seq);
CREATE TABLE gp_wallet_journal (
 id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL REFERENCES gp_wallet_orders(id),
 phase TEXT NOT NULL, debit TEXT NOT NULL, credit TEXT NOT NULL,
 amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount>0), created INTEGER NOT NULL,
 CHECK(debit<>credit), UNIQUE(order_id,phase)
);
CREATE INDEX gp_wallet_journal_debit ON gp_wallet_journal(debit);
CREATE INDEX gp_wallet_journal_credit ON gp_wallet_journal(credit);
CREATE VIEW gp_wallet_balances AS
 SELECT account,sum(delta) AS balance FROM
 (SELECT debit AS account,-amount AS delta FROM gp_wallet_journal UNION ALL
 SELECT credit AS account,amount AS delta FROM gp_wallet_journal) GROUP BY account;
CREATE TABLE gp_wallet_actions (
 seq INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL REFERENCES gp_wallet_orders(id),
 action TEXT NOT NULL CHECK(action IN ('approve','reject','claim','settle','refund')),
 reference TEXT NOT NULL, actor TEXT NOT NULL, created INTEGER NOT NULL,
 UNIQUE(order_id,action)
);
CREATE TABLE gp_wallet_audit (
 seq INTEGER PRIMARY KEY AUTOINCREMENT, actor TEXT NOT NULL, action TEXT NOT NULL,
 target TEXT NOT NULL, created INTEGER NOT NULL
);
CREATE UNIQUE INDEX gp_wallet_external_reference ON gp_wallet_actions(reference) WHERE action='settle';
CREATE VIEW gp_wallet_order_state AS SELECT o.*,
 CASE WHEN o.kind='internal' THEN 'completed'
 WHEN a.action='approve' OR a.action='settle' THEN 'completed'
 WHEN a.action='reject' THEN 'rejected' WHEN a.action='refund' THEN 'refunded'
 WHEN a.action='claim' THEN 'processing' ELSE 'pending' END AS status
 FROM gp_wallet_orders o LEFT JOIN gp_wallet_actions a ON a.seq=(SELECT max(seq) FROM gp_wallet_actions WHERE order_id=o.id);
-- One journal row is a balanced posting by construction (equal debit/credit).
-- Only the provider clearing account can carry a negative balance.
CREATE TRIGGER gp_wallet_guard_journal BEFORE INSERT ON gp_wallet_journal BEGIN
 SELECT CASE WHEN NEW.debit NOT LIKE 'clearing:%' AND
 coalesce((SELECT balance FROM gp_wallet_balances WHERE account=NEW.debit),0)<NEW.amount
 THEN RAISE(ABORT,'insufficient_balance') END;
END;
CREATE TRIGGER gp_wallet_on_order AFTER INSERT ON gp_wallet_orders BEGIN
 SELECT CASE WHEN NEW.kind='internal' AND NOT EXISTS(SELECT 1 FROM gp_wallet_users WHERE id=NEW.destination)
 THEN RAISE(ABORT,'unknown_recipient') END;
 SELECT CASE WHEN NEW.kind='deposit' AND NOT EXISTS(SELECT 1 FROM gp_wallet_channels WHERE provider=NEW.provider AND destination=NEW.destination AND enabled=1)
 THEN RAISE(ABORT,'channel_changed') END;
 INSERT INTO gp_wallet_journal(order_id,phase,debit,credit,amount,created)
 SELECT NEW.id,'transfer','user:'||NEW.uid,'user:'||NEW.destination,NEW.amount,NEW.created WHERE NEW.kind='internal';
 INSERT INTO gp_wallet_journal(order_id,phase,debit,credit,amount,created)
 SELECT NEW.id,'reserve','user:'||NEW.uid,'reserve:'||NEW.id,NEW.amount,NEW.created WHERE NEW.kind IN ('external','recharge');
 INSERT INTO gp_wallet_audit(actor,action,target,created) VALUES(NEW.uid,NEW.kind,NEW.id,NEW.created);
 INSERT INTO gp_events(created,kind,actor,amount) SELECT NEW.created,
 CASE WHEN NEW.kind='deposit' THEN 'deposit' ELSE 'withdrawal' END,'ledger',NULL WHERE NEW.kind<>'internal';
END;
CREATE TRIGGER gp_wallet_guard_action BEFORE INSERT ON gp_wallet_actions BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM gp_wallet_order_state WHERE id=NEW.order_id AND
 ((kind='deposit' AND status='pending' AND NEW.action IN ('approve','reject'))
 OR (kind IN ('external','recharge') AND status='pending' AND NEW.action IN ('claim','refund'))
 OR (kind IN ('external','recharge') AND status='processing' AND NEW.action IN ('settle','refund'))))
 THEN RAISE(ABORT,'invalid_transition') END;
 SELECT CASE WHEN length(trim(NEW.reference))<4 THEN RAISE(ABORT,'missing_reference') END;
END;
CREATE TRIGGER gp_wallet_on_action AFTER INSERT ON gp_wallet_actions BEGIN
 INSERT INTO gp_wallet_journal(order_id,phase,debit,credit,amount,created)
 SELECT id,'deposit','clearing:'||provider,'user:'||uid,amount,NEW.created FROM gp_wallet_orders WHERE id=NEW.order_id AND NEW.action='approve';
 INSERT INTO gp_wallet_journal(order_id,phase,debit,credit,amount,created)
 SELECT id,'settle','reserve:'||id,'clearing:'||provider,amount,NEW.created FROM gp_wallet_orders WHERE id=NEW.order_id AND NEW.action='settle';
 INSERT INTO gp_wallet_journal(order_id,phase,debit,credit,amount,created)
 SELECT id,'refund','reserve:'||id,'user:'||uid,amount,NEW.created FROM gp_wallet_orders WHERE id=NEW.order_id AND NEW.action='refund';
 INSERT INTO gp_wallet_audit(actor,action,target,created) VALUES(NEW.actor,NEW.action,NEW.order_id,NEW.created);
END;
CREATE TRIGGER gp_wallet_channel_audit_insert AFTER INSERT ON gp_wallet_channels BEGIN
 INSERT INTO gp_wallet_audit(actor,action,target,created) VALUES('owner','channel-config',NEW.provider,NEW.changed);
END;
CREATE TRIGGER gp_wallet_channel_audit_update AFTER UPDATE ON gp_wallet_channels BEGIN
 INSERT INTO gp_wallet_audit(actor,action,target,created) VALUES('owner','channel-config',NEW.provider,NEW.changed);
END;
CREATE TRIGGER gp_wallet_orders_UPDATE BEFORE UPDATE ON gp_wallet_orders BEGIN SELECT RAISE(ABORT,'append_only'); END;
CREATE TRIGGER gp_wallet_orders_DELETE BEFORE DELETE ON gp_wallet_orders BEGIN SELECT RAISE(ABORT,'append_only'); END;
CREATE TRIGGER gp_wallet_journal_UPDATE BEFORE UPDATE ON gp_wallet_journal BEGIN SELECT RAISE(ABORT,'append_only'); END;
CREATE TRIGGER gp_wallet_journal_DELETE BEFORE DELETE ON gp_wallet_journal BEGIN SELECT RAISE(ABORT,'append_only'); END;
CREATE TRIGGER gp_wallet_actions_UPDATE BEFORE UPDATE ON gp_wallet_actions BEGIN SELECT RAISE(ABORT,'append_only'); END;
CREATE TRIGGER gp_wallet_actions_DELETE BEFORE DELETE ON gp_wallet_actions BEGIN SELECT RAISE(ABORT,'append_only'); END;
CREATE TRIGGER gp_wallet_audit_UPDATE BEFORE UPDATE ON gp_wallet_audit BEGIN SELECT RAISE(ABORT,'append_only'); END;
CREATE TRIGGER gp_wallet_audit_DELETE BEFORE DELETE ON gp_wallet_audit BEGIN SELECT RAISE(ABORT,'append_only'); END;
