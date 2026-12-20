-- Add Upay MFS support (blank default number), Upay order support, and Wallet Support Tickets + Gemini AI live chat tables.
-- statement
CREATE TABLE _tmp_channels_23 AS SELECT * FROM gp_wallet_channels;
-- statement
DROP TRIGGER IF EXISTS gp_wallet_channel_audit_insert;
-- statement
DROP TRIGGER IF EXISTS gp_wallet_channel_audit_update;
-- statement
DROP TRIGGER IF EXISTS gp_wallet_channel_audit_delete;
-- statement
DROP TABLE gp_wallet_channels;
-- statement
CREATE TABLE gp_wallet_channels (
 provider TEXT PRIMARY KEY CHECK(provider IN ('bkash','nagad','rocket','upay')),
 destination TEXT NOT NULL CHECK((enabled=0 AND destination='') OR length(destination) BETWEEN 11 AND 12),
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 changed INTEGER NOT NULL,
 account_type TEXT NOT NULL DEFAULT 'unclassified' CHECK(account_type IN ('personal','agent','unclassified'))
);
-- statement
INSERT INTO gp_wallet_channels(provider,destination,enabled,changed,account_type)
SELECT provider,destination,enabled,changed,account_type FROM _tmp_channels_23;
-- statement
DROP TABLE _tmp_channels_23;
-- statement
INSERT OR IGNORE INTO gp_wallet_channels(provider,destination,enabled,changed,account_type)
VALUES('upay','',0,0,'unclassified');
-- statement
CREATE TRIGGER gp_wallet_channel_audit_insert AFTER INSERT ON gp_wallet_channels BEGIN
 INSERT INTO gp_wallet_audit(actor,action,target,created) VALUES('owner','channel-config',NEW.provider,NEW.changed);
END;
-- statement
CREATE TRIGGER gp_wallet_channel_audit_update AFTER UPDATE ON gp_wallet_channels BEGIN
 INSERT INTO gp_wallet_audit(actor,action,target,created) VALUES('owner','channel-config',NEW.provider,NEW.changed);
END;
-- statement
CREATE TRIGGER gp_wallet_channel_audit_delete AFTER DELETE ON gp_wallet_channels BEGIN
 INSERT INTO gp_wallet_audit(actor,action,target,created) VALUES('owner','channel-delete',OLD.provider,unixepoch()*1000);
END;
-- statement
CREATE TABLE _tmp_orders_23 AS SELECT * FROM gp_wallet_orders;
-- statement
CREATE TABLE _tmp_journal_23 AS SELECT * FROM gp_wallet_journal;
-- statement
CREATE TABLE _tmp_actions_23 AS SELECT * FROM gp_wallet_actions;
-- statement
DROP TRIGGER IF EXISTS gp_wallet_on_order;
-- statement
DROP TRIGGER IF EXISTS gp_wallet_deposit_type_guard;
-- statement
DROP TRIGGER IF EXISTS gp_wallet_orders_UPDATE;
-- statement
DROP TRIGGER IF EXISTS gp_wallet_orders_DELETE;
-- statement
DROP TRIGGER IF EXISTS gp_admin_notif_on_order;
-- statement
DROP TRIGGER IF EXISTS gp_wallet_guard_journal;
-- statement
DROP TRIGGER IF EXISTS gp_wallet_journal_UPDATE;
-- statement
DROP TRIGGER IF EXISTS gp_wallet_journal_DELETE;
-- statement
DROP TRIGGER IF EXISTS gp_wallet_guard_action;
-- statement
DROP TRIGGER IF EXISTS gp_wallet_on_action;
-- statement
DROP TRIGGER IF EXISTS gp_wallet_actions_UPDATE;
-- statement
DROP TRIGGER IF EXISTS gp_wallet_actions_DELETE;
-- statement
DROP VIEW IF EXISTS gp_wallet_order_state;
-- statement
DROP VIEW IF EXISTS gp_wallet_balances;
-- statement
DROP TABLE gp_wallet_journal;
-- statement
DROP TABLE gp_wallet_actions;
-- statement
DROP TABLE gp_wallet_orders;
-- statement
CREATE TABLE gp_wallet_orders (
 seq INTEGER PRIMARY KEY AUTOINCREMENT,
 id TEXT NOT NULL UNIQUE,
 uid TEXT NOT NULL REFERENCES gp_wallet_users(id),
 nonce TEXT NOT NULL,
 created INTEGER NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('deposit','internal','external','recharge')),
 provider TEXT NOT NULL,
 destination TEXT NOT NULL,
 sender TEXT NOT NULL DEFAULT '',
 trx TEXT NOT NULL DEFAULT '',
 plan TEXT NOT NULL DEFAULT '',
 amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount BETWEEN 100 AND 10000000),
 destination_type TEXT NOT NULL DEFAULT '' CHECK(destination_type IN ('','personal','agent')),
 fee INTEGER NOT NULL DEFAULT 0 CHECK(typeof(fee)='integer' AND fee>=0),
 UNIQUE(uid,nonce),
 CHECK((kind='deposit' AND provider IN ('bkash','nagad','rocket','upay') AND trx<>'' AND sender<>'' AND plan='')
 OR (kind='internal' AND provider='globalpay' AND destination<>uid AND trx='' AND sender='' AND plan='')
 OR (kind='external' AND provider IN ('bkash','nagad','rocket','upay') AND trx='' AND sender='' AND plan='')
 OR (kind='recharge' AND provider IN ('gp','robi','airtel','banglalink','teletalk') AND plan IN ('prepaid','postpaid') AND trx='' AND sender=''))
);
-- statement
CREATE UNIQUE INDEX gp_wallet_unique_deposit ON gp_wallet_orders(provider,trx) WHERE kind='deposit';
-- statement
CREATE INDEX gp_wallet_order_uid ON gp_wallet_orders(uid,seq);
-- statement
CREATE INDEX gp_wallet_orders_recipient ON gp_wallet_orders(destination,seq) WHERE kind='internal';
-- statement
CREATE TABLE gp_wallet_journal (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 order_id TEXT NOT NULL REFERENCES gp_wallet_orders(id),
 phase TEXT NOT NULL,
 debit TEXT NOT NULL,
 credit TEXT NOT NULL,
 amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount>0),
 created INTEGER NOT NULL,
 CHECK(debit<>credit),
 UNIQUE(order_id,phase)
);
-- statement
CREATE INDEX gp_wallet_journal_debit ON gp_wallet_journal(debit);
-- statement
CREATE INDEX gp_wallet_journal_credit ON gp_wallet_journal(credit);
-- statement
CREATE TABLE gp_wallet_actions (
 seq INTEGER PRIMARY KEY AUTOINCREMENT,
 order_id TEXT NOT NULL REFERENCES gp_wallet_orders(id),
 action TEXT NOT NULL CHECK(action IN ('approve','reject','claim','settle','refund')),
 reference TEXT NOT NULL,
 actor TEXT NOT NULL,
 created INTEGER NOT NULL
);
-- statement
CREATE INDEX gp_wallet_actions_order ON gp_wallet_actions(order_id,seq);
-- statement
CREATE UNIQUE INDEX gp_wallet_external_reference ON gp_wallet_actions(reference) WHERE action='settle';
-- statement
INSERT INTO gp_wallet_orders(seq,id,uid,nonce,created,kind,provider,destination,sender,trx,plan,amount,destination_type,fee)
SELECT seq,id,uid,nonce,created,kind,provider,destination,sender,trx,plan,amount,destination_type,fee FROM _tmp_orders_23;
-- statement
INSERT INTO gp_wallet_journal(id,order_id,phase,debit,credit,amount,created)
SELECT id,order_id,phase,debit,credit,amount,created FROM _tmp_journal_23;
-- statement
INSERT INTO gp_wallet_actions(seq,order_id,action,reference,actor,created)
SELECT seq,order_id,action,reference,actor,created FROM _tmp_actions_23;
-- statement
DROP TABLE _tmp_actions_23;
-- statement
DROP TABLE _tmp_journal_23;
-- statement
DROP TABLE _tmp_orders_23;
-- statement
CREATE VIEW gp_wallet_order_state AS SELECT o.*,
 CASE WHEN o.kind='internal' THEN 'completed'
 WHEN a.action='approve' OR a.action='settle' THEN 'completed'
 WHEN a.action='reject' THEN 'rejected' WHEN a.action='refund' THEN 'refunded'
 WHEN a.action='claim' THEN 'processing' ELSE 'pending' END AS status
 FROM gp_wallet_orders o LEFT JOIN gp_wallet_actions a ON a.seq=(SELECT max(seq) FROM gp_wallet_actions WHERE order_id=o.id);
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
CREATE TRIGGER gp_wallet_guard_journal BEFORE INSERT ON gp_wallet_journal BEGIN
 SELECT CASE WHEN NEW.debit NOT LIKE 'clearing:%' AND
 coalesce((SELECT balance FROM gp_wallet_balances WHERE account=NEW.debit),0)<NEW.amount
 THEN RAISE(ABORT,'insufficient_balance') END;
END;
-- statement
CREATE TRIGGER gp_wallet_deposit_type_guard BEFORE INSERT ON gp_wallet_orders WHEN NEW.kind='deposit' BEGIN
 SELECT CASE WHEN NEW.destination_type NOT IN ('personal','agent') OR NOT EXISTS(SELECT 1 FROM gp_wallet_channels WHERE provider=NEW.provider AND destination=NEW.destination AND enabled=1 AND account_type=NEW.destination_type) THEN RAISE(ABORT,'channel_changed') END;
END;
-- statement
CREATE TRIGGER gp_wallet_on_order AFTER INSERT ON gp_wallet_orders BEGIN
 SELECT CASE WHEN NEW.kind='internal' AND NOT EXISTS(SELECT 1 FROM gp_wallet_users WHERE id=NEW.destination)
 THEN RAISE(ABORT,'unknown_recipient') END;
 SELECT CASE WHEN NEW.kind='deposit' AND NOT EXISTS(SELECT 1 FROM gp_wallet_channels WHERE provider=NEW.provider AND destination=NEW.destination AND enabled=1)
 THEN RAISE(ABORT,'channel_changed') END;
 INSERT INTO gp_wallet_journal(order_id,phase,debit,credit,amount,created)
 SELECT NEW.id,'transfer','user:'||NEW.uid,'user:'||NEW.destination,NEW.amount,NEW.created WHERE NEW.kind='internal';
 INSERT INTO gp_wallet_journal(order_id,phase,debit,credit,amount,created)
 SELECT NEW.id,'reserve','user:'||NEW.uid,'reserve:'||NEW.id,NEW.amount,NEW.created WHERE NEW.kind IN ('external','recharge');
 INSERT INTO gp_wallet_journal(order_id,phase,debit,credit,amount,created)
 SELECT NEW.id,'fee_reserve','user:'||NEW.uid,'fee_reserve:'||NEW.id,NEW.fee,NEW.created WHERE NEW.kind='external' AND NEW.fee>0;
 INSERT INTO gp_wallet_audit(actor,action,target,created) VALUES(NEW.uid,NEW.kind,NEW.id,NEW.created);
 INSERT INTO gp_events(created,kind,actor,amount) SELECT NEW.created,
 CASE WHEN NEW.kind='deposit' THEN 'deposit' ELSE 'withdrawal' END,'ledger',NULL WHERE NEW.kind<>'internal';
END;
-- statement
CREATE TRIGGER gp_wallet_guard_action BEFORE INSERT ON gp_wallet_actions BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM gp_wallet_order_state WHERE id=NEW.order_id AND
 ((kind='deposit' AND status='pending' AND NEW.action IN ('approve','reject'))
 OR (kind IN ('external','recharge') AND status='pending' AND NEW.action IN ('claim','refund'))
 OR (kind IN ('external','recharge') AND status='processing' AND NEW.action IN ('settle','refund'))))
 THEN RAISE(ABORT,'invalid_transition') END;
 SELECT CASE WHEN length(trim(NEW.reference))<4 THEN RAISE(ABORT,'missing_reference') END;
END;
-- statement
CREATE TRIGGER gp_wallet_on_action AFTER INSERT ON gp_wallet_actions BEGIN
 INSERT INTO gp_wallet_journal(order_id,phase,debit,credit,amount,created)
 SELECT id,'deposit','clearing:'||provider,'user:'||uid,amount,NEW.created FROM gp_wallet_orders WHERE id=NEW.order_id AND NEW.action='approve';
 INSERT INTO gp_wallet_journal(order_id,phase,debit,credit,amount,created)
 SELECT id,'settle','reserve:'||id,'clearing:'||provider,amount,NEW.created FROM gp_wallet_orders WHERE id=NEW.order_id AND NEW.action='settle';
 INSERT INTO gp_wallet_journal(order_id,phase,debit,credit,amount,created)
 SELECT id,'fee_settle','fee_reserve:'||id,'revenue:cashout_fee',fee,NEW.created FROM gp_wallet_orders WHERE id=NEW.order_id AND NEW.action='settle' AND fee>0;
 INSERT INTO gp_wallet_journal(order_id,phase,debit,credit,amount,created)
 SELECT id,'refund','reserve:'||id,'user:'||uid,amount,NEW.created FROM gp_wallet_orders WHERE id=NEW.order_id AND NEW.action='refund';
 INSERT INTO gp_wallet_journal(order_id,phase,debit,credit,amount,created)
 SELECT id,'fee_refund','fee_reserve:'||id,'user:'||uid,fee,NEW.created FROM gp_wallet_orders WHERE id=NEW.order_id AND NEW.action='refund' AND fee>0;
 INSERT INTO gp_wallet_audit(actor,action,target,created) VALUES(NEW.actor,NEW.action,NEW.order_id,NEW.created);
END;
-- statement
CREATE TRIGGER gp_wallet_orders_UPDATE BEFORE UPDATE ON gp_wallet_orders BEGIN SELECT RAISE(ABORT,'append_only'); END;
-- statement
CREATE TRIGGER gp_wallet_orders_DELETE BEFORE DELETE ON gp_wallet_orders BEGIN SELECT RAISE(ABORT,'append_only'); END;
-- statement
CREATE TRIGGER gp_wallet_journal_UPDATE BEFORE UPDATE ON gp_wallet_journal BEGIN SELECT RAISE(ABORT,'append_only'); END;
-- statement
CREATE TRIGGER gp_wallet_journal_DELETE BEFORE DELETE ON gp_wallet_journal BEGIN SELECT RAISE(ABORT,'append_only'); END;
-- statement
CREATE TRIGGER gp_wallet_actions_UPDATE BEFORE UPDATE ON gp_wallet_actions BEGIN SELECT RAISE(ABORT,'append_only'); END;
-- statement
CREATE TRIGGER gp_wallet_actions_DELETE BEFORE DELETE ON gp_wallet_actions BEGIN SELECT RAISE(ABORT,'append_only'); END;
-- statement
CREATE TRIGGER IF NOT EXISTS gp_admin_notif_on_order AFTER INSERT ON gp_wallet_orders BEGIN
  INSERT INTO gp_admin_notifications(created, kind, title, detail, amount, actor)
  VALUES(
    NEW.created,
    NEW.kind,
    NEW.provider,
    NEW.destination || CASE WHEN NEW.trx <> '' THEN ' · ' || NEW.trx ELSE '' END,
    NEW.amount,
    NEW.uid
  );
END;
-- statement
CREATE TABLE IF NOT EXISTS gp_support_tickets (
 id TEXT PRIMARY KEY,
 uid TEXT NOT NULL,
 user_name TEXT NOT NULL DEFAULT '',
 user_phone TEXT NOT NULL DEFAULT '',
 subject TEXT NOT NULL DEFAULT 'Wallet Support',
 status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),
 handler TEXT NOT NULL DEFAULT 'ai' CHECK(handler IN ('ai','admin')),
 admin_active_until INTEGER NOT NULL DEFAULT 0,
 created INTEGER NOT NULL,
 updated INTEGER NOT NULL
);
-- statement
CREATE INDEX IF NOT EXISTS gp_support_tickets_uid ON gp_support_tickets(uid, updated DESC);
-- statement
CREATE INDEX IF NOT EXISTS gp_support_tickets_updated ON gp_support_tickets(updated DESC);
-- statement
CREATE TABLE IF NOT EXISTS gp_support_messages (
 id TEXT PRIMARY KEY,
 ticket_id TEXT NOT NULL REFERENCES gp_support_tickets(id) ON DELETE CASCADE,
 sender TEXT NOT NULL CHECK(sender IN ('user','admin','ai')),
 body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 2000),
 created INTEGER NOT NULL
);
-- statement
CREATE INDEX IF NOT EXISTS gp_support_messages_ticket ON gp_support_messages(ticket_id, created ASC);
-- statement
CREATE TRIGGER IF NOT EXISTS gp_admin_notif_on_ticket AFTER INSERT ON gp_support_tickets BEGIN
  INSERT INTO gp_admin_notifications(created, kind, title, detail, amount, actor)
  VALUES(NEW.created, 'other', 'Support Ticket', NEW.subject, NULL, NEW.id);
END;
