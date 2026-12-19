-- Cash Out 5% fee accounting + soft-delete support for banks with historical receipts + channel delete audit.
-- statement
ALTER TABLE gp_wallet_orders ADD COLUMN fee INTEGER NOT NULL DEFAULT 0 CHECK(typeof(fee)='integer' AND fee>=0);
-- statement
ALTER TABLE gp_wallet_international_banks ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0 CHECK(deleted IN (0,1));
-- statement
DROP VIEW IF EXISTS gp_wallet_order_state;
-- statement
CREATE VIEW gp_wallet_order_state AS SELECT o.*,
 CASE WHEN o.kind='internal' THEN 'completed'
 WHEN a.action='approve' OR a.action='settle' THEN 'completed'
 WHEN a.action='reject' THEN 'rejected' WHEN a.action='refund' THEN 'refunded'
 WHEN a.action='claim' THEN 'processing' ELSE 'pending' END AS status
 FROM gp_wallet_orders o LEFT JOIN gp_wallet_actions a ON a.seq=(SELECT max(seq) FROM gp_wallet_actions WHERE order_id=o.id);
-- statement
DROP TRIGGER IF EXISTS gp_wallet_on_order;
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
DROP TRIGGER IF EXISTS gp_wallet_on_action;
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
CREATE TRIGGER IF NOT EXISTS gp_wallet_channel_audit_delete AFTER DELETE ON gp_wallet_channels BEGIN
 INSERT INTO gp_wallet_audit(actor,action,target,created) VALUES('owner','channel-delete',OLD.provider,unixepoch()*1000);
END;
